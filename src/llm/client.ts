// src/llm/client.ts
import { SYSTEM_PROMPT } from "./prompt";
import { Message, WardleyChain } from "./parse";

export async function* streamChat(
  history: Message[],
  currentChain: WardleyChain | null,
  signal?: AbortSignal,
) {
  const chainContext = currentChain
    ? `\n## Current chain\n${JSON.stringify(currentChain, null, 2)}\n`
    : "";

  const res = await fetch("http://localhost:1234/v1/chat/completions", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "qwen2.5-coder-32b-instruct",
      stream: true,
      messages: [
        { role: "system", content: SYSTEM_PROMPT + chainContext },
        ...history,
      ],
    }),
  });

  if (!res.ok) throw new Error(`LM Studio error: ${res.status}`);

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const lines = decoder
      .decode(value)
      .split("\n")
      .filter((l) => l.startsWith("data: "));

    for (const line of lines) {
      const data = line.slice(6);
      if (data === "[DONE]") return;
      try {
        const delta = JSON.parse(data).choices[0]?.delta?.content;
        if (delta) yield delta;
      } catch {
        // partial chunk, skip
      }
    }
  }
}
