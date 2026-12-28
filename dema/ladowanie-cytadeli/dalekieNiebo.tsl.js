// RZECZY W NIESKOŃCZONOŚCI (gwiazdy, tarcza Słońca, korona) na jednej, stałej głębi tuż przed daleką płaszczyzną kamery.
//
// Sfera ustawiona w prawdziwej odległości (8,5 promienia planety przy dalekiej płaszczyźnie w 9) dostawała we float32 głębię równą 1
// albo odrobinę większą, zależnie od `kamera.near` i kąta od środka kadru. Karta odcinała wtedy całe trójkąty kuli i na niebie
// zostawały kanciaste kawałki gwiazd. Teraz głębia nie zależy od near, odległości ani podziału kuli. O kolejności między tymi
// rzeczami decyduje `renderOrder`, więc żadna nie zapisuje głębi.
import { Fn, modelViewProjection, vec4 } from 'three/tsl';

/** O tyle głębia jest mniejsza od 1: pięć najmniejszych kroków float32. Grunt leży bliżej do near / 3e-7 metrów (przy near 0,4 m: 1300 km). */
export const ZAPAS = 3e-7;

/** Przypina materiał do dalekiej płaszczyzny: zasłania go wszystko, co stoi w scenie. */
export function naDalekiej(material) {
  material.vertexNode = Fn(() => { const p = modelViewProjection.toVar(); return vec4(p.xy, p.w.mul(1 - ZAPAS), p.w); })();
  material.depthTest = true;
  material.depthWrite = false;
  return material;
}
