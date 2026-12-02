import crypto from "crypto";

// Minimal signed token (HMAC-SHA256), like a tiny JWT, built on Node's crypto.
// Format: base64url(payload).base64url(signature)
// The server signs it at login; later requests prove who they are by sending it
// back in "Authorization: Bearer <token>". Nobody can change the payload
// without the secret, so they can't make themselves a super admin.
// (The standard npm package for this is `jsonwebtoken`, if you prefer it later.)

// The secret must have at least this many characters.
const MIN_SECRET_LENGTH = 16;

export interface TokenPayload {
  sub: number; // user id
  role: "super";
  exp: number; // expiry, Unix ms
}

// Read the secret lazily (not at import time), because dotenv may not have
// loaded yet when this module is first imported.
function getSecret(): string {
  const secret = process.env.SUPER_TOKEN_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error("SUPER_TOKEN_SECRET is missing or too short in the server .env file.");
  }
  return secret;
}

function sign(data: string): string {
  return crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
}

export function createToken({
  sub,
  role,
  ttlMs,
}: {
  sub: number;
  role: "super";
  ttlMs: number;
}): string {
  const payload: TokenPayload = { sub, role, exp: Date.now() + ttlMs };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  const expected = Buffer.from(sign(body));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as TokenPayload;
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null; // expired
    return payload;
  } catch {
    return null;
  }
}