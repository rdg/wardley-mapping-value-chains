# Wardley Mapping: Value Chains

A terminal-based conversational tool for building and refining [Wardley value chains](https://wardleymaps.com) with a local LLM.

Describe a goal or system in plain language. The assistant builds a structured value chain, which you can interrogate, modify, fork, and visualize — all without leaving your terminal.

![Value Maps TUI](tui.png)

## Features

- **Conversational chain building** — describe a goal, get a structured value chain back; ask follow-up questions; request changes
- **Stateful artefact** — the current chain is injected into every request so the model always works from the latest version
- **Fork support** — create variants of an existing chain to explore alternative designs
- **ASCII flow diagram** — topological sort + box-drawing visualization of component dependencies
- **Persistent storage** — chains saved as readable JSON in `chains/`
- **Scrollable output** — navigate long chains with arrow keys

## Requirements

- [Bun](https://bun.sh) runtime
- [LM Studio](https://lmstudio.ai) (or any OpenAI-compatible local server) running on `http://localhost:1234`

Tested with `qwen2.5-coder-32b-instruct`. Smaller models work but produce less consistent JSON output.

## Installation

```bash
git clone git@github.com:rdg/wardley-mapping-value-chains.git
cd wardley-mapping-value-chains
bun install
```

## Usage

```bash
bun run src/ui.tsx
```

Load an existing chain on startup:

```bash
bun run src/ui.tsx easter-hunt-value-chain
```

### Keyboard shortcuts

| Key | Action |
|-----|--------|
| `Enter` | Send message |
| `1` | Description tab |
| `2` | ASCII flow diagram tab |
| `↑` / `↓` | Scroll right pane |
| `Ctrl+S` | Save current chain |

### Example interactions

```
> create a value chain for an online grocery delivery service
> why did you put payment processing at that level?
> add a returns and refunds component
> fork this for a dark store model
```

The assistant returns a JSON value chain for create/modify requests, and plain text for questions and discussion.

## Chain format

Chains are stored as JSON in `chains/`:

```json
{
  "action": "new",
  "title": "Online Grocery Delivery",
  "userNeed": "Customer wants groceries delivered to their door within two hours",
  "components": [
    {
      "id": "order_interface",
      "label": "Customer ordering interface (web / app)",
      "dependsOn": []
    },
    {
      "id": "inventory_system",
      "label": "Real-time inventory management",
      "dependsOn": ["order_interface"]
    }
  ],
  "notes": "Key risk: inventory accuracy at pick time. Last-mile delivery is becoming a commodity — differentiation is in the picking and inventory layer.",
  "forkedFrom": null
}
```

## Architecture

```
src/
├── llm/
│   ├── client.ts    # LM Studio streaming client
│   ├── prompt.ts    # Wardley mapping system prompt
│   ├── parse.ts     # Chain types and JSON parser
│   └── storage.ts   # Save / load / fork chains to disk
├── render/
│   └── ascii.ts     # Topological sort + ASCII DAG renderer
└── ui.tsx           # Ink TUI — split pane, tabs, scroll
```

The right pane renders the chain two ways — a structured description with dependency annotations, and an ASCII diagram using Kahn's algorithm to layer components by dependency depth:

```
Customer wants groceries delivered to their door within two hours

┌──────────────────────────────────┐
│  Customer ordering interface     │
└──────────────────────────────────┘
                ▼
┌──────────────────────────────────┐
│  Real-time inventory management  │
└──────────────────────────────────┘
                ▼
      ┌─────────────────┐   ┌─────────────────┐
      │  Picking system │   │  Payment gateway │
      └─────────────────┘   └─────────────────┘
                      ▼   ▼
┌──────────────────────────────────┐
│  Last-mile delivery              │
└──────────────────────────────────┘
```

## Example chains

See [`chains/`](./chains/) for real examples generated during development:

- `color-blind-user-color-name-interaction-chain.json` — accessibility tool for colour identification
- `color-blind-user-color-template-workflow-chain.json` — fork adding template and scenario support
- `easter-hunt-value-chain.json` — planning a community Easter egg hunt

## License

MIT
