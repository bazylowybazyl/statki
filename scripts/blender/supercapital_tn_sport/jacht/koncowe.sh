#!/bin/bash
# Komplet ujęć końcowych jachtu do .tmp/blender/supercapital-tn-sport/jacht/koncowe. Jeden render naraz.
# koncowe.sh [rufa] [całość] [pokład] [zbliżenia] [spokojne] — bez argumentów wszystkie grupy
cd "$(dirname "$0")/../../../.."
set -o pipefail
K=.tmp/blender/supercapital-tn-sport/jacht/koncowe
mkdir -p $K
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
F='^Fra|^$|Deprecat|use_nodes|^Blender|Saved|^Time'
r() { "$B" --background --factory-startup --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/jacht/scena.py -- kat=koncowe "$@" 2>&1 | grep -vE "$F"; }
for g in ${@:-rufa całość pokład zbliżenia spokojne}; do
  case $g in
    rufa) r szer=2200 probki=96 widoki=tyl,z-rufa || exit 1 ;;
    całość) r strugi szer=2400 probki=96 widoki=pocztowka,rejs,gra-lot,skos,z-silniki || exit 1 ;;
    spokojne) r jasno bezpos szer=2400 probki=64 widoki=gora,burta,przod,spod || exit 1 ;;
    zbliżenia) r szer=1920 probki=72 widoki=z-dach2,z-basen,z-hotel,z-galeria,z-biodro,z-burta,z-teatr,z-spod || exit 1 ;;
    pokład) r strugi szer=1920 probki=144 widoki=w-salon,w-basen,w-ogrod,w-rufa || exit 1 ;;
  esac
done
