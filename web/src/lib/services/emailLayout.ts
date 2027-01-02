/** The one look of every e-mail: brand bar, white card, optional details table and button. All values are escaped here. */

export interface EmailContent {
  brand: string;
  title: string;
  /** Paragraphs; a line break inside one is kept. */
  body: string[];
  rows?: Array<[string, string]>;
  button?: { label: string; url: string };
  /** Small print under the button. */
  note?: string;
}

const FONT = "Arial, Helvetica, sans-serif";

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const isLink = (v: string) => /^https?:\/\/\S+$/.test(v);
const linked = (v: string) => (isLink(v) ? `<a href="${esc(v)}" style="color:#1E6B52;word-break:break-all">${esc(v)}</a>` : esc(v).replace(/\n/g, "<br>"));

export function emailLayout({ brand, title, body, rows = [], button, note }: EmailContent): string {
  const p = (html: string, size = 14, color = "#14231D") => `<p style="margin:0 0 16px;font-size:${size}px;line-height:1.6;color:${color}">${html}</p>`;
  const table = rows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid #E6E0D2;border-radius:8px;background:#FAF8F3">${rows
        .map(([k, v], i) => {
          const line = i ? "border-top:1px solid #E6E0D2;" : "";
          return `<tr><td style="${line}padding:10px 14px;font-size:13px;color:#5E6B64;width:38%;vertical-align:top">${esc(k)}</td><td style="${line}padding:10px 14px;font-size:13px;font-weight:bold;color:#14231D">${linked(v)}</td></tr>`;
        })
        .join("")}</table>`
    : "";
  const action =
    button && isLink(button.url)
      ? `<p style="margin:0 0 16px"><a href="${esc(button.url)}" style="display:inline-block;padding:12px 26px;border-radius:8px;background:#0F3D2E;color:#FFFFFF;font-size:14px;font-weight:bold;text-decoration:none">${esc(button.label)}</a></p>` +
        p(`If the button does not work, copy this link into your browser:<br>${linked(button.url)}`, 12, "#5E6B64")
      : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#F7F5EF">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5EF"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:${FONT}">
<tr><td style="background:#0F3D2E;border-bottom:3px solid #C9A24B;border-radius:10px 10px 0 0;padding:18px 28px;color:#FFFFFF;font-size:18px;font-weight:bold">${esc(brand)}</td></tr>
<tr><td style="background:#FFFFFF;border:1px solid #E6E0D2;border-top:0;border-radius:0 0 10px 10px;padding:28px">
<h1 style="margin:0 0 18px;font-size:20px;line-height:1.3;color:#0F3D2E">${esc(title)}</h1>
${body.map((t) => p(linked(t))).join("")}${table}${action}${note ? p(esc(note), 13, "#5E6B64") : ""}
</td></tr>
<tr><td style="padding:14px 28px;text-align:center;font-size:12px;color:#5E6B64">Sent by Ilmchain, school management.</td></tr>
</table></td></tr></table>
</body></html>`;
}
