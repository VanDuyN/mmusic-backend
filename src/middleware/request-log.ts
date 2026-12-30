import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";

/** An id from a proxy is kept when it is harmless to write to a log. */
const SAFE_ID = /^[\w-]{1,64}$/;

/**
 * The code of a shared playlist is all it takes to open it, so it stays out of the
 * log. In any case, as Express takes `/S/Playlists/` for the same address.
 */
function withoutShareCode(path: string | undefined): string | undefined {
  return path?.replace(/(\/playlists\/).+/i, "$1[code]");
}

/**
 * One line per request, with an id that the client also gets as X-Request-Id.
 * Headers and bodies are left out: they hold tokens and passwords.
 */
export function requestLog(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req, res) => {
      const given = req.headers["x-request-id"];
      const id = typeof given === "string" && SAFE_ID.test(given) ? given : randomUUID();
      res.setHeader("X-Request-Id", id);
      return id;
    },
    customLogLevel: (req, res, error) => {
      if (error || res.statusCode >= 500) return "error";
      // Asked every few seconds by whatever watches the server.
      return req.url === "/health" ? "silent" : "info";
    },
    serializers: {
      req: (req: IncomingMessage & { id: string }) => ({
        id: req.id,
        method: req.method,
        path: withoutShareCode(req.url?.split("?")[0]),
      }),
      res: (res: { statusCode: number }) => ({ status: res.statusCode }),
    },
  });
}
