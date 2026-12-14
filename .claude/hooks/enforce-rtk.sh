#!/usr/bin/env bash
# PreToolUse hook for Bash: redirect plain git/ls/grep to rtk.
# Claude Code sends {"tool_name": ..., "tool_input": {"command": ...}} on stdin.
# Exit 2 blocks the call and feeds stderr back to Claude; other codes do not block.
INPUT=$(cat)
CMD=$(printf '%s' "$INPUT" | python3 -c "import sys,json;print(json.load(sys.stdin).get('tool_input',{}).get('command',''))" 2>/dev/null)

[[ -z "$CMD" || "$CMD" == rtk\ * ]] && exit 0
[[ "$CMD" == *'&&'* || "$CMD" == *'||'* || "$CMD" == *';'* || "$CMD" == *'|'* ]] && exit 0

case "$CMD" in
    git\ *|git) echo "Use: rtk $CMD" >&2; exit 2 ;;
    ls\ *|ls)   echo "Use: rtk $CMD" >&2; exit 2 ;;
    grep\ *)    echo "Use: rtk $CMD" >&2; exit 2 ;;
esac

exit 0
