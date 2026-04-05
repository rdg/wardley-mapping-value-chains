// src/llm/parse.ts

export type ChainAction = "new" | "fork" | "update";

export type WardleyComponent = {
  id: string;
  label: string;
  dependsOn: string[];
};

export type WardleyChain = {
  action: ChainAction;
  forkedFrom: string | null;
  title: string;
  userNeed: string;
  components: WardleyComponent[];
  notes?: string;
};

export type Message = {
  role: "user" | "assistant";
  content: string;
};

export function parseResponse(text: string): WardleyChain | null {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    if (!parsed.userNeed || !Array.isArray(parsed.components)) return null;
    // default action to 'update' if missing (older responses)
    if (!parsed.action) parsed.action = "update";
    if (!("forkedFrom" in parsed)) parsed.forkedFrom = null;
    return parsed as WardleyChain;
  } catch {
    return null;
  }
}
