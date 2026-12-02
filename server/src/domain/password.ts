import crypto from "crypto";

// Password hashing with Node's built-in scrypt

// Random salt size in bytes (16 bytes = 32 hex characters).
const SALT_BYTES = 16;

// scrypt output size in bytes (64 bytes = 128 hex characters).
const HASH_KEY_LENGTH_BYTES = 64;

export function hashPassword(password: string): string{
	const salt = crypto.randomBytes(SALT_BYTES).toString("hex");
	const hash = crypto.scryptSync(password, salt, HASH_KEY_LENGTH_BYTES).toString("hex");

	return `${salt}:${hash}`;
}

export function verifyPassword({
	password,
	stored,
}: {
	password: string;
	stored: string | null | undefined;
}): boolean {
	if (!stored) return false;
	const [salt, hash] = stored.split(":")
	if (!salt || !hash ) return false;

	const candidate = crypto.scryptSync(password, salt, HASH_KEY_LENGTH_BYTES);
	const expected = Buffer.from(hash, "hex");

	return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

// hashPassword() output is "<32 hex salt>:<128 hex hash>".
const HASH_FORMAT = /^[0-9a-f]{32}:[0-9a-f]{128}$/i;

export function isHashedPassword(value: string): boolean {
	return HASH_FORMAT.test(value);
}

// Check a login password against the stored value.
// Old accounts were imported with plaintext passwords. They are accepted only
// while the stored value is NOT a hash, so the hash string itself can never be
// used as a password. needsUpgrade = true means: save a real hash now.
export function checkLoginPassword({
	password,
	stored,
}: {
	password: string;
	stored: string | null | undefined;
}): { ok: boolean; needsUpgrade: boolean } {
	if (verifyPassword({ password, stored })) return { ok: true, needsUpgrade: false };
	if (stored && !isHashedPassword(stored) && stored === password) {
		return { ok: true, needsUpgrade: true };
	}
	return { ok: false, needsUpgrade: false };
}

// Used by the JSON importers: old data files contain plaintext passwords, but
// re-running an import after passwords were hashed must not hash a hash again.
export function hashPasswordIfPlain(value: string): string {
	return isHashedPassword(value) ? value : hashPassword(value);
}