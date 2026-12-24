#!/bin/bash
# r.sh [parametry zdjecia.py] — kadry miasta rozrywki; log w .tmp/miasto-rozrywki/projekt/log.txt
cd "$(dirname "$0")/../../../../.."; export PYTHONIOENCODING=utf-8; L=.tmp/miasto-rozrywki/projekt/log.txt; K=scripts/blender/tor21/koncepcje/miasto-rozrywki
python $K/kolejka.py podpory && python $K/swiatla.py > /dev/null && python $K/pasazerowie.py > /dev/null || exit 1      # miejsca masztów, mapy liter i sylwetki ludzi: Blender ich nie policzy
"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/koncepcje/miasto-rozrywki/zdjecia.py -- "$@" > $L 2>&1; K=$?
grep -vE "^\[przyroda|^Fra:|^Saved|^Blender" $L | tail -${LINII:-45} | cut -c1-400; exit $K
