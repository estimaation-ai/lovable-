"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
} from "lucide-react";
import { useEditor } from "@/store/editor";
import type { FileEntry } from "@/types";

type Node =
  | { kind: "dir"; name: string; path: string; children: Node[] }
  | { kind: "file"; name: string; path: string };

type DirNode = Extract<Node, { kind: "dir" }>;

function buildTree(files: FileEntry[]): Node {
  const root: DirNode = { kind: "dir", name: "", path: "", children: [] };
  for (const f of files) {
    const parts = f.path.split("/");
    let cursor: DirNode = root;
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i];
      const fullPath = parts.slice(0, i + 1).join("/");
      const isLeaf = i === parts.length - 1;
      const existing = cursor.children.find((c) => c.name === name);
      if (isLeaf) {
        if (!existing) {
          cursor.children.push({ kind: "file", name, path: fullPath });
        }
        break;
      }
      if (existing && existing.kind === "dir") {
        cursor = existing;
      } else {
        const dir: DirNode = {
          kind: "dir",
          name,
          path: fullPath,
          children: [],
        };
        cursor.children.push(dir);
        cursor = dir;
      }
    }
  }
  // Sort: folders before files, both alphabetical.
  const sortNode = (n: Node) => {
    if (n.kind !== "dir") return;
    n.children.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "dir" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const c of n.children) sortNode(c);
  };
  sortNode(root);
  return root;
}

function NodeRow({ node, depth }: { node: Node; depth: number }) {
  const openFile = useEditor((s) => s.openFile);
  const activeTab = useEditor((s) => s.activeTab);
  const [open, setOpen] = useState(depth < 2);
  const indent = { paddingLeft: 6 + depth * 12 };

  if (node.kind === "file") {
    const isActive = activeTab === node.path;
    return (
      <button
        onClick={() => openFile(node.path)}
        style={indent}
        className={`flex w-full items-center gap-1.5 truncate px-1.5 py-1 text-left text-xs transition ${
          isActive ? "bg-[#1a1a25] text-fg" : "text-fg/80 hover:bg-[#15151e]"
        }`}
      >
        <FileCode2 size={12} className="shrink-0 text-muted" />
        <span className="truncate font-mono">{node.name}</span>
      </button>
    );
  }

  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        style={indent}
        className="flex w-full items-center gap-1.5 truncate px-1.5 py-1 text-left text-xs text-fg/90 transition hover:bg-[#15151e]"
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {open ? (
          <FolderOpen size={12} className="text-muted" />
        ) : (
          <Folder size={12} className="text-muted" />
        )}
        <span className="truncate">{node.name || "/"}</span>
      </button>
      {open ? (
        <div>
          {node.children.map((c) => (
            <NodeRow key={c.path} node={c} depth={depth + 1} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function FileTree({ files }: { files: FileEntry[] }) {
  const tree = useMemo(() => buildTree(files), [files]);
  return (
    <div className="flex w-56 shrink-0 flex-col border-r border-border bg-[#0d0d14]">
      <div className="flex h-9 items-center px-3 text-xs uppercase tracking-wide text-muted">
        Files
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-1">
        {tree.kind === "dir"
          ? tree.children.map((c) => (
              <NodeRow key={c.path} node={c} depth={0} />
            ))
          : null}
      </div>
    </div>
  );
}
