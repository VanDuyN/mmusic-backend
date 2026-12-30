import { describe, expect, it } from "vitest";
import { syncedLyrics, withoutTimes } from "../../src/lib/lrc.js";

const messageOf = (text: string) => syncedLyrics.safeParse(text).error?.issues[0]?.message;

describe("synced lyrics", () => {
  it.each([
    ["nothing", ""],
    ["tenths, hundredths, thousandths and none", "[00:01.5]a\n[00:02.25]b\n[1:03.125]c\n[00:04]d"],
    ["several times on a line", "[00:01.00][00:20.00] Chorus"],
    ["a line without words", "[00:01.00]a\n[00:05.00]\n[00:09.00]b"],
    ["tags and empty lines", "[ar: Somebody]\n[offset:+200]\n\n[00:01.00]a\n"],
  ])("may have %s", (_, text) => {
    expect(syncedLyrics.parse(text)).toBe(text);
  });

  it("are kept without the marks of other systems", () => {
    expect(syncedLyrics.parse("\uFEFF[00:01.00]a\r\n[00:02.00]b\r[00:03.00]c")).toBe(
      "[00:01.00]a\n[00:02.00]b\n[00:03.00]c",
    );
  });

  it("name the first line that is wrong", () => {
    expect(messageOf("[00:01.00]a\n\nb\nc")).toContain("Line 3");
    expect(messageOf("[00:61.00]a")).toContain("Line 1");
    expect(messageOf("[ar: Somebody]")).toContain("No line has a time");
  });
});

describe("the words alone", () => {
  it("have no times, tags or gaps around them", () => {
    const text = "[ar: X]\n[00:00.00]\n[00:01.00] One \n[00:05.00]\n[00:09.00][00:20.00]Two";
    expect(withoutTimes(text)).toBe("One\n\nTwo");
    expect(withoutTimes("")).toBe("");
  });
});
