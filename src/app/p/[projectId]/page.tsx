import { notFound } from "next/navigation";
import { getProject, listFiles, listMessages } from "@/lib/projects";
import type { FileOp } from "@/lib/llm/parse";
import { Workspace } from "@/components/Workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function ProjectPage({
  params,
}: {
  params: { projectId: string };
}) {
  const project = getProject(params.projectId);
  if (!project) notFound();

  const messages = listMessages(params.projectId).map((m) => ({
    ...m,
    ops: m.ops ? (JSON.parse(m.ops) as FileOp[]) : null,
  }));
  const files = listFiles(params.projectId).map((f) => ({
    path: f.path,
    content: f.content,
    updatedAt: f.updatedAt,
  }));

  return (
    <Workspace project={project} initialMessages={messages} initialFiles={files} />
  );
}
