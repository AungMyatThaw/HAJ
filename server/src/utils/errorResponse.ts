import type { Response } from "express";

export function handleError(
  res: Response,
  error: unknown
): Response {
  const message = error instanceof Error ? error.message : String(error);

  return res.status(500).json({ message });
}