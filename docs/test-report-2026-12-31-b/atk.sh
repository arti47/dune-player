#!/bin/sh
# one attack by $1 ("Ilesa Vane" or "House Soldier"), shot name $2, extra pre-steps after
cd "$(dirname "$0")"
WHO="$1"; SHOT="$2"; shift 2
./d.sh "tap:$WHO attacks" wait:500 "$@" "tap:Roll defender" wait:600 "tap:Roll attack" wait:700 state "shot:$SHOT" "tap:Apply hit" "tap:Bank" wait:600 state | cut -c1-400 | grep -i "→\|HIT\|MISS\|Bank\|Apply\|tapped\|TO ACT\|turn:\|Defeat\|MOMENTUM [0-9]\|THREAT [0-9]\|DEFEATED\|won\|Scores\|lasting\|Resist" | grep -v "^\[fields\]"
