#!/bin/bash
# ./make.sh <Name> [keep]: builds ../<name>/models/<name>.ts into dist/<name>.glb, checks it, and takes pictures of it.
# keep: 0.35 gives about 100 000 triangles, 0.12 about a third of that, 1 keeps them all.
set -eo pipefail; cd "$(dirname "$0")"; N=$1; n=${N,,}; K=${2:-0.35}; mkdir -p out dist
echo "1/3 modelling, simulating, checking"; node bake.mjs ../$n/models/$n.ts out/$n.bin > out/$n.log 2>&1 || { grep -m5 -i error out/$n.log; exit 1; }
grep "^skirt" out/$n.log || true
if grep "^skirt" out/$n.log | grep -qv clear; then echo "STOP: skin comes through the cloth"; exit 1; fi
echo "2/3 unwrapping, painting, writing"; node glb.mjs $N out/$n.bin dist/$n.glb $K
echo "3/3 pictures"; node look.mjs dist/$n.glb dist/$n.png; echo "done: dist/$n.glb dist/$n.png"
