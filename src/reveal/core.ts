import { App, Notice, Platform, TFile } from "obsidian";

export type RevealModifier = "alt" | "modAlt" | "shiftAlt";
export type IconScope = "all" | "attachments";

export interface RevealSettings {
    /** Notes with this tag (or a nested one under it) get inline icons. */
    tag: string;
    iconScope: IconScope;
    modifier: RevealModifier;
    modifierClick: boolean;
    inlineIcons: boolean;
}

export const DEFAULT_REVEAL_SETTINGS: RevealSettings = {
    tag: "digi_crafts",
    iconScope: "all",
    modifier: "alt",
    modifierClick: true,
    inlineIcons: true,
};

/** The file part of a link: no `#heading`, `^block` or `|alias`, URL-decoded. */
export function cleanLinkpath(link: string): string {
    const path = link.split("|")[0].split("#")[0].split("^")[0].trim();
    try {
        return decodeURIComponent(path);
    } catch {
        return path;
    }
}

export function isWebLink(link: string): boolean {
    return /^[a-z][a-z0-9+.-]*:/i.test(link.trim());
}

/** The vault file a link points to from `sourcePath`, or null if it doesn't exist (or is a web link). */
export function resolveLink(app: App, link: string, sourcePath: string): TFile | null {
    if (isWebLink(link)) return null;
    const path = cleanLinkpath(link);
    if (!path) return null;
    return app.metadataCache.getFirstLinkpathDest(path, sourcePath);
}

/** Whether `tags` (as from getAllTags) include `tag` or a nested tag under it, ignoring case and a leading "#". */
export function hasRevealTag(tags: string[], tag: string): boolean {
    const wanted = tag.replace(/^#/, "").trim().toLowerCase();
    if (!wanted) return false;
    return tags.some((raw) => {
        const name = raw.replace(/^#/, "").toLowerCase();
        return name === wanted || name.startsWith(`${wanted}/`);
    });
}

export interface ModifierState {
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
}

/** Whether exactly the chosen modifier combination is held (Ctrl/Cmd+Alt means Cmd+Option on a Mac). */
export function matchesModifier(event: ModifierState, modifier: RevealModifier, isMac: boolean): boolean {
    if (!event.altKey) return false;
    const mod = isMac ? event.metaKey : event.ctrlKey;
    const otherMod = isMac ? event.ctrlKey : event.metaKey;
    if (otherMod) return false;
    switch (modifier) {
        case "alt":
            return !mod && !event.shiftKey;
        case "modAlt":
            return mod && !event.shiftKey;
        case "shiftAlt":
            return !mod && event.shiftKey;
    }
}

export interface LinkInLine {
    /** Character offsets of the whole link in the line, `![[` / `[` to the closing bracket. */
    from: number;
    to: number;
    /** The link target as written, before cleanLinkpath. */
    target: string;
    embed: boolean;
}

const WIKI = /(!?)\[\[([^\]\n]+?)\]\]/g;
const MARKDOWN = /(!?)\[[^\]\n]*\]\(\s*<?([^)>\n]+?)>?(?:\s+"[^"\n]*")?\s*\)/g;

/** Every wiki or Markdown link in a line of text, in order; web links are left out. */
export function linksInLine(text: string): LinkInLine[] {
    const found: LinkInLine[] = [];
    for (const pattern of [WIKI, MARKDOWN]) {
        pattern.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(text)) !== null) {
            const target = match[2].trim();
            if (isWebLink(target)) continue;
            found.push({ from: match.index, to: match.index + match[0].length, target, embed: match[1] === "!" });
        }
    }
    return found.sort((first, second) => first.from - second.from);
}

/** The link covering character `ch` of `text`, if any. */
export function linkAt(text: string, ch: number): LinkInLine | null {
    return linksInLine(text).find((link) => ch >= link.from && ch <= link.to) ?? null;
}

/**
 * Opens the system file explorer with the link's file selected. Desktop
 * only; on mobile it does nothing. Uses Obsidian's own (undocumented)
 * "Show in system explorer" action.
 */
export function revealLink(app: App, link: string, sourcePath: string): void {
    if (!Platform.isDesktopApp) return;
    const file = resolveLink(app, link, sourcePath);
    if (!file) {
        new Notice(`File not found: ${cleanLinkpath(link) || link}`);
        return;
    }
    try {
        const { showInFolder } = app as unknown as { showInFolder?: (path: string) => unknown };
        if (typeof showInFolder !== "function") throw new Error("showInFolder is not available");
        void Promise.resolve(showInFolder.call(app, file.path)).catch((err) => {
            console.error("[better-images] couldn't open the system explorer", err);
            new Notice("Couldn't open the system explorer.");
        });
    } catch (err) {
        console.error("[better-images] couldn't open the system explorer", err);
        new Notice("Couldn't open the system explorer.");
    }
}
