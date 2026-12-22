#!/bin/bash
# Komplet ujęć końcowych do .tmp/blender/supercapital-tn-sport/koncowe: najpierw kosmos z płomieniami, potem spokojne tło. Jeden render naraz.
cd "$(dirname "$0")/../../.."
set -o pipefail
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
S=scripts/blender/supercapital_tn_sport/scena.py
F='^Fra|^$|Deprecat|use_nodes|^Blender|Saved|^Time'
"$B" --background --factory-startup --python-exit-code 1 -P $S -- kat=koncowe pre=lot- strugi szer=2400 probki=160 widoki=gra-lot,gra2,skos,dziob,rufa,tyl 2>&1 | grep -vE "$F" || exit 1
"$B" --background --factory-startup --python-exit-code 1 -P $S -- kat=koncowe jasno bezpos szer=2400 probki=160 widoki=gora,gra,burta,przod,spod,z-biodro,z-mostek,z-rdzen,z-silniki,z-maska,z-wlot,z-poklad 2>&1 | grep -vE "$F" || exit 1
