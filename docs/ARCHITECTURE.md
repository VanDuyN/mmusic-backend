# Architecture

The rules this code follows, the options that were compared, and how to add a
feature. What is not built yet is listed in [ROADMAP.md](ROADMAP.md).

## In one paragraph

A modular monolith: one Express process, split by business module (`auth`,
`catalog`, `favourites`, `history`, `playlists`, `suggestions`), and layered inside
each module. A request passes through route, controller, service and repository. Only repositories know SQL,
only routes and controllers know Express.

## Layers

| Layer | File | Does | May import |
|---|---|---|---|
| Route | `modules/<m>/<m>.routes.ts` | Paths, middleware, which controller answers | controller, schemas, middleware |
| Controller | `<m>.controller.ts` | Validates the request, calls the service, shapes the response | service, schemas |
| Schema | `<m>.schemas.ts` | zod schemas of requests and responses; the API reference is generated from them | zod |
| Service | `<m>.service.ts` | The rules. Plain arguments in, plain values out | repositories, `lib` |
| Repository | `<m>.repository.ts` | Queries. Returns rows as typed objects | `db` |
| Shared | `db/`, `lib/`, `middleware/`, `config.ts` | Used by all modules | never a module |

- A module may use another module's service, schemas and middleware
  (`auth.middleware.ts` decides who is signed in), never its repository.
- The misspelt field names the app depends on (`idAtrist`, `lirics`) exist only
  in the controller that writes them. Inside, the names are correct.
- Services do not import `express`; nothing outside a repository, `db/` or
  `seed/` builds a query.
- `test/architecture.test.ts` fails when an import breaks these rules.

`modules/admin` has a repository and a service for each of its parts, and reads
the catalogue's tables itself: unlike `catalog`, it sees hidden items and names
fields as they should be. What the app may see is decided in one place,
`db/visible.ts`. Every path below `/admin` passes `requireAdmin` before any
route is looked up, so a new route cannot be left open.

### Listening history

A phone keeps its own history and must work without a network, so the server
never replaces it with a list made elsewhere; it merges. `/syncHistory` takes
all the songs a device has, each with the time it was last played, and:

- of two times for a song the later one wins, so devices may report in any order
  and repeat themselves;
- clearing is a time too (`users.history_cleared_at`): what was played until then
  is dropped, also when a device that was offline reports it afterwards;
- a time in the future counts as now, because phone clocks can be ahead. A clock
  that is behind sorts its songs too low; nothing corrects that;
- the 50 latest songs stay. Only the last time is kept for a song, not each play.

### Suggestions

`/getSuggestedSongs` is worked out anew for each request by one pure function,
`modules/suggestions/suggest.ts`; nothing is stored or trained.

1. **Weights.** Each song in the history weighs from 1 (played last) down in equal
   steps to 1/n (the oldest of n songs). A favourite weighs 1 more.
2. **Taste.** The weight of an artist or category is the sum of the weights of its
   songs, divided by that of the strongest artist or category. So it is 0 to 1.
3. **Points of a song** = 2 × its strongest artist + 1 × its strongest category.
   The strongest and not the sum, or songs with many artists would always win.
4. **Order.** The most points first. Each song already chosen of the same artist
   halves the points, so one artist does not fill the list. Equal points: more
   plays by everybody first, then the order of the catalogue. That is also what
   somebody without history and favourites gets: the most played songs.
5. **Known songs** (history and favourites) are left out, unless there are too few
   others. Then come favourites that are not in the history, and then the history
   from its oldest song on.

Example: the history is *A* by An (pop), played last, and *B* by Bình (rock) before
it. The weights are 1 and 1/2, so An = pop = 1 and Bình = rock = 0.5. A new rock song
by An gets 2 × 1 + 0.5 = 2.5 points and a new pop song by Bình 2 × 0.5 + 1 = 2.

Every request reads the artists, categories and plays of all songs. That is fine for
some thousand songs; a much larger catalogue would need a list that is kept ready.

### Sharing

- **A song** is public already, so its link holds its id.
- **A playlist** is private until its owner asks for a share code
  (`playlists.share_code`): 96 random bits, not the id. Whoever has the code reads
  the name and the songs as they are now, and nothing about the owner. Taking the
  code back closes every link that was sent; sharing again makes a new code. The
  links are closed while the owner's account is locked, and work again when it is
  unlocked.
- **The link** is a page of this server, `/s/songs/<id>` or `/s/playlists/<code>`,
  because chat apps only make web addresses clickable. Its button opens the app
  with `mmusic://open/songs/<id>` or `mmusic://open/shared/<code>`. The page has no
  script, and speaks Vietnamese or English as the browser asks.

Limits: a link works only where this server can be reached, so one made on a local
network stays there. Links do not open the app without the button: that needs App
Links and Universal Links, which need a domain with https. Any app can claim the
`mmusic` scheme, so nothing secret may ever travel over it. The request log leaves
the codes out; a proxy in front of the server keeps its own log, which does not.

Dependencies are passed as function arguments and put together in one place,
`app.ts`. There is no container: the graph is a dozen lines long.

## Errors

Services throw `HttpError(status, message)`; it is a plain class without
Express in it. A failed schema throws `ZodError`. `middleware/errors.ts` turns
both into the one error format, `{ "status": false, "success": "<message>" }`,
with the real HTTP status. Anything else is logged and answered with a plain
500, without the cause. A database locked by another process is a 503.

## Logs

`middleware/request-log.ts` writes one JSON line per request: id, method, path
without the query, status, duration, and the cause of a 500. The client gets the
same id as `X-Request-Id`, so a reported failure can be found. Headers and
bodies are never logged, because they hold tokens and passwords.

## Các kiến trúc đã xét

### Structure

| Candidate | What it is | Strength | Cost here | Source | Decision |
|---|---|---|---|---|---|
| Folders by technical type (`routes/`, `services/`, `models/`) | Top level split by layer | Familiar, few folders | One feature is spread over every folder; grows badly | [Fowler, PresentationDomainDataLayering](https://martinfowler.com/bliki/PresentationDomainDataLayering.html): once a system grows, split the top level by domain and layer inside | Not chosen |
| Modular monolith, layered per module | One process, one folder per business module | A feature is one folder; a module can move out later | Four small files per module, some of them thin | Same article, and [Fowler, MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html) | **Chosen** |
| Hexagonal (ports and adapters) | The core owns interfaces; HTTP and database are adapters | The database or transport can be swapped, the core is tested alone | An interface and a mapper for every repository, with one implementation each | [Cockburn, Hexagonal architecture](https://alistair.cockburn.us/hexagonal-architecture/) | Not chosen. Its useful part is kept: services know neither Express nor SQL |
| Microservices | One process per domain | Separate scaling and releases | Network calls, several deployments, for fifteen endpoints | [Fowler, MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html) | Not chosen |
| What Express prescribes | Nothing: the FAQ says there is no definitive structure, and Express has no notion of a database | Free choice | The rules must be written down, hence this file | [Express FAQ](https://expressjs.com/en/starter/faq/) | Followed by choosing the above |

### Database access

| Candidate | Strength | Cost here | Source | Decision |
|---|---|---|---|---|
| Plain SQL on `node:sqlite` | No dependency | Rows are untyped, columns are checked by nobody | [Node 24, SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) | Replaced |
| Kysely on `node:sqlite` | Queries checked by the compiler, still reads as SQL, brings its own migrator | A small adapter, because the built-in dialect expects `better-sqlite3` | [Kysely dialects](https://kysely.dev/docs/dialects), [migrations](https://kysely.dev/docs/migrations) | **Chosen** |
| Drizzle | Schema in TypeScript, generated migrations, own `node:sqlite` driver | That driver ships only in the 1.0 release candidate, not in the stable 0.45; a second tool (`drizzle-kit`) | [Drizzle, SQLite](https://orm.drizzle.team/docs/sqlite/get-started-sqlite) | Not chosen; the closest alternative once 1.0 is stable |
| Prisma | Widely known, own schema file | Generated client and a schema language for a handful of tables; its documented local driver is `better-sqlite3`, a native module | [Prisma, SQLite](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/sqlite) | Not chosen |

SQLite itself is enough for one server and one file, and lets a reader run the
project without installing a database. `node:sqlite` needs no native build; it
is a release candidate in Node 24, which is the known risk of this choice.

## Standard stack

| Concern | Choice |
|---|---|
| HTTP | Express 5 |
| Validation | zod, at the edge only |
| Queries and migrations | Kysely |
| API reference | OpenAPI 3.1 written from the zod schemas, served at `/openapi.json` and, with swagger-ui-express, at `/docs` |
| Logs | pino, one JSON line per request with a request id |
| Security headers, CORS, limits | helmet, cors, express-rate-limit |
| Compressed answers | compression |
| Passwords and tokens | scrypt from `node:crypto`, jsonwebtoken. A token names a row in `sessions`; deleting the row ends it, so logging out and changing the password take effect at once |
| Tests | vitest, supertest, a database in memory |
| Lint and format | Biome |

zod writes JSON Schema itself, and OpenAPI 3.1 takes JSON Schema as it is, so
`lib/openapi.ts` does without a generator such as `zod-to-openapi`.

Parts of this are still being introduced; ROADMAP.md says which are done.

## Adding a feature

1. Table or column needed: add the next migration in `src/db/migrations.ts`
   and the type in `src/db/schema.ts`. Never edit a migration that is on `main`.
   Pending migrations run in one transaction: all of them apply, or none.
2. Repository with the queries, taking the database as an argument.
3. Service with the rules, and unit tests for its failure cases.
4. Schemas for the request and the response.
5. Controller and route; register the module in `app.ts`.
   Describe each route in `<module>.openapi.ts`; a test fails when one is missing
   or answers with something other than what it describes.
6. An HTTP test for success, bad input and missing permission.
