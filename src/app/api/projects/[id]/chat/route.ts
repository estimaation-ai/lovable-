import {
  addMessage,
  applyOps,
  getProject,
  listFiles,
  listMessages,
} from "@/lib/projects";
import { anthropic, DEFAULT_MODEL } from "@/lib/llm/anthropic";
import { SYSTEM_PROMPT, buildUserTurn } from "@/lib/llm/prompts";
import { createParser, type FileOp, type ParseEvent } from "@/lib/llm/parse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SSEEvent =
  | { type: "user_message"; id: string; content: string; createdAt: number }
  | { type: "assistant_start"; id: string; createdAt: number }
  | { type: "plan_delta"; text: string }
  | { type: "plan_end" }
  | { type: "file_start"; path: string }
  | { type: "file_delta"; path: string; text: string }
  | { type: "file_end"; path: string; content: string }
  | { type: "file_delete"; path: string }
  | { type: "done"; ops: FileOp[] }
  | { type: "error"; message: string };

function sseEncode(event: SSEEvent) {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } },
) {
  const project = getProject(params.id);
  if (!project) {
    return new Response(JSON.stringify({ error: "not_found" }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });
  }
  const body = await req.json().catch(() => ({}));
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return new Response(JSON.stringify({ error: "empty_prompt" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  // Persist the user message up front.
  const userMsg = addMessage({
    projectId: params.id,
    role: "user",
    content: prompt,
  });

  // Gather prior messages and current file state for context.
  const prior = listMessages(params.id).filter((m) => m.id !== userMsg.id);
  const currentFiles = listFiles(params.id).map((f) => ({
    path: f.path,
    content: f.content,
  }));

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (e: SSEEvent) => controller.enqueue(enc.encode(sseEncode(e)));

      send({
        type: "user_message",
        id: userMsg.id,
        content: prompt,
        createdAt: userMsg.createdAt,
      });

      const parser = createParser();
      let assistantText = "";

      const handle = (event: ParseEvent) => {
        switch (event.type) {
          case "plan_delta":
            send({ type: "plan_delta", text: event.text });
            break;
          case "plan_end":
            send({ type: "plan_end" });
            break;
          case "file_start":
            send({ type: "file_start", path: event.path });
            break;
          case "file_delta":
            send({
              type: "file_delta",
              path: event.path,
              text: event.text,
            });
            break;
          case "file_end":
            send({
              type: "file_end",
              path: event.path,
              content: event.content,
            });
            break;
          case "delete":
            send({ type: "file_delete", path: event.path });
            break;
          case "done":
            // Ignored here; we emit our own done after persistence.
            break;
        }
      };

      try {
        const client = anthropic();
        // Build conversation history. We feed only prior user/assistant
        // content (raw) so the model sees chat context, plus a fresh user
        // turn that includes the CURRENT file snapshot.
        const history = prior
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          }));

        const freshUser = buildUserTurn({ prompt, currentFiles });

        const created = addMessage({
          projectId: params.id,
          role: "assistant",
          content: "",
        });
        send({
          type: "assistant_start",
          id: created.id,
          createdAt: created.createdAt,
        });

        const anthropicStream = await client.messages.stream({
          model: DEFAULT_MODEL,
          max_tokens: 8192,
          system: SYSTEM_PROMPT,
          messages: [...history, { role: "user", content: freshUser }],
        });

        for await (const chunk of anthropicStream) {
          if (
            chunk.type === "content_block_delta" &&
            chunk.delta.type === "text_delta"
          ) {
            const text = chunk.delta.text;
            assistantText += text;
            for (const ev of parser.push(text)) handle(ev);
          }
        }
        for (const ev of parser.end()) handle(ev);

        // Apply operations to the project filesystem.
        const ops = parser.ops;
        applyOps(params.id, ops);

        // Update the placeholder assistant message with final content + ops.
        // (Easiest to just insert a fresh row; but keep the already-sent id
        // consistent by rewriting via direct SQL. For MVP simplicity, we
        // overwrite via a new insert-with-same-id path.)
        const { db } = await import("@/lib/db");
        const { messages } = await import("@/lib/db/schema");
        const { eq } = await import("drizzle-orm");
        db.update(messages)
          .set({
            content: assistantText,
            ops: JSON.stringify(ops),
          })
          .where(eq(messages.id, created.id))
          .run();

        send({ type: "done", ops });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unknown error during generation.";
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
