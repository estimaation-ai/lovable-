"use client";

import { useEffect, useRef } from "react";
import { useEditor } from "@/store/editor";
import type { FileEntry } from "@/types";
import type { FileSystemTree, WebContainer } from "@webcontainer/api";

/**
 * Singleton WebContainer host. Boots the sandbox lazily when files first
 * appear for the project, mounts them, runs `npm install` and `npm run dev`,
 * and streams file updates from the store into the sandbox as the LLM
 * generates them.
 *
 * The WebContainer runtime can only be booted once per page session. If the
 * user switches projects without a full reload, we tear down the dev server
 * and re-mount, but we do NOT re-call boot().
 */
export function WebContainerHost() {
  const bootedRef = useRef<WebContainer | null>(null);
  const mountedProjectRef = useRef<string | null>(null);
  const snapshotRef = useRef<Record<string, string>>({});
  const runningRef = useRef<boolean>(false);
  const devProcessRef = useRef<{ kill: () => void } | null>(null);

  useEffect(() => {
    let cancelled = false;

    const boot = async (filesSnapshot: Record<string, FileEntry>, projectId: string) => {
      if (typeof window === "undefined") return;
      if (!window.crossOriginIsolated) {
        useEditor
          .getState()
          .setPreview(
            "error",
            null,
            "WebContainer cannot boot: page is not cross-origin isolated.\n",
          );
        return;
      }

      try {
        useEditor.getState().setPreview("booting", null, "");

        let container = bootedRef.current;
        if (!container) {
          const { WebContainer: WC } = await import("@webcontainer/api");
          container = await WC.boot({ coep: "require-corp" });
          if (cancelled) return;
          bootedRef.current = container;
        }

        mountedProjectRef.current = projectId;
        snapshotRef.current = {};
        for (const [path, f] of Object.entries(filesSnapshot)) {
          snapshotRef.current[path] = f.content;
        }
        const tree = buildTree(snapshotRef.current);
        await container.mount(tree);

        useEditor
          .getState()
          .setPreview("installing", null, "Installing dependencies…\n");

        const install = await container.spawn("npm", [
          "install",
          "--no-audit",
          "--no-fund",
        ]);
        install.output.pipeTo(
          new WritableStream({
            write: (data) => useEditor.getState().appendPreviewLog(data),
          }),
        );
        const code = await install.exit;
        if (code !== 0) {
          useEditor
            .getState()
            .setPreview("error", null, undefined);
          useEditor
            .getState()
            .appendPreviewLog(`\nnpm install failed with code ${code}\n`);
          return;
        }

        container.on("server-ready", (_port, url) => {
          useEditor.getState().setPreview("running", url);
        });

        useEditor.getState().appendPreviewLog("\nStarting dev server…\n");
        const dev = await container.spawn("npm", ["run", "dev"]);
        devProcessRef.current = dev;
        dev.output.pipeTo(
          new WritableStream({
            write: (data) => useEditor.getState().appendPreviewLog(data),
          }),
        );
        runningRef.current = true;
      } catch (err) {
        useEditor.getState().setPreview("error", null);
        useEditor
          .getState()
          .appendPreviewLog(
            `\nWebContainer error: ${err instanceof Error ? err.message : String(err)}\n`,
          );
      }
    };

    const sync = async (files: Record<string, FileEntry>) => {
      const container = bootedRef.current;
      if (!container) return;
      const prev = snapshotRef.current;
      const next: Record<string, string> = {};
      for (const [path, f] of Object.entries(files)) {
        next[path] = f.content;
      }

      // Writes (new or changed files).
      for (const [path, content] of Object.entries(next)) {
        if (prev[path] !== content) {
          await ensureWriteFile(container, path, content);
        }
      }
      // Deletions.
      for (const path of Object.keys(prev)) {
        if (!(path in next)) {
          await container.fs.rm(path, { force: true }).catch(() => {});
        }
      }
      // If package.json changed, re-run install so new deps are available.
      if (prev["package.json"] !== next["package.json"] && runningRef.current) {
        useEditor
          .getState()
          .appendPreviewLog("\npackage.json changed — reinstalling…\n");
        const install = await container.spawn("npm", [
          "install",
          "--no-audit",
          "--no-fund",
        ]);
        install.output.pipeTo(
          new WritableStream({
            write: (d) => useEditor.getState().appendPreviewLog(d),
          }),
        );
        await install.exit;
      }

      snapshotRef.current = next;
    };

    const unsub = useEditor.subscribe((state, prevState) => {
      if (!state.projectId) return;
      if (Object.keys(state.files).length === 0) return;
      const justHydrated =
        !bootedRef.current && mountedProjectRef.current === null;
      const filesChanged = state.files !== prevState.files;
      if (justHydrated) {
        void boot(state.files, state.projectId);
      } else if (filesChanged && bootedRef.current) {
        void sync(state.files);
      }
    });

    // If the store already has files when we mount (hydration fired before
    // this effect), kick off the boot immediately.
    const cur = useEditor.getState();
    if (cur.projectId && Object.keys(cur.files).length > 0 && !bootedRef.current) {
      void boot(cur.files, cur.projectId);
    }

    return () => {
      cancelled = true;
      unsub();
      try {
        devProcessRef.current?.kill();
      } catch {
        // ignore
      }
    };
  }, []);

  return null;
}

async function ensureWriteFile(
  container: WebContainer,
  path: string,
  content: string,
) {
  const parts = path.split("/").slice(0, -1);
  let acc = "";
  for (const p of parts) {
    acc = acc ? `${acc}/${p}` : p;
    await container.fs.mkdir(acc, { recursive: true }).catch(() => {});
  }
  await container.fs.writeFile(path, content);
}

function buildTree(files: Record<string, string>): FileSystemTree {
  const root: FileSystemTree = {};
  for (const [path, content] of Object.entries(files)) {
    const parts = path.split("/");
    let cursor: FileSystemTree = root;
    for (let i = 0; i < parts.length; i++) {
      const name = parts[i];
      const isLeaf = i === parts.length - 1;
      if (isLeaf) {
        cursor[name] = { file: { contents: content } };
      } else {
        if (!cursor[name]) cursor[name] = { directory: {} };
        const dir = cursor[name] as { directory: FileSystemTree };
        cursor = dir.directory;
      }
    }
  }
  return root;
}
