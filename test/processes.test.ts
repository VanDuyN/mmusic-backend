import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const tsx = import.meta.resolve("tsx");

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  await new Promise((closed) => probe.close(closed));
  if (!address || typeof address === "string") throw new Error("No port");
  return address.port;
}

/** The commands of package.json, each in a process of its own. */
describe("the programs", () => {
  let folder: string;
  let running: ReturnType<typeof start>[] = [];

  /** Runs in an empty folder, so a developer's .env is not read. */
  function start(script: string, args: string[] = [], env: Record<string, string> = {}) {
    const child = spawn(
      process.execPath,
      ["--disable-warning=ExperimentalWarning", "--import", tsx, join(root, script), ...args],
      {
        cwd: folder,
        env: { PATH: process.env.PATH, DATABASE_PATH: join(folder, "music.db"), ...env },
      },
    );
    let output = "";
    child.stdout.on("data", (data) => (output += data));
    child.stderr.on("data", (data) => (output += data));
    const ended = once(child, "close").then(([code]) => ({ code: code as number | null, output }));
    return { child, ended };
  }

  function run(...args: Parameters<typeof start>) {
    const program = start(...args);
    running.push(program);
    return program.ended;
  }

  async function startServer(env: Record<string, string> = {}) {
    const port = await freePort();
    const program = start("src/server.ts", [], {
      PORT: String(port),
      HOST: "127.0.0.1",
      ...env,
    });
    running.push(program);
    const url = `http://127.0.0.1:${port}`;
    for (let attempt = 0; attempt < 150; attempt++) {
      if (program.child.exitCode !== null) throw new Error((await program.ended).output);
      const answer = await fetch(`${url}/health`).catch(() => null);
      if (answer?.ok) return { ...program, url };
      await new Promise((wait) => setTimeout(wait, 100));
    }
    throw new Error("The server did not start");
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "mmusic-process-"));
    running = [];
  });

  afterEach(async () => {
    for (const { child, ended } of running) {
      child.kill("SIGKILL");
      await ended;
    }
    rmSync(folder, { recursive: true });
  });

  it("starts with the demo catalogue, serves it and stops when told to", async () => {
    const { child, ended, url } = await startServer();
    const { success } = (await (await fetch(`${url}/getAllSong`)).json()) as {
      success: { song: string }[];
    };
    expect(success.length).toBeGreaterThan(0);
    expect((await fetch(`${url}/${success[0]?.song}`)).status).toBe(200);

    child.kill("SIGTERM");
    child.kill("SIGINT");
    const { code, output } = await ended;
    expect(code).toBe(0);
    expect(output).toContain("JWT_SECRET is not set");
  });

  it("starts empty in production, and only with a secret", async () => {
    const refused = await run("src/server.ts", [], { NODE_ENV: "production" });
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("JWT_SECRET");
    expect(existsSync(join(folder, "music.db"))).toBe(false);

    const { url } = await startServer({ NODE_ENV: "production", JWT_SECRET: "x".repeat(32) });
    expect(await (await fetch(`${url}/getAllSong`)).json()).toMatchObject({ success: [] });
  });

  it("does not start on a port that is taken", async () => {
    const { url } = await startServer();
    const second = await run("src/server.ts", [], {
      PORT: new URL(url).port,
      HOST: "127.0.0.1",
    });
    expect(second.code).toBe(1);
    expect(second.output).toContain("EADDRINUSE");
  });

  it("seeds, then copies the database once", async () => {
    expect((await run("scripts/seed.ts")).code).toBe(0);
    const copy = join(folder, "copy.db");
    expect((await run("src/db/backup-cli.ts", [copy])).code).toBe(0);
    expect(existsSync(copy)).toBe(true);
    expect((await run("src/db/backup-cli.ts", [copy])).code).toBe(1);
    expect((await run("src/db/backup-cli.ts")).code).toBe(2);

    const media = join(folder, "media");
    mkdirSync(media);
    const open = await run("src/db/backup-cli.ts", ["media/open.db"], { MEDIA_PATH: media });
    expect(open).toMatchObject({ code: 1, output: expect.stringContaining("anyone can download") });
    expect(existsSync(join(media, "open.db"))).toBe(false);
  });

  it("gives an account a new password and ends its sessions", async () => {
    const reset = "src/reset-password-cli.ts";
    const email = "an@example.com";
    expect(await run(reset, [email])).toMatchObject({
      code: 1,
      output: expect.stringContaining("no database"),
    });

    const { url } = await startServer();
    const post = (path: string, body: object, token = "") =>
      fetch(`${url}/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
    const old = { email, password: "the-old-password" };
    expect((await post("register", { name: "An", ...old })).ok).toBe(true);
    const { token } = (await (await post("login", old)).json()) as { token: string };
    expect((await post("getDataUser", { email }, token)).status).toBe(200);

    const { code, output } = await run(reset, ["An@Example.com"]);
    expect(code).toBe(0);
    const password = /New password of an@example\.com: (\S+)/.exec(output)?.[1];
    expect((await post("getDataUser", { email }, token)).status).toBe(401);
    expect((await post("login", old)).ok).toBe(false);
    expect((await post("login", { email, password })).ok).toBe(true);

    expect((await run(reset, ["binh@example.com"])).code).toBe(1);
    expect((await run(reset, ["not an email"])).code).toBe(2);
  });

  describe("admin:create", () => {
    const create = "src/create-admin-cli.ts";
    const email = "an@example.com";
    const passwordIn = (output: string) => /^New password: (\S+)$/m.exec(output)?.[1];

    async function startWithAccounts() {
      const { url } = await startServer();
      const post = (path: string, body: object) =>
        fetch(`${url}/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      const login = async (password: string | undefined) => {
        const answer = await post("login", { email, password });
        const { token } = (await answer.json()) as { token?: string };
        return { status: answer.status, token };
      };
      const statusOfMe = async (token: string | undefined) =>
        (await fetch(`${url}/admin/me`, { headers: { authorization: `Bearer ${token}` } })).status;
      return { post, login, statusOfMe };
    }

    it("makes a new account, and takes the role back", async () => {
      const made = await run(create, ["An@Example.com"]);
      expect(made.code).toBe(0);
      const { login, statusOfMe } = await startWithAccounts();
      const { token } = await login(passwordIn(made.output));
      expect(await statusOfMe(token)).toBe(200);

      expect((await run(create, [email, "--revoke"])).code).toBe(0);
      expect(await statusOfMe(token)).toBe(403);
      expect((await run(create, ["binh@example.com", "--revoke"])).code).toBe(1);
      expect((await run(create, ["not an email"])).code).toBe(2);
    });

    it("leaves nothing to whoever signed up with the email before", async () => {
      const { post, login, statusOfMe } = await startWithAccounts();
      const old = "the password of a stranger";
      expect((await post("register", { name: "Stranger", email, password: old })).ok).toBe(true);
      const { token } = await login(old);
      expect(await statusOfMe(token)).toBe(403);

      const { code, output } = await run(create, [email]);
      expect(code).toBe(0);
      expect((await login(old)).status).toBe(401);
      expect(await statusOfMe(token)).toBe(401);
      const { token: renewed } = await login(passwordIn(output));
      expect(await statusOfMe(renewed)).toBe(200);
    });
  });

  it("imports a catalogue, and says what is wrong with a bad one", async () => {
    const file = join(folder, "catalogue.json");
    writeFileSync(file, JSON.stringify({ artists: [{ id: "a1", name: "An" }] }));
    const good = await run("src/seed/import-cli.ts", [file]);
    expect(good).toMatchObject({ code: 0, output: expect.stringContaining("1 artists") });

    writeFileSync(file, "{");
    expect((await run("src/seed/import-cli.ts", [file])).code).toBe(1);
    expect((await run("src/seed/import-cli.ts", [file, "--wrong"])).code).toBe(2);
  });
});
