// ============================================================
// CIEŃ CIAŁ NIEBIESKICH W 3D (nowa gra, `Core3D.jedenSwiat`; zadanie 2026-12-14 — słowa użytkownika: „Planety — muszą
// rzucać ogromny cień, w którym statki są czarne i rozświetla je własne światło”).
//
// ANALITYCZNA widoczność tarczy Słońca z punktu, zasłanianej przez kule (planety, księżyce, małe ciała): rozmiar kątowy
// Słońca a i ciała b z punktu, odstęp kątowy środków c → ułamek tarczy Słońca zakryty tarczą ciała (pole soczewki dwóch
// kół — umbra, półcień i antumbra za wierzchołkiem stożka cienia wychodzą z tego samego wzoru: tarcza ciała mniejsza od
// tarczy Słońca zakrywa najwyżej (b / a)²). Ciało z atmosferą (`src/data/atmosferyPlanet.js`) ma pierścień powietrza
// (b … b_atm): część tarczy Słońca widziana przez niego przechodzi z barwą zachodu (`barwaZachodu` — przepuszczalność
// z barwy rozpraszania), więc okręt wchodzący w cień Ziemi dostaje na chwilę pomarańczowo-czerwone światło, a brzeg cienia
// ma co najmniej szerokość grubości powietrza. Ciało bez atmosfery — brzeg z samej geometrii.
// Wynik: vec3 (przepuszczalność z barwą; 1 — pełne słońce, 0 — umbra). Iloczyn po ciałach.
//
// DUŻE LICZBY: świat sięga dziesiątek mln j. — do shadera idą TYLKO wektory względem OKA kamery tego renderu (CPU w double,
// `aktualizujCienCial` po `syncCamera`), pozycja odbiorcy = obrót kamery × `positionView` (wzór `PassShadowNode`).
// Do `CIEN_CIAL_MAX` ciał o największym rozmiarze kątowym z oka (zgłoszenia tarcz `Core3D.pushShaftDiscWorld` z tej
// klatki — w jednym świecie środek kuli w płaszczyźnie gry i prawdziwy promień).
//
// WŁASNA KULA: ciało nie zacienia punktów na swojej powierzchni (do 1,02 R — powierzchnia, chmury, gryz) ani punktów
// po stronie Słońca względem swojego środka (strona dzienna) — planeta liczy swój terminator sama.
//
// Lustro CPU `widocznoscSloncaCpu` (te same wzory, double) — na nim stoją testy i logika (światła własne w cieniu).
// Moduł bez Core3D (bez cyklu importów: Core3D → sunShadowMask → ten moduł): Core3D podaje się jako argument.
// ============================================================
import { Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, abs, acos, asin, atan, cameraWorldMatrix, clamp, cross, dot, float, length, max, positionView, renderGroup, select, sqrt, uniform, vec3, vec4 } from 'three/tsl';

/** Najwięcej ciał w shaderze (iloczyn po wszystkich, rozwinięty w grafie). */
export const CIEN_CIAL_MAX = 6;
/** Strojenie (CPU): własna kula do 1 + `wlasnaKula` R bez cienia; grubość pierścienia powietrza = min(grubosc, 4 · hs) R. */
export const CIEN_CIAL = Object.freeze({ wlasnaKula: 0.02, warstwHs: 4, masaZachodu: 10, silaZachodu: 1 });
const LUM = [0.2126, 0.7152, 0.0722];

// Wspólne uniformy (grupa renderu — jeden zapis na render dla wszystkich materiałów). Wektory od zer (pułapka 46).
const shared = (value, type) => uniform(value, type).setGroup(renderGroup);
export const cienCialUniforms = Object.freeze({
  /** 1 — cień ciał liczony (przełącznik w grze i ważne dane klatki), 0 — zawsze pełne słońce. */
  wlaczony: shared(0),
  /** Słońce: xyz = środek − oko [j.], w = promień. */
  slonce: shared(new Vector4(0, 0, 0, 0)),
  /** Ciało i: xyz = środek − oko, w = promień (0 — puste miejsce). */
  cialo: Object.freeze(Array.from({ length: CIEN_CIAL_MAX }, () => shared(new Vector4(0, 0, 0, 0)))),
  /** Atmosfera ciała i: x = grubość pierścienia powietrza [j.], yzw = barwa przepuszczalności zachodu. */
  atm: Object.freeze(Array.from({ length: CIEN_CIAL_MAX }, () => shared(new Vector4(0, 0, 0, 0)))),
  /** Poświata planety (ciało o największym rozmiarze kątowym z oka): xyz = środek − oko, w = promień (0 — brak). */
  poswiata: shared(new Vector4(0, 0, 0, 0)),
  /** Barwa poświaty: albedo ciała × światło Słońca (barwa × natężenie światła z mapą cienia). */
  poswiataBarwa: shared(new Vector3(0, 0, 0))
});

// ─── wzory (wspólne dla GPU i CPU — te same kroki) ───────────────────────────────────────────────
/**
 * Ułamek tarczy o promieniu kątowym a zakryty tarczą b przy odstępie środków c (płasko, kąty w rad). CPU.
 */
export function nakrycieTarczCpu(a, b, c) {
  if (!(a > 0) || !(b > 0)) return 0;
  if (c >= a + b) return 0;
  if (c <= Math.abs(a - b)) return b >= a ? 1 : (b * b) / (a * a);
  const cc = Math.max(c, 1e-9);
  const k1 = Math.min(1, Math.max(-1, (cc * cc + a * a - b * b) / (2 * cc * a)));
  const k2 = Math.min(1, Math.max(-1, (cc * cc + b * b - a * a) / (2 * cc * b)));
  const s = Math.max(0, (-cc + a + b) * (cc + a - b) * (cc - a + b) * (cc + a + b));
  const pole = a * a * Math.acos(k1) + b * b * Math.acos(k2) - 0.5 * Math.sqrt(s);
  return Math.min(1, Math.max(0, pole / (Math.PI * a * a)));
}

// GPU: funkcja wklejana (bez setLayout — pułapki 1 / 35), bez gałęzi: wynik przez select.
function nakrycieTarcz(a, b, c) {
  const cc = max(c, 1e-7);
  const k1 = clamp(cc.mul(cc).add(a.mul(a)).sub(b.mul(b)).div(cc.mul(a).mul(2.0).max(1e-12)), -1.0, 1.0);
  const k2 = clamp(cc.mul(cc).add(b.mul(b)).sub(a.mul(a)).div(cc.mul(b).mul(2.0).max(1e-12)), -1.0, 1.0);
  const s = max(cc.negate().add(a).add(b).mul(cc.add(a).sub(b)).mul(cc.sub(a).add(b)).mul(cc.add(a).add(b)), 0.0);
  const pole = a.mul(a).mul(acos(k1)).add(b.mul(b).mul(acos(k2))).sub(sqrt(s).mul(0.5));
  const czesc = clamp(pole.div(a.mul(a).mul(Math.PI).max(1e-12)), 0.0, 1.0);
  const wewn = select(b.greaterThanEqual(a), float(1.0), b.mul(b).div(a.mul(a).max(1e-12)));
  return select(c.greaterThanEqual(a.add(b)), float(0.0), select(c.lessThanEqual(abs(a.sub(b))), wewn, czesc));
}

/**
 * Barwa przepuszczalności zachodu z danych atmosfery (CPU): exp(−β · gęstość · masa), znormalizowana do najjaśniejszej
 * składowej (Ziemia: pomarańcz → czerwień, Mars: chłodny błękit — zachody Marsa są niebieskie).
 */
export function barwaZachodu(atm) {
  if (!atm || !atm.beta) return [1, 1, 1];
  const m = CIEN_CIAL.masaZachodu * (atm.gestosc || 0.2);
  const t = atm.beta.map((b) => Math.exp(-b * m));
  const pk = Math.max(t[0], t[1], t[2], 1e-6);
  return t.map((v) => v / pk * CIEN_CIAL.silaZachodu);
}

/**
 * Widoczność Słońca z punktu P (vec3, względem oka) — vec3. Kule i Słońce z uniformów (względem oka). GPU.
 * Wynik = 1 przy wyłączonym cieniu ciał.
 */
export function widocznoscSlonca3D(P) {
  const U = cienCialUniforms;
  return Fn(() => {
    const p = vec3(P).toVar();
    const V = vec3(1.0).toVar();
    // gałąź jednolita (uniform): przy wyłączonym cieniu pętla nie kosztuje (A/B kosztu w grze)
    If(U.wlaczony.greaterThan(0.5), () => {
    const doS = vec3(U.slonce.xyz.sub(p)).toVar();
    const dS = float(max(length(doS), 1e-3)).toVar();
    const aS = float(asin(clamp(U.slonce.w.div(dS), 0.0, 1.0))).toVar();
    for (let i = 0; i < CIEN_CIAL_MAX; i++) {
      const B = U.cialo[i], A = U.atm[i];
      const doB = vec3(B.xyz.sub(p)).toVar();
      const dB = float(max(length(doB), 1e-3)).toVar();
      const b = asin(clamp(B.w.div(dB), 0.0, 1.0));
      const bA = asin(clamp(B.w.add(A.x).div(dB), 0.0, 1.0));
      const c = atan(length(cross(doS, doB)), dot(doS, doB));
      const fS = float(nakrycieTarcz(aS, b, c)).toVar();
      const fA = max(float(nakrycieTarcz(aS, bA, c)).sub(fS), 0.0);
      // własna kula (powierzchnia ciała) i strona dzienna — bez cienia tego ciała; puste miejsce (R = 0) — też
      const odB = p.sub(B.xyz);
      const liczy = B.w.greaterThan(0.0)
        .and(dB.greaterThan(B.w.mul(1 + CIEN_CIAL.wlasnaKula)))
        .and(dot(odB, U.slonce.xyz.sub(B.xyz)).lessThan(0.0));
      const t = vec3(float(1.0).sub(fS).sub(fA)).add(A.yzw.mul(fA));
      V.mulAssign(select(liczy, clamp(t, 0.0, 1.0), vec3(1.0)));
    }
    });
    return V;
  })();
}

/** Pozycja fragmentu względem oka kamery w osiach świata (obrót kamery × positionView; tylko fragmenty siatek). */
export function pozycjaWzglOka() {
  return cameraWorldMatrix.mul(vec4(positionView, 0.0)).xyz;
}

/** float: luminancja przepuszczalności (sunVisibility() w trybie 3D). */
export function luminancjaWidocznosci(V) {
  return dot(vec3(V), vec3(...LUM));
}

// ─── stan CPU i aktualizacja klatki ──────────────────────────────────────────────────────────────
/** Stan ostatniej klatki (scena, double): Słońce, ciała w shaderze, oko. Lustro CPU czyta go wprost. */
export const STAN_CIENIA = {
  wlaczony: true,                // przełącznik w grze „Cień planet”
  aktywny: false,                // dane klatki ważne (jeden świat, Słońce)
  oko: [0, 0, 0],
  slonce: { x: 0, y: 0, z: 0, R: 0 },
  ciala: Array.from({ length: CIEN_CIAL_MAX }, () => ({ x: 0, y: 0, z: 0, R: 0, atm: 0, tint: [1, 1, 1], albedo: [0.12, 0.12, 0.12], id: '' })),
  n: 0,
  stat: { kandydaci: 0, wybrane: 0 }
};

// Dane ciał z gry (planety: id, środek w SCENIE, promień, grubość powietrza, barwa zachodu, albedo) — dopasowanie tarcz
// zgłoszonych w klatce po środku. Ciało bez wpisu (księżyce, małe ciała) — bez atmosfery, albedo szare.
let _dane = [];
/**
 * Dane ciał z gry: lista { id, x, y (scena), R, atm (grubość powietrza [j.]), tint [3], albedo [3] }.
 * Woła moduł strony (`src/gra/swiatlo/`) raz przy starcie.
 */
export function ustawDaneCial(lista) { _dane = Array.isArray(lista) ? lista.slice() : []; }
export function daneCial() { return _dane; }

function dopasujDane(x, y, R) {
  for (let i = 0; i < _dane.length; i++) {
    const d = _dane[i];
    const dx = d.x - x, dy = d.y - y, tol = Math.max(2, R * 0.01);
    if (dx * dx + dy * dy <= tol * tol && Math.abs(d.R - R) <= Math.max(2, R * 0.05)) return d;
  }
  return null;
}

const _kand = [];     // [rozmiar kątowy, indeks tarczy] — bez alokacji po rozgrzaniu
const _oko = new Vector3();
/**
 * Po `syncCamera` (kamera TEGO renderu): Słońce i do `CIEN_CIAL_MAX` ciał o największym rozmiarze kątowym z oka →
 * uniformy względem oka. Core3D — argument (tarcze klatki `shaftDiscs`, kamera passa gry), `sun` — Słońce gry
 * (`RenderWorld.sun`: x, y gry, r). Woła `Core3D.render()` przy `jedenSwiat`.
 */
export function aktualizujCienCial(C, sun, kamera = null) {
  const U = cienCialUniforms, S = STAN_CIENIA;
  const cam = kamera || C.cameraPersp;
  if (!cam || !sun || !(Number(sun.r) > 0)) { S.aktywny = false; U.wlaczony.value = 0; return; }
  _oko.setFromMatrixPosition(cam.matrixWorld);
  const ox = _oko.x, oy = _oko.y, oz = _oko.z;
  S.oko[0] = ox; S.oko[1] = oy; S.oko[2] = oz;
  const s = S.slonce;
  s.x = Number(sun.x) || 0; s.y = -(Number(sun.y) || 0); s.z = 0; s.R = Number(sun.r);
  U.slonce.value.set(s.x - ox, s.y - oy, s.z - oz, s.R);
  // kandydaci: tarcze tej klatki (środek kuli w płaszczyźnie gry — jeden świat), rozmiar kątowy z oka
  const D = C.shaftDiscs, srcZ = C.shaftDiscSrc, n = Math.min(C.shaftDiscCount | 0, D ? D.length / 4 : 0);
  _kand.length = 0;
  for (let i = 0; i < n; i++) {
    const R = D[i * 4 + 2];
    if (!(R > 0) || D[i * 4 + 3] < 0.5) continue;
    const z = srcZ ? srcZ[i * 3] : 0;
    const dx = D[i * 4] - ox, dy = D[i * 4 + 1] - oy, dz = z - oz;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    _kand.push(R / Math.max(d, R));
    _kand.push(i);
  }
  // wybór największych (sortowanie przez wstawianie par — kilkanaście ciał)
  const m = _kand.length / 2;
  for (let i = 1; i < m; i++) {
    const k = _kand[i * 2], j0 = _kand[i * 2 + 1];
    let j = i - 1;
    while (j >= 0 && _kand[j * 2] < k) { _kand[(j + 1) * 2] = _kand[j * 2]; _kand[(j + 1) * 2 + 1] = _kand[j * 2 + 1]; j--; }
    _kand[(j + 1) * 2] = k; _kand[(j + 1) * 2 + 1] = j0;
  }
  const w = Math.min(CIEN_CIAL_MAX, m);
  for (let q = 0; q < CIEN_CIAL_MAX; q++) {
    const c = S.ciala[q];
    if (q >= w) { c.R = 0; U.cialo[q].value.set(0, 0, 0, 0); U.atm[q].value.set(0, 0, 0, 0); continue; }
    const i = _kand[q * 2 + 1];
    c.x = D[i * 4]; c.y = D[i * 4 + 1]; c.z = srcZ ? srcZ[i * 3] : 0; c.R = D[i * 4 + 2];
    const dane = dopasujDane(c.x, c.y, c.R);
    c.id = dane ? dane.id : '';
    c.atm = dane ? Number(dane.atm) || 0 : 0;
    const t = dane && dane.tint ? dane.tint : null;
    c.tint[0] = t ? t[0] : 1; c.tint[1] = t ? t[1] : 1; c.tint[2] = t ? t[2] : 1;
    const al = dane && dane.albedo ? dane.albedo : null;
    c.albedo[0] = al ? al[0] : 0.12; c.albedo[1] = al ? al[1] : 0.12; c.albedo[2] = al ? al[2] : 0.12;
    U.cialo[q].value.set(c.x - ox, c.y - oy, c.z - oz, c.R);
    U.atm[q].value.set(c.atm, c.tint[0], c.tint[1], c.tint[2]);
  }
  S.n = w;
  S.stat.kandydaci = m; S.stat.wybrane = w;
  // poświata planety: największe ciało z oka (pierwsze po sortowaniu) × światło Słońca sceny
  const sl = C._sunShadowLight;
  if (w > 0 && sl && sl.color) {
    const c = S.ciala[0], k = Number(sl.intensity) || 0;
    U.poswiata.value.set(c.x - ox, c.y - oy, c.z - oz, c.R);
    U.poswiataBarwa.value.set(c.albedo[0] * sl.color.r * k, c.albedo[1] * sl.color.g * k, c.albedo[2] * sl.color.b * k);
  } else {
    U.poswiata.value.set(0, 0, 0, 0);
    U.poswiataBarwa.value.set(0, 0, 0);
  }
  S.aktywny = true;
  U.wlaczony.value = S.wlaczony ? 1 : 0;
}

/** Przełącznik w grze „Cień planet” (na żywo — uniform). */
export function ustawCienCial(wl) {
  STAN_CIENIA.wlaczony = !!wl;
  cienCialUniforms.wlaczony.value = STAN_CIENIA.wlaczony && STAN_CIENIA.aktywny ? 1 : 0;
}

/**
 * LUSTRO CPU (te same wzory, double): widoczność Słońca w punkcie SCENY (x, y, z) → [r, g, b].
 * Bez `stan` — stan ostatniej klatki (`STAN_CIENIA`); w testach — własny { slonce, ciala, n }.
 * `out` — tablica wyniku (bez alokacji).
 */
export function widocznoscSloncaCpu(x, y, z, stan = STAN_CIENIA, out = [1, 1, 1]) {
  out[0] = 1; out[1] = 1; out[2] = 1;
  const s = stan.slonce;
  if (!s || !(s.R > 0)) return out;
  const sx = s.x - x, sy = s.y - y, sz = (s.z || 0) - z;
  const dS = Math.max(Math.sqrt(sx * sx + sy * sy + sz * sz), 1e-3);
  const aS = Math.asin(Math.min(1, s.R / dS));
  const n = stan.n ?? stan.ciala.length;
  for (let i = 0; i < n; i++) {
    const c = stan.ciala[i];
    if (!(c.R > 0)) continue;
    const bx = c.x - x, by = c.y - y, bz = (c.z || 0) - z;
    const dB = Math.max(Math.sqrt(bx * bx + by * by + bz * bz), 1e-3);
    if (dB <= c.R * (1 + CIEN_CIAL.wlasnaKula)) continue;
    // strona dzienna: (P − B) · (S − B) ≥ 0
    if ((-bx) * (s.x - c.x) + (-by) * (s.y - c.y) + (-bz) * ((s.z || 0) - (c.z || 0)) >= 0) continue;
    const b = Math.asin(Math.min(1, c.R / dB));
    const bA = Math.asin(Math.min(1, (c.R + (c.atm || 0)) / dB));
    const cx = sy * bz - sz * by, cy = sz * bx - sx * bz, cz = sx * by - sy * bx;
    const ang = Math.atan2(Math.sqrt(cx * cx + cy * cy + cz * cz), sx * bx + sy * by + sz * bz);
    const fS = nakrycieTarczCpu(aS, b, ang);
    const fA = Math.max(0, nakrycieTarczCpu(aS, bA, ang) - fS);
    const t = c.tint || [1, 1, 1];
    for (let k = 0; k < 3; k++) out[k] *= Math.min(1, Math.max(0, 1 - fS - fA + fA * t[k]));
  }
  return out;
}

/** Luminancja wyniku lustra CPU. */
export function luminancjaCpu(v) { return v[0] * LUM[0] + v[1] * LUM[1] + v[2] * LUM[2]; }
