import { type Operation, okSchema, openApiDocument } from "./lib/openapi.js";
import { adminOperations } from "./modules/admin/admin.openapi.js";
import { authOperations } from "./modules/auth/auth.openapi.js";
import { catalogOperations } from "./modules/catalog/catalog.openapi.js";
import { favouritesOperations } from "./modules/favourites/favourites.openapi.js";
import { historyOperations } from "./modules/history/history.openapi.js";
import { playlistsOperations } from "./modules/playlists/playlists.openapi.js";
import { suggestionsOperations } from "./modules/suggestions/suggestions.openapi.js";

export const operations: Operation[] = [
  ...authOperations,
  ...catalogOperations,
  ...favouritesOperations,
  ...historyOperations,
  ...playlistsOperations,
  ...suggestionsOperations,
  ...adminOperations,
  {
    method: "get",
    path: "/health",
    unlimited: true,
    tag: "Operations",
    summary: "Answers when the server and its database work",
    response: okSchema,
  },
];

export const apiDocument = openApiDocument(operations, { title: "MMusic API", version: "1.0.0" });
