#!/bin/bash
# batir.sh linux|web <godot-cpp folder> <out folder>: builds the cloth extension. For web, emcc 4.0.10 must be on the PATH.
set -e; cd "$(dirname "$0")"; G=$2; O=$3; mkdir -p "$O"; INC="-I$G/include -I$G/gdextension -I$G/gen/include"; SRC="src/etoffe.cpp moteur/Flow.cpp moteur/Surfaces.cpp"
if [ "$1" = linux ]; then g++ -std=c++17 -O3 -march=x86-64-v3 -ffp-contract=off -shared -fPIC -w -include src/port.h $INC $SRC "$G/bin/libgodot-cpp.linux.template_release.x86_64.a" -lpthread -o "$O/etoffe.linux.so"
else em++ -std=c++17 -O3 -msimd128 -mavx2 -fPIC -w -sSIDE_MODULE=1 -sSUPPORT_LONGJMP=wasm -include src/port.h $INC $SRC "$G/bin/libgodot-cpp.web.template_release.wasm32.nothreads.a" -o "$O/etoffe.web.wasm"; fi; ls -la "$O"
