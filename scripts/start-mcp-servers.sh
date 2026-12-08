#!/usr/bin/env bash
set -euo pipefail

STORAGE_PORT="${STORAGE_PORT:-8001}"
RETRIEVAL_PORT="${RETRIEVAL_PORT:-8002}"
CHUNKING="${CHUNKING:-paragraph}"
BOUNDARY_THRESHOLD="${BOUNDARY_THRESHOLD:-0.75}"
# The servers' Python dependencies live in this venv (see Dockerfile).
MCP_PYTHON="${MCP_PYTHON:-/opt/mcp-venv/bin/python}"

# Resolve server paths from the repo root so the script works from any directory.
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

mkdir -p /memory /memory/reference

"$MCP_PYTHON" "$REPO_ROOT/mcp/storage/server.py" --port "$STORAGE_PORT" &
STORAGE_PID=$!

"$MCP_PYTHON" "$REPO_ROOT/mcp/retrieval/server.py" \
  --port "$RETRIEVAL_PORT" \
  --chunking "$CHUNKING" \
  --boundary-threshold "$BOUNDARY_THRESHOLD" &
RETRIEVAL_PID=$!

cleanup() {
  kill "$STORAGE_PID" "$RETRIEVAL_PID" 2>/dev/null || true
}
trap cleanup EXIT

echo "Storage MCP server PID:   $STORAGE_PID  http://127.0.0.1:${STORAGE_PORT}/mcp"
echo "Retrieval MCP server PID: $RETRIEVAL_PID  http://127.0.0.1:${RETRIEVAL_PORT}/mcp"
echo "Press Ctrl-C to stop both servers."
wait
