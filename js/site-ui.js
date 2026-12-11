(() => {
  if (window.__TGM_SHARED_UI_READY__) return;
  window.__TGM_SHARED_UI_READY__ = true;

  const setup = () => {
    const menu = document.getElementById("menuToggle");
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("overlay");

    const drawer = {
      open() {
        if (!sidebar || !overlay) return;
        sidebar.classList.add("open");
        overlay.classList.add("open");
        if (menu) {
          menu.setAttribute("aria-expanded", "true");
          menu.setAttribute("aria-label", "Close navigation");
        }
        document.documentElement.classList.add("tgm-drawer-open");
        document.body.classList.add("tgm-drawer-open");
      },
      close() {
        if (sidebar) sidebar.classList.remove("open");
        if (overlay) overlay.classList.remove("open");
        if (menu) {
          menu.setAttribute("aria-expanded", "false");
          menu.setAttribute("aria-label", "Open navigation");
        }
        document.documentElement.classList.remove("tgm-drawer-open");
        document.body.classList.remove("tgm-drawer-open");
      },
      toggle() {
        if (sidebar?.classList.contains("open")) this.close();
        else this.open();
      }
    };
    window.TGMDrawer = drawer;

    if (menu && sidebar && overlay && !menu.dataset.uiBound) {
      menu.dataset.uiBound = "1";
      menu.addEventListener("click", () => drawer.toggle());
      overlay.addEventListener("click", () => drawer.close());
      sidebar.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => drawer.close());
      });
    }

    const modeToggles = document.querySelectorAll(".mode-toggle");
    const modeTextNodes = document.querySelectorAll("#modeText, .top-nav-theme");
    if (modeToggles.length) {
      const apply = () => {
        const dark = localStorage.getItem("theme") === "dark";
        document.body.classList.toggle("dark", dark);
        modeTextNodes.forEach(node => {
          node.textContent = dark ? "Light mode" : "Dark mode";
        });
      };
      apply();
      modeToggles.forEach(modeToggle => {
        if (modeToggle.dataset.uiBound) return;
        modeToggle.dataset.uiBound = "1";
        modeToggle.addEventListener("click", event => {
          event.preventDefault();
          localStorage.setItem("theme", document.body.classList.contains("dark") ? "light" : "dark");
          apply();
        });
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup, { once: true });
  } else {
    setup();
  }
})();
