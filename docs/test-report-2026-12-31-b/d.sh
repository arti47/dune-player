#!/bin/sh
cd "$(dirname "$0")" && node drive.cjs "$@" 2>&1 | grep -v "console warning\] Cloud\|ERR_FAILED"
