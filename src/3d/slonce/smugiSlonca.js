// ============================================================
// SMUGI SŁOŃCA („god rays”, crepuscular rays) — nowa gra (`Core3D.jedenSwiat`), Słońce nowe.
//
// Słowa użytkownika 2026-12-14: „patrzę na słońce, przed kamerą jest statek — chcę mieć piękne shafty”.
//
// Technika (runda 4 — źródłem jest tarcza I POŚWIATA wokół niej): MASKA BIEGUNOWA wokół środka tarczy. Oś promienia:
// liniowo w tarczy (ρ ∈ [0, 1], `SMUGI_MASKA.wTarczy` tekseli), dalej logarytmicznie do końca poświaty (`rhoKoniec` —
// `poswiataSmug`, slonceWybory.js). Trzy kernele compute na liście `extra` passa compute bloomu (bez passów renderu
// i celów — reguła `core3d`), tekstury stałego rozmiaru:
//   1 MASKA (KATY × PROMIENIE): PUSTKA w punkcie (θ, ρ) — 4 odczyty alfy sceny w pełnej rozdzielczości wzdłuż promienia
//     teksela (siatka NaN / Inf): niebo pisze w alfę ZNACZNIK PUSTKI, tarcza ZNACZNIK TARCZY, wszystko nieprzezroczyste —
//     1 (`pustkaZAlfy`, slonceWybory.js); poza kadrem — pusto (nic o nim nie wiemy). Waga źródła teksela w = g(ρ) · Δρ
//     (`wagaZrodla`: tarcza 1, poświata e^(−odl. / zasięg) z oknem). Zapis (E · w, w).
//   2 SUMA NARASTAJĄCA po ρ dla każdego kąta: N(θ, ρ) = Σ E · w / Σ w od środka do ρ — widoczna część źródła na
//     promieniu przed pikselem — w czterech kanałach: ostry, rozmyty po kącie ~±1,2°, szeroko ~7° z lewej i z prawej
//     (szczelina = zasłona z obu stron). Bez zasłon E = 1 wszędzie i N = 1 DOKŁADNIE (licznik i mianownik to te same
//     liczby w tej samej kolejności).
//   3 STAN (compute(1)): zasłonięta część całego źródła i samej tarczy (128 kątów), wygładzone w czasie jak sonda.
// „Uber” (`smugiWUber`): N z sumy w ρ piksela (za końcem poświaty — stałe: klin ciągnie się dalej), do tego własna pustka
// piksela (sylwetka w tarczy i w poświacie), szczeliny z różnicy kanałów. Dwa odczyty na piksel.
// Koszt i liczby: `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`.
// ============================================================
import { PUSTKA_BRZEG_PX, PUSTKA_PRZEJSCIE_PX, PUSTKA_ZAPAS, SMUGI_TUNE, ZNACZNIK_PUSTKI, ZNACZNIK_TARCZY, silaKierunkuWylania, wagaZrodla } from './slonceWybory.js';
import { StorageTexture, StorageBufferAttribute, HalfFloatType, RGBAFormat, LinearFilter, ClampToEdgeWrapping, RepeatWrapping, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, Return, atan, clamp, cos, exp, float, floor, fract, int, length, log, max, min, mix, mod, select,
  sin, smoothstep, storage, texture, textureStore, uint, uniform, uv, uvec2, vec2, vec3, vec4, instanceIndex
} from 'three/tsl';

/** Rozmiar maski biegunowej: kąty × promienie; `wTarczy` — teksele promienia w tarczy (liniowo), reszta — poświata (log). */
export const SMUGI_MASKA = Object.freeze({ katy: 1024, promienie: 128, wTarczy: 32 });
/** Rozmycie po kącie: kanał środkowy i szeroki — krok [°] i liczba próbek z każdej strony. */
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
 * Profil N wzdłuż jednego kąta (kanał ostry): `pustka(ρ)` — pustka sceny w ρ (0–1), `R` — promień rzutu tarczy [pół
 * wysokości kadru], `lnK` — ln ρ końca, `zasieg` / `waga` poświaty. Zwraca Float64Array N tekseli (teksel j = N na końcu
 * teksela). Te same kroki co kernele 1 i 2 (bez zaokrągleń HalfFloat).
 */
export function profilNCpu(pustka, R, lnK, zasieg = SMUGI_TUNE.poswiataZasieg, waga = SMUGI_TUNE.poswiataWaga) {
  const NR = SMUGI_MASKA.promienie;
  const out = new Float64Array(NR);
  let num = 0, den = 0;
  for (let j = 0; j < NR; j++) {
    const lo = rhoZT(j / NR, lnK), hi = rhoZT((j + 1) / NR, lnK), mid = rhoZT((j + 0.5) / NR, lnK);
    const w = wagaZrodla(mid, R, zasieg, waga) * (hi - lo);
    let e = 0;
    for (let k = 0; k < PROBKI; k++) e += pustka(rhoZT((j + (k + 0.5) / PROBKI) / NR, lnK));
    e *= 1 / PROBKI;
    num += e * w; den += w;
    out[j] = Math.min(1, Math.max(0, num / Math.max(den, 1e-30)));
  }
  return out;
}
/**
 * PROMIENIE WYŁANIANIA — lustro CPU kernela sumy dla jednego kąta: pierwsza pustka na promieniu (teksel z pustką > 0,5,
 * początek teksela) i siła kierunku. Zwraca { rho0 (null — z tego kierunku źródła nie widać), sila }. Bramka wagi
 * (> 1e−20) jak w kernelu; kernel czyta wagę z tekstury f16 (najmniejsza dodatnia ~6e−8), więc teksele z wagą
 * < ~6e−8 (sam koniec okna poświaty) kernel pomija, a lustro nie — różnica tylko na krańcu zasięgu.
 */
export function kierunekWylaniaCpu(pustka, R, lnK, start = SMUGI_TUNE.wylStart) {
  const NR = SMUGI_MASKA.promienie;
  for (let j = 0; j < NR; j++) {
    const mid = rhoZT((j + 0.5) / NR, lnK);
    if (!(wagaZrodla(mid, R) > 1e-20)) continue;
    let e = 0;
    for (let k = 0; k < PROBKI; k++) e += pustka(rhoZT((j + (k + 0.5) / PROBKI) / NR, lnK));
    if (e / PROBKI > 0.5) { const rho0 = rhoZT(j / NR, lnK); return { rho0, sila: silaKierunkuWylania(rho0, R, start) }; }
  }
  return { rho0: null, sila: 0 };
}

/** Odczyt profilu w ρ jak w „uber” (liniowo między środkami tekseli, obcięcie do brzegów). */
export function odczytNCpu(profil, rho, lnK) {
  const NR = SMUGI_MASKA.promienie;
  const x = tZRho(rho, lnK) * NR - 1;          // teksel j trzyma N(t = (j + 1) / NR); środek teksela w x = j
  const xc = Math.min(Math.max(x, 0), NR - 1);
  const j = Math.floor(xc), f = xc - j;
  return profil[j] * (1 - f) + profil[Math.min(j + 1, NR - 1)] * f;
}

// t osi promienia → v tekstury sumy (teksel j trzyma N na końcu teksela, t = (j + 1) / NR)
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

/**
 * Smugi przy blasku `B` (`utworzBlaskSlonca`): tekstury, uniformy, bufor stanu i 3 kernele. `sceneTexture` — bufor sceny
 * (po rozwiązaniu MSAA), `bezpieczny` — siatka NaN / Inf (`hdrBezpieczny`, podana przez Core3D). Wynik w `B.smugi`.
 * Uniformy (wektory od zer — pułapka 46): `uKier` (xyz — kierunek do środka Słońca w osiach kamery; w — promień kątowy
 * rysowanej tarczy), `uPar` (x — tg pół FOV, y — szer. / wys., z — 1 = przerwa w smugach przed tym renderem: stan bez
 * wygładzania, w — kąt piksela sceny), `uSila` (x — jasne, y — ciemne, z — 1 = smugi w tym renderze, w — podgląd
 * narzędzi), `uKsztalt` (x — zasięg jasnych snopów, y — zasięg kontrastu klinów [pół wysokości kadru], z — wzmocnienie
 * przy częściowym zasłonięciu), `uPosw` (x — ln ρ końca maski, y — zasięg poświaty [pół wys.], z — waga poświaty).
 */
export function zbudujSmugiSlonca(B, sceneTexture, bezpieczny) {
  const NA = SMUGI_MASKA.katy, NR = SMUGI_MASKA.promienie;
  const attr = new StorageBufferAttribute(new Float32Array([0, 0, 0, 0]), 4);
  const S = {
    uKier: uniform(new Vector4(0, 0, 0, 0)),
    uPar: uniform(new Vector4(0, 0, 0, 0)),
    uSila: uniform(new Vector4(0, 0, 0, 0)),
    uKsztalt: uniform(new Vector4(0, 0, 0, 0)),
    uPosw: uniform(new Vector4(0, 0, 0, 0)),
    // promienie wyłaniania: x — siła [HDR] (0 — wyłączone: „subtelne”), y — `wylStart`, z — nieużywane, w — 1 =
    // struktura kątowa także w snopach szczelin
    uWyl: uniform(new Vector4(0, 0, 0, 0)),
    // fazy struktury kątowej (xyz — komórki, `fazyStruktury`)
    uFazy: uniform(new Vector4(0, 0, 0, 0)),
    maska: celSmug('slonceSmugi.maska'),
    suma: celSmug('slonceSmugi.suma'),
    scena: sceneTexture,
    bezpieczny,
    bufor: attr,
    // na kąt: x — siła kierunku promieni wyłaniania (wygładzona), y — t pierwszej pustki (oś maski, wygładzone)
    buforKatow: new StorageBufferAttribute(new Float32Array(SMUGI_MASKA.katy * 4), 4),
    stanRW: storage(attr, 'vec4', 1).setName('slonceSmugiStan'),
    stanRO: storage(attr, 'vec4', 1).toReadOnly().setName('slonceSmugiStanOdczyt'),
    kernele: [],
    odczyt: null
  };
  S.katyRW = storage(S.buforKatow, 'vec4', NA).setName('slonceSmugiKaty');
  S.katyRO = storage(S.buforKatow, 'vec4', NA).toReadOnly().setName('slonceSmugiKatyOdczyt');
  const { uPar, uPosw } = S;
  const uvZP = (q) => vec2(q.x.div(uPar.y).mul(0.5).add(0.5), float(0.5).sub(q.y.mul(0.5)));
  const lnK = max(uPosw.x, LN_MIN);
  const okno = SMUGI_TUNE.poswiataOkno;

  // 1) MASKA biegunowa: (E · w, w)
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
      const lo = rhoT(fj.div(NR), L);
      const hi = rhoT(fj.add(1.0).div(NR), L);
      const mid = rhoT(fj.add(0.5).div(NR), L).toVar();
      // waga źródła (lustro `wagaZrodla`): tarcza 1, poświata waga · (R / zasięg) · e^(−re / zasięg) · okno
      const zas = max(uPosw.y, 1e-4).toVar();
      const re = max(mid.sub(1.0), 0.0).mul(R).toVar();
      const o = zas.mul(okno);
      const gPosw = uPosw.z.mul(R.div(zas)).mul(exp(re.negate().div(zas))).mul(float(1.0).sub(smoothstep(o.mul(0.6), o, re)));
      const w = select(mid.lessThanEqual(1.0), float(1.0), gPosw).mul(hi.sub(lo)).toVar();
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
      textureStore(out, uvec2(i, j), vec4(e.mul(w), w, 0.0, 1.0));
    })().compute(NA * NR).setName('slonceSmugiMaska'));
  }

  // 2) SUMA NARASTAJĄCA po ρ (cztery kanały: ostry, rozmyty po kącie, szeroko z LEWEJ i z PRAWEJ — bez środka; szczelina
  //    = widoczna, a zasłonięta z obu stron, krawędź odsłoniętego wachlarza — zasłonięta tylko z jednej). Każdy kanał
  //    ma własny mianownik z tych samych odczytów: bez zasłon licznik = mianownik bit w bit (N = 1 dokładnie)
  {
    const wej = texture(S.maska, vec2(0));
    const out = S.suma;
    const [kM, nM] = SMUGI_ROZMYCIE.srodkowy, [kW, nW] = SMUGI_ROZMYCIE.szeroki;
    const dM = kM / 360, dW = kW / 360;   // krok w u (kąt / 2π)
    S.kernele.push(Fn(() => {
      If(instanceIndex.greaterThanEqual(uint(NA)), () => { Return(); });
      const i = instanceIndex.toVar();
      const u0 = float(i).add(0.5).div(NA).toVar();
      const ns = vec4(0.0).toVar(), ds = vec4(0.0).toVar();   // liczniki i mianowniki kanałów (s, m, l, p)
      const r0 = float(-1.0).toVar();                          // t pierwszej pustki (promienie wyłaniania), −1 — brak
      Loop({ start: int(0), end: int(NR), type: 'int', condition: '<' }, ({ i: j }) => {
        const v = float(j).add(0.5).div(NR).toVar();
        const c0 = texture(wej, vec2(u0, v)).toVar();
        If(r0.lessThan(0.0).and(c0.y.greaterThan(1e-20)).and(c0.x.greaterThan(c0.y.mul(0.5))), () => { r0.assign(float(j).div(NR)); });
        const sm = vec2(0.0).toVar(), sl = vec2(0.0).toVar(), sp = vec2(0.0).toVar();
        for (let k = -nM; k <= nM; k++) sm.addAssign(texture(wej, vec2(u0.add(k * dM), v)).xy);
        for (let k = 1; k <= nW; k++) {
          sl.addAssign(texture(wej, vec2(u0.sub(k * dW), v)).xy);
          sp.addAssign(texture(wej, vec2(u0.add(k * dW), v)).xy);
        }
        ns.addAssign(vec4(c0.x, sm.x, sl.x, sp.x));
        ds.addAssign(vec4(c0.y, sm.y, sl.y, sp.y));
        textureStore(out, uvec2(i, uint(j)), clamp(ns.div(max(ds, vec4(1e-30))), vec4(0.0), vec4(1.0)));
      });
      // PROMIENIE WYŁANIANIA: siła kierunku z pierwszej pustki (lustro `kierunekWylaniaCpu`), wygładzona w czasie jak stan
      const R = max(B.uBlask.z, 1e-5);
      const znal = r0.greaterThanEqual(0.0);
      const rho0 = rhoT(max(r0, 0.0), lnK);
      const sila = select(znal, exp(max(rho0.sub(1.0), 0.0).mul(R).negate().div(max(S.uWyl.y, 1e-4))), float(0.0));
      const prev = S.katyRW.element(i).toVar();
      const ok = prev.x.greaterThanEqual(0.0).and(prev.x.lessThanEqual(1.0)).and(prev.y.greaterThanEqual(0.0)).and(prev.y.lessThanEqual(1.0));
      const k = select(ok.and(uPar.z.lessThan(0.5)), clamp(B.uSondaRad.w, 0.0, 1.0), float(1.0));
      const t0 = select(znal, r0, select(ok, prev.y, float(1.0)));
      S.katyRW.element(i).assign(vec4(mix(select(ok, prev.x, sila), sila, k), mix(select(ok, prev.y, t0), t0, k), 0.0, 0.0));
    })().compute(NA).setName('slonceSmugiSuma'));
  }

  // 3) STAN: zasłonięta część całego źródła (N na końcu promienia) i samej tarczy (N w ρ = 1), 128 kątów, wygładzone
  //    w czasie (współczynnik klatki sondy)
  {
    const C = texture(S.suma, vec2(0));
    const stan = S.stanRW;
    const N = 128;
    S.kernele.push(Fn(() => {
      const sCala = float(0.0).toVar(), sTarcza = float(0.0).toVar();
      Loop(N, ({ i }) => {
        const u = float(i).add(0.5).div(N);
        sCala.addAssign(texture(C, vec2(u, vZT(float(1.0)))).r);
        sTarcza.addAssign(texture(C, vec2(u, vZT(float(T1)))).r);
      });
      const zCala = clamp(float(1.0).sub(sCala.div(N)), 0.0, 1.0).toVar();
      const zTarcza = clamp(float(1.0).sub(sTarcza.div(N)), 0.0, 1.0).toVar();
      const prev = stan.element(0).toVar();
      // NaN / spoza [0, 1] w poprzednim stanie (porównania z NaN są fałszywe) — bierzemy zmierzoną; po PRZERWIE w smugach
      // (uPar.z = 1 — Core3D: w poprzednim renderze kernele nie szły) bez wygładzania, inaczej stare zasłonięcie dawało
      // przez 0,1–0,3 s zjawę snopów przy czystej tarczy
      const okX = prev.x.greaterThanEqual(0.0).and(prev.x.lessThanEqual(1.0));
      const okZ = prev.z.greaterThanEqual(0.0).and(prev.z.lessThanEqual(1.0));
      const k = select(uPar.z.lessThan(0.5), clamp(B.uSondaRad.w, 0.0, 1.0), float(1.0));
      stan.element(0).assign(vec4(
        mix(select(okX, prev.x, zCala), zCala, select(okX, k, float(1.0))), zCala,
        mix(select(okZ, prev.z, zTarcza), zTarcza, select(okZ, k, float(1.0))), zTarcza));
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

const NA_U = SMUGI_MASKA.katy;
/** Częstości struktury kątowej [komórki na obwód] i ich dryf [komórki / s] (`strukturaKata`, `fazyStruktury`). */
export const STRUKTURA_KATA = Object.freeze({ okresy: [37, 97, 233], dryf: [0.011, -0.017, 0.023] });
/** Fazy trzech częstości w chwili `t` [s] — modulo okres (ciągłe w czasie, bez zawijania zegara). Zapis do `out` (3). */
export function fazyStruktury(t, out = [0, 0, 0]) {
  const { okresy, dryf } = STRUKTURA_KATA;
  for (let k = 0; k < 3; k++) { const f = (t * dryf[k]) % okresy[k]; out[k] = f < 0 ? f + okresy[k] : f; }
  return out;
}
// szum wartości okresowy po kącie (x w [0, F) — komórki modulo F; hasz z sin — wejście małe, całkowite)
const haszKomorki = (c, sol) => fract(sin(c.mul(12.9898).add(sol)).mul(43758.5453));
function szumOkresowy(x, F, sol) {
  const c = floor(x).toVar();
  const f = x.sub(c);
  // c mod F bez `mod` (dzielenie na GPU z błędem do 2,5 ULP dawało przy c = k · F wynik F — szew na ±π): c całkowite
  const modF = (k) => k.sub(floor(k.add(0.5).div(F)).mul(F));
  const a = haszKomorki(modF(c), sol), b = haszKomorki(modF(c.add(1.0)), sol);
  return mix(a, b, f.mul(f).mul(float(3.0).sub(f.mul(2.0))));
}
/**
 * STRUKTURA KĄTOWA promieni wyłaniania: `u` — kąt (0–1), `s` — odległość od startu [pół wysokości kadru], `fazy` —
 * vec3 przesunięć trzech częstości [komórki], liczonych na CPU modulo okres (`fazyStruktury` — bez przeskoku wzoru).
 * Trzy częstości (37 / 97 / 233 na obwód) z bardzo wolnym dryfem; przy źródle drobne smugi, dalej szersze i miększe.
 * Wynik ~0,12–1,5 (średnio ~0,6): kilkanaście–kilkadziesiąt smug różnej szerokości zamiast równego snopu.
 */
export function strukturaKata(u, s, fazy) {
  const n1 = szumOkresowy(u.mul(37.0).add(fazy.x), 37.0, 1.7);
  const n2 = szumOkresowy(u.mul(97.0).add(fazy.y), 97.0, 5.3);
  const n3 = szumOkresowy(u.mul(233.0).add(fazy.z), 233.0, 9.1);
  const drobne = n2.mul(0.5).add(n3.mul(0.5));
  const szerokie = n1.mul(0.6).add(n2.mul(0.4));
  const n = mix(drobne, szerokie, smoothstep(0.0, 0.35, s));
  const w = smoothstep(0.32, 0.88, n);
  return w.mul(w).mul(1.4).add(0.12);
}

/**
 * Smugi w „uber” (wklejane w gałąź blasku): `p` — piksel w pół wysokości kadru (y w górę), `uvTex` — UV kwadu (v od
 * góry; surowa alfa sceny — w `sceneColor.a` „uber” jest już dodany bloom). Zwraca { wynik — vec4 var (x — N: widoczna
 * część źródła na promieniu piksel → środek, z własną pustką piksela, 0–1, 1 bez smug; y — zasłonięta część całego
 * źródła, wygładzona; z — odległość od brzegu tarczy [pół wysokości kadru]; w — szczeliny), dod — vec2 var (x —
 * zasłonięta część tarczy, wygładzona; y — własna pustka piksela z wagą poświaty), podglad — vec3 var (narzędzia;
 * x < 0 — bez podglądu; −2 — podgląd pustki sceny) }.
 */
export function smugiWUber(B, p, uvTex) {
  const S = B.smugi;
  const wynik = vec4(1.0, 0.0, 0.0, 0.0).toVar();
  const dod = vec2(0.0, 1.0).toVar();
  // promienie wyłaniania: x — profil × siła kierunku × struktura, y — struktura kątowa w pikselu (1 bez promieni)
  // z — surowa pustka piksela (promienie nie rysują się na niczym nieprzezroczystym, także daleko od tarczy)
  const wyl = vec3(0.0, 1.0, 1.0).toVar();
  const podglad = vec3(-1.0).toVar();
  If(S.uSila.z.greaterThan(0.5), () => {
    const R = max(B.uBlask.z, 1e-5);
    const d = p.sub(B.uBlask.xy).toVar();
    const D = length(d).toVar();
    const rho = D.div(R).toVar();
    const u = atan(d.y, d.x.add(1e-12)).mul(1 / DWA_PI).add(0.5).toVar();
    const t = tRho(rho, max(S.uPosw.x, LN_MIN));
    const Nv = clamp(texture(S.odczyt, vec2(u, vZT(t)), float(0)), vec4(0.0), vec4(1.0)).toVar();
    // miękkość rośnie z odległością od brzegu tarczy (ostry → po kącie ~±1,2° → szeroko ~±7°)
    const re = max(D.sub(R), 0.0).toVar();
    const szeroki = Nv.z.add(Nv.w).mul(0.5);
    const Nk = mix(Nv.y, szeroki, smoothstep(0.15, 0.9, re));
    // własna PUSTKA piksela (surowa alfa sceny): kadłub przed tarczą i w poświacie tuż przy niej zasłania sam siebie —
    // sylwetka; waga gaśnie z poświatą (okręt daleko od Słońca — obraz bez zmian)
    const zas = max(S.uPosw.y, 1e-4);
    const o = zas.mul(SMUGI_TUNE.poswiataOkno);
    const wP = exp(re.negate().div(zas.mul(1.5))).mul(float(1.0).sub(smoothstep(o.mul(0.6), o, re)));
    const pPix = pustkaTSL(S.bezpieczny(texture(S.scena, uvTex, float(0))).a, rho, promienPx(R, S.uPar));
    const Pp = mix(float(1.0), pPix, wP).toVar();
    const N = min(Nk, Pp);
    // PROMIENIE: szczelina — widoczna, a zasłonięta Z OBU STRON (luki między nadbudówkami, między wieżami); krawędź
    // odsłoniętej części źródła (zasłonięta z jednej strony) snopu nie daje; brzeg ostry przy tarczy, dalej rozmyty
    const Nd = mix(Nv.x, Nv.y, smoothstep(0.1, 0.6, re));
    const promienie = max(Nd.sub(max(Nv.z, Nv.w)), 0.0);
    const st = S.stanRO.element(0);
    wynik.assign(vec4(N, clamp(st.x, 0.0, 1.0), re, promienie));
    dod.assign(vec2(clamp(st.z, 0.0, 1.0), Pp));
    // PROMIENIE WYŁANIANIA (tylko „mocne”): kierunek z bufora kątów (dwa sąsiednie kąty), start w pierwszej pustce,
    // struktura z szumu po kącie (stała względem środka tarczy, wolne migotanie)
    // bramka: poziom, stan (coś zasłania źródło) i odległość (promień kończy się najdalej na końcu poświaty + zanik)
    const zasiegMax = exp(max(S.uPosw.x, LN_MIN)).mul(R).add(SMUGI_TUNE.wylKoniecDo);
    If(S.uWyl.x.greaterThan(0.0).or(S.uWyl.w.greaterThan(0.5)).and(st.x.greaterThan(0.005)).and(D.lessThan(zasiegMax)), () => {
      const fi = u.mul(NA_U).sub(0.5).toVar();
      const i0 = floor(fi).toVar();
      const fr = fi.sub(i0);
      const ia = uint(mod(i0.add(NA_U), NA_U)), ib = uint(mod(i0.add(NA_U + 1), NA_U));
      const pa = S.katyRO.element(ia), pb = S.katyRO.element(ib);
      const sila = clamp(mix(pa.x, pb.x, fr), 0.0, 1.0);
      const rho0 = max(rhoT(clamp(mix(pa.y, pb.y, fr), 0.0, 1.0), max(S.uPosw.x, LN_MIN)), 1.0);
      const s = max(rho.sub(rho0), 0.0).mul(R).toVar();
      const str = strukturaKata(u, s, S.uFazy).toVar();
      const T = SMUGI_TUNE;
      const prof = smoothstep(0.0, 0.008, s).mul(exp(s.negate().div(T.wylZanik))).mul(float(1.0).sub(smoothstep(T.wylKoniecOd, T.wylKoniecDo, s)));
      wyl.assign(vec3(prof.mul(sila).mul(str), str, pPix));
    });
    If(S.uSila.w.greaterThan(0.5), () => { podglad.assign(vec3(float(1.0).sub(N), N, promienie.mul(4.0).add(wyl.x))); });
    If(S.uSila.w.greaterThan(1.5), () => { podglad.assign(vec3(-2.0, pPix, 0.0)); });
  });
  return { wynik, dod, wyl, podglad };
}
