import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";
import tls from "tls";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env.login") });

// Create reusable transporter using Gmail SMTP
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtp.gmail.com",
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: false, // TLS
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

/**
 * Sends an OTP verification email to the given address.
 */
/**
 * Sends a "please wait for admin approval" email to the registering user.
 */
export async function sendPleaseWaitEmail(toEmail: string): Promise<void> {
  console.log(`\n========================================`);
  console.log(`📬 [PLEASE WAIT EMAIL] Sending to: ${toEmail}`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: `"JKT Recruit" <${process.env.EMAIL_FROM}>`,
    to: toEmail,
    subject: "JKT Recruit - Registration Request Received",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
        <!-- Header -->
        <div style="background: #16A34A; padding: 32px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">JKT Recruit</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">Admin Registration Request</p>
        </div>
        <!-- Body -->
        <div style="padding: 32px 24px;">
          <p style="color: #374151; font-size: 15px; margin: 0 0 16px;">
            Hi, we have received your registration request for <strong>${toEmail}</strong>.
          </p>
          <div style="background: #FEFCE8; border: 1px solid #FDE047; border-radius: 10px; padding: 20px; text-align: center; margin: 24px 0;">
            <p style="color: #854D0E; font-size: 16px; font-weight: 700; margin: 0 0 8px;">⏳ Pending Admin Approval</p>
            <p style="color: #713F12; font-size: 13px; margin: 0;">
              Your request is currently being reviewed by our system administrator.<br/>
              Once approved, you will receive a separate email with your OTP verification code.
            </p>
          </div>
          <p style="color: #6B7280; font-size: 13px; margin: 0;">
            If you did not make this request, you can safely ignore this email.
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
    const info = await transporter.sendMail(mailOptions);
    console.log(`\u2709\ufe0f Please-wait email successfully sent to ${toEmail}`);
    console.log(`   Message ID: ${info.messageId}`);
  } catch (error: any) {
    console.error(`\u274c Failed to send please-wait email to ${toEmail}`);
    console.error(`   Error code: ${error.code}`);
    console.error(`   Error message: ${error.message}`);
    console.error(`   Full error:`, error);
    // Non-critical: don't rethrow — registration flow should still proceed
  }
}

/**
 * Checks via Gmail IMAP whether Google's mailer-daemon returned
 * an "Address not found" bounce for the specified email.
 */
export async function checkGmailDeliveryBounce(targetEmail: string, waitMs = 3800): Promise<string | null> {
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
          setTimeout(() => { try { client?.destroy(); } catch (_) {} }, 200);
        }
        resolve(result);
      }
    };

    const hardTimeout = setTimeout(() => {
      finish(null);
    }, 12000);

    try {
      client = tls.connect(993, "imap.gmail.com", { rejectUnauthorized: false });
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
          const recentUids = uids.slice(-10);
          buffer = "";
          client?.write(`z4 FETCH ${recentUids.join(",")} (BODY[HEADER.FIELDS (DATE SUBJECT TO FROM)] BODY[TEXT]<0.2000>)\r\n`);
        } else {
          if (attempts === 0) {
            attempts++;
            setTimeout(searchBounces, 1500);
          } else {
            finish(null);
          }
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
          if (attempts === 0) {
            attempts++;
            setTimeout(searchBounces, 1500);
          } else {
            finish(null);
          }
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
export async function sendOtpEmail(toEmail: string, otp: string, sid?: string, packageLevel?: number | string, isResend?: boolean): Promise<void> {
  // Always log OTP to server console for easy debugging/development testing
  console.log(`\n========================================`);
  console.log(`🔑 [OTP CODE] Target Email: ${toEmail}`);
  console.log(`🔑 [OTP CODE] Code: ${otp}`);
  if (packageLevel) console.log(`📦 [PACKAGE LEVEL]: ${packageLevel} Days`);
  if (sid) console.log(`🔗 [REGISTRATION LINK] ?sid=${sid}`);
  if (isResend) console.log(`🔄 [REQUEST NEW OTP] (Resend request - registration button omitted)`);
  console.log(`========================================\n`);

  const clientBaseUrl = process.env.CLIENT_URL || "http://localhost:5173";
  const registerLink = sid
    ? `${clientBaseUrl}/register?sid=${encodeURIComponent(sid)}`
    : null;

  const packageText = packageLevel ? `${packageLevel} Days Package` : "Chief Admin Package";

  const mailOptions = {
    from: `"JKT Recruit" <${process.env.EMAIL_FROM}>`,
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
    const info = await transporter.sendMail(mailOptions);
    console.log(`✉️ OTP email successfully sent to ${toEmail}`);
    console.log(`   Message ID: ${info.messageId}`);

    // If recipient is a Gmail address and Gmail SMTP is used, verify deliverability against Google's bounce subsystem
    const host = (process.env.EMAIL_HOST || "").toLowerCase();
    if ((toEmail.toLowerCase().includes("@gmail.com") || toEmail.toLowerCase().includes("@googlemail.com")) && (host.includes("gmail") || host === "smtp.gmail.com")) {
      console.log(`🔍 Checking Google mail delivery bounce for ${toEmail}...`);
      const bounceError = await checkGmailDeliveryBounce(toEmail);
      if (bounceError) {
        console.warn(`🚨 Mail delivery bounce detected for ${toEmail}:`, bounceError);
        throw new Error(bounceError);
      }
      console.log(`✅ No bounce detected for ${toEmail}. Recipient mailbox is valid.`);
    }
  } catch (error: any) {
    console.error(`\u274c Failed to send OTP email to ${toEmail}:`, error.message);
    if (error.code === "EAUTH") {
      console.error(
        `\ud83d\udc49 GMAIL AUTH ERROR: Please set a valid Gmail App Password in server/.env (EMAIL_PASS).`
      );
    }
    throw error;
  }
}

/**
 * Sends a registration approval request email to system admin (from .env).
 */
export async function sendRegistrationApprovalRequestEmail(registeringEmail: string): Promise<string> {
  const systemAdminEmail = process.env.EMAIL_FROM || process.env.EMAIL_USER || "mtk181125@gmail.com";
  const serverBaseUrl = process.env.SERVER_URL || "http://localhost:5000";
  const approvalUrl = `${serverBaseUrl}/api/approve-registration?email=${encodeURIComponent(registeringEmail)}`;
  const rejectUrl   = `${serverBaseUrl}/api/reject-registration?email=${encodeURIComponent(registeringEmail)}`;

  console.log(`\n========================================`);
  console.log(`📩 [APPROVAL REQUEST] New Admin Registration Request`);
  console.log(`📩 [REGISTERING ADMIN EMAIL]: ${registeringEmail}`);
  console.log(`📩 [SYSTEM ADMIN APPROVER EMAIL (.env)]: ${systemAdminEmail}`);
  console.log(`🔗 [APPROVE LINK]: ${approvalUrl}`);
  console.log(`🔗 [REJECT  LINK]: ${rejectUrl}`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: `"JKT Recruit System" <${systemAdminEmail}>`,
    to: systemAdminEmail,
    subject: `[Admin Approval Required] Registration Request from ${registeringEmail}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
        <div style="background: #16A34A; padding: 24px; text-align: center;">
          <h2 style="color: #ffffff; margin: 0; font-size: 20px;">Admin Registration Request</h2>
          <p style="color: rgba(255,255,255,0.9); margin: 6px 0 0; font-size: 13px;">Action Required by System Admin</p>
        </div>
        <div style="padding: 24px;">
          <p style="color: #334155; font-size: 14px; margin: 0 0 16px;">
            A new user is requesting to register an Admin Account on JKT Recruit:
          </p>
          <div style="background: #F1F5F9; border: 1px solid #E2E8F0; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
            <p style="margin: 0; font-size: 13px; color: #1E293B;"><strong>Requesting Admin Email:</strong> ${registeringEmail}</p>
          </div>
          <p style="color: #475569; font-size: 13px; margin-bottom: 20px;">
            Please click <strong>Approve</strong> to allow this registration (an OTP will be sent to the user),
            or click <strong>Reject</strong> to deny it (the user will be notified and returned to Step 1).
          </p>
          <!-- Action Buttons -->
          <div style="text-align: center; margin: 24px 0; display: flex; gap: 16px; justify-content: center; flex-wrap: wrap;">
            <a href="${approvalUrl}" target="_blank"
              style="display: inline-block; background-color: #16A34A; color: #ffffff; padding: 14px 28px; font-size: 15px; font-weight: bold; text-decoration: none; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); margin: 4px;">
              &#10004; Approve
            </a>
            <a href="${rejectUrl}" target="_blank"
              style="display: inline-block; background-color: #DC2626; color: #ffffff; padding: 14px 28px; font-size: 15px; font-weight: bold; text-decoration: none; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); margin: 4px;">
              &#10008; Reject
            </a>
          </div>
          <p style="color: #94A3B8; font-size: 11px; text-align: center; margin-top: 8px;">
            Approve link: <a href="${approvalUrl}" style="color: #16A34A;">${approvalUrl}</a>
          </p>
          <p style="color: #94A3B8; font-size: 11px; text-align: center; margin-top: 4px;">
            Reject link: <a href="${rejectUrl}" style="color: #DC2626;">${rejectUrl}</a>
          </p>
        </div>
      </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`✉️ Registration approval request email sent to system admin ${systemAdminEmail}`);
  } catch (error: any) {
    console.warn(`⚠️ Failed to deliver approval email via SMTP, but link is logged above for testing.`);
  }

  return systemAdminEmail;
}

/**
 * Sends a rejection notification email to the registering user.
 */
export async function sendRejectionEmail(toEmail: string): Promise<void> {
  console.log(`\n========================================`);
  console.log(`❌ [REJECTION EMAIL] Sending to: ${toEmail}`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: `"JKT Recruit" <${process.env.EMAIL_FROM}>`,
    to: toEmail,
    subject: "JKT Recruit - Registration Request Not Approved",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
        <!-- Header -->
        <div style="background: #DC2626; padding: 32px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">JKT Recruit</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">Registration Request Update</p>
        </div>
        <!-- Body -->
        <div style="padding: 32px 24px;">
          <p style="color: #374151; font-size: 15px; margin: 0 0 16px;">
            Hi, we regret to inform you that your registration request for <strong>${toEmail}</strong> has not been approved.
          </p>
          <div style="background: #FEF2F2; border: 1px solid #FCA5A5; border-radius: 10px; padding: 20px; text-align: center; margin: 24px 0;">
            <p style="color: #DC2626; font-size: 16px; font-weight: 700; margin: 0 0 8px;">&#10060; Registration Not Approved</p>
            <p style="color: #7F1D1D; font-size: 13px; margin: 0;">
              Your registration request was reviewed and rejected by the system administrator.<br/>
              If you believe this is a mistake, please contact the system admin directly.
            </p>
          </div>
          <p style="color: #6B7280; font-size: 13px; margin: 0;">
            You may submit a new registration request if you have a valid reason to register.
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
    const info = await transporter.sendMail(mailOptions);
    console.log(`✉️ Rejection email successfully sent to ${toEmail}`);
    console.log(`   Message ID: ${info.messageId}`);
  } catch (error: any) {
    console.error(`❌ Failed to send rejection email to ${toEmail}:`, error.message);
    // Non-critical: don't rethrow
  }
}

/**
 * Sends a password reset OTP email (purple/violet theme — distinct from registration).
 * @param toEmail  - recipient email
 * @param otp      - 6-digit OTP code
 */
export async function sendPasswordResetOtpEmail(toEmail: string, otp: string): Promise<void> {
  console.log(`\n========================================`);
  console.log(`🔐 [PASSWORD RESET OTP] Target Email: ${toEmail}`);
  console.log(`🔐 [PASSWORD RESET OTP] Code: ${otp}`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: `"JKT Recruit" <${process.env.EMAIL_FROM}>`,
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
    const info = await transporter.sendMail(mailOptions);
    console.log(`✉️ Password reset OTP email successfully sent to ${toEmail}`);
    console.log(`   Message ID: ${info.messageId}`);
  } catch (error: any) {
    console.error(`❌ Failed to send password reset OTP email to ${toEmail}:`, error.message);
    if (error.code === "EAUTH") {
      console.error(`👉 GMAIL AUTH ERROR: Please set a valid Gmail App Password in server/.env (EMAIL_PASS).`);
    }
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
function getPackagePlanDisplay(packageLvl: string, description?: string): string {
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

export interface ExpirationNotificationParams {
  toEmail: string;
  adminName?: string;
  companyName: string;
  packageLvl: string;
  packageDescription?: string;
  remainingDays: number;
  milestone: 20 | 10 | 0;
  endDate: string;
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
  const { toEmail, adminName = "Chief Admin", companyName, packageLvl, packageDescription, milestone, endDate } = params;
  const isExpired = milestone === 0;
  const dayLeftText = String(milestone);
  const formattedEndDate = formatEmailDate(endDate);
  const formattedPackagePlan = getPackagePlanDisplay(packageLvl, packageDescription);

  let subject = "";
  let leadText = "";
  let headerTitle = "";
  let headerColor = "";

  if (milestone === 20) {
    subject = "[JKT] Your service will expire in 20 days.";
    leadText = `This is a reminder that your service package will expire in <strong>20 days</strong>. Please review your subscription package and renew in advance to ensure uninterrupted recruitment service.`;
    headerTitle = "Service Expiration Notice (20 Days Left)";
    headerColor = "#D97706"; // Orange for day 20-11
  } else if (milestone === 10) {
    subject = "[JKT] Your service will expire in 10 days.";
    leadText = `This is an important reminder that your service package will expire in <strong>10 days</strong>. Please renew your package soon to avoid any interruption to your job postings and applicants.`;
    headerTitle = "Service Expiration Notice (10 Days Left)";
    headerColor = "#DC2626"; // Red for day 0-10
  } else {
    subject = "[JKT] Your service expires today.";
    leadText = `Notice: Your service package expires <strong>today</strong> (${formattedEndDate}). Please renew your package immediately to maintain continuous access to your Admin Dashboard and active job posts.`;
    headerTitle = "Service Expires Today";
    headerColor = "#DC2626"; // Red for day 0-10
  }

  console.log(`\n========================================`);
  console.log(`📢 [SERVICE EXPIRY NOTIFICATION] Milestone: ${milestone} days`);
  console.log(`📢 Target Email: ${toEmail}`);
  console.log(`📢 Company: ${companyName}`);
  console.log(`📢 Subject: ${subject}`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: `"JKT Recruit" <${process.env.EMAIL_FROM}>`,
    to: toEmail,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
        <!-- Header -->
        <div style="background: ${headerColor}; padding: 28px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">JKT Recruit</h1>
          <p style="color: rgba(255,255,255,0.9); margin: 6px 0 0; font-size: 14px;">${headerTitle}</p>
        </div>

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
            <div style="margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E2E8F0; padding-bottom: 10px;">
              <span style="font-size: 13px; color: #64748B; font-weight: 600;">Package Plan:</span>
              <span style="font-size: 13px; font-weight: 500; color: #1E293B;">${formattedPackagePlan}</span>
            </div>

            <div style="margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E2E8F0; padding-bottom: 10px;">
              <span style="font-size: 13px; color: #64748B; font-weight: 600;">Day Left:</span>
              <span style="font-size: 13px; font-weight: 600; color: ${headerColor};">${dayLeftText} Days</span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span style="font-size: 13px; color: #64748B; font-weight: 600;">Expiration Date:</span>
              <span style="font-size: 13px; font-weight: 500; color: #1E293B;">${formattedEndDate}</span>
            </div>
          </div>

          <p style="color: #64748B; font-size: 13px; line-height: 1.5; margin: 0;">
            ${isExpired
              ? "To reactivate full service access, please contact our system administrator or submit a package renewal."
              : "To maintain uninterrupted access to candidate applications and job postings, please arrange for your renewal before the expiration date."
            }
          </p>
        </div>

        <!-- Footer -->
        <div style="background: #F8FAFC; padding: 16px 24px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="color: #94A3AF; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} JKT Recruit. All rights reserved.</p>
        </div>
      </div>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`✉️ Expiration notification email successfully sent to ${toEmail}`);
    console.log(`   Message ID: ${info.messageId}`);
  } catch (error: any) {
    console.error(`❌ Failed to send expiration notification email to ${toEmail}:`, error.message);
  }
}

export interface RenewalSuccessParams {
  toEmail: string;
  adminName?: string;
  companyName: string;
  packageLvl: string;
  addDays: number;
  startDate: string;
  endDate: string;
  remainingDays: number;
}

/**
 * 2. Service renewal successful (package renew) email
 * Auto email sent to each company chief admin to confirm renewal and remind them of package expiration.
 */
export async function sendPackageRenewalSuccessEmail(
  params: RenewalSuccessParams
): Promise<void> {
  const { toEmail, adminName = "Chief Admin", companyName, packageLvl, addDays, endDate, remainingDays } = params;
  const formattedEndDate = formatEmailDate(endDate);
  const subject = "[JKT] Service renewal successful";

  console.log(`\n========================================`);
  console.log(`🎉 [SERVICE RENEWAL SUCCESS EMAIL] Sending to: ${toEmail}`);
  console.log(`🎉 Company: ${companyName}`);
  console.log(`🎉 Renewed Package: ${packageLvl} (+${addDays} days)`);
  console.log(`🎉 New Expiry Date: ${formattedEndDate} (${remainingDays} days left)`);
  console.log(`========================================\n`);

  const mailOptions = {
    from: `"JKT Recruit" <${process.env.EMAIL_FROM}>`,
    to: toEmail,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
        <!-- Header -->
        <div style="background: #16A34A; padding: 28px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">JKT Recruit</h1>
          <p style="color: rgba(255,255,255,0.9); margin: 6px 0 0; font-size: 14px;">Service Renewal Successful</p>
        </div>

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
            <div style="margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E2E8F0; padding-bottom: 10px;">
              <span style="font-size: 13px; color: #64748B; font-weight: 600;">Renewed Package:</span>
              <span style="font-size: 13px; font-weight: 500; color: #1E293B;">${getPackagePlanDisplay(packageLvl)}</span>
            </div>

            <div style="margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E2E8F0; padding-bottom: 10px;">
              <span style="font-size: 13px; color: #64748B; font-weight: 600;">New Expiration Date:</span>
              <span style="font-size: 13px; font-weight: 500; color: #1E293B;">${formattedEndDate}</span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span style="font-size: 13px; color: #64748B; font-weight: 600;">Total Days Remaining:</span>
              <span style="font-size: 13px; font-weight: 500; color: #1E293B;">${remainingDays} Days</span>
            </div>
          </div>

          <p style="color: #64748B; font-size: 13px; line-height: 1.5; margin: 0;">
            Thank you for continuing with JKT Recruit. If you have any inquiries, feel free to reach out to our system administrator.
          </p>
        </div>

        <!-- Footer -->
        <div style="background: #F8FAFC; padding: 16px 24px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="color: #94A3AF; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} JKT Recruit. All rights reserved.</p>
        </div>
      </div>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`✉️ Renewal success email successfully sent to ${toEmail}`);
    console.log(`   Message ID: ${info.messageId}`);
  } catch (error: any) {
    console.error(`❌ Failed to send renewal success email to ${toEmail}:`, error.message);
  }
}

