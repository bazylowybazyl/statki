// Budowa miasta na planecie — nakładki narzędzi (siatka, komórki stref, podgląd) leżą na ziemi, a ziemię zakrywa las. W teście
// głębi stają o `ILE` m bliżej oka, w tym samym miejscu ekranu: widać je przez korony, ale nie przez budynek przed nimi.
// Na zabudowanej ziemi lasu nie ma, a takie przesunięcie zakryłoby niskie domy aż po dachy. Tam nakładka zostaje przy gruncie:
// `las` — 1 tam, gdzie rosną drzewa, 0 na zabudowanej ziemi (węzeł, domyślnie wszędzie 1).
import { cameraProjectionMatrix, float, length, max, positionView, vec4 } from 'three/tsl';

const ILE = 26;

export function nadLasem(material, las = float(1)) {
  material.vertexNode = cameraProjectionMatrix.mul(vec4(positionView.mul(max(float(0.35), float(1).sub(las.mul(ILE).div(max(length(positionView), 1))))), 1));
  return material;
}
