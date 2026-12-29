import type { Config } from "../../config.js";
import { HttpError } from "../../lib/http-error.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { signToken, verifyToken } from "./tokens.js";
import type { User, UsersRepository } from "./users.repository.js";

export class AuthService {
  // Checked when the email is unknown, so both failures take the same time and
  // response times do not reveal which emails have an account.
  private readonly decoyHash = hashPassword("no account uses this password");

  constructor(
    private readonly users: UsersRepository,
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
    if (!user || !matches) throw new HttpError(401, "Incorrect email or password");
    return signToken({ userId: user.id, email: user.email }, this.config);
  }

  /** Whose token this is, or undefined when it is not valid (any more). */
  async userOf(token: string): Promise<User | undefined> {
    const claims = verifyToken(token, this.config);
    // Look the user up as well: a token can outlive the account it was issued for.
    return claims ? await this.users.findById(claims.userId) : undefined;
  }
}
