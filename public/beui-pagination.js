// Ported verbatim in logic & motion from https://beui.dev/components/motion/pagination

const CHEVRON_LEFT = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`;
const CHEVRON_RIGHT = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;
const CHEVRONS_LEFT = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/></svg>`;
const CHEVRONS_RIGHT = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg>`;

/**
 * Exact paginationRange algorithm from beui.dev/components/motion/pagination.
 * Keeps one constant slot count while the current page moves so the row never shifts width.
 */
export function paginationRange(page, totalPages, siblings = 1, boundaries = 1) {
  const range = (start, end) =>
    Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
  const slots = boundaries * 2 + siblings * 2 + 3;
  if (totalPages <= slots) return range(1, totalPages);

  const left = Math.max(page - siblings, boundaries);
  const right = Math.min(page + siblings, totalPages - boundaries);
  const showStart = left > boundaries + 2;
  const showEnd = right < totalPages - (boundaries + 1);

  if (!showStart && showEnd) {
    return [
      ...range(1, siblings * 2 + boundaries + 2),
      "ellipsis-end",
      ...range(totalPages - boundaries + 1, totalPages),
    ];
  }
  if (showStart && !showEnd) {
    return [
      ...range(1, boundaries),
      "ellipsis-start",
      ...range(totalPages - (boundaries + 1 + siblings * 2), totalPages),
    ];
  }
  return [
    ...range(1, boundaries),
    "ellipsis-start",
    ...range(left, right),
    "ellipsis-end",
    ...range(totalPages - boundaries + 1, totalPages),
  ];
}

// Track previous active pill position per pagination instance for smooth FLIP spring slide
const prevPillRects = new Map();

export function renderBeuiPaginationHtml({
  id,
  page,
  totalPages,
  siblings = 1,
  boundaries = 1,
  jump = 5,
  totalItems = null,
  pageSize = 10,
}) {
  const total = Math.max(1, Math.floor(totalPages));
  if (total <= 1) return "";
  const current = Math.min(total, Math.max(1, Math.round(page)));
  const items = paginationRange(current, total, siblings, boundaries);

  const rangeInfo =
    totalItems !== null
      ? `<span class="beui-page-meta">Showing ${(current - 1) * pageSize + 1}–${Math.min(totalItems, current * pageSize)} of ${totalItems}</span>`
      : "";

  return `
    <div class="beui-pagination-bar">
      ${rangeInfo}
      <nav class="beui-pagination" aria-label="Pagination" data-beui-pagination="${id}" data-total-pages="${total}" data-current-page="${current}" data-jump="${jump}">
        <ul class="beui-pagination-list">
          <span class="beui-pagination-pill" aria-hidden="true" data-beui-page-pill="${id}"></span>
          <li>
            <button type="button" class="beui-page-btn beui-page-nav" data-page-target="${current - 1}" aria-label="Previous page" ${current === 1 ? "disabled" : ""}>
              ${CHEVRON_LEFT}
            </button>
          </li>
          ${items
            .map((item) => {
              if (typeof item !== "number") {
                const back = item === "ellipsis-start";
                const target = Math.min(total, Math.max(1, current + (back ? -jump : jump)));
                return `
                  <li>
                    <button type="button" class="beui-page-btn beui-page-ellipsis" data-page-target="${target}" aria-label="${back ? `Back ${jump} pages` : `Forward ${jump} pages`}">
                      <span class="beui-ellipsis-dots" aria-hidden="true">…</span>
                      <span class="beui-ellipsis-chevrons" aria-hidden="true">${back ? CHEVRONS_LEFT : CHEVRONS_RIGHT}</span>
                    </button>
                  </li>
                `;
              }
              const isCurrent = item === current;
              return `
                <li>
                  <button type="button" class="beui-page-btn ${isCurrent ? "is-current" : ""}" data-page-target="${item}" ${isCurrent ? 'aria-current="page"' : ""} aria-label="Page ${item}">
                    <span class="beui-page-num">${item}</span>
                  </button>
                </li>
              `;
            })
            .join("")}
          <li>
            <button type="button" class="beui-page-btn beui-page-nav" data-page-target="${current + 1}" aria-label="Next page" ${current === total ? "disabled" : ""}>
              ${CHEVRON_RIGHT}
            </button>
          </li>
        </ul>
      </nav>
    </div>
  `;
}

export function bindBeuiPagination(container, id, onPageChange) {
  const nav = container.querySelector(`[data-beui-pagination="${id}"]`);
  if (!nav) return;

  const list = nav.querySelector(".beui-pagination-list");
  const pill = nav.querySelector(`[data-beui-page-pill="${id}"]`);
  const activeBtn = nav.querySelector(".beui-page-btn.is-current");

  if (list && pill && activeBtn) {
    const listRect = list.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const nextLeft = btnRect.left - listRect.left;
    const nextWidth = btnRect.width;
    const prev = prevPillRects.get(id);

    if (prev && (Math.abs(prev.left - nextLeft) > 0.5 || Math.abs(prev.width - nextWidth) > 0.5)) {
      pill.style.transition = "none";
      pill.style.transform = `translateX(${prev.left}px)`;
      pill.style.width = `${prev.width}px`;
      pill.style.opacity = "1";
      // Force layout reflow, then spring to target
      pill.getBoundingClientRect();
      pill.style.transition =
        "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), width 340ms cubic-bezier(0.22, 1, 0.36, 1)";
      pill.style.transform = `translateX(${nextLeft}px)`;
      pill.style.width = `${nextWidth}px`;
    } else {
      pill.style.transition = "none";
      pill.style.transform = `translateX(${nextLeft}px)`;
      pill.style.width = `${nextWidth}px`;
      pill.style.opacity = "1";
    }
    prevPillRects.set(id, { left: nextLeft, width: nextWidth });
  }

  nav.querySelectorAll("[data-page-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      const target = Number(btn.getAttribute("data-page-target"));
      if (Number.isFinite(target) && target >= 1) {
        onPageChange(target);
      }
    });
  });
}
