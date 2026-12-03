// ============================================================
// Kwady efektów w kamerach 3D gry (gra 3D, 2026-09-29) — wspólne węzły TSL.
//
// Efekty gry (pociski, smugi, wiązki, cząstki broni i rakiet) budują kwady w płaszczyźnie XY sceny —
// kamera z góry patrzy na nie prostopadle. W kamerze 3D (free3d) płaski kwad widać z boku jako kreskę,
// więc:
//   • kwad okrągły (błysk, iskra, dym) — przesunięcia wierzchołków w płaszczyźnie KADRU: billboardOffset(ox, oy)
//   • kwad wzdłuż kierunku (smuga, pocisk, wiązka) — oś wzdłuż kierunku 3D, szerokość prostopadle do
//     niego i do kierunku patrzenia: streakAcross(dir3, perp2)
// W kamerze klasycznej uBill3D = 0 — węzły dają dokładnie dawny wynik (osie X / Y sceny), obraz bez zmian.
// Uniformy globalne (jeden zestaw na grę), ustawia je Core3D.syncCamera raz na render.
// ============================================================
import { uniform, vec3, normalize, cross, mix, length, select } from 'three/tsl';
import { Vector2, Vector3 } from 'three/webgpu';

export const billboard3DUniforms = {
  uBill3D: uniform(0).setName('fxBill3D'),
  uCamRight: uniform(new Vector3(1, 0, 0)).setName('fxCamRight'),
  uCamUp: uniform(new Vector3(0, 1, 0)).setName('fxCamUp'),
  uCamFwd: uniform(new Vector3(0, 0, -1)).setName('fxCamFwd'),
  // KAMERA POCHYLONA (audyt efektów 2026-12-03): przesunięcie w scenie na jednostkę „z warstwy ponad z obrazu” —
  // tk = −tg(tilt) · (sin roll, cos roll); z góry i w kamerach 3D (0, 0). Wektor od zer (pułapka 46).
  uTiltK: uniform(new Vector2(0, 0)).setName('fxTiltK'),
  // Kamera pochylona: 1 / cos(tilt), inaczej 0. Róg kwadu do kamery (billboardOffset, streakAcross) przesuwany wzdłuż
  // promienia ścięcia (uCamFwd) do wysokości środka — w kadrze ten sam, głębia płaska jak warstwa: przechylony kwad
  // (oś „góra” ma składową z = sin tilt) schodził dolną połową pod ściśniętą głębię modeli i kadłub zasłaniał duże
  // błyski i kule (audyt efektów 2026-12-03, etap 2). Kamery 3D (perspektywa) i z góry — 0, wynik jak dawniej.
  uTiltFlat: uniform(0).setName('fxTiltFlat')
};

/**
 * Z WARSTWY → Z OBRAZU przy kamerze pochylonej (ścięcie rzutu: punkt na wysokości z leży w kadrze 0,64·z wyżej). Efekty
 * trzymają z jako kolejność głębi (warstwa: pociski 14, pule broni 15, rakiety 44 + h, błyski 90…), a obraz ma leżeć na
 * wysokości ZDARZENIA (płaszczyzna gry, lufa, pokład, wysokość rakiety). Przesunięcie wierzchołka w scenie o
 * dz · tk, dz = z_warstwy − z_obrazu, kładzie punkt warstwy w kadrze dokładnie tam, gdzie punkt na z_obrazu; głębia
 * bez zmian. Z góry i w kamerach 3D tk = 0 — wynik bit w bit jak dawniej. dz — węzeł float (stała puli albo per instancja).
 */
export function tiltLayerShift(dz) {
  return vec3(billboard3DUniforms.uTiltK.mul(dz), 0.0);
}

/** CPU: przesunięcie warstw kamery pochylonej (Core3D.syncCamera): tk = −tg(tilt) · (sin roll, cos roll); bez pochylenia 0. */
export function setTiltLayerShift(kx, ky, flat = 0) {
  billboard3DUniforms.uTiltK.value.set(kx, ky);
  billboard3DUniforms.uTiltFlat.value = flat;
}

/** CPU: bieżące tk (x, y) — moduły liczące pozycje efektów na CPU (out = { x, y }). */
export function tiltLayerK(out = { x: 0, y: 0 }) {
  const v = billboard3DUniforms.uTiltK.value;
  out.x = v.x; out.y = v.y;
  return out;
}

/** Przesunięcie wierzchołka kwadu okrągłego: (ox, oy) w osiach sceny (klasyczna) albo kadru (3D) → vec3. */
export function billboardOffset(ox, oy) {
  const U = billboard3DUniforms;
  const flat = vec3(ox, oy, 0.0);
  const bill = U.uCamRight.mul(ox).add(U.uCamUp.mul(oy));
  // kamera pochylona: róg wzdłuż promienia do z środka (uTiltFlat = 1 / cos; fwd.z = −cos) — w kadrze bez zmian
  const billFlat = bill.add(U.uCamFwd.mul(bill.z.mul(U.uTiltFlat)));
  return mix(flat, billFlat, U.uBill3D);
}

/**
 * Oś szerokości smugi: w kamerze klasycznej prostopadła w płaszczyźnie (perp2 = (−d.y, d.x)), w 3D
 * prostopadła do kierunku 3D i kierunku patrzenia (smuga zawsze szeroka w kadrze). dir3 jednostkowy.
 */
export function streakAcross(dir3, perp2) {
  const U = billboard3DUniforms;
  const c = cross(dir3, U.uCamFwd);
  const l = length(c);
  const bill = select(l.greaterThan(1e-4), c.div(l.max(1e-4)), U.uCamRight);
  const a = normalize(bill);
  // kamera pochylona: oś szerokości wzdłuż promienia do z = 0 (szerokość w kadrze bez zmian, głębia płaska)
  return mix(vec3(perp2, 0.0), a.add(U.uCamFwd.mul(a.z.mul(U.uTiltFlat))), U.uBill3D);
}

/** CPU: stan kamery (Core3D.syncCamera). free — kamera 3D; right / up / fwd — osie kamery w świecie. */
export function setBillboard3DCamera(free, right, up, fwd) {
  const U = billboard3DUniforms;
  U.uBill3D.value = free ? 1 : 0;
  if (free) {
    U.uCamRight.value.copy(right);
    U.uCamUp.value.copy(up);
    U.uCamFwd.value.copy(fwd);
  } else {
    U.uCamRight.value.set(1, 0, 0);
    U.uCamUp.value.set(0, 1, 0);
    U.uCamFwd.value.set(0, 0, -1);
  }
}
