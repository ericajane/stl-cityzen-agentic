FROM node:20-slim

WORKDIR /workspace

# --- Environment variables ---
ENV NODE_ENV=development \
    NPM_CONFIG_LOGLEVEL=warn \
    # HuggingFace Transformers.js cache inside the workspace so models persist
    # across container runs when /workspace is bind-mounted.
    HF_HOME=/workspace/.cache/huggingface \
    HOST=0.0.0.0 \
    CLIENT_PORT=8502

# --- OS packages ---
# Core tools (curl, git, etc.) plus Module 3.2 diagnostics/build dependencies:
#   build-essential                — compile native Node addons (e.g., better-sqlite3, sqlite-vec)
#   sqlite3                        — inspect SQLite DBs used by storage MCP server
#   jq                             — parse/pretty-print JSON from MCP responses
#   unzip / less / tree            — general file inspection
#   iproute2 / net-tools / lsof    — inspect listening ports and network state
#   dnsutils                       — DNS lookup inside the container
#   make                           — run Makefiles in lesson starter kits
RUN apt-get update && apt-get install -y \
    curl \
    git \
    bash \
    ca-certificates \
    nano \
    procps \
    gettext-base \
    build-essential \
    sqlite3 \
    jq \
    unzip \
    less \
    tree \
    iproute2 \
    net-tools \
    lsof \
    dnsutils \
    make \
    && rm -rf /var/lib/apt/lists/*

# --- Project Node packages (replaces requirements.txt) ---
COPY package*.json ./
RUN npm ci

# Verify critical Module 3.2 Node imports so the build fails fast on a bad package
# (Update this list to match the actual packages in your package.json)
RUN node -e "\
require('@modelcontextprotocol/sdk'); \
console.log('All Module 3.2 Node imports OK')"

# --- Node/npm global agent tooling ---
# Claude Code is the primary agent harness for this course.
RUN npm install -g @anthropic-ai/claude-code

# OpenCode is supported as an alternative harness.
RUN npm install -g opencode-ai

# MCP servers for Slack and Gmail integrations.
RUN npm install -g @modelcontextprotocol/server-slack
RUN npm install -g @gongrzhe/server-gmail-autoauth-mcp

# Verify Node tooling versions
RUN node --version && \
    npm --version && \
    (claude --version 2>/dev/null || claude version 2>/dev/null || echo "claude installed (no --version flag)") && \
    (opencode --version 2>/dev/null || opencode version 2>/dev/null || echo "opencode installed (no --version flag)")

# --- ngrok ---
RUN mkdir -p /etc/apt/keyrings \
    && curl -sSL https://amazonaws.com \
    | tee /etc/apt/keyrings/ngrok.asc >/dev/null \
    && echo "deb [signed-by=/etc/apt/keyrings/ngrok.asc] https://amazonaws.com bookworm main" \
    | tee /etc/apt/sources.list.d/ngrok.list \
    && apt-get update && apt-get install -y ngrok \
    && rm -rf /var/lib/apt/lists/*

# --- Claude Code configuration ---
RUN mkdir -p /root/.claude/skills
COPY skills/ /root/.claude/skills/

RUN mkdir -p /root/.claude/agents
COPY agents/ /root/.claude/agents/

# Default settings + status line
COPY settings.json /root/.claude/settings.json
COPY statusline.sh /root/.claude/statusline.sh
RUN chmod +x /root/.claude/statusline.sh

# --- Workspace directory structure for Module 3.2 ---
# /workspace itself is typically bind-mounted, so these dirs may be shadowed
# at runtime. Creating them here ensures they exist in the image-only case
# and documents the expected layout for the lesson.
RUN mkdir -p \
    /workspace/mcp-servers/storage \
    /workspace/mcp-servers/retrieval \
    /workspace/.cache/huggingface \
    /workspace/docs \
    /workspace/tests \
    /memory/reference

# Bake the reference corpus into the image so the retrieval server works
# without a bind-mount. Mounting -v "$PWD/.memory":/memory at runtime
# will shadow this with a live corpus for development use.
COPY .memory/reference/ /memory/reference/

# --- Entrypoint ---
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# --- Shell quality-of-life for learners ---
RUN echo 'export PS1="stl-cityzen-agentic-agent:\w# "' >> /root/.bashrc && \
    echo 'alias ll="ls -alF"' >> /root/.bashrc && \
    echo 'alias la="ls -A"' >> /root/.bashrc && \
    echo 'alias l="ls -CF"' >> /root/.bashrc && \
    echo 'alias ports="lsof -i -P -n"' >> /root/.bashrc && \
    echo 'alias mcp-servers="find /workspace/mcp-servers -maxdepth 3 -type f | sort"' >> /root/.bashrc

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["/bin/bash"]
