// Ported from https://liquidglass.onemorethink.dev/docs/tabs, /docs/select, and /docs/search
// Provides GlassTabs (sliding liquid-glass lens), GlassSelect (spring liquid-glass popover),
// and GlassSearch (frosted liquid-glass capsule search with clear control & optional dropdown).

const CHEVRON_DOWN = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lg-chevron"><path d="m6 9 6 6 6-6"/></svg>`;
const CHECK_ICON = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="lg-check"><path d="M20 6 9 17l-5-5"/></svg>`;
const SEARCH_ICON = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lg-search-icon"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>`;
const CLEAR_ICON = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ==========================================================================
   1. GLASS TABS (liquidglass.onemorethink.dev/docs/tabs)
   ========================================================================== */

const tabLensPositions = new Map();

export function renderGlassTabsHtml({
  id,
  options,
  value,
  ariaLabel = "Tabs",
  size = "md",
  className = "",
}) {
  return `
    <div
      class="lg-tabs lg-tabs-${size} ${className}"
      role="radiogroup"
      aria-label="${escapeHtml(ariaLabel)}"
      data-glass-host=""
      data-lg-tabs="${escapeHtml(id)}"
    >
      <span class="lg-tabs-lens" aria-hidden="true" data-lg-lens="${escapeHtml(id)}"></span>
      ${options
        .map((opt) => {
          const selected = opt.value === value;
          return `
            <button
              type="button"
              role="radio"
              aria-checked="${selected ? "true" : "false"}"
              tabindex="${selected ? "0" : "-1"}"
              class="lg-tab-item ${selected ? "is-selected" : ""}"
              data-lg-tab-value="${escapeHtml(opt.value)}"
            >
              ${opt.icon ? `<span class="lg-tab-icon">${opt.icon}</span>` : ""}
              <span class="lg-tab-label">${escapeHtml(opt.label)}</span>
            </button>
          `;
        })
        .join("")}
    </div>
  `;
}

function positionGlassLens(root, id, animate = true) {
  const lens = root.querySelector(`[data-lg-lens="${id}"]`);
  const active = root.querySelector(".lg-tab-item.is-selected");
  if (!lens || !active) return;

  const rootRect = root.getBoundingClientRect();
  const btnRect = active.getBoundingClientRect();
  const left = btnRect.left - rootRect.left;
  const width = btnRect.width;
  const prev = tabLensPositions.get(id);

  if (animate && prev && (Math.abs(prev.left - left) > 0.5 || Math.abs(prev.width - width) > 0.5)) {
    root.setAttribute("data-glass-moving", "");
    lens.style.transition = "none";
    lens.style.transform = `translateX(${prev.left}px)`;
    lens.style.width = `${prev.width}px`;
    lens.getBoundingClientRect();
    lens.style.transition =
      "transform 360ms cubic-bezier(0.32, 0.72, 0, 1), width 360ms cubic-bezier(0.32, 0.72, 0, 1)";
    lens.style.transform = `translateX(${left}px)`;
    lens.style.width = `${width}px`;
    setTimeout(() => root.removeAttribute("data-glass-moving"), 370);
  } else {
    lens.style.transition = "none";
    lens.style.transform = `translateX(${left}px)`;
    lens.style.width = `${width}px`;
  }
  lens.style.opacity = "1";
  tabLensPositions.set(id, { left, width });
}

export function bindGlassTabs(container, id, onValueChange) {
  const root = container.querySelector(`[data-lg-tabs="${id}"]`);
  if (!root) return;

  requestAnimationFrame(() => positionGlassLens(root, id, true));

  const items = Array.from(root.querySelectorAll(".lg-tab-item"));
  const selectValue = (nextVal) => {
    items.forEach((btn) => {
      const isSel = btn.getAttribute("data-lg-tab-value") === nextVal;
      btn.classList.toggle("is-selected", isSel);
      btn.setAttribute("aria-checked", isSel ? "true" : "false");
      btn.setAttribute("tabindex", isSel ? "0" : "-1");
    });
    positionGlassLens(root, id, true);
    onValueChange(nextVal);
  };

  items.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      const val = btn.getAttribute("data-lg-tab-value");
      if (val !== null) selectValue(val);
    });
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
        ev.preventDefault();
        const next = items[(idx + 1) % items.length];
        next.focus();
        selectValue(next.getAttribute("data-lg-tab-value"));
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
        ev.preventDefault();
        const prev = items[(idx - 1 + items.length) % items.length];
        prev.focus();
        selectValue(prev.getAttribute("data-lg-tab-value"));
      }
    });
  });
}

/* ==========================================================================
   2. GLASS SELECT (liquidglass.onemorethink.dev/docs/select)
   ========================================================================== */

let openSelectCleanup = null;

export function closeAllGlassSelects() {
  if (openSelectCleanup) {
    openSelectCleanup();
    openSelectCleanup = null;
  }
}

export function renderGlassSelectHtml({
  id,
  options,
  value,
  placeholder = "Select...",
  ariaLabel = "Select option",
  className = "",
}) {
  const current = options.find((o) => String(o.value) === String(value));
  const display = current ? current.label : placeholder;

  return `
    <div class="lg-select ${className}" data-lg-select="${escapeHtml(id)}">
      <button
        type="button"
        class="lg-select-trigger"
        data-glass-host=""
        aria-haspopup="listbox"
        aria-expanded="false"
        aria-label="${escapeHtml(ariaLabel)}"
      >
        <span class="lg-select-value">${escapeHtml(display)}</span>
        ${CHEVRON_DOWN}
      </button>
      <div class="lg-select-popup" data-glass-popup="" role="listbox" aria-label="${escapeHtml(ariaLabel)}">
        <div class="lg-select-list">
          ${options
            .map((o, i) => {
              const selected = String(o.value) === String(value);
              return `
                <button
                  type="button"
                  role="option"
                  aria-selected="${selected ? "true" : "false"}"
                  class="lg-select-item ${selected ? "is-selected" : ""}"
                  style="--glass-i:${i}"
                  data-lg-option="${escapeHtml(o.value)}"
                >
                  <span class="lg-select-item-label">${escapeHtml(o.label)}</span>
                  ${selected ? CHECK_ICON : ""}
                </button>
              `;
            })
            .join("")}
        </div>
      </div>
    </div>
  `;
}

export function bindGlassSelect(container, id, onValueChange) {
  const root = container.querySelector(`[data-lg-select="${id}"]`);
  if (!root) return;
  const trigger = root.querySelector(".lg-select-trigger");
  const popup = root.querySelector(".lg-select-popup");
  const valueEl = root.querySelector(".lg-select-value");
  const optionBtns = Array.from(root.querySelectorAll(".lg-select-item"));

  const close = () => {
    root.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
  };

  const open = () => {
    closeAllGlassSelects();
    root.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    const onDocClick = (ev) => {
      if (!root.contains(ev.target)) {
        close();
        document.removeEventListener("mousedown", onDocClick);
        document.removeEventListener("keydown", onEsc);
        openSelectCleanup = null;
      }
    };
    const onEsc = (ev) => {
      if (ev.key === "Escape") {
        close();
        trigger.focus();
        document.removeEventListener("mousedown", onDocClick);
        document.removeEventListener("keydown", onEsc);
        openSelectCleanup = null;
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    openSelectCleanup = () => {
      close();
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  };

  trigger.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (root.classList.contains("is-open")) {
      closeAllGlassSelects();
    } else {
      open();
    }
  });

  optionBtns.forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const val = btn.getAttribute("data-lg-option");
      const label = btn.querySelector(".lg-select-item-label")?.textContent || val;
      if (valueEl) valueEl.textContent = label;
      optionBtns.forEach((other) => {
        const isSel = other === btn;
        other.classList.toggle("is-selected", isSel);
        other.setAttribute("aria-selected", isSel ? "true" : "false");
        const existingCheck = other.querySelector(".lg-check");
        if (isSel && !existingCheck) {
          other.insertAdjacentHTML("beforeend", CHECK_ICON);
        } else if (!isSel && existingCheck) {
          existingCheck.remove();
        }
      });
      closeAllGlassSelects();
      onValueChange(val);
    });
  });
}

/* ==========================================================================
   3. GLASS SEARCH (liquidglass.onemorethink.dev/docs/search)
   ========================================================================== */

export function renderGlassSearchHtml({
  id,
  inputId,
  value = "",
  placeholder = "Search...",
  ariaLabel = "Search",
  formAction = "",
  submitLabel = "",
  compact = false,
  className = "",
}) {
  const hasVal = String(value).trim().length > 0;
  return `
    <form
      class="lg-search ${compact ? "lg-search-compact" : ""} ${className}"
      data-glass-host=""
      ${id ? `id="${escapeHtml(id)}"` : ""}
      ${formAction ? `data-action="${escapeHtml(formAction)}"` : ""}
    >
      <div class="lg-search-shell">
        <span class="lg-search-leading">${SEARCH_ICON}</span>
        <input
          type="text"
          id="${escapeHtml(inputId)}"
          class="lg-search-input"
          value="${escapeHtml(value)}"
          placeholder="${escapeHtml(placeholder)}"
          aria-label="${escapeHtml(ariaLabel)}"
          autocomplete="off"
          spellcheck="false"
        />
        <button
          type="button"
          class="lg-search-clear ${hasVal ? "is-visible" : ""}"
          data-lg-clear="${escapeHtml(inputId)}"
          aria-label="Clear search"
          tabindex="${hasVal ? "0" : "-1"}"
        >
          ${CLEAR_ICON}
        </button>
        ${
          submitLabel
            ? `<button type="submit" class="lg-search-submit">${escapeHtml(submitLabel)}</button>`
            : ""
        }
      </div>
    </form>
  `;
}

export function bindGlobalGlassSearchClear() {
  document.addEventListener("input", (ev) => {
    const input = ev.target.closest?.(".lg-search-input");
    if (!input || !input.id) return;
    const clearBtn = document.querySelector(`[data-lg-clear="${input.id}"]`);
    if (clearBtn) {
      const hasVal = input.value.trim().length > 0;
      clearBtn.classList.toggle("is-visible", hasVal);
      clearBtn.setAttribute("tabindex", hasVal ? "0" : "-1");
    }
  });

  document.addEventListener("click", (ev) => {
    const clearBtn = ev.target.closest?.("[data-lg-clear]");
    if (!clearBtn) return;
    const inputId = clearBtn.getAttribute("data-lg-clear");
    const input = document.getElementById(inputId);
    if (!input) return;
    input.value = "";
    clearBtn.classList.remove("is-visible");
    clearBtn.setAttribute("tabindex", "-1");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  });
}
