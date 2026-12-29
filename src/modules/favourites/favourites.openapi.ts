import { type Operation, okSchema } from "../../lib/openapi.js";
import { emailBodySchema } from "../auth/auth.schemas.js";
import {
  favouriteBodySchema,
  favouriteIdsResponse,
  isFavouriteResponse,
} from "./favourites.schemas.js";

const shared = { method: "post", tag: "Favourites", needsAuth: true } as const;

export const favouritesOperations: Operation[] = [
  {
    ...shared,
    path: "/getAllFavourite",
    summary: "Ids of the favourite songs",
    body: emailBodySchema,
    response: favouriteIdsResponse,
  },
  {
    ...shared,
    path: "/checkFavourite",
    summary: "Whether a song is a favourite",
    body: favouriteBodySchema,
    response: isFavouriteResponse,
  },
  {
    ...shared,
    path: "/addFavourite",
    summary: "Mark a song; marking it again changes nothing",
    body: favouriteBodySchema,
    response: okSchema,
    errors: { 404: "There is no such song" },
  },
  {
    ...shared,
    path: "/deleteFavourite",
    summary: "Take the mark away; does nothing when there is none",
    body: favouriteBodySchema,
    response: okSchema,
  },
];
