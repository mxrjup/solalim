#!/bin/bash
# Setup script for the claude.ai/code cloud environment (see docs/claude-code.md, "Sessions cloud").
# Project threads do not run the hooks of .claude/settings.json, so this script does the same work once per environment.
# Runs as root after the repository is cloned. Always exits 0: a failed step must not stop the session from starting.
# Optional: GIT_USER_NAME and GIT_USER_EMAIL set the git identity of commits (cloud commits are made as "Claude" otherwise).
# Optional: INSTALL_PLUGINS=1 also installs ponytail and agent-skills at user scope. Leave it off when the plugins are
# already enabled on the claude.ai account (claude.ai/customize/plugins), which is the supported way for cloud threads.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_LINK_DIR="${BIN_LINK_DIR:-/usr/local/bin}" # folder that is already in PATH
# Same variables as CI: the Cypress binary host is not reachable from cloud sessions, and husky needs no hooks there.
export CYPRESS_INSTALL_BINARY=0 HUSKY=0

npm_ci() {
  local dir="$ROOT/$1"
  [ -f "$dir/package-lock.json" ] || return 0
  cd "$dir" && npm ci --no-audit --no-fund || return 0
  # Same stamp as .claude/hooks/cloud-setup.mjs, so that a cloud session with hooks does not install twice.
  printf %s "$(sha256sum package-lock.json | cut -d' ' -f1)" > node_modules/.cloud-setup-hash
}

graphify_install() {
  command -v uv >/dev/null || { echo "uv not found, graphify skipped"; return 0; }
  uv tool install graphifyy || return 0
  # "uv tool" executables are not in PATH in every cloud session: link graphify into a folder that is.
  ln -sf "$(uv tool dir --bin)/graphify" "$BIN_LINK_DIR/graphify"
  "$BIN_LINK_DIR/graphify" install --platform claude
}

plugins_install() {
  command -v claude >/dev/null || { echo "claude not found, plugins skipped"; return 0; }
  claude plugin install ponytail --marketplace DietrichGebert/ponytail --scope user
  claude plugin install agent-skills --marketplace addyosmani/agent-skills --scope user
}

# Hooks: copy the repo hooks into the user-level settings of this VM (cloud project threads skip the repo settings).
node "$ROOT/scripts/cloud-user-hooks.mjs" "$ROOT/.claude/settings.json" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json" || true

# Git identity: the project rule is "commits under the GitHub name of the person, never under a Claude account".
if [ -n "$GIT_USER_NAME" ] && [ -n "$GIT_USER_EMAIL" ]; then
  git config --global user.name "$GIT_USER_NAME"
  git config --global user.email "$GIT_USER_EMAIL"
  git config --global commit.gpgsign false # the container signs with Claude's key: false under the name of the person
fi

npm_ci front &
npm_ci back &
graphify_install &
[ "$INSTALL_PLUGINS" = 1 ] && plugins_install &
wait
exit 0
