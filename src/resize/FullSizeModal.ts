import { App, Modal } from "obsidian";
import type { LargeImage } from "./largeImages";

/**
 * Shows an image at its real size (one image pixel per screen pixel),
 * scrollable, so you can see how big it actually is. Click the picture to
 * switch between real size and fitting the window.
 */
export class FullSizeModal extends Modal {
    constructor(
        app: App,
        private readonly image: LargeImage
    ) {
        super(app);
    }

    onOpen(): void {
        this.modalEl.addClass("better-images-full-size");
        this.setTitle(this.image.file.name);
        const caption = this.contentEl.createEl("p", { cls: "setting-item-description" });
        const viewport = this.contentEl.createDiv({ cls: "better-images-full-size-viewport" });
        const img = viewport.createEl("img", { attr: { src: this.app.vault.getResourcePath(this.image.file), alt: this.image.file.name } });

        let fit = false;
        const show = () => {
            img.toggleClass("is-fit", fit);
            caption.setText(
                fit
                    ? `Fitted to the window. Click the picture to see it at its real size (${this.image.width} × ${this.image.height} px).`
                    : `Real size: ${this.image.width} × ${this.image.height} px. Scroll to see all of it; click the picture to fit it to the window.`
            );
        };
        img.addEventListener("click", () => {
            fit = !fit;
            show();
        });
        show();
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
