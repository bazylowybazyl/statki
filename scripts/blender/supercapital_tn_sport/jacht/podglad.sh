#!/bin/bash
# Szybkie podglądy złożone w arkusz .tmp/blender/supercapital-tn-sport/jacht/out/<przedrostek>.jpg
# podglad.sh <przedrostek> <widoki po przecinku> <szer> <kolumny> [opcje scena.py, np. jasno bezpos kam=nazwa:x:y:z:az:el:szer]
cd "$(dirname "$0")/../../../.."
P=$1; V=$2; S=$3; K=$4; shift 4
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
"$B" --background --factory-startup --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/jacht/scena.py -- widoki=$V szer=$S pre=$P- "$@" 2>&1 | grep -vE "^Fra|Saved:|^$|Deprecat|use_nodes|^Blender" | tail -40
L=""; for v in ${V//,/ }; do L="$L $P-$v"; done
python -B scripts/blender/supercapital_tn_sport/jacht/arkusz.py $P.jpg $K $S $L
