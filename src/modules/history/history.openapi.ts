import type { Operation } from "../../lib/openapi.js";
import { historyResponse, syncHistorySchema } from "./history.schemas.js";

export const historyOperations: Operation[] = [
  {
    method: "post",
    path: "/syncHistory",
    tag: "History",
    needsAuth: true,
    summary:
      "Merge the songs played on a device into the history of the account, and get the result; " +
      "of each song the latest time counts, and repeating a request changes nothing",
    body: syncHistorySchema,
    response: historyResponse,
  },
];
