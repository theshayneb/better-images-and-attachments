import { App, ButtonComponent, Modal, Notice, TFile } from "obsidian";
import { findLargeImages, formatBytes, LargeImage, LargeImageSettings, planResize, suggestedLongSide } from "./largeImages";
import { canvasEncoder, ImageEncoder, resizeInPlace } from "./resizeImage";
import { FullSizeModal } from "./FullSizeModal";

/**
 * Lists the large images among `files`, each with a suggested size, to
 * resize (in place) or skip one by one.
 */
export class LargeImagesModal extends Modal {
    private images: LargeImage[] = [];
    private summaryEl!: HTMLElement;
    private listEl!: HTMLElement;

    constructor(
        app: App,
        private readonly files: TFile[],
        private readonly scopeLabel: string,
        private readonly settings: LargeImageSettings,
        private readonly encoder: ImageEncoder = canvasEncoder
    ) {
        super(app);
    }

    onOpen(): void {
        void this.scan();
    }

    private async scan(): Promise<void> {
        this.modalEl.addClass("better-images-large-images");
        this.setTitle("Large images");
        const { contentEl } = this;
        contentEl.createEl("p", {
            cls: "setting-item-description",
            text: `Looking in: ${this.scopeLabel}. Larger than ${this.settings.minMegabytes} MB or ${this.settings.minLongSide} px on the longer side.`,
        });
        this.summaryEl = contentEl.createEl("p", { cls: "better-images-large-images-summary", text: "Scanning…" });
        this.listEl = contentEl.createDiv({ cls: "better-images-large-images-list" });

        this.images = await findLargeImages(this.app, this.files, this.settings, (done, total) =>
            this.summaryEl.setText(`Scanning… ${done} of ${total} images`)
        );
        this.render();
    }

    onClose(): void {
        this.contentEl.empty();
    }

    private render(): void {
        this.updateSummary();
        this.listEl.empty();
        for (const image of this.images) this.renderRow(image);
    }

    private updateSummary(): void {
        const total = this.images.reduce((sum, image) => sum + image.bytes, 0);
        this.summaryEl.setText(
            this.images.length === 0 ? "No more large images." : `${this.images.length} found · ${formatBytes(total)}`
        );
    }

    private remove(image: LargeImage, row: HTMLElement): void {
        this.images = this.images.filter((other) => other !== image);
        row.remove();
        this.updateSummary();
    }

    private renderRow(image: LargeImage): void {
        const row = this.listEl.createDiv({ cls: "better-images-large-image" });
        const thumb = row.createEl("img", {
            cls: "better-images-large-image-thumb",
            attr: { src: this.app.vault.getResourcePath(image.file), alt: `Show ${image.file.name} at full size`, title: "Show at full size", loading: "lazy" },
        });
        thumb.addEventListener("click", () => new FullSizeModal(this.app, image).open());
        const body = row.createDiv({ cls: "better-images-large-image-body" });

        const head = body.createDiv({ cls: "better-images-large-image-head" });
        head.createSpan({ cls: "better-images-large-image-path", text: image.file.path });
        head.createSpan({ cls: "better-images-large-image-size", text: `${formatBytes(image.bytes)} · ${image.width} × ${image.height}` });

        const plan = body.createDiv({ cls: "better-images-large-image-plan" });
        plan.createSpan({ text: "Resize to " });
        const input = plan.createEl("input", {
            type: "number",
            attr: { min: "1", max: String(Math.max(image.width, image.height)), step: "1" },
        });
        input.setAttribute("aria-label", "Longer side in pixels");
        input.value = String(suggestedLongSide(image, this.settings));
        plan.createSpan({ text: " px longer side" });
        const result = plan.createSpan({ cls: "better-images-large-image-result" });

        const buttons = body.createDiv({ cls: "better-images-large-image-buttons" });
        new ButtonComponent(buttons).setButtonText("Open").onClick(() => {
            void this.app.workspace.getLeaf("tab").openFile(image.file);
        });
        new ButtonComponent(buttons).setButtonText("Skip").onClick(() => this.remove(image, row));
        const resize = new ButtonComponent(buttons).setButtonText("Resize").setCta();

        const current = () => planResize(image, Number(input.value));
        const update = () => {
            const next = current();
            const unchanged = next.width === image.width && next.height === image.height;
            result.setText(
                unchanged ? " = 100%, no change" : ` = ${next.percent}%  →  ${next.width} × ${next.height}, about ${formatBytes(next.estimatedBytes)}`
            );
            resize.setDisabled(unchanged);
        };
        input.addEventListener("input", update);
        update();

        resize.onClick(async () => {
            const next = current();
            resize.setDisabled(true).setButtonText("Resizing…");
            try {
                const newBytes = await resizeInPlace(this.app, image.file, next.width, next.height, this.encoder);
                new Notice(`Resized ${image.file.name}: ${formatBytes(image.bytes)} → ${formatBytes(newBytes)}`);
                this.remove(image, row);
            } catch (err) {
                console.error(`[better-images] couldn't resize ${image.file.path}`, err);
                const reason = err instanceof Error ? err.message : String(err);
                new Notice(`Couldn't resize ${image.file.name}: ${reason}`);
                resize.setButtonText("Resize");
                update();
            }
        });
    }
}
