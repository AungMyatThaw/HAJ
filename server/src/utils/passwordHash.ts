import crypto from "crypto";

// Password hashing with Node's built-in scrypt

export function hashPassword(password: string): string{
	const salt = crypto.randomBytes(16).toString("hex");
	const hash = crypto.scryptSync(password, salt, 64).toString("hex");

	return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
	const [salt, hash] = stored.split(":")
	if (!salt || !hash ) return false;

	const candidate = crypto.scryptSync(password, salt, 64);
	const expected = Buffer.from(hash, "hex");

	return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

// hashPassword() output is "<32 hex salt>:<128 hex hash>".
const HASH_FORMAT = /^[0-9a-f]{32}:[0-9a-f]{128}$/i;

export function isHashedPassword(value: string): boolean {
	return HASH_FORMAT.test(value);
}

// Used by the JSON importers: old data files contain plaintext passwords, but
// re-running an import after passwords were hashed must not hash a hash again.
export function hashPasswordIfPlain(value: string): string {
	return isHashedPassword(value) ? value : hashPassword(value);
}