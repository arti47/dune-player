#!/bin/sh
# re-enter the character wizard draft after the page reload between invocations
cd "$(dirname "$0")" && node drive.cjs "tap:Start" "tap:Next" "tap:Build my own" "tap:Carry on" "$@" 2>&1 | grep -v "console warning\] Cloud\|ERR_FAILED"
