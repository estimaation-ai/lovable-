import { db } from "./db";
import { projects, messages, files } from "./db/schema";
import { and, desc, eq } from "drizzle-orm";
import { newId } from "./id";
import { TEMPLATES, type TemplateKey } from "./templates";
import type { FileOp } from "./llm/parse";

export function listProjects() {
  return db.select().from(projects).orderBy(desc(projects.updatedAt)).all();
}

export function getProject(id: string) {
  return db.select().from(projects).where(eq(projects.id, id)).get();
}

export function createProject(input: {
  name: string;
  description?: string;
  template?: TemplateKey;
}) {
  const now = Date.now();
  const id = newId();
  const template: TemplateKey = input.template ?? "vite-react";
  db.insert(projects)
    .values({
      id,
      name: input.name || "Untitled project",
      description: input.description ?? "",
      template,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  // Seed template files
  const seed = TEMPLATES[template];
  for (const f of seed) {
    db.insert(files)
      .values({
        projectId: id,
        path: f.path,
        content: f.content,
        updatedAt: now,
      })
      .run();
  }
  return getProject(id)!;
}

export function deleteProject(id: string) {
  db.delete(projects).where(eq(projects.id, id)).run();
}

export function listFiles(projectId: string) {
  return db
    .select()
    .from(files)
    .where(eq(files.projectId, projectId))
    .all();
}

export function getFile(projectId: string, path: string) {
  return db
    .select()
    .from(files)
    .where(and(eq(files.projectId, projectId), eq(files.path, path)))
    .get();
}

export function writeFile(projectId: string, path: string, content: string) {
  const now = Date.now();
  const existing = getFile(projectId, path);
  if (existing) {
    db.update(files)
      .set({ content, updatedAt: now })
      .where(and(eq(files.projectId, projectId), eq(files.path, path)))
      .run();
  } else {
    db.insert(files)
      .values({ projectId, path, content, updatedAt: now })
      .run();
  }
  touchProject(projectId);
}

export function removeFile(projectId: string, path: string) {
  db.delete(files)
    .where(and(eq(files.projectId, projectId), eq(files.path, path)))
    .run();
  touchProject(projectId);
}

export function applyOps(projectId: string, ops: FileOp[]) {
  for (const op of ops) {
    if (op.kind === "write") writeFile(projectId, op.path, op.content);
    else if (op.kind === "delete") removeFile(projectId, op.path);
  }
}

export function touchProject(projectId: string) {
  db.update(projects)
    .set({ updatedAt: Date.now() })
    .where(eq(projects.id, projectId))
    .run();
}

export function listMessages(projectId: string) {
  return db
    .select()
    .from(messages)
    .where(eq(messages.projectId, projectId))
    .orderBy(messages.createdAt)
    .all();
}

export function addMessage(input: {
  projectId: string;
  role: "user" | "assistant" | "system";
  content: string;
  ops?: FileOp[];
}) {
  const id = newId();
  const now = Date.now();
  db.insert(messages)
    .values({
      id,
      projectId: input.projectId,
      role: input.role,
      content: input.content,
      ops: input.ops ? JSON.stringify(input.ops) : null,
      createdAt: now,
    })
    .run();
  touchProject(input.projectId);
  return { id, createdAt: now };
}
