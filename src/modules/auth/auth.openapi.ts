import { type Operation, okSchema } from "../../lib/openapi.js";
import {
  changePasswordSchema,
  deleteAccountSchema,
  emailBodySchema,
  loginSchema,
  profileResponse,
  registerSchema,
  renameSchema,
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
  {
    method: "post",
    path: "/updateName",
    tag,
    summary: "Change the name on the account",
    needsAuth: true,
    body: renameSchema,
    response: profileResponse,
  },
  {
    method: "post",
    path: "/changePassword",
    tag,
    summary: "Change the password and sign every other device out",
    needsAuth: true,
    body: changePasswordSchema,
    response: okSchema,
    errors: { 403: "Someone else's account, or the current password is wrong", ...tooMany },
  },
  {
    method: "post",
    path: "/deleteAccount",
    tag,
    summary: "Delete the account with its favourites, playlists and sessions",
    needsAuth: true,
    body: deleteAccountSchema,
    response: okSchema,
    errors: { 403: "Someone else's account, or the password is wrong", ...tooMany },
  },
  {
    method: "post",
    path: "/logout",
    tag,
    summary: "End this session: its token stops working",
    needsAuth: true,
    response: okSchema,
  },
];
