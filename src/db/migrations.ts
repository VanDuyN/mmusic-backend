/**
 * One entry per schema version, applied in order. Never edit an entry that has
 * shipped: append a new one.
 */
export const migrations: string[] = [
  `CREATE TABLE users (
     id            TEXT PRIMARY KEY,
     name          TEXT NOT NULL,
     email         TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL,
     image         TEXT NOT NULL DEFAULT 'images/avatar-default.png',
     created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
   ) STRICT;`,
];
