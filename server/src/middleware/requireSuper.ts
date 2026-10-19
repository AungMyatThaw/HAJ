import type { Request, Response, NextFunction } from "express";

// ─────────────────────────────────────────────────────────────────────────────
// TEMPORARY DEV STUB.
//
// This is the ONE place that decides "is the caller a super admin?".
// Super admin login is being built by someone else, so for now it lets every
// request through. While this stub is in place, anyone who can reach the server
// can call /api/super/*. That is OK on localhost, NOT OK on a shared server.
//
// When the login is ready, only THIS function changes (e.g. verify the token or
// session their login creates, and answer 401 otherwise). The routes, controller
// and dashboard stay exactly as they are.
// ─────────────────────────────────────────────────────────────────────────────
console.warn("⚠️  [requireSuper] DEV STUB active: /api/super/* is NOT protected yet.");

export function requireSuper(_req: Request, _res: Response, next: NextFunction): void {
  next();
}