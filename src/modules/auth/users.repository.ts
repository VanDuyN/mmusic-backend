import { randomUUID } from "node:crypto";
import type { Database } from "../../db/database.js";

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  image: string;
}

const COLUMNS = ["id", "name", "email", "password_hash as passwordHash", "image"] as const;

export class UsersRepository {
  constructor(private readonly db: Database) {}

  findByEmail(email: string): Promise<User | undefined> {
    return this.db
      .selectFrom("users")
      .select(COLUMNS)
      .where("email", "=", email)
      .executeTakeFirst();
  }

  findById(id: string): Promise<User | undefined> {
    return this.db.selectFrom("users").select(COLUMNS).where("id", "=", id).executeTakeFirst();
  }

  /** Returns undefined when the email is already taken. */
  create(input: { name: string; email: string; passwordHash: string }): Promise<User | undefined> {
    const { name, email, passwordHash } = input;
    return this.db
      .insertInto("users")
      .values({ id: randomUUID(), name, email, password_hash: passwordHash })
      .onConflict((conflict) => conflict.column("email").doNothing())
      .returning(COLUMNS)
      .executeTakeFirst();
  }
}
