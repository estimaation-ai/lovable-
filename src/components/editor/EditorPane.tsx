"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { FileTree } from "./FileTree";
import { useEditor } from "@/store/editor";
import { X } from "lucide-react";

const MonacoEditor = dynamic(
  () => import("@monaco-editor/react").then((m) => m.default),
  { ssr: false },
);

function languageFromPath(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "ts":
    case "tsx":
      return "typescript";
    case "js":
    case "jsx":
    case "mjs":
    case "cjs":
      return "javascript";
    case "css":
      return "css";
    case "scss":
      return "scss";
    case "html":
      return "html";
    case "json":
      return "json";
    case "md":
    case "mdx":
      return "markdown";
    case "yml":
    case "yaml":
      return "yaml";
    default:
      return "plaintext";
  }
}

export function EditorPane() {
  const files = useEditor((s) => s.files);
  const openTabs = useEditor((s) => s.openTabs);
  const activeTab = useEditor((s) => s.activeTab);
  const setActiveTab = useEditor((s) => s.setActiveTab);
  const closeTab = useEditor((s) => s.closeTab);
  const updateFileLocal = useEditor((s) => s.updateFileLocal);
  const projectId = useEditor((s) => s.projectId);

  const current = activeTab ? files[activeTab] : null;
  const fileList = useMemo(
    () => Object.values(files).sort((a, b) => a.path.localeCompare(b.path)),
    [files],
  );

  const save = async (path: string, content: string) => {
    if (!projectId) return;
    await fetch(`/api/projects/${projectId}/files`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path, content }),
    }).catch(() => {});
  };

  return (
    <section className="flex min-h-0 min-w-0 border-r border-border bg-panel">
      <FileTree files={fileList} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex h-9 items-center gap-1 overflow-x-auto border-b border-border bg-[#0d0d14] px-1 text-xs">
          {openTabs.length === 0 ? (
            <div className="px-2 text-muted">No file open</div>
          ) : (
            openTabs.map((path) => (
              <div
                key={path}
                className={`group flex h-7 cursor-pointer items-center gap-1 rounded px-2 font-mono transition ${
                  path === activeTab
                    ? "bg-panel text-fg"
                    : "text-muted hover:text-fg"
                }`}
                onClick={() => setActiveTab(path)}
              >
                <span>{path.split("/").pop()}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(path);
                  }}
                  className="rounded p-0.5 opacity-0 transition hover:bg-[#1a1a25] group-hover:opacity-100"
                >
                  <X size={10} />
                </button>
              </div>
            ))
          )}
        </div>
        <div className="min-h-0 flex-1">
          {current ? (
            <MonacoEditor
              key={current.path}
              height="100%"
              theme="vs-dark"
              language={languageFromPath(current.path)}
              value={current.content}
              onChange={(val) => {
                const v = val ?? "";
                updateFileLocal(current.path, v);
                // Debounced save - simple implementation via timeout on each call
                queueSave(current.path, v, save);
              }}
              options={{
                fontSize: 13,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                wordWrap: "on",
                tabSize: 2,
              }}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted">
              Select a file from the tree to start editing.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
function queueSave(
  path: string,
  content: string,
  fn: (p: string, c: string) => void,
) {
  const existing = saveTimers.get(path);
  if (existing) clearTimeout(existing);
  saveTimers.set(
    path,
    setTimeout(() => {
      fn(path, content);
      saveTimers.delete(path);
    }, 600),
  );
}
