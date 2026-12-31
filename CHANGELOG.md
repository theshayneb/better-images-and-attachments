# Changelog

## [1.0.14] - 2026-12-31

- Fixed: an image dropped into a note on another device (laptop, phone or tablet) could keep its "Pasted image …" name. When Sync delivered the note before the image, the note's link only connected to the image later, without the note changing, and the organizer missed it. It now notices when a note's links connect to a newly arrived file.
- New command **Check this note's attachments**: for each image the open note links to, says whether it's already named correctly, what it would be renamed to and why it wasn't (for example not tracked yet, or a cover image, which is never renamed), and which command fixes it.

## [1.0.13] - 2026-12-29

- The settings page has the same layout as the owner's other plugins. Every setting is still there, and nothing you've set changes. Every heading folds, and each device remembers which ones you've folded. "Expand all" and "Collapse all" are at the top.
- Rarely needed settings are under **More** in their own part. The repair buttons, the Attachment Steward import and the debug log are under **Advanced**.

## [1.0.12] - 2026-12-20

- Fixed: **Run background tasks on this device** couldn't be turned off on a computer (for example a laptop): the "off" setting could be lost and it came back on. It's now saved in a way that sticks. Turn it off on every computer except the always-on one.

## [1.0.11] - 2026-12-17

- Fixed: folder icons didn't appear at all when a tab Obsidian hadn't loaded yet came before the note in the tab list (Obsidian keeps background tabs unloaded until you look at them). Those tabs are now skipped, and a problem in one tab no longer stops icons in the others.

## [1.0.10] - 2026-12-17

- Fixed: Alt-click on a link could open it in a new tab instead of showing it in the system explorer, because Obsidian got the click first. The plugin now catches the click before anything else in the window does (pop-out windows too).
- "Show in system explorer" now starts before the plugin's other features, and if any feature fails to start you get a notice saying which; the others still start.
- New command **Show in system explorer: check this note**: says whether the feature is running, whether the note has the tag, and how many links and icons it sees.

## [1.0.9] - 2026-12-16

New: **Show in system explorer** for links (desktop only; nothing changes on phone or tablet).

- **Alt-click** any link or embed, in Reading view, Live Preview or Source mode, to open the system file explorer with its file selected. Works on links drawn by other plugins too, such as a Meta Bind `VIEW[{Image}][link]` field, and on links in the Properties panel. A link to a file that doesn't exist shows "File not found". Ordinary clicks, and Alt-clicks elsewhere, behave as before; web links are left alone.
- **Folder icons** in notes tagged `#digi_crafts` (frontmatter or inline, any case, nested tags too): a small icon after each link, and a button in the top-right corner of each embed, does the same. No icon for missing files, none on the line you're editing in Live Preview, and they appear or disappear as soon as the tag is added or removed.
- New settings under **Show in system explorer**: turn Alt-click and the icons on or off, choose the key (Alt, Ctrl+Alt / Cmd+Option, or Shift+Alt), the tag, and whether icons go on all links or only on attachments (not notes).

## [1.0.8] - 2026-12-08

- New: **Find large images**, from the command palette (whole vault) or a folder's right-click menu (that folder and its subfolders). Lists PNG, JPG and WebP images larger than 1 MB or wider/taller than 3000 px, biggest first, with a thumbnail, file size and dimensions. Each has a suggested size (1920 px on the longer side, or three quarters of an image already within that) shown as pixels and a percentage with a rough new file size; change it if you like, then **Resize** or **Skip** them one by one. **Open** opens the image in a tab.
- Click a thumbnail to see the picture at its real size (one image pixel per screen pixel, scrollable); click the picture to switch between real size and fitting the window.
- Resizing saves the smaller image over the original, with the same name, path and format, so links keep working. It can't be undone in Obsidian (Sync's version history may still have the old one). Camera details and location stored in photos are not kept.
- The limits and the suggested size can be changed under **Large images** in the settings.

## [1.0.7] - 2026-11-21

- Fixed: on desktop, covers of new notes often weren't downloaded automatically. Every time Obsidian came back to the foreground, which Windows and macOS also report when another window had been covering it, the 45-second wait for Sync started over, so queued work kept being put off. On desktop, coming back to the foreground no longer restarts the wait (Obsidian keeps syncing in the background there). On phone and tablet it restarts only after being away for at least 30 seconds, and coming back online only after being offline for at least 30 seconds.

## [1.0.6] - 2026-11-18

Stops devices overwriting each other through Obsidian Sync, and makes start-up faster.

- New setting **Run background tasks on this device** (under **This device**), saved on each device and not synced. On by default for desktop, off for phone and tablet. Only a device with it on downloads cover images automatically, renames covers when a note is renamed, and organizes attachments. Elsewhere attachments are left as they are (pasted images keep their "Pasted image …" name) until the background device organizes them after they sync. Commands and menus still work on every device.
- Automatic work waits 45 seconds after Obsidian starts, comes back to the foreground or comes back online, so Sync can bring the vault up to date first.
- `data.json`, attachment record files and cover images are only written when their content actually changed. Before, every device rewrote `data.json` on every record save and every time Obsidian closed, so a device with old settings could overwrite newer ones.
- Settings that arrive through Sync are now taken in straight away (merged with any change made on this device that wasn't saved yet), instead of being overwritten by this device's older copy later.
- A cover rename no longer rewrites the note when Obsidian already updated the link.
- Faster start-up: attachment records are read in parallel in the background instead of one by one before the plugin finishes loading. Files that arrive meanwhile are handled once the records are in.
- Fixed: re-running rules on an attachment that already had its numbered name (`Note-1.png`) tried to move it onto itself.
- Requires Obsidian 1.8.7 or newer.

## [1.0.5] - 2026-10-12

- Fixed: renaming a note (for example a #book note) left its cover images under the old name. Now `Images/<old name>.jpg` and `<old name>-wide.jpg` are renamed to the note's new name, moved to the `Images` folder next to the note if the note moved, and the `Image` / `WideImage` properties are updated. Album covers of #song notes are shared and stay as they are; images with other names are left alone, and an existing image with the new name is never overwritten.

## [1.0.4] - 2026-10-12

- "Download cover images" (commands and folder menu) now shows "Downloading covers for 40 notes…" while it works, counting notes as they finish, then the summary.

## [1.0.3] - 2026-10-12

- New: **cover images**. When a note's `Image` or `WideImage` property holds a web link, the image is downloaded to the `Images` folder next to the note and the property is changed to link to the saved file. It is named after the note (`Dune.jpg`, `Dune-wide.jpg`); notes tagged `#song` are named after their `Album` property instead, and songs on an album that already has an image reuse it without downloading again.
- Happens automatically a moment after the link is added (can be turned off in settings), or on demand: commands "Download cover images in current note" / "in all notes", and "Download cover images" in a folder's right-click menu.
- The attachment organizer leaves cover images (any file linked from an `Image` or `WideImage` property) where they are, with their names.

## [1.0.2] - 2026-10-11

- Fixed: if version 1.0.0 had ever run, 1.0.1 skipped importing your Attachment Steward settings and used the default attachment settings instead. This version imports them once on start-up (replacing the defaults), as long as Attachment Steward is still installed in the vault.

## [1.0.1] - 2026-10-11

- Slimmed down to Attachment Steward plus crop / rotate / flip. All other Image Converter features are gone (paste conversion, compression, resizing, annotation, alignment, captions, batch processing), so the settings tab now only has the attachment settings.
- Imports your Attachment Steward settings and attachment records automatically on first run, and from **Import** at the top of the settings any time.
- **Crop, rotate or flip** in the right-click menu of PNG, JPG and WebP images (file list and images in notes) and of image links in the editor, plus a command for the open image or the image link under the cursor.

## [1.0.0] - 2026-10-11

First release of Better Images & Attachments, combining Image Converter 1.4.6 and Attachment Steward 0.6.0 into one plugin (ID `better-images`).

- All Image Converter features: convert, compress, resize, crop, rotate, flip, annotate, align, captions, batch processing.
- All Attachment Steward features: templated attachment folders and names, original-name tracking, note-rename handling, exclusions, adopt / reapply / prune.
- One settings tab with **Images** and **Attachments** sections.
- Folder right-click menu: Attachment Steward's submenu is now called **Organize attachments**.
- Commands are listed under Better Images & Attachments; "Open Image Converter Settings" is now **Open settings**.
- Settings are stored in this plugin's own `data.json` (attachment settings under `attachmentSteward`), so they don't mix with the original plugins' settings.
