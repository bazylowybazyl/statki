// ============================================================
// BLASK SŁOŃCA w JEDNYM poście Core3D („uber”) + SONDA ZASŁONIĘCIA (kernel compute w passie compute bloomu).
//
// Kod przetłumaczony z GLSL na TSL z projektu Worldsmith (© 2026 Ovidiu Ionescu, licencja MIT — nota i pełny tekst
// licencji: `docs/ZASLUGI.md`): `src/render/post.js`
// (`lensFlareOf`: poświata wokół źródła, sześcioramienna gwiazda dyfrakcji, drobne promienie, smuga, odbicia soczewki,
// słaby pierścień widma; `PROBE_FS`: 64 próbki tarczy w obrazie HDR porównane z jasnością oczekiwaną — ile tarczy
// naprawdę widać). Wzorzec ma własny pass 1 × 1 i kompozyt w GLSL; tu sonda to kernel compute dopięty do JEDNEGO
// `renderer.compute(lista)` bloomu (bez nowego passa renderu i bez celu — wynik w buforze storage vec4), a blask liczy
// „uber” w tym samym kwadzie co ACES. Stałe, tabela sześciu odbić i pierścień widma — jak we wzorcu.
//
// Zmiany wobec wzorca (nowa gra ma Słońce od ~0,004 do ~0,53 rad promienia): odległości poświaty liczone od BRZEGU
// tarczy (duża tarcza świeci wokół brzegu, nie ze środka), gwiazda dyfrakcji gaśnie na dużej tarczy, WELON — szeroka
// poświata rosnąca z rozmiarem kątowym (z Merkurego zalewa dużą część kadru), siła z `silaBlasku` (`slonceWybory.js`).
// Zasłonięcie: sonda czyta KOLOR sceny po rozwiązaniu MSAA (głębi celu MSAA nie da się próbkować bez dodatkowego passa —
// reguła `gra-3d`, dług „mgła atmosfery za okrętem”); planeta, ring albo kadłub przed tarczą ma jasność ~1, tarcza
// dziesiątki razy więcej — próg 0,2–0,55 jasności oczekiwanej. Widoczność wygładzona w czasie (τ = `sondaTau`):
// narasta i gaśnie płynnie; próbki poza kadrem pomijane, wszystkie poza kadrem — wartość poprzednia (Słońce tuż za
// krawędzią dalej świeci w kadr).
// Bez pow() z ujemną podstawą (potęgi przez mnożenie albo exp / log z dodatnich), wynik nieujemny.
// ============================================================
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, abs, atan, clamp, cos, dot, exp, float, floor, fract, length, log, max, min, mix, select, sin, smoothstep, sqrt, step,
  storage, texture, uint, uniform, vec2, vec3, vec4
} from 'three/tsl';
import { alfaBezWybuchu, mgielkaTSL, smugiWUber } from './smugiSlonca.js';
import { SMUGI_TUNE, ZNACZNIK_TARCZY } from './slonceWybory.js';

/** Widoczna część tarczy w pikselu z alfy celu sceny (znacznik tarczy — `slonceWybory.js`). */
const widocznoscZAlfy = (a) => clamp(float(1.0).sub(a).div(1.0 - ZNACZNIK_TARCZY), 0.0, 1.0);

const LUM = vec3(0.2126, 0.7152, 0.0722);

/**
 * Uniformy blasku i sondy + bufor sondy. `uBlask` (x, y — środek tarczy w pół wysokości kadru od środka, y w górę; z —
 * promień tarczy w tych jednostkach; w — siła), `uBlaskKolor` (rgb — barwa o szczycie 1, w — welon), `uSonda` (xy —
 * środek w UV tekstury sceny, v od GÓRY; zw — promień w UV), `uSondaRad` (rgb — radiancja środka tarczy w scenie, w —
 * współczynnik wygładzenia klatki 0–1), `uSondaOn` (0 — kernel tylko przepisuje wartość), `uBlaskTarcza` (siła barwy po
 * krzywej tonów — `barwaTarczyPoKrzywej`; 0 — gałąź bez skutku). Wektory od zer (pułapka 46);
 * bufor startuje z widocznością 1.
 */
export function utworzBlaskSlonca() {
  const attr = new THREE.StorageBufferAttribute(new Float32Array([1, 0, 0, 1]), 4);
  return {
    uBlask: uniform(new THREE.Vector4(0, 0, 0, 0)),
    uBlaskKolor: uniform(new THREE.Vector4(0, 0, 0, 0)),
    uSonda: uniform(new THREE.Vector4(0, 0, 0, 0)),
    uSondaRad: uniform(new THREE.Vector4(0, 0, 0, 0)),
    uSondaOn: uniform(0),
    uBlaskTarcza: uniform(0),
    // przesunięcie alfy za wybuchem reaktora w tym renderze (0 — nie ma go; promienie wybuchu)
    uPrzesWybuchu: uniform(0),
    // A/B NARZĘDZI (nie wybór gracza): 1 — barwa po krzywej z maską „to Słońce” i wygaszaniem z siłą blasku, 2 — jak przed
    // rundą 2 (bez maski i wygaszania; porównanie zrzutów w scenie `slonce`, `--barwyR2 1`). Wartości 1 / 2, nie 0 / 1 —
    // pułapka 46 (powrót uniformu do zera po kompilacji nie dochodzi do GPU)
    uBlaskAB: uniform(1),
    // promień tarczy „na osi” w pół wysokości kadru (tg kąta / tg pół FOV) — skala welonu z ROZMIARU KĄTOWEGO; promień
    // rzutu (uBlask.z) dużej tarczy ze środkiem daleko w bok bywa kilka razy większy i welon zalewałby pół kadru
    uBlaskSkala: uniform(0),
    bufor: attr,
    sondaRW: storage(attr, 'vec4', 1).setName('slonceSonda'),
    sondaRO: storage(attr, 'vec4', 1).toReadOnly().setName('slonceSondaOdczyt'),
    kernel: null,
    // smugi Słońca (smugiSlonca.js — `zbudujSmugiSlonca`) albo null
    smugi: null,
    // promienie wybuchu reaktora (src/3d/wybuchReaktora/promienie.tsl.js) albo null
    promienie: null
  };
}

/** Lustro CPU: pociemnienie brzegowe wzorca w punkcie r (0 — środek, 1 — brzeg) — waga oczekiwanej jasności próbki. */
// promień próbek do 0,97 tarczy (znacznik w alfie — pas brzegu już nie przeszkadza; zasłona w sierpie 0,78–1 R też się liczy)
export const SONDA = Object.freeze({ probki: 64, promien: 0.97, pierscien: 64, pierscienR: [0.9, 0.99], wagaPierscienia: 0.3 });

/**
 * LUSTRO CPU sondy (testy): `widoczny(x, y)` — widoczność punktu tarczy (0–1; x, y w promieniach, y w górę) albo null —
 * poza kadrem; `prev` — { vis, sx, sy, zmierzona } poprzedni stan; `k` — współczynnik klatki. Zwraca nowy stan. Te same
 * próbki i wzory co kernel `zbudujSondeSlonca`: widoczność z 64 próbek spirali (poza kadrem pominięte), ŚRODEK widocznej
 * części ze spirali i gęstego PIERŚCIENIA przy brzegu (64 próbki r 0,9–0,99, waga 0,3 — trafia skrawek cieńszy niż
 * 0,15 R), próbki poza kadrem liczone do środka jako widoczne (tarcza w połowie za krawędzią kadru — źródło na środku
 * tarczy), a po klatce bez nic widocznego (`zmierzona` = 0) środek brany wprost (bez dojazdu ze starego miejsca).
 */
export function sondaCpu(widoczny, prev, k) {
  let suma = 0, n = 0, wc = 0, cx = 0, cy = 0;
  const probka = (r, a, wagaC, doWid) => {
    const x = r * Math.cos(a), y = r * Math.sin(a);
    const v = widoczny(x, y);
    if (v == null) { wc += wagaC; cx += x * wagaC; cy += y * wagaC; return; }
    if (doWid) { suma += v; n++; }
    wc += v * wagaC; cx += x * v * wagaC; cy += y * v * wagaC;
  };
  for (let i = 0; i < SONDA.probki; i++) probka(Math.sqrt((i + 0.5) / SONDA.probki) * SONDA.promien, i * 2.39996323, 1, true);
  const [r0, r1] = SONDA.pierscienR;
  for (let i = 0; i < SONDA.pierscien; i++) probka(r0 + (r1 - r0) * ((i * 0.618034) % 1), (i + 0.5) * 2 * Math.PI / SONDA.pierscien, SONDA.wagaPierscienia, false);
  const zmierzona = n > 0.5 ? suma / n : prev.zmierzona;
  const ma = wc > 1e-3;
  const sx = ma ? cx / wc : prev.sx, sy = ma ? cy / wc : prev.sy;
  const kS = prev.zmierzona > 1e-4 ? k : 1;
  const c = (x) => Math.min(1, Math.max(-1, x));
  return { vis: Math.min(1, Math.max(0, prev.vis + (zmierzona - prev.vis) * k)), sx: c(prev.sx + (sx - prev.sx) * kS), sy: c(prev.sy + (sy - prev.sy) * kS), zmierzona };
}

/**
 * Kernel sondy (compute(1) — 64 + 64 odczyty; koszt pomijalny): czyta teksturę sceny PO rozwiązaniu MSAA (w passie compute
 * bloomu, przed „uber”). `bezpieczny` — siatka NaN / Inf (`hdrBezpieczny` z postGry.js, podana przez Core3D — bez
 * cyklu importów). Lustro CPU: `sondaCpu`.
 */
export function zbudujSondeSlonca(B, sceneTexture, bezpieczny) {
  const sonda = B.sondaRW;
  B.kernel = Fn(() => {
    const prev = sonda.element(0).toVar();
    const suma = float(0.0).toVar();
    const n = float(0.0).toVar();
    const wc = float(0.0).toVar();
    const srodek = vec2(0.0).toVar();   // Σ waga · widoczność · przesunięcie próbki [promienie tarczy] (y w górę kadru)
    If(B.uSondaOn.greaterThan(0.5), () => {
      const probka = (r, a, wagaC, doWid) => {
        // y UV od góry — „w górę” kadru to −v
        const uvS = B.uSonda.xy.add(vec2(cos(a), sin(a).negate()).mul(r).mul(B.uSonda.zw)).toVar();
        const poz = vec2(cos(a), sin(a)).mul(r);
        If(uvS.x.greaterThanEqual(0.0).and(uvS.y.greaterThanEqual(0.0)).and(uvS.x.lessThanEqual(1.0)).and(uvS.y.lessThanEqual(1.0)), () => {
          // widoczność z ZNACZNIKA TARCZY w alfie sceny (nie z jasności — oświetlony kadłub, okna i dysze przed tarczą
          // nie udają tarczy; emitery addytywne są przezroczyste)
          const w = widocznoscZAlfy(alfaBezWybuchu(B, bezpieczny(texture(sceneTexture, uvS)).a.toVar())).toVar();
          if (doWid) { suma.addAssign(w); n.addAssign(1.0); }
          srodek.addAssign(poz.mul(w.mul(wagaC)));
          wc.addAssign(w.mul(wagaC));
        }).Else(() => {
          // poza kadrem — do ŚRODKA liczona jako widoczna (tarcza w połowie za krawędzią kadru: źródło nie ucieka do kadru)
          srodek.addAssign(poz.mul(wagaC));
          wc.addAssign(wagaC);
        });
      };
      Loop(SONDA.probki, ({ i }) => {
        const fi = float(i).toVar();
        probka(sqrt(fi.add(0.5).div(SONDA.probki)).mul(SONDA.promien).toVar(), fi.mul(2.39996323).toVar(), 1.0, true);
      });
      // gęsty PIERŚCIEŃ przy brzegu (tylko do środka): skrawek cieńszy niż 0,15 R też go ma
      const [r0, r1] = SONDA.pierscienR;
      Loop(SONDA.pierscien, ({ i }) => {
        const fi = float(i).toVar();
        probka(fract(fi.mul(0.618034)).mul(r1 - r0).add(r0).toVar(), fi.add(0.5).mul(2 * Math.PI / SONDA.pierscien).toVar(), SONDA.wagaPierscienia, false);
      });
    });
    const zmierzona = select(n.greaterThan(0.5), suma.div(max(n, 1.0)), prev.w).toVar();
    // środek widocznej części tarczy (wschód zza limbu — blask ze skrawka, nie z zasłoniętego środka); nic nie widać albo
    // wszystko poza kadrem — poprzedni
    const sr = select(wc.greaterThan(1e-3), srodek.div(max(wc, 1e-3)), prev.yz).toVar();
    const k = clamp(B.uSondaRad.w, 0.0, 1.0);
    // po klatce, w której nic nie było widać — środek wprost (wschód z drugiej strony bez dojazdu ze starego miejsca)
    const kS = select(prev.w.greaterThan(1e-4), k, float(1.0));
    const nowa = clamp(mix(prev.x, zmierzona, k), 0.0, 1.0);
    sonda.element(0).assign(vec4(nowa, clamp(mix(prev.yz, sr, kS), vec2(-1.0), vec2(1.0)), zmierzona));
  })().compute(1).setName('slonceSonda');
  return B.kernel;
}

// ── wklejane kawałki „uber” ─────────────────────────────────────────────────────────
const potega = (x, k) => exp(log(max(x, 1e-6)).mul(k));   // x^k dla x ≥ 0

const haszK = (u) => {
  const h = uint(u).mul(uint(747796405)).add(uint(2891336453)).toVar();
  h.assign(h.shiftRight(h.shiftRight(uint(28)).add(uint(4))).bitXor(h).mul(uint(277803737)));
  return float(h.shiftRight(uint(22)).bitXor(h).shiftRight(uint(8))).div(16777216.0);
};
/** Szum wartości kąta, okresowy (okres `okres` komórek). */
const szumKata = (x, okres) => {
  const i = floor(x);
  const f = fract(x);
  const a = haszK(i.sub(floor(i.div(okres)).mul(okres)).add(77.0));
  const i1 = i.add(1.0);
  const b = haszK(i1.sub(floor(i1.div(okres)).mul(okres)).add(77.0));
  return mix(a, b, f.mul(f).mul(float(3.0).sub(f.mul(2.0))));
};
/** Sześciokątny kształt przysłony (odbicia soczewki). */
const odlHeks = (p) => { const q = abs(p); return max(q.x.mul(0.866025).add(q.y.mul(0.5)), q.y); };
const duch = (q, promien, rant) => {
  const d = odlHeks(q).mul(0.55).add(length(q).mul(0.45));
  const r = vec3(1.045, 1.0, 0.955).mul(promien);
  const cialo = vec3(1.0).sub(smoothstep(r.mul(0.86), r.mul(1.03), vec3(d)));
  return cialo.mul(mix(vec3(1.0), smoothstep(r.mul(0.35), r.mul(0.98), vec3(d)), rant));
};
const DUCHY = [
  [0.36, 0.046, 0.45, [0.30, 0.55, 1.00], 0.0105], [0.66, 0.019, 0.15, [0.55, 1.00, 0.70], 0.0170],
  [1.04, 0.110, 0.80, [1.00, 0.62, 0.36], 0.0048], [1.52, 0.205, 0.90, [0.42, 0.50, 1.00], 0.0030],
  [-0.46, 0.028, 0.30, [1.00, 0.74, 0.48], 0.0085], [0.14, 0.012, 0.20, [0.70, 0.45, 1.00], 0.0120]
];

/**
 * Blask na `sceneColor` (vec4 var, liniowy HDR) — wklejany w graf „uber” przed nakładką i ACES. `uvTex` — UV kwadu
 * (v od góry), `uAspect` — szerokość / wysokość. Siła 0 (bez Słońca nowego, poza kadrem, inne strony) — gałąź pominięta.
 */
export function zastosujBlaskSlonca(B, sceneColor, uvTex, uAspect) {
  const S0 = B.uBlask.w, W0 = B.uBlaskKolor.w;
  // waga barwy po krzywej (`barwaTarczyPoKrzywej`): przypisana PRZED gałęzią — zmienna WGSL powstaje w miejscu pierwszego
  // użycia, a czyta ją kod po gałęzi (pułapki 29, 39)
  const wTarczy = float(0.0).toVar();
  wTarczy.assign(0.0);
  // widoczna część tarczy w tym pikselu (znacznik w alfie sceny) i ALFA 1 na wyjście — znacznik nie wychodzi na kanwę
  // (niezależnie od gałęzi blasku: tarcza bywa w kadrze także przy sile 0)
  const visPix = widocznoscZAlfy(alfaBezWybuchu(B, sceneColor.a)).toVar();
  // max(a, 1): znacznik tarczy i znacznik pustego nieba (oba ujemne, także po mieszaniu z dymem albo mgłą wojny) dają 1;
  // przed znacznikami alfa za niebem była zawsze ≥ 1 (niebo pisało 1), więc obraz na kanwie bez zmian
  sceneColor.a.assign(max(sceneColor.a, float(1.0)));
  If(S0.add(W0).greaterThan(1e-5), () => {
    const sondaW = B.sondaRO.element(0).toVar();
    const vis = clamp(sondaW.x, 0.0, 1.0).toVar();
    const p = vec2(uvTex.x.mul(2.0).sub(1.0).mul(uAspect), float(1.0).sub(uvTex.y).mul(2.0).sub(1.0)).toVar();
    // SMUGI (smugiSlonca.js, tylko z `B.smugi`) — POZA bramką sondy: mają własną widoczność z maski biegunowej (sonda przy
    // wyłanianiu z sierpa daje ~0, a próg 0,002 skakałby przy wąskiej szczelinie). N — widoczna część źródła (tarcza
    // + poświata) na promieniu od środka do piksela i własna pustka piksela (sylwetka); klin idzie od zasłony NA ZEWNĄTRZ,
    // jego kontrast gaśnie z odległością od brzegu (`uKsztalt.y`)
    const smU = B.smugi ? smugiWUber(B, p, uvTex) : null;
    const sm = smU ? smU.wynik : null;
    If(vis.greaterThan(0.002), () => {
      // źródło blasku = WIDOCZNA część tarczy: środek ciężkości z sondy, promień z pola (R · √widoczność) — tarcza
      // wychodząca zza limbu świeci skrawkiem, nie pierścieniem wokół zasłoniętego środka
      const s = B.uBlask.xy.add(sondaW.yz.mul(B.uBlask.z)).toVar();
      const R = B.uBlask.z.mul(sqrt(vis)).toVar();
      const d = p.sub(s).toVar();
      const r = length(d).toVar();
      const re = max(r.sub(R), 0.0).toVar();                 // od brzegu tarczy
      const sc = B.uBlaskKolor.xyz.toVar();
      const male = min(R, 0.05).toVar();
      // (kwadrat: sylwetka przed tarczą prawie czarna — jasność tarczy ~1–2 HDR × 8% to wciąż beżowy nalot na kadłubie)
      const cien1 = sm ? mix(float(1.0), sm.x, B.smugi.uSila.y.mul(exp(sm.z.negate().div(max(B.smugi.uKsztalt.y, 1e-3))))) : null;
      const cien = sm ? cien1.mul(cien1).toVar() : null;
      // poświata (veiling glare) — wzorzec, odległość od brzegu
      const x1 = re.div(male.mul(1.7).add(0.012));
      // liczona tylko tam, gdzie jej wyraz jest widoczny (re < 4: najszerszy człon 0,0065 · e^(−5) ≈ 4e−5)
      const glare = float(0.0).toVar();
      If(re.lessThan(4.0), () => {
        glare.assign(exp(x1.mul(x1).negate()).mul(0.70)
          .add(float(0.20).div(potega(re.div(male.mul(1.1).add(0.031)), 2.2).add(1.0)))
          .add(exp(re.div(-0.24)).mul(0.028)).add(exp(re.div(-0.80)).mul(0.0065)));
      });
      if (cien) glare.mulAssign(cien);
      // gwiazda dyfrakcji (6 ramion) — gaśnie na dużej tarczy
      const ramiona = vec3(0.0).toVar();
      const gwiazda = float(1.0).sub(smoothstep(0.05, 0.3, R)).toVar();
      If(r.lessThan(1.1).and(gwiazda.greaterThan(0.001)), () => {
        for (let k = 0; k < 6; k++) {
          const a = 0.30 + k * Math.PI / 6;
          const glowne = k % 2 === 0;
          const ax = vec2(Math.cos(a), Math.sin(a));
          const wzdluz = abs(dot(d, ax)).toVar();
          const wpoprz = abs(dot(d, vec2(-Math.sin(a), Math.cos(a))));
          const w = wzdluz.mul(0.0062).add(0.0014).toVar();
          const zasieg = glowne ? 0.17 + (k === 2 ? 0.07 : 0) : 0.05;
          const linia = exp(wpoprz.mul(wpoprz).div(w.mul(w)).negate()).mul(exp(wzdluz.div(-zasieg)))
            .div(wzdluz.mul(15.0).add(1.0)).mul(float(0.0014).div(w).add(0.35));
          const pas = vec3(1.0).add(cos(vec3(wzdluz.mul(105.0)).add(vec3(0.0, 1.7, 3.5))).mul(smoothstep(0.02, 0.1, wzdluz).mul(0.32)));
          ramiona.addAssign(pas.mul(linia).mul(glowne ? 1.0 : 0.4));
        }
        ramiona.mulAssign(gwiazda);
      });
      // drobne nieregularne promienie przy źródle
      const promienie = float(0.0).toVar();
      If(re.lessThan(0.45), () => {
        const an = atan(d.y, d.x.add(1e-12)).mul(1.0 / (2 * Math.PI)).add(0.5);   // atan2(0, 0) — bezpiecznik
        const drobne = szumKata(an.mul(160.0), 160.0).mul(0.65).add(szumKata(an.mul(57.0).add(3.0), 57.0).mul(0.35)).toVar();
        const f2 = drobne.mul(drobne);
        promienie.assign(f2.mul(f2).mul(drobne).mul(exp(re.div(-0.085))).div(re.mul(30.0).add(1.0))
          .mul(smoothstep(0.0, male.mul(1.5).add(0.004), re)));
      });
      if (cien) promienie.mulAssign(cien);
      const smuga = exp(abs(d.y).div(-0.0028)).mul(exp(abs(d.x).div(-0.42))).mul(0.020);
      // na dużej tarczy zasłona owija brzeg zamiast prać powierzchnię (wzorzec): na pikselach, na których tarczę WIDAĆ
      // (jasność sceny wobec jasności tarczy) zawsze, a na zasłaniających — tym mocniej, im więcej tarczy widać (vis²):
      // okręt przed prawie całą tarczą zostaje sylwetką, a nad planetą, zza której tarcza dopiero wschodzi, blask jest
      // pełny (bez ciemnej „dziury” nad zasłoniętym środkiem)
      const R0 = B.uBlask.z;
      const r0 = length(p.sub(B.uBlask.xy));
      const naDysku = smoothstep(0.2, 0.45, visPix);
      // ze smugami zasłaniające piksele obsługuje N (bez promieniowego przejścia wokół zarysu tarczy na kadłubie)
      // — tylko gdy coś tarczę zasłania (stan smug): przy czystej tarczy blask DOKŁADNIE jak bez smug
      const zaslWaga = B.smugi
        ? mix(max(naDysku, vis.mul(vis)), naDysku, B.smugi.uSila.z.mul(clamp(B.smugi.uSila.y.mul(1.5), 0.0, 1.0)).mul(smoothstep(0.005, 0.05, smU.dod.x)))
        : max(naDysku, vis.mul(vis));
      const naTarczy = mix(float(1.0), smoothstep(R0.mul(0.55), R0.mul(1.35), r0).mul(0.88).add(0.12),
        clamp(R0.sub(0.025).div(0.06), 0.0, 1.0).mul(zaslWaga)).toVar();
      const g = sc.mul(naTarczy).mul(vec3(1.0, 0.97, 0.93).mul(glare).add(ramiona.mul(0.45)).add(promienie.mul(0.65)))
        .add(sc.mul(vec3(0.45, 0.65, 1.0)).mul(smuga).mul(naTarczy)).toVar();
      // odbicia soczewki na osi przez środek kadru + słaby pierścień widma
      const rozrzut = smoothstep(0.1, 0.55, length(s));
      const gh = vec3(0.0).toVar();
      // każde odbicie tylko w swoim kole (kształt przysłony zeruje się dalej niż ~1,16 promienia od własnego środka — czerwień × 1,045)
      for (const [k, rad, rant, kol, sila] of DUCHY) {
        const q = p.add(s.mul(k)).toVar();
        If(dot(q, q).lessThan(rad * rad * 1.4), () => {
          gh.addAssign(vec3(...kol).mul(duch(q, rad, rant)).mul(sila));
        });
      }
      // pierścień widma tylko w pasie wokół promienia 0,56 (gaussy pasm do ~5 szerokości)
      const ps = p.add(s.mul(0.22)).toVar();
      const pierscien = length(ps).sub(0.56).div(0.022).toVar();
      If(abs(pierscien).lessThan(6.0), () => {
        const pm = pierscien.sub(0.9), pp = pierscien.add(0.9);
        const widmo = exp(vec3(pm.mul(pm), pierscien.mul(pierscien), pp.mul(pp)).negate());
        const luk = smoothstep(0.2, 1.0, dot(ps.div(max(length(ps), 1e-5)), s.negate().div(max(length(s), 1e-5))));
        gh.addAssign(widmo.mul(0.0011).mul(luk));
      });
      g.addAssign(sc.mul(gh).mul(rozrzut.mul(1.35)));
      // WELON (nasze): szeroka poświata rosnąca z rozmiarem kątowym — z bliska zalewa dużą część kadru
      const welon = W0.mul(exp(re.negate().div(min(R, B.uBlaskSkala).mul(0.5).add(0.3))).mul(0.92).add(0.08)).mul(naTarczy).toVar();
      if (cien) welon.mulAssign(cien);
      sceneColor.rgb.addAssign(max(g.mul(S0).add(sc.mul(welon)).mul(vis), vec3(0.0)));
      // barwa po krzywej: tarcza i najbliższy blask (do ~3 promieni od brzegu) × widoczność × siła blasku (gaśnie płynnie
      // z wygaszeniem blasku przy brzegu kadru — przy sile 0 Core3D zeruje uniform, więc bez tego barwa znikała skokiem)
      wTarczy.assign(B.uBlaskTarcza.mul(vis).mul(mix(smoothstep(0.0, 0.25, S0.add(W0)), float(1.0), step(1.5, B.uBlaskAB)))
        .mul(float(1.0).sub(smoothstep(R0.mul(1.2).add(0.01), R0.mul(3.0).add(0.06), r0))));
    });
    // MGIEŁKA (runda 7 — ośrodek, w którym smugi widać): stała, słaba poświata barwy Słońca od brzegu tarczy (siła tylko
    // z poziomu) × przepuszczalność do piksela (źródło: tarcza + ciasna korona; cień bryły: za kadłubem ciemne kliny, od
    // masztów cienkie linie — z sylwetki, nie z szumu), nie na pikselach nieprzezroczystych (pustka²), w tarczy nic.
    // Bez obecności zależnej od zasłonięcia (pulsowała przy ruchu kamery); bramka — zasięg mgiełki i poziom
    if (sm) {
      // bramka także na „smugi w tym renderze” (uSila.z): przy „wyłączone” Core3D nie odświeża uSila.x, a wynik smugWUber
      // ma wartości domyślne (re = 0, T = 1) — bez niej mgiełka zalewała cały kadr
      If(B.smugi.uSila.z.greaterThan(0.5).and(sm.z.lessThan(SMUGI_TUNE.mgielkaKoniec)).and(B.smugi.uSila.x.greaterThan(0.0)), () => {
        const pp = smU.dod.y;
        const r0 = length(p.sub(B.uBlask.xy)).div(max(B.uBlask.z, 1e-5));
        const mg = mgielkaTSL(sm.z).mul(sm.w).mul(pp.mul(pp)).mul(smoothstep(0.98, 1.06, r0));
        sceneColor.rgb.addAssign(max(B.uBlaskKolor.xyz.mul(min(B.smugi.uSila.x.mul(mg), float(1.0))), vec3(0.0)));
      });
      If(smU.podglad.x.greaterThanEqual(0.0), () => { sceneColor.rgb.assign(smU.podglad); });
      If(smU.podglad.x.lessThan(-1.5), () => { sceneColor.rgb.assign(vec3(smU.podglad.y)); });
    }
  });
  return wTarczy;
}

/**
 * BARWA TARCZY PO KRZYWEJ TONÓW (nasze): `toned` — vec3 var PO krzywej tonów (liniowy 0–1, przed sRGB), `w` — waga
 * z `zastosujBlaskSlonca`, `przed` — kolor sceny PRZED krzywą (HDR, z blaskiem). MASKA „to Słońce”: barwa piksela przed
 * krzywą (kanały / najjaśniejszy) zgodna z barwą Słońca (odchylenie zieleni i błękitu do ~0,12 pełne, od ~0,3 zero) —
 * tarcza, jej bloom, blask i welon mają przed krzywą barwę Słońca, a biały kadłub w słońcu, błysk wystrzału, smuga, płomień
 * dyszy, białe jądro wybuchu i niebieski limb atmosfery — nie, więc przy tarczy zostają swoje (bez maski krzywa wybieliła
 * je tak samo jak tarczę i brały barwę Słońca). ACES gry ścina każdy kanał osobno, więc tarcza jaśniejsza niż ~3 HDR i najbliższy blask
 * wychodzą białe w każdej barwie Słońca — piksel wypalony (najjaśniejszy kanał 0,7 → 0,97) przy tarczy MNOŻY się przez
 * barwę Słońca (`uBlaskKolor.rgb`, szczyt 1): toned' = toned · mix(1, barwa, w · wypalenie · biel), biel = ile
 * piksel jest bielszy (najciemniejszy / najjaśniejszy kanał) niż barwa Słońca — piksel, który barwę już ma (duża tarcza
 * z bliska), nie dostaje jej drugi raz. Mnożenie, nie zastąpienie —
 * różnice między tarczą (biel) a blaskiem tuż przy niej (już ciepły) zostają, a jądro wypalone we wszystkich kanałach
 * dostaje barwę o 40% bliżej bieli — tarcza czyta się jaśniejszym kołem w cieplejszym blasku. Okręt przed tarczą (ciemny) i reszta kadru — bez zmian; barwa
 * ze szczytem w czerwieni i zielenią wyraźnie niżej — pomarańcz, nie brudna żółć. Waga 0 (barwa dzisiejsza, bez Słońca,
 * inne strony) — bez skutku.
 */
export function barwaTarczyPoKrzywej(B, toned, w, przed) {
  If(w.greaterThan(1e-4), () => {
    const m = max(toned.r, max(toned.g, toned.b)).toVar();
    const pm = max(przed.r, max(przed.g, przed.b));
    const ch = max(przed, vec3(0.0)).div(max(pm, 1e-4));
    const odch = max(abs(ch.g.sub(B.uBlaskKolor.y)), abs(ch.b.sub(B.uBlaskKolor.z)));
    const zgodna = mix(float(1.0).sub(smoothstep(0.12, 0.3, odch)), float(1.0), step(1.5, B.uBlaskAB));
    // tylko to, co krzywa WYBIELIŁA: biel piksela (najciemniejszy / najjaśniejszy kanał) ponad biel barwy Słońca — duża
    // tarcza z bliska (jasność ~1 HDR) ma barwę w obrazie i nie dostaje jej drugi raz
    const n = min(toned.r, min(toned.g, toned.b)).toVar();
    const bMin = min(B.uBlaskKolor.x, min(B.uBlaskKolor.y, B.uBlaskKolor.z));
    const biel = clamp(n.div(max(m, 1e-4)).sub(bMin).div(max(float(1.0).sub(bMin), 1e-3)), 0.0, 1.0);
    const k = w.mul(smoothstep(0.7, 0.97, m)).mul(biel).mul(zgodna);
    // jądro wypalone we WSZYSTKICH kanałach (środek jasnej tarczy) — barwa o 40% bliżej bieli: gorący środek w cieplejszym
    // blasku, tarcza czyta się kołem (ta sama barwa na tarczy i na blasku tuż przy niej zlewała je w jedną plamę)
    const kol = mix(B.uBlaskKolor.xyz, vec3(1.0), smoothstep(0.9, 0.99, n).mul(0.4));
    toned.mulAssign(mix(vec3(1.0), kol, k));
  });
}
