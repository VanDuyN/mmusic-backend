import { type Operation, okSchema } from "../../lib/openapi.js";
import {
  emailBodySchema,
  loginSchema,
  profileResponse,
  registerSchema,
  tokenResponse,
} from "./auth.schemas.js";

const tag = "Account";
const tooMany = { 429: "Too many attempts from this address" };

export const authOperations: Operation[] = [
  {
    method: "post",
    path: "/register",
    tag,
    summary: "Create an account",
    body: registerSchema,
    status: 201,
    response: okSchema,
    errors: { 409: "The email is already registered", ...tooMany },
  },
  {
    method: "post",
    path: "/login",
    tag,
    summary: "Exchange email and password for a bearer token",
    body: loginSchema,
    response: tokenResponse,
    errors: { 401: "The email or the password is wrong", ...tooMany },
  },
  {
    method: "post",
    path: "/getDataUser",
    tag,
    summary: "The profile of the logged-in user",
    needsAuth: true,
    body: emailBodySchema,
    response: profileResponse,
  },
];
