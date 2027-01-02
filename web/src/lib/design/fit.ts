/**
 * Marks tab bars and tables that do not fit their box, so design-fixes.css can adapt only those.
 * Data attributes on purpose: React rewrites className on re-render but never touches these.
 */
function fitTabs(seg: HTMLElement) {
  const buttons = [...seg.querySelectorAll<HTMLElement>(":scope > button")];
  const parent = seg.parentElement;
  if (!buttons.length || !parent?.clientWidth) return;
  const range = document.createRange();
  const widest = Math.max(...buttons.map((b) => (range.selectNodeContents(b), range.getBoundingClientRect().width)));
  // The design lays tabs out in equal columns, so the widest label sets the width of every column.
  const needed = (widest + 16) * buttons.length + 8;
  const cs = getComputedStyle(parent);
  const room = parent.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  seg.toggleAttribute("data-wrap", needed > room);
}

function fitTable(wrap: HTMLElement) {
  const table = wrap.querySelector<HTMLElement>(":scope > table");
  if (!table || !wrap.clientWidth) return;
  const overflows = () => wrap.scrollWidth - wrap.clientWidth > 2;
  delete table.dataset.tight;
  // Phones keep the sideways scroll; squeezing every column there is unreadable.
  if (window.innerWidth <= 640) return;
  for (const level of ["1", "2", "3"]) {
    if (!overflows()) return;
    table.dataset.tight = level;
  }
}

export function installFitPass() {
  let timer = 0;
  // A table box can settle after the resize event (the sidebar slides), so each box is watched too.
  const width = new WeakMap<Element, number>();
  const boxes = new ResizeObserver((entries) => {
    for (const e of entries) {
      if (width.get(e.target) === e.contentRect.width) continue;
      width.set(e.target, e.contentRect.width);
      schedule();
    }
  });
  const run = () => {
    document.querySelectorAll<HTMLElement>(".segx").forEach(fitTabs);
    document.querySelectorAll<HTMLElement>(".table-wrap").forEach((wrap) => {
      boxes.observe(wrap);
      fitTable(wrap);
    });
  };
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(run, 60);
  };
  // childList only: the pass itself changes attributes, which must not retrigger it.
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener("resize", schedule);
  void document.fonts?.ready.then(schedule);
  schedule();
  return () => {
    observer.disconnect();
    boxes.disconnect();
    window.removeEventListener("resize", schedule);
    window.clearTimeout(timer);
  };
}
