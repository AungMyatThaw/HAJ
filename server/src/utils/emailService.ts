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
    if (toEmail.toLowerCase().includes("@gmail.com") && (host.includes("gmail") || host === "smtp.gmail.com")) {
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
