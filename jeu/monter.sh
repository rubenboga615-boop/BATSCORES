#!/bin/bash
# bash monter.sh <place: folder with terrain.json, maison.glb, tex/> <build folder> <folder with the two built cloth engines>: puts the game together there. Godot 4.5.1.
set -e; I=$(cd "$(dirname "$0")"; pwd); P=$1; B=$2; mkdir -p "$B/tex"
cp "$I"/*.gd "$I"/*.gdshader "$I"/*.tscn "$I"/project.godot "$I"/export_presets.cfg "$I"/../game/*.gd "$I"/../game/*.gdshader "$I"/../web/dist/suzu.glb "$I"/../astre/astre.glb "$I"/../astre/epees.glb "$B/"; cp "$P/terrain.json" "$P/maison.glb" "$B/"; cp "$P"/tex/{bois,briques,herbe,metal,pierre,tissu}_diff.jpg "$B/tex/"
# The cloth: its cut comes from the character, its engine from threadfit/batir.sh, built beforehand into $3.
python3 "$I/../threadfit/tisser.py" "$B/suzu.glb" "$B"; cp "$I/../threadfit/etoffe.gdextension" "$3"/etoffe.linux.so "$3"/etoffe.web.wasm "$B/"
