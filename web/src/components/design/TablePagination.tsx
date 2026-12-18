"use client";

/**
 * Global Table Pagination — single source of truth for page size across ALL roles.
 *
 * Change `DEFAULT_PAGE_SIZE` here to update every paginated table across
 * Super Admin, School Owner, School Admin, Accountant, Teacher, and Parent.
 */

export const DEFAULT_PAGE_SIZE = 20;

interface TableState {
  page: number;
  lastTotal: number;
}

const SKIP_SELECTOR = "[data-paginated='true'], [data-no-paginate='true'], .mini-tbl, .vc-t";

function getDataRows(table: HTMLTableElement): HTMLTableRowElement[] {
  const tbody = table.tBodies[0];
  if (!tbody) return [];
  const rows: HTMLTableRowElement[] = [];
  for (let i = 0; i < tbody.children.length; i++) {
    const tr = tbody.children[i];
    if (tr.tagName !== "TR") continue;
    if (tr.querySelector(".empty-row")) continue;
    rows.push(tr as HTMLTableRowElement);
  }
  return rows;
}

function getAnchor(table: HTMLTableElement): HTMLElement {
  const wrap = table.closest(".table-wrap");
  return (wrap as HTMLElement) || table;
}

function findPager(anchor: HTMLElement): HTMLElement | null {
  const next = anchor.nextElementSibling;
  if (next && next.classList.contains("sg-auto-pager")) return next as HTMLElement;
  return null;
}

/**
 * Installs automatic pagination on every `table.table` inside `root` whenever it has
 * more than `pageSize` data rows. Tables that manage their own React pagination should
 * import `DEFAULT_PAGE_SIZE` from this file and set `data-paginated="true"` on `<table>`.
 */
export function installGlobalTablePagination(
  root: HTMLElement,
  pageSize: number = DEFAULT_PAGE_SIZE
): () => void {
  const states = new WeakMap<HTMLTableElement, TableState>();
  let raf = 0;
  let applying = false;
  /** Pagers still owned by a table this pass; any other pager is left over from a view React replaced. */
  let livePagers = new Set<Element>();

  const applyToTable = (table: HTMLTableElement) => {
    if (table.matches(SKIP_SELECTOR)) return;
    const anchor = getAnchor(table);
    const rows = getDataRows(table);
    const total = rows.length;

    if (total <= pageSize) {
      for (const tr of rows) {
        if (tr.hasAttribute("data-pg-hidden")) tr.removeAttribute("data-pg-hidden");
      }
      const existing = findPager(anchor);
      if (existing) existing.remove();
      states.delete(table);
      return;
    }

    let st = states.get(table);
    if (!st) {
      st = { page: 1, lastTotal: total };
      states.set(table, st);
    } else if (st.lastTotal !== total) {
      st.page = 1;
      st.lastTotal = total;
    }

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (st.page > totalPages) st.page = totalPages;
    if (st.page < 1) st.page = 1;

    const start = (st.page - 1) * pageSize;
    const end = Math.min(start + pageSize, total);

    for (let i = 0; i < total; i++) {
      const tr = rows[i]!;
      const hide = i < start || i >= end;
      if (hide) {
        if (tr.getAttribute("data-pg-hidden") !== "1") tr.setAttribute("data-pg-hidden", "1");
      } else if (tr.hasAttribute("data-pg-hidden")) {
        tr.removeAttribute("data-pg-hidden");
      }
    }

    let pager = findPager(anchor);
    if (!pager) {
      pager = document.createElement("div");
      pager.className = "sg-auto-pager";
      pager.innerHTML =
        '<span class="sg-pg-info"></span>' +
        '<span class="sg-pg-btns">' +
        '<button type="button" class="btn btn-sm sg-pg-prev">Prev</button>' +
        '<span class="sg-pg-num"></span>' +
        '<button type="button" class="btn btn-sm sg-pg-next">Next</button>' +
        "</span>";

      const prevBtn = pager.querySelector<HTMLButtonElement>(".sg-pg-prev")!;
      const nextBtn = pager.querySelector<HTMLButtonElement>(".sg-pg-next")!;
      prevBtn.addEventListener("click", () => {
        const cur = states.get(table);
        if (!cur || cur.page <= 1) return;
        cur.page -= 1;
        applying = true;
        applyToTable(table);
        applying = false;
      });
      nextBtn.addEventListener("click", () => {
        const cur = states.get(table);
        const tp = Math.max(1, Math.ceil(getDataRows(table).length / pageSize));
        if (!cur || cur.page >= tp) return;
        cur.page += 1;
        applying = true;
        applyToTable(table);
        applying = false;
      });
      anchor.insertAdjacentElement("afterend", pager);
    }

    livePagers.add(pager);
    const infoEl = pager.querySelector<HTMLElement>(".sg-pg-info");
    const numEl = pager.querySelector<HTMLElement>(".sg-pg-num");
    const prevBtn = pager.querySelector<HTMLButtonElement>(".sg-pg-prev");
    const nextBtn = pager.querySelector<HTMLButtonElement>(".sg-pg-next");

    if (infoEl) infoEl.textContent = `Showing ${start + 1}–${end} of ${total}`;
    if (numEl) numEl.textContent = `Page ${st.page} of ${totalPages}`;
    if (prevBtn) prevBtn.disabled = st.page <= 1;
    if (nextBtn) nextBtn.disabled = st.page >= totalPages;
  };

  const run = () => {
    raf = 0;
    applying = true;
    try {
      const tables = root.querySelectorAll<HTMLTableElement>("table.table");
      livePagers = new Set();
      tables.forEach(applyToTable);
      root.querySelectorAll(".sg-auto-pager").forEach((p) => {
        if (!livePagers.has(p)) p.remove();
      });
    } finally {
      applying = false;
    }
  };

  const schedule = () => {
    if (applying || raf) return;
    raf = requestAnimationFrame(run);
  };

  run();

  const observer = new MutationObserver((mutations) => {
    if (applying) return;
    for (const m of mutations) {
      const target = m.target as HTMLElement | null;
      if (target?.closest?.(".sg-auto-pager")) continue;
      schedule();
      return;
    }
  });

  observer.observe(root, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    if (raf) cancelAnimationFrame(raf);
  };
}
