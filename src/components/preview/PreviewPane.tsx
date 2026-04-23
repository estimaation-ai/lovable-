"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, Globe, AlertTriangle } from "lucide-react";
import { useEditor } from "@/store/editor";
import { WebContainerHost } from "./WebContainerHost";

export function PreviewPane() {
  const previewStatus = useEditor((s) => s.previewStatus);
  const previewUrl = useEditor((s) => s.previewUrl);
  const previewLog = useEditor((s) => s.previewLog);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [showLogs, setShowLogs] = useState(false);
  const [isolated, setIsolated] = useState<boolean | null>(null);

  useEffect(() => {
    setIsolated(
      typeof window !== "undefined" ? window.crossOriginIsolated : null,
    );
  }, []);

  return (
    <section className="flex min-h-0 min-w-0 flex-col bg-panel">
      <div className="flex h-9 items-center gap-2 border-b border-border px-3 text-xs">
        <Globe size={12} className="text-muted" />
        <span className="text-muted">Preview</span>
        <StatusBadge />
        <button
          onClick={() => iframeRef.current?.contentWindow?.location.reload()}
          title="Reload preview"
          className="ml-auto rounded p-1 text-muted transition hover:bg-[#1a1a25] hover:text-fg"
        >
          <RefreshCw size={12} />
        </button>
        <button
          onClick={() => setShowLogs((s) => !s)}
          className="rounded px-1.5 py-0.5 text-[10px] text-muted transition hover:bg-[#1a1a25] hover:text-fg"
        >
          {showLogs ? "Hide logs" : "Logs"}
        </button>
      </div>
      <div className="relative min-h-0 flex-1 bg-[#0d0d14]">
        {isolated === false ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted">
            <AlertTriangle size={20} className="text-yellow-400" />
            <div>
              This page is not cross-origin isolated, so the in-browser
              WebContainer runtime can&apos;t boot. Make sure the app is
              served with{" "}
              <code className="rounded bg-[#1a1a25] px-1">COOP/COEP</code>{" "}
              headers (already configured in{" "}
              <code className="rounded bg-[#1a1a25] px-1">next.config.mjs</code>).
            </div>
          </div>
        ) : previewUrl ? (
          <iframe
            ref={iframeRef}
            src={previewUrl}
            title="Preview"
            className="h-full w-full bg-white"
            sandbox="allow-forms allow-modals allow-pointer-lock allow-popups allow-presentation allow-same-origin allow-scripts"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted">
            {previewStatus === "idle"
              ? "Waiting for first generation…"
              : "Booting sandbox…"}
          </div>
        )}
        {showLogs ? (
          <div className="pointer-events-auto absolute inset-x-0 bottom-0 max-h-[45%] overflow-auto border-t border-border bg-[#0b0b0f]/95 px-3 py-2 font-mono text-[11px] text-fg/80">
            <pre className="whitespace-pre-wrap">{previewLog || "(no output yet)"}</pre>
          </div>
        ) : null}
      </div>
      <WebContainerHost />
    </section>
  );
}

function StatusBadge() {
  const status = useEditor((s) => s.previewStatus);
  const label: Record<string, string> = {
    idle: "idle",
    booting: "booting",
    installing: "installing",
    running: "running",
    error: "error",
  };
  const color: Record<string, string> = {
    idle: "bg-[#1a1a25] text-muted",
    booting: "bg-yellow-500/10 text-yellow-300",
    installing: "bg-yellow-500/10 text-yellow-300",
    running: "bg-emerald-500/10 text-emerald-300",
    error: "bg-red-500/10 text-red-300",
  };
  const showSpin = status === "booting" || status === "installing";
  return (
    <span
      className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${color[status]}`}
    >
      {showSpin ? <Loader2 size={10} className="animate-spin" /> : null}
      {label[status]}
    </span>
  );
}
