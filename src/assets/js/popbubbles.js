/**
 * Windows 98 Pop Bubbles App (embeds https://popbubbles.lol/)
 */
class PopBubblesApp {
  constructor() {
    this.windowId = "popbubbles";
    this.gameUrl = "https://popbubbles.lol/";
  }

  open(skipHistory = false) {
    if (!skipHistory && window.Explorer && typeof window.Explorer.updateUrlPath === "function") {
      window.Explorer.updateUrlPath("/popbubbles");
    }

    const existing = window.WM.windows.get(this.windowId);
    if (existing) {
      window.WM.restoreWindow(this.windowId);
      window.WM.bringToFront(this.windowId);
      return;
    }

    const width = Math.min(540, Math.max(340, window.innerWidth - 40));
    const height = Math.min(640, Math.max(360, window.innerHeight - 80));

    const contentHtml = `
      <div class="popbubbles-app">
        <div class="explorer-toolbar popbubbles-toolbar">
          <button type="button" class="win-btn explorer-tool-btn" id="popbubbles-reload-btn" title="Reload Pop Bubbles">↻ Reload</button>
          <a class="win-btn explorer-tool-btn popbubbles-ext-btn" href="${this.gameUrl}" target="_blank" rel="noopener noreferrer" title="Open popbubbles.lol in a new tab">↗ Open in Tab</a>
          <span class="popbubbles-toolbar-host" title="PopBubbles.lol">popbubbles.lol</span>
        </div>

        <div class="popbubbles-stage win-inset">
          <iframe
            id="popbubbles-iframe"
            class="popbubbles-iframe"
            src="${this.gameUrl}"
            title="Pop Bubbles"
            allow="autoplay; fullscreen"
            allowfullscreen
          ></iframe>
        </div>

        <div class="win-status-bar win-outset-thin">
          <div id="popbubbles-status-text" class="win-status-cell win-inset-flat" style="flex: 1;">Loading popbubbles.lol...</div>
          <div class="win-status-cell win-inset-flat popbubbles-host-cell">popbubbles.lol</div>
        </div>
      </div>
    `;

    const winObj = window.WM.createWindow({
      id: this.windowId,
      title: "Pop Bubbles",
      icon: "/assets/images/icons/popbubbles.svg",
      contentHtml,
      width,
      height
    });

    this.bindEvents(winObj.element);
  }

  bindEvents(root) {
    const iframe = root.querySelector("#popbubbles-iframe");
    const reloadBtn = root.querySelector("#popbubbles-reload-btn");

    if (iframe) {
      iframe.addEventListener("load", () => {
        this.setStatus("Ready - Pop some bubbles!");
      });
    }

    if (reloadBtn && iframe) {
      reloadBtn.addEventListener("click", () => {
        this.setStatus("Reloading popbubbles.lol...");
        iframe.src = this.gameUrl;
      });
    }
  }

  setStatus(message) {
    const win = window.WM.windows.get(this.windowId);
    if (!win) return;
    const el = win.element.querySelector("#popbubbles-status-text");
    if (el) el.textContent = message;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.PopBubbles = new PopBubblesApp();
});
