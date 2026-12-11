// Adapted from https://beui.dev/components/motion/theme-toggle (rectangle variant)

const STORAGE_KEY = "deepsight_theme";
const VT_STYLE_ID = "beui-theme-toggle-vt";

const RECT_FROM = {
  "top-left": "inset(0 100% 100% 0)",
  "top-right": "inset(0 0 100% 100%)",
  "bottom-left": "inset(100% 100% 0 0)",
  "bottom-right": "inset(100% 0 0 100%)",
  center: "inset(50% 50% 50% 50%)",
  "bottom-up": "inset(100% 0 0 0)",
};

const VT_CSS = `
html[data-beui-vt="rect"]::view-transition-old(root) {
  animation: none;
  mix-blend-mode: normal;
}
html[data-beui-vt="rect"]::view-transition-new(root) {
  mix-blend-mode: normal;
  animation: beui-rect-reveal 400ms ease-out;
}
@keyframes beui-rect-reveal {
  from { clip-path: var(--beui-vt-from, inset(100% 0 0 0)); }
  to { clip-path: inset(0 0 0 0); }
}
`;

export function ensureThemeTransitionStyles() {
  if (document.getElementById(VT_STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = VT_STYLE_ID;
  el.textContent = VT_CSS;
  document.head.appendChild(el);
}

function getSystemTheme() {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function syncColorSchemeMeta(stored) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = stored === "light" || stored === "dark" ? stored : "light dark";
}

export function getTheme() {
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function applyTheme(next, { persist = true } = {}) {
  const systemTheme = getSystemTheme();
  let stored = next === systemTheme ? null : next;
  if (persist) {
    try {
      if (stored) {
        localStorage.setItem(STORAGE_KEY, stored);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (_) {}
  } else {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      stored = raw === "light" || raw === "dark" ? raw : null;
    } catch (_) {
      stored = null;
    }
  }
  syncColorSchemeMeta(stored);
  document.documentElement.setAttribute("data-theme", next);
  window.dispatchEvent(new CustomEvent("deepsight:theme-change", { detail: { theme: next } }));
}

window.addEventListener("storage", (ev) => {
  if (ev.key !== STORAGE_KEY) return;
  const saved = ev.newValue === "light" || ev.newValue === "dark" ? ev.newValue : null;
  const next = saved || getSystemTheme();
  applyTheme(next, { persist: false });
});

export function toggleThemeRectangle(start = "bottom-up") {
  ensureThemeTransitionStyles();
  const next = getTheme() === "dark" ? "light" : "dark";
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduced || typeof document.startViewTransition !== "function") {
    applyTheme(next);
    return next;
  }

  const root = document.documentElement;
  root.style.setProperty("--beui-vt-from", RECT_FROM[start] || RECT_FROM["bottom-up"]);
  root.dataset.beuiVt = "rect";

  const vt = document.startViewTransition(() => {
    applyTheme(next);
  });
  vt.finished.finally(() => {
    delete root.dataset.beuiVt;
  });

  return next;
}
