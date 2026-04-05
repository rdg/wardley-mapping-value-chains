// src/render/ascii.ts
import { WardleyChain, WardleyComponent } from "../llm/parse";

// ─── Topological sort (Kahn's algorithm) ────────────────────────────────────

function topSort(components: WardleyComponent[]): WardleyComponent[][] {
  const ids = new Set(components.map((c) => c.id));
  const inDegree = new Map(components.map((c) => [c.id, 0]));

  for (const c of components)
    for (const dep of c.dependsOn)
      if (ids.has(dep)) inDegree.set(c.id, (inDegree.get(c.id) ?? 0) + 1);

  // Group into layers — nodes with same depth render on the same row
  const layers: WardleyComponent[][] = [];
  let queue = components.filter((c) => inDegree.get(c.id) === 0);

  while (queue.length) {
    layers.push(queue);
    const next: WardleyComponent[] = [];
    for (const node of queue) {
      for (const child of components.filter((c) =>
        c.dependsOn.includes(node.id),
      )) {
        inDegree.set(child.id, (inDegree.get(child.id) ?? 1) - 1);
        if (inDegree.get(child.id) === 0) next.push(child);
      }
    }
    queue = next;
  }

  return layers;
}

// ─── Box drawing ─────────────────────────────────────────────────────────────

const BOX_WIDTH = 36;

function truncate(str: string, max: number): string {
  return str.length > max ? str.slice(0, max - 1) + "…" : str;
}

function drawBox(label: string, id: string): string[] {
  const inner = truncate(label, BOX_WIDTH - 2);
  const padded = inner.padEnd(BOX_WIDTH - 2);
  return [
    `┌${"─".repeat(BOX_WIDTH - 2)}┐`,
    `│ ${padded.slice(0, BOX_WIDTH - 4)} │`, // label line
    `└${"─".repeat(BOX_WIDTH - 2)}┘`,
  ];
}

function centerPad(str: string, width: number): string {
  const pad = Math.max(0, width - str.length);
  const left = Math.floor(pad / 2);
  const right = pad - left;
  return " ".repeat(left) + str + " ".repeat(right);
}

// ─── Connector drawing ───────────────────────────────────────────────────────

function drawConnectors(
  fromLayer: WardleyComponent[],
  toLayer: WardleyComponent[],
  colWidth: number,
): string[] {
  const lines: string[] = [];
  const cols = Math.max(fromLayer.length, toLayer.length);

  // For each node in toLayer, find which fromLayer nodes feed it
  // We draw a simple connector: vertical bar under source, arrow above target

  // Build a map: toId → [fromIds]
  const fanIn = new Map<string, string[]>();
  for (const to of toLayer) {
    const froms = to.dependsOn.filter((dep) =>
      fromLayer.some((f) => f.id === dep),
    );
    if (froms.length) fanIn.set(to.id, froms);
  }

  // Row 1: vertical drops from sources that have children in next layer
  const row1 = " ".repeat(
    colWidth * Math.max(fromLayer.length, toLayer.length),
  );
  const chars1 = row1.split("");

  for (let fi = 0; fi < fromLayer.length; fi++) {
    const from = fromLayer[fi];
    const hasChild = toLayer.some((t) => t.dependsOn.includes(from.id));
    if (hasChild) {
      const x = fi * colWidth + Math.floor(colWidth / 2);
      if (x < chars1.length) chars1[x] = "│";
    }
  }
  lines.push(chars1.join("").trimEnd());

  // Determine if we need a horizontal bridge (fan-in or fan-out)
  const needsBridge =
    toLayer.some((t) => {
      const froms = fanIn.get(t.id) ?? [];
      return froms.length > 1;
    }) ||
    fromLayer.some((f) => {
      return toLayer.filter((t) => t.dependsOn.includes(f.id)).length > 1;
    });

  if (needsBridge) {
    // Row 2: horizontal bridge connecting sources to targets
    const row2chars = " "
      .repeat(colWidth * Math.max(fromLayer.length, toLayer.length))
      .split("");

    // find leftmost and rightmost x positions involved in connections
    const xs: number[] = [];

    for (let fi = 0; fi < fromLayer.length; fi++) {
      const from = fromLayer[fi];
      if (toLayer.some((t) => t.dependsOn.includes(from.id))) {
        xs.push(fi * colWidth + Math.floor(colWidth / 2));
      }
    }
    for (let ti = 0; ti < toLayer.length; ti++) {
      const to = toLayer[ti];
      if (
        (fanIn.get(to.id) ?? []).some((fid) =>
          fromLayer.some((f) => f.id === fid),
        )
      ) {
        xs.push(ti * colWidth + Math.floor(colWidth / 2));
      }
    }

    if (xs.length >= 2) {
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      for (let x = minX; x <= maxX; x++) {
        if (row2chars[x] === " ") row2chars[x] = "─";
      }
      // Place tee joints at source columns
      for (let fi = 0; fi < fromLayer.length; fi++) {
        const from = fromLayer[fi];
        if (toLayer.some((t) => t.dependsOn.includes(from.id))) {
          const x = fi * colWidth + Math.floor(colWidth / 2);
          if (x >= minX && x <= maxX) row2chars[x] = "┬";
        }
      }
      // Place tee joints at target columns
      for (let ti = 0; ti < toLayer.length; ti++) {
        const to = toLayer[ti];
        if ((fanIn.get(to.id) ?? []).length > 0) {
          const x = ti * colWidth + Math.floor(colWidth / 2);
          if (x >= minX && x <= maxX) row2chars[x] = "┴";
        }
      }
      // Corners
      row2chars[minX] =
        row2chars[minX] === "┬" ? "┬" : row2chars[minX] === "┴" ? "┴" : "└";
      row2chars[maxX] =
        row2chars[maxX] === "┬" ? "┬" : row2chars[maxX] === "┴" ? "┴" : "┘";
    }
    lines.push(row2chars.join("").trimEnd());
  }

  // Final row: arrows dropping into targets
  const rowFinal = " "
    .repeat(colWidth * Math.max(fromLayer.length, toLayer.length))
    .split("");
  for (let ti = 0; ti < toLayer.length; ti++) {
    const to = toLayer[ti];
    const hasFeed = (fanIn.get(to.id) ?? []).some((fid) =>
      fromLayer.some((f) => f.id === fid),
    );
    if (hasFeed) {
      const x = ti * colWidth + Math.floor(colWidth / 2);
      if (x < rowFinal.length) rowFinal[x] = "▼";
    }
  }
  lines.push(rowFinal.join("").trimEnd());

  return lines;
}

// ─── Layer rendering ─────────────────────────────────────────────────────────

function renderLayer(nodes: WardleyComponent[], colWidth: number): string[] {
  const boxes = nodes.map((n) => drawBox(n.label, n.id));
  const height = boxes[0].length; // always 3
  const lines: string[] = [];

  for (let row = 0; row < height; row++) {
    let line = "";
    for (let col = 0; col < nodes.length; col++) {
      const boxLine = boxes[col][row];
      line += boxLine.padEnd(colWidth);
    }
    lines.push(line.trimEnd());
  }

  return lines;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export function renderAscii(chain: WardleyChain): string {
  const layers = topSort(chain.components);
  if (layers.length === 0) return "(no components)";

  const maxNodesInLayer = Math.max(...layers.map((l) => l.length));
  const colWidth = BOX_WIDTH + 2; // box + gap
  const output: string[] = [];

  // Header
  output.push(`  ${chain.userNeed}`);
  output.push("");

  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];

    // Pad layer to max width for alignment
    output.push(...renderLayer(layer, colWidth));

    // Draw connectors to next layer
    if (i < layers.length - 1) {
      output.push(...drawConnectors(layer, layers[i + 1], colWidth));
    }
  }

  return output.join("\n");
}
