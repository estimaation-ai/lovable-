"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, ArrowRight, CheckCircle2, FileCode2, Trash2 } from "lucide-react";
import { useEditor } from "@/store/editor";
import { sendPrompt } from "./sendPrompt";

export function ChatPane({ projectId }: { projectId: string }) {
  const messages = useEditor((s) => s.messages);
  const busy = useEditor((s) => s.busy);
  const openFile = useEditor((s) => s.openFile);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const submit = () => {
    const p = input.trim();
    if (!p || busy) return;
    setInput("");
    void sendPrompt({ projectId, prompt: p });
  };

  return (
    <aside className="flex min-h-0 min-w-0 flex-col border-r border-border bg-panel">
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4"
      >
        {messages.length === 0 && !busy ? (
          <div className="pt-8 text-center text-sm text-muted">
            Describe what you want to build or change.
          </div>
        ) : null}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-accent/20 px-3 py-2 text-sm">
                {m.content}
              </div>
            </div>
          ) : (
            <div key={m.id} className="space-y-2">
              <div className="flex items-start gap-2">
                <div className="mt-1 h-2 w-2 rounded-full bg-accent" />
                <div className="min-w-0 flex-1 space-y-2 text-sm">
                  {m.planText ? (
                    <p className="whitespace-pre-wrap text-fg/90">
                      {m.planText}
                      {m.streaming && !m.fileEvents.length ? (
                        <span className="ml-0.5 inline-block h-3 w-1 animate-pulse bg-fg/60 align-middle" />
                      ) : null}
                    </p>
                  ) : m.streaming ? (
                    <div className="flex items-center gap-2 text-muted">
                      <Loader2 size={14} className="animate-spin" />
                      Thinking…
                    </div>
                  ) : null}

                  {(m.fileEvents.length > 0 || m.deletedPaths.length > 0) && (
                    <ul className="space-y-1 rounded-lg border border-border bg-[#0d0d14] p-2">
                      {m.fileEvents.map((e) => (
                        <li
                          key={`w-${e.path}`}
                          className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[#1a1a25]"
                          onClick={() => openFile(e.path)}
                        >
                          {e.status === "streaming" ? (
                            <Loader2 size={12} className="animate-spin text-muted" />
                          ) : (
                            <CheckCircle2 size={12} className="text-emerald-400" />
                          )}
                          <FileCode2 size={12} className="text-muted" />
                          <span className="truncate font-mono">{e.path}</span>
                        </li>
                      ))}
                      {m.deletedPaths.map((p) => (
                        <li
                          key={`d-${p}`}
                          className="flex items-center gap-2 rounded px-1.5 py-1 text-xs"
                        >
                          <Trash2 size={12} className="text-red-400" />
                          <span className="truncate font-mono line-through opacity-70">
                            {p}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {m.error ? (
                    <div className="rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                      {m.error}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ),
        )}
      </div>

      <div className="border-t border-border p-3">
        <div className="flex items-end gap-2 rounded-xl border border-border bg-[#0d0d14] p-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={2}
            placeholder={busy ? "Generating…" : "Iterate on your app…"}
            disabled={busy}
            className="min-h-[40px] flex-1 resize-none bg-transparent p-1 text-sm outline-none placeholder:text-muted"
          />
          <button
            onClick={submit}
            disabled={busy || !input.trim()}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <ArrowRight size={14} />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
