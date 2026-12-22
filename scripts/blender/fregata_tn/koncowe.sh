#!/bin/bash
# Końcowe obrazy fregaty, po kolei: scena i ujęcia, kontrola, porównanie w jednej skali, plansza, obrót.
# Z katalogu repozytorium: scripts/blender/fregata_tn/koncowe.sh [ujecia] [kontrola] [porownanie] [plansza] [obrot]   (bez nazw: wszystko)
BL="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.2/blender.exe}"
K=scripts/blender/fregata_tn
B() { "$BL" --background --factory-startup --python-exit-code 1 -P "$@"; }
[ $# -eq 0 ] && set -- ujecia kontrola porownanie plansza obrot
for e in "$@"; do
  echo "== $e $(date +%H:%M:%S)"
  case $e in
    ujecia) B $K/scena.py -- zapis strugi pre=final- szer=1920 probki=28 widoki=gra,dziob,gora,gra2,przod,tyl,mostek,kanal,rdzen,biodro,rufa,burta,spod ;;
    kontrola) B $K/kontrola.py ;;
    porownanie) B $K/porownanie.py -- szer=2400 probki=24 ;;
    plansza) python $K/plansza.py ;;
    obrot) B $K/obrot.py -- klatki=72 szer=1280 probki=20 ;;
  esac || { echo "BŁĄD w etapie $e"; exit 1; }
done
echo "== koniec $(date +%H:%M:%S)"
