import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";
import tls from "tls";
import type {
  ExpirationNotificationParams,
  Mailer,
  RenewalSuccessParams,
} from "../domain/ports/mailer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env.login") });

// SMTP port used when EMAIL_PORT is not set (587 = SMTP with TLS upgrade).
const DEFAULT_SMTP_PORT = 587;

// Gmail IMAP server. We read the inbox to find "address not found" bounce mails.
const GMAIL_IMAP_HOST = "imap.gmail.com";
const GMAIL_IMAP_PORT = 993;
// Default wait after sending, so Google has time to send back a bounce mail.
const BOUNCE_WAIT_MS = 3800;
// Stop the whole IMAP check after this time, even if it is not finished.
const IMAP_HARD_TIMEOUT_MS = 12000;
// Wait a little after LOGOUT before we close the socket.
const IMAP_CLOSE_DELAY_MS = 200;
// When no bounce is found, we search one more time after this delay.
const BOUNCE_RETRY_DELAY_MS = 1500;
// Only read the newest mails from mailer-daemon.
const BOUNCE_MAILS_TO_READ = 10;

// Client URL used for links when CLIENT_URL is not set.
const DEFAULT_CLIENT_URL = "http://localhost:5173";

// Name used in emails when the admin has no name.
const DEFAULT_ADMIN_NAME = "Chief Admin";

// Expiration email milestones (days left).
const FIRST_NOTICE_DAYS = 20;
const SECOND_NOTICE_DAYS = 10;

// Header colors for notice emails.
const BRAND_GREEN = "#16A34A";
const WARNING_ORANGE = "#D97706"; // 20-11 days left
const URGENT_RED = "#DC2626"; // 10-0 days left

// Text style for a normal value in a details card.
const DETAIL_VALUE_STYLE = "font-size: 13px; font-weight: 500; color: #1E293B;";

/** "From" header used by every email. Reads EMAIL_FROM each time. */
function senderAddress(): string {
  return `"JKT Recruit" <${process.env.EMAIL_FROM}>`;
}

/** Sends the mail and logs the message ID. Errors are thrown to the caller. */
async function sendMailAndLog({
  mailOptions,
  successLabel,
}: {
  mailOptions: { from: string; to: string; subject: string; html: string };
  successLabel: string;
}): Promise<void> {
  const info = await transporter.sendMail(mailOptions);
  console.log(`✉️ ${successLabel} successfully sent to ${mailOptions.to}`);
  console.log(`   Message ID: ${info.messageId}`);
}

/** Prints a hint when Gmail login failed (wrong app password). */
function logGmailAuthHint(error: any): void {
  if (error.code === "EAUTH") {
    console.error(`👉 GMAIL AUTH ERROR: Please set a valid Gmail App Password in server/.env (EMAIL_PASS).`);
  }
}

/** Colored header for the expiration / renewal emails. */
function noticeHeader({ color, title }: { color: string; title: string }): string {
  return `<div style="background: ${color}; padding: 28px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">JKT Recruit</h1>
          <p style="color: rgba(255,255,255,0.9); margin: 6px 0 0; font-size: 14px;">${title}</p>
        </div>`;
}

/** One "label: value" line inside a details card. The last line has no bottom border. */
function detailRow({
  label,
  value,
  valueStyle,
  isLast = false,
}: {
  label: string;
  value: string;
  valueStyle: string;
  isLast?: boolean;
}): string {
  const rowStyle = isLast
    ? "display: flex; justify-content: space-between; align-items: center;"
    : "margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E2E8F0; padding-bottom: 10px;";
  return `<div style="${rowStyle}">
              <span style="font-size: 13px; color: #64748B; font-weight: 600;">${label}</span>
              <span style="${valueStyle}">${value}</span>
            </div>`;
}

/** Footer for the expiration / renewal emails. */
function noticeFooter(): string {
  return `<div style="background: #F8FAFC; padding: 16px 24px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="color: #94A3AF; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} JKT Recruit. All rights reserved.</p>
        </div>`;
}

// Create reusable transporter using Gmail SMTP
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtp.gmail.com",
  port: Number(process.env.EMAIL_PORT) || DEFAULT_SMTP_PORT,
  secure: false, // TLS
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

/**
 * Checks via Gmail IMAP whether Google's mailer-daemon returned
 * an "Address not found" bounce for the specified email.
 */
export async function checkGmailDeliveryBounce({
  targetEmail,
  waitMs = BOUNCE_WAIT_MS,
}: {
  targetEmail: string;
  waitMs?: number;
}): Promise<string | null> {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) return null;

  // Give Google Mail Delivery Subsystem time to bounce if the address doesn't exist
  await new Promise((r) => setTimeout(r, waitMs));

  return new Promise((resolve) => {
    let client: tls.TLSSocket | null = null;
    let resolved = false;

    const finish = (result: string | null) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(hardTimeout);
        if (client) {
          try { client.write("z99 LOGOUT\r\n"); } catch (_) {}
          setTimeout(() => { try { client?.destroy(); } catch (_) {} }, IMAP_CLOSE_DELAY_MS);
        }
        resolve(result);
      }
    };

    const hardTimeout = setTimeout(() => {
      finish(null);
    }, IMAP_HARD_TIMEOUT_MS);

    try {
      client = tls.connect(GMAIL_IMAP_PORT, GMAIL_IMAP_HOST, { rejectUnauthorized: false });
    } catch (_) {
      return finish(null);
    }

    let step = 0;
    let buffer = "";
    let attempts = 0;

    const searchBounces = () => {
      step = 3;
      buffer = "";
      client?.write('z3 SEARCH FROM "mailer-daemon"\r\n');
    };

    // Search again once; after the second try we give up (no bounce found).
    const retrySearchOnce = () => {
      if (attempts === 0) {
        attempts++;
        setTimeout(searchBounces, BOUNCE_RETRY_DELAY_MS);
      } else {
        finish(null);
      }
    };

    client.on("data", (chunk) => {
      buffer += chunk.toString();

      if (step === 0 && buffer.includes("* OK")) {
        step = 1;
        buffer = "";
        client?.write(`z1 LOGIN "${user}" "${pass}"\r\n`);
      } else if (step === 1 && buffer.includes("z1 OK")) {
        step = 2;
        buffer = "";
        client?.write("z2 SELECT INBOX\r\n");
      } else if (step === 2 && buffer.includes("z2 OK")) {
        searchBounces();
      } else if (step === 3 && buffer.includes("z3 OK")) {
        step = 4;
        const match = buffer.match(/\* SEARCH ([\d ]+)/);
        if (match && match[1]?.trim()) {
          const uids = match[1].trim().split(/\s+/);
          const recentUids = uids.slice(-BOUNCE_MAILS_TO_READ);
          buffer = "";
          client?.write(`z4 FETCH ${recentUids.join(",")} (BODY[HEADER.FIELDS (DATE SUBJECT TO FROM)] BODY[TEXT]<0.2000>)\r\n`);
        } else {
          retrySearchOnce();
        }
      } else if (step === 4 && (buffer.includes("z4 OK") || buffer.includes("Address not found") || buffer.includes("550 5.1.1"))) {
        const lowerBuf = buffer.toLowerCase();
        const cleanTarget = targetEmail.trim().toLowerCase();
        if (
          lowerBuf.includes(cleanTarget) &&
          (lowerBuf.includes("address not found") ||
           lowerBuf.includes("couldn't be found") ||
           lowerBuf.includes("does not exist") ||
           lowerBuf.includes("550 5.1.1") ||
           lowerBuf.includes("550-5.1.1"))
        ) {
          finish(`Address not found: The Gmail address "${targetEmail}" does not exist or is unable to receive mail.`);
          return;
        }

        if (buffer.includes("z4 OK")) {
          retrySearchOnce();
        }
      }
    });

    client.on("error", () => finish(null));
  });
}

/**
 * Sends an OTP verification email to the given address.
 * @param toEmail  - recipient email
 * @param otp      - 6-digit OTP code
 * @param sid      - optional register session ID to embed as a link back to Step 3
 */
export async function sendOtpEmail({
  toEmail,
  otp,
  sid,
  packageLvl,
  isResend,
}: {
  toEmail: string;
  otp: string;
  sid?: string;
  packageLvl?: number | string;
  isResend?: boolean;
}): Promise<void> {
  // Always log OTP to server console for easy debugging/development testing
  console.log(`\n========================================`);
  console.log(`🔑 [OTP CODE] Target Email: ${toEmail}`);
  console.log(`🔑 [OTP CODE] Code: ${otp}`);
  if (packageLvl) console.log(`📦 [PACKAGE LEVEL]: ${packageLvl} Days`);
  if (sid) console.log(`🔗 [REGISTRATION LINK] ?sid=${sid}`);
  if (isResend) console.log(`🔄 [REQUEST NEW OTP] (Resend request - registration button omitted)`);
  console.log(`========================================\n`);

  const clientBaseUrl = process.env.CLIENT_URL || DEFAULT_CLIENT_URL;
  const registerLink = sid
    ? `${clientBaseUrl}/register?sid=${encodeURIComponent(sid)}`
    : null;

  const packageText = packageLvl ? `${packageLvl} Days Package` : "Chief Admin Package";

  const mailOptions = {
    from: senderAddress(),
    to: toEmail,
    subject: `JKT Recruit - Chief Admin Registration Verification Code (${packageText})`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
        <!-- Header -->
        <div style="background: #16A34A; padding: 32px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">
            JKT Recruit
          </h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">
            Chief Admin Registration (${packageText})
          </p>
        </div>

        <!-- Body -->
        <div style="padding: 32px 24px;">
          <p style="color: #374151; font-size: 15px; margin: 0 0 8px;">
            Welcome to JKT Recruit! 🎉
          </p>
          <p style="color: #374151; font-size: 14px; margin: 0 0 20px;">
            Your Chief Admin account invitation has been prepared for the <strong>${packageText}</strong>. Use the verification code below to complete your registration.
          </p>

          <!-- OTP Box -->
          <div style="background: #FEFCE8; border: 2px dashed #EAB308; border-radius: 10px; padding: 24px; text-align: center; margin: 0 0 24px;">
            <p style="color: #854D0E; font-size: 13px; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 1px;">
              Your Verification Code
            </p>
            <span style="font-size: 42px; font-weight: 900; color: #15803D; letter-spacing: 10px; font-family: monospace;">
              ${otp}
            </span>
          </div>

          ${!isResend && registerLink ? `
          <!-- CTA Button -->
          <div style="text-align: center; margin-bottom: 24px;">
            <a href="${registerLink}" target="_self"
              style="display: inline-block; background-color: #16A34A; color: #ffffff; padding: 14px 28px; font-size: 15px; font-weight: bold; text-decoration: none; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
              ✅ Complete Registration
            </a>
          </div>
          ` : ""}
        </div>

        <!-- Footer -->
        <div style="background: #F1F5F9; padding: 16px 24px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="color: #9CA3AF; font-size: 12px; margin: 0;">
            © ${new Date().getFullYear()} JKT Recruit. All rights reserved.
          </p>
        </div>
      </div>
    `,
  };

  try {
    await sendMailAndLog({ mailOptions, successLabel: "OTP email" });

    // If recipient is a Gmail address and Gmail SMTP is used, verify deliverability against Google's bounce subsystem
    const host = (process.env.EMAIL_HOST || "").toLowerCase();
    if ((toEmail.toLowerCase().includes("@gmail.com") || toEmail.toLowerCase().includes("@googlemail.com")) && (host.includes("gmail") || host === "smtp.gmail.com")) {
      console.log(`🔍 Checking Google mail delivery bounce for ${toEmail}...`);
      const bounceError = await checkGmailDeliveryBounce({ targetEmail: toEmail });
      if (bounceError) {
        console.warn(`🚨 Mail delivery bounce detected for ${toEmail}:`, bounceError);
        throw new Error(bounceError);
      }
      console.log(`✅ No bounce detected for ${toEmail}. Recipient mailbox is valid.`);
    }
  } catch (error: any) {
    console.error(`\u274c Failed to send OTP email to ${toEmail}:`, error.message);
    logGmailAuthHint(error);
    throw error;
  }
}

/**
 * Sends a password reset OTP email (purple/violet theme — distinct from registration).
 * @param toEmail  - recipient email
 * @param otp      - 6-digit OTP code
 */
export async function sendPasswordResetOtpEmail({
  toEmail,
  otp,
}: {
  toEmail: string;
  otp: string;
}): Promise<void> {
  console.log(`\n========================================`);
  console.log(`🔐 [PASSWORD RESET OTP] Target Email: ${toEmail}`);
  console.log(`🔐 [PASSWORD RESET OTP] Code: ${otp}`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: senderAddress(),
    to: toEmail,
    subject: "JKT Recruit - Password Reset OTP Code",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
        <!-- Header: Standardized brand green -->
        <div style="background: #16A34A; padding: 32px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">JKT Recruit</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">Password Reset — OTP Verification</p>
        </div>

        <!-- Body -->
        <div style="padding: 32px 24px;">
          <p style="color: #374151; font-size: 15px; margin: 0 0 8px;">
            We received a request to <strong>reset the password</strong> for your account associated with
            <a href="mailto:${toEmail}" style="color: #16A34A;">${toEmail}</a>.
          </p>
          <p style="color: #374151; font-size: 14px; margin: 0 0 20px;">
            Use the OTP code below to verify your identity and proceed with resetting your password.
          </p>

          <!-- OTP Box: Warm yellow surface with amber dashed border -->
          <div style="background: #FEFCE8; border: 2px dashed #EAB308; border-radius: 10px; padding: 24px; text-align: center; margin: 0 0 24px;">
            <p style="color: #854D0E; font-size: 12px; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 2px;">
              Your Password Reset Code
            </p>
            <span style="font-size: 42px; font-weight: 900; color: #15803D; letter-spacing: 10px; font-family: monospace;">
              ${otp}
            </span>
          </div>

          <p style="color: #6B7280; font-size: 13px; margin: 0;">
            If you did not request a password reset, please ignore this email — your account remains secure.
          </p>
        </div>

        <!-- Footer -->
        <div style="background: #F1F5F9; padding: 16px 24px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="color: #9CA3AF; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} JKT Recruit. All rights reserved.</p>
        </div>
      </div>
    `,
  };

  try {
    await sendMailAndLog({ mailOptions, successLabel: "Password reset OTP email" });
  } catch (error: any) {
    console.error(`❌ Failed to send password reset OTP email to ${toEmail}:`, error.message);
    logGmailAuthHint(error);
    throw error;
  }
}

/**
 * Clean date formatter for email templates ("MMM DD, YYYY")
 */
function formatEmailDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return dateStr;
  }
}

/**
 * Formats package plan display string (e.g. "Plan 2 ( 90 Days Package )")
 */
function getPackagePlanDisplay({
  packageLvl,
  description,
}: {
  packageLvl: string;
  description?: string;
}): string {
  if (description) {
    return `${packageLvl} ( ${description} )`;
  }
  const normalized = (packageLvl || "").trim().toLowerCase();
  if (normalized === "plan 1" || normalized === "plan1") return `${packageLvl} ( 30 Days Package )`;
  if (normalized === "plan 2" || normalized === "plan2") return `${packageLvl} ( 90 Days Package )`;
  if (normalized === "plan 3" || normalized === "plan3") return `${packageLvl} ( 180 Days Package )`;
  if (normalized === "plan 4" || normalized === "plan4") return `${packageLvl} ( 360 Days Package )`;
  return packageLvl;
}

/**
 * 1. Expire notify email (milestones: 20, 10, 0)
 * Subjects:
 * - 20: [JKT] Your service will expire in 20 days.
 * - 10: [JKT] Your service will expire in 10 days.
 * - 0:  [JKT] Your service expires today.
 */
export async function sendExpirationNotificationEmail(
  params: ExpirationNotificationParams
): Promise<void> {
  const { toEmail, adminName = DEFAULT_ADMIN_NAME, companyName, packageLvl, packageDescription, milestone, endDate } = params;
  const isExpired = milestone === 0;
  const dayLeftText = String(milestone);
  const formattedEndDate = formatEmailDate(endDate);
  const formattedPackagePlan = getPackagePlanDisplay({ packageLvl, description: packageDescription });

  let subject = "";
  let leadText = "";
  let headerTitle = "";
  let headerColor = "";

  if (milestone === FIRST_NOTICE_DAYS) {
    subject = "[JKT] Your service will expire in 20 days.";
    leadText = `This is a reminder that your service package will expire in <strong>20 days</strong>. Please review your subscription package and renew in advance to ensure uninterrupted recruitment service.`;
    headerTitle = "Service Expiration Notice (20 Days Left)";
    headerColor = WARNING_ORANGE; // Orange for day 20-11
  } else if (milestone === SECOND_NOTICE_DAYS) {
    subject = "[JKT] Your service will expire in 10 days.";
    leadText = `This is an important reminder that your service package will expire in <strong>10 days</strong>. Please renew your package soon to avoid any interruption to your job postings and applicants.`;
    headerTitle = "Service Expiration Notice (10 Days Left)";
    headerColor = URGENT_RED; // Red for day 0-10
  } else {
    subject = "[JKT] Your service expires today.";
    leadText = `Notice: Your service package expires <strong>today</strong> (${formattedEndDate}). Please renew your package immediately to maintain continuous access to your Admin Dashboard and active job posts.`;
    headerTitle = "Service Expires Today";
    headerColor = URGENT_RED; // Red for day 0-10
  }

  console.log(`\n========================================`);
  console.log(`📢 [SERVICE EXPIRY NOTIFICATION] Milestone: ${milestone} days`);
  console.log(`📢 Target Email: ${toEmail}`);
  console.log(`📢 Company: ${companyName}`);
  console.log(`📢 Subject: ${subject}`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: senderAddress(),
    to: toEmail,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
        <!-- Header -->
        ${noticeHeader({ color: headerColor, title: headerTitle })}

        <!-- Body -->
        <div style="padding: 28px 24px;">
          <p style="color: #334155; font-size: 15px; margin: 0 0 16px;">
            Dear <strong>${adminName}</strong>,
          </p>
          <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
            ${leadText}
          </p>

          <!-- Plan Details Card -->
          <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 20px; margin-bottom: 20px;">
            ${detailRow({
              label: "Package Plan:",
              value: formattedPackagePlan,
              valueStyle: DETAIL_VALUE_STYLE,
            })}

            ${detailRow({
              label: "Day Left:",
              value: `${dayLeftText} Days`,
              valueStyle: `font-size: 13px; font-weight: 600; color: ${headerColor};`,
            })}

            ${detailRow({
              label: "Expiration Date:",
              value: formattedEndDate,
              valueStyle: DETAIL_VALUE_STYLE,
              isLast: true,
            })}
          </div>

          <p style="color: #64748B; font-size: 13px; line-height: 1.5; margin: 0;">
            ${isExpired
              ? "To reactivate full service access, please contact our system administrator or submit a package renewal."
              : "To maintain uninterrupted access to candidate applications and job postings, please arrange for your renewal before the expiration date."
            }
          </p>
        </div>

        <!-- Footer -->
        ${noticeFooter()}
      </div>
    `,
  };

  try {
    await sendMailAndLog({ mailOptions, successLabel: "Expiration notification email" });
  } catch (error: any) {
    console.error(`❌ Failed to send expiration notification email to ${toEmail}:`, error.message);
    // Throw again so the notifier knows the email was NOT sent and does not
    // mark it as done (it will try again on the next check).
    throw error;
  }
}

/**
 * 2. Service renewal successful (package renew) email
 * Auto email sent to each company chief admin to confirm renewal and remind them of package expiration.
 */
export async function sendPackageRenewalSuccessEmail(
  params: RenewalSuccessParams
): Promise<void> {
  const { toEmail, adminName = DEFAULT_ADMIN_NAME, companyName, packageLvl, addDays, endDate, remainingDays } = params;
  const formattedEndDate = formatEmailDate(endDate);
  const subject = "[JKT] Service renewal successful";

  console.log(`\n========================================`);
  console.log(`🎉 [SERVICE RENEWAL SUCCESS EMAIL] Sending to: ${toEmail}`);
  console.log(`🎉 Company: ${companyName}`);
  console.log(`🎉 Renewed Package: ${packageLvl} (+${addDays} days)`);
  console.log(`🎉 New Expiry Date: ${formattedEndDate} (${remainingDays} days left)`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: senderAddress(),
    to: toEmail,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
        <!-- Header -->
        ${noticeHeader({ color: BRAND_GREEN, title: "Service Renewal Successful" })}

        <!-- Body -->
        <div style="padding: 28px 24px;">
          <p style="color: #334155; font-size: 15px; margin: 0 0 16px;">
            Dear <strong>${adminName}</strong>,
          </p>
          <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
            We are pleased to inform you that your service package renewal for <strong>${companyName}</strong> has been completed successfully! Your company recruitment portal and dashboard access are fully active.
          </p>

          <!-- Renewal Details Card -->
          <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 20px; margin-bottom: 20px;">
            ${detailRow({
              label: "Renewed Package:",
              value: getPackagePlanDisplay({ packageLvl }),
              valueStyle: DETAIL_VALUE_STYLE,
            })}

            ${detailRow({
              label: "New Expiration Date:",
              value: formattedEndDate,
              valueStyle: DETAIL_VALUE_STYLE,
            })}

            ${detailRow({
              label: "Total Days Remaining:",
              value: `${remainingDays} Days`,
              valueStyle: DETAIL_VALUE_STYLE,
              isLast: true,
            })}
          </div>

          <p style="color: #64748B; font-size: 13px; line-height: 1.5; margin: 0;">
            Thank you for continuing with JKT Recruit. If you have any inquiries, feel free to reach out to our system administrator.
          </p>
        </div>

        <!-- Footer -->
        ${noticeFooter()}
      </div>
    `,
  };

  try {
    await sendMailAndLog({ mailOptions, successLabel: "Renewal success email" });
  } catch (error: any) {
    console.error(`❌ Failed to send renewal success email to ${toEmail}:`, error.message);
  }
}

// The Mailer the core uses (plugged in by container.ts).
export const emailMailer: Mailer = {
  sendOtpEmail,
  sendPasswordResetOtpEmail,
  sendExpirationNotificationEmail,
  sendPackageRenewalSuccessEmail,
};
