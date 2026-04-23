"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import type { FileEntry, MessageRow, ProjectSummary } from "@/types";
import { useEditor } from "@/store/editor";
import { ChatPane } from "./chat/ChatPane";
import { EditorPane } from "./editor/EditorPane";
import { PreviewPane } from "./preview/PreviewPane";
import { sendPrompt } from "./chat/sendPrompt";

export function Workspace({
  project,
  initialMessages,
  initialFiles,
}: {
  project: ProjectSummary;
  initialMessages: MessageRow[];
  initialFiles: FileEntry[];
}) {
  const hydrate = useEditor((s) => s.hydrate);
  const messages = useEditor((s) => s.messages);
  const busy = useEditor((s) => s.busy);
  const searchParams = useSearchParams();

  const didAutoStart = useRef(false);

  useEffect(() => {
    hydrate({
      projectId: project.id,
      messages: initialMessages,
      files: initialFiles,
    });
  }, [hydrate, project.id, initialMessages, initialFiles]);

  useEffect(() => {
    if (didAutoStart.current) return;
    const promptParam = searchParams.get("prompt");
    if (!promptParam) return;
    if (messages.length > 0) return;
    if (busy) return;
    didAutoStart.current = true;
    void sendPrompt({ projectId: project.id, prompt: promptParam });
    // Clean the URL so reloads don't re-trigger.
    const url = new URL(window.location.href);
    url.searchParams.delete("prompt");
    window.history.replaceState({}, "", url.toString());
  }, [searchParams, messages.length, busy, project.id]);

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-3 border-b border-border px-4 py-2 text-sm">
        <Link
          href="/"
          className="flex items-center gap-1 text-muted transition hover:text-fg"
        >
          <ArrowLeft size={14} /> Back
        </Link>
        <span className="text-border">/</span>
        <Sparkles size={14} className="text-accent" />
        <span className="font-medium">{project.name}</span>
        <span className="ml-auto text-xs text-muted">
          {project.template}
        </span>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(320px,380px)_minmax(320px,1fr)_minmax(320px,1fr)]">
        <ChatPane projectId={project.id} />
        <EditorPane />
        <PreviewPane />
      </div>
    </div>
  );
}
