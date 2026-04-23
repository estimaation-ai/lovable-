import type { FileOp } from "@/lib/llm/parse";

export type ProjectSummary = {
  id: string;
  name: string;
  description: string;
  template: string;
  createdAt: number;
  updatedAt: number;
};

export type MessageRow = {
  id: string;
  projectId: string;
  role: "user" | "assistant" | "system";
  content: string;
  ops: FileOp[] | null;
  createdAt: number;
};

export type FileEntry = {
  path: string;
  content: string;
  updatedAt: number;
};
