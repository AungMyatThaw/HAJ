import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";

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
        <div style="background: #2563EB; padding: 32px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">JKT Recruit</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">Admin Registration Request</p>
        </div>
        <!-- Body -->
        <div style="padding: 32px 24px;">
          <p style="color: #374151; font-size: 15px; margin: 0 0 16px;">
            Hi, we have received your registration request for <strong>${toEmail}</strong>.
          </p>
          <div style="background: #FFF7ED; border: 1px solid #FED7AA; border-radius: 10px; padding: 20px; text-align: center; margin: 24px 0;">
            <p style="color: #C2410C; font-size: 16px; font-weight: 700; margin: 0 0 8px;">⏳ Pending Admin Approval</p>
            <p style="color: #78350F; font-size: 13px; margin: 0;">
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
 * Sends an OTP verification email to the given address.
 * @param toEmail  - recipient email
 * @param otp      - 6-digit OTP code
 * @param sid      - optional register session ID to embed as a link back to Step 3
 */
export async function sendOtpEmail(toEmail: string, otp: string, sid?: string): Promise<void> {
  // Always log OTP to server console for easy debugging/development testing
  console.log(`\n========================================`);
  console.log(`🔑 [OTP CODE] Target Email: ${toEmail}`);
  console.log(`🔑 [OTP CODE] Code: ${otp}`);
  if (sid) console.log(`🔗 [OTP LINK] ?sid=${sid}`);
  console.log(`========================================\n`);

  const clientBaseUrl = process.env.CLIENT_URL || "http://localhost:5173";
  const registerLink = sid
    ? `${clientBaseUrl}/register?sid=${encodeURIComponent(sid)}`
    : null;

  const mailOptions = {
    from: `"JKT Recruit" <${process.env.EMAIL_FROM}>`,
    to: toEmail,
    subject: "JKT Recruit - Your Registration OTP Code",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
        <!-- Header -->
        <div style="background: #2563EB; padding: 32px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">
            JKT Recruit
          </h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">
            Admin Registration — OTP Verification
          </p>
        </div>

        <!-- Body -->
        <div style="padding: 32px 24px;">
          <p style="color: #374151; font-size: 15px; margin: 0 0 8px;">
            Your registration request has been <strong style="color:#16A34A;">approved</strong>! 🎉
          </p>
          <p style="color: #374151; font-size: 14px; margin: 0 0 20px;">
            Use the OTP code below to complete your registration. This code is valid for <strong>48 hours</strong>.
          </p>

          <!-- OTP Box -->
          <div style="background: #EFF6FF; border: 2px dashed #2563EB; border-radius: 10px; padding: 24px; text-align: center; margin: 0 0 24px;">
            <p style="color: #6B7280; font-size: 13px; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 1px;">
              Your OTP Code
            </p>
            <span style="font-size: 42px; font-weight: 900; color: #2563EB; letter-spacing: 10px; font-family: monospace;">
              ${otp}
            </span>
          </div>

          ${registerLink ? `
          <!-- CTA Button -->
          <div style="text-align: center; margin-bottom: 24px;">
            <a href="${registerLink}" target="_self"
              style="display: inline-block; background-color: #2563EB; color: #ffffff; padding: 14px 28px; font-size: 15px; font-weight: bold; text-decoration: none; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
              ✅ Continue Registration (Step 3: OTP)
            </a>
            <p style="color: #94A3B8; font-size: 11px; margin-top: 12px;">
              💡 If you still have the registration page open in your browser, it will
              <strong>automatically advance to Step 3</strong> — you don't need to click this link.
              Only use this link if you <strong>closed the browser tab</strong>.
            </p>
            <p style="color: #94A3B8; font-size: 11px; margin-top: 4px;">
              Or open this link: <a href="${registerLink}" style="color: #2563EB;">${registerLink}</a>
            </p>
          </div>
          ` : ""}

          <p style="color: #6B7280; font-size: 13px; margin: 0;">
            If you did not request admin registration on JKT Recruit, you can safely ignore this email.
          </p>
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
    console.log(`\u2709\ufe0f OTP email successfully sent to ${toEmail}`);
    console.log(`   Message ID: ${info.messageId}`);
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
        <div style="background: #2563EB; padding: 24px; text-align: center;">
          <h2 style="color: #ffffff; margin: 0; font-size: 20px;">Admin Registration Request</h2>
          <p style="color: rgba(255,255,255,0.9); margin: 6px 0 0; font-size: 13px;">Action Required by System Admin</p>
        </div>
        <div style="padding: 24px;">
          <p style="color: #334155; font-size: 14px; margin: 0 0 16px;">
            A new user is requesting to register an Admin Account on JKT Recruit:
          </p>
          <div style="background: #EFF6FF; border: 1px solid #BFDBFE; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
            <p style="margin: 0; font-size: 13px; color: #1E40AF;"><strong>Requesting Admin Email:</strong> ${registeringEmail}</p>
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
        <!-- Header: Purple/Violet theme — different from blue registration emails -->
        <div style="background: linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%); padding: 32px 24px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">JKT Recruit</h1>
          <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">Password Reset — OTP Verification</p>
        </div>

        <!-- Body -->
        <div style="padding: 32px 24px;">
          <p style="color: #374151; font-size: 15px; margin: 0 0 8px;">
            We received a request to <strong>reset the password</strong> for your account associated with
            <a href="mailto:${toEmail}" style="color: #7C3AED;">${toEmail}</a>.
          </p>
          <p style="color: #374151; font-size: 14px; margin: 0 0 20px;">
            Use the OTP code below to verify your identity and proceed with resetting your password.
            This code is valid for <strong>48 hours</strong>.
          </p>

          <!-- OTP Box: Purple dashed border -->
          <div style="background: #F5F3FF; border: 2px dashed #7C3AED; border-radius: 10px; padding: 24px; text-align: center; margin: 0 0 24px;">
            <p style="color: #6B7280; font-size: 12px; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 2px;">
              Your Password Reset Code
            </p>
            <span style="font-size: 42px; font-weight: 900; color: #7C3AED; letter-spacing: 10px; font-family: monospace;">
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
