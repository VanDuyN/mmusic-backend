import { type Operation, okSchema, openApiDocument } from "./lib/openapi.js";
import { authOperations } from "./modules/auth/auth.openapi.js";
import { catalogOperations } from "./modules/catalog/catalog.openapi.js";
import { favouritesOperations } from "./modules/favourites/favourites.openapi.js";

export const operations: Operation[] = [
  ...authOperations,
  ...catalogOperations,
  ...favouritesOperations,
  {
    method: "get",
    path: "/health",
    tag: "Operations",
    summary: "Answers when the server and its database work",
    response: okSchema,
  },
];

export const apiDocument = openApiDocument(operations, { title: "MMusic API", version: "1.0.0" });
