#!/bin/sh
# tools/many.sh games mode : four runs side by side
cd "$(dirname "$0")/.."; for i in 0 1 2 3; do node tools/playtest.js $1 $2 $((100+i*500)) > /tmp/tw$i.txt & done; wait; for i in 0 1 2 3; do grep -E "^wins|halfway" /tmp/tw$i.txt; done; grep -E "^(planner|quick|gard|buil|hunt|wand)" /tmp/tw0.txt
