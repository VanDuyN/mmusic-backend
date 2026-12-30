import type { Operation } from "../../lib/openapi.js";
import { suggestionsBodySchema, suggestionsResponse } from "./suggestions.schemas.js";

export const suggestionsOperations: Operation[] = [
  {
    method: "post",
    path: "/getSuggestedSongs",
    tag: "Suggestions",
    needsAuth: true,
    summary:
      "Songs the user may like, by the artists and categories of the history and the " +
      "favourites; the most played songs for somebody who has neither",
    body: suggestionsBodySchema,
    response: suggestionsResponse,
  },
];
