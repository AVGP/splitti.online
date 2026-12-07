/**
 * Windows 98 DOOM App (jacobenget/doom.wasm)
 */
class DoomApp {
  constructor() {
    this.windowId = "doom";
    this.playerUrl = "/assets/games/doom/index.html";
    this.messageHandler = null;
  }

  open(skipHistory = false) {
    if (!skipHistory && window.Explorer && typeof window.Explorer.updateUrlPath === "function") {
      window.Explorer.updateUrlPath("/doom");
    }

    const existing = window.WM.windows.get(this.windowId);
    if (existing) {
      window.WM.restoreWindow(this.windowId);
      window.WM.bringToFront(this.windowId);
      this.focusGame();
      return;
    }

    const width = Math.min(680, Math.max(340, window.innerWidth - 40));
    const height = Math.min(510, Math.max(320, window.innerHeight - 80));

    const contentHtml = `
      <div class="doom-app">
        <div class="explorer-toolbar doom-toolbar">
          <button type="button" class="win-btn explorer-tool-btn" id="doom-restart-btn" title="Restart DOOM">↻ Restart</button>
          <button type="button" class="win-btn explorer-tool-btn" id="doom-controls-btn" title="Show/Hide Controls">? Controls</button>
          <button type="button" class="win-btn explorer-tool-btn" id="doom-fullscreen-btn" title="Play Fullscreen">⛶ Fullscreen</button>
          <a class="doom-toolbar-credit" href="https://github.com/jacobenget/doom.wasm" target="_blank" rel="noopener noreferrer" title="jacobenget/doom.wasm on GitHub">doom.wasm</a>
        </div>

        <div id="doom-controls-panel" class="keen-controls-panel">
          <span><strong>Arrows</strong> Move</span>
          <span><strong>, / .</strong> Strafe</span>
          <span><strong>Ctrl</strong> Fire</span>
          <span><strong>Space</strong> Use</span>
          <span><strong>Shift</strong> Run</span>
          <span><strong>Tab</strong> Map</span>
          <span><strong>Enter/Esc</strong> Menu</span>
        </div>

        <div class="doom-stage win-inset">
          <iframe
            id="doom-iframe"
            class="doom-iframe"
            src="${this.playerUrl}"
            title="DOOM"
            allow="autoplay; fullscreen"
            allowfullscreen
          ></iframe>
        </div>

        <div class="win-status-bar win-outset-thin">
          <div id="doom-status-text" class="win-status-cell win-inset-flat" style="flex: 1;">Loading DOOM WebAssembly...</div>
          <div class="win-status-cell win-inset-flat doom-version-cell">DOOM (Shareware)</div>
        </div>
      </div>
    `;

    const winObj = window.WM.createWindow({
      id: this.windowId,
      title: "DOOM",
      icon: "/assets/images/icons/doom.svg",
      contentHtml,
      width,
      height
    });

    this.bindEvents(winObj.element);
  }

  bindEvents(root) {
    const iframe = root.querySelector("#doom-iframe");
    const restartBtn = root.querySelector("#doom-restart-btn");
    const controlsBtn = root.querySelector("#doom-controls-btn");
    const controlsPanel = root.querySelector("#doom-controls-panel");
    const fullscreenBtn = root.querySelector("#doom-fullscreen-btn");

    if (restartBtn && iframe) {
      restartBtn.addEventListener("click", () => {
        this.setStatus("Restarting DOOM...");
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
          iframe.contentWindow.postMessage({ type: "doom-fullscreen" }, window.location.origin);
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

      if (event.data.type === "doom-status" && typeof event.data.text === "string") {
        this.setStatus(event.data.text);
      } else if (event.data.type === "doom-activated") {
        window.WM.bringToFront(this.windowId);
      }
    };

    window.addEventListener("message", this.messageHandler);
  }

  focusGame() {
    const win = window.WM.windows.get(this.windowId);
    if (!win) return;
    const iframe = win.element.querySelector("#doom-iframe");
    if (iframe && iframe.contentWindow) {
      try {
        iframe.focus();
        iframe.contentWindow.postMessage({ type: "doom-focus" }, window.location.origin);
      } catch (err) {}
    }
  }

  setStatus(message) {
    const win = window.WM.windows.get(this.windowId);
    if (!win) return;
    const el = win.element.querySelector("#doom-status-text");
    if (el) el.textContent = message;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.Doom = new DoomApp();
});
