import type { Response } from "express";
import {
  ConflictError,
  DomainError,
  ForbiddenError,
  InvalidInputError,
  NotFoundError,
} from "../domain/errors.js";

// HTTP status for an error. Errors from the core get their own status;
// anything else is an unexpected server error (500).
export function statusOf(error: unknown): number {
  if (error instanceof InvalidInputError) return 400;
  if (error instanceof ForbiddenError) return 403;
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConflictError) return 409;
  return 500;
}

export function handleError({ res, error }: { res: Response; error: unknown }): Response {
  if (error instanceof DomainError) {
    return res.status(statusOf(error)).json({ message: error.message });
  }
  const message = error instanceof Error ? error.message : String(error);
  return res.status(500).json({ message });
}
