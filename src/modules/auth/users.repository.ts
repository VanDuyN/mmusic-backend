import { randomUUID } from "node:crypto";
import type { Database } from "../../db/database.js";

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  image: string;
}

const COLUMNS = "id, name, email, password_hash AS passwordHash, image";

export class UsersRepository {
  constructor(private readonly db: Database) {}

  findByEmail(email: string): User | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM users WHERE email = ?`).get(email) as
      | User
      | undefined;
  }

  findById(id: string): User | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM users WHERE id = ?`).get(id) as User | undefined;
  }

  /** Returns undefined when the email is already taken. */
  create(input: { name: string; email: string; passwordHash: string }): User | undefined {
    const id = randomUUID();
    const result = this.db
      .prepare(
        `INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)
         ON CONFLICT (email) DO NOTHING`,
      )
      .run(id, input.name, input.email, input.passwordHash);
    return result.changes === 0 ? undefined : this.findById(id);
  }
}
