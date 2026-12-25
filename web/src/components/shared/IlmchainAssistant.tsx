"use client";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  RotateCcw,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  resolveAssistantQuery,
  ROLE_QUICK_PROMPTS,
  type AssistantReply,
} from "@/lib/services/assistantEngine";
import { ROLE_LABELS } from "@/lib/services/authService";
import { useAuth } from "@/components/auth/AuthProvider";

interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  reply?: AssistantReply;
}

function MushirMascot({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      {/* Graduation Cap / Gold Antenna Spark */}
      <path
        d="M20 4L30 8.5L20 13L10 8.5L20 4Z"
        fill="var(--bot-gold)"
        stroke="var(--bot-amber)"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M29 9V14" stroke="var(--bot-gold)" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="29" cy="14.5" r="1.4" fill="var(--bot-gold)" />
      {/* Bot Head */}
      <rect
        x="7"
        y="13"
        width="26"
        height="21"
        rx="9"
        fill="var(--surface)"
        fillOpacity="0.16"
        stroke="var(--surface)"
        strokeWidth="1.75"
      />
      {/* Visor */}
      <rect x="11" y="17.5" width="18" height="10" rx="5" fill="var(--text)" />
      {/* Animated Blinking Eyes */}
      <circle className="sg-bot-eye" cx="16.5" cy="22.5" r="2.1" fill="var(--bot-accent)" />
      <circle className="sg-bot-eye" cx="23.5" cy="22.5" r="2.1" fill="var(--bot-accent)" />
      {/* Friendly Smile */}
      <path
        d="M16.5 30.2C17.6 31.3 22.4 31.3 23.5 30.2"
        stroke="var(--bot-gold)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IlmchainAssistant() {
  const { session, activeSchool } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const role = session?.user.role;
  const botName =
    role === "superadmin"
      ? "Mushir"
      : activeSchool?.assistantName?.trim() || "Mushir";

  useEffect(() => {
    if (!role) return;
    setMessages([
      {
        id: "welcome",
        sender: "assistant",
        text: `Hi ${session?.user.name ?? ""}! I'm ${botName}, your ${ROLE_LABELS[role]} Assistant. Ask me to search records or jump straight to any task inside your role.`,
      },
    ]);
  }, [botName, role, session?.user.name]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typing, open]);

  if (!session || !role) return null;

  const quickPrompts = ROLE_QUICK_PROMPTS[role];

  const handleSend = (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || typing) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: query,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setTyping(true);

    const answer = (reply: AssistantReply) => {
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, sender: "assistant", text: reply.text, reply }]);
      setTyping(false);
    };
    if (!isSupabaseConfigured()) {
      window.setTimeout(() => answer(resolveAssistantQuery(role, query, activeSchool)), 320);
      return;
    }
    // Database mode: the server answers from the signed-in user's own records, never from demo data.
    void fetch("/api/mushir", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: query }) })
      .then(async (r) => (r.ok ? ((await r.json()) as { reply?: string }).reply : undefined))
      .catch(() => undefined)
      .then((text) => answer({ text: text ?? "I could not answer just now. Please try again." }));
  };

  const handleReset = () => {
    setTyping(false);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: "assistant",
        text: `Conversation cleared. How can ${botName} help you in your ${ROLE_LABELS[role]} workspace?`,
      },
    ]);
  };

  return (
    <>
      {/* Animated Floating Chatbot Mascot Launcher */}
      {!open ? (
        <div className="fixed bottom-[70px] right-4 z-40 flex items-center gap-2.5 md:bottom-5 md:right-5">
          {/* Sleek Speech Tag */}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-bold text-navy shadow-sg-md transition hover:border-brand hover:text-brand sm:inline-flex"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Ask {botName}</span>
          </button>

          {/* Animated Mascot Chat-Bubble Orb */}
          <button
            type="button"
            id="sg-ai-launcher-btn"
            aria-label={`Open ${botName}`}
            onClick={() => setOpen(true)}
            className="sg-bot-float group relative grid h-14 w-14 place-items-center rounded-[20px] rounded-br-[6px] bg-gradient-to-br from-navy via-navy-2 to-brand text-white shadow-sg-lg ring-2 ring-white transition hover:scale-105"
          >
            <span
              aria-hidden="true"
              className="sg-bot-pulse pointer-events-none absolute inset-0 rounded-[20px] rounded-br-[6px] border-2 border-brand/60"
            />
            <MushirMascot size={34} />
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500"
            />
          </button>
        </div>
      ) : null}

      {/* Slide-Up Role-Scoped Chat Panel */}
      {open ? (
        <aside
          id="sg-ai-panel"
          role="dialog"
          aria-label={`${botName} Role-Scoped AI Assistant`}
          className="sg-bot-pop fixed inset-x-3 bottom-[70px] z-50 flex h-[520px] max-h-[76vh] flex-col overflow-hidden rounded-[var(--card-radius)] border border-line bg-surface shadow-sg-lg md:inset-x-auto md:bottom-5 md:right-5 md:w-[385px]"
        >
          {/* Header with Animated Mascot */}
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-navy to-navy-2 px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl rounded-br-[4px] bg-white/10 ring-1 ring-white/20">
                <MushirMascot size={28} />
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-navy bg-emerald-400" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-display text-[14.5px] font-bold">
                    {botName}
                  </span>
                  <span className="rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    Online
                  </span>
                </div>
                <div className="truncate text-[11px] text-white/75">
                  Scoped to {ROLE_LABELS[role]} Only
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Reset chat"
                onClick={handleReset}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                id="sg-ai-close-btn"
                aria-label="Close assistant"
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto bg-canvas/60 p-3.5"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.sender === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-sg-xs ${
                    m.sender === "user"
                      ? "rounded-br-sm bg-navy text-white"
                      : m.reply?.blocked
                      ? "rounded-bl-sm border border-amber-200 bg-amber-50 text-amber-950"
                      : "rounded-bl-sm border border-line bg-surface text-ink"
                  }`}
                >
                  {m.reply?.blocked ? (
                    <div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-bold text-amber-800">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>Strict Role Scope</span>
                    </div>
                  ) : null}
                  <div>{m.text}</div>

                  {m.reply?.bullets && m.reply.bullets.length > 0 ? (
                    <ul className="mt-2 space-y-1 border-t border-line pt-2 text-[12px] text-ink-2">
                      {m.reply.bullets.map((b) => (
                        <li key={b} className="leading-snug">
                          • {b}
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {m.reply?.links && m.reply.links.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-line pt-2">
                      {m.reply.links.map((lnk) => (
                        <Link
                          key={lnk.href}
                          href={lnk.href}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-soft px-2.5 py-1 text-[11.5px] font-semibold text-brand transition hover:bg-brand hover:text-white"
                        >
                          <span>{lnk.label}</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

            {/* 3-Dot Typing Indicator */}
            {typing ? (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-line bg-surface px-3.5 py-2.5 shadow-sg-xs">
                  <span
                    className="sg-typing-dot h-2 w-2 rounded-full bg-brand"
                    style={{ animationDelay: "0ms" }}
                  />
                  <span
                    className="sg-typing-dot h-2 w-2 rounded-full bg-brand"
                    style={{ animationDelay: "150ms" }}
                  />
                  <span
                    className="sg-typing-dot h-2 w-2 rounded-full bg-brand"
                    style={{ animationDelay: "300ms" }}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Role-Scoped Quick Prompts */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-line bg-surface px-3 py-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handleSend(prompt)}
                className="shrink-0 rounded-full border border-line bg-fill-2 px-2.5 py-1 text-[11.5px] font-medium text-ink-2 transition hover:border-brand hover:bg-brand-soft hover:text-brand"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2 border-t border-line bg-surface p-2.5"
          >
            <input
              id="sg-ai-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask ${botName} (${ROLE_LABELS[role]})…`}
              className="h-9 flex-1 rounded-lg border border-line-2 bg-fill-2 px-3 text-[13px] text-ink focus:border-brand focus:bg-surface focus:outline-none"
            />
            <button
              type="submit"
              id="sg-ai-send-btn"
              aria-label="Send message"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-navy text-white transition hover:bg-navy-2"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </aside>
      ) : null}
    </>
  );
}
