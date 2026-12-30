import { z } from "zod";

/** One endpoint, described next to the schemas that check it. */
export interface Operation {
  method: "get" | "post" | "put" | "patch" | "delete";
  /** As Express has it: `/admin/songs/:id`. */
  path: string;
  tag: string;
  summary: string;
  /** Needs a bearer token whose account has the email in the body. */
  needsAuth?: true;
  /** Needs a bearer token of an administrator. */
  needsAdmin?: true;
  body?: z.ZodType;
  /** Media types of a body that is a file. */
  file?: string[];
  query?: z.ZodObject;
  /** Status of the successful answer; 200 when left out. */
  status?: number;
  response: z.ZodType;
  /** What can go wrong, besides 400 with input and 401 and 403 with a token. */
  errors?: Record<number, string>;
  /** Does not count towards the limit on requests. */
  unlimited?: true;
}

/** The one shape of every failure. */
export const errorSchema = z.object({
  status: z.literal(false),
  success: z.string().describe("What went wrong, in English"),
  errors: z
    .array(z.object({ field: z.string(), message: z.string() }))
    .optional()
    .describe("One entry per wrong field, only when the input is not valid"),
});

export const okSchema = z.object({ status: z.literal(true) });

/** The OpenAPI 3.1 document. Its schemas are plain JSON Schema, which zod writes itself. */
export function openApiDocument(operations: Operation[], info: { title: string; version: string }) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const operation of operations) {
    const path = documentedPath(operation.path);
    paths[path] = { ...paths[path], [operation.method]: describe(operation) };
  }
  return {
    openapi: "3.1.0",
    info,
    paths,
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      schemas: { Error: jsonSchema(errorSchema, "output") },
    },
  };
}

/** `/admin/songs/:id` the way OpenAPI writes it: `/admin/songs/{id}`. */
export function documentedPath(path: string): string {
  return path.replaceAll(/:(\w+)/g, "{$1}");
}

function describe(operation: Operation) {
  const { method, path, tag, summary, needsAdmin, body, file, query, unlimited, ...rest } =
    operation;
  const needsAuth = operation.needsAuth || needsAdmin;
  const pathNames = [...path.matchAll(/:(\w+)/g)].map(([, name]) => name as string);
  const parameters = [...pathNames.map(pathParameter), ...(query ? queryParameters(query) : [])];
  const errors: Record<string, string> = { default: "Any other failure", ...rest.errors };
  if (!unlimited) errors[429] ??= "Too many requests from this address";
  if (query) errors[400] = "The query is not valid";
  if (body) errors[400] = "The body is not valid";
  if (needsAuth) {
    errors[401] ??= "The token is missing, wrong or expired";
    if (needsAdmin) errors[403] ??= "The account is not an administrator";
    else if (body) errors[403] ??= "The token belongs to another account";
  }
  return {
    // The app's own paths are unique without the method.
    operationId: needsAdmin ? `${method}${path.replaceAll(/\W+/g, "_")}` : path.slice(1),
    tags: [tag],
    summary,
    ...(needsAuth && { security: [{ bearer: [] }] }),
    ...(parameters.length > 0 && { parameters }),
    ...(body && { requestBody: { required: true, content: json(jsonSchema(body, "input")) } }),
    ...(file && {
      requestBody: { required: true, content: Object.fromEntries(file.map((type) => [type, {}])) },
    }),
    responses: {
      [rest.status ?? 200]: {
        description: "Success",
        content: json(jsonSchema(rest.response, "output")),
      },
      ...Object.fromEntries(
        Object.entries(errors).map(([status, description]) => [
          status,
          { description, content: json({ $ref: "#/components/schemas/Error" }) },
        ]),
      ),
    },
  };
}

function pathParameter(name: string) {
  return { name, in: "path", required: true, schema: { type: "string" } };
}

function queryParameters(query: z.ZodObject) {
  const { properties = {}, required = [] } = z.toJSONSchema(query, { io: "output" });
  return Object.entries(properties).map(([name, schema]) => ({
    name,
    in: "query",
    required: required.includes(name),
    schema,
  }));
}

const json = (schema: unknown) => ({ "application/json": { schema } });

function jsonSchema(schema: z.ZodType, io: "input" | "output") {
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { io });
  return rest;
}
