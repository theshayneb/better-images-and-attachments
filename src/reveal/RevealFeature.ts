import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder, StateEffect } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from "@codemirror/view";
import { editorInfoField, editorLivePreviewField, getAllTags, MarkdownView, Platform, Plugin, setIcon, setTooltip, TFile } from "obsidian";
import { hasRevealTag, linkAt, linksInLine, matchesModifier, resolveLink, revealLink, RevealSettings } from "./core";

const ICON_CLASS = "better-images-reveal-icon";
const CORNER_CLASS = "better-images-reveal-corner";
const TOOLTIP = "Show in system explorer";

/** Tells the Live Preview icons to redraw (tag or settings changed). */
const refreshEffect = StateEffect.define<null>();

/**
 * "Show in system explorer" for links, desktop only:
 * - Alt-click (or the chosen modifier) on any link or embed reveals its file.
 * - In notes with the configured tag, a folder icon after each link (and a
 *   button in the corner of each embed) does the same.
 *
 * Works from what's on screen as well as from the note's text, so links
 * drawn by other plugins (e.g. a Meta Bind `VIEW[{Image}][link]` field) are
 * covered too.
 */
export class RevealFeature {
    /** Whether each open note had the tag at the last check, to redraw only when that changes. */
    private readonly tagged = new Map<string, boolean>();
    private scheduled = false;
    private active = false;

    constructor(
        private readonly plugin: Plugin,
        private readonly settings: () => RevealSettings
    ) {}

    get app() {
        return this.plugin.app;
    }

    register(): void {
        // Desktop only; also skipped where there's no page at all (automated tests).
        if (!Platform.isDesktopApp || typeof document === "undefined") return;
        this.active = true;
        const { plugin } = this;

        // On the window, in the capture phase: the very first place a click
        // arrives, before any listener Obsidian or the editor put on the
        // document, so the modifier click wins over opening the link (in a new
        // tab) or adding another cursor. mousedown is where the editor places
        // cursors; click is where links open. The main window, and every
        // pop-out window as it opens.
        const listenIn = (win: Window) => {
            plugin.registerDomEvent(win, "mousedown", (evt) => this.onModifierClick(evt, false), true);
            plugin.registerDomEvent(win, "mouseup", (evt) => this.onModifierClick(evt, false), true);
            plugin.registerDomEvent(win, "click", (evt) => this.onModifierClick(evt, true), true);
        };
        listenIn(activeWindow);
        plugin.registerEvent(plugin.app.workspace.on("window-open", (_win, window) => listenIn(window)));

        plugin.registerEditorExtension(this.livePreviewIcons());

        // Rendered links appear (and other plugins draw theirs) at any time.
        const observer = new MutationObserver(() => this.scheduleDecorate());
        plugin.app.workspace.onLayoutReady(() => {
            observer.observe(plugin.app.workspace.containerEl, { childList: true, subtree: true });
            this.refresh();
        });
        plugin.register(() => observer.disconnect());
        plugin.registerEvent(plugin.app.workspace.on("layout-change", () => this.scheduleDecorate()));
        plugin.registerEvent(
            plugin.app.metadataCache.on("changed", (file) => {
                const now = this.isTagged(file.path);
                if (this.tagged.get(file.path) === now) return;
                this.tagged.set(file.path, now);
                this.refresh();
            })
        );
        plugin.register(() => this.removeAllIcons());
    }

    /** A one-line report on the active note, for the "check this note" command. */
    describeActiveNote(): string {
        if (!this.active) return "Show in system explorer isn't running on this device (desktop only).";
        const settings = this.settings();
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        const path = view?.file?.path;
        if (!view || !path) return "Open a note first.";
        const tagged = this.isTagged(path);
        const links = view.contentEl.querySelectorAll("a.internal-link, .cm-hmd-internal-link, .internal-embed[src]").length;
        const icons = view.contentEl.querySelectorAll(`.${ICON_CLASS}, .${CORNER_CLASS}`).length;
        const key = { alt: "Alt", modAlt: Platform.isMacOS ? "Cmd+Option" : "Ctrl+Alt", shiftAlt: "Shift+Alt" }[settings.modifier];
        return [
            `Show in system explorer is running.`,
            `Modifier-click: ${settings.modifierClick ? `on (${key})` : "off"}. Inline icons: ${settings.inlineIcons ? "on" : "off"}.`,
            `This note ${tagged ? "has" : "doesn't have"} the tag #${settings.tag}.`,
            `Links on screen: ${links}. Icons shown: ${icons}.`,
        ].join("\n");
    }

    /** Redraws icons everywhere, e.g. after a settings change. */
    refresh(): void {
        if (!this.active) return;
        this.tagged.clear(); // the tag itself may have changed
        this.scheduleDecorate();
        for (const view of this.openNotes()) {
            const cm = (view as MarkdownView & { editor?: { cm?: EditorView } }).editor?.cm;
            cm?.dispatch({ effects: refreshEffect.of(null) });
        }
    }

    /**
     * Notes open in tabs. Leaves out tabs Obsidian hasn't loaded yet (it keeps
     * background tabs as placeholders until you look at them): those have no
     * note content, and skipping them keeps one from stopping the rest.
     */
    private openNotes(): MarkdownView[] {
        return this.app.workspace
            .getLeavesOfType("markdown")
            .map((leaf) => leaf.view)
            .filter((view): view is MarkdownView => view instanceof MarkdownView && !!view.contentEl);
    }

    private iconsWanted(sourcePath: string | undefined): boolean {
        const settings = this.settings();
        return !!sourcePath && settings.inlineIcons && this.isTagged(sourcePath);
    }

    private isTagged(path: string): boolean {
        const file = this.app.vault.getAbstractFileByPath(path);
        if (!(file instanceof TFile)) return false;
        const cache = this.app.metadataCache.getFileCache(file);
        return !!cache && hasRevealTag(getAllTags(cache) ?? [], this.settings().tag);
    }

    /** Resolved target of `link` if it should get an icon under the current settings. */
    private iconTarget(link: string, sourcePath: string): TFile | null {
        const file = resolveLink(this.app, link, sourcePath);
        if (!file) return null;
        if (this.settings().iconScope === "attachments" && file.extension === "md") return null;
        return file;
    }

    private makeIcon(cls: string, link: string, sourcePath: string): HTMLElement {
        const el = createSpan({ cls, attr: { role: "button" } });
        el.setAttribute("aria-label", TOOLTIP);
        el.setAttribute("data-reveal-link", link);
        setIcon(el, "folder-open");
        setTooltip(el, TOOLTIP);
        const stop = (evt: Event) => {
            evt.preventDefault();
            evt.stopPropagation();
        };
        el.addEventListener("mousedown", stop);
        el.addEventListener("click", (evt) => {
            stop(evt);
            revealLink(this.app, link, sourcePath);
        });
        return el;
    }

    // ---- Modifier-click ---------------------------------------------------

    private onModifierClick(evt: MouseEvent, isClick: boolean): void {
        const settings = this.settings();
        if (!settings.modifierClick || evt.button !== 0) return;
        if (!matchesModifier(evt, settings.modifier, Platform.isMacOS)) return;
        const { target } = evt;
        if (!(target instanceof Element) || target.closest(`.${ICON_CLASS}, .${CORNER_CLASS}`)) return;

        const found = this.linkFromEvent(target, evt);
        if (!found) return;
        evt.preventDefault();
        evt.stopImmediatePropagation();
        // Reveal once per click: on the click itself, not also on its mousedown.
        if (isClick) revealLink(this.app, found.link, found.sourcePath);
    }

    /** The link under a click, from the rendered page or, in the editor, from the note's text. */
    private linkFromEvent(target: Element, evt: MouseEvent): { link: string; sourcePath: string } | null {
        const sourcePath = this.sourcePathFor(target);
        if (sourcePath === null) return null;

        const anchor = target.closest<HTMLElement>("a.internal-link, .internal-link[data-href]");
        const href = anchor?.getAttribute("data-href") ?? anchor?.getAttribute("href");
        if (anchor && href) return { link: href, sourcePath };

        const embed = target.closest<HTMLElement>(".internal-embed[src]");
        const src = embed?.getAttribute("src");
        if (embed && src) return { link: src, sourcePath };

        // A link in the Properties panel.
        const property = target.closest<HTMLElement>(".metadata-link-inner");
        if (property?.textContent) return { link: property.textContent, sourcePath };

        // Live Preview or Source mode: read the link from the text under the click,
        // never from what's shown (an alias would differ).
        const editorEl = target.closest<HTMLElement>(".cm-editor");
        const view = editorEl ? EditorView.findFromDOM(editorEl) : null;
        if (!view || !target.closest(".cm-content")) return null;
        const pos = view.posAtCoords({ x: evt.clientX, y: evt.clientY });
        if (pos === null) return null;
        const line = view.state.doc.lineAt(pos);
        const link = linkAt(line.text, pos - line.from);
        return link ? { link: link.target, sourcePath } : null;
    }

    /** Path of the note a page element belongs to; null if it isn't in a note. */
    private sourcePathFor(el: Element): string | null {
        for (const view of this.openNotes()) {
            if (view.containerEl.contains(el)) return view.file?.path ?? null;
        }
        return this.app.workspace.getActiveFile()?.path ?? "";
    }

    // ---- Icons on rendered links (Reading view, embeds, other plugins' links) ----

    private scheduleDecorate(): void {
        if (this.scheduled) return;
        this.scheduled = true;
        window.requestAnimationFrame(() => {
            this.scheduled = false;
            this.decorateOpenNotes();
        });
    }

    private decorateOpenNotes(): void {
        for (const view of this.openNotes()) {
            try {
                const path = view.file?.path;
                if (path && !this.tagged.has(path)) this.tagged.set(path, this.isTagged(path));
                if (this.iconsWanted(path)) this.decorate(view.contentEl, path as string);
                else this.removeIcons(view.contentEl);
            } catch (err) {
                console.error("[better-images] couldn't add icons to", view.file?.path, err);
            }
        }
    }

    /** Adds missing icons inside `root`, and removes ones whose link no longer qualifies. */
    private decorate(root: HTMLElement, sourcePath: string): void {
        for (const anchor of Array.from(root.querySelectorAll<HTMLElement>("a.internal-link"))) {
            // Live Preview's own links are text in the editor (handled there);
            // links inside widgets (e.g. Meta Bind fields) are rendered elements.
            if (anchor.closest(".metadata-container")) continue;
            const href = anchor.getAttribute("data-href") ?? anchor.getAttribute("href");
            const next = anchor.nextElementSibling;
            const has = next?.classList.contains(ICON_CLASS) && next.getAttribute("data-reveal-link") === href;
            const wanted = !!href && !!this.iconTarget(href, sourcePath);
            if (wanted && !has) {
                if (next?.classList.contains(ICON_CLASS)) next.remove();
                anchor.insertAdjacentElement("afterend", this.makeIcon(ICON_CLASS, href, sourcePath));
            } else if (!wanted && next?.classList.contains(ICON_CLASS)) {
                next.remove();
            }
        }
        for (const embed of Array.from(root.querySelectorAll<HTMLElement>(".internal-embed[src]"))) {
            const src = embed.getAttribute("src") as string;
            const corner = Array.from(embed.children).find((child) => child.classList.contains(CORNER_CLASS));
            const wanted = !!this.iconTarget(src, sourcePath);
            if (wanted && corner?.getAttribute("data-reveal-link") !== src) {
                corner?.remove();
                embed.addClass("better-images-reveal-host");
                embed.appendChild(this.makeIcon(CORNER_CLASS, src, sourcePath));
            } else if (!wanted && corner) {
                corner.remove();
            }
        }
    }

    private removeIcons(root: HTMLElement): void {
        for (const el of Array.from(root.querySelectorAll(`.${ICON_CLASS}, .${CORNER_CLASS}`))) {
            // Live Preview's own icons belong to the editor, which redraws them itself.
            if (!el.classList.contains("better-images-reveal-widget")) el.remove();
        }
    }

    private removeAllIcons(): void {
        for (const view of this.openNotes()) this.removeIcons(view.contentEl);
    }

    // ---- Icons after links written in the note (Live Preview) ----

    private livePreviewIcons() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias -- the editor plugin class below needs this feature
        const feature = this;

        class RevealIconWidget extends WidgetType {
            constructor(
                readonly link: string,
                readonly sourcePath: string
            ) {
                super();
            }
            eq(other: RevealIconWidget): boolean {
                return other.link === this.link && other.sourcePath === this.sourcePath;
            }
            toDOM(): HTMLElement {
                const el = feature.makeIcon(ICON_CLASS, this.link, this.sourcePath);
                el.addClass("better-images-reveal-widget");
                return el;
            }
            ignoreEvent(): boolean {
                return true;
            }
        }

        return ViewPlugin.fromClass(
            class {
                decorations: DecorationSet;
                constructor(view: EditorView) {
                    this.decorations = this.build(view);
                }
                update(update: ViewUpdate) {
                    const refreshed = update.transactions.some((tr) => tr.effects.some((effect) => effect.is(refreshEffect)));
                    if (update.docChanged || update.viewportChanged || update.selectionSet || refreshed || update.focusChanged) {
                        this.decorations = this.build(update.view);
                    }
                }
                build(view: EditorView): DecorationSet {
                    const builder = new RangeSetBuilder<Decoration>();
                    const { state } = view;
                    if (!state.field(editorLivePreviewField, false)) return builder.finish();
                    const sourcePath = state.field(editorInfoField, false)?.file?.path;
                    if (!sourcePath || !feature.iconsWanted(sourcePath)) return builder.finish();

                    // The raw link text shows on the lines being edited: no icons there.
                    const editing = new Set<number>();
                    for (const range of state.selection.ranges) {
                        const first = state.doc.lineAt(range.from).number;
                        const last = state.doc.lineAt(range.to).number;
                        for (let lineNo = first; lineNo <= last; lineNo++) editing.add(lineNo);
                    }

                    const tree = syntaxTree(state);
                    for (const { from, to } of view.visibleRanges) {
                        let pos = from;
                        while (pos <= to) {
                            const line = state.doc.lineAt(pos);
                            if (!editing.has(line.number)) {
                                for (const link of linksInLine(line.text)) {
                                    // Embeds get the corner button instead; code isn't a link.
                                    if (link.embed) continue;
                                    const node = tree.resolveInner(line.from + link.from + 1, 1);
                                    if (/code|math|comment/i.test(node.name)) continue;
                                    if (!feature.iconTarget(link.target, sourcePath)) continue;
                                    builder.add(line.from + link.to, line.from + link.to, Decoration.widget({ widget: new RevealIconWidget(link.target, sourcePath), side: 1 }));
                                }
                            }
                            pos = line.to + 1;
                        }
                    }
                    return builder.finish();
                }
            },
            { decorations: (plugin) => plugin.decorations }
        );
    }
}

