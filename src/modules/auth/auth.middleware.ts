import type { Request, RequestHandler } from "express";
import { HttpError } from "../../lib/http-error.js";
import type { AuthService } from "./auth.service.js";
import type { User } from "./users.repository.js";

const signedIn = new WeakMap<Request, User>();

/** Requires a valid `Authorization: Bearer <token>` header. */
export function authenticate(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get("authorization") ?? "")?.[1];
    const user = token ? await auth.userOf(token) : undefined;
    if (!user) throw new HttpError(401, "Sign in to continue");
    signedIn.set(req, user);
    next();
  };
}

export function currentUser(req: Request): User {
  const user = signedIn.get(req);
  if (!user) throw new Error("currentUser() used on a route without authenticate()");
  return user;
}

/**
 * The app names the account in the request body. The token decides who the
 * caller is, so the two have to agree.
 */
export function requireOwnEmail(req: Request, email: string): User {
  const user = currentUser(req);
  if (user.email !== email) throw new HttpError(403, "You can only access your own account");
  return user;
}
