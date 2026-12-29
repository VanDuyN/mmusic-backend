import { beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.js";
import { AuthService } from "../../src/modules/auth/auth.service.js";
import type { SessionsRepository } from "../../src/modules/auth/sessions.repository.js";
import { signToken } from "../../src/modules/auth/tokens.js";
import type { User, UsersRepository } from "../../src/modules/auth/users.repository.js";

/** Accounts in a map instead of a database. */
class FakeUsers implements Pick<UsersRepository, "findByEmail" | "findById" | "create"> {
  readonly rows = new Map<string, User>();

  async findByEmail(email: string) {
    return [...this.rows.values()].find((user) => user.email === email);
  }

  async findById(id: string) {
    return this.rows.get(id);
  }

  async create(input: Pick<User, "name" | "email" | "passwordHash">) {
    if (await this.findByEmail(input.email)) return undefined;
    const user: User = { ...input, id: `user-${this.rows.size + 1}`, image: "" };
    this.rows.set(user.id, user);
    return user;
  }
}

/** Sessions in a map from session to user. */
class FakeSessions implements Pick<SessionsRepository, "create" | "userOf" | "remove"> {
  readonly rows = new Map<string, User>();

  async create(user: User) {
    const id = `session-${this.rows.size + 1}`;
    this.rows.set(id, user);
    return id;
  }

  async userOf(id: string) {
    return this.rows.get(id);
  }

  async remove(id: string) {
    this.rows.delete(id);
  }
}

const config = loadConfig({ NODE_ENV: "test" });
const account = { name: "Linh", email: "linh@example.com", password: "a long password" };

describe("AuthService", () => {
  let users: FakeUsers;
  let sessions: FakeSessions;
  let auth: AuthService;

  beforeEach(() => {
    users = new FakeUsers();
    sessions = new FakeSessions();
    auth = new AuthService(
      users as unknown as UsersRepository,
      sessions as unknown as SessionsRepository,
      config,
    );
  });

  it("stores a hash, not the password", async () => {
    await auth.register(account);
    const [user] = users.rows.values();
    expect(user?.passwordHash).toBeTruthy();
    expect(user?.passwordHash).not.toContain(account.password);
  });

  it("refuses an email that is taken", async () => {
    await auth.register(account);
    await expect(auth.register(account)).rejects.toMatchObject({ status: 409 });
  });

  it("knows the user from the token it issued", async () => {
    await auth.register(account);
    const token = await auth.login(account.email, account.password);
    expect(await auth.sessionOf(token)).toMatchObject({ user: { email: account.email } });
  });

  it("answers an unknown email and a wrong password the same way", async () => {
    await auth.register(account);
    const wrong = await auth.login(account.email, "not the password").catch((e) => e);
    const unknown = await auth.login("an@example.com", account.password).catch((e) => e);
    expect(wrong).toMatchObject({ status: 401 });
    expect(unknown).toMatchObject({ status: 401, message: wrong.message });
  });

  it("rejects a token that is foreign, expired or signed out", async () => {
    await auth.register(account);
    const token = await auth.login(account.email, account.password);
    const claims = { sessionId: "session-1", email: account.email };
    expect(await auth.sessionOf(signToken(claims, config))).toBeDefined();
    const other = { ...config, jwtSecret: "another secret that is long enough to be used" };
    expect(await auth.sessionOf(signToken(claims, other))).toBeUndefined();
    expect(
      await auth.sessionOf(signToken(claims, { ...config, jwtExpiresInSeconds: -1 })),
    ).toBeUndefined();
    expect(await auth.sessionOf("nonsense")).toBeUndefined();

    const session = await auth.sessionOf(token);
    if (session) await auth.logout(session);
    expect(await auth.sessionOf(token)).toBeUndefined();
  });
});
