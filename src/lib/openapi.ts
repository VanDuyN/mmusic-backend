import { z } from "zod";

/** One endpoint, described next to the schemas that check it. */
export interface Operation {
  method: "get" | "post";
  path: string;
  tag: string;
  summary: string;
  /** Needs a bearer token whose account has the email in the body. */
  needsAuth?: true;
  body?: z.ZodType;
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
    paths[operation.path] = { ...paths[operation.path], [operation.method]: describe(operation) };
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

function describe({ path, tag, summary, needsAuth, body, query, unlimited, ...rest }: Operation) {
  const errors: Record<string, string> = { default: "Any other failure", ...rest.errors };
  if (!unlimited) errors[429] ??= "Too many requests from this address";
  if (query) errors[400] = "The query is not valid";
  if (body) errors[400] = "The body is not valid";
  if (needsAuth) {
    errors[401] ??= "The token is missing, wrong or expired";
    if (body) errors[403] ??= "The token belongs to another account";
  }
  return {
    operationId: path.slice(1),
    tags: [tag],
    summary,
    ...(needsAuth && { security: [{ bearer: [] }] }),
    ...(query && { parameters: queryParameters(query) }),
    ...(body && { requestBody: { required: true, content: json(jsonSchema(body, "input")) } }),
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
