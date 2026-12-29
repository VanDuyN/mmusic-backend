/** Whether another process kept the database locked for too long. */
export function isBusy(error: unknown): boolean {
  const SQLITE_BUSY = 5;
  const code = (error as { errcode?: unknown } | null)?.errcode;
  return typeof code === "number" && (code & 0xff) === SQLITE_BUSY;
}
