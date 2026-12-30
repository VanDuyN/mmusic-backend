import { z } from "zod";

/** `[01:23.45]`: minutes, seconds, and tenths, hundredths or thousandths. */
const time = /\[\d{1,3}:[0-5]?\d(?:[.:]\d{1,3})?\]/;
/** One line of an LRC file. A chorus may have several times in front. */
const timedLine = new RegExp(`^(?:\\s*${time.source})+(.*)$`);
/** `[ar: Somebody]`, about the file and not part of the lyrics. */
const tag = /^\[[a-z#]+:.*\]$/i;

/** Lyrics with the time of each line, in the LRC format; empty when there are none. */
export const syncedLyrics = z
  .string()
  .max(30_000, "Synced lyrics must be at most 30000 characters")
  .transform((text) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"))
  .superRefine((text, context) => {
    const lines = text.split("\n").map((line) => line.trim());
    const wrong = lines.findIndex((line) => line && !timedLine.test(line) && !tag.test(line));
    if (wrong !== -1) {
      const message = `Line ${wrong + 1} does not start with a time such as [01:23.45]`;
      context.addIssue({ code: "custom", message });
    } else if (text.trim() !== "" && !lines.some((line) => timedLine.test(line))) {
      context.addIssue({ code: "custom", message: "No line has a time such as [01:23.45]" });
    }
  })
  .describe("Lyrics with the time of each line, as in an LRC file, or empty");

/** The words alone, for apps that do not know about times. A chorus appears once. */
export function withoutTimes(text: string): string {
  return text
    .split("\n")
    .flatMap((line) => timedLine.exec(line.trim())?.[1]?.trim() ?? [])
    .join("\n")
    .trim();
}
