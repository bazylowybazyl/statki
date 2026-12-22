#!/bin/bash
# Budowa, zapis sceny .blend, kontrola siatek i prześwitów wież. Kod 1, gdy coś nie przechodzi.
cd "$(dirname "$0")/../../.."
set -o pipefail
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
S=scripts/blender/supercapital_tn_sport
W=.tmp/blender/supercapital-tn-sport
"$B" --background --factory-startup --python-exit-code 1 -P $S/scena.py -- zapis > $W/zapis.log 2>&1 || { tail -25 $W/zapis.log; exit 1; }
grep -E "^model|Saved|poprawiona" $W/zapis.log
kod=0
"$B" --background $W/supercapital-tn-sport.blend --python-exit-code 1 -P $S/kontrola.py 2>&1 | grep -vE "^Blender|^$|Read blend" || kod=1
"$B" --background $W/supercapital-tn-sport.blend --python-exit-code 1 -P $S/wieze.py 2>&1 | grep -vE "^Blender|^$|Read blend|pełny obrót" || kod=1
exit $kod
