# Lovable Core

An open-source **core engine** for AI-powered app and website generators, in the spirit of [Lovable](https://lovable.dev), [Bolt.new](https://bolt.new), and [v0](https://v0.dev).

You give it a natural-language prompt. It generates a complete, runnable web app; you see the code AND a live preview side-by-side; you chat with it to iterate.

This is intentionally a **compact, hackable reference implementation** that you can fork into your own product.

---

## Architecture

```
┌──────────── Browser ────────────┐   ┌──── Next.js (server) ────┐
│                                 │   │                          │
│  Chat  │  Code Editor  │ Preview│   │  /api/projects           │
│  (SSE) │   (Monaco)    │ (iframe│◀──┤  /api/projects/:id       │
│        │               │        │   │  /api/projects/:id/chat  │  ── SSE ──▶  Anthropic Claude
│        │               │        │   │  /api/projects/:id/files │
│                                 │   │                          │
│  WebContainer in-browser        │   │  SQLite (Drizzle ORM)    │
│  sandbox runs the generated app │   │  projects / messages /   │
│                                 │   │  files                   │
└─────────────────────────────────┘   └──────────────────────────┘
```

### Key pieces

| Path                                     | Purpose                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `src/lib/llm/prompts.ts`                 | System prompt + structured output format the LLM emits.                                   |
| `src/lib/llm/parse.ts`                   | Incremental streaming parser for `<plan>` / `<file>` / `<delete>` / `<done>` tags.        |
| `src/lib/llm/anthropic.ts`               | Thin wrapper around the Anthropic SDK.                                                    |
| `src/app/api/projects/[id]/chat/route.ts`| SSE endpoint: streams Anthropic deltas through the parser, persists ops, applies them.    |
| `src/lib/db/`                            | SQLite (better-sqlite3 + Drizzle) — tables for `projects`, `messages`, `files`.           |
| `src/lib/projects.ts`                    | CRUD helpers for projects / messages / the virtual filesystem.                            |
| `src/lib/templates.ts`                   | Starter template (Vite + React) seeded into every new project so the preview boots fast.  |
| `src/components/chat/`                   | Chat pane: streaming user/assistant messages, per-file progress indicators.               |
| `src/components/editor/`                 | File tree + tabs + Monaco editor.                                                         |
| `src/components/preview/WebContainerHost`| Boots `@webcontainer/api`, mounts files, runs `npm install` + `npm run dev`, syncs edits. |
| `src/store/editor.ts`                    | Zustand store that the three panes share.                                                 |

---

## Getting started

### Requirements

- Node.js 20+ (tested on 22)
- An Anthropic API key

### Install and run

```bash
npm install
cp .env.example .env.local
# edit .env.local and set ANTHROPIC_API_KEY=...
npm run dev
```

Open http://localhost:3000.

> **Note:** WebContainers require the page to be **cross-origin isolated**, which needs `COOP`/`COEP` headers. Those are already set in `next.config.mjs`. If you put this behind a proxy, make sure those headers are preserved.

### Environment variables

| Variable              | Default                            | Purpose                                              |
| --------------------- | ---------------------------------- | ---------------------------------------------------- |
| `ANTHROPIC_API_KEY`   | —                                  | Required. Your Anthropic Claude API key.             |
| `ANTHROPIC_MODEL`     | `claude-sonnet-4-5-20250929`       | Override the model.                                  |
| `DATABASE_PATH`       | `./data/lovable.db`                | Path to the SQLite file (parent dir is auto-created).|

---

## How generation works

1. User types a prompt ("build a todo app with dark mode").
2. The browser POSTs to `/api/projects/:id/chat`.
3. The server loads prior messages + the current file snapshot, streams Claude via the Anthropic SDK.
4. Claude emits a structured response:

   ```
   <plan>
   Building a todo list with localStorage persistence and a dark/light toggle.
   </plan>

   <file path="src/App.jsx">
   …full file contents…
   </file>

   <file path="src/index.css">
   …
   </file>

   <done />
   ```

5. The streaming parser emits events as tokens arrive: `plan_delta`, `file_start`, `file_delta`, `file_end`, `file_delete`, `done`.
6. The server forwards those events to the client as SSE.
7. As each `file_end` lands, the store updates, the editor opens/refreshes the tab, and the `WebContainerHost` writes the file into the in-browser sandbox — so the preview hot-reloads live.
8. After the stream ends, the full file ops list is persisted on the message row so reloads reproduce the exact state.

## How iteration works

On follow-up turns the server re-sends the CURRENT project snapshot (as `<current_file path="…">…</current_file>` blocks) plus the full chat history. The system prompt tells Claude to emit only the files it needs to change; unchanged files are left alone.

---

## Roadmap

The scope of this repo is the **core engine** — everything above. These are sensible next steps that were intentionally left out of v1:

- Project export / download as zip, or one-click GitHub push.
- Auth + multi-user projects (NextAuth + Postgres).
- Server-side sandboxes (E2B, Fly Machines) for non-browser runtimes (Python, Go, Node servers, Postgres, etc.).
- Multiple templates (Next.js, plain HTML/CSS/JS, Svelte, Astro).
- Inline diff view showing exactly what the LLM changed per turn.
- Image input (sketch → UI).
- "Deploy" button (Vercel / Netlify / Cloudflare Pages API).
- Model picker (OpenAI, Gemini, local models via OpenAI-compatible endpoints).

---

## License

MIT.
