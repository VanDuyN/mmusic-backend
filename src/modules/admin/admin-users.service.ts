import { HttpError } from "../../lib/http-error.js";
import type { AdminUserDetail, UserFilter } from "./admin.schemas.js";
import type { AdminUsersRepository } from "./admin-users.repository.js";

export class AdminUsersService {
  constructor(private readonly users: AdminUsersRepository) {}

  list = (filter: UserFilter) => this.users.users(filter);

  async one(id: string): Promise<AdminUserDetail> {
    const user = await this.users.user(id);
    if (!user) throw new HttpError(404, "User not found");
    return user;
  }

  /** Who is an administrator is decided on the server itself, and so is their access. */
  async setLocked(id: string, locked: boolean): Promise<AdminUserDetail> {
    const isDone = await this.users.setLocked(id, locked);
    const user = await this.one(id);
    if (!isDone) throw new HttpError(409, "An administrator cannot be locked");
    return user;
  }
}
