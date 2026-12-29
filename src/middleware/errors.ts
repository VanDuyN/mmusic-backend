import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { isBusy, isMissingParent } from "../lib/database-errors.js";
import { HttpError } from "../lib/http-error.js";

/**
 * Every failure has the same shape: `{ status: false, success: "<message>" }`.
 * The odd field name is what the MMusic app has always read the message from.
 */
export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ status: false, success: `No route for ${req.method} ${req.path}` });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    // Too late for an answer: Express closes the connection.
    res.err = error;
    return next(error);
  }
  // Set for the file when express.static fails half way, as on a wrong range.
  for (const name of ["Content-Type", "Cache-Control", "ETag", "Last-Modified"]) {
    res.removeHeader(name);
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ status: false, success: error.message });
    return;
  }
  if (error instanceof ZodError) {
    const issues = error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    res.status(400).json({
      status: false,
      success: issues[0]?.message ?? "Invalid request",
      errors: issues,
    });
    return;
  }

  // body-parser and express.static raise errors that already carry a client status.
  const status = typeof error?.status === "number" ? error.status : 500;
  if (status >= 400 && status < 500) {
    const message =
      error.type === "entity.parse.failed" ? "Request body is not valid JSON" : error.message;
    res.status(status).json({ status: false, success: message });
    return;
  }

  // Every request looks for what it needs first, so this was removed since:
  // by an import, or by an account being deleted on another device.
  if (isMissingParent(error)) {
    res.status(404).json({ status: false, success: "What this belongs to no longer exists" });
    return;
  }

  // The request log writes it, together with the id of the request.
  res.err = error;
  if (isBusy(error)) {
    res.status(503).set("Retry-After", "5");
    res.json({ status: false, success: "The server is busy, try again in a moment" });
    return;
  }
  res.status(500).json({ status: false, success: "Internal server error" });
};
