import { NextResponse } from "next/server";
import { createProject, listProjects } from "@/lib/projects";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ projects: listProjects() });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name : "Untitled project";
  const description =
    typeof body.description === "string" ? body.description : "";
  const project = createProject({ name, description });
  return NextResponse.json({ project }, { status: 201 });
}
