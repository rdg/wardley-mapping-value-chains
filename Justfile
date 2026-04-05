set shell := ["zsh", "-c"]

# Default recipe (runs when just is typed alone)
default:
    just --list --unsorted

# Install dependencies
chain:
    @bun --silent src/ui.tsx
