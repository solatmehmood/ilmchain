"use client";

import { Select } from "@/components/design/Select";
import React, { useState } from "react";
import { Plus } from "lucide-react";
import { useParent, type ParentMessage } from "@/lib/services/parentStore";
import { formatDate } from "@/lib/utils/format";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { useToast } from "@/components/ui/ToastProvider";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";

const STATUS_TONE: Record<ParentMessage["status"], BadgeTone> = {
  Open: "amber",
  "In Review": "blue",
  Resolved: "green",
};

export function ParentFeedbackView() {
  const { messages, sendMessage } = useParent();
  const { toast } = useToast();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [type, setType] = useState<ParentMessage["type"]>("Feedback");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const handleSend = () => {
    if (!subject.trim() || !message.trim()) {
      toast("Subject and Message are required.", "error");
      return;
    }
    sendMessage({
      type,
      subject: subject.trim(),
      message: message.trim(),
    });
    setSubject("");
    setMessage("");
    setDrawerOpen(false);
    toast("Your message has been sent to the school office.", "ok");
  };

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-[4px]">
        <div>
          <Breadcrumbs items={["Beaconwood Academy", "DHA Campus", "Parent Portal"]} />
          <h1 className="font-display text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-ink">
            Feedback &amp; Requests
          </h1>
          <p className="mt-[6px] max-w-[760px] text-[14px] leading-[21px] text-[var(--text-2)]">
            Send a question, suggestion, or request directly to the school
            office.
          </p>
        </div>
        <Button variant="primary" id="sg-p-send-msg-btn" onClick={() => setDrawerOpen(true)}>
          <Plus className="h-4 w-4" />
          Send Message
        </Button>
      </div>

      <div className="space-y-4">
        {messages.map((m) => (
          <article
            key={m.id}
            className="rounded-[var(--card-radius)] border border-line bg-surface px-[20px] py-[18px] shadow-sg-xs"
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge tone="blue">{m.type}</Badge>
              <Badge tone={STATUS_TONE[m.status]}>{m.status}</Badge>
              <span className="ml-auto text-[12px] text-ink-muted">
                {formatDate(m.date)}
              </span>
            </div>
            <h2 className="font-display text-[15.5px] font-bold text-ink">
              {m.subject}
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
              {m.message}
            </p>
            {m.reply ? (
              <div className="mt-3 rounded-xl border border-line bg-fill-2 p-3 text-[12.5px] text-ink-2">
                <strong className="text-ink">School Reply:</strong> {m.reply}
              </div>
            ) : null}
          </article>
        ))}
      </div>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Send Message To School"
        subtitle="Your campus office will reply directly here."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" id="sg-p-save-msg-btn" onClick={handleSend}>
              Send Message
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="sg-pm-type"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Message Type
            </label>
            <Select
              id="sg-pm-type"
              value={type}
              onChange={(e) => setType(e.target.value as ParentMessage["type"])}
              className="sg-modal-input"
            >
              <option value="Feedback">Feedback</option>
              <option value="Suggestion">Suggestion</option>
              <option value="Complaint">Complaint</option>
            </Select>
          </div>
          <div>
            <label
              htmlFor="sg-pm-subj"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Subject
            </label>
            <input
              id="sg-pm-subj"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="sg-modal-input"
              placeholder="e.g. Request for sports uniform size"
            />
          </div>
          <div>
            <label
              htmlFor="sg-pm-msg"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Message
            </label>
            <textarea
              id="sg-pm-msg"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your note for the school office…"
              className="w-full rounded-[10px] border border-[var(--input-border)] bg-[var(--input-bg)] p-3 text-[13.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
          </div>
        </div>
      </Drawer>
    </div>
  );
}
