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
// WŁASNA KULA: tylko materiały powierzchni ciał (`sunVisibility({ wlasnaKula })` — planeta, chmury, poświata, księżyc)
// wykluczają ciało, na którym leżą; okręty i reszta liczą każde ciało (bez cięcia strony dziennej — wzór ciągły).
//
// ZASIĘG: cień ciała słabnie z odległością od niego (`zasieg` w danych ciała, `src/gra/swiatlo/zasiegCienia.js`) i kończy się przed
// sąsiednią planetą. Bez danych ciało rzuca cień do `CIEN_CIAL.zasiegBezDanych` promieni.
//
// Lustro CPU `widocznoscSloncaCpu` (te same wzory, double) — na nim stoją testy i logika (światła własne w cieniu).
// Moduł bez Core3D (bez cyklu importów: Core3D → sunShadowMask → ten moduł): Core3D podaje się jako argument.
// ============================================================
import { Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, abs, acos, asin, atan, cameraWorldMatrix, clamp, cos, cross, dot, float, length, max, mix, modelViewMatrix, positionLocal, positionView, renderGroup, select, sqrt, uniform, varying, vec3, vec4 } from 'three/tsl';

/** Najwięcej ciał w shaderze (iloczyn po wszystkich, rozwinięty w grafie). */
export const CIEN_CIAL_MAX = 6;
/** Strojenie (CPU): grubość pierścienia powietrza = min(grubosc, 4 · hs) R; `zasiegKadru` [j.] — promień otoczenia oka, w którym
 *  ciało musi móc zasłonić Słońce, żeby dostać miejsce w shaderze (dalsze cienie — np. zaćmienie dalekiego księżyca — pomijane). */
export const CIEN_CIAL = Object.freeze({ warstwHs: 4, masaZachodu: 10, silaZachodu: 1, zasiegKadru: 60000, zasiegBezDanych: Object.freeze([20, 40]) });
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
  /** Zasięg cienia ciała i: x — pełny do, y — zero od [j. od środka ciała]. */
  zasieg: Object.freeze(Array.from({ length: CIEN_CIAL_MAX }, () => shared(new Vector2(0, 0)))),
  /** Poświata planety (ciało o największym rozmiarze kątowym z oka): xyz = środek − oko, w = promień (0 — brak). */
  poswiata: shared(new Vector4(0, 0, 0, 0)),
  /** Barwa poświaty: albedo ciała × światło Słońca (barwa × natężenie światła z mapą cienia). */
  poswiataBarwa: shared(new Vector3(0, 0, 0)),
  /** Światło Słońca gry: barwa × natężenie światła z mapą cienia (dla materiałów, które liczą światło same). */
  barwaSlonca: shared(new Vector3(0, 0, 0))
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
 * Rozmiar kątowy ciała i jego pierścienia powietrza z odległości dB: b = asin(R / dB) (w kuli: π / 2), bA = asin((R + h) / dB)
 * poza powłoką, w powłoce b + (π / 2 − asin(R / (R + h))) — ciągłe na granicy powłoki (bez „clamp → 90°”, który w powietrzu
 * dawał całą tarczę Słońca w barwie zachodu). CPU.
 */
export function katyCialaCpu(R, h, dB, out = [0, 0]) {
  const b = dB > R ? Math.asin(R / dB) : Math.PI / 2;
  const k = h > 0 ? Math.PI / 2 - Math.asin(R / (R + h)) : 0;
  out[0] = b; out[1] = dB > R + h ? Math.asin((R + h) / dB) : b + k;
  return out;
}
const _kb = [0, 0];

/**
 * Widoczność Słońca z punktu P (vec3, względem oka) — vec3. Kule i Słońce z uniformów (względem oka). GPU.
 * Bez cięcia strony dziennej: ciało zasłania, gdy jego tarcza (z pierścieniem powietrza) nachodzi na tarczę Słońca —
 * wzór jest ciągły przez terminator, horyzont wychodzi sam. `wlasnaKula` (> 0, w promieniach ciała) — TYLKO materiały
 * powierzchni ciał (planeta, chmury, poświata, księżyc): ciało nie zacienia punktu bliżej niż `wlasnaKula` · R od swojego
 * środka (terminator liczy ich własny model światła); okręty i reszta — bez wykluczenia.
 * Koszt: miejsce puste (R = 0) i ciało, którego tarcze nie mogą się nałożyć (tani test cosinusa przed `atan` / `acos`),
 * wychodzą gałęzią jednolitą / wczesną; przy wyłączonym cieniu — cała pętla.
 */
export function widocznoscSlonca3D(P, { wlasnaKula = 0 } = {}) {
  const U = cienCialUniforms;
  return Fn(() => {
    const p = vec3(P).toVar();
    const V = vec3(1.0).toVar();
    If(U.wlaczony.greaterThan(0.5), () => {
      const doS = vec3(U.slonce.xyz.sub(p)).toVar();
      const dS = float(max(length(doS), 1e-3)).toVar();
      const aS = float(asin(clamp(U.slonce.w.div(dS), 0.0, 1.0))).toVar();
      for (let i = 0; i < CIEN_CIAL_MAX; i++) {
        const B = U.cialo[i], A = U.atm[i], Z = U.zasieg[i];
        If(B.w.greaterThan(0.0), () => {
          const doB = vec3(B.xyz.sub(p)).toVar();
          const dB = float(max(length(doB), 1e-3)).toVar();
          const Rh = B.w.add(A.x);
          const b = float(select(dB.greaterThan(B.w), asin(clamp(B.w.div(dB), 0.0, 1.0)), float(Math.PI / 2))).toVar();
          const k = select(A.x.greaterThan(0.0), float(Math.PI / 2).sub(asin(clamp(B.w.div(Rh), 0.0, 1.0))), float(0.0));
          const bA = float(select(dB.greaterThan(Rh), asin(clamp(Rh.div(dB), 0.0, 1.0)), b.add(k))).toVar();
          // tani test: cos(odstępu) < cos(aS + bA) → tarcze rozłączne
          const cosC = dot(doS, doB).div(dS.mul(dB));
          const lim = aS.add(bA);
          let warunek = lim.greaterThanEqual(Math.PI).or(cosC.greaterThan(cos(lim))).and(dB.lessThan(Z.y));
          if (wlasnaKula > 0) warunek = warunek.and(dB.greaterThan(B.w.mul(wlasnaKula)));
          If(warunek, () => {
            const c = atan(length(cross(doS, doB)), dot(doS, doB));
            const fS = float(nakrycieTarcz(aS, b, c)).toVar();
            const fA = max(float(nakrycieTarcz(aS, bA, c)).sub(fS), 0.0);
            const t = vec3(float(1.0).sub(fS).sub(fA)).add(A.yzw.mul(fA));
            V.mulAssign(mix(clamp(t, 0.0, 1.0), vec3(1.0), clamp(dB.sub(Z.x).div(max(Z.y.sub(Z.x), 1.0)), 0.0, 1.0).toVar().pow2()));
          });
        });
      }
    });
    return V;
  })();
}

/**
 * Pozycja punktu CIAŁA NIEBIESKIEGO w układzie kamery, policzona w wierzchołku. Materiały ciał mają własny `vertexNode` (głębia: `odsunGlebie`,
 * `zGlebiaCiala`), a wtedy three odtwarza `positionView` w pikselu z rzutu i z daleka gubi odległość: ze 100 tys. km błąd sięga 14 tys. km.
 * Punkt lądował za planetą, w jej własnym cieniu, i na tarczy zostawały czarne plamy. Jeden węzeł, żeby materiał miał jeden varying.
 */
export const WIDOK_CIALA = varying(modelViewMatrix.mul(vec4(positionLocal, 1.0)).xyz, 'vWidokCiala');

/** Pozycja fragmentu względem oka kamery w osiach świata (obrót kamery × `widok`; tylko fragmenty siatek). Ciała: `WIDOK_CIALA`. */
export function pozycjaWzglOka(widok = positionView) {
  return cameraWorldMatrix.mul(vec4(widok, 0.0)).xyz;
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
  ciala: Array.from({ length: CIEN_CIAL_MAX }, () => ({ x: 0, y: 0, z: 0, R: 0, atm: 0, zasieg: [0, 0], tint: [1, 1, 1], albedo: [0.12, 0.12, 0.12], id: '' })),
  n: 0,
  // WSZYSTKIE ciała klatki (bez odsiewu otoczenia oka i bez limitu miejsc shadera) — lustro CPU nie zależy od kamery
  wszystkie: [], nWszystkich: 0,
  zasieg: 0,
  poswiata: { id: '' },
  stat: { kandydaci: 0, wybrane: 0, odrzucone: 0 }
};
const _BIALY = Object.freeze([1, 1, 1]);

// Dane ciał z gry (planety: id, środek w SCENIE, promień, grubość powietrza, barwa zachodu, albedo) — dopasowanie tarcz
// zgłoszonych w klatce po środku. Ciało bez wpisu (księżyce, małe ciała) — bez atmosfery, albedo szare.
let _dane = [];
/**
 * Dane ciał z gry: lista { id, x, y (scena), R, atm (grubość powietrza [j.]), tint [3], albedo [3], zasieg [pełny do, zero od] }.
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

function zasiegCiala(dane, R, out) {
  const z = dane && dane.zasieg, b = CIEN_CIAL.zasiegBezDanych;
  out[0] = z ? z[0] : b[0] * R; out[1] = z ? z[1] : b[1] * R;
}
/** Ile cienia zostaje w odległości d od środka ciała: 1 w jego okolicy, 0 za końcem zasięgu. Lustro wzoru w shaderze. */
export function silaCieniaCpu(d, zasieg) {
  if (!zasieg || !(zasieg[1] > 0)) return 1;
  const t = Math.min(1, Math.max(0, (d - zasieg[0]) / Math.max(zasieg[1] - zasieg[0], 1)));
  return 1 - t * t;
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
  const sdx = s.x - ox, sdy = s.y - oy, sdz = s.z - oz;
  const dSe = Math.max(1e-3, Math.sqrt(sdx * sdx + sdy * sdy + sdz * sdz));
  // otoczenie oka rośnie z oddaleniem kamery (near kamery gry = 10% odległości oka od celu → 3 × ta odległość): przy dalekim
  // kadrze cień planety na ringu, księżycu i budowlach nie znika (AGENT: stały promień 60 tys. j. gasił go po oddaleniu)
  const zas = Math.max(CIEN_CIAL.zasiegKadru, 30 * (Number(cam.near) || 0));
  S.zasieg = zas;
  let nW = 0;
  const aSe = Math.asin(Math.min(1, s.R / dSe)), mS = Math.asin(Math.min(1, zas / dSe));
  S.stat.odrzucone = 0;
  let najw = -1, najwKat = 0;       // poświata planety: ciało o największym rozmiarze kątowym z oka (także bez cienia w kadrze)
  for (let i = 0; i < n; i++) {
    const R = D[i * 4 + 2];
    if (!(R > 0) || D[i * 4 + 3] < 0.5) continue;
    // tarcza z obrazu soczewki warpa / haka obrazu (oś smugi ≠ środek tarczy) — nie rzuca cienia 3D
    if (srcZ && (Math.abs(srcZ[i * 3 + 1]) > 1 || Math.abs(srcZ[i * 3 + 2]) > 1)) continue;
    const z = srcZ ? srcZ[i * 3] : 0;
    const dx = D[i * 4] - ox, dy = D[i * 4 + 1] - oy, dz = z - oz;
    const d = Math.max(1e-3, Math.sqrt(dx * dx + dy * dy + dz * dz));
    if (R / d > najwKat) { najwKat = R / d; najw = i; }
    // czy ciało może zasłonić Słońce gdziekolwiek w otoczeniu oka (`zasiegKadru`): odstęp kątowy z oka < suma rozmiarów
    // kątowych (z pierścieniem powietrza) + zapas na przesunięcie punktu o promień otoczenia
    const dane = dopasujDane(D[i * 4], D[i * 4 + 1], R);
    const bA = katyCialaCpu(R, dane ? Number(dane.atm) || 0 : 0, d, _kb)[1];
    const wc = S.wszystkie[nW] || (S.wszystkie[nW] = { x: 0, y: 0, z: 0, R: 0, atm: 0, tint: _BIALY, zasieg: [0, 0] });
    wc.x = D[i * 4]; wc.y = D[i * 4 + 1]; wc.z = z; wc.R = R; wc.atm = dane ? Number(dane.atm) || 0 : 0; wc.tint = dane && dane.tint ? dane.tint : _BIALY;
    zasiegCiala(dane, R, wc.zasieg);
    nW++;
    const kat = Math.atan2(Math.sqrt((sdy * dz - sdz * dy) ** 2 + (sdz * dx - sdx * dz) ** 2 + (sdx * dy - sdy * dx) ** 2), sdx * dx + sdy * dy + sdz * dz);
    if (d - zas > wc.zasieg[1]) { S.stat.odrzucone++; continue; }      // jego cień kończy się przed otoczeniem oka
    const mB = Math.asin(Math.min(1, zas / d));
    if (aSe + bA + mS + mB < Math.PI && kat > aSe + bA + mS + mB) { S.stat.odrzucone++; continue; }
    _kand.push(R / d);
    _kand.push(i);
  }
  S.nWszystkich = nW;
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
    if (q >= w) { c.R = 0; U.cialo[q].value.set(0, 0, 0, 0); U.atm[q].value.set(0, 0, 0, 0); U.zasieg[q].value.set(0, 0); continue; }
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
    zasiegCiala(dane, c.R, c.zasieg);
    U.zasieg[q].value.set(c.zasieg[0], c.zasieg[1]);
  }
  S.n = w;
  S.stat.kandydaci = m; S.stat.wybrane = w;
  // poświata planety: największe ciało z oka × światło Słońca sceny
  const sl = C._sunShadowLight;
  if (sl && sl.color) { const k = Number(sl.intensity) || 0; U.barwaSlonca.value.set(sl.color.r * k, sl.color.g * k, sl.color.b * k); }
  if (najw >= 0 && sl && sl.color) {
    const k = Number(sl.intensity) || 0;
    const x = D[najw * 4], y = D[najw * 4 + 1], z = srcZ ? srcZ[najw * 3] : 0, R = D[najw * 4 + 2];
    const dane = dopasujDane(x, y, R), al = dane && dane.albedo ? dane.albedo : [0.12, 0.12, 0.12];
    S.poswiata.id = dane ? dane.id : '';
    U.poswiata.value.set(x - ox, y - oy, z - oz, R);
    U.poswiataBarwa.value.set(al[0] * sl.color.r * k, al[1] * sl.color.g * k, al[2] * sl.color.b * k);
  } else {
    S.poswiata.id = '';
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
 * LUSTRO CPU (te same wzory, double): widoczność Słońca w punkcie SCENY (x, y, z) → [r, g, b]. Liczy po WSZYSTKICH ciałach
 * klatki (`STAN_CIENIA.wszystkie`), nie po miejscach shadera — wynik nie zależy od położenia kamery.
 * Bez `stan` — stan ostatniej klatki (`STAN_CIENIA`); w testach — własny { slonce, ciala, n }.
 * `out` — tablica wyniku (bez alokacji).
 */
export function widocznoscSloncaCpu(x, y, z, stan = STAN_CIENIA, out = [1, 1, 1], { wlasnaKula = 0 } = {}) {
  out[0] = 1; out[1] = 1; out[2] = 1;
  const s = stan.slonce;
  if (!s || !(s.R > 0)) return out;
  const sx = s.x - x, sy = s.y - y, sz = (s.z || 0) - z;
  const dS = Math.max(Math.sqrt(sx * sx + sy * sy + sz * sz), 1e-3);
  const aS = Math.asin(Math.min(1, s.R / dS));
  // stan gry: wszystkie ciała klatki (niezależnie od kamery); stan własny testów: { slonce, ciala, n }
  const lista = Array.isArray(stan.wszystkie) && stan.nWszystkich != null ? stan.wszystkie : stan.ciala;
  const n = lista === stan.wszystkie ? stan.nWszystkich : (stan.n ?? stan.ciala.length);
  for (let i = 0; i < n; i++) {
    const c = lista[i];
    if (!(c.R > 0)) continue;
    const bx = c.x - x, by = c.y - y, bz = (c.z || 0) - z;
    const dB = Math.max(Math.sqrt(bx * bx + by * by + bz * bz), 1e-3);
    if (wlasnaKula > 0 && dB <= c.R * wlasnaKula) continue;
    const sila = silaCieniaCpu(dB, c.zasieg);
    if (!(sila > 0)) continue;
    katyCialaCpu(c.R, c.atm || 0, dB, _kb);
    const b = _kb[0], bA = _kb[1];
    const cx = sy * bz - sz * by, cy = sz * bx - sx * bz, cz = sx * by - sy * bx;
    const ang = Math.atan2(Math.sqrt(cx * cx + cy * cy + cz * cz), sx * bx + sy * by + sz * bz);
    if (aS + bA < Math.PI && ang >= aS + bA) continue;
    const fS = nakrycieTarczCpu(aS, b, ang);
    const fA = Math.max(0, nakrycieTarczCpu(aS, bA, ang) - fS);
    const t = c.tint || [1, 1, 1];
    for (let k = 0; k < 3; k++) out[k] *= 1 - sila * (1 - Math.min(1, Math.max(0, 1 - fS - fA + fA * t[k])));
  }
  return out;
}

/** Luminancja wyniku lustra CPU. */
export function luminancjaCpu(v) { return v[0] * LUM[0] + v[1] * LUM[1] + v[2] * LUM[2]; }
