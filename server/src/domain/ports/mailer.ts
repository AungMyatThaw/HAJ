import { definePort } from "../port.js";

export interface OtpEmailInput {
  toEmail: string;
  otp: string;
  sid?: string;
  packageLvl?: number | string;
  isResend?: boolean;
}

export interface PasswordResetOtpEmailInput {
  toEmail: string;
  otp: string;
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

// Sends the emails the app needs. The real one is infrastructure/emailService.ts.
export interface Mailer {
  sendOtpEmail(input: OtpEmailInput): Promise<void>;
  sendPasswordResetOtpEmail(input: PasswordResetOtpEmailInput): Promise<void>;
  sendExpirationNotificationEmail(input: ExpirationNotificationParams): Promise<void>;
  sendPackageRenewalSuccessEmail(input: RenewalSuccessParams): Promise<void>;
}

export const mailer = definePort<Mailer>("Mailer");
