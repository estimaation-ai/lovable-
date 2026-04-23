import { NextResponse } from "next/server";
import { getProject, listFiles, writeFile } from "@/lib/projects";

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
  const entries = listFiles(params.id).map((f) => ({
    path: f.path,
    content: f.content,
    updatedAt: f.updatedAt,
  }));
  return NextResponse.json({ files: entries });
}

/**
 * Save an individual file (used by the in-app Monaco editor).
 */
export async function PUT(
  req: Request,
  { params }: { params: { id: string } },
) {
  const project = getProject(params.id);
  if (!project) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  if (
    !body ||
    typeof body.path !== "string" ||
    typeof body.content !== "string"
  ) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  writeFile(params.id, body.path, body.content);
  return NextResponse.json({ ok: true });
}
