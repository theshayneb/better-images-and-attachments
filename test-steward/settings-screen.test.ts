// @vitest-environment happy-dom
import "./dom";
import { describe, expect, it, vi } from "vitest";
import { settingsPage } from "./obsidian-settings";
import { BetterImagesSettingTab } from "../src/main";
import { DEFAULT_LARGE_IMAGE_SETTINGS } from "../src/resize/largeImages";
import { DEFAULT_REVEAL_SETTINGS } from "../src/reveal/core";
import { DEFAULT_SETTINGS } from "../src/steward/settings/types";
import { renderStewardSettings, type SettingsPlaces } from "../src/steward/settings/tab";

vi.mock("obsidian", async () => ({ ...(await import("./obsidian-settings")), moment: (await import("moment")).default }));

function setup() {
  const local = new Map<string, unknown>();
  const app = {
    loadLocalStorage: (key: string) => local.get(key) ?? null,
    saveLocalStorage: (key: string, value: unknown) => void local.set(key, value),
    vault: { getAbstractFileByPath: () => null },
  };
  const settings = structuredClone(DEFAULT_SETTINGS);
  const runs: string[] = [];
  const run = (name: string) => () => { runs.push(name); };
  const steward = {
    app,
    store: { settings, scheduleSave: run("save"), count: () => 12 },
    applyLogging: () => undefined,
    reapplyAll: run("reapplyAll"), reapplyActiveNote: run("reapplyActiveNote"), adoptActiveNote: run("adoptActiveNote"),
    adoptVault: run("adoptVault"), prune: run("prune"),
    renderSettings: (at: SettingsPlaces, redraw: () => void) => renderStewardSettings(at, steward as never, redraw),
  };
  const plugin = {
    background: { enabled: false },
    coverSettings: { autoDownload: true },
    largeImageSettings: { ...DEFAULT_LARGE_IMAGE_SETTINGS },
    revealSettings: { ...DEFAULT_REVEAL_SETTINGS },
    reveal: { refresh: run("refresh") },
    saveAll: () => Promise.resolve(),
    steward,
  };
  const tab = new BetterImagesSettingTab(app as never, plugin as never, {} as never);
  document.body.replaceChildren(tab.containerEl);
  tab.display();
  return { tab, page: settingsPage(tab.containerEl, "bia"), settings, plugin, runs };
}

describe("settings screen", () => {
  it("has every setting, each under its heading", () => {
    const { tab, page, settings } = setup();
    settings.debugLogging = true;
    settings.debugLogToFile = true;
    settings.excludedFolders.push({ path: "Exports", includeSubpaths: true });
    settings.extensionOverrides.push({ extension: "pdf", pathTemplate: "", formatTemplate: "" });
    tab.display();
    expect(page.rows()).toEqual({
      "This device": ["Run background tasks on this device"],
      "Cover images": ["Download cover images automatically"],
      "Large images": ["List images larger than (MB)"],
      "Large images > More": ["…or wider or taller than (px)", "Suggested size (px)"],
      "Attachments > Location": ["Attachment root location", "Root folder name", "Attachment folder template"],
      "Attachments > Location > More": ["Attachment filename template", "Date format"],
      "Attachments > Behaviour": ["Automatically rename attachment", "Disable notifications"],
      "Attachments > Behaviour > More": ["Clean up empty folders", "Scan frontmatter properties for attachment links"],
      "Attachments > Extension overrides": ["text, text, text, extra", "button"],
      "Attachments > Exclusions": ["Exclude .md files", "Exclude .canvas files", "Exclude .base files", "Exclude extension pattern"],
      "Attachments > Exclusions > Excluded folders": ["text, toggle, extra", "button"],
      "Show in system explorer": ["Enable modifier-click", "Enable inline icons"],
      "Show in system explorer > More": ["Reveal modifier key", "Tag for inline icons", "Show icons on"],
      "Advanced > Maintenance": [
        "Managed attachments", "Reapply rules to all managed attachments", "Reapply rules to active note's attachments",
        "Adopt unmanaged attachments in active note", "Adopt unmanaged attachments in whole vault", "Prune orphaned records",
        "Import from Attachment Steward",
      ],
      "Advanced > Troubleshooting": ["Debug logging", "Also write debug log to a file", "Download debug log"],
    });
  });

  it("folds every heading, remembers it, and opens or closes them all", () => {
    const { tab, page } = setup();
    expect(page.headings(false)).toEqual(["More", "More", "More", "Extension overrides", "Exclusions", "Excluded folders", "More", "Maintenance", "Troubleshooting"]);
    page.expandAll();
    expect(page.headings(false)).toEqual([]);
    page.collapseAll();
    page.press("Cover images");
    tab.display();
    expect(page.headings(true)).toEqual(["Cover images"]);
  });

  it("saves settings that moved and runs the maintenance buttons", async () => {
    const { page, settings, plugin, runs } = setup();
    await page.control("Suggested size (px)").use("1600");
    expect(plugin.largeImageSettings.targetLongSide).toBe(1600);
    await page.control("Clean up empty folders").use(false);
    expect(settings.cleanEmptyFolders).toBe(false);
    await page.control("Show icons on").use("attachments");
    expect(plugin.revealSettings.iconScope).toBe("attachments");
    await page.control("Attachment root location").use("vaultRoot");
    expect(page.rows()["Attachments > Location"]).toEqual(["Attachment root location", "Attachment folder template"]);
    runs.length = 0;
    for (const name of ["Reapply rules to all managed attachments", "Reapply rules to active note's attachments", "Adopt unmanaged attachments in active note", "Adopt unmanaged attachments in whole vault", "Prune orphaned records"]) {
      await page.control(name).use();
    }
    expect(runs).toEqual(["reapplyAll", "reapplyActiveNote", "adoptActiveNote", "adoptVault", "prune"]);
  });
});
