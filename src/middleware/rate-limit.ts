import { rateLimit } from "express-rate-limit";

/** Slows down password guessing: a limited number of failed attempts per address. */
export function authLimiter(limit: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { status: false, success: "Too many attempts, try again in a few minutes" },
  });
}
