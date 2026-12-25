import { useState } from "react";
import {
  BellRing, Check, Copy, Download, FileText, MessageCircle, Pencil, Plus, Share2, Trash2,
} from "lucide-react";
import { api } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { inr, type State } from "./lib";
import { Field, Sheet } from "./modals";
import { ProfileDP } from "./visuals";
import { downloadA4Pdf } from "./pdf";

type ExternalDeal = State["externalDeals"][number];
const STAGES = ["created", "invoiced", "advance", "delivered", "paid"] as const;
const STAGE_LABEL: Record<string, string> = {
  created: "Created", invoiced: "Invoice sent", advance: "Advance",
  delivered: "Delivered", paid: "Paid",
};
const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm";

function invoiceText(d: ExternalDeal, ownName: string, upiId: string): string {
  const balance = d.amount - (d.advancePaid ? d.advance : 0);
  return [
    `INVOICE — ${ownName || "Chamber of Creators"}`,
    `Client: ${d.clientName}`,
    `Work: ${d.work}`,
    `Total: ${inr(d.amount)}`,
    d.advance > 0 ? `Advance ${d.advancePaid ? "received" : "due"}: ${inr(d.advance)}` : "",
    `Balance due: ${inr(balance)}${d.deadline ? ` by ${d.deadline}` : ""}`,
    upiId ? `Pay via UPI: ${upiId}` : "",
    "Created with Chamber of Creators · https://chamberofcreators.in",
  ].filter(Boolean).join("\n");
}

function remindText(d: ExternalDeal, ownName: string): string {
  const balance = d.amount - (d.advancePaid ? d.advance : 0);
  return `Hi ${d.clientName}, gentle reminder — balance of ${inr(balance)} for “${d.work}”${d.deadline ? ` is due by ${d.deadline}` : " is due"}. Please pay via UPI when you can. Thank you! — ${ownName}\n\nCreated with Chamber of Creators · https://chamberofcreators.in`;
}

export function ExternalDeals({ data, signedIn, token, ownName, upiId, invalidate, onNotice, requireAuth }: {
  data: State; signedIn: boolean; token: string; ownName: string; upiId: string;
  invalidate: () => void; onNotice: (m: string) => void;
  requireAuth: (reason: string, action: () => void) => void;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExternalDeal | null>(null);
  const [busy, setBusy] = useState(false);
  const [clientName, setClientName] = useState("");
  const [contact, setContact] = useState("");
  const [work, setWork] = useState("");
  const [amount, setAmount] = useState("");
  const [advance, setAdvance] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const deals = data.externalDeals;
  const today = new Date().toISOString().slice(0, 10);

  const resetForm = () => {
    setEditing(null);
    setClientName(""); setContact(""); setWork(""); setAmount("");
    setAdvance(""); setDeadline(""); setNotes(""); setError("");
  };
  const openCreate = () => requireAuth("Sign up to track external deals.", () => {
    resetForm(); setFormOpen(true);
  });
  const openEdit = (d: ExternalDeal) => requireAuth("Sign up to edit deals.", () => {
    setEditing(d);
    setClientName(d.clientName); setContact(d.contact); setWork(d.work);
    setAmount(String(d.amount)); setAdvance(d.advance ? String(d.advance) : "");
    setDeadline(d.deadline); setNotes(d.notes); setError("");
    setFormOpen(true);
  });
  const create = () => {
    if (!clientName.trim() || !work.trim() || !(Number(amount) > 0)) {
      setError("Client, work and amount are needed."); return;
    }
    requireAuth("Sign up to track external deals.", async () => {
      setBusy(true); setError("");
      try {
        const fields = {
          clientName: clientName.trim(), contact: contact.trim(), work: work.trim(),
          amount: Math.round(Number(amount)), advance: Math.round(Number(advance) || 0),
          deadline, notes: notes.trim(),
        };
        if (editing) {
          await api.updateExternalDeal({
            dealId: editing.id, ...fields,
            advancePaid: fields.advance > 0,
            ...(editing.stage === "created" && fields.advance > 0 ? { stage: "advance" as const } : {}),
            sessionToken: token,
          });
        } else {
          await api.createExternalDeal({ ...fields, sessionToken: token });
        }
        setFormOpen(false); resetForm();
        invalidate(); onNotice(editing ? "External deal updated." : "External deal saved.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save.");
      } finally { setBusy(false); }
    });
  };

  const update = (d: ExternalDeal, patch: { stage?: ExternalDeal["stage"]; advancePaid?: boolean; balancePaid?: boolean }) =>
    requireAuth("Sign up to update deals.", async () => {
      try {
        await api.updateExternalDeal({ dealId: d.id, ...patch, sessionToken: token });
        invalidate();
      } catch (e) { onNotice(e instanceof Error ? e.message : "Couldn't update."); }
    });

  const remove = (d: ExternalDeal) => requireAuth("Sign up to manage deals.", async () => {
    try {
      await api.deleteExternalDeal({ dealId: d.id, sessionToken: token });
      invalidate(); onNotice("Deal removed.");
    } catch (e) { onNotice(e instanceof Error ? e.message : "Couldn't remove."); }
  });

  const copyText = async (text: string, msg: string) => {
    try { await navigator.clipboard.writeText(text); onNotice(msg); }
    catch { onNotice(text); }
  };
  const shareInvoice = async (d: ExternalDeal) => {
    const text = invoiceText(d, ownName, upiId);
    if (d.stage === "created") update(d, { stage: "invoiced" });
    if (navigator.share) {
      try { await navigator.share({ title: `Invoice — ${d.clientName}`, text }); return; }
      catch { /* fall through to copy */ }
    }
    void copyText(text, "Invoice copied — paste it anywhere.");
  };
  const downloadInvoice = (d: ExternalDeal) => {
    void downloadA4Pdf(
      `invoice-${d.clientName.replace(/\s+/g, "-").toLowerCase()}.pdf`,
      "Invoice", invoiceText(d, ownName, upiId));
    if (d.stage === "created") update(d, { stage: "invoiced" });
  };
  const whatsapp = (d: ExternalDeal, text: string) => {
    const digits = d.contact.replace(/\D/g, "");
    const base = digits.length >= 10 ? `https://wa.me/${digits.length === 10 ? "91" : ""}${digits}` : "https://wa.me/";
    window.open(`${base}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  return (
    <section aria-label="External deals" className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold">External deals</h2>
          <p className="text-sm text-[var(--dim)]">Any client, even outside Chamber.</p>
        </div>
        <button type="button" onClick={openCreate}
          className="cta-gradient inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-extrabold">
          <Plus size={15} /> Create external deal
        </button>
      </div>

      {deals.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-4 py-5 text-center text-sm font-semibold text-[var(--dim)]">
          {signedIn ? "No outside deals yet — your first invoice is waiting to happen." : "Login to track deals from any client, even the WhatsApp-only ones."}
        </p>
      ) : (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {deals.map((d) => {
            const balance = d.amount - (d.advancePaid ? d.advance : 0);
            const overdue = !d.balancePaid && !!d.deadline && d.deadline < today;
            const stageIdx = STAGES.indexOf(d.stage);
            return (
              <article key={d.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-start gap-3">
                  <ProfileDP name={d.clientName} size={42} ring />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-display font-extrabold">{d.work}</h3>
                    <p className="truncate text-[13px] font-semibold text-[var(--dim)]">
                      {d.clientName}{d.contact ? ` · ${d.contact}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="flex items-center justify-end gap-1.5">
                      <span className="font-mono2 font-extrabold">{inr(d.amount)}</span>
                      <button type="button" onClick={() => openEdit(d)}
                        aria-label={`Edit deal with ${d.clientName}`} title="Edit deal"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]"
                        style={{ color: "var(--accent)" }}>
                        <Pencil size={14} aria-hidden />
                      </button>
                    </p>
                    {overdue && (
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white"
                        style={{ background: "var(--rose)" }}>Overdue</span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1" aria-label={`Stage: ${STAGE_LABEL[d.stage]}`}>
                  {STAGES.map((st, i) => (
                    <span key={st} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold"
                        style={i <= stageIdx
                          ? { background: "var(--accent)", color: "var(--on-accent)" }
                          : { background: "var(--surface2)", color: "var(--dim)" }}>
                        {i < stageIdx ? <Check size={12} /> : i + 1}
                      </span>
                      <span className="w-full truncate text-center text-[10px] font-bold text-[var(--dim)]">
                        {STAGE_LABEL[st]}
                      </span>
                    </span>
                  ))}
                </div>

                <p className="mt-3 text-sm font-semibold">
                  Advance {inr(d.advance)} {d.advancePaid ? "✓ received" : "· not received"}
                  {" · "}Balance due <strong>{inr(d.balancePaid ? 0 : balance)}</strong>
                  {d.deadline ? ` by ${d.deadline}` : ""}
                </p>
                {d.notes && <p className="mt-1 text-[13px] text-[var(--dim)]">{d.notes}</p>}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => void shareInvoice(d)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-2 text-[13px] font-extrabold">
                    <FileText size={14} /> Invoice
                  </button>
                  <button type="button" onClick={() => whatsapp(d, invoiceText(d, ownName, upiId))}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-2 text-[13px] font-extrabold">
                    <MessageCircle size={14} /> WhatsApp
                  </button>
                  <button type="button" onClick={() => void copyText(invoiceText(d, ownName, upiId), "Invoice copied.")}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-2 text-[13px] font-extrabold">
                    <Copy size={14} /> Copy
                  </button>
                  <button type="button" onClick={() => downloadInvoice(d)} aria-label={`Download invoice for ${d.clientName}`}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-2 text-[13px] font-extrabold">
                    <Download size={14} />
                  </button>
                  {!d.balancePaid && (
                    <button type="button" onClick={() => whatsapp(d, remindText(d, ownName))}
                      className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-[13px] font-extrabold"
                      style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
                      <BellRing size={14} /> Remind client
                    </button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {!d.advancePaid && d.advance > 0 && (
                    <button type="button" onClick={() => update(d, { advancePaid: true, stage: "advance" })}
                      className="rounded-full px-3 py-2 text-[13px] font-extrabold"
                      style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                      Mark advance paid
                    </button>
                  )}
                  {d.stage !== "delivered" && d.stage !== "paid" && (
                    <button type="button" onClick={() => update(d, { stage: "delivered" })}
                      className="rounded-full border border-[var(--border)] px-3 py-2 text-[13px] font-extrabold">
                      Mark delivered
                    </button>
                  )}
                  {!d.balancePaid && (
                    <button type="button" onClick={() => update(d, { balancePaid: true })}
                      className="rounded-full px-3 py-2 text-[13px] font-extrabold"
                      style={{ background: "var(--green-soft)", color: "var(--green)" }}>
                      Mark balance paid
                    </button>
                  )}
                  <button type="button" onClick={() => remove(d)} aria-label={`Delete deal with ${d.clientName}`}
                    className="ml-auto inline-flex items-center gap-1 rounded-full px-3 py-2 text-[13px] font-extrabold"
                    style={{ color: "var(--rose)" }}>
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {formOpen && (
        <Sheet title={editing ? "Edit external deal" : "Create external deal"} onClose={() => { setFormOpen(false); resetForm(); }} footer={(
          <button type="button" onClick={create} disabled={busy}
            className="cta-gradient w-full rounded-full px-4 py-3 text-sm font-extrabold disabled:opacity-60">
            {busy ? "Saving…" : editing ? "Save changes" : "Save deal"}
          </button>
        )}>
          <p className="text-sm font-semibold text-[var(--dim)]">
            Any client — invoice, advance and balance follow-up included.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Client name">
              <input {...FIELDS.createExternalDeal.clientName} aria-label="Client name" className={inputCls} value={clientName}
                onChange={(e) => setClientName(e.target.value)} placeholder="e.g. Sharma Sweets" />
            </Field>
            <Field label="Contact (phone / WhatsApp)">
              <input {...FIELDS.createExternalDeal.contact} aria-label="Client contact" className={inputCls} value={contact}
                onChange={(e) => setContact(e.target.value)} placeholder="98XXXXXXXX" />
            </Field>
            <Field label="Work">
              <input {...FIELDS.createExternalDeal.work} aria-label="Work" className={inputCls} value={work}
                onChange={(e) => setWork(e.target.value)} placeholder="e.g. 2 reels + menu shoot" />
            </Field>
            <Field label="Deadline">
              <input aria-label="Deadline" type="date" className={inputCls} value={deadline}
                onChange={(e) => setDeadline(e.target.value)} />
            </Field>
            <Field label="Amount (₹)">
              <input aria-label="Amount in rupees" type="number" min={0} className={inputCls} value={amount}
                onChange={(e) => setAmount(e.target.value)} placeholder="15000" />
            </Field>
            <Field label="Advance received (₹)">
              <input aria-label="Advance received in rupees" type="number" min={0} className={inputCls} value={advance}
                onChange={(e) => setAdvance(e.target.value)} placeholder="5000" />
            </Field>
          </div>
          {Number(amount) > 0 && (
            <p className="mt-3 rounded-xl px-3.5 py-2.5 text-sm font-bold"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              Balance due: {inr(Math.max(0, Number(amount) - (Number(advance) || 0)))}
            </p>
          )}
          <div className="mt-3">
            <Field label="Notes">
              <textarea {...FIELDS.createExternalDeal.notes} aria-label="Notes" className={inputCls} rows={2} value={notes}
                onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
            </Field>
          </div>
          {error && <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: "var(--rose)" }}>{error}</p>}
          <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--dim)]">
            <Share2 size={14} /> Invoice + reminder ready to share on WhatsApp.
          </p>
        </Sheet>
      )}
    </section>
  );
}
