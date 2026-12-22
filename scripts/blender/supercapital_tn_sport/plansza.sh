#!/bin/bash
# Plansza w jednej skali: okręt, Bellator i supercapital Marsa, z podpisami i podziałką. Wynik: koncowe/plansza.png i plansza-szyk.png.
cd "$(dirname "$0")/../../.."
set -o pipefail
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
"$B" --background --factory-startup --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/plansza.py -- px=1 probki=128 2>&1 | grep -E "^(sport|mars|bellator|gora|burta|szyk|Error|Trace)" || exit 1
python -B scripts/blender/supercapital_tn_sport/plansza_podpisy.py
