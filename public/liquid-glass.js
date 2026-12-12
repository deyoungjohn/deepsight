// Ported from https://liquidglass.onemorethink.dev/docs/tabs, /docs/select, and /docs/search
// Provides GlassTabs (sliding liquid-glass lens), GlassSelect (spring liquid-glass popover),
// and GlassSearch (unified expanding liquid-glass multi-layer search with droplets, inline
// ghost completion, layer filter chips, and ranked keyboard-navigable results).

const CHEVRON_LEFT = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="lg-overflow-chevron"><path d="m15 18-6-6 6-6"/></svg>`;
const CHEVRON_RIGHT = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="lg-overflow-chevron"><path d="m9 18 6-6-6-6"/></svg>`;
const CHEVRON_DOWN = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lg-chevron"><path d="m6 9 6 6 6-6"/></svg>`;
const CHECK_ICON = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="lg-check"><path d="M20 6 9 17l-5-5"/></svg>`;
const SEARCH_ICON = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lg-search-icon"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>`;
const CLEAR_ICON = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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
  overflow = false,
}) {
  const inner = `
    <div
      class="lg-tabs lg-tabs-${size} ${overflow ? "lg-tabs-overflow-track" : ""} ${overflow ? "" : className}"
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
  if (!overflow) return inner;
  return `
    <div class="lg-tabs-overflow-shell ${className}" data-lg-overflow-shell="${escapeHtml(id)}">
      <button type="button" class="lg-tabs-scroll-btn is-left" aria-label="Scroll tabs left" data-lg-scroll-left="${escapeHtml(id)}" hidden disabled>${CHEVRON_LEFT}</button>
      ${inner}
      <button type="button" class="lg-tabs-scroll-btn is-right" aria-label="Scroll tabs right" data-lg-scroll-right="${escapeHtml(id)}" hidden disabled>${CHEVRON_RIGHT}</button>
    </div>
  `;
}

function positionGlassLens(root, id, animate = true) {
  const lens = root.querySelector(`[data-lg-lens="${id}"]`);
  const active = root.querySelector(".lg-tab-item.is-selected");
  if (!lens || !active) return;

  const left = active.offsetLeft;
  const width = active.offsetWidth;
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

  const shell = root.closest(`[data-lg-overflow-shell="${id}"]`);
  const leftBtn = shell?.querySelector(`[data-lg-scroll-left="${id}"]`) || null;
  const rightBtn = shell?.querySelector(`[data-lg-scroll-right="${id}"]`) || null;
  const updateOverflowHints = () => {
    if (!shell) return;
    const maxScroll = Math.max(0, root.scrollWidth - root.clientWidth);
    const canLeft = root.scrollLeft > 4;
    const canRight = maxScroll - root.scrollLeft > 4;
    shell.setAttribute("data-can-scroll-left", canLeft ? "true" : "false");
    shell.setAttribute("data-can-scroll-right", canRight ? "true" : "false");
    if (leftBtn) {
      leftBtn.hidden = !canLeft;
      leftBtn.disabled = !canLeft;
    }
    if (rightBtn) {
      rightBtn.hidden = !canRight;
      rightBtn.disabled = !canRight;
    }
  };

  if (shell) {
    leftBtn?.addEventListener("click", () => {
      root.scrollBy({ left: -170, behavior: "smooth" });
    });
    rightBtn?.addEventListener("click", () => {
      root.scrollBy({ left: 170, behavior: "smooth" });
    });
    root.addEventListener("scroll", updateOverflowHints, { passive: true });
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(updateOverflowHints);
      ro.observe(root);
    }
  }

  requestAnimationFrame(() => {
    positionGlassLens(root, id, false);
    const active = root.querySelector(".lg-tab-item.is-selected");
    if (shell && active && root.scrollWidth > root.clientWidth + 4) {
      const targetLeft = Math.max(0, active.offsetLeft - (root.clientWidth - active.offsetWidth) / 2);
      root.scrollLeft = targetLeft;
    }
    updateOverflowHints();
  });

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      positionGlassLens(root, id, false);
      updateOverflowHints();
    });
    ro.observe(root);
  }

  const items = Array.from(root.querySelectorAll(".lg-tab-item"));
  const selectValue = (nextVal) => {
    let activeBtn = null;
    items.forEach((btn) => {
      const isSel = btn.getAttribute("data-lg-tab-value") === nextVal;
      btn.classList.toggle("is-selected", isSel);
      btn.setAttribute("aria-checked", isSel ? "true" : "false");
      btn.setAttribute("tabindex", isSel ? "0" : "-1");
      if (isSel) activeBtn = btn;
    });
    positionGlassLens(root, id, true);
    if (shell && activeBtn && root.scrollWidth > root.clientWidth + 4) {
      const targetLeft = Math.max(0, activeBtn.offsetLeft - (root.clientWidth - activeBtn.offsetWidth) / 2);
      root.scrollTo({ left: targetLeft, behavior: "smooth" });
    }
    updateOverflowHints();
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

export function setGlassTabsValue(container, id, nextVal) {
  const root = container?.querySelector?.(`[data-lg-tabs="${id}"]`);
  if (!root) return false;
  const lens = root.querySelector(`[data-lg-lens="${id}"]`);
  const items = Array.from(root.querySelectorAll(".lg-tab-item"));
  const normalized = nextVal === null || nextVal === undefined ? "" : String(nextVal).trim().toLowerCase();
  let activeBtn = null;
  items.forEach((btn) => {
    const val = String(btn.getAttribute("data-lg-tab-value") ?? "").trim().toLowerCase();
    const isSel = Boolean(normalized) && val === normalized;
    btn.classList.toggle("is-selected", isSel);
    btn.setAttribute("aria-checked", isSel ? "true" : "false");
    btn.setAttribute("tabindex", isSel ? "0" : "-1");
    if (isSel) activeBtn = btn;
  });
  if (activeBtn) {
    positionGlassLens(root, id, true);
    return true;
  }
  if (items[0]) items[0].setAttribute("tabindex", "0");
  if (lens) lens.style.opacity = "0";
  tabLensPositions.delete(id);
  return false;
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


export function setGlassSelectDisplay(container, id, displayText) {
  const valEl = container.querySelector(`[data-lg-select="${id}"] .lg-select-value`);
  if (valEl) valEl.textContent = displayText;
}

export function bindGlassSelect(container, id, onValueChange) {
  const root = container.querySelector(`[data-lg-select="${id}"]`);
  if (!root) return;
  const trigger = root.querySelector(".lg-select-trigger");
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
    const onPageScroll = (ev) => {
      if (ev.target && root.contains(ev.target)) return;
      close();
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
      window.removeEventListener("scroll", onPageScroll, true);
      openSelectCleanup = null;
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    window.addEventListener("scroll", onPageScroll, true);
    openSelectCleanup = () => {
      close();
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
      window.removeEventListener("scroll", onPageScroll, true);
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
      const isReselect = btn.classList.contains("is-selected");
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
      onValueChange(val, isReselect);
    });
  });
}

/* ==========================================================================
   3. GLASS SEARCH (Ported from liquidglass.onemorethink.dev/docs/search)
      - Unified liquid-glass body expanding into results with hairline divider
      - Layer droplets budding off the right end when idle/focused
      - Inline ghost completion (Tab / ArrowRight accepts)
      - Layer filter chips + Backspace clears active layer
      - Keyboard ArrowUp / ArrowDown / Enter / Escape navigation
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
  showIcon = true,
  className = "",
}) {
  const hasVal = String(value).trim().length > 0;
  return `
    <div class="lg-search-wrap ${compact ? "lg-search-compact" : ""} ${showIcon ? "" : "lg-search-no-icon"} ${className}" data-lg-search-wrap="${escapeHtml(inputId)}">
      <form
        class="lg-search-host"
        data-glass-host=""
        ${id ? `id="${escapeHtml(id)}"` : ""}
        ${formAction ? `data-action="${escapeHtml(formAction)}"` : ""}
      >
        <div class="lg-search-head">
          ${showIcon ? `<span class="lg-search-leading">${SEARCH_ICON}</span>` : ""}
          <span class="lg-search-layer-pill hidden" data-lg-layer-pill></span>
          <div class="lg-search-field-box">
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
            <span class="lg-search-ghost" aria-hidden="true" data-lg-ghost></span>
          </div>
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
        <div class="lg-search-body" data-lg-body>
          <div class="lg-search-divider" aria-hidden="true"></div>
          <div class="lg-search-chips" data-lg-chips></div>
          <div class="lg-search-list" role="listbox" data-lg-list></div>
        </div>
      </form>
      <div class="lg-search-droplets" data-lg-droplets aria-hidden="true"></div>
    </div>
  `;
}

export function bindGlassSearch(container, inputId, options = {}) {
  const wrap = container.querySelector(`[data-lg-search-wrap="${inputId}"]`);
  if (!wrap) return;

  wrap._lgConfig = {
    layers: options.layers ?? [],
    onSelect: options.onSelect,
    onQueryChange: options.onQueryChange,
    onSubmitRaw: options.onSubmitRaw,
    showDroplets: options.showDroplets ?? true,
    emptyText: options.emptyText ?? "Press Enter to scan contract address or refine search",
  };
  if (wrap.dataset.lgBound === "1") {
    wrap._lgRefresh?.();
    return;
  }
  wrap.dataset.lgBound = "1";

  const host = wrap.querySelector(".lg-search-host");
  const input = wrap.querySelector(".lg-search-input");
  const ghostEl = wrap.querySelector("[data-lg-ghost]");
  const layerPillEl = wrap.querySelector("[data-lg-layer-pill]");
  const chipsEl = wrap.querySelector("[data-lg-chips]");
  const listEl = wrap.querySelector("[data-lg-list]");
  const dropletsEl = wrap.querySelector("[data-lg-droplets]");
  const clearBtn = wrap.querySelector(`[data-lg-clear="${inputId}"]`);
  if (!host || !input) return;

  let activeLayer = null;
  let highlightedIdx = 0;
  let currentRows = [];
  let dropletTimer = null;

  const getCfg = () => wrap._lgConfig;

  const renderDroplets = () => {
    const { showDroplets, layers } = getCfg();
    if (!dropletsEl) return;
    if (!showDroplets || layers.length < 2) {
      dropletsEl.replaceChildren();
      return;
    }
    dropletsEl.innerHTML = layers
      .slice(0, 3)
      .map(
        (l, idx) => `
        <button
          type="button"
          class="lg-search-droplet"
          data-glass-drop=""
          data-drop-layer="${escapeHtml(l.value)}"
          style="--drop-i:${idx}"
          title="${escapeHtml(l.label)}"
          aria-label="Filter by ${escapeHtml(l.label)}"
        >
          ${l.icon || SEARCH_ICON}
        </button>`
      )
      .join("");
    dropletsEl.querySelectorAll("[data-drop-layer]").forEach((btn) => {
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        activeLayer = btn.getAttribute("data-drop-layer");
        syncLayerPill();
        updateResults(true);
        input.focus();
      });
    });
  };

  const syncLayerPill = () => {
    if (!layerPillEl) return;
    if (!activeLayer) {
      layerPillEl.classList.add("hidden");
      layerPillEl.replaceChildren();
      return;
    }
    const found = getCfg().layers.find((l) => l.value === activeLayer);
    if (!found) {
      layerPillEl.classList.add("hidden");
      return;
    }
    layerPillEl.classList.remove("hidden");
    layerPillEl.innerHTML = `${found.icon || ""}<span>${escapeHtml(found.label)}</span>`;
  };

  const rankItems = (q) => {
    const term = q.trim().toLowerCase();
    const rows = [];
    for (const layer of getCfg().layers) {
      if (activeLayer && layer.value !== activeLayer) continue;
      for (const item of layer.items || []) {
        const label = String(item.label || "");
        const desc = String(item.description || "");
        const kw = (item.keywords || []).join(" ");
        const hay = `${label} ${desc} ${kw}`.toLowerCase();
        if (!term) {
          rows.push({ item, layer, score: 1 });
        } else if (label.toLowerCase().startsWith(term)) {
          rows.push({ item, layer, score: 3 });
        } else if (hay.includes(term)) {
          rows.push({ item, layer, score: 2 });
        }
      }
    }
    rows.sort((a, b) => b.score - a.score);
    return rows.slice(0, 7);
  };

  const closeBody = () => {
    wrap.classList.remove("is-open");
    if (ghostEl) ghostEl.replaceChildren();
  };

  const setDropletsApart = (apart) => {
    const cfg = getCfg(); if (!cfg.showDroplets || cfg.layers.length < 2) return;
    wrap.classList.toggle("is-apart", apart);
  };

  const updateResults = (forceOpen = false) => {
    const q = input.value;
    if (clearBtn) {
      const has = q.trim().length > 0 || Boolean(activeLayer);
      clearBtn.classList.toggle("is-visible", has);
      clearBtn.setAttribute("tabindex", has ? "0" : "-1");
    }

    const shouldOpen = (forceOpen || q.trim().length > 0 || Boolean(activeLayer)) && getCfg().layers.length > 0;
    if (!shouldOpen) {
      closeBody();
      return;
    }

    setDropletsApart(false);
    currentRows = rankItems(q);
    highlightedIdx = Math.min(highlightedIdx, Math.max(0, currentRows.length - 1));

    // Inline ghost completion from top match (exact Liquid Glass Search behavior)
    if (ghostEl) {
      const top = currentRows[0];
      if (q.trim().length > 0 && top && top.item.label.toLowerCase().startsWith(q.toLowerCase()) && top.item.label.length > q.length) {
        const suffix = top.item.label.slice(q.length);
        ghostEl.innerHTML = `<span class="lg-ghost-invis">${escapeHtml(q)}</span><span class="lg-ghost-comp">${escapeHtml(suffix)}</span><span class="lg-ghost-layer"> — ${escapeHtml(top.layer.label)}</span>`;
      } else {
        ghostEl.replaceChildren();
      }
    }

    // Layer chips
    if (chipsEl) {
      if (getCfg().layers.length > 1) {
        chipsEl.innerHTML = getCfg().layers
          .map(
            (l) => `
            <button
              type="button"
              class="lg-search-chip ${activeLayer === l.value ? "is-active" : ""}"
              data-glass-pick=""
              data-chip-layer="${escapeHtml(l.value)}"
            >
              ${l.icon || ""}
              <span>${escapeHtml(l.label)}</span>
            </button>`
          )
          .join("");
        chipsEl.querySelectorAll("[data-chip-layer]").forEach((btn) => {
          btn.addEventListener("mousedown", (ev) => {
            ev.preventDefault();
            const val = btn.getAttribute("data-chip-layer");
            activeLayer = activeLayer === val ? null : val;
            syncLayerPill();
            updateResults(true);
          });
        });
      } else {
        chipsEl.replaceChildren();
      }
    }

    // Ranked result rows
    if (listEl) {
      if (currentRows.length === 0) {
        listEl.innerHTML = `<div class="lg-search-empty">${escapeHtml(getCfg().emptyText)}</div>`;
      } else {
        listEl.innerHTML = currentRows
          .map(
            (r, idx) => `
            <button
              type="button"
              role="option"
              class="lg-search-item ${idx === highlightedIdx ? "is-highlighted" : ""}"
              data-glass-item=""
              data-row-idx="${idx}"
            >
              <span class="lg-search-item-icon">${r.item.icon || r.layer.icon || SEARCH_ICON}</span>
              <span class="lg-search-item-text">
                <span class="lg-search-item-label">${escapeHtml(r.item.label)}</span>
                ${r.item.description ? `<span class="lg-search-item-desc">${escapeHtml(r.item.description)}</span>` : ""}
              </span>
              <span class="lg-search-item-meta">${escapeHtml(r.layer.label)}</span>
            </button>`
          )
          .join("");
        listEl.querySelectorAll("[data-row-idx]").forEach((btn) => {
          btn.addEventListener("mousedown", (ev) => {
            ev.preventDefault();
            const row = currentRows[Number(btn.getAttribute("data-row-idx"))];
            if (row && getCfg().onSelect) {
              closeBody();
              getCfg().onSelect(row.item, row.layer);
            }
          });
        });
      }
    }

    wrap.classList.add("is-open");
  };

  wrap._lgRefresh = () => { renderDroplets(); syncLayerPill(); };
  renderDroplets();

  input.addEventListener("focus", () => {
    clearTimeout(dropletTimer);
    if (input.value.trim().length > 0 || activeLayer) {
      updateResults(true);
    } else if (getCfg().showDroplets && getCfg().layers.length >= 2) {
      dropletTimer = setTimeout(() => {
        if (document.activeElement === input && !input.value.trim() && !activeLayer) {
          setDropletsApart(true);
        }
      }, 280);
    }
  });

  input.addEventListener("blur", () => {
    clearTimeout(dropletTimer);
    setTimeout(() => {
      if (!wrap.contains(document.activeElement)) {
        closeBody();
        setDropletsApart(false);
      }
    }, 130);
  });

  input.addEventListener("input", () => {
    highlightedIdx = 0;
    if (getCfg().onQueryChange) getCfg().onQueryChange(input.value);
    updateResults(false);
  });

  input.addEventListener("keydown", (ev) => {
    const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
    const top = currentRows[0];
    if (
      ((ev.key === "Tab" && !ev.shiftKey) || (ev.key === "ArrowRight" && atEnd)) &&
      top &&
      input.value.trim() &&
      top.item.label.toLowerCase().startsWith(input.value.toLowerCase()) &&
      top.item.label.length > input.value.length
    ) {
      ev.preventDefault();
      input.value = top.item.label;
      if (getCfg().onQueryChange) getCfg().onQueryChange(input.value);
      updateResults(true);
      return;
    }
    if (ev.key === "Backspace" && !input.value && activeLayer) {
      ev.preventDefault();
      activeLayer = null;
      syncLayerPill();
      updateResults(false);
      return;
    }
    if (ev.key === "Escape") {
      if (input.value || activeLayer) {
        ev.preventDefault();
        input.value = "";
        activeLayer = null;
        syncLayerPill();
        if (getCfg().onQueryChange) getCfg().onQueryChange("");
        closeBody();
      } else {
        closeBody();
        setDropletsApart(false);
      }
      return;
    }
    if (ev.key === "ArrowDown" && wrap.classList.contains("is-open") && currentRows.length > 0) {
      ev.preventDefault();
      highlightedIdx = (highlightedIdx + 1) % currentRows.length;
      updateResults(true);
      return;
    }
    if (ev.key === "ArrowUp" && wrap.classList.contains("is-open") && currentRows.length > 0) {
      ev.preventDefault();
      highlightedIdx = (highlightedIdx - 1 + currentRows.length) % currentRows.length;
      updateResults(true);
      return;
    }
    if (ev.key === "Enter" && wrap.classList.contains("is-open") && currentRows[highlightedIdx] && getCfg().onSelect) {
      ev.preventDefault();
      const chosen = currentRows[highlightedIdx];
      closeBody();
      getCfg().onSelect(chosen.item, chosen.layer);
    }
  });

  host.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const val = input.value.trim();
    if (!val) return;
    closeBody();
    if (getCfg().onSubmitRaw) {
      getCfg().onSubmitRaw(val);
    } else if (currentRows[highlightedIdx] && getCfg().onSelect) {
      getCfg().onSelect(currentRows[highlightedIdx].item, currentRows[highlightedIdx].layer);
    }
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      input.value = "";
      activeLayer = null;
      syncLayerPill();
      updateResults(false);
      if (getCfg().onQueryChange) getCfg().onQueryChange("");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    });
  }
}

export function bindGlobalGlassSearchClear() {
  // No-op kept for backwards compatibility; each bound GlassSearch owns its own clear handler
}
