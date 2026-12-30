import { App, Notice, Setting, TFolder } from "obsidian";
import type { FoldingHeadings } from "../../settings-headings";
import type { StewardModule } from "../module";
import { readLogFile } from "../log";
import { formatDate } from "../core/template";
import { FolderSuggest } from "../ui/folderSuggest";
import { CORE_EXTENSIONS, CoreExtension, ExcludedFolder, ExtensionOverride, RootMode } from "./types";

const ROOT_MODE_LABELS: Record<RootMode, string> = {
  obsidian: "Wherever Obsidian puts it (core setting)",
  vaultRoot: "Vault root",
  inFolderBelowRoot: "Fixed folder",
  nextToNote: "Next to note, in folder specified below",
};

/** Triggers a browser-native save-to-Downloads for `content`, without needing to know where any given platform's Downloads folder actually lives. */
function triggerDownload(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  const anchor = createEl("a", { attr: { href: url, download: filename } });
  activeDocument.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const CORE_EXTENSION_DESCRIPTIONS: Record<CoreExtension, string> = {
  md: "Notes. Turning this off would let the plugin move and rename your notes themselves as if they were attachments.",
  canvas: "Canvas files.",
  base: 'Base files. A note embedding a base, e.g. "![[My data.base#View]]", would otherwise get its base moved and renamed like a regular attachment.',
};

/** Where the attachment organizer's settings go in the combined settings tab. */
export interface SettingsPlaces {
  attachments: HTMLElement;
  maintenance: HTMLElement;
  /** Troubleshooting gets its own heading in here. */
  advanced: HTMLElement;
  headings: FoldingHeadings;
}

/** Draws the attachment organizer's settings into the combined settings tab. */
export function renderStewardSettings(at: SettingsPlaces, plugin: StewardModule, redraw: () => void): void {
  new StewardSettingsSection(plugin.app, plugin, at, redraw).display();
}

class StewardSettingsSection {
  constructor(
    private readonly app: App,
    private readonly plugin: StewardModule,
    private readonly at: SettingsPlaces,
    private readonly redraw: () => void
  ) {}

  display(): void {
    const { attachments, maintenance, advanced, headings } = this.at;

    const settings = this.plugin.store.settings;
    const save = (): void => {
      this.plugin.store.scheduleSave();
      this.plugin.applyLogging();
    };

    const location = headings.add(attachments, "attachments/location", "Location", { nested: true, desc: "These settings are independent from Obsidian's own \"Default location for new attachments\" under Settings → Files and links. That core setting only decides where a file lands the instant you attach it — this plugin then reorganizes it from there, right away, using the rules below." });

    new Setting(location)
      .setName("Attachment root location")
      .setDesc("The base folder this plugin files attachments into.")
      .addDropdown((dd) => {
        for (const [value, label] of Object.entries(ROOT_MODE_LABELS)) {
          dd.addOption(value, label);
        }
        dd.setValue(settings.rootMode).onChange((value) => {
          settings.rootMode = value as RootMode;
          save();
          this.redraw();
        });
      });

    if (settings.rootMode === "inFolderBelowRoot" || settings.rootMode === "nextToNote") {
      new Setting(location)
        .setName("Root folder name")
        .setDesc('Folder name appended after the location above, e.g. "_sources". Only used by the "Fixed folder" and "Next to note" locations.')
        .addText((text) =>
          text.setValue(settings.root).onChange((value) => {
            settings.root = value;
            save();
          })
        );
    }

    new Setting(location)
      .setName("Attachment folder template")
      .setDesc(
        "Subfolder path built inside the root above. Variables: ${notepath} (note's folder + title, no extension), ${notename} (title only), ${parent} (note's parent folder name)."
      )
      .addText((text) =>
        text.setValue(settings.pathTemplate).onChange((value) => {
          settings.pathTemplate = value;
          save();
        })
      );

    const locationMore = headings.more(location, "attachments/location");
    new Setting(locationMore)
      .setName("Attachment filename template")
      .setDesc(
        "New filename, without extension — the original extension is always kept as-is. Variables: ${date}, ${notename}, ${md5}, ${originalname} (the file's true original name, frozen the first time it was seen)."
      )
      .addText((text) =>
        text.setValue(settings.formatTemplate).onChange((value) => {
          settings.formatTemplate = value;
          save();
        })
      );

    const dateFormatSetting = new Setting(locationMore).setName("Date format").setDesc("Moment.js format used to render ${date} in the filename template.");
    const dateExampleEl = dateFormatSetting.descEl.createDiv();
    const updateExample = (): void => {
      try {
        dateExampleEl.setText(`Example: ${formatDate(undefined, settings.dateFormat)}`);
      } catch {
        dateExampleEl.setText("Invalid moment.js format");
      }
    };
    dateFormatSetting.addText((text) =>
      text.setValue(settings.dateFormat).onChange((value) => {
        settings.dateFormat = value;
        save();
        updateExample();
      })
    );
    updateExample();

    const behaviour = headings.add(attachments, "attachments/behaviour", "Behaviour", { nested: true });

    new Setting(behaviour)
      .setName("Automatically rename attachment")
      .setDesc("When you rename or move a note, move its attachments along with it and update every link that points to them, everywhere in the vault.")
      .addToggle((t) =>
        t.setValue(settings.autoRenameOnNoteRename).onChange((v) => {
          settings.autoRenameOnNoteRename = v;
          save();
        })
      );

    new Setting(behaviour)
      .setName("Disable notifications")
      .setDesc('Hide the small popup shown after attachments are organized (e.g. "Organized 3 attachments"). Errors are still printed to the developer console either way.')
      .addToggle((t) =>
        t.setValue(settings.disableNotifications).onChange((v) => {
          settings.disableNotifications = v;
          save();
        })
      );

    const behaviourMore = headings.more(behaviour, "attachments/behaviour");
    new Setting(behaviourMore)
      .setName("Clean up empty folders")
      .setDesc("After moving an attachment out, delete its old folder if this plugin just emptied it. Never touches a folder that still holds a note or other files.")
      .addToggle((t) =>
        t.setValue(settings.cleanEmptyFolders).onChange((v) => {
          settings.cleanEmptyFolders = v;
          save();
        })
      );

    new Setting(behaviourMore)
      .setName("Scan frontmatter properties for attachment links")
      .setDesc(
        'Also treat file links written as [[wikilink]] inside frontmatter properties as attachments belonging to the note (not just links in the note body). A plain-string path property (without [[double brackets]]) still can\'t be detected either way.'
      )
      .addToggle((t) =>
        t.setValue(settings.scanFrontmatterLinks).onChange((v) => {
          settings.scanFrontmatterLinks = v;
          save();
        })
      );

    const overrides = headings.add(attachments, "attachments/overrides", "Extension overrides", { nested: true, desc: "Use a different folder/filename template for specific file extensions - e.g. keep PDFs in their own folder, separate from images. The extension field is a regular expression (case-insensitive), so e.g. \"jpe?g|png|gif|webp\" matches several extensions in one row." });
    this.renderExtensionOverrides(overrides, settings.extensionOverrides, save);

    new Setting(overrides).addButton((btn) =>
      btn.setButtonText("Add extension override").onClick(() => {
        settings.extensionOverrides.push({
          extension: "",
          pathTemplate: settings.pathTemplate,
          formatTemplate: settings.formatTemplate,
        });
        save();
        this.redraw();
      })
    );

    const exclusions = headings.add(attachments, "attachments/exclusions", "Exclusions", { nested: true });

    for (const extension of CORE_EXTENSIONS) {
      new Setting(exclusions)
        .setName(`Exclude .${extension} files`)
        .setDesc(CORE_EXTENSION_DESCRIPTIONS[extension])
        .addToggle((t) =>
          t.setValue(settings.excludedCoreExtensions[extension]).onChange((v) => {
            settings.excludedCoreExtensions[extension] = v;
            save();
          })
        );
    }

    new Setting(exclusions)
      .setName("Exclude extension pattern")
      .setDesc("Regular expression. File extensions that match are left completely alone by this plugin (Obsidian's own default attachment handling still applies to them).")
      .addText((text) =>
        text
          .setPlaceholder("pdf|docx?|xlsx?|pptx?|zip")
          .setValue(settings.excludeExtensionPattern)
          .onChange((v) => {
            settings.excludeExtensionPattern = v;
            save();
          })
      );

    const folders = headings.add(exclusions, "attachments/exclusions/folders", "Excluded folders", { nested: true, desc: 'Attachments already inside these folders are never touched. Start typing to pick from your existing folders, or type a path that doesn\'t exist yet (e.g. for a folder you plan to create). Same effect as right-clicking a folder → Organize attachments → "Exclude this folder".' });
    this.renderExcludedFolders(folders, settings.excludedFolders, save);

    new Setting(folders).addButton((btn) =>
      btn.setButtonText("Add excluded folder").onClick(() => {
        settings.excludedFolders.push({ path: "", includeSubpaths: true });
        save();
        this.redraw();
      })
    );

    new Setting(maintenance).setName("Managed attachments").setDesc(`${this.plugin.store.count()} tracked`);

    new Setting(maintenance)
      .setName("Reapply rules to all managed attachments")
      .setDesc(
        "Recomputes the destination of every attachment already tracked by this plugin, from its frozen original name. Doesn't discover new attachments or assign owners - use Adopt below for that."
      )
      .addButton((btn) => btn.setButtonText("Run").onClick(() => this.plugin.reapplyAll()));

    new Setting(maintenance)
      .setName("Reapply rules to active note's attachments")
      .setDesc("Same as above, limited to attachments already owned by the currently open note.")
      .addButton((btn) => btn.setButtonText("Run").onClick(() => this.plugin.reapplyActiveNote()));

    new Setting(maintenance)
      .setName("Adopt unmanaged attachments in active note")
      .setDesc(
        "Scans links and embeds in the active note (plus frontmatter [[wikilinks]] if that's on under Attachments), finds attachments not yet tracked or not yet owned by any note, assigns them to this note, then reapplies rules to them."
      )
      .addButton((btn) => btn.setButtonText("Run").onClick(() => this.plugin.adoptActiveNote()));

    new Setting(maintenance)
      .setName("Adopt unmanaged attachments in whole vault")
      .setDesc("Same as above, across every note in the vault.")
      .addButton((btn) => btn.setButtonText("Run").onClick(() => this.plugin.adoptVault()));

    new Setting(maintenance)
      .setName("Prune orphaned records")
      .setDesc("Removes tracked records whose file no longer exists on disk (e.g. deleted while Obsidian wasn't running). Doesn't touch records for files that still exist.")
      .addButton((btn) => btn.setButtonText("Run").onClick(() => this.plugin.prune()));

    const troubleshooting = headings.add(advanced, "advanced/troubleshooting", "Troubleshooting", { nested: true });
    new Setting(troubleshooting)
      .setName("Debug logging")
      .setDesc(
        "Print detailed step-by-step logs to the developer console, prefixed [better-images]. Open the console with Cmd+Option+I (Mac) or Ctrl+Shift+I (Windows/Linux). Leave off for everyday use - it's noisy."
      )
      .addToggle((t) =>
        t.setValue(settings.debugLogging).onChange((v) => {
          settings.debugLogging = v;
          if (!v) settings.debugLogToFile = false;
          save();
          this.redraw();
        })
      );

    if (settings.debugLogging) {
      new Setting(troubleshooting)
        .setName("Also write debug log to a file")
        .setDesc(
          "Keeps the same log lines in a file inside this plugin's own data folder, so they survive a restart or crash - not just the developer console. Trimmed once it passes ~1 MB. Download it below."
        )
        .addToggle((t) =>
          t.setValue(settings.debugLogToFile).onChange((v) => {
            settings.debugLogToFile = v;
            save();
            this.redraw();
          })
        );

      if (settings.debugLogToFile) {
        new Setting(troubleshooting)
          .setName("Download debug log")
          .setDesc("Saves everything recorded so far as a plain text file, wherever your browser/OS puts downloads.")
          .addButton((btn) =>
            btn.setButtonText("Download").onClick(() => {
              void readLogFile(this.plugin.host).then((content) => {
                if (!content) {
                  new Notice("[better-images] Nothing recorded yet.");
                  return;
                }
                triggerDownload(`better-images-attachments-debug-${formatDate(undefined, "YYYY-MM-DD_HH-mm-ss")}.log`, content);
              });
            })
          );
      }
    }
  }

  private renderExcludedFolders(containerEl: HTMLElement, excludedFolders: ExcludedFolder[], save: () => void): void {
    excludedFolders.forEach((entry, index) => {
      const row = containerEl.createDiv({ cls: "ao-excluded-folder-row" });
      const exists = entry.path === "" || this.app.vault.getAbstractFileByPath(entry.path) instanceof TFolder;
      if (!exists) row.addClass("ao-excluded-folder-missing");

      const setting = new Setting(row);
      // No name/desc here — drop the (empty) info column entirely, otherwise
      // Setting still reserves it half the row's width and shoves this
      // fully-custom control off into the right half.
      setting.infoEl.remove();
      setting.controlEl.addClass("ao-excluded-folder-control");
      setting.addText((text) => {
        text.setPlaceholder("e.g. Attachments, or Exports/Telegram").setValue(entry.path);
        text.onChange((v) => {
          entry.path = v;
          save();
        });
        new FolderSuggest(this.app, text.inputEl, (folder) => {
          entry.path = folder.path;
          text.setValue(folder.path);
          save();
          this.redraw();
        });
      });

      // Toggle + trash always render into controlEl by default — pull their
      // elements into this dedicated row so the layout is one deliberate
      // two-line design at every width, not a reflow that depends on how much
      // room happens to be available.
      const metaRow = setting.controlEl.createDiv({ cls: "ao-excluded-folder-meta" });
      const toggleGroup = metaRow.createDiv({ cls: "ao-excluded-folder-toggle-group" });
      if (!exists) {
        toggleGroup.createSpan({ cls: "ao-excluded-folder-warning", text: "⚠ folder not found" });
      }
      toggleGroup.createSpan({ cls: "ao-excluded-folder-hint", text: "Include subfolders" });
      setting.addToggle((t) => {
        t.setValue(entry.includeSubpaths).onChange((v) => {
          entry.includeSubpaths = v;
          save();
        });
        toggleGroup.appendChild(t.toggleEl);
      });
      setting.addExtraButton((btn) => {
        btn
          .setIcon("trash")
          .setTooltip("Remove")
          .onClick(() => {
            excludedFolders.splice(index, 1);
            save();
            this.redraw();
          });
        metaRow.appendChild(btn.extraSettingsEl);
      });
    });
  }

  private renderExtensionOverrides(containerEl: HTMLElement, overrides: ExtensionOverride[], save: () => void): void {
    overrides.forEach((override, index) => {
      const row = containerEl.createDiv({ cls: "ao-extension-override-row" });
      const setting = new Setting(row);
      setting.infoEl.remove();
      setting.controlEl.addClass("ao-extension-override-control");
      setting
        .addText((text) =>
          text
            .setPlaceholder("jpe?g|png")
            .setValue(override.extension)
            .onChange((v) => {
              override.extension = v;
              save();
            })
        )
        .addText((text) =>
          text
            .setPlaceholder("Path template")
            .setValue(override.pathTemplate)
            .onChange((v) => {
              override.pathTemplate = v;
              save();
            })
        )
        .addText((text) =>
          text
            .setPlaceholder("Format template")
            .setValue(override.formatTemplate)
            .onChange((v) => {
              override.formatTemplate = v;
              save();
            })
        );

      const metaRow = setting.controlEl.createDiv({ cls: "ao-extension-override-meta" });
      setting.addExtraButton((btn) => {
        btn
          .setIcon("trash")
          .setTooltip("Remove")
          .onClick(() => {
            overrides.splice(index, 1);
            save();
            this.redraw();
          });
        metaRow.appendChild(btn.extraSettingsEl);
      });
    });
  }
}
