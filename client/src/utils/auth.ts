import type { AdminUser } from "../services/authService.js";

const SESSION_KEY = "adminUser";
const CLIENT_PREVIEW_KEY = "adminClientPreview";

/**
 * Reads the currently logged-in admin from session storage.
 * Returns null if no one is logged in, or if the stored value is corrupt.
 */
export function getCurrentAdmin(): AdminUser | null {
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as AdminUser;
  } catch {
    // Corrupt/invalid session data - treat as logged out rather than crashing.
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
}

/**
 * Persists the admin's session after a successful login.
 */
export function setCurrentAdmin(admin: AdminUser): void {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(admin));
}

/**
 * Clears the admin's session on logout.
 */
export function clearCurrentAdmin(): void {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(CLIENT_PREVIEW_KEY);
}

/** Admin opened the public site from dashboard Client View. */
export function startAdminClientPreview(): void {
  sessionStorage.setItem(CLIENT_PREVIEW_KEY, "1");
}

export function clearAdminClientPreview(): void {
  sessionStorage.removeItem(CLIENT_PREVIEW_KEY);
}

export function isAdminClientPreview(): boolean {
  return sessionStorage.getItem(CLIENT_PREVIEW_KEY) === "1";
}