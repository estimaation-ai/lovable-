import { NextResponse } from "next/server";
import { deleteProject, getProject, listFiles, listMessages } from "@/lib/projects";
import type { FileOp } from "@/lib/llm/parse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } },
) {
  const project = getProject(params.id);
  if (!project) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const rawMessages = listMessages(params.id);
  const parsedMessages = rawMessages.map((m) => ({
    ...m,
    ops: m.ops ? (JSON.parse(m.ops) as FileOp[]) : null,
  }));
  const fileEntries = listFiles(params.id).map((f) => ({
    path: f.path,
    content: f.content,
    updatedAt: f.updatedAt,
  }));
  return NextResponse.json({
    project,
    messages: parsedMessages,
    files: fileEntries,
  });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } },
) {
  const project = getProject(params.id);
  if (!project) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  deleteProject(params.id);
  return NextResponse.json({ ok: true });
}
