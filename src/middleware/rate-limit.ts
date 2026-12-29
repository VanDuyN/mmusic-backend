import { type Options, rateLimit } from "express-rate-limit";

const MINUTE = 60 * 1000;

// Requests are counted per client address (req.ip). That is the socket address
// unless TRUST_PROXY_HOPS says otherwise, so X-Forwarded-For cannot dodge a limit.
const shared: Partial<Options> = {
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { status: false, success: "Too many attempts, try again later" },
};

/** Slows down password guessing. Only failures count, so normal sign-ins are never blocked. */
export function loginLimiter(limit: number) {
  return rateLimit({ ...shared, windowMs: 15 * MINUTE, limit, skipSuccessfulRequests: true });
}

/** Stops mass sign-ups. Every request counts, successful ones included. */
export function registerLimiter(limit: number) {
  return rateLimit({ ...shared, windowMs: 60 * MINUTE, limit, skipSuccessfulRequests: false });
}

/** Keeps one client from taking the whole server. */
export function apiLimiter(limit: number) {
  return rateLimit({
    ...shared,
    windowMs: MINUTE,
    limit,
    message: { status: false, success: "Too many requests, try again in a minute" },
  });
}
