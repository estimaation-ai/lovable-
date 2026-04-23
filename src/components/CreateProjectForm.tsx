"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2, ArrowRight } from "lucide-react";

export function CreateProjectForm() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [isPending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const submit = () => {
    if (!prompt.trim()) return;
    setErr(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/projects", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: prompt.slice(0, 60),
            description: prompt,
          }),
        });
        if (!res.ok) throw new Error("Failed to create project");
        const { project } = await res.json();
        // Pass the initial prompt as a query param so the project page
        // kicks off the first generation automatically.
        router.push(
          `/p/${project.id}?prompt=${encodeURIComponent(prompt)}`,
        );
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Something went wrong");
      }
    });
  };

  return (
    <div>
      <div className="flex items-start gap-2 rounded-2xl border border-border bg-panel p-3 shadow-xl shadow-black/20">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              submit();
            }
          }}
          rows={3}
          placeholder="Build a todo list app with dark mode…"
          className="min-h-[80px] flex-1 resize-none bg-transparent p-2 text-base outline-none placeholder:text-muted"
        />
        <button
          onClick={submit}
          disabled={isPending || !prompt.trim()}
          className="flex h-10 items-center gap-2 rounded-lg bg-accent px-3 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <ArrowRight size={16} />
          )}
          Build
        </button>
      </div>
      {err ? (
        <div className="mt-2 text-sm text-red-400">{err}</div>
      ) : (
        <div className="mt-2 text-xs text-muted">
          Tip: press ⌘/Ctrl + Enter to submit.
        </div>
      )}
    </div>
  );
}
