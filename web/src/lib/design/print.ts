/**
 * Design printEl(): print only the given element. A copy goes straight under <body>, because an element inside a
 * fixed drawer is clipped to one screen and repeated on every page.
 */
export function printEl(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const host = document.createElement("div");
  host.className = "sg-print-host";
  host.appendChild(el.cloneNode(true));
  document.body.appendChild(host);
  const done = () => {
    host.remove();
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
  setTimeout(done, 1000);
}
