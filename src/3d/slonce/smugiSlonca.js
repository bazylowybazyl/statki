// ============================================================
// SMUGI SŁOŃCA („god rays”, crepuscular rays) — nowa gra (`Core3D.jedenSwiat`), Słońce nowe.
//
// Słowa użytkownika 2026-12-14: „patrzę na słońce, przed kamerą jest statek — chcę mieć piękne shafty”; 2026-12-15 (do
// zrzutów z gry, odrzucony wachlarz rundy 5): „nie ma ich, ruszę lekko kamerę i jest dużo, ale jakby w 2D, a nie 3D”.
//
// Technika (rundy 6–7 — CIEŃ BRYŁY W PRZESTRZENI EKRANU): ŹRÓDŁO = tarcza + ciasna korona wokół środka WIDOCZNEJ części
// tarczy (sonda, `zrodloSmug`), MASKA BIEGUNOWA wokół źródła: oś promienia liniowo w tarczy (`SMUGI_MASKA.wTarczy`
// tekseli), dalej logarytmicznie do końca mgiełki. Trzy kernele compute na liście `extra` passa compute bloomu (bez passów
// renderu i celów — reguła `core3d`), tekstury stałego rozmiaru:
//   1 MASKA (KATY × PROMIENIE): PUSTKA E w punkcie (θ, ρ) — 6 odczytów alfy sceny wzdłuż promienia teksela (`pustkaZAlfy`:
//     niebo / tarcza — 1, nieprzezroczyste — 0, dym i krawędzie MSAA — ułamek; poza kadrem — pusto) i ρ względem
//     PRAWDZIWEJ tarczy (kanał g).
//   2 PRZEPUSZCZALNOŚĆ wzdłuż każdego kąta: średnia ważona iloczynów pustki od startów korony 1 / 1,5 / 2 R (start 1 ×
//     widoczność tarczy wzdłuż kąta; zasłona w prawdziwej tarczy z wagą rosnącą ku brzegowi; starty miękkie) — co raz
//     zasłonięte, zostaje w cieniu do końca promienia. Kanały: ostry, ±1,2° i ±7° po kącie, w — widoczność tarczy D;
//     bufor kątów — początek zasłony (półcień z geometrii). Bez zasłon E = 1 i T = 1 DOKŁADNIE.
//   3 STAN (compute(1)): zasłonięta część tarczy (64 kąty), wygładzona w czasie.
// „Uber” (`smugiWUber`): T w pikselu z półcieniem z odległości od zasłony, własna pustka piksela (sylwetka). Blask mnoży
// przez nie poświatę (ciemne kliny) i dokłada stałą, słabą MGIEŁKĘ × T (ośrodek, w którym widać cienie brył).
// Koszt i liczby: `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`.
// ============================================================
import { PROG_PRZESUNIECIA, PUSTKA_BRZEG_PX, PUSTKA_PRZEJSCIE_PX, PUSTKA_ZAPAS, SMUGI_TUNE, ZNACZNIK_PUSTKI, ZNACZNIK_TARCZY } from './slonceWybory.js';
import { StorageTexture, StorageBufferAttribute, HalfFloatType, RGBAFormat, LinearFilter, ClampToEdgeWrapping, RepeatWrapping, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, Return, atan, clamp, cos, exp, float, floor, int, length, log, max, min, mix, select,
  sin, smoothstep, storage, texture, textureStore, uint, uniform, uv, uvec2, vec2, vec3, vec4, instanceIndex
} from 'three/tsl';

/** Rozmiar maski biegunowej: kąty × promienie; `wTarczy` — teksele promienia w tarczy (liniowo), reszta — log. */
export const SMUGI_MASKA = Object.freeze({ katy: 1024, promienie: 128, wTarczy: 32 });
/** Półcień po kącie: kanał środkowy i szeroki — krok [°] i liczba próbek z każdej strony (symetrycznie). */
export const SMUGI_ROZMYCIE = Object.freeze({ srodkowy: [0.6, 2], szeroki: [1.0, 7] });
/** Próbki alfy sceny na teksel maski (wzdłuż promienia). */
const PROBKI = 6;
const DWA_PI = Math.PI * 2;
const T1 = SMUGI_MASKA.wTarczy / SMUGI_MASKA.promienie;
const LN_MIN = Math.log(1.6);

export function celSmug(nazwa, katy = SMUGI_MASKA.katy, promienie = SMUGI_MASKA.promienie) {
  const t = new StorageTexture(katy, promienie);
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
 * PRZEPUSZCZALNOŚĆ wzdłuż jednego kąta (kanał ostry) — lustro kerneli 1 i 2: `pustka(ρ)` — pustka sceny (0–1), `lnK`
 * — ln ρ końca. Źródło = tarcza + ciasna korona: średnia ważona iloczynów pustki od startów `zrodloStarty` (start 1 × D).
 * Zwraca { T: Float64Array tekseli (teksel j — na końcu teksela; w tarczy 1), D — średnia pustki tarczy wzdłuż kąta,
 * tZas — t początku zasłony (2 — brak) }.
 */
export function profilTCpu(pustka, lnK, rhoPrawdziwe = (r) => r) {
  const NR = SMUGI_MASKA.promienie, NT = SMUGI_MASKA.wTarczy;
  const ST = SMUGI_TUNE.zrodloStarty, WG = SMUGI_TUNE.zrodloWagi, sumaW = WG.reduce((a, b) => a + b, 0);
  const T = new Float64Array(NR);
  const P = ST.map(() => 1);
  let sD = 0, tZas = 2, sRhoAcc = 0;
  for (let j = 0; j < NR; j++) {
    let e = 0;
    for (let k = 0; k < PROBKI; k++) e += pustka(rhoZT((j + (k + 0.5) / PROBKI) / NR, lnK));
    e *= 1 / PROBKI;
    const rj = rhoZT((j + 0.5) / NR, lnK);
    const rt = rhoPrawdziwe(rj), wT = rt < 1;
    if (wT) { sD += e * rt; sRhoAcc += rt; }
    const D = sRhoAcc > 1e-6 ? sD / sRhoAcc : 1;
    const sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    P[0] *= wT ? 1 + (e - 1) * sm(0.5, 1, rt) : e;
    ST.forEach((r0, q) => { if (q > 0) P[q] *= 1 + (e - 1) * sm(r0 - SMUGI_TUNE.zrodloMiekkosc, r0, rt); });
    let t = P[0] * D * WG[0];
    for (let q = 1; q < ST.length; q++) t += P[q] * WG[q];
    T[j] = wT ? 1 : t / sumaW;
    if (tZas > 1.5 && T[j] < 0.9) tZas = j / NR;
  }
  return { T, D: sRhoAcc > 1e-6 ? sD / sRhoAcc : 1, tZas };
}

/** Odczyt profilu w ρ jak w „uber” (liniowo między środkami tekseli, obcięcie do brzegów). */
export function odczytTCpu(profil, rho, lnK) {
  const NR = SMUGI_MASKA.promienie;
  const x = tZRho(rho, lnK) * NR - 1;          // teksel j trzyma T(t = (j + 1) / NR); środek teksela w x = j
  const xc = Math.min(Math.max(x, 0), NR - 1);
  const j = Math.floor(xc), f = xc - j;
  return profil[j] * (1 - f) + profil[Math.min(j + 1, NR - 1)] * f;
}

/** Alfa sceny bez przesunięcia za wybuchem reaktora (`bezPrzesuniecia`, slonceWybory.js); bez wybuchu dodaje 0. */
export const alfaBezWybuchu = (B, a) => a.add(select(a.lessThan(PROG_PRZESUNIECIA), B.uPrzesWybuchu, float(0.0)));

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
/**
 * ŹRÓDŁO SMUG (przegląd rundy 6): środek WIDOCZNEJ części tarczy z sondy (`sondaW.yz`, wygładzony w czasie — przy całej
 * tarczy ≈ środek; tarcza schowana — miejsce, gdzie znikła) i PEŁNY promień tarczy (korona 1,5 / 2 R wokół skrawka
 * wychodzi nad krawędź, za którą tarcza się schowała). Promienie maski idą od widocznego skrawka, nie od zasłoniętego
 * środka (wschód zza limbu bez czarnych wcięć po bokach). Zwraca { o, R, lnK } (TSL).
 */
function zrodloSmug(B) {
  const sw = B.sondaRO.element(0);
  const R = max(B.uBlask.z, 1e-5);
  const o = B.uBlask.xy.add(sw.yz.mul(R));
  const lnK = clamp(log(float(1.0).add(float(SMUGI_TUNE.mgielkaKoniec).div(R))), LN_MIN, Math.log(4000));
  return { o, R, lnK };
}

const NA_U = SMUGI_MASKA.katy;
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
 * Uniformy (wektory od zer — pułapka 46): `uPar` (x — tg pół FOV, y — szer. / wys., z — 1 = przerwa w smugach przed tym
 * renderem: stan bez wygładzania, w — kąt piksela sceny), `uSila` (x — jasność mgiełki [HDR], y — ciemne, z — 1 = smugi
 * w tym renderze, w — podgląd narzędzi), `uKsztalt` (y — zasięg kontrastu klinów [pół wysokości kadru]). Źródło (środek,
 * promień, koniec maski) — `zrodloSmug` z sondy i `uBlask`.
 */
export function zbudujSmugiSlonca(B, sceneTexture, bezpieczny) {
  const NA = SMUGI_MASKA.katy, NR = SMUGI_MASKA.promienie, NT = SMUGI_MASKA.wTarczy;
  const attr = new StorageBufferAttribute(new Float32Array([0, 0, 0, 0]), 4);
  const S = {
    uPar: uniform(new Vector4(0, 0, 0, 0)),
    uSila: uniform(new Vector4(0, 0, 0, 0)),
    uKsztalt: uniform(new Vector4(0, 0, 0, 0)),
    maska: celSmug('slonceSmugi.maska'),
    suma: celSmug('slonceSmugi.suma'),
    scena: sceneTexture,
    bezpieczny,
    bufor: attr,
    stanRW: storage(attr, 'vec4', 1).setName('slonceSmugiStan'),
    stanRO: storage(attr, 'vec4', 1).toReadOnly().setName('slonceSmugiStanOdczyt'),
    // na kąt: t początku zasłony (oś maski; 2 — brak zasłony) — półcień z geometrii
    buforZas: new StorageBufferAttribute(new Float32Array(SMUGI_MASKA.katy), 1),
    kernele: [],
    odczyt: null
  };
  S.zasRW = storage(S.buforZas, 'float', NA).setName('slonceSmugiZaslona');
  S.zasRO = storage(S.buforZas, 'float', NA).toReadOnly().setName('slonceSmugiZaslonaOdczyt');
  const { uPar } = S;
  const uvZP = (q) => vec2(q.x.div(uPar.y).mul(0.5).add(0.5), float(0.5).sub(q.y.mul(0.5)));

  // 1) MASKA biegunowa: pustka E
  {
    const out = S.maska;
    S.kernele.push(Fn(() => {
      If(instanceIndex.greaterThanEqual(uint(NA * NR)), () => { Return(); });
      const i = instanceIndex.mod(uint(NA)).toVar();
      const j = instanceIndex.div(uint(NA)).toVar();
      const th = float(i).add(0.5).mul(DWA_PI / NA).sub(Math.PI).toVar();
      const kier = vec2(cos(th), sin(th)).toVar();
      const zr = zrodloSmug(B);
      const s = vec2(zr.o).toVar();
      const R = float(zr.R).toVar();
      const R0 = max(B.uBlask.z, 1e-5).toVar();
      const rPx = promienPx(R0, uPar).toVar();
      const L = float(zr.lnK).toVar();
      const fj = float(j);
      const e = float(0.0).toVar();
      for (let k = 0; k < PROBKI; k++) {
        const rk = rhoT(fj.add((k + 0.5) / PROBKI).div(NR), L).toVar();
        const q = s.add(kier.mul(R.mul(rk))).toVar();
        const uvS = uvZP(q).toVar();
        const p = float(1.0).toVar();
        If(uvS.x.greaterThanEqual(0.0).and(uvS.y.greaterThanEqual(0.0)).and(uvS.x.lessThanEqual(1.0)).and(uvS.y.lessThanEqual(1.0)), () => {
          // skala pustki z PRAWDZIWEJ tarczy (środek i promień rzutu), nie ze źródła smug przesuniętego do skrawka — inaczej
          // niebo przy skrawku czytało się w skali tarczy jako zasłona (ciemny pierścień wokół tarczy)
          p.assign(pustkaTSL(alfaBezWybuchu(B, bezpieczny(texture(sceneTexture, uvS)).a.toVar()), length(q.sub(B.uBlask.xy)).div(R0), rPx));
        });
        e.addAssign(p);
      }
      e.mulAssign(1 / PROBKI);
      // g — ρ środka teksela względem PRAWDZIWEJ tarczy (przegląd rundy 7): waga „w tarczy” i T = 1 w tarczy liczą się
      // z prawdziwej tarczy, nie z koła wokół przesuniętego źródła (półksiężyc nieba za brzegiem to droga, nie źródło)
      const rt = length(s.add(kier.mul(R.mul(rhoT(fj.add(0.5).div(NR), L)))).sub(B.uBlask.xy)).div(R0);
      textureStore(out, uvec2(i, j), vec4(e, rt, 0.0, 1.0));
    })().compute(NA * NR).setName('slonceSmugiMaska'));
  }

  // 2) PRZEPUSZCZALNOŚĆ po ρ (runda 7): dla każdego kąta i jego sąsiadów (półcień) — źródło = tarcza + ciasna korona:
  //    iloczyny pustki od kilku promieni startu (`zrodloStarty`, wagi `zrodloWagi` jak korona; start w tarczy × średnia
  //    pustki tarczy wzdłuż kąta), średnia ważona; zapis (T ostry, T ±1,2°, T ±7°, D ostry) i do bufora kątów — t
  //    POCZĄTKU ZASŁONY (pierwszy teksel, w którym ostre T spada poniżej 0,9; 2 — brak) dla półcienia z geometrii
  {
    const wej = texture(S.maska, vec2(0));
    const out = S.suma;
    const [kM, nM] = SMUGI_ROZMYCIE.srodkowy, [kW, nW] = SMUGI_ROZMYCIE.szeroki;
    const przes = [0];
    for (let k = 1; k <= nM; k++) przes.push(k * kM / 360, -k * kM / 360);
    const nSr = przes.length;                      // 0 i ±k·kM — kanał środkowy
    for (let k = 1; k <= nW; k++) przes.push(k * kW / 360, -k * kW / 360);
    const szer = [0, ...przes.slice(nSr).map((_, x) => nSr + x)];   // 0 i ±k·kW — kanał szeroki
    const ST = SMUGI_TUNE.zrodloStarty, WG = SMUGI_TUNE.zrodloWagi;
    const sumaW = WG.reduce((a, b) => a + b, 0);
    S.kernele.push(Fn(() => {
      If(instanceIndex.greaterThanEqual(uint(NA)), () => { Return(); });
      const i = instanceIndex.toVar();
      const u0 = float(i).add(0.5).div(NA).toVar();
      const L = float(zrodloSmug(B).lnK).toVar();
      const sD = przes.map(() => float(0.0).toVar());
      const P = przes.map(() => ST.map(() => float(1.0).toVar()));
      const tZas = float(2.0).toVar();
      const sRho = przes.map(() => float(0.0).toVar());
      Loop({ start: int(0), end: int(NR), type: 'int', condition: '<' }, ({ i: j }) => {
        const v = float(j).add(0.5).div(NR).toVar();
        const T = przes.map((o, k) => {
          const m = texture(wej, vec2(u0.add(o), v)).toVar();
          const e = m.r, rt = m.g;
          // „w tarczy” — względem PRAWDZIWEJ tarczy (ρ z kanału g maski)
          const wT = rt.lessThan(1.0);
          sD[k].addAssign(select(wT, e.mul(rt), float(0.0)));
          sRho[k].addAssign(select(wT, rt, float(0.0)));
          // start 1: w tarczy zasłona też wchodzi do przepuszczalności, z wagą rosnącą ku brzegowi (0 do ½ R, pełna na
          // brzegu) — obiekt przechodzący brzeg od środka przyciemnia promień stopniowo (~½ R drogi), nie w 1–2 px
          P[k][0].mulAssign(select(wT, mix(float(1.0), e, smoothstep(0.5, 1.0, rt)), e));
          // starty korony — miękko (waga rośnie na `zrodloMiekkosc` R przed startem): zasłona mijająca start nie przełącza go
          // skokiem; odległość od PRAWDZIWEJ tarczy (przy źródle przesuniętym do skrawka korona dalej leży wokół tarczy)
          for (let q = 1; q < ST.length; q++) P[k][q].mulAssign(mix(float(1.0), e, smoothstep(ST[q] - SMUGI_TUNE.zrodloMiekkosc, ST[q], rt)));
          // start 1 (brzeg tarczy) niesie też widoczność tarczy wzdłuż kąta (ważoną polem — ρ; kąt bez tarczy — 1: źródło
          // przesunięte do skrawka, tarcza leży za początkiem promienia)
          const D = select(sRho[k].greaterThan(1e-6), sD[k].div(max(sRho[k], 1e-6)), float(1.0));
          let t = P[k][0].mul(D).mul(WG[0]);
          for (let q = 1; q < ST.length; q++) t = t.add(P[k][q].mul(WG[q]));
          return select(wT, float(1.0), t.div(sumaW));
        });
        If(tZas.greaterThan(1.5).and(T[0].lessThan(0.9)), () => { tZas.assign(float(j).div(NR)); });
        let sm = T[0];
        for (let k = 1; k < nSr; k++) sm = sm.add(T[k]);
        let sw = T[0];
        for (let k = 1; k < szer.length; k++) sw = sw.add(T[szer[k]]);
        textureStore(out, uvec2(i, uint(j)), clamp(vec4(T[0], sm.div(nSr), sw.div(szer.length), select(sRho[0].greaterThan(1e-6), sD[0].div(max(sRho[0], 1e-6)), float(1.0))), vec4(0.0), vec4(1.0)));
      });
      S.zasRW.element(i).assign(tZas);
    })().compute(NA).setName('slonceSmugiSuma'));
  }

  // 3) STAN: zasłonięta część TARCZY (D, 64 kąty), wygładzona w czasie (współczynnik klatki sondy) — zasłona `naTarczy`
  //    blasku. Mgiełka ma stałą siłę (runda 7) — stan jej nie steruje
  {
    const C = texture(S.suma, vec2(0));
    const stan = S.stanRW;
    const ND = 64;
    S.kernele.push(Fn(() => {
      const dsum = float(0.0).toVar();
      Loop(ND, ({ i: ka }) => {
        dsum.addAssign(texture(C, vec2(float(ka).add(0.5).div(ND), (NR - 0.5) / NR)).a);
      });
      const zT = clamp(float(1.0).sub(dsum.div(ND)), 0.0, 1.0).toVar();
      const prev = stan.element(0).toVar();
      // NaN / spoza [0, 1] w poprzednim stanie — bierzemy zmierzoną; po PRZERWIE w smugach (uPar.z = 1) bez wygładzania
      const okZ = prev.z.greaterThanEqual(0.0).and(prev.z.lessThanEqual(1.0));
      const k = select(uPar.z.lessThan(0.5), clamp(B.uSondaRad.w, 0.0, 1.0), float(1.0));
      stan.element(0).assign(vec4(0.0, 0.0, mix(select(okZ, prev.z, zT), zT, select(okZ, k, float(1.0))), zT));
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
    const zr = zrodloSmug(B);
    const R = float(zr.R).toVar();
    const L = float(zr.lnK).toVar();
    const d = p.sub(zr.o).toVar();
    const D = length(d).toVar();
    const rho = D.div(R).toVar();
    const u = atan(d.y, d.x.add(1e-12)).mul(1 / DWA_PI).add(0.5).toVar();
    const Tv = clamp(texture(S.odczyt, vec2(u, vZT(tRho(rho, L))), float(0)), vec4(0.0), vec4(1.0)).toVar();
    const re = max(D.sub(R), 0.0).toVar();
    // PÓŁCIEŃ Z GEOMETRII: odległość piksela od POCZĄTKU zasłony na jego promieniu (bufor kątów, najbliższy kąt) — tuż
    // za masztem ostra linia, dalej ±1,2°, daleko ±7° (rozmywa się w mgiełce)
    const iz = uint(clamp(floor(u.mul(NA_U)), 0.0, NA_U - 1));
    const tz = S.zasRO.element(iz);
    const rz = rhoT(min(tz, 1.0), L);
    const dz = select(tz.greaterThan(1.5), float(0.0), max(rho.sub(rz), 0.0).mul(R)).toVar();
    const TT = SMUGI_TUNE;
    const Tk = mix(mix(Tv.x, Tv.y, smoothstep(TT.polcienOd, TT.polcienSrodekDo, dz)), Tv.z, smoothstep(TT.polcienSzerokiOd, TT.polcienSzerokiDo, dz));
    // w tarczy (ρ < 1) przepuszczalność drogi = 1 — piksel tarczy to źródło; zasłonę na nim daje własna pustka
    const R0p = max(B.uBlask.z, 1e-5);
    const Tp = select(length(p.sub(B.uBlask.xy)).div(R0p).lessThan(1.0), float(1.0), Tk).toVar();
    const st = S.stanRO.element(0);
    // własna PUSTKA piksela (surowa alfa sceny): sylwetka w tarczy i w blasku przy niej
    const R0 = max(B.uBlask.z, 1e-5);
    const pPix = pustkaTSL(alfaBezWybuchu(B, S.bezpieczny(texture(S.scena, uvTex, float(0))).a.toVar()), length(p.sub(B.uBlask.xy)).div(R0), promienPx(R0, S.uPar)).toVar();
    const wP = exp(re.negate().div(0.18));
    const N = min(Tp, mix(float(1.0), pPix, wP));
    // w — przepuszczalność dla mgiełki (źródło: tarcza + korona — w T)
    wynik.assign(vec4(N, 0.0, re, Tp));
    dod.assign(vec2(clamp(st.z, 0.0, 1.0), pPix));
    If(S.uSila.w.greaterThan(0.5), () => { podglad.assign(vec3(float(1.0).sub(N), N, 0.0)); });
    If(S.uSila.w.greaterThan(1.5), () => { podglad.assign(vec3(-2.0, pPix, 0.0)); });
  });
  return { wynik, dod, podglad };
}
