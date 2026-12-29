#!/bin/bash
# ./cast.sh [keep] [name...]: builds the cast of cast.ts into dist/<name>.glb. Needs out/suzu.bin (./make.sh Suzu).
set -eo pipefail; cd "$(dirname "$0")"; K=${1:-0.35}; shift || true; mkdir -p out dist; L=${@:-miko goro boro yuna oni golem kabu}; bad=0; pids=()
one() { node cast.mjs $1 && node glb.mjs ${1^} out/$1.bin dist/$1.glb $K $1; }
for n in $L; do one $n > out/cast_$n.log 2>&1 & pids+=($!:$n); while [ $(jobs -r | wc -l) -ge 4 ]; do sleep 0.3; done; done
for p in "${pids[@]}"; do wait ${p%%:*} || { echo "FAILED ${p#*:}"; tail -5 out/cast_${p#*:}.log; bad=1; }; done
for n in $L; do grep -hE "triangles,|validator" out/cast_$n.log | sed "s/, skins.*//"; done; exit $bad
