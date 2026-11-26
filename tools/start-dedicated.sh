#!/bin/sh
set -eu
cd "$(dirname "$0")"
export FZGTNH_PUBLIC_ROOT="${FZGTNH_PUBLIC_ROOT:-$PWD/public}"
export FZGTNH_QUEST_ROOT="${FZGTNH_QUEST_ROOT:-$PWD/questbook}"
export FZGTNH_WORLD_DIR="${FZGTNH_WORLD_DIR:-$PWD/world}"
exec node ./server.mjs