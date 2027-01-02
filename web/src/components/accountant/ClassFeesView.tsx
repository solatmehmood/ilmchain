"use client";

/**
 * Accountant Class Fees. App-only layout since 2026-12-26 (user): head, filter row, cards, table.
 * Directory of all classes (ui.acView 'directory') and the per-class fee sheet (ui.acView 'sheet').
 */

import { voucherDueDate } from "@/lib/config/demoDate";
import React from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { Badge, Tween } from "@/components/design/kit";
import { fdate, monthLabel } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { reminderSummary, sendFeeReminder } from "@/lib/services/feeReminder";
import { AcHead, AdExportBtn, AdStat, DateWrap, Person, Segx, StatClick, fshort, money, pf, sgCSV, acClassRows } from "@/components/accountant/acKit";
import { cBal, owedNow, cTotal, FEE_K, feeSt, pad2, useAcUi, useAcView, useSubmit, dueOn } from "@/components/accountant/acUi";
import { dlCSV } from "@/components/admin/adKit";

export function ClassFeesView() {
  const router = useRouter();
  const v = useAcView();
  const { ui, setUi, open, guard, acLog } = useAcUi();
  const [genBusy, runGen] = useSubmit();
  const cls = v.classLabels;
  const acCls = cls.includes(ui.acCls) ? ui.acCls : cls[0] ?? "";
  const month = ui.acMonth || v.curMonth;
  const allStats = cls.map((c) => ({ cls: c, ...v.clsFee(c, month) }));
  const monthPicker = (
    <DateWrap type="month" title="Select any voucher month" ariaLabel="Voucher month" width={148} value={month} label={monthLabel(month)} onChange={(x) => setUi({ acMonth: x || v.curMonth, acSt: "all" })} />
  );
  const feeOf = (c: string) => {
    const x = v.classFees.find((r) => r.grade === c.split("-")[0]);
    return x ? money(x.tuition + x.activity + x.computer) : "—";
  };
  const openSheet = (c: string) => setUi({ acCls: c, acView: "sheet", acSt: "all" });

  if (ui.acView !== "sheet") {
    const totBilled = allStats.reduce((a, x) => a + x.billed, 0), totGot = allStats.reduce((a, x) => a + x.got, 0), totBal = allStats.reduce((a, x) => a + x.bal, 0), totOd = allStats.reduce((a, x) => a + x.overdue, 0);
    const clsQ = ui.acClsQ.trim().toLowerCase();
    const filteredCls = allStats.filter((x) => !clsQ || x.cls.toLowerCase().includes(clsQ));
    const dirCSV = () =>
      sgCSV(
        `ilmchain-class-fees-${month}.csv`,
        [["Class", "Students", "Vouchers", "Billed (PKR)", "Collected (PKR)", "Balance Due (PKR)", "Collection %", "Overdue"], ...filteredCls.map((x) => [x.cls, x.kids.length, `${x.issued}/${x.kids.length}`, x.billed, x.got, x.bal, `${Math.round(x.rate)}%`, x.overdue])],
        "All-classes fee summary exported (CSV)."
      );
    const exportBtn = <AdExportBtn onClick={() => dlCSV(`class-fees-${month}.csv`, acClassRows(v, filteredCls.map((x) => x.cls), month))} />;
    return (
      <>
        <AcHead
          v={v}
          title="Fees And Challans"
          sub="Select a class to see its students and vouchers."
          actions={
            <>
              <button type="button" className="btn" onClick={() => setUi({ chTab: "structure" })}>
                <Icon name="sliders" size={14} />
                Fee rules
              </button>
              <button type="button" className="btn" onClick={dirCSV}>
                <Icon name="download" size={14} />
                Export
              </button>
            </>
          }
        />
        <div className="stats mb">
          <StatClick onClick={() => setUi({ acClsQ: "" })}>
            <AdStat label="Total billed" value={money(totBilled)} sub={pf(`${cls.length} classes`)} />
          </StatClick>
          <StatClick onClick={() => router.push("/accountant/collections")}>
            <AdStat label="Total collected" value={money(totGot)} sub={`${totBilled ? Math.round((totGot / totBilled) * 100) : 0}% of billed`} />
          </StatClick>
          <StatClick onClick={() => setUi({ chTab: "challans", chMonth: month, chStatus: "all", chCls: "all", chQ: "" })}>
            <AdStat label="Total due" value={money(totBal)} sub="Not yet paid" />
          </StatClick>
          <StatClick onClick={() => router.push("/accountant/defaulters")}>
            <AdStat label="Overdue students" value={<Tween k="ac-all-od" val={totOd} />} sub={totOd ? "Past the due date" : "None overdue"} />
          </StatClick>
        </div>
        <div className="pg-filters mb">
          {monthPicker}
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search class…" value={ui.acClsQ} onChange={(e) => setUi({ acClsQ: e.target.value })} aria-label="Search classes" />
          </div>
        </div>
        <div className="card">
          <div className="table-wrap">
            <table className="table ac-cf-dir">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Students</th>
                  <th>Monthly fee</th>
                  <th>Billed</th>
                  <th>Collected</th>
                  <th>Balance Due</th>
                  <th>Progress</th>
                  <th>Overdue</th>
                  <th aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {filteredCls.length ? (
                  filteredCls.map((x) => (
                    <tr className="click" key={x.cls} onClick={() => openSheet(x.cls)}>
                      <td className="strong">{x.cls}</td>
                      <td className="num">
                        {x.kids.length}
                        {x.issued < x.kids.length ? <div className="cell-sub">{x.kids.length - x.issued} without voucher</div> : null}
                      </td>
                      <td className="num">{feeOf(x.cls)}</td>
                      <td className="num">{money(x.billed)}</td>
                      <td className="num" style={{ color: "var(--green-tx)" }}>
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
                          className="icon-btn"
                          title={`Open ${x.cls}`}
                          aria-label={`Open ${x.cls}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openSheet(x.cls);
                          }}
                        >
                          <Icon name="arrow" size={15} />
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
  const q = ui.acQ.trim().toLowerCase();
  const rows = f.kids
    .map((s, i) => ({ s, c: f.ch[i], st: feeSt(f.ch[i]) }))
    .filter((r) => (ui.acSt === "all" || r.st === ui.acSt) && (!q || `${r.s.name} ${r.s.id} ${r.s.guardianName} ${r.c?.id || ""}`.toLowerCase().includes(q)));
  const sheetCSV = () => dlCSV(`class-fees-${acCls}-${month}.csv`, acClassRows(v, [acCls], month, ui.acSt === "all" && !q ? undefined : new Set(rows.map((r) => r.s.id))));
  const sendReminderEmail = (s: { name: string; guardianEmail?: string }, c: typeof f.ch[number]) =>
    c
      ? sendFeeReminder(s.guardianEmail, "fee_voucher", { studentName: s.name, billingMonth: monthLabel(month), amountPKR: Math.round(owedNow(c, v.policy.lateFine, v.today)), dueDate: dueOn(c), challanNo: c.id })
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
  const unpaid = f.kids.map((s, i) => ({ s, c: f.ch[i] })).filter(({ c }) => c && cBal(c) > 0);
  const remindClass = async () => {
    if (!guard()) return;
    // Every unpaid voucher in the class, sent in batches of 25.
    const statuses: Awaited<ReturnType<typeof sendReminderEmail>>[] = [];
    for (let i = 0; i < unpaid.length; i += 25) statuses.push(...(await Promise.all(unpaid.slice(i, i + 25).map(({ s, c }) => sendReminderEmail(s, c)))));
    unpaid.forEach(({ s }, i) => (statuses[i] === "sent" || statuses[i] === "queued") && v.markReminded(s.id));
    const sum = reminderSummary(statuses);
    acLog("remind", `${unpaid.length} payment reminders processed · ${acCls}`, `${monthLabel(month)} vouchers · email delivery`);
    designToast(sum.text, sum.ok ? "ok" : "warn", `${acCls} · ${monthLabel(month)} · ${unpaid.length} unpaid voucher${unpaid.length === 1 ? "" : "s"}`);
  };
  const genOne = (sid: string) => {
    if (!guard()) return;
    const s = v.stu(sid);
    if (!s || v.challans.some((c) => c.student_id === s.id && c.month === month)) return;
    const dueDate = voucherDueDate(v.today);
    void runGen(async () => {
      const n = await v.generateBulkChallans({ month, dueDate, grades: [s.className.split("-")[0]!], admissionNos: [s.id], applyDiscounts: true });
      if (!n) throw new Error(`No voucher was generated for ${s.name}. Refresh the page and check the fee structure.`);
      designToast("Voucher generated", "ok", `${s.name} · ${monthLabel(month)} · due ${fdate(dueDate)}.`);
    });
  };
  return (
    <>
      <AcHead
        v={v}
        title={`${acCls} · Fee Sheet`}
        sub={pf(`${f.kids.length} students · ${monthLabel(month)}`)}
        actions={
          <>
          <button type="button" className="btn" onClick={() => setUi({ acView: "directory" })}>
            ← All Classes
          </button>
          <button type="button" className="btn" onClick={sheetCSV}>
            <Icon name="download" size={14} />
            Export
          </button>
          {unpaid.length ? (
            <button type="button" className="btn" onClick={remindClass}>
              <Icon name="send" size={14} />
              Remind all ({unpaid.length})
            </button>
          ) : null}
          <button type="button" className="btn" onClick={() => open({ kind: "edit-fee", id: acCls.split("-")[0]! })}>
            <Icon name="edit" size={14} />
            Edit fee
          </button>
          {f.issued ? (
            <button type="button" className="btn" onClick={() => open({ kind: "print-class" })}>
              <Icon name="printer" size={14} />
              Bulk vouchers ({f.issued})
            </button>
          ) : null}
          {missing ? (
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "gen-class" })}>
              <Icon name="file" size={15} />
              {pf(`Generate ${missing} voucher${missing > 1 ? "s" : ""}`)}
            </button>
          ) : null}
          </>
        }
      />
      <div className="stats mb">
        <StatClick onClick={() => setUi({ acSt: "all" })}>
          <AdStat label="Billed" value={money(f.billed)} sub={pf(`${f.issued} of ${f.kids.length} vouchers · ${monthLabel(month)}`)} />
        </StatClick>
        <StatClick onClick={() => setUi({ acSt: "Paid" })}>
          <AdStat label="Collected" value={money(f.got)} sub={`${Math.round(f.rate)}% of these vouchers' billing · ${cnt("Paid")} fully paid`} />
        </StatClick>
        <StatClick onClick={() => setUi({ acSt: "Due" })}>
          <AdStat label="Still due" value={money(f.bal)} sub={`${cnt("Partial")} partial · ${cnt("Due")} due`} />
        </StatClick>
        <StatClick onClick={() => setUi({ acSt: "Overdue" })}>
          <AdStat label="Overdue" value={<Tween k="ac-cod" val={f.overdue} />} sub={f.overdue ? "Past the due date" : "None overdue"} />
        </StatClick>
      </div>
      <div className="pg-filters mb">
        <div className="seg-pills">
        <Segx
            opts={[["all", "All", f.kids.length], ...["Paid", "Partial", "Due", "Overdue", "No voucher"].filter((x) => cnt(x)).map((x) => [x, x, cnt(x)] as [string, string, number])]}
            cur={ui.acSt}
            onPick={(x) => setUi({ acSt: x })}
          />
        </div>
        {monthPicker}
        <div className="search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Search student…" value={ui.acQ} onChange={(e) => setUi({ acQ: e.target.value })} aria-label="Search students" />
        </div>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table ac-cf-sheet">
            <thead>
              <tr>
                <th>Student</th>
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
                      <td>
                        <Person name={s.name} sub={`Roll ${pad2(s.roll)} · ${s.guardianName}`} />
                      </td>
                      <td>
                        {c ? (
                          <>
                            <button className="btn-link mono" onClick={() => open({ kind: "voucher", id: c.id })}>
                              {c.id}
                            </button>
                            <div className="cell-sub">Due {fshort(dueOn(c))}</div>
                          </>
                        ) : (
                          <span className="muted sm">Not generated</span>
                        )}
                      </td>
                      <td className="r num">
                        {c ? money(cTotal(c)) : "—"}
                        {s.discount !== "None" ? <div className="cell-sub">{s.discount}</div> : null}
                      </td>
                      <td className="r num">{c ? money(c.paid) : "—"}</td>
                      <td className="r num strong">
                        {c ? (cBal(c) ? money(cBal(c)) : "—") : "—"}
                        {/* Not charged yet: Record Payment adds it (and can waive it). */}
                        {c && !c.fine && cBal(c) && v.policy.lateFine && v.today > dueOn(c) ? <div className="cell-sub">+ {money(v.policy.lateFine)} late fine</div> : null}
                      </td>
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
                  <td colSpan={7}>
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
