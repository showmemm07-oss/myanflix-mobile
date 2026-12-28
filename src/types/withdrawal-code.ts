/**
 * The 6-digit withdrawal code (backend src/withdrawal-code, approved
 * 2026-10-05). The server keeps only a hash and judges every code; nothing
 * here ever holds one beyond the screen that is typing it.
 */

/** GET /users/me/withdrawal-code, and the answer of every route that changes the code. */
export interface WithdrawalCodeStatus {
  hasCode: boolean;
  /** ISO time the 15-minute lock opens again; null when not locked. */
  lockedUntil: string | null;
  /** 0..5 — 0 while locked, 5 when there is no code yet. */
  triesLeft: number;
  maxTries: number;
  /** ISO time the customer asked staff for a new code; null when no request waits. */
  supportAskedAt: string | null;
}

/** The stable `code` of every withdrawal-code refusal (backend withdrawal-code.errors.ts). */
export const WITHDRAWAL_CODE_ERROR = {
  NOT_SET: "WITHDRAWAL_CODE_NOT_SET",
  ALREADY_SET: "WITHDRAWAL_CODE_ALREADY_SET",
  REQUIRED: "WITHDRAWAL_CODE_REQUIRED",
  INVALID_FORMAT: "WITHDRAWAL_CODE_INVALID_FORMAT",
  WRONG: "WITHDRAWAL_CODE_WRONG",
  LOCKED: "WITHDRAWAL_CODE_LOCKED",
  TOO_EASY: "WITHDRAWAL_CODE_TOO_EASY",
  MISMATCH: "WITHDRAWAL_CODE_MISMATCH",
  SAME: "WITHDRAWAL_CODE_SAME",
} as const;
