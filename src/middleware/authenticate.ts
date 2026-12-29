import type { Request, RequestHandler } from "express";
import type { Config } from "../config.js";
import { HttpError } from "../lib/http-error.js";
import { verifyToken } from "../modules/auth/tokens.js";
import type { User, UsersRepository } from "../modules/auth/users.repository.js";

const signedIn = new WeakMap<Request, User>();

/** Requires a valid `Authorization: Bearer <token>` header. */
export function authenticate(users: UsersRepository, config: Config): RequestHandler {
  return async (req, _res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get("authorization") ?? "")?.[1];
    const claims = token ? verifyToken(token, config) : null;
    // Look the user up as well: a token can outlive the account it was issued for.
    const user = claims ? await users.findById(claims.userId) : undefined;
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
