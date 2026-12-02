// Errors thrown by the core (domain rules and services).
// They say WHAT went wrong, not which HTTP status to send.
// controllers/errorResponse.ts turns them into HTTP status codes.

export class DomainError extends Error {}

// The input is wrong (HTTP 400).
export class InvalidInputError extends DomainError {}

// The user may not do this (HTTP 403).
export class ForbiddenError extends DomainError {}

// The thing does not exist (HTTP 404).
export class NotFoundError extends DomainError {}

// The request clashes with the current data (HTTP 409).
export class ConflictError extends DomainError {}
