#!/usr/bin/env bash
# Obraz dworca na scenie ringu: render.sh <nazwa> <gra:x | oko=… cel=… fov=…> [szer=1920 probki=64 …]
#   render.sh kanal gra:-26000 szer=1600         kadr gry za okrętem w x (układ „koniec_a”, metry)
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; R="$(cd "$(dirname "$0")/../../.." && pwd -W)"
G="$(cd "$(git -C "$R" rev-parse --git-common-dir)/.." && pwd -W)"
export TOR21_DANE="${TOR21_DANE:-$G/.tmp/blender/tor21/baza}" TOR21_WYNIKI="${TOR21_WYNIKI:-$R/.tmp/dworzec21/obrazy}"
n="$1"; shift; a=()
for q in "$@"; do case "$q" in gra:*) x="${q#gra:}"; a+=("oko=$((x-3388)),0,5235" "cel=$x,0,3866" "fov=50" "okret=$x");; *) a+=("$q");; esac; done
case " ${a[*]} " in *" m="*) ;; *) a+=("m=koniec_a");; esac
"$B" -b --factory-startup --python-exit-code 1 --python "$R/scripts/blender/tor21/wspolne/render.py" -- koncepcja=dworzec widok=zblizenie nazwa="$n" "${a[@]}" 2>&1 | grep -v "^Fra:\|^Saved\|^$\|^Blender\|quit" 
