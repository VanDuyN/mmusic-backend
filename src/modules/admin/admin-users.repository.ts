import { type SqlBool, sql } from "kysely";
import type { Database } from "../../db/database.js";
import { foldText } from "../../lib/fold-text.js";
import type { AdminUser, AdminUserDetail, UserFilter } from "./admin.schemas.js";

const COLUMNS = [
  "id",
  "name",
  "email",
  "image",
  "role",
  "locked",
  "created_at as createdAt",
] as const;

export class AdminUsersRepository {
  constructor(private readonly db: Database) {}

  async users(filter: UserFilter): Promise<{ data: AdminUser[]; total: number }> {
    const { q, sort, status, role, limit, offset } = filter;
    let query = this.db.selectFrom("users");
    if (q) {
      const text = foldText(q);
      query = query.where(
        sql<SqlBool>`(instr(fold_text(name), ${text}) > 0 OR instr(email, ${text}) > 0)`,
      );
    }
    if (status !== "all") query = query.where("locked", "=", status === "locked" ? 1 : 0);
    if (role !== "all") query = query.where("role", "=", role);
    const rows = await query
      .select(COLUMNS)
      .$if(sort === "name", (page) => page.orderBy(sql`fold_text(name)`))
      .orderBy(sql`rowid`, "desc")
      .limit(limit)
      .offset(offset)
      .execute();
    const { total } = await query
      .select((eb) => eb.fn.countAll<number>().as("total"))
      .executeTakeFirstOrThrow();
    return { data: rows.map((row) => ({ ...row, locked: row.locked === 1 })), total };
  }

  async user(id: string): Promise<AdminUserDetail | undefined> {
    const row = await this.db
      .selectFrom("users")
      .select(COLUMNS)
      .select([
        sql<number>`(SELECT count(*) FROM favourites WHERE user_id = users.id)`.as("favourites"),
        sql<number>`(SELECT count(*) FROM playlists WHERE user_id = users.id)`.as("playlists"),
        sql<number>`(SELECT count(*) FROM sessions
                     WHERE user_id = users.id AND expires_at > ${Date.now()})`.as("sessions"),
      ])
      .where("id", "=", id)
      .executeTakeFirst();
    return row && { ...row, locked: row.locked === 1 };
  }

  /** Locking also signs every device out. Returns false for an administrator, and for nobody. */
  setLocked(id: string, locked: boolean): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const { numUpdatedRows } = await trx
        .updateTable("users")
        .set({ locked: Number(locked) })
        .where("id", "=", id)
        .where("role", "=", "user")
        .executeTakeFirst();
      if (numUpdatedRows === 0n) return false;
      if (locked) await trx.deleteFrom("sessions").where("user_id", "=", id).execute();
      return true;
    });
  }
}
