/**
 * Windows 98 Commander Keen App (Chocolate Keen WASM)
 */
class KeenApp {
  constructor() {
    this.windowId = "keen";
    this.playerUrl = "/assets/games/chocolatekeen/index.html";
    this.messageHandler = null;
  }

  open(skipHistory = false) {
    if (!skipHistory && window.Explorer && typeof window.Explorer.updateUrlPath === "function") {
      window.Explorer.updateUrlPath("/keen");
    }

    const existing = window.WM.windows.get(this.windowId);
    if (existing) {
      window.WM.restoreWindow(this.windowId);
      window.WM.bringToFront(this.windowId);
      this.focusGame();
      return;
    }

    const width = Math.min(700, Math.max(340, window.innerWidth - 40));
    const height = Math.min(520, Math.max(320, window.innerHeight - 80));

    const contentHtml = `
      <div class="keen-app">
        <div class="explorer-toolbar keen-toolbar">
          <button type="button" class="win-btn explorer-tool-btn" id="keen-restart-btn" title="Restart Commander Keen">↻ Restart</button>
          <button type="button" class="win-btn explorer-tool-btn" id="keen-controls-btn" title="Show/Hide Controls">? Controls</button>
          <button type="button" class="win-btn explorer-tool-btn" id="keen-fullscreen-btn" title="Play Fullscreen">⛶ Fullscreen</button>
          <a class="keen-toolbar-credit" href="https://github.com/jamesfmackenzie/chocolatekeen" target="_blank" rel="noopener noreferrer" title="Chocolate Keen on GitHub">Chocolate Keen</a>
        </div>

        <div id="keen-controls-panel" class="keen-controls-panel">
          <span><strong>Arrows</strong> Move</span>
          <span><strong>Ctrl</strong> Jump</span>
          <span><strong>Alt</strong> Pogo</span>
          <span><strong>Ctrl+Alt</strong> Raygun</span>
          <span><strong>Enter/Space</strong> Select</span>
          <span><strong>F3</strong> Rebind</span>
          <span><strong>Esc</strong> Menu</span>
        </div>

        <div class="keen-stage win-inset">
          <iframe
            id="keen-iframe"
            class="keen-iframe"
            src="${this.playerUrl}"
            title="Commander Keen (Chocolate Keen)"
            allow="autoplay; fullscreen"
            allowfullscreen
          ></iframe>
        </div>

        <div class="win-status-bar win-outset-thin">
          <div id="keen-status-text" class="win-status-cell win-inset-flat" style="flex: 1;">Loading Chocolate Keen WASM...</div>
          <div class="win-status-cell win-inset-flat keen-episode-cell">Ep. 1: Marooned on Mars</div>
        </div>
      </div>
    `;

    const winObj = window.WM.createWindow({
      id: this.windowId,
      title: "Commander Keen (Chocolate Keen)",
      icon: "/assets/images/icons/keen.svg",
      contentHtml,
      width,
      height
    });

    this.bindEvents(winObj.element);
  }

  bindEvents(root) {
    const iframe = root.querySelector("#keen-iframe");
    const restartBtn = root.querySelector("#keen-restart-btn");
    const controlsBtn = root.querySelector("#keen-controls-btn");
    const controlsPanel = root.querySelector("#keen-controls-panel");
    const fullscreenBtn = root.querySelector("#keen-fullscreen-btn");

    if (restartBtn && iframe) {
      restartBtn.addEventListener("click", () => {
        this.setStatus("Restarting Chocolate Keen...");
        iframe.src = this.playerUrl;
      });
    }

    if (controlsBtn && controlsPanel) {
      controlsBtn.addEventListener("click", () => {
        controlsPanel.classList.toggle("keen-controls-hidden");
        this.focusGame();
      });
    }

    if (fullscreenBtn && iframe) {
      fullscreenBtn.addEventListener("click", () => {
        try {
          iframe.contentWindow.postMessage({ type: "keen-fullscreen" }, window.location.origin);
        } catch (err) {
          if (iframe.requestFullscreen) {
            iframe.requestFullscreen().catch(() => {});
          }
        }
      });
    }

    if (this.messageHandler) {
      window.removeEventListener("message", this.messageHandler);
    }

    this.messageHandler = (event) => {
      if (event.origin !== window.location.origin || !event.data) return;
      const win = window.WM.windows.get(this.windowId);
      if (!win) {
        window.removeEventListener("message", this.messageHandler);
        this.messageHandler = null;
        return;
      }

      if (event.data.type === "keen-status" && typeof event.data.text === "string") {
        this.setStatus(event.data.text);
      } else if (event.data.type === "keen-activated") {
        window.WM.bringToFront(this.windowId);
      }
    };

    window.addEventListener("message", this.messageHandler);
  }

  focusGame() {
    const win = window.WM.windows.get(this.windowId);
    if (!win) return;
    const iframe = win.element.querySelector("#keen-iframe");
    if (iframe && iframe.contentWindow) {
      try {
        iframe.focus();
        iframe.contentWindow.postMessage({ type: "keen-focus" }, window.location.origin);
      } catch (err) {
        // ignore focus errors
      }
    }
  }

  setStatus(message) {
    const win = window.WM.windows.get(this.windowId);
    if (!win) return;
    const el = win.element.querySelector("#keen-status-text");
    if (el) el.textContent = message;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.Keen = new KeenApp();
});
