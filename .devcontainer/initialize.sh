#!/bin/sh
# initializeCommand of devcontainer.json: runs on the host, in the checkout, before the container starts.
# Writes .devcontainer/.env (the checkout's path, its git directory and a compose project name of its own) and
# .devcontainer/compose.git.yaml (the read-only mount of a worktree's .git file).
set -eu
workspace=$(pwd -P)
common=$(cd "$(git rev-parse --git-common-dir)" && pwd -P)
name=$(basename "$workspace" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' -)
hash=$(printf %s "$workspace" | git hash-object --stdin | cut -c1-12)
printf 'WORKSPACE=%s\nGIT_COMMON=%s\nPROJECT=filamend-%s-%s\n' "$workspace" "$common" "$name" "$hash" > .devcontainer/.env

# In a worktree, .git is a file that points to the git directory. Read-write, the container could point it at a git
# directory of its own whose config the next host git command runs. In a normal checkout .git is the git directory,
# which compose.yaml already mounts read-only.
if [ -f .git ]; then
  # shellcheck disable=SC2016 # ${WORKSPACE} is for compose to fill in from .env
  printf 'services:\n  app:\n    volumes:\n      - ${WORKSPACE}/.git:${WORKSPACE}/.git:ro,z\n' > .devcontainer/compose.git.yaml
else
  printf 'services:\n  app: {}\n' > .devcontainer/compose.git.yaml
fi
