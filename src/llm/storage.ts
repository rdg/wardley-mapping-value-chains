// src/llm/storage.ts
import { WardleyChain } from "./parse";
import {
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
} from "fs";
import { join } from "path";

const CHAINS_DIR = "./chains";

function ensureDir() {
  if (!existsSync(CHAINS_DIR)) mkdirSync(CHAINS_DIR, { recursive: true });
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function saveChain(chain: WardleyChain): string {
  ensureDir();
  const filename = `${slugify(chain.title)}.json`;
  const filepath = join(CHAINS_DIR, filename);
  writeFileSync(filepath, JSON.stringify(chain, null, 2));
  return filepath;
}

// forks always get a new file, never overwrite the parent
export function saveFork(chain: WardleyChain): string {
  ensureDir();
  const base = slugify(chain.title);
  let filename = `${base}.json`;
  let i = 2;
  while (existsSync(join(CHAINS_DIR, filename))) {
    filename = `${base}-${i++}.json`;
  }
  const filepath = join(CHAINS_DIR, filename);
  writeFileSync(filepath, JSON.stringify(chain, null, 2));
  return filepath;
}

export function loadChain(filename: string): WardleyChain | null {
  try {
    const filepath = join(
      CHAINS_DIR,
      filename.endsWith(".json") ? filename : `${filename}.json`,
    );
    const raw = readFileSync(filepath, "utf-8");
    return JSON.parse(raw) as WardleyChain;
  } catch {
    return null;
  }
}

export function listChains(): string[] {
  ensureDir();
  return readdirSync(CHAINS_DIR)
    .filter((f: string) => f.endsWith(".json"))
    .map((f: string) => f.replace(".json", ""));
}
