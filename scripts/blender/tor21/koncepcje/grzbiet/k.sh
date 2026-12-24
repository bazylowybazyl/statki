#!/bin/sh
# Kontrola kontraktu i osobno uchwytów: k.sh [ile linii]
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; cd "$(dirname "$0")/../../../../.."
"$B" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/wspolne/kontrola.py -- koncepcja=grzbiet 2>&1 | tail -${1:-60} | cut -c1-300
