import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { describe, expect, it } from "vitest";

/** The import rules of docs/ARCHITECTURE.md. */
const root = join(import.meta.dirname, "..", "src");
const files = readdirSync(root, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => file.endsWith(".ts"));

/** What a file imports: packages by name, own files as a path from `src`. */
function importsOf(file: string): string[] {
  const source = readFileSync(join(root, file), "utf8");
  return [...source.matchAll(/^(?:import|export)\b[^;]*?from "([^"]+)";/gms)].map(([, target]) => {
    const name = target as string;
    if (!name.startsWith(".")) return name;
    return posix.join(posix.dirname(file), name).replace(/\.js$/, ".ts");
  });
}

const breaches = (applies: (file: string) => boolean, banned: (target: string) => boolean) =>
  files.filter(applies).flatMap((file) =>
    importsOf(file)
      .filter(banned)
      .map((target) => `${file} -> ${target}`),
  );

const moduleOf = (file: string) => /^modules\/([^/]+)\//.exec(file)?.[1];

describe("architecture", () => {
  it("reads the imports", () => {
    expect(importsOf("app.ts")).toContain("express");
    expect(importsOf("app.ts")).toContain("modules/auth/auth.service.ts");
  });

  it("keeps Express out of services and repositories", () => {
    const inner = (file: string) => /\.(service|repository|schemas)\.ts$/.test(file);
    expect(breaches(inner, (target) => target === "express")).toEqual([]);
  });

  it("keeps queries in repositories, migrations, the seed and the programs", () => {
    const mayQuery = (file: string) =>
      /^(db|seed)\/|\.repository\.ts$|^(app|server|reset-password-cli|create-admin-cli)\.ts$/.test(
        file,
      );
    const query = (target: string) => target.startsWith("kysely") || target.startsWith("db/");
    expect(breaches((file) => !mayQuery(file), query)).toEqual([]);
  });

  it("lets controllers and routes reach repositories only through a service", () => {
    const sources = files.filter((file) => /\.(controller|routes)\.ts$/.test(file));
    const direct = sources.filter((file) =>
      /^import (?!type )[^;]*\.repository\.js";/m.test(readFileSync(join(root, file), "utf8")),
    );
    expect(direct).toEqual([]);
  });

  it("lets a module use another module's service, schemas or middleware only", () => {
    const found = files
      .filter((file) => moduleOf(file))
      .flatMap((file) =>
        importsOf(file)
          .filter((target) => moduleOf(target) && moduleOf(target) !== moduleOf(file))
          .filter((target) => !/\.(service|schemas|middleware)\.ts$/.test(target))
          .map((target) => `${file} -> ${target}`),
      );
    expect(found).toEqual([]);
  });

  it("keeps shared code free of modules", () => {
    const shared = (file: string) => /^(db|lib|middleware)\/|^config\.ts$/.test(file);
    expect(breaches(shared, (target) => moduleOf(target) !== undefined)).toEqual([]);
  });
});
