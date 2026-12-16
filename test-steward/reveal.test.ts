import { App, Notice, Platform } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanLinkpath, hasRevealTag, linkAt, linksInLine, matchesModifier, revealLink } from "../src/reveal/core";

const keys = (pressed: Partial<Record<"altKey" | "ctrlKey" | "metaKey" | "shiftKey", boolean>>) => ({
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...pressed,
});

afterEach(() => {
  Platform.isDesktopApp = true;
});

describe("links", () => {
  it("keeps only the file part of a link", () => {
    expect(cleanLinkpath("Dune#Chapter 1|the book")).toBe("Dune");
    expect(cleanLinkpath("Notes/Dune^abc123")).toBe("Notes/Dune");
    expect(cleanLinkpath("my%20scan.pdf")).toBe("my scan.pdf");
  });

  it("finds wiki and Markdown links and embeds in a line, skipping web links", () => {
    const line = "See [[Dune|the book]], ![[cover.jpg]], [scan](Scans/my%20scan.pdf) and [site](https://example.com).";
    expect(linksInLine(line).map((link) => [link.target, link.embed])).toEqual([
      ["Dune|the book", false],
      ["cover.jpg", true],
      ["Scans/my%20scan.pdf", false],
    ]);
    expect(linkAt(line, line.indexOf("the book"))?.target).toBe("Dune|the book");
    expect(linkAt(line, 1)).toBeNull();
  });

  it("doesn't treat a Meta Bind view field as a link", () => {
    expect(linksInLine("**Item:** `VIEW[{Image}][link]`")).toEqual([]);
  });
});

describe("the tag", () => {
  it("matches frontmatter or inline tags, any case, with or without #, nested tags too", () => {
    expect(hasRevealTag(["#digi_crafts"], "digi_crafts")).toBe(true);
    expect(hasRevealTag(["#Digi_Crafts"], "#digi_crafts")).toBe(true);
    expect(hasRevealTag(["#digi_crafts/yarn"], "digi_crafts")).toBe(true);
    expect(hasRevealTag(["#digi_crafts_old", "#crafts"], "digi_crafts")).toBe(false);
    expect(hasRevealTag(["#digi_crafts"], "")).toBe(false);
  });
});

describe("the modifier key", () => {
  it("Alt alone, and nothing else held", () => {
    expect(matchesModifier(keys({ altKey: true }), "alt", false)).toBe(true);
    expect(matchesModifier(keys({ altKey: true, shiftKey: true }), "alt", false)).toBe(false);
    expect(matchesModifier(keys({}), "alt", false)).toBe(false);
  });

  it("Ctrl+Alt on Windows/Linux, Cmd+Option on a Mac", () => {
    expect(matchesModifier(keys({ altKey: true, ctrlKey: true }), "modAlt", false)).toBe(true);
    expect(matchesModifier(keys({ altKey: true, metaKey: true }), "modAlt", true)).toBe(true);
    expect(matchesModifier(keys({ altKey: true, ctrlKey: true }), "modAlt", true)).toBe(false);
  });

  it("Shift+Alt", () => {
    expect(matchesModifier(keys({ altKey: true, shiftKey: true }), "shiftAlt", false)).toBe(true);
    expect(matchesModifier(keys({ altKey: true }), "shiftAlt", false)).toBe(false);
  });
});

describe("revealing", () => {
  function setup() {
    const app = new App();
    app.vault.seedFile("Crafts/Granny square.md");
    app.vault.seedFile("Crafts/scans/pattern-scan.pdf");
    const showInFolder = vi.fn();
    (app as unknown as { showInFolder: typeof showInFolder }).showInFolder = showInFolder;
    Notice.log = [];
    return { app, showInFolder };
  }

  it("opens the system explorer at the linked file, ignoring heading and alias", () => {
    const { app, showInFolder } = setup();
    revealLink(app as never, "pattern-scan.pdf|the scan", "Crafts/Granny square.md");
    expect(showInFolder).toHaveBeenCalledWith("Crafts/scans/pattern-scan.pdf");
  });

  it("says so when the file doesn't exist, and does nothing else", () => {
    const { app, showInFolder } = setup();
    revealLink(app as never, "Blocking guide#Wet blocking", "Crafts/Granny square.md");
    expect(Notice.log).toEqual(["File not found: Blocking guide"]);
    expect(showInFolder).not.toHaveBeenCalled();
  });

  it("does nothing on mobile", () => {
    const { app, showInFolder } = setup();
    Platform.isDesktopApp = false;
    revealLink(app as never, "pattern-scan.pdf", "Crafts/Granny square.md");
    expect(showInFolder).not.toHaveBeenCalled();
    expect(Notice.log).toEqual([]);
  });
});
