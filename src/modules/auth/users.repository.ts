import { randomUUID } from "node:crypto";
import type { Database } from "../../db/database.js";
import type { Role } from "../../db/schema.js";

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  image: string;
  role: Role;
  /** 1 when an administrator locked the account. */
  locked: number;
}

export const USER_COLUMNS = [
  "users.id",
  "users.name",
  "users.email",
  "users.password_hash as passwordHash",
  "users.image",
  "users.role",
  "users.locked",
] as const;

export class UsersRepository {
  constructor(private readonly db: Database) {}

  findByEmail(email: string): Promise<User | undefined> {
    return this.db
      .selectFrom("users")
      .select(USER_COLUMNS)
      .where("email", "=", email)
      .executeTakeFirst();
  }

  findById(id: string): Promise<User | undefined> {
    return this.db.selectFrom("users").select(USER_COLUMNS).where("id", "=", id).executeTakeFirst();
  }

  /** Returns undefined when the email is already taken. */
  create(input: { name: string; email: string; passwordHash: string }): Promise<User | undefined> {
    const { name, email, passwordHash } = input;
    return this.db
      .insertInto("users")
      .values({ id: randomUUID(), name, email, password_hash: passwordHash })
      .onConflict((conflict) => conflict.column("email").doNothing())
      .returning(USER_COLUMNS)
      .executeTakeFirst();
  }

  /**
   * Makes the account, or takes over the one that has this email: whoever signed
   * up with it never proved that it is theirs, so their password and sessions
   * must not become an administrator's. All of it happens or nothing does.
   */
  makeAdmin(input: { name: string; email: string; passwordHash: string }): Promise<void> {
    const { name, email, passwordHash } = input;
    const admin = { password_hash: passwordHash, role: "admin", locked: 0 } as const;
    return this.db.transaction().execute(async (trx) => {
      const { id } = await trx
        .insertInto("users")
        .values({ id: randomUUID(), name, email, ...admin })
        .onConflict((conflict) => conflict.column("email").doUpdateSet(admin))
        .returning("id")
        .executeTakeFirstOrThrow();
      await trx.deleteFrom("sessions").where("user_id", "=", id).execute();
    });
  }

  /** Returns false when no account has this email. */
  async revokeAdmin(email: string): Promise<boolean> {
    const { numUpdatedRows } = await this.db
      .updateTable("users")
      .set({ role: "user" })
      .where("email", "=", email)
      .executeTakeFirst();
    return numUpdatedRows > 0n;
  }

  /** Returns undefined when the account is gone. */
  rename(id: string, name: string): Promise<User | undefined> {
    return this.db
      .updateTable("users")
      .set({ name })
      .where("id", "=", id)
      .returning(USER_COLUMNS)
      .executeTakeFirst();
  }

  /**
   * Replaces the password of `user` and ends all their sessions but `keepSessionId`.
   * Returns false when another request changed the password first.
   */
  changePassword(user: User, passwordHash: string, keepSessionId?: string): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const changed = await trx
        .updateTable("users")
        .set({ password_hash: passwordHash })
        .where("id", "=", user.id)
        .where("password_hash", "=", user.passwordHash)
        .returning("id")
        .executeTakeFirst();
      if (!changed) return false;
      const sessions = trx.deleteFrom("sessions").where("user_id", "=", user.id);
      await (keepSessionId ? sessions.where("id", "!=", keepSessionId) : sessions).execute();
      return true;
    });
  }

  /**
   * Everything the account owns goes with it, through the foreign keys. Returns
   * false when another request changed the password or deleted the account first.
   */
  async delete(user: User): Promise<boolean> {
    const deleted = await this.db
      .deleteFrom("users")
      .where("id", "=", user.id)
      .where("password_hash", "=", user.passwordHash)
      .returning("id")
      .executeTakeFirst();
    return deleted !== undefined;
  }
}
