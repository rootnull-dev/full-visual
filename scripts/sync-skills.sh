#!/usr/bin/env bash
# Mirror every canonical skill in skills/<name>/ into .claude/skills/<name>/ and .agents/skills/<name>/
# (plain copies, not symlinks, so both Claude Code and Codex read identical files).
# Only directories whose names exist under skills/ are replaced; anything else already in the
# destination folders (e.g. the third-party remotion-* skills) is left untouched.
set -euo pipefail
cd "$(dirname "$0")/.."

shopt -s nullglob
names=()
for src in skills/*/; do
  name="$(basename "$src")"
  if [[ ! -f "skills/$name/SKILL.md" ]]; then
    echo "skip   skills/$name (no SKILL.md)" >&2
    continue
  fi
  names+=("$name")
done

if [[ ${#names[@]} -eq 0 ]]; then
  echo "no skills found under skills/" >&2
  exit 1
fi

for dest in .claude/skills .agents/skills; do
  mkdir -p "$dest"
  for name in "${names[@]}"; do
    target="$dest/$name"
    if [[ -L "$target" ]]; then rm -f "$target"; fi
    rm -rf "$target"
    cp -R "skills/$name" "$target"
    find "$target" -name .DS_Store -delete
  done
  echo "synced ${#names[@]} skill(s) → $dest"
done
