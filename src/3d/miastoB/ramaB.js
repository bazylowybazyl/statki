// PALMA NOVA — RAMA MIASTA W SHADERZE i wspólne wartości klatki dla wszystkich części obrazu.
// Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md („Osie”, „Kształt modułu obrazu”).
//
// Rama: X lot, Y kosmos, Z góra, zero na osi kanału w planie x = X0. Siatki stoją w grupie `RingStocznia:B`, którą klej
// (`src/gra/miastoB/modul.js`) obraca i przesuwa w scenie. Wartości ustawia klej raz na klatkę, części tylko czytają.
import { Vector2, Vector3 } from 'three/webgpu';
import { float, renderGroup, uniform, vec2, vec3 } from 'three/tsl';

const u = (v, nazwa) => uniform(v).setName(nazwa).setGroup(renderGroup);

/** Wspólne uniformy. `r` — promień osi kanału [m], reszta w umowie. */
export function utworzRameB(uklad) {
  const r = uklad.orbita.r, kurs = uklad.kurs0;
  return {
    r: u(r, 'mbR'), krzywizna: u(1 / r, 'mbKrzywizna'),
    slonce: u(new Vector3(0, 0, 1), 'mbSlonce'), oko: u(new Vector3(), 'mbOko'),
    czas: u(0, 'mbCzas'), noc: u(0, 'mbNoc'),
    obrot: u(new Vector2(Math.cos(kurs), Math.sin(kurs)), 'mbObrot')
  };
}

/**
 * Punkt ramy bez krzywizny → prawdziwe miejsce na ringu. `p` = (X, Y, Z) z X = x − X0 [m po łuku], Y = −2160 − g, Z = −419 + h.
 * Szereg zamiast sinusa: na końcach miasta kąt to 0,003, błąd poniżej milimetra, a duży promień nie gubi cyfr we float32.
 */
export function zagnij(W, p) {
  const q = vec3(p).toVar(), a = q.x.mul(W.krzywizna).toVar(), a2 = a.mul(a).toVar();
  const bok = q.y.mul(W.krzywizna).add(1).toVar();
  return vec3(q.x.mul(bok).mul(float(1).sub(a2.div(6))), q.y.sub(q.x.mul(a).mul(bok).mul(.5).mul(float(1).sub(a2.div(12)))), q.z);
}
/** Ten sam obrót co `zagnij`, dla kierunków (normalna, styczna) w miejscu X. */
export function zagnijKierunek(W, v, X) {
  const n = vec3(v).toVar(), a = float(X).mul(W.krzywizna).toVar(), c = float(1).sub(a.mul(a).mul(.5));
  return vec3(n.x.mul(c).add(n.y.mul(a)), n.y.mul(c).sub(n.x.mul(a)), n.z);
}

/** Kierunek z ramy miasta w osie sceny (światła gry, `swiatloRingu().walka`, `swiatloPortu`) i z powrotem. */
export function doSceny(W, v) {
  const n = vec3(v).toVar(), o = W.obrot;
  return vec3(vec2(n.x.mul(o.x).sub(n.y.mul(o.y)), n.x.mul(o.y).add(n.y.mul(o.x))), n.z);
}
export function zeSceny(W, v) {
  const n = vec3(v).toVar(), o = W.obrot;
  return vec3(vec2(n.x.mul(o.x).add(n.y.mul(o.y)), n.y.mul(o.x).sub(n.x.mul(o.y))), n.z);
}

/** Miejsce względem oka w osiach sceny z punktu ramy (już zagiętego): argument `rel` świateł gry. */
export const wzgledemOka = (W, p) => doSceny(W, vec3(p).sub(W.oko));

/** Plan (x, g, h) z punktu ramy bez krzywizny: do wzorów, które liczą w metrach planu. `x` jest przesunięte o X0. */
export const planB = (p) => vec3(p.x, p.y.negate().sub(2160), p.z.add(419));
