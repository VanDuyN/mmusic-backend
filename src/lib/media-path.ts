import { z } from "zod";

/** A path below the media folder, the way the app gets it: `audio/song.mp3`. */
export const mediaPath = z
  .string()
  .regex(/^[^/\\:?#%][^\\:?#%]*$/, "must be a path inside the media folder, such as audio/song.mp3")
  .refine((path) => path.split("/").every((part) => part !== "" && !part.startsWith(".")), {
    error: "must not contain empty parts or parts that start with a dot",
  });
