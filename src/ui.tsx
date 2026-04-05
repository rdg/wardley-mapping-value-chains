// src/ui.tsx
import React, { useState, useRef } from "react";
import { render, Box, Text, useInput, useStdout } from "ink";
import { streamChat } from "./llm/client";
import { parseResponse, WardleyChain, Message } from "./llm/parse";
import { saveChain, saveFork, loadChain } from "./llm/storage";
import { renderAscii } from "./render/ascii";

const ACTION_LABEL: Record<string, string> = {
  new: "New chain",
  fork: "Forked",
  update: "Updated",
};

const WRAP_WIDTH = 52;

type Line = { text: string; color?: string };

function wordWrap(text: string, width: number): string[] {
  if (!text) return [""];
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > width) {
      if (cur) lines.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) lines.push(cur.trim());
  return lines.length ? lines : [""];
}

const App = ({ initialChain }: { initialChain: WardleyChain | null }) => {
  const { stdout } = useStdout();
  const height = stdout.rows - 2;

  const [input, setInput] = useState("");
  const [history, setHistory] = useState<Message[]>([]);
  const [chain, setChain] = useState<WardleyChain | null>(initialChain);
  const [response, setResponse] = useState("");
  const [lastResponse, setLastResponse] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [tab, setTab] = useState<0 | 1>(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const responseRef = useRef("");

  useInput((char, key) => {
    // tab switching — plain char, no modifiers
    if (!key.ctrl && !key.return && !key.backspace && !key.delete) {
      if (char === "1") {
        setTab(0);
        setScrollOffset(0);
        return;
      }
      if (char === "2") {
        setTab(1);
        setScrollOffset(0);
        return;
      }
    }

    // scrolling
    if (key.upArrow) {
      setScrollOffset((prev) => Math.max(0, prev - 1));
      return;
    }
    if (key.downArrow) {
      setScrollOffset((prev) => prev + 1);
      return;
    }

    // Ctrl+S — manual save
    if (key.ctrl && char === "s") {
      if (chain) {
        const path =
          chain.action === "fork" ? saveFork(chain) : saveChain(chain);
        setStatusMsg(`Saved: ${path}`);
        setTimeout(() => setStatusMsg(""), 3000);
      }
      return;
    }

    if (key.return) {
      const userMessage = input;
      setInput("");
      setStatusMsg("");
      setHistory((prev) => [...prev, { role: "user", content: userMessage }]);

      (async () => {
        setResponse("");
        responseRef.current = "";

        for await (const chunk of streamChat(
          [...history, { role: "user", content: userMessage }],
          chain,
        )) {
          responseRef.current += chunk;
          setResponse(responseRef.current);
        }

        const finalText = responseRef.current;
        const parsed = parseResponse(finalText);

        if (parsed) {
          const path =
            parsed.action === "fork" ? saveFork(parsed) : saveChain(parsed);
          setChain(parsed);
          setScrollOffset(0);
          setStatusMsg(`${ACTION_LABEL[parsed.action]} — saved: ${path}`);
          setTimeout(() => setStatusMsg(""), 4000);
        }

        const summary = parsed
          ? `${parsed.title} — ${parsed.notes?.split(".")[0] ?? parsed.userNeed}`
          : finalText;

        setHistory((prev) => [
          ...prev,
          { role: "assistant", content: summary },
        ]);
        setLastResponse(finalText);
        setResponse("");
      })();
    } else if (key.backspace || key.delete) {
      setInput((prev) => prev.slice(0, -1));
    } else {
      setInput((prev) => prev + char);
    }
  });

  const displayedOutput = response || lastResponse;
  const parsedOutput = parseResponse(displayedOutput);

  // Build scrollable colored line arrays
  const VISIBLE_ROWS = height - 6;

  const descLines: Line[] = parsedOutput
    ? [
        ...wordWrap(`Need: ${parsedOutput.userNeed}`, WRAP_WIDTH).map((t) => ({
          text: t,
          color: "yellow",
        })),
        { text: "" },
        ...parsedOutput.components.flatMap((c) =>
          wordWrap(
            `  ${c.label}${c.dependsOn.length > 0 ? ` → needs: ${c.dependsOn.join(", ")}` : ""}`,
            WRAP_WIDTH,
          ).map((t) => ({ text: t, color: "white" })),
        ),
        { text: "" },
        ...wordWrap(parsedOutput.notes ?? "", WRAP_WIDTH).map((t) => ({
          text: t,
          color: "gray",
        })),
      ]
    : wordWrap(displayedOutput, WRAP_WIDTH).map((t) => ({ text: t }));

  const asciiLines: Line[] = parsedOutput
    ? [
        ...wordWrap(parsedOutput.userNeed, WRAP_WIDTH).map((t) => ({
          text: t,
          color: "white",
        })),
        ...renderAscii(parsedOutput)
          .split("\n")
          .slice(1) // skip the unwrapped intro line renderAscii already adds
          .map((t) => ({ text: t, color: "green" })),
      ]
    : [];

  const allLines: Line[] = tab === 0 ? descLines : asciiLines;
  const clampedOffset = Math.min(
    scrollOffset,
    Math.max(0, allLines.length - VISIBLE_ROWS),
  );
  const visibleLines = allLines.slice(
    clampedOffset,
    clampedOffset + VISIBLE_ROWS,
  );
  const totalLines = allLines.length;
  const scrollIndicator =
    totalLines > VISIBLE_ROWS
      ? `↑↓  ${clampedOffset + 1}–${Math.min(clampedOffset + VISIBLE_ROWS, totalLines)} / ${totalLines}`
      : "";

  return (
    <Box flexDirection="row" height={height} borderStyle="round">
      {/* Left pane: chat */}
      <Box width="40%" flexDirection="column" borderStyle="single">
        <Text color="cyan">{"Chain Builder"}</Text>
        <Box flexGrow={1} flexDirection="column">
          {history.slice(-12).map((m, i) => (
            <Text
              key={i}
              color={m.role === "user" ? "white" : "green"}
              wrap="wrap"
            >
              {m.role === "user" ? `You: ${m.content}` : m.content}
            </Text>
          ))}
        </Box>
        {statusMsg ? <Text color="yellow">{statusMsg}</Text> : null}
        <Text color="gray">{`> ${input}`}</Text>
      </Box>

      {/* Right pane: chain output */}
      <Box width="60%" flexDirection="column" borderStyle="single">
        <Text color="magenta">
          {chain
            ? chain.action === "fork"
              ? `⑂ ${chain.title} (from: ${chain.forkedFrom})`
              : chain.title
            : "Wardley Value Chain"}
        </Text>
        <Text color="gray">{"[1] description  [2] flow"}</Text>
        <Box flexGrow={1} flexDirection="column">
          {visibleLines.map((line, i) => (
            <Text key={i} wrap="truncate" color={line.color}>
              {line.text || " "}
            </Text>
          ))}
        </Box>
        {scrollIndicator ? <Text color="gray">{scrollIndicator}</Text> : null}
      </Box>
    </Box>
  );
};

// load chain from CLI arg: bun src/ui.tsx my-chain
const initialChain = process.argv[2] ? loadChain(process.argv[2]) : null;
render(<App initialChain={initialChain} />);
