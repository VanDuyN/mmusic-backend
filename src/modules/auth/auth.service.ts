import { randomBytes } from "node:crypto";
import type { Config } from "../../config.js";
import { HttpError } from "../../lib/http-error.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import type { SessionsRepository } from "./sessions.repository.js";
import { signToken, verifyToken } from "./tokens.js";
import type { User, UsersRepository } from "./users.repository.js";

/** Who is calling, and through which sign-in. */
export interface Session {
  id: string;
  user: User;
}

export class AuthService {
  // Checked when the email is unknown, so both failures take the same time and
  // response times do not reveal which emails have an account.
  private readonly decoyHash = hashPassword("no account uses this password");

  constructor(
    private readonly users: UsersRepository,
    private readonly sessions: SessionsRepository,
    private readonly config: Config,
  ) {}

  async register(input: { name: string; email: string; password: string }): Promise<void> {
    const passwordHash = await hashPassword(input.password);
    const user = await this.users.create({ name: input.name, email: input.email, passwordHash });
    if (!user) throw new HttpError(409, "This email is already registered");
  }

  async login(email: string, password: string): Promise<string> {
    const user = await this.users.findByEmail(email);
    const matches = await verifyPassword(password, user?.passwordHash ?? (await this.decoyHash));
    // Only for whoever knows the password: others learn nothing about the account.
    if (user?.locked && matches) throw new HttpError(403, "This account is locked");
    const sessionId =
      user && matches ? await this.sessions.create(user, this.newExpiry()) : undefined;
    if (!sessionId) throw new HttpError(401, "Incorrect email or password");
    return signToken({ sessionId, email }, this.config);
  }

  /** The session of this token, or undefined when it is not valid (any more). */
  async sessionOf(token: string): Promise<Session | undefined> {
    const claims = verifyToken(token, this.config);
    if (!claims) return undefined;
    const user = await this.sessions.userOf(claims.sessionId);
    return user && { id: claims.sessionId, user };
  }

  /**
   * A token that lasts the full time again, for the same session. The one it
   * replaces works until it expires, so an answer that gets lost costs nothing.
   */
  async renew({ id, user }: Session): Promise<string> {
    if (!(await this.sessions.extend(id, this.newExpiry()))) {
      throw new HttpError(401, "Sign in to continue");
    }
    return signToken({ sessionId: id, email: user.email }, this.config);
  }

  private newExpiry(): number {
    return Date.now() + this.config.jwtExpiresInSeconds * 1000;
  }

  /** Ends this sign-in only; other devices stay signed in. */
  async logout(session: Session): Promise<void> {
    await this.sessions.remove(session.id);
  }

  async rename(session: Session, name: string): Promise<User> {
    const user = await this.users.rename(session.user.id, name);
    if (!user) throw new HttpError(401, "Sign in to continue");
    return user;
  }

  /** Signs every other device out: whoever knew the old password may be on one. */
  async changePassword(session: Session, current: string, next: string): Promise<void> {
    const { user } = session;
    const wrong = new HttpError(403, "The current password is incorrect");
    if (!(await verifyPassword(current, user.passwordHash))) throw wrong;
    const changed = await this.users.changePassword(user, await hashPassword(next), session.id);
    if (!changed) throw wrong;
  }

  /**
   * For the operator, when someone has forgotten theirs: replaces it with a
   * random one, which is returned, and signs every device out.
   */
  async resetPassword(email: string): Promise<string> {
    const user = await this.users.findByEmail(email);
    if (!user) throw new HttpError(404, "No account has this email");
    const password = randomBytes(12).toString("base64url");
    if (!(await this.users.changePassword(user, await hashPassword(password)))) {
      throw new HttpError(409, "The account changed in the meantime, try again");
    }
    return password;
  }

  /**
   * For the operator: lets this account manage the catalogue and the accounts.
   * Makes the account when there is none, with a random password, which is returned.
   */
  async makeAdmin(email: string, name: string): Promise<string | undefined> {
    if (await this.users.setRole(email, "admin")) return undefined;
    const password = randomBytes(12).toString("base64url");
    await this.register({ name, email, password });
    await this.users.setRole(email, "admin");
    return password;
  }

  /** The account itself stays. Counts from the next request on. */
  async revokeAdmin(email: string): Promise<void> {
    if (!(await this.users.setRole(email, "user"))) {
      throw new HttpError(404, "No account has this email");
    }
  }

  /** For good, with the favourites, playlists and sessions of the account. */
  async deleteAccount({ user }: Session, password: string): Promise<void> {
    const isDeleted =
      (await verifyPassword(password, user.passwordHash)) && (await this.users.delete(user));
    if (!isDeleted) throw new HttpError(403, "The password is incorrect");
  }
}
