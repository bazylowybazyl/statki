#!/bin/bash
# Plansza w jednej skali: fregata, niszczyciel, jacht i Bellator, z podpisami i podziałką. Wynik: koncowe/plansza.png i plansza-szyk.png.
cd "$(dirname "$0")/../../../.."
set -o pipefail
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
"$B" --background --factory-startup --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/jacht/plansza.py -- "$@" 2>&1 | grep -E "^(fregata|niszczyciel|jacht|bellator|gora|burta|szyk|Error|Trace|  File)" || exit 1
python -B scripts/blender/supercapital_tn_sport/jacht/plansza_podpisy.py
