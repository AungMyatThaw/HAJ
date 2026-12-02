// Rules and errors for login, registration and password reset.
import { DomainError, ForbiddenError } from "./errors.js";

// Simple email format check: "something@something.something".
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Password length rule for register / reset by email.
export const MIN_PASSWORD_LENGTH = 8;

// Package length (days) used when no package level is given.
export const DEFAULT_PACKAGE_DAYS = 30;

// Wrong username or password (HTTP 401).
// errorResponse.ts does not know 401, so the auth controller maps it itself.
export class InvalidCredentialsError extends DomainError {}

// The admin's company plan is not active (HTTP 403 with code "COMPANY_INACTIVE").
export class CompanyInactiveError extends ForbiddenError {
  readonly code = "COMPANY_INACTIVE";
}
