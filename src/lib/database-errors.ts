/** Whether another process kept the database locked for too long. */
export function isBusy(error: unknown): boolean {
  const SQLITE_BUSY = 5;
  const code = codeOf(error);
  return code !== undefined && (code & 0xff) === SQLITE_BUSY;
}

/** Whether a row could not be written because one it belongs to is gone. */
export function isMissingParent(error: unknown): boolean {
  const SQLITE_CONSTRAINT_FOREIGNKEY = 787;
  return codeOf(error) === SQLITE_CONSTRAINT_FOREIGNKEY;
}

function codeOf(error: unknown): number | undefined {
  const code = (error as { errcode?: unknown } | null)?.errcode;
  return typeof code === "number" ? code : undefined;
}
