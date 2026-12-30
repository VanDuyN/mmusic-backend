import { randomUUID } from "node:crypto";
import type { Database } from "../../db/database.js";
import { USER_COLUMNS, type User } from "./users.repository.js";

/** One row per sign-in. A token is good for as long as its row is here. */
export class SessionsRepository {
  constructor(private readonly db: Database) {}

  /**
   * Returns the id, or undefined when the password was changed after `user` was
   * read: a sign-in with the old one must not outlive the change. The same goes
   * for an account that was locked in the meantime.
   */
  async create(user: User, expiresAt: number): Promise<string | undefined> {
    await this.db
      .deleteFrom("sessions")
      .where("user_id", "=", user.id)
      .where("expires_at", "<=", Date.now())
      .execute();
    const row = await this.db
      .insertInto("sessions")
      .columns(["id", "user_id", "expires_at"])
      .expression((eb) =>
        eb
          .selectFrom("users")
          .select([
            eb.val(randomUUID()).as("id"),
            "users.id as user_id",
            eb.val(expiresAt).as("expires_at"),
          ])
          .where("users.id", "=", user.id)
          .where("users.password_hash", "=", user.passwordHash)
          .where("users.locked", "=", 0),
      )
      .returning("id")
      .executeTakeFirst();
    return row?.id;
  }

  userOf(id: string): Promise<User | undefined> {
    return this.db
      .selectFrom("sessions")
      .innerJoin("users", "users.id", "sessions.user_id")
      .select(USER_COLUMNS)
      .where("sessions.id", "=", id)
      .where("sessions.expires_at", ">", Date.now())
      .where("users.locked", "=", 0)
      .executeTakeFirst();
  }

  /** False when the session has ended, also when that was a moment ago. */
  async extend(id: string, expiresAt: number): Promise<boolean> {
    const { numUpdatedRows } = await this.db
      .updateTable("sessions")
      .set({ expires_at: expiresAt })
      .where("id", "=", id)
      .where("expires_at", ">", Date.now())
      .executeTakeFirst();
    return numUpdatedRows > 0n;
  }

  async remove(id: string): Promise<void> {
    await this.db.deleteFrom("sessions").where("id", "=", id).execute();
  }
}
