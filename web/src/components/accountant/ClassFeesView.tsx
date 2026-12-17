"use client";

/**
 * Accountant Class Fees — exact port of design P['ac-classes'] (accountant-locked.html):
 * directory of all classes (ui.acView 'directory') and the per-class fee sheet (ui.acView 'sheet').
 */

import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Badge, Tween } from "@/components/design/kit";
import { fdate, monthLabel } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { reminderSummary, sendFeeReminder } from "@/lib/services/feeReminder";
import { AcHead, AdExportBtn, AdStat, DateWrap, Person, Segx, StatClick, fshort, money, pf, runExport, sgCSV, sgPDF, acClassRows } from "@/components/accountant/acKit";
import { cBal, cTotal, FEE_K, feeSt, pad2, useAcUi, useAcView, useSubmit } from "@/components/accountant/acUi";
import { dlCSV } from "@/components/admin/adKit";

export function ClassFeesView() {
  const router = useRouter();
  const v = useAcView();
  const { ui, setUi, open, guard, log, acLog } = useAcUi();
  const [genBusy, runGen] = useSubmit();
  const cls = v.classLabels;
  const acCls = cls.includes(ui.acCls) ? ui.acCls : cls[0] ?? "";
  const month = ui.acMonth || v.curMonth;
  const allStats = cls.map((c) => ({ cls: c, ...v.clsFee(c, month) }));
  const monthPicker = (
    <DateWrap type="month" title="Select any voucher month" ariaLabel="Voucher month" width={148} value={month} label={monthLabel(month)} onChange={(x) => setUi({ acMonth: x || v.curMonth, acSt: "all" })} />
  );
  const exportBtn = <AdExportBtn onClick={() => runExport("acclass", v, ui, log)} />;
  const openSheet = (c: string) => setUi({ acCls: c, acView: "sheet", acSt: "all" });

  if (ui.acView !== "sheet") {
    const totBilled = allStats.reduce((a, x) => a + x.billed, 0), totGot = allStats.reduce((a, x) => a + x.got, 0), totBal = allStats.reduce((a, x) => a + x.bal, 0), totOd = allStats.reduce((a, x) => a + x.overdue, 0);
    const clsQ = ui.acClsQ.trim().toLowerCase();
    const filteredCls = allStats.filter((x) => !clsQ || x.cls.toLowerCase().includes(clsQ));
    const dirCSV = () =>
      sgCSV(
        `ilmchain-class-fees-${month}.csv`,
        [["Class", "Students", "Vouchers", "Billed (PKR)", "Collected (PKR)", "Balance Due (PKR)", "Collection %", "Overdue"], ...allStats.map((x) => [x.cls, x.kids.length, `${x.issued}/${x.kids.length}`, x.billed, x.got, x.bal, `${Math.round(x.rate)}%`, x.overdue])],
        "All-classes fee summary exported (CSV)."
      );
    const dirPDF = () =>
      sgPDF(v, "All Classes Fee Summary", `${monthLabel(month)} · ${cls.length} classes`, ["Class", "Students", "Vouchers", "Billed", "Collected", "Balance Due", "Collection %", "Overdue"], allStats.map((x) => [x.cls, x.kids.length, `${x.issued}/${x.kids.length}`, money(x.billed), money(x.got), money(x.bal), `${Math.round(x.rate)}%`, x.overdue]));
    return (
      <>
        <AcHead
          v={v}
          title="Class Fees"
          sub={pf(`Overview of all ${cls.length} classes for ${monthLabel(month)} — click any class to manage student vouchers and collections.`)}
          actions={
            <>
              {exportBtn}
              {monthPicker}
              <button type="button" className="btn" onClick={dirCSV}>
                <Icon name="download" size={14} />
                CSV
              </button>
              <button type="button" className="btn" onClick={dirPDF}>
                <Icon name="file" size={14} />
                PDF
              </button>
            </>
          }
        />
        <div className="stats mb">
          <StatClick onClick={() => setUi({ acClsQ: "" })}>
            <AdStat label="Total billed" value={money(totBilled)} sub={pf(`${cls.length} classes · ${monthLabel(month)}`)} />
          </StatClick>
          <StatClick onClick={() => router.push("/accountant/collections")}>
            <AdStat label="Total collected" value={money(totGot)} sub={`${totBilled ? Math.round((totGot / totBilled) * 100) : 0}% collected overall`} />
          </StatClick>
          <StatClick onClick={() => router.push("/accountant/challans")}>
            <AdStat label="Total due" value={money(totBal)} sub="Pending across all classes" />
          </StatClick>
          <StatClick onClick={() => router.push("/accountant/defaulters")}>
            <AdStat label="Overdue students" value={<Tween k="ac-all-od" val={totOd} />} sub={totOd ? "Click to open Defaulters" : "None overdue"} />
          </StatClick>
        </div>
        <div className="card">
          <div className="toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
            <div className="search">
              <Icon name="search" size={15} />
              <input type="search" placeholder="Search class or section…" value={ui.acClsQ} onChange={(e) => setUi({ acClsQ: e.target.value })} aria-label="Search classes" />
            </div>
            {clsQ ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ acClsQ: "" })}>
                <Icon name="x" size={13} />
                Clear
              </button>
            ) : null}
            <span className="grow" />
            <span className="sm muted">{pf(`${filteredCls.length} of ${cls.length} classes · ${monthLabel(month)}`)}</span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Students</th>
                  <th>Vouchers</th>
                  <th>Billed</th>
                  <th>Collected</th>
                  <th>Balance Due</th>
                  <th>Progress</th>
                  <th>Overdue</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCls.length ? (
                  filteredCls.map((x) => (
                    <tr className="click" key={x.cls} onClick={() => openSheet(x.cls)}>
                      <td className="strong">{x.cls}</td>
                      <td className="num">{x.kids.length}</td>
                      <td className="num">
                        {x.issued}/{x.kids.length}
                      </td>
                      <td className="num">{money(x.billed)}</td>
                      <td className="num" style={{ color: "var(--emerald)" }}>
                        {money(x.got)}
                      </td>
                      <td className="num strong">{x.bal ? money(x.bal) : "—"}</td>
                      <td>
                        <div className="cap">
                          <span className="strong num">{Math.round(x.rate)}%</span>
                          <span className="bar">
                            <span style={{ width: `${x.rate}%` }} />
                          </span>
                        </div>
                      </td>
                      <td>
                        {x.overdue ? (
                          <span className="pill st-Locked" style={{ height: 22, fontSize: "11.5px" }}>
                            {x.overdue}
                          </span>
                        ) : (
                          <span className="muted">0</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openSheet(x.cls);
                          }}
                        >
                          Open <Icon name="arrow" size={13} />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9}>
                      <div className="empty-row">No classes match your search.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  /* ---------- fee sheet ---------- */
  const f = v.clsFee(acCls, month), missing = f.kids.length - f.issued;
  const cnt = (st: string) => f.kids.filter((_, i) => feeSt(f.ch[i]) === st).length;
  const unpaid = f.ch.filter((c) => c && cBal(c) > 0).length;
  const q = ui.acQ.trim().toLowerCase();
  const rows = f.kids
    .map((s, i) => ({ s, c: f.ch[i], st: feeSt(f.ch[i]) }))
    .filter((r) => (ui.acSt === "all" || r.st === ui.acSt) && (!q || `${r.s.name} ${r.s.id} ${r.s.guardianName} ${r.c?.id || ""}`.toLowerCase().includes(q)));
  const sendReminderEmail = (s: { name: string; guardianEmail?: string }, c: typeof f.ch[number]) =>
    c
      ? sendFeeReminder(s.guardianEmail, "fee_voucher", { studentName: s.name, billingMonth: monthLabel(month), amountPKR: Math.round(cBal(c)), dueDate: c.dueDate, challanNo: c.id })
      : Promise.resolve("none" as const);
  const remind = async (sid: string) => {
    if (!guard()) return;
    const s = v.stu(sid);
    if (!s) return;
    const c = f.ch[f.kids.findIndex((k) => k.id === sid)];
    const status = await sendReminderEmail(s, c);
    if (status === "sent" || status === "queued") v.markReminded(s.id);
    acLog("remind", `Reminder ${status === "sent" ? "emailed" : status === "queued" ? "queued" : status === "none" ? "not sent (no email)" : "failed"} · ${s.guardianName}`, `${s.name} · ${s.className} · ${monthLabel(month)}`);
    const sum = reminderSummary([status]);
    designToast(sum.text, sum.ok ? "ok" : "warn", `${s.guardianName} · ${s.name}`);
  };
  const remindClass = async () => {
    if (!guard()) return;
    const un = f.kids
      .map((s, i) => ({ s, c: f.ch[i] }))
      .filter(({ c }) => c && cBal(c) > 0)
      .slice(0, 25);
    const statuses = await Promise.all(un.map(({ s, c }) => sendReminderEmail(s, c)));
    un.forEach(({ s }, i) => (statuses[i] === "sent" || statuses[i] === "queued") && v.markReminded(s.id));
    const sum = reminderSummary(statuses);
    acLog("remind", `${un.length} payment reminders processed · ${acCls}`, `${monthLabel(month)} vouchers · email delivery`);
    designToast(sum.text, sum.ok ? "ok" : "warn", `${acCls} · ${monthLabel(month)} · ${un.length} unpaid voucher${un.length === 1 ? "" : "s"}`);
  };
  const genOne = (sid: string) => {
    if (!guard()) return;
    const s = v.stu(sid);
    if (!s || v.challans.some((c) => c.student_id === s.id && c.month === month)) return;
    const tenth = `${month}-10`, dueDate = tenth < v.today ? v.today : tenth;
    void runGen(async () => {
      const n = await v.generateBulkChallans({ month, dueDate, grades: [s.className.split("-")[0]!], admissionNos: [s.id], applyDiscounts: true });
      if (!n) throw new Error(`No voucher was generated for ${s.name}. Refresh the page and check the fee structure.`);
      designToast("Voucher generated", "ok", `${s.name} · ${monthLabel(month)} · due ${fdate(dueDate)}.`);
    });
  };
  const clsPDF = () =>
    sgPDF(v, `Class Fee Sheet · ${acCls}`, pf(`${monthLabel(month)} · ${f.kids.length} students`), ["Roll", "Student", "Voucher", "Amount", "Paid", "Balance", "Status"], f.kids.map((s, i) => {
      const c = f.ch[i];
      return [pad2(s.roll), s.name, c ? c.id : "—", c ? money(cTotal(c)) : "—", c ? money(c.paid) : "—", c ? money(cBal(c)) : "—", feeSt(c)];
    }));
  return (
    <>
      <div className="page-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-sm" onClick={() => setUi({ acView: "directory" })}>
              ← All Classes
            </button>
            <SearchSelect
              compact
              style={{ minWidth: 190, fontWeight: 600 }}
              opts={allStats.map((x) => [x.cls, `${x.cls} (${Math.round(x.rate)}%)`] as [string, string])}
              value={acCls}
              onChange={(val) => setUi({ acCls: val, acSt: "all" })}
              aria-label="Switch class"
            />
            {monthPicker}
          </div>
          <h1>{acCls} · Fee Sheet</h1>
          <p>{pf(`${f.kids.length} students · ${monthLabel(month)} voucher status and collections.`)}</p>
        </div>
        <div className="page-actions" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {exportBtn}
          <button type="button" className="btn" onClick={() => dlCSV(`class-fees-${acCls}-${month}.csv`, acClassRows(v, [acCls], month))}>
            <Icon name="download" size={14} />
            CSV
          </button>
          <button type="button" className="btn" onClick={clsPDF}>
            <Icon name="file" size={14} />
            PDF
          </button>
          {missing ? (
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "gen-class" })}>
              <Icon name="file" size={15} />
              {pf(`Generate ${missing} voucher${missing > 1 ? "s" : ""}`)}
            </button>
          ) : (
            <span className="chip ok-chip">
              <Icon name="check" size={13} />
              {" "}All vouchers generated
            </span>
          )}
        </div>
      </div>
      <div className="stats mb">
        <StatClick onClick={() => setUi({ acSt: "all" })}>
          <AdStat label="Billed" value={money(f.billed)} sub={pf(`${f.issued} of ${f.kids.length} vouchers · ${monthLabel(month)}`)} />
        </StatClick>
        <StatClick onClick={() => setUi({ acSt: "Paid" })}>
          <AdStat label="Collected" value={money(f.got)} sub={`${Math.round(f.rate)}% of billed · ${cnt("Paid")} fully paid`} />
        </StatClick>
        <StatClick onClick={() => setUi({ acSt: "Due" })}>
          <AdStat label="Still due" value={money(f.bal)} sub={`${cnt("Partial")} partial · ${cnt("Due")} due`} />
        </StatClick>
        <StatClick onClick={() => setUi({ acSt: "Overdue" })}>
          <AdStat label="Overdue" value={<Tween k="ac-cod" val={f.overdue} />} sub={f.overdue ? "Past the due date" : "None overdue"} />
        </StatClick>
      </div>
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
          <Segx
            opts={[["all", `All (${f.kids.length})`], ...["Paid", "Partial", "Due", "Overdue", "No voucher"].filter((s) => cnt(s)).map((s) => [s, `${s} (${cnt(s)})`] as [string, string])]}
            cur={ui.acSt}
            onPick={(x) => setUi({ acSt: x })}
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search student, guardian or voucher" value={ui.acQ} onChange={(e) => setUi({ acQ: e.target.value })} aria-label="Search students" />
          </div>
          <span className="grow" />
          {f.issued ? (
            <button className="btn btn-sm" onClick={() => open({ kind: "print-class" })}>
              <Icon name="printer" size={14} />
              Print vouchers
            </button>
          ) : null}
          {unpaid ? (
            <button type="button" className="btn btn-sm" onClick={remindClass}>
              <Icon name="send" size={14} />
              Remind {unpaid} unpaid
            </button>
          ) : null}
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Roll</th>
                <th>Student</th>
                <th>Discount</th>
                <th>Voucher</th>
                <th>Amount</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="ac-body">
              {rows.length ? (
                rows.map(({ s, c, st }) => {
                  const lastPay = c ? v.paymentsFor(c.id).slice(-1)[0] : null;
                  return (
                    <tr key={s.id}>
                      <td className="num muted">{pad2(s.roll)}</td>
                      <td>
                        <Person name={s.name} sub={`${s.id} · ${s.guardianName}`} />
                      </td>
                      <td>{s.discount !== "None" ? <span className="chip accent">{s.discount}</span> : <span className="muted">—</span>}</td>
                      <td>
                        {c ? (
                          <>
                            <button className="btn-link mono" onClick={() => open({ kind: "voucher", id: c.id })}>
                              {c.id}
                            </button>
                            <div className="cell-sub">Due {fshort(c.dueDate)}</div>
                          </>
                        ) : (
                          <span className="muted sm">Not generated</span>
                        )}
                      </td>
                      <td className="r num">{c ? money(cTotal(c)) : "—"}</td>
                      <td className="r num">{c ? money(c.paid) : "—"}</td>
                      <td className="r num strong">{c ? (cBal(c) ? money(cBal(c)) : "—") : "—"}</td>
                      <td>
                        <Badge kind={FEE_K[st]}>{st}</Badge>
                        {c && v.remindedIds[s.id] && cBal(c) ? (
                          <div className="cell-sub">
                            <Icon name="send" size={11} /> reminded
                          </div>
                        ) : null}
                      </td>
                      <td className="r">
                        <div className="row-acts">
                          {!c ? (
                            <button type="button" className="btn btn-sm" disabled={genBusy} onClick={() => genOne(s.id)}>
                              <Icon name="plus" size={13} />
                              Generate
                            </button>
                          ) : (
                            <>
                              <button className="icon-btn" onClick={() => open({ kind: "voucher", id: c.id })} title="View / print voucher" aria-label={`Voucher for ${s.name}`}>
                                <Icon name="printer" size={15} />
                              </button>
                              {cBal(c) ? (
                                <>
                                  <button type="button" className="btn btn-sm" onClick={() => open({ kind: "pay", id: c.id })}>
                                    <Icon name="wallet" size={13} />
                                    Collect
                                  </button>
                                  <button className="icon-btn" onClick={() => remind(s.id)} title="Send reminder" aria-label={`Remind ${s.guardianName}`}>
                                    <Icon name="send" size={15} />
                                  </button>
                                </>
                              ) : lastPay ? (
                                <button className="icon-btn" onClick={() => open({ kind: "receipt", id: lastPay.id })} title={`Receipt ${lastPay.id}`} aria-label="Receipt">
                                  <Icon name="receipt" size={15} />
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9}>
                    <div className="empty-row">No students match these filters.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
