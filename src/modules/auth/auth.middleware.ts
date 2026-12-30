import type { Request, RequestHandler } from "express";
import { HttpError } from "../../lib/http-error.js";
import type { AuthService, Session } from "./auth.service.js";
import type { User } from "./users.repository.js";

const signedIn = new WeakMap<Request, Session>();

/** Requires a valid `Authorization: Bearer <token>` header. */
export function authenticate(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get("authorization") ?? "")?.[1];
    const session = token ? await auth.sessionOf(token) : undefined;
    if (!session) throw new HttpError(401, "Sign in to continue");
    signedIn.set(req, session);
    next();
  };
}

/** Goes after `authenticate`. The role is read again for every request. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (currentSession(req).user.role !== "admin") {
    throw new HttpError(403, "Only administrators can do this");
  }
  next();
};

export function currentSession(req: Request): Session {
  const session = signedIn.get(req);
  if (!session) throw new Error("currentSession() used on a route without authenticate()");
  return session;
}

/**
 * The app names the account in the request body. The token decides who the
 * caller is, so the two have to agree.
 */
export function requireOwnEmail(req: Request, email: string): User {
  const { user } = currentSession(req);
  if (user.email !== email) throw new HttpError(403, "You can only access your own account");
  return user;
}
