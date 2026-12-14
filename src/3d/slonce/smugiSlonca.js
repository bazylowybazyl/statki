// ============================================================
// SMUGI SŁOŃCA („god rays”, crepuscular rays) — nowa gra (`Core3D.jedenSwiat`), Słońce nowe.
//
// Słowa użytkownika 2026-12-14: „patrzę na słońce, przed kamerą jest statek — chcę mieć piękne shafty”.
//
// Technika (runda 2): MASKA BIEGUNOWA wokół środka tarczy. Promień od piksela do środka tarczy przecina ją wzdłuż
// promienia tarczy o tym samym kącie, więc widoczność promienia piksela POZA tarczą zależy tylko od kąta, a W tarczy —
// od kąta i odległości od środka. Trzy kernele compute na liście `extra` passa compute bloomu (bez passów renderu
// i celów — reguła `core3d`), tekstury stałego rozmiaru (rozdzielczość sama idzie za rozmiarem tarczy):
//   1 MASKA (KATY × PROMIENIE): widoczność tarczy w punkcie (θ, ρ) — dwa odczyty sceny w PEŁNEJ rozdzielczości
//     (siatka NaN / Inf), jasność wobec oczekiwanej jasności tarczy z pociemnieniem brzegu, próg dolny i górny (okna
//     i lampy jaśniejsze od tarczy to coś przed nią); punkt poza prawdziwą tarczą (koło rzutu daleko od osi wystaje
//     bokami) przesunięty w głąb; punkt poza kadrem — widoczny (nic o nim nie wiemy).
//   2 SUMA NARASTAJĄCA po ρ dla każdego kąta, w czterech kanałach: ostry, rozmyty po kącie ~±1,2°, szeroko ~7° z lewej
//     i z prawej (miękkość smug rośnie z odległością od tarczy; szczelina = zasłona z obu stron). Widoczność odcinka [a, b] promienia = (C(b) − C(a)) / (b − a).
//   3 STAN (compute(1)): zasłonięta część pierścienia tarczy (128 kątów), wygładzona w czasie jak sonda.
// „Uber” (`smugiWUber`): N — widoczność odcinka promienia piksela tuż przy nim: w tarczy [ρ − 0,12; ρ] (piksel na
// kadłubie przed tarczą zasłania sam siebie — ostra sylwetka), poza tarczą pierścień [0,6; 1] (blask idzie z brzegu)
// — przejście ciągłe na brzegu tarczy (bez zarysu tarczy na zasłonach). Dwa odczyty na piksel. Bez zasłon N = 1
// dokładnie, a jasne snopy mają siłę z zasłonięcia (stan) — zwykły widok Słońca bez zmian.
// Koszt i liczby: `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`.
// ============================================================
import { StorageTexture, StorageBufferAttribute, HalfFloatType, RGBAFormat, LinearFilter, ClampToEdgeWrapping, RepeatWrapping, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, Return, atan, clamp, cos, cross, dot, exp, float, int, length, log, max, min, mix, normalize, select,
  sin, smoothstep, sqrt, storage, texture, textureStore, uint, uniform, uv, uvec2, vec2, vec3, vec4, instanceIndex
} from 'three/tsl';

const LUM = vec3(0.2126, 0.7152, 0.0722);
/** Rozmiar maski biegunowej: kąty × promienie (stały — nie zależy od bufora sceny). */
export const SMUGI_MASKA = Object.freeze({ katy: 1024, promienie: 64 });
/** Odcinek promienia tarczy, z którego piksel bierze widoczność: w tarczy (część promienia) i poza nią (pierścień). */
export const SMUGI_ODCINEK = Object.freeze({ wTarczy: 0.2, pozaTarcza: 0.4, przejscieOd: 1.0, przejscieDo: 1.6 });
/** Rozmycie po kącie: kanał środkowy i szeroki — krok [°] i liczba próbek z każdej strony. */
export const SMUGI_ROZMYCIE = Object.freeze({ srodkowy: [0.6, 2], szeroki: [1.0, 7] });
/**
 * Próg widoczności tarczy (jasność sceny / oczekiwana). Górny próg: rzecz kilka razy JAŚNIEJSZA od tarczy (okna i lampy
 * kadłuba, dysze, wybuchy) to nie tarcza, tylko coś przed nią — duża tarcza ma jasność ~1,1 HDR.
 */
export const SMUGI_PROG = Object.freeze({ od: 0.12, do: 0.4, goraOd: 1.6, goraDo: 2.3 });
const widocznoscTarczy = (st) => smoothstep(SMUGI_PROG.od, SMUGI_PROG.do, st).mul(float(1.0).sub(smoothstep(SMUGI_PROG.goraOd, SMUGI_PROG.goraDo, st)));
const DWA_PI = Math.PI * 2;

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

// kąt między kierunkiem piksela `p` (pół wysokości kadru, y w górę) a środkiem Słońca (atan2 — dokładny także dla tarczy
// 0,004 rad i dla tarczy daleko od osi, gdzie koło rzutu się rozjeżdża)
function katOdSlonca(S, p) {
  const d = normalize(vec3(p.x.mul(S.uPar.x), p.y.mul(S.uPar.x), 1.0));
  return atan(length(cross(d, S.uKier.xyz)), dot(d, S.uKier.xyz));
}

// pociemnienie brzegowe wzorca (jak sonda): oczekiwana jasność tarczy w punkcie kąta `a` od środka
function oczekiwanaJasnosc(B, a, kat) {
  const r = clamp(a.div(max(kat, 1e-7)), 0.0, 1.0);
  const mu = sqrt(max(float(1.0).sub(r.mul(r)), 0.0));
  const mu08 = exp(log(max(mu, 1e-5)).mul(0.8));
  const limb = vec3(1.0).sub(vec3(0.5, 0.62, 0.78).mul(float(1.0).sub(mu08)));
  return max(dot(B.uSondaRad.xyz.mul(limb), LUM), 1e-4);
}

// v tekstury sumy dla ρ: teksel j trzyma C((j + 1) / NR) — środek teksela w v = (j + 0,5) / NR
const vSumy = (rho) => rho.sub(0.5 / SMUGI_MASKA.promienie);

/**
 * Smugi przy blasku `B` (`utworzBlaskSlonca`): tekstury, uniformy, bufor stanu i 3 kernele. `sceneTexture` — bufor sceny
 * (po rozwiązaniu MSAA), `bezpieczny` — siatka NaN / Inf (`hdrBezpieczny`, podana przez Core3D). Wynik w `B.smugi`.
 * Uniformy (wektory od zer — pułapka 46): `uKier` (xyz — kierunek do środka Słońca w osiach kamery: prawo, góra, przód;
 * w — promień kątowy rysowanej tarczy), `uPar` (x — tg pół FOV, y — szer. / wys., w — kąt piksela sceny), `uSila` (x —
 * jasne, y — ciemne, z — 1 = smugi w tym renderze, w — podgląd narzędzi), `uKsztalt` (x — zasięg jasnych snopów, y —
 * zasięg kontrastu klinów [pół wysokości kadru], z — wzmocnienie przy częściowym zasłonięciu).
 */
export function zbudujSmugiSlonca(B, sceneTexture, bezpieczny) {
  const NA = SMUGI_MASKA.katy, NR = SMUGI_MASKA.promienie;
  const attr = new StorageBufferAttribute(new Float32Array([0, 0, 0, 0]), 4);
  const S = {
    uKier: uniform(new Vector4(0, 0, 0, 0)),
    uPar: uniform(new Vector4(0, 0, 0, 0)),
    uSila: uniform(new Vector4(0, 0, 0, 0)),
    uKsztalt: uniform(new Vector4(0, 0, 0, 0)),
    maska: celSmug('slonceSmugi.maska'),
    suma: celSmug('slonceSmugi.suma'),
    bufor: attr,
    stanRW: storage(attr, 'vec4', 1).setName('slonceSmugiStan'),
    stanRO: storage(attr, 'vec4', 1).toReadOnly().setName('slonceSmugiStanOdczyt'),
    kernele: [],
    odczyt: null
  };
  const { uKier, uPar } = S;
  const uvZP = (q) => vec2(q.x.div(uPar.y).mul(0.5).add(0.5), float(0.5).sub(q.y.mul(0.5)));
  const katOd = (p) => katOdSlonca(S, p);

  // 1) MASKA biegunowa
  {
    const out = S.maska;
    S.kernele.push(Fn(() => {
      If(instanceIndex.greaterThanEqual(uint(NA * NR)), () => { Return(); });
      const i = instanceIndex.mod(uint(NA)).toVar();
      const j = instanceIndex.div(uint(NA)).toVar();
      const th = float(i).add(0.5).mul(DWA_PI / NA).sub(Math.PI).toVar();
      const kier = vec2(cos(th), sin(th)).toVar();
      const s = vec2(B.uBlask.x, B.uBlask.y).toVar();
      const kat = uKier.w;
      // pas brzegu rysowanej tarczy (wygładzony, ciemnieje) — czytany w głąb
      const lim = max(kat.sub(uPar.w.mul(1.0)).sub(kat.mul(0.03)), kat.mul(0.2)).toVar();
      const vis = float(0.0).toVar();
      for (const f of [0.25, 0.75]) {
        const q = s.add(kier.mul(B.uBlask.z.mul(float(j).add(f).div(NR)))).toVar();
        const a = katOd(q).toVar();
        If(a.greaterThan(lim), () => { q.assign(s.add(q.sub(s).mul(lim.div(max(a, 1e-7))))); a.assign(lim); });
        const uvS = uvZP(q).toVar();
        const w = float(1.0).toVar();
        If(uvS.x.greaterThanEqual(0.0).and(uvS.y.greaterThanEqual(0.0)).and(uvS.x.lessThanEqual(1.0)).and(uvS.y.lessThanEqual(1.0)), () => {
          const c = bezpieczny(texture(sceneTexture, uvS)).rgb;
          w.assign(widocznoscTarczy(max(dot(max(c, vec3(0.0)), LUM), 0.0).div(oczekiwanaJasnosc(B, a, kat))));
        });
        vis.addAssign(w.mul(0.5));
      }
      textureStore(out, uvec2(i, j), vec4(vis, 0.0, 0.0, 1.0));
    })().compute(NA * NR).setName('slonceSmugiMaska'));
  }

  // 2) SUMA NARASTAJĄCA po ρ (cztery kanały: ostry, rozmyty po kącie, szeroko z LEWEJ i z PRAWEJ — bez środka; szczelina
  //    = widoczna, a zasłonięta z obu stron, krawędź odsłoniętego wachlarza — zasłonięta tylko z jednej)
  {
    const wej = texture(S.maska, vec2(0));
    const out = S.suma;
    const [kM, nM] = SMUGI_ROZMYCIE.srodkowy, [kW, nW] = SMUGI_ROZMYCIE.szeroki;
    const dM = kM / 360, dW = kW / 360;   // krok w u (kąt / 2π)
    S.kernele.push(Fn(() => {
      If(instanceIndex.greaterThanEqual(uint(NA)), () => { Return(); });
      const i = instanceIndex.toVar();
      const u0 = float(i).add(0.5).div(NA).toVar();
      const cs = float(0.0).toVar(), cm = float(0.0).toVar(), cl = float(0.0).toVar(), cp = float(0.0).toVar();
      Loop({ start: int(0), end: int(NR), type: 'int', condition: '<' }, ({ i: j }) => {
        const v = float(j).add(0.5).div(NR).toVar();
        cs.addAssign(texture(wej, vec2(u0, v)).r);
        const sm = float(0.0).toVar();
        for (let k = -nM; k <= nM; k++) sm.addAssign(texture(wej, vec2(u0.add(k * dM), v)).r);
        cm.addAssign(sm.div(2 * nM + 1));
        const sl = float(0.0).toVar(), sp = float(0.0).toVar();
        for (let k = 1; k <= nW; k++) {
          sl.addAssign(texture(wej, vec2(u0.sub(k * dW), v)).r);
          sp.addAssign(texture(wej, vec2(u0.add(k * dW), v)).r);
        }
        cl.addAssign(sl.div(nW));
        cp.addAssign(sp.div(nW));
        textureStore(out, uvec2(i, uint(j)), vec4(cs, cm, cl, cp).div(NR));
      });
    })().compute(NA).setName('slonceSmugiSuma'));
  }

  // 3) STAN: zasłonięta część pierścienia [0,6; 1] (128 kątów), wygładzona w czasie (współczynnik klatki sondy)
  {
    const C = texture(S.suma, vec2(0));
    const stan = S.stanRW;
    const N = 128;
    S.kernele.push(Fn(() => {
      const suma = float(0.0).toVar();
      Loop(N, ({ i }) => {
        const u = float(i).add(0.5).div(N);
        const cb = texture(C, vec2(u, vSumy(float(1.0)))).r;
        const ca = texture(C, vec2(u, vSumy(float(1.0 - SMUGI_ODCINEK.pozaTarcza)))).r;
        suma.addAssign(clamp(cb.sub(ca).div(SMUGI_ODCINEK.pozaTarcza), 0.0, 1.0));
      });
      const zmierzona = clamp(float(1.0).sub(suma.div(N)), 0.0, 1.0);
      const prev = stan.element(0).toVar();
      const k = clamp(B.uSondaRad.w, 0.0, 1.0);
      stan.element(0).assign(vec4(mix(prev.x, zmierzona, k), zmierzona, 0.0, 0.0));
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
 * Smugi w „uber” (wklejane w gałąź blasku): `p` — piksel w pół wysokości kadru (y w górę). Zwraca { wynik — vec4 var
 * (x — N: widoczność odcinka promienia piksel → środek tarczy tuż przy pikselu, 0–1, 1 bez smug; y — zasłonięta część
 * pierścienia tarczy, wygładzona; z — odległość od brzegu tarczy [pół wysokości kadru]; w — szczegół kątowy widoczności
 * (szczeliny węższe niż szerokie rozmycie)), podglad — vec3 var (narzędzia;
 * x < 0 — bez podglądu; −2 — podgląd jasności sceny) }.
 */
export function smugiWUber(B, p) {
  const S = B.smugi;
  const NR = SMUGI_MASKA.promienie, O = SMUGI_ODCINEK;
  const wynik = vec4(1.0, 0.0, 0.0, 0.0).toVar();
  const podglad = vec3(-1.0).toVar();
  If(S.uSila.z.greaterThan(0.5), () => {
    const R = max(B.uBlask.z, 1e-5);
    const d = p.sub(B.uBlask.xy).toVar();
    const D = length(d).toVar();
    const rho = D.div(R).toVar();
    const u = atan(d.y, d.x.add(1e-12)).mul(1 / DWA_PI).add(0.5).toVar();
    // odcinek promienia [a, b]: w tarczy tuż przy pikselu, poza tarczą pierścień; ciągły na brzegu
    const dl = mix(float(O.wTarczy), float(O.pozaTarcza), smoothstep(O.przejscieOd, O.przejscieDo, rho));
    const b = min(rho, 1.0).toVar();
    const a = max(b.sub(dl), 0.0).toVar();
    const sumaW = (r) => {
      const c = texture(S.odczyt, vec2(u, vSumy(r)), float(0));
      return c.mul(select(r.lessThan(1 / NR), r.mul(NR), float(1.0)));
    };
    const Nv = clamp(sumaW(b).sub(sumaW(a)).div(max(b.sub(a), 1 / NR)), vec4(0.0), vec4(1.0)).toVar();
    // miękkość rośnie z odległością od brzegu tarczy (ostry → po kącie ~±1,2° → szeroko ~±7°)
    const re = max(D.sub(R), 0.0).toVar();
    const szeroki = Nv.z.add(Nv.w).mul(0.5);
    // w tarczy i tuż przy niej kanał rozmyty po kącie (±1,2°): oświetlony pokład przy dużej tarczy (~1,1 HDR) bywa jasny
    // jak tarcza — ostry kanał rozciągał takie plamki w promieniste pasma na kadłubie
    const N = mix(Nv.y, szeroki, smoothstep(0.15, 0.9, re));
    // PROMIENIE: szczelina — widoczna, a zasłonięta Z OBU STRON (luki między nadbudówkami, między wieżami); krawędź
    // odsłoniętej części tarczy (zasłonięta z jednej strony) snopu nie daje
    const Nd = mix(Nv.x, Nv.y, smoothstep(0.0, 0.3, re));
    const promienie = max(Nd.sub(max(Nv.z, Nv.w)), 0.0);
    const zas = clamp(S.stanRO.element(0).x, 0.0, 1.0);
    wynik.assign(vec4(N, zas, re, promienie));
    If(S.uSila.w.greaterThan(0.5), () => { podglad.assign(vec3(float(1.0).sub(N), N, promienie.mul(4.0))); });
    If(S.uSila.w.greaterThan(1.5), () => { podglad.assign(vec3(-2.0)); });
  });
  return { wynik, podglad };
}
