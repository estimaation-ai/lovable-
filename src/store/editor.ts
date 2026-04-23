import { create } from "zustand";
import type { FileEntry, MessageRow } from "@/types";

export type ChatMessage =
  | { id: string; role: "user"; content: string; createdAt: number }
  | {
      id: string;
      role: "assistant";
      createdAt: number;
      planText: string;
      fileEvents: Array<{
        path: string;
        status: "streaming" | "done";
      }>;
      deletedPaths: string[];
      streaming: boolean;
      error?: string;
    };

type State = {
  projectId: string | null;
  messages: ChatMessage[];
  files: Record<string, FileEntry>;
  openTabs: string[];
  activeTab: string | null;
  busy: boolean;
  previewUrl: string | null;
  previewStatus: "idle" | "booting" | "installing" | "running" | "error";
  previewLog: string;
};

type Actions = {
  hydrate: (p: {
    projectId: string;
    messages: MessageRow[];
    files: FileEntry[];
  }) => void;
  addUserMessage: (m: { id: string; content: string; createdAt: number }) => void;
  beginAssistant: (m: { id: string; createdAt: number }) => void;
  appendPlan: (id: string, text: string) => void;
  noteFileStart: (id: string, path: string) => void;
  noteFileEnd: (id: string, path: string, content: string) => void;
  noteDelete: (id: string, path: string) => void;
  finishAssistant: (id: string, error?: string) => void;
  setBusy: (b: boolean) => void;
  openFile: (path: string) => void;
  closeTab: (path: string) => void;
  setActiveTab: (path: string) => void;
  updateFileLocal: (path: string, content: string) => void;
  setPreview: (
    status: State["previewStatus"],
    url?: string | null,
    log?: string,
  ) => void;
  appendPreviewLog: (log: string) => void;
};

export const useEditor = create<State & Actions>((set, get) => ({
  projectId: null,
  messages: [],
  files: {},
  openTabs: [],
  activeTab: null,
  busy: false,
  previewUrl: null,
  previewStatus: "idle",
  previewLog: "",

  hydrate: ({ projectId, messages, files }) => {
    const filesMap: Record<string, FileEntry> = {};
    for (const f of files) filesMap[f.path] = f;
    const converted: ChatMessage[] = messages.map((m) => {
      if (m.role === "user" || m.role === "system") {
        return {
          id: m.id,
          role: "user" as const,
          content: m.content,
          createdAt: m.createdAt,
        };
      }
      const writeOps =
        m.ops?.filter((o) => o.kind === "write") ?? [];
      const deleteOps =
        m.ops?.filter((o) => o.kind === "delete") ?? [];
      // Extract plan from historical content.
      const planMatch = m.content.match(/<plan>([\s\S]*?)<\/plan>/);
      return {
        id: m.id,
        role: "assistant" as const,
        createdAt: m.createdAt,
        planText: planMatch ? planMatch[1].trim() : "",
        fileEvents: writeOps.map((o) => ({
          path: (o as { path: string }).path,
          status: "done" as const,
        })),
        deletedPaths: deleteOps.map((o) => (o as { path: string }).path),
        streaming: false,
      };
    });
    const firstPath = Object.keys(filesMap).sort()[0] ?? null;
    set({
      projectId,
      messages: converted,
      files: filesMap,
      openTabs: firstPath ? [firstPath] : [],
      activeTab: firstPath,
    });
  },

  addUserMessage: ({ id, content, createdAt }) =>
    set((s) => ({
      messages: [...s.messages, { id, role: "user", content, createdAt }],
    })),

  beginAssistant: ({ id, createdAt }) =>
    set((s) => ({
      messages: [
        ...s.messages,
        {
          id,
          role: "assistant",
          createdAt,
          planText: "",
          fileEvents: [],
          deletedPaths: [],
          streaming: true,
        },
      ],
    })),

  appendPlan: (id, text) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === id && m.role === "assistant"
          ? { ...m, planText: m.planText + text }
          : m,
      ),
    })),

  noteFileStart: (id, path) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === id && m.role === "assistant"
          ? {
              ...m,
              fileEvents: m.fileEvents.some((e) => e.path === path)
                ? m.fileEvents
                : [...m.fileEvents, { path, status: "streaming" }],
            }
          : m,
      ),
    })),

  noteFileEnd: (id, path, content) => {
    const now = Date.now();
    set((s) => {
      const files = {
        ...s.files,
        [path]: { path, content, updatedAt: now },
      };
      const openTabs = s.openTabs.includes(path)
        ? s.openTabs
        : [...s.openTabs, path];
      return {
        files,
        openTabs,
        activeTab: s.activeTab ?? path,
        messages: s.messages.map((m) =>
          m.id === id && m.role === "assistant"
            ? {
                ...m,
                fileEvents: m.fileEvents.map((e) =>
                  e.path === path ? { ...e, status: "done" } : e,
                ),
              }
            : m,
        ),
      };
    });
  },

  noteDelete: (id, path) =>
    set((s) => {
      const files = { ...s.files };
      delete files[path];
      const openTabs = s.openTabs.filter((p) => p !== path);
      const activeTab =
        s.activeTab === path ? openTabs[0] ?? null : s.activeTab;
      return {
        files,
        openTabs,
        activeTab,
        messages: s.messages.map((m) =>
          m.id === id && m.role === "assistant"
            ? { ...m, deletedPaths: [...m.deletedPaths, path] }
            : m,
        ),
      };
    }),

  finishAssistant: (id, error) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === id && m.role === "assistant"
          ? { ...m, streaming: false, error }
          : m,
      ),
    })),

  setBusy: (b) => set({ busy: b }),

  openFile: (path) =>
    set((s) => ({
      openTabs: s.openTabs.includes(path) ? s.openTabs : [...s.openTabs, path],
      activeTab: path,
    })),

  closeTab: (path) =>
    set((s) => {
      const openTabs = s.openTabs.filter((p) => p !== path);
      const activeTab =
        s.activeTab === path ? openTabs[openTabs.length - 1] ?? null : s.activeTab;
      return { openTabs, activeTab };
    }),

  setActiveTab: (path) => set({ activeTab: path }),

  updateFileLocal: (path, content) =>
    set((s) => ({
      files: {
        ...s.files,
        [path]: {
          path,
          content,
          updatedAt: Date.now(),
        },
      },
    })),

  setPreview: (status, url, log) =>
    set((s) => ({
      previewStatus: status,
      previewUrl: url ?? (status === "running" ? s.previewUrl : null),
      previewLog: log !== undefined ? log : s.previewLog,
    })),

  appendPreviewLog: (log) =>
    set((s) => ({ previewLog: s.previewLog + log })),
}));

// Helper: reconstruct raw "assistant content" string from a message (used
// when persisting locally for display parity). Currently unused but kept
// for future export.
export function _touch() {
  return useEditor.getState();
}
