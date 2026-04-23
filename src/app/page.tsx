import Link from "next/link";
import { listProjects } from "@/lib/projects";
import { formatRelative } from "@/lib/utils";
import { CreateProjectForm } from "@/components/CreateProjectForm";
import { Sparkles, FolderOpen } from "lucide-react";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Home() {
  const projects = listProjects();

  return (
    <main className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-6 py-4">
          <Sparkles size={20} className="text-accent" />
          <h1 className="text-lg font-semibold tracking-tight">Lovable Core</h1>
          <span className="ml-2 rounded-full border border-border bg-panel px-2 py-0.5 text-xs text-muted">
            core engine
          </span>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-6 pb-24 pt-16">
        <h2 className="text-4xl font-semibold tracking-tight">
          Build apps from a prompt
        </h2>
        <p className="mt-3 max-w-xl text-muted">
          Describe what you want to build. The engine generates the code, runs
          it in a live sandbox, and you can iterate via chat.
        </p>

        <div className="mt-8">
          <CreateProjectForm />
        </div>

        <div className="mt-16">
          <div className="mb-3 flex items-center gap-2 text-sm text-muted">
            <FolderOpen size={14} />
            Recent projects
          </div>
          {projects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted">
              No projects yet — start with a prompt above.
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-panel">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/p/${p.id}`}
                    className="flex items-center justify-between px-4 py-3 text-sm transition hover:bg-[#1a1a25]"
                  >
                    <div>
                      <div className="font-medium">{p.name}</div>
                      {p.description ? (
                        <div className="mt-0.5 text-xs text-muted">
                          {p.description}
                        </div>
                      ) : null}
                    </div>
                    <div className="text-xs text-muted">
                      {formatRelative(p.updatedAt)}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
