/**
 * Streaming parser for the assistant's structured output.
 *
 * Grammar (see src/lib/llm/prompts.ts for the full spec):
 *   <plan>...</plan>
 *   <file path="...">...</file>
 *   <delete path="..." />
 *   <done />
 *
 * The parser accepts token-by-token input and emits events so the UI can
 * stream the plan text and file contents as they arrive.
 */

export type FileOp =
  | { kind: "write"; path: string; content: string }
  | { kind: "delete"; path: string };

export type ParseEvent =
  | { type: "plan_delta"; text: string }
  | { type: "plan_end" }
  | { type: "file_start"; path: string }
  | { type: "file_delta"; path: string; text: string }
  | { type: "file_end"; path: string; content: string }
  | { type: "delete"; path: string }
  | { type: "done" };

type Mode =
  | { kind: "outside" }
  | { kind: "plan"; buf: string }
  | { kind: "file"; path: string; buf: string };

const PLAN_OPEN = "<plan>";
const PLAN_CLOSE = "</plan>";
const FILE_CLOSE = "</file>";
const DONE_TAG = /<done\s*\/?>/;
const DELETE_TAG = /<delete\s+path="([^"]+)"\s*\/>/;
const FILE_OPEN = /<file\s+path="([^"]+)"\s*>/;

export function createParser() {
  let mode: Mode = { kind: "outside" };
  let pending = "";
  const ops: FileOp[] = [];

  function processOutside(events: ParseEvent[]): boolean {
    // Find the earliest recognizable tag.
    type Cand = {
      pos: number;
      len: number;
      kind: "plan" | "file" | "delete" | "done";
      match?: RegExpMatchArray;
    };
    const candidates: Cand[] = [];
    const planPos = pending.indexOf(PLAN_OPEN);
    if (planPos !== -1)
      candidates.push({ pos: planPos, len: PLAN_OPEN.length, kind: "plan" });
    const fileMatch = pending.match(FILE_OPEN);
    if (fileMatch && typeof fileMatch.index === "number") {
      candidates.push({
        pos: fileMatch.index,
        len: fileMatch[0].length,
        kind: "file",
        match: fileMatch,
      });
    }
    const delMatch = pending.match(DELETE_TAG);
    if (delMatch && typeof delMatch.index === "number") {
      candidates.push({
        pos: delMatch.index,
        len: delMatch[0].length,
        kind: "delete",
        match: delMatch,
      });
    }
    const doneMatch = pending.match(DONE_TAG);
    if (doneMatch && typeof doneMatch.index === "number") {
      candidates.push({
        pos: doneMatch.index,
        len: doneMatch[0].length,
        kind: "done",
      });
    }

    if (candidates.length === 0) {
      // No recognizable tag; keep a small tail in case one is forming.
      if (pending.length > 64) pending = pending.slice(-64);
      return false;
    }
    candidates.sort((a, b) => a.pos - b.pos);
    const next = candidates[0];

    // Drop text before the tag (outside prose is not meaningful to us).
    pending = pending.slice(next.pos + next.len);

    if (next.kind === "plan") {
      mode = { kind: "plan", buf: "" };
      return true;
    }
    if (next.kind === "file") {
      const path = next.match![1];
      // Strip a single leading newline after the opening tag.
      if (pending.startsWith("\n")) pending = pending.slice(1);
      mode = { kind: "file", path, buf: "" };
      events.push({ type: "file_start", path });
      return true;
    }
    if (next.kind === "delete") {
      const path = next.match![1];
      ops.push({ kind: "delete", path });
      events.push({ type: "delete", path });
      return true;
    }
    if (next.kind === "done") {
      events.push({ type: "done" });
      return true;
    }
    return false;
  }

  function processPlan(events: ParseEvent[]): boolean {
    if (mode.kind !== "plan") return false;
    const close = pending.indexOf(PLAN_CLOSE);
    if (close === -1) {
      // Emit everything except last (CLOSE.length - 1) chars in case a close is forming.
      const safe = Math.max(0, pending.length - (PLAN_CLOSE.length - 1));
      if (safe > 0) {
        const chunk = pending.slice(0, safe);
        mode.buf += chunk;
        pending = pending.slice(safe);
        events.push({ type: "plan_delta", text: chunk });
      }
      return false;
    }
    const chunk = pending.slice(0, close);
    if (chunk) {
      mode.buf += chunk;
      events.push({ type: "plan_delta", text: chunk });
    }
    events.push({ type: "plan_end" });
    pending = pending.slice(close + PLAN_CLOSE.length);
    mode = { kind: "outside" };
    return true;
  }

  function processFile(events: ParseEvent[]): boolean {
    if (mode.kind !== "file") return false;
    const close = pending.indexOf(FILE_CLOSE);
    if (close === -1) {
      const safe = Math.max(0, pending.length - (FILE_CLOSE.length - 1));
      if (safe > 0) {
        const chunk = pending.slice(0, safe);
        mode.buf += chunk;
        pending = pending.slice(safe);
        events.push({ type: "file_delta", path: mode.path, text: chunk });
      }
      return false;
    }
    const chunk = pending.slice(0, close);
    if (chunk) {
      mode.buf += chunk;
      events.push({ type: "file_delta", path: mode.path, text: chunk });
    }
    // Strip a single trailing newline before the closing tag, if present.
    let content = mode.buf;
    if (content.endsWith("\n")) content = content.slice(0, -1);
    events.push({ type: "file_end", path: mode.path, content });
    ops.push({ kind: "write", path: mode.path, content });
    pending = pending.slice(close + FILE_CLOSE.length);
    mode = { kind: "outside" };
    return true;
  }

  return {
    push(chunk: string): ParseEvent[] {
      pending += chunk;
      const events: ParseEvent[] = [];
      let progressed = true;
      while (progressed) {
        if (mode.kind === "outside") {
          progressed = processOutside(events);
        } else if (mode.kind === "plan") {
          progressed = processPlan(events);
        } else {
          progressed = processFile(events);
        }
      }
      return events;
    },
    end(): ParseEvent[] {
      const events: ParseEvent[] = [];
      if (mode.kind === "plan" && pending) {
        events.push({ type: "plan_delta", text: pending });
        events.push({ type: "plan_end" });
        pending = "";
      } else if (mode.kind === "file" && pending) {
        mode.buf += pending;
        events.push({ type: "file_delta", path: mode.path, text: pending });
        let content = mode.buf;
        if (content.endsWith("\n")) content = content.slice(0, -1);
        events.push({ type: "file_end", path: mode.path, content });
        ops.push({ kind: "write", path: mode.path, content });
        pending = "";
      }
      mode = { kind: "outside" };
      return events;
    },
    get ops(): FileOp[] {
      return ops;
    },
  };
}
