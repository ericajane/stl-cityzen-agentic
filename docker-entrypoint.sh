#!/bin/bash
set -eu

AUTH_DIR=/claude-auth
mkdir -p "$AUTH_DIR" /root/.claude

# A persisted credential means this is NOT the first run: restore it and mark
# onboarding complete so Claude skips the first-run flow (theme, login, trust).
# On the first run there is no credential, so onboarding runs once and the
# background saver below persists the resulting credential.
if [ -f "$AUTH_DIR/.credentials.json" ]; then
  cp "$AUTH_DIR/.credentials.json" /root/.claude/.credentials.json
  chmod 600 /root/.claude/.credentials.json
  echo '{ "hasCompletedOnboarding": true, "projects": { "/workspace": { "hasTrustDialogAccepted": true } } }' > /root/.claude.json
fi

# Save the credential whenever it changes, so login survives any exit. Save
# when the persisted copy is missing (first login) or older than the live one;
# temp-file + chmod + atomic mv keeps the copy safe on the shared volume.
( set +e
  while true; do
    if [ -f /root/.claude/.credentials.json ] && \
       { [ ! -f "$AUTH_DIR/.credentials.json" ] || \
         [ /root/.claude/.credentials.json -nt "$AUTH_DIR/.credentials.json" ]; }; then
      tmp=$(mktemp "$AUTH_DIR/.credentials.json.tmp.XXXXXX")
      cp /root/.claude/.credentials.json "$tmp"
      chmod 600 "$tmp"
      mv -f "$tmp" "$AUTH_DIR/.credentials.json"
    fi
    sleep 5
  done ) &

# Start the storage (:8001) and retrieval (:8002) MCP servers in the background
# so they are up before Claude Code connects (.mcp.json points at them over HTTP).
# /workspace is bind-mounted, so the script comes from the live repo. Output goes
# to a log file; check it if /mcp shows either server as failed.
MCP_SERVERS_SCRIPT=/workspace/scripts/start-mcp-servers.sh
MCP_SERVERS_LOG=/var/log/mcp-servers.log
if [ -f "$MCP_SERVERS_SCRIPT" ]; then
  bash "$MCP_SERVERS_SCRIPT" >"$MCP_SERVERS_LOG" 2>&1 &
  echo "Starting storage + retrieval MCP servers (log: $MCP_SERVERS_LOG)"
else
  echo "WARNING: $MCP_SERVERS_SCRIPT not found; storage and retrieval MCP servers not started" >&2
fi

# exec so the command runs as PID 1 (correct signal handling / reaping).
exec "$@"
