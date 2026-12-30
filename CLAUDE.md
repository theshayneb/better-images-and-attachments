# Better Images & Attachments: notes for Claude Code

The owner's Obsidian plugin: Attachment Steward's attachment organizer (`src/steward/`) plus Image Converter's crop / rotate / flip editor (`src/crop/`), opened from image right-click menus, plus a cover downloader (`src/covers/`) for web links in the `Image` / `WideImage` properties, plus a large-image finder (`src/resize/`) that lists oversized images to shrink in place one by one, plus "Show in system explorer" for links (`src/reveal/`: modifier-click anywhere, folder icons in notes with a tag; desktop only). The owner only wants crop/rotate/flip from Image Converter; don't bring back its other features. Installed with BRAT from `theshayneb/better-images-and-attachments` (renamed from `better-images`; GitHub redirects the old name, but `gh api` writes need the new one). Keep the plugin id `better-images`: changing it would orphan the installed plugin and its `data.json`.

## Workflow

- Push finished, checked work straight to `main`. No pull requests, no asking first.
- Every change that ships gets a new patch version and a GitHub release:
  1. Bump the version in `manifest.json`, `package.json` and `package-lock.json` (top-level `version` and `packages[""].version`), and add it to the top of `versions.json` mapped to `manifest.json`'s `minAppVersion`.
  2. Add a `## [x.y.z] - YYYY-MM-DD` entry at the top of `CHANGELOG.md`. The release workflow uses it as the release notes and fails without it.
  3. Commit and push to `main`, then publish with `.github/workflows/release.yml`: push the tag `x.y.z` (no `v` prefix), or where tag pushes are blocked run the "Release Plugin" workflow on `main` with `version: x.y.z`; it creates the tag itself.
  4. Tell the owner the version number. Don't give them git commands; they use the GitHub web interface.
- Never reuse a version number that was already tagged or released.

## Checks before pushing

```
npm run typecheck
npm test            # tests/ (crop tool) and test-steward/ (attachments, own Obsidian mock)
npm run lint        # warnings only in src/crop/Crop.ts (copied from Image Converter)
npm run build
```

## Things to know

- Several devices share the vault through Obsidian Sync; the desktop is always on, the phone and tablet sync rarely. Automatic vault changes (cover downloads and renames, organizing attachments) must go through `BackgroundTasks` (`src/background.ts`): only when `enabled` (device-local via `app.saveLocalStorage`, saved as "on"/"off" because a falsy value may clear the entry; default off on mobile) and via `whenReady` (45 s after start-up, after a mobile resume or coming back online following ≥30 s away; never on desktop window focus changes, which Windows/macOS also report when Obsidian is merely covered). Never write `data.json`, record files or images when the content is unchanged; `saveAll` and `Store.flushShard` already skip those. `onExternalSettingsChange` merges incoming settings.
- `data.json` holds the attachment settings under `attachmentSteward`, the cover settings under `coverImages`, the large-image limits under `largeImages` and the reveal settings under `revealInExplorer`. `src/main.ts` owns `saveData`; the organizer saves through the `StewardHost` it is given.
- Attachment records are sharded under the plugin folder in `records/`, not in `data.json`.
- On first run (no `attachmentSteward` saved) the plugin imports the stand-alone Attachment Steward's `data.json` and `records/` (`src/steward/import.ts`); the settings tab has an Import button for doing it again.
- Cover images: saved to `Images/` next to the note, named after the note (`-wide` for WideImage), or after the `Album` property for notes tagged `#song` (shared, reused if it exists). The organizer skips them via `Store.isProtected`, which `src/main.ts` points at `CoverDownloader.isCover`; instead `CoverDownloader.onNoteRenamed` renames/moves a note's own covers when the note is renamed.
- `src/reveal/` finds links both from the rendered page (`a.internal-link[data-href]`, `.internal-embed[src]`, which also covers Meta Bind fields drawn after render) and, in Live Preview, from the note's text through CodeMirror; DOM icons inside CodeMirror widgets are safe because CodeMirror ignores mutations inside widgets. Modifier-clicks are caught on the window in the capture phase (document-level capture listeners lose to Obsidian's own, which then opens the link in a new tab). The feature starts first in `onload`, and every feature starts through `startSafely`. Iterate open notes through `RevealFeature.openNotes()`: `getLeavesOfType("markdown")` also returns unloaded background tabs (placeholder views with no `contentEl`).
- `src/steward/` keeps upstream Attachment Steward's code style (eslint override in `eslint.config.mjs`) so upstream fixes can be compared and ported.
- Settings page: headings come from `src/settings-headings.ts` (`FoldingHeadings`), and every one folds (state per device, local storage `bia-folded-settings`). The owner wants the same layout in all their plugins: This device first, everyday settings in view, a rarely needed setting under "More" in its own part, and Advanced last, only for what affects the whole plugin. `test-steward/settings-screen.test.ts` lists every setting under its heading; add new ones there.
