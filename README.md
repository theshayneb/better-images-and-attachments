# Better Images & Attachments

An Obsidian plugin that does five things:

- **Organizes attachments**: all of [Attachment Steward](https://github.com/m1roff/obsidian-attachment-steward) by miroff. It files every attachment into templated folders and filenames, remembers each file's original name, and never breaks links.
- **Downloads cover images** linked in a note's `Image` and `WideImage` properties into an `Images` folder next to the note.
- **Finds oversized images** and shrinks them, one by one, to a size you pick.
- **Shows linked files in the system explorer**: Alt-click a link, or click the folder icon shown in tagged notes (desktop only).
- **Crops, rotates and flips images**: the crop tool from [Image Converter](https://github.com/xRyul/obsidian-image-converter) by xRyul, opened from an image's right-click menu. Nothing else from Image Converter is included.

Plugin ID: `better-images`.

## Install with BRAT

1. Install and enable the **BRAT** community plugin.
2. In BRAT's settings choose **Add beta plugin** and enter `theshayneb/better-images-and-attachments`.
3. Enable **Better Images & Attachments** under Settings → Community plugins.

### Moving over from Attachment Steward

The first time it runs, the plugin copies the settings and attachment records of the Attachment Steward plugin installed in the same vault, and shows a notice when it has. Then **turn off Attachment Steward**, or both will organize your attachments.

You can repeat the import any time with **Import** in this plugin's settings, under **Advanced → Maintenance**; it replaces the attachment settings and records with Attachment Steward's.

## Several devices with Obsidian Sync

Automatic changes to the vault (downloading covers, renaming covers when a note is renamed, organizing attachments) happen only on a device with **Run background tasks on this device** turned on, under **This device** in the settings. It's saved on each device and not synced: on by default for desktop, off for phone and tablet. Keep it on for one always-on device. Elsewhere, new attachments keep their original name until that device organizes them after they sync; commands and menus still work everywhere.

Automatic work also waits 45 seconds after Obsidian starts, after a phone or tablet comes back to the foreground, or after coming back online (each only after being away for at least 30 seconds), so Sync can catch up first. Settings and attachment records are only written when they actually change, and settings that arrive through Sync are taken in rather than overwritten.

## Crop, rotate or flip an image

Open the editor in any of these ways:

- Right-click an image in the file list.
- Right-click an image shown in a note.
- In the editor, right-click on an image link (`![[photo.png]]` or `![](photo.png)`).
- Run the command **Crop, rotate or flip image** while viewing an image, or with the cursor on an image link.

In the editor, drag a crop box (optionally locked to a ratio such as 1:1 or 16:9), rotate, flip, zoom, then **Save**. Saving overwrites the image at the same path in the same format, so links and attachment records stay valid. Works with PNG, JPG and WebP.

Drawing the crop box needs a mouse or trackpad; on a phone, rotate and flip work but dragging a crop box doesn't.

## Show in system explorer (desktop)

- **Alt-click** any link or embed (Reading view, Live Preview or Source mode) to open the system file explorer with that file selected. This includes links drawn by other plugins, such as a Meta Bind `VIEW[{Image}][link]` field, and links in the Properties panel. A link to a missing file shows "File not found".
- In notes tagged `#digi_crafts` (or a nested tag like `#digi_crafts/yarn`), a small folder icon after each link, and a button in the corner of each embed, does the same. There's no icon on missing files, and none on the line you're editing in Live Preview.
- Settings, under **Show in system explorer**: Alt-click on/off, the key (Alt, Ctrl+Alt / Cmd+Option, Shift+Alt), icons on/off, the tag, and icons on all links or only attachments.
- If icons or Alt-click don't seem to work, run **Show in system explorer: check this note**: it says whether the feature is running, whether the note has the tag, and how many links and icons it sees. Icons never show on the line you're editing in Live Preview.
- This uses Obsidian's own "Show in system explorer", which isn't an official plugin API; if a future Obsidian version changes it, you'll see "Couldn't open the system explorer".

## Large images

Run **Find large images** from the command palette (whole vault), or right-click a folder → **Find large images** (that folder and its subfolders). It lists PNG, JPG and WebP images larger than 1 MB or wider/taller than 3000 px, biggest first:

- Each row shows a thumbnail, the file size and dimensions, and a suggested size: 1920 px on the longer side (or three quarters of an image already within that), with the percentage and a rough new file size. Change the number if you like, then **Resize** or **Skip**. **Open** opens the image in a tab.
- Click a thumbnail to see the picture at its real size (scroll around it); click the picture to fit it to the window and back.
- **Resize** saves the smaller image over the original with the same name, path and format, so links keep working. It can't be undone in Obsidian (Sync's version history may still have the old one), and camera details and location stored in photos are not kept.
- The limits and the suggested size are under **Large images** in the settings.

## Cover images

If a note's `Image` or `WideImage` property holds a web link (`https://…`), the plugin downloads the image into the `Images` folder next to the note and changes the property to link to the saved file:

| Note | Property | Saved as |
| --- | --- | --- |
| `Books/Dune.md` | `Image` | `Books/Images/Dune.jpg` |
| `Books/Dune.md` | `WideImage` | `Books/Images/Dune-wide.jpg` |
| `Music/Love.md`, tagged `#song`, `Album: Beatles Album2` | `Image` | `Music/Images/Beatles Album2.jpg` |

- Notes tagged `#song` with an `Album` property are named after the album, so all songs on an album share one image. If that album's image already exists, it is linked without downloading again.
- For other notes, a new link replaces the existing image of the same name.
- The file extension comes from the downloaded image itself; links that don't lead to an image (for example a web page) are left as they are, with a notice.
- Runs automatically a moment after a web link is added to one of those properties, on the device running background tasks (turn off under **Cover images** in settings). For notes that already have web links, run **Download cover images in all notes**, **Download cover images in current note**, or right-click a folder → **Download cover images**.
- Renaming or moving a note renames its covers to match (`Dune.jpg` → `Dune Messiah.jpg`) and moves them to the `Images` folder next to the note, updating the properties. Only covers named after the note are renamed; shared album covers and other images stay as they are.
- The attachment organizer itself never moves or renames cover images (files linked from `Image` or `WideImage`).

## Organizing attachments

- Moves and renames new attachments as soon as a note links to them, using templates such as `${notename}`, `${originalname}`, `${date}` and `${md5}`.
- Keeps each attachment's original name, so rules can be changed and reapplied any time.
- Moves attachments along when their note is renamed.
- Folder right-click menu (**Organize attachments**): adopt, reapply rules, prune records, find attachments with no links, exclude the folder.
- Commands: reapply rules (all, active note), adopt unmanaged attachments (active note, whole vault), prune orphaned records.

If your name template uses `${md5}`, cropping an image changes its contents, so the next **Reapply rules** gives it a new name.

More detail: [docs/attachment-steward/README.md](docs/attachment-steward/README.md).

## Development

```
npm ci
npm run typecheck
npm test            # tests/ (crop tool) and test-steward/ (attachments, covers)
npm run lint
npm run build       # writes build/main.js, build/manifest.json, build/styles.css
```

`src/main.ts` is the plugin; the attachment organizer is in `src/steward/`, the crop tool in `src/crop/`, the cover downloader in `src/covers/`, the large-image finder in `src/resize/` and "Show in system explorer" in `src/reveal/`. Releases are published by `.github/workflows/release.yml`; see [CHANGELOG.md](CHANGELOG.md).

## License

MIT. See [LICENSE](LICENSE) for the copyright notices of both original plugins.
