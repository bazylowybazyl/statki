// ============================================================
// SMUGI SŁOŃCA („god rays”, crepuscular rays) — nowa gra (`Core3D.jedenSwiat`), Słońce nowe.
//
// Słowa użytkownika 2026-12-14: „patrzę na słońce, przed kamerą jest statek — chcę mieć piękne shafty”; 2026-12-15 (do
// zrzutów z gry, odrzucony wachlarz rundy 5): „nie ma ich, ruszę lekko kamerę i jest dużo, ale jakby w 2D, a nie 3D”.
//
// Technika (runda 6 — CIEŃ BRYŁY W PRZESTRZENI EKRANU): MASKA BIEGUNOWA wokół środka tarczy, oś promienia liniowo w tarczy
// (`SMUGI_MASKA.wTarczy` tekseli), dalej logarytmicznie do końca mgiełki (`zasiegSmug`). Trzy kernele compute na liście
// `extra` passa compute bloomu (bez passów renderu i celów — reguła `core3d`), tekstury stałego rozmiaru:
//   1 MASKA (KATY × PROMIENIE): PUSTKA E w punkcie (θ, ρ) — 4 odczyty alfy sceny wzdłuż promienia teksela (`pustkaZAlfy`:
//     niebo / tarcza — 1, nieprzezroczyste — 0, dym i krawędzie MSAA — ułamek; poza kadrem — pusto).
//   2 PRZEPUSZCZALNOŚĆ DROGI wzdłuż każdego kąta: P(θ, ρ) = Π E od brzegu tarczy na zewnątrz — co raz zasłonięte, zostaje
//     w cieniu do końca promienia (światło nie wychodzi znów za okrętem). Kanały: ostry, ±1,2° i ±7° po kącie (średnie
//     sąsiednich kątów — półcień rosnący z odległością), w — średnia pustki tarczy wzdłuż kąta D. Źródło = widoczna część
//     całej tarczy (stan): T = (1 − zasłonięta część tarczy) · P. Bez zasłon E = 1 i T = 1 DOKŁADNIE.
//   3 STAN (compute(1)): zasłonięta część MGIEŁKI (ważona jej jasnością i polem pierścienia) i tarczy, wygładzone w czasie.
// „Uber” (`smugiWUber`): T w pikselu (ostry przy tarczy → miękki dalej), własna pustka piksela (sylwetka). Blask mnoży
// przez nie poświatę (ciemne kliny) i dokłada MGIEŁKĘ × T (ośrodek, w którym widać jasne pasy i cienie brył), obecność
// mgiełki gładka z zasłoniętej części — bez progów.
// Koszt i liczby: `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`.
// ============================================================
import { PUSTKA_BRZEG_PX, PUSTKA_PRZEJSCIE_PX, PUSTKA_ZAPAS, SMUGI_TUNE, ZNACZNIK_PUSTKI, ZNACZNIK_TARCZY, mgielka } from './slonceWybory.js';
import { StorageTexture, StorageBufferAttribute, HalfFloatType, RGBAFormat, LinearFilter, ClampToEdgeWrapping, RepeatWrapping, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, Return, atan, clamp, cos, exp, float, int, length, log, max, min, mix, select,
  sin, smoothstep, storage, texture, textureStore, uint, uniform, uv, uvec2, vec2, vec3, vec4, instanceIndex
} from 'three/tsl';

/** Rozmiar maski biegunowej: kąty × promienie; `wTarczy` — teksele promienia w tarczy (liniowo), reszta — log. */
export const SMUGI_MASKA = Object.freeze({ katy: 1024, promienie: 128, wTarczy: 32 });
/** Półcień po kącie: kanał środkowy i szeroki — krok [°] i liczba próbek z każdej strony (symetrycznie). */
export const SMUGI_ROZMYCIE = Object.freeze({ srodkowy: [0.6, 2], szeroki: [1.0, 7] });
/** Próbki alfy sceny na teksel maski (wzdłuż promienia). */
const PROBKI = 4;
const DWA_PI = Math.PI * 2;
const T1 = SMUGI_MASKA.wTarczy / SMUGI_MASKA.promienie;
const LN_MIN = Math.log(1.6);

function celSmug(nazwa) {
  const t = new StorageTexture(SMUGI_MASKA.katy, SMUGI_MASKA.promienie);
  t.type = HalfFloatType;
  t.format = RGBAFormat;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.wrapS = RepeatWrapping;        // kąt — okresowy
  t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.mipmapsAutoUpdate = false;
  t.name = nazwa;
  return t;
}

// ── LUSTRA CPU (testy: `tests/smugiSlonca.test.mjs`) — te same wzory co kernele i „uber” ──
/** Kąt [rad] teksela maski `i` (kernel maski): środek teksela, od −π. */
export const katTeksela = (i) => (i + 0.5) * DWA_PI / SMUGI_MASKA.katy - Math.PI;
/** u tekstury dla kierunku piksela (dx, dy) od środka tarczy, y w górę („uber”: atan2 / 2π + 0,5). */
export const uKierunku = (dx, dy) => Math.atan2(dy, dx + 1e-12) / DWA_PI + 0.5;
/** ρ [promienie tarczy] dla położenia t ∈ [0, 1] na osi promienia maski (`lnK` = ln ρ końca, ≥ ln 1,6). */
export function rhoZT(t, lnK) {
  const l = Math.max(lnK, LN_MIN);
  return t < T1 ? t / T1 : Math.exp((t - T1) / (1 - T1) * l);
}
/** Odwrotność `rhoZT` (obcięta do [0, 1] — za końcem poświaty N stałe). */
export function tZRho(rho, lnK) {
  const l = Math.max(lnK, LN_MIN);
  const t = rho < 1 ? rho * T1 : T1 + (1 - T1) * Math.log(Math.max(rho, 1)) / l;
  return Math.min(Math.max(t, 0), 1);
}
/**
 * PRZEPUSZCZALNOŚĆ DROGI wzdłuż jednego kąta (kanał ostry) — lustro kerneli 1 i 2: `pustka(ρ)` — pustka sceny (0–1),
 * `lnK` — ln ρ końca. Zwraca { T: Float64Array tekseli (teksel j = iloczyn pustki od brzegu do końca teksela; w tarczy
 * 1), D — średnia pustki tarczy wzdłuż kąta }.
 */
export function profilTCpu(pustka, lnK) {
  const NR = SMUGI_MASKA.promienie, NT = SMUGI_MASKA.wTarczy;
  const T = new Float64Array(NR);
  let sD = 0, P = 1;
  for (let j = 0; j < NR; j++) {
    let e = 0;
    for (let k = 0; k < PROBKI; k++) e += pustka(rhoZT((j + (k + 0.5) / PROBKI) / NR, lnK));
    e *= 1 / PROBKI;
    if (j < NT) { sD += e; T[j] = 1; } else { P *= e; T[j] = P; }
  }
  return { T, D: sD / NT };
}

/** Odczyt profilu w ρ jak w „uber” (liniowo między środkami tekseli, obcięcie do brzegów). */
export function odczytTCpu(profil, rho, lnK) {
  const NR = SMUGI_MASKA.promienie;
  const x = tZRho(rho, lnK) * NR - 1;          // teksel j trzyma T(t = (j + 1) / NR); środek teksela w x = j
  const xc = Math.min(Math.max(x, 0), NR - 1);
  const j = Math.floor(xc), f = xc - j;
  return profil[j] * (1 - f) + profil[Math.min(j + 1, NR - 1)] * f;
}

// t osi promienia → v tekstury (teksel j trzyma wartość na końcu teksela, t = (j + 1) / NR)
const vZT = (t) => clamp(t.sub(0.5 / SMUGI_MASKA.promienie), 0.5 / SMUGI_MASKA.promienie, 1 - 0.5 / SMUGI_MASKA.promienie);
// TSL: ρ z t i t z ρ (lustra rhoZT / tZRho)
const rhoT = (t, lnK) => select(t.lessThan(T1), t.div(T1), exp(t.sub(T1).div(1 - T1).mul(lnK)));
const tRho = (rho, lnK) => clamp(select(rho.lessThan(1.0), rho.mul(T1), log(max(rho, 1.0)).div(lnK).mul(1 - T1).add(T1)), 0.0, 1.0);
// pustka z alfy (lustro `pustkaZAlfy`): w rzucie tarczy skala znacznika tarczy, poza nią i w pasie `PUSTKA_BRZEG_PX` px
// przy brzegu — nieba; `rPx` — promień rzutu tarczy w px
const pustkaTSL = (a, rho, rPx) => {
  const od = float(1.0).sub(float(PUSTKA_BRZEG_PX + PUSTKA_PRZEJSCIE_PX).div(rPx));
  return mix(
    clamp(float(1.0).sub(a).div(1 - ZNACZNIK_TARCZY), 0.0, 1.0),
    clamp(float(1.0).sub(a).div((1 - ZNACZNIK_PUSTKI) * PUSTKA_ZAPAS), 0.0, 1.0),
    smoothstep(od, od.add(float(PUSTKA_PRZEJSCIE_PX).div(rPx)), rho));
};
// promień rzutu tarczy [px]: R [pół wysokości kadru] / (2 / H) = R · tg(pół FOV) / kąt piksela
const promienPx = (R, uPar) => max(R.mul(uPar.x).div(max(uPar.w, 1e-9)), 1e-3);

/** Profil mgiełki w TSL (lustro `mgielka`, slonceWybory.js): `re` — odległość od brzegu tarczy [pół wysokości kadru]. */
export function mgielkaTSL(re) {
  const T = SMUGI_TUNE;
  const r = max(re, 0.0);
  return exp(r.negate().div(T.mgielkaZasieg)).mul(1 - T.mgielkaRdzenUdzial)
    .add(exp(r.negate().div(T.mgielkaRdzen)).mul(T.mgielkaRdzenUdzial))
    .mul(float(1.0).sub(smoothstep(T.mgielkaKoniecOd, T.mgielkaKoniec, r)));
}

/**
 * Smugi przy blasku `B` (`utworzBlaskSlonca`): tekstury, uniformy, bufor stanu i 3 kernele. `sceneTexture` — bufor sceny
 * (po rozwiązaniu MSAA), `bezpieczny` — siatka NaN / Inf (`hdrBezpieczny`, podana przez Core3D). Wynik w `B.smugi`.
 * Uniformy (wektory od zer — pułapka 46): `uKier` (xyz — kierunek do środka Słońca w osiach kamery; w — promień kątowy
 * rysowanej tarczy), `uPar` (x — tg pół FOV, y — szer. / wys., z — 1 = przerwa w smugach przed tym renderem: stan bez
 * wygładzania, w — kąt piksela sceny), `uSila` (x — jasność mgiełki [HDR], y — ciemne, z — 1 = smugi w tym renderze,
 * w — podgląd narzędzi), `uKsztalt` (y — zasięg kontrastu klinów [pół wysokości kadru]), `uPosw` (x — ln ρ końca maski).
 */
export function zbudujSmugiSlonca(B, sceneTexture, bezpieczny) {
  const NA = SMUGI_MASKA.katy, NR = SMUGI_MASKA.promienie, NT = SMUGI_MASKA.wTarczy;
  const attr = new StorageBufferAttribute(new Float32Array([0, 0, 0, 0]), 4);
  const S = {
    uKier: uniform(new Vector4(0, 0, 0, 0)),
    uPar: uniform(new Vector4(0, 0, 0, 0)),
    uSila: uniform(new Vector4(0, 0, 0, 0)),
    uKsztalt: uniform(new Vector4(0, 0, 0, 0)),
    uPosw: uniform(new Vector4(0, 0, 0, 0)),
    maska: celSmug('slonceSmugi.maska'),
    suma: celSmug('slonceSmugi.suma'),
    scena: sceneTexture,
    bezpieczny,
    bufor: attr,
    stanRW: storage(attr, 'vec4', 1).setName('slonceSmugiStan'),
    stanRO: storage(attr, 'vec4', 1).toReadOnly().setName('slonceSmugiStanOdczyt'),
    kernele: [],
    odczyt: null
  };
  const { uPar, uPosw } = S;
  const uvZP = (q) => vec2(q.x.div(uPar.y).mul(0.5).add(0.5), float(0.5).sub(q.y.mul(0.5)));
  const lnK = max(uPosw.x, LN_MIN);

  // 1) MASKA biegunowa: pustka E
  {
    const out = S.maska;
    S.kernele.push(Fn(() => {
      If(instanceIndex.greaterThanEqual(uint(NA * NR)), () => { Return(); });
      const i = instanceIndex.mod(uint(NA)).toVar();
      const j = instanceIndex.div(uint(NA)).toVar();
      const th = float(i).add(0.5).mul(DWA_PI / NA).sub(Math.PI).toVar();
      const kier = vec2(cos(th), sin(th)).toVar();
      const s = vec2(B.uBlask.x, B.uBlask.y).toVar();
      const R = max(B.uBlask.z, 1e-5).toVar();
      const rPx = promienPx(R, uPar).toVar();
      const L = lnK.toVar();
      const fj = float(j);
      const e = float(0.0).toVar();
      for (let k = 0; k < PROBKI; k++) {
        const rk = rhoT(fj.add((k + 0.5) / PROBKI).div(NR), L).toVar();
        const q = s.add(kier.mul(R.mul(rk))).toVar();
        const uvS = uvZP(q).toVar();
        const p = float(1.0).toVar();
        If(uvS.x.greaterThanEqual(0.0).and(uvS.y.greaterThanEqual(0.0)).and(uvS.x.lessThanEqual(1.0)).and(uvS.y.lessThanEqual(1.0)), () => {
          p.assign(pustkaTSL(bezpieczny(texture(sceneTexture, uvS)).a, rk, rPx));
        });
        e.addAssign(p);
      }
      e.mulAssign(1 / PROBKI);
      textureStore(out, uvec2(i, j), vec4(e, 0.0, 0.0, 1.0));
    })().compute(NA * NR).setName('slonceSmugiMaska'));
  }

  // 2) PRZEPUSZCZALNOŚĆ DROGI po ρ: dla każdego kąta i jego sąsiadów (półcień) iloczyn pustki od brzegu tarczy na
  //    zewnątrz P i średnia pustki tarczy wzdłuż kąta D; zapis (P ostry, P ±1,2°, P ±7°, D ostry). Źródło w „uber” to
  //    widoczna część CAŁEJ tarczy (stan), więc światło gaśnie płynnie z widocznością tarczy, a kształt cienia daje P
  {
    const wej = texture(S.maska, vec2(0));
    const out = S.suma;
    const [kM, nM] = SMUGI_ROZMYCIE.srodkowy, [kW, nW] = SMUGI_ROZMYCIE.szeroki;
    const przes = [0];
    for (let k = 1; k <= nM; k++) przes.push(k * kM / 360, -k * kM / 360);
    const nSr = przes.length;                      // 0 i ±k·kM — kanał środkowy
    for (let k = 1; k <= nW; k++) przes.push(k * kW / 360, -k * kW / 360);
    const szer = [0, ...przes.slice(nSr).map((_, x) => nSr + x)];   // 0 i ±k·kW — kanał szeroki
    S.kernele.push(Fn(() => {
      If(instanceIndex.greaterThanEqual(uint(NA)), () => { Return(); });
      const i = instanceIndex.toVar();
      const u0 = float(i).add(0.5).div(NA).toVar();
      const sD = przes.map(() => float(0.0).toVar());
      const P = przes.map(() => float(1.0).toVar());
      Loop({ start: int(0), end: int(NR), type: 'int', condition: '<' }, ({ i: j }) => {
        const v = float(j).add(0.5).div(NR).toVar();
        const wTarczy = j.lessThan(int(NT));
        const nTarczy = float(min(j.add(1), int(NT)));
        const T = przes.map((o, k) => {
          const e = texture(wej, vec2(u0.add(o), v)).r.toVar();
          sD[k].addAssign(select(wTarczy, e, float(0.0)));
          P[k].mulAssign(select(wTarczy, float(1.0), e));
          return P[k];
        });
        let sm = T[0];
        for (let k = 1; k < nSr; k++) sm = sm.add(T[k]);
        let sw = T[0];
        for (let k = 1; k < szer.length; k++) sw = sw.add(T[szer[k]]);
        textureStore(out, uvec2(i, uint(j)), clamp(vec4(T[0], sm.div(nSr), sw.div(szer.length), sD[0].div(nTarczy)), vec4(0.0), vec4(1.0)));
      });
    })().compute(NA).setName('slonceSmugiSuma'));
  }

  // 3) STAN: zasłonięta część MGIEŁKI (32 kąty × 8 promieni w pasie mgiełki z kanału SZEROKIEGO — każda próbka to średnia
  //    15 kątów, więc wąska zasłona między próbkami nie znika; waga — jasność mgiełki × pole pierścienia) i TARCZY (D,
  //    64 kąty); wygładzone w czasie (współczynnik klatki sondy). Jeden wątek — mało odczytów (koszt: kolejne odczyty
  //    jednego wątku nie chowają opóźnień)
  {
    const C = texture(S.suma, vec2(0));
    const stan = S.stanRW;
    const NK = 32, NP = 8, ND = 64;
    S.kernele.push(Fn(() => {
      const R = max(B.uBlask.z, 1e-5).toVar();
      const L = lnK.toVar();
      const zas = float(0.0).toVar(), wsum = float(0.0).toVar(), dsum = float(0.0).toVar();
      Loop(NP, ({ i: kp }) => {
        const re = float(kp).add(0.5).div(NP).mul(SMUGI_TUNE.mgielkaKoniec).toVar();
        const w = mgielkaTSL(re).mul(R.add(re)).toVar();
        const v = vZT(tRho(re.div(R).add(1.0), L)).toVar();
        Loop(NK, ({ i: ka }) => {
          const u = float(ka).add(0.5).div(NK);
          zas.addAssign(float(1.0).sub(texture(C, vec2(u, v)).b).mul(w));
          wsum.addAssign(w);
        });
      });
      Loop(ND, ({ i: ka }) => {
        dsum.addAssign(texture(C, vec2(float(ka).add(0.5).div(ND), (NT + 0.5) / NR)).a);
      });
      const zT = clamp(float(1.0).sub(dsum.div(ND)), 0.0, 1.0).toVar();
      // zasłonięta część mgiełki: droga (P) albo źródło (tarcza): 1 − (1 − zP)(1 − zT)
      const zMg = clamp(float(1.0).sub(float(1.0).sub(clamp(zas.div(max(wsum, 1e-20)), 0.0, 1.0)).mul(float(1.0).sub(zT))), 0.0, 1.0).toVar();
      const prev = stan.element(0).toVar();
      // NaN / spoza [0, 1] w poprzednim stanie — bierzemy zmierzoną; po PRZERWIE w smugach (uPar.z = 1) bez wygładzania
      const okX = prev.x.greaterThanEqual(0.0).and(prev.x.lessThanEqual(1.0));
      const okZ = prev.z.greaterThanEqual(0.0).and(prev.z.lessThanEqual(1.0));
      const k = select(uPar.z.lessThan(0.5), clamp(B.uSondaRad.w, 0.0, 1.0), float(1.0));
      stan.element(0).assign(vec4(
        mix(select(okX, prev.x, zMg), zMg, select(okX, k, float(1.0))), zMg,
        mix(select(okZ, prev.z, zT), zT, select(okZ, k, float(1.0))), zT));
    })().compute(1).setName('slonceSmugiStan'));
  }
  // wynik dla „uber”: baza z jawnym UV (klony texture(baza, uv, poziom))
  S.odczyt = texture(S.suma, uv());

  /** Lista kerneli tego renderu (rozmiar maski stały — `W`, `H` bufora sceny nie zmieniają nic). */
  S.przygotuj = () => S.kernele;
  S.dispose = () => { S.maska.dispose(); S.suma.dispose(); for (const k of S.kernele) k.dispose?.(); };
  B.smugi = S;
  return S;
}

/**
 * Smugi w „uber” (wklejane w gałąź blasku): `p` — piksel w pół wysokości kadru (y w górę), `uvTex` — UV kwadu (v od
 * góry; surowa alfa sceny — w `sceneColor.a` „uber” jest już bloom). Zwraca { wynik — vec4 var (x — N: przepuszczalność
 * do piksela z jego własną pustką (sylwetka), 0–1, 1 bez smug; y — zasłonięta część mgiełki, wygładzona; z — odległość
 * od brzegu tarczy [pół wysokości kadru]; w — przepuszczalność bez własnej pustki), dod — vec2 var (x — zasłonięta część
 * tarczy, wygładzona; y — surowa pustka piksela), podglad — vec3 var (narzędzia; x < 0 — bez podglądu; −2 — pustka) }.
 */
export function smugiWUber(B, p, uvTex) {
  const S = B.smugi;
  const wynik = vec4(1.0, 0.0, 0.0, 1.0).toVar();
  const dod = vec2(0.0, 1.0).toVar();
  const podglad = vec3(-1.0).toVar();
  If(S.uSila.z.greaterThan(0.5), () => {
    const R = max(B.uBlask.z, 1e-5);
    const d = p.sub(B.uBlask.xy).toVar();
    const D = length(d).toVar();
    const rho = D.div(R).toVar();
    const u = atan(d.y, d.x.add(1e-12)).mul(1 / DWA_PI).add(0.5).toVar();
    const Tv = clamp(texture(S.odczyt, vec2(u, vZT(tRho(rho, max(S.uPosw.x, LN_MIN)))), float(0)), vec4(0.0), vec4(1.0)).toVar();
    // PÓŁCIEŃ: ostry przy tarczy, ±1,2° od ~0,02, ±7° od ~0,15–0,8 pół wysokości kadru od brzegu
    const re = max(D.sub(R), 0.0).toVar();
    const Tk = mix(mix(Tv.x, Tv.y, smoothstep(0.0, 0.05, re)), Tv.z, smoothstep(0.15, 0.8, re));
    // w tarczy (ρ < 1) przepuszczalność drogi = 1 — piksel tarczy to źródło; zasłonę na nim daje własna pustka
    const Tp = select(rho.lessThan(1.0), float(1.0), Tk).toVar();
    const st = S.stanRO.element(0);
    // własna PUSTKA piksela (surowa alfa sceny): sylwetka w tarczy i w blasku przy niej
    const pPix = pustkaTSL(S.bezpieczny(texture(S.scena, uvTex, float(0))).a, rho, promienPx(R, S.uPar)).toVar();
    const wP = exp(re.negate().div(0.18));
    const N = min(Tp, mix(float(1.0), pPix, wP));
    // w — przepuszczalność dla mgiełki: widoczna część tarczy × droga
    wynik.assign(vec4(N, clamp(st.x, 0.0, 1.0), re, Tp.mul(float(1.0).sub(clamp(st.z, 0.0, 1.0)))));
    dod.assign(vec2(clamp(st.z, 0.0, 1.0), pPix));
    If(S.uSila.w.greaterThan(0.5), () => { podglad.assign(vec3(float(1.0).sub(N), N, 0.0)); });
    If(S.uSila.w.greaterThan(1.5), () => { podglad.assign(vec3(-2.0, pPix, 0.0)); });
  });
  return { wynik, dod, podglad };
}
