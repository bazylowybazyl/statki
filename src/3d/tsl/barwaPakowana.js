// src/3d/tsl/barwaPakowana.js
//
// BARWA SPAKOWANA W JEDNĄ LICZBĘ rekordu instancji (2026-10-20, barwa pyłu z powierzchni — src/3d/surfaceColor.js):
// liniowe RGB 0..1 → 8 bitów na kanał z PIERWIASTKA wartości (ciemne barwy pyłu skał, albedo 0,05–0,3, dostają gęstsze
// stopnie), liczba całkowita r + 256·g + 65536·b < 2²⁴ — float32 atrybutu trzyma ją dokładnie, a dzielenia przez potęgi
// dwójki w shaderze są dokładne. Dla rekordów, w których brakuje pól na drugą barwę (kłąb lądowania odłamka, dym osady).
// CPU: pakujBarwe / rozpakujBarweCpu (lustro), TSL: rozpakujBarwe (węzeł wklejany — bez setLayout).
import { floor, vec3 } from 'three/tsl';

const q8 = (x) => Math.round(Math.sqrt(Math.min(1, Math.max(0, Number(x) || 0))) * 255);

/** Liniowe RGB (0..1) → jedna liczba całkowita < 2²⁴. */
export function pakujBarwe(r, g, b) {
  return q8(r) + q8(g) * 256 + q8(b) * 65536;
}

/** Lustro CPU rozpakujBarwe (testy). */
export function rozpakujBarweCpu(f, out = [0, 0, 0]) {
  const v = Math.max(0, Math.round(Number(f) || 0));
  const b = Math.floor(v / 65536);
  const rest = v - b * 65536;
  const g = Math.floor(rest / 256);
  const r = rest - g * 256;
  out[0] = (r / 255) * (r / 255); out[1] = (g / 255) * (g / 255); out[2] = (b / 255) * (b / 255);
  return out;
}

/** Węzeł TSL: liczba z pakujBarwe → vec3 liniowe RGB. */
export function rozpakujBarwe(f) {
  const bq = floor(f.mul(1 / 65536));
  const rest = f.sub(bq.mul(65536.0));
  const gq = floor(rest.mul(1 / 256));
  const rq = rest.sub(gq.mul(256.0));
  const c = vec3(rq, gq, bq).mul(1 / 255);
  return c.mul(c);
}
