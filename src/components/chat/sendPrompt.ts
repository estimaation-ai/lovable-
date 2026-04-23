import { useEditor } from "@/store/editor";

/**
 * Sends a user prompt to the chat stream endpoint and wires SSE events into
 * the editor store. Exposed as a plain function so it can be called from
 * both the composer and the auto-start effect on first project load.
 */
export async function sendPrompt(input: {
  projectId: string;
  prompt: string;
}) {
  const store = useEditor.getState();
  if (store.busy) return;
  store.setBusy(true);

  let currentAssistantId: string | null = null;

  try {
    const res = await fetch(`/api/projects/${input.projectId}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: input.prompt }),
    });
    if (!res.ok || !res.body) {
      throw new Error(
        `Chat request failed (${res.status}). Check that ANTHROPIC_API_KEY is set.`,
      );
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    const handleEvent = (raw: string) => {
      const lines = raw.split("\n").filter((l) => l.startsWith("data:"));
      if (lines.length === 0) return;
      const payload = lines
        .map((l) => l.slice(5).trim())
        .join("\n");
      if (!payload) return;
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(payload);
      } catch {
        return;
      }
      const s = useEditor.getState();
      switch (ev.type) {
        case "user_message":
          s.addUserMessage({
            id: ev.id as string,
            content: ev.content as string,
            createdAt: ev.createdAt as number,
          });
          break;
        case "assistant_start":
          currentAssistantId = ev.id as string;
          s.beginAssistant({
            id: currentAssistantId,
            createdAt: ev.createdAt as number,
          });
          break;
        case "plan_delta":
          if (currentAssistantId) {
            s.appendPlan(currentAssistantId, ev.text as string);
          }
          break;
        case "plan_end":
          break;
        case "file_start":
          if (currentAssistantId) {
            s.noteFileStart(currentAssistantId, ev.path as string);
          }
          break;
        case "file_delta":
          break;
        case "file_end":
          if (currentAssistantId) {
            s.noteFileEnd(
              currentAssistantId,
              ev.path as string,
              ev.content as string,
            );
          }
          break;
        case "file_delete":
          if (currentAssistantId) {
            s.noteDelete(currentAssistantId, ev.path as string);
          }
          break;
        case "done":
          if (currentAssistantId) s.finishAssistant(currentAssistantId);
          break;
        case "error":
          if (currentAssistantId) {
            s.finishAssistant(
              currentAssistantId,
              (ev.message as string) || "Generation failed.",
            );
          }
          break;
      }
    };

    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf("\n\n")) !== -1) {
        const raw = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        handleEvent(raw);
      }
    }
    if (buf.trim()) handleEvent(buf);
  } catch (err) {
    const s = useEditor.getState();
    if (currentAssistantId) {
      s.finishAssistant(
        currentAssistantId,
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } else {
      // No assistant message yet; inject a synthetic error assistant message.
      const id = `err-${Date.now()}`;
      s.beginAssistant({ id, createdAt: Date.now() });
      s.finishAssistant(
        id,
        err instanceof Error ? err.message : "Something went wrong.",
      );
    }
  } finally {
    useEditor.getState().setBusy(false);
  }
}
