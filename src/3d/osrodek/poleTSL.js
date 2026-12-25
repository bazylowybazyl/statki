// POLE OŚRODKA W MATERIALE TERENU — wykop, wał i fale z `danePola.js` jako haki sceny planety (`ladowisko`), więc krater jest tym
// samym gruntem, a lej tą samą taflą co morze: bez łat, bez szwu, z głębią i odbiciami terenu. Wierzchołek dostaje przesunięcie, piksel
// nachylenie liczone wprost z pola (nie zależy od siatki, która ślizga się pod kamerą), barwę świeżej ziemi i cień wnętrza.
// Bez czynnego pola cały kod omija jeden warunek na uniformie.
import { Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Break, If, Loop, clamp, dFdx, dFdy, dot, exp2, float, floor, int, ivec2, length, log2, max, min, mix, sin, smoothstep, sqrt, texture, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { N, POZIOMY } from './danePola.js';
import { SKALA_POCH } from './kafel.js';

const odw = x => float(1).sub(x), sat = x => clamp(x, 0, 1);
/** Skale rozoranej ziemi: bok kafla [m], wysokość brył [m] i obrót, żeby żadna nie leżała w rzędzie z drugą. */
const SKALE = [{ bok: 233, h: 9.5, kat: 2.13 }, { bok: 57, h: 2.7, kat: 4.02 }, { bok: 13.7, h: 0.44, kat: 0.35 }, { bok: 3.3, h: 0.08, kat: 5.21 }];
const WYGIECIE = { bok: 410, ile: 56 };
const PLAMY = { bok: 910, kat: 0.9 }, BRUZDY = { wzdluz: 760, wpoprzek: 118, h: 3.6, rozmycie: 3 };
/** Średnia wysokość kafla: do niej zbiega mipmapa, więc z daleka bryły niczego nie podnoszą. */
const SREDNIA = 0.558;
/** Próbki cienia ku Słońcu: pierwsza [m], ile razy dalej każda następna i ich liczba. */
const CIEN = [13, 1.42, 12];
/** Ile próbek trzeba, żeby sięgnąć `zasieg` metrów. */
export const probekCienia = zasieg => zasieg < CIEN[0] ? 0 : Math.min(CIEN[2], 1 + Math.ceil(Math.log(zasieg / CIEN[0]) / Math.log(CIEN[1])));

/**
 * Współczynniki wielomianów wag czterech sąsiednich próbek (Mitchell–Netravali; między krzywą sklejaną a ostrym Mitchellem:
 * pojedyncza próbka wyrwana przez węzeł kadłuba nie robi w ścianie okrągłej dziury).
 */
function jadro(B = 0.65, C = 0.175) {
  const f = x => {
    const a = Math.abs(x);
    return (a < 1 ? (12 - 9 * B - 6 * C) * a ** 3 + (-18 + 12 * B + 6 * C) * a * a + 6 - 2 * B : a < 2 ? (-B - 6 * C) * a ** 3 + (6 * B + 30 * C) * a * a + (-12 * B - 48 * C) * a + 8 * B + 24 * C : 0) / 6;
  };
  const wiersze = [[], [], [], []];
  for (let k = 0; k < 4; k++) {
    // Wielomian trzeciego stopnia przez cztery punkty: f(t − (k − 1)) dla t = 0, 1/3, 2/3, 1.
    const y = [0, 1 / 3, 2 / 3, 1 - 1e-9].map(t => f(t - (k - 1)));
    wiersze[0][k] = y[0];
    wiersze[1][k] = (-11 * y[0] + 18 * y[1] - 9 * y[2] + 2 * y[3]) / 2;
    wiersze[2][k] = (18 * y[0] - 45 * y[1] + 36 * y[2] - 9 * y[3]) / 2;
    wiersze[3][k] = (-9 * y[0] + 27 * y[1] - 27 * y[2] + 9 * y[3]) / 2;
  }
  return wiersze;
}
export const WAGI = jadro();
const waga = f => { const [a, b, c, d] = WAGI.map(w => vec4(...w)); return a.add(b.add(c.add(d.mul(f)).mul(f)).mul(f)).toVar(); };
const pochWagi = f => { const [, b, c, d] = WAGI.map(w => vec4(...w)); return b.add(c.mul(2).add(d.mul(3).mul(f)).mul(f)).toVar(); };

/** `dane` — `DanePola` (tekstury pola), `kafel` — rozorana ziemia, `barwy` — `barwyZiemi`. */
export function poleTSL({ tekstura, dawna }, kafel, barwy) {
  const U = {
    czynne: uniform(0), droga: uniform(new Vector2(1, 1)), oczko: uniform(16), promien: uniform(6371000), czas: uniform(0),
    // Środek pola i jego osie w osiach terenu pod okiem.
    srodek: uniform(new Vector3()), osU: uniform(new Vector3(1, 0, 0)), osV: uniform(new Vector3(0, 1, 0)), pion: uniform(new Vector3(0, 0, 1)),
    // Ruszona część pola [m]: umin, vmin, umax, vmax. `cienie` — z zapasem na cień wału.
    zakres: uniform(new Vector4()), cienie: uniform(new Vector4()),
    // Kierunek do Słońca na polu, tangens wysokości, siła; ile próbek cienia ma sens przy tej wysokości Słońca i głębokości wykopu.
    slonce: uniform(new Vector4(1, 0, 1, 1)), probek: uniform(0, 'int'),
    // Kierunek poślizgu kadłuba na polu i jego udział.
    slizg: uniform(new Vector4(1, 0, 0, 0)),
    // Przesunięcie wzoru brył, gdy rdzeń przestawia okno pola: szum zostaje na swoim miejscu w terenie.
    faza: uniform(new Vector2()),
    // Żar: odcinek od–do i promień z siłą.
    zar: uniform(new Vector4()), zarMoc: uniform(new Vector2(1, 0))
  };
  /** Jedna uśredniona próbka: czy w zasięgu jądra wygładzania cokolwiek się ruszyło. Prostokąt pola jest dużo większy od wykopu. */
  const srednio = (q, odstep) => czytaj(q, log2(max(1, odstep.div(U.oczko).mul(1.35))).add(1.4).max(2.4));
  const ruszone = s => max(max(s.x.abs(), s.z.abs()).mul(0.2), max(s.y, s.w)).greaterThan(0.0015);

  const obrot = (q, kat) => { const c = Math.cos(kat), s = Math.sin(kat); return vec2(q.x.mul(c).add(q.y.mul(s)), q.y.mul(c).sub(q.x.mul(s))); };
  // Węzeł bazowy z uv: bez niego każda próbka mnożyłaby uv przez macierz tekstury.
  const probka = texture(tekstura, vec2(0)), ziarno = texture(kafel, vec2(0));
  const czytaj = (q, poziom) => probka.sample(q.div(U.oczko.mul(N)).add(0.5 + 0.5 / N)).level(poziom);
  const w = (r, q) => q.x.greaterThan(r.x).and(q.y.greaterThan(r.y)).and(q.x.lessThan(r.z)).and(q.y.lessThan(r.w));
  /** Rzut środkowy na pole [m]. Liczony od środka pola, bo pełne współrzędne planety gubią w f32 pół metra. */
  const naPole = lok => { const d = lok.sub(U.srodek).toVar(); return vec2(dot(U.osU, d), dot(U.osV, d)).div(dot(U.pion, d).div(U.promien).add(1)); };

  /**
   * Szesnaście próbek pomniejszenia `poziom` (int): wartość do `s`, nachylenia gruntu do `gz` i wody do `ge` [m/m], z wagą `ile`. W pełnej
   * dokładności grunt i woda przechodzą od stanu sprzed pakietu; gdy nic się nie rusza, dawna tekstura nie jest czytana.
   */
  function wygladz(q, poziom, ile, s, gz, ge) {
    const skala = exp2(float(poziom).negate()).toVar(), kres = int(N).shiftRight(poziom).sub(1).toVar();
    const x = q.div(U.oczko).add(N / 2 + 0.5).mul(skala).sub(0.5).toVar(), i = floor(x).toVar(), f = x.sub(i).toVar(), c = ivec2(i).toVar();
    const wx = waga(f.x), wy = waga(f.y), px = gz && pochWagi(f.x), py = gz && pochWagi(f.y), S = vec4(0).toVar(), P = vec4(0).toVar();
    S.assign(vec4(0)); P.assign(vec4(0));
    for (let j = 0; j < 4; j++) {
      const t = [0, 1, 2, 3].map(k => textureLoad(tekstura, clamp(c.add(ivec2(k - 1, j - 1)), ivec2(0), ivec2(kres)), poziom).toVar()), y = 'xyzw'[j];
      const A = t[0].mul(wx.x).add(t[1].mul(wx.y)).add(t[2].mul(wx.z)).add(t[3].mul(wx.w)).toVar();
      S.addAssign(A.mul(wy[y]));
      if (gz) P.addAssign(vec4(t[0].xz.mul(px.x).add(t[1].xz.mul(px.y)).add(t[2].xz.mul(px.z)).add(t[3].xz.mul(px.w)).mul(wy[y]), A.xz.mul(py[y])));
    }
    If(poziom.equal(0).and(min(U.droga.x, U.droga.y).lessThan(1)), () => {
      const S2 = vec2(0).toVar(), P2 = vec4(0).toVar();
      S2.assign(vec2(0)); P2.assign(vec4(0));
      for (let j = 0; j < 4; j++) {
        const t = [0, 1, 2, 3].map(k => textureLoad(dawna, clamp(c.add(ivec2(k - 1, j - 1)), ivec2(0), ivec2(kres)), int(0)).xy.toVar()), y = 'xyzw'[j];
        const A = t[0].mul(wx.x).add(t[1].mul(wx.y)).add(t[2].mul(wx.z)).add(t[3].mul(wx.w)).toVar();
        S2.addAssign(A.mul(wy[y]));
        if (gz) P2.addAssign(vec4(t[0].mul(px.x).add(t[1].mul(px.y)).add(t[2].mul(px.z)).add(t[3].mul(px.w)).mul(wy[y]), A.mul(py[y])));
      }
      S.assign(mix(vec4(S2.x, S.y, S2.y, S.w), S, vec4(U.droga.x, 1, U.droga.y, 1)));
      if (gz) P.assign(mix(P2, P, vec4(U.droga, U.droga)));
    });
    s.addAssign(S.mul(ile));
    if (gz) { P.mulAssign(skala.div(U.oczko).mul(ile)); gz.addAssign(P.xz); ge.addAssign(P.yw); }
  }
  /**
   * Miejsce lekko wygięte szumem, po nim czyta się całe pole (kształt, światło i cień z tego samego miejsca): osypywanie w rdzeniu idzie
   * po czterech sąsiadach, więc bez tego ściany krateru są czterema płaszczyznami piramidy.
   */
  const wygnij = p => p.add(ziarno.sample(obrot(p.add(U.faza), 1.2).div(WYGIECIE.bok)).level(2.5).ra.sub(vec2(SREDNIA, 0.5)).mul(WYGIECIE.ile));
  /** Pole wygładzone do `odstep` metrów: pomniejszenie pasujące do odstępu, przy zmianie poziomu przez chwilę oba. */
  function pole(q, odstep, s, gz = null, ge = null) {
    const l = log2(max(1, odstep.div(U.oczko).mul(1.35))).min(POZIOMY - 1).toVar(), dol = floor(l).toVar(), reszta = smoothstep(0.78, 1, l.sub(dol)).toVar();
    wygladz(q, int(dol).toVar(), odw(reszta), s, gz, ge);
    If(reszta.greaterThan(0), () => { wygladz(q, int(dol.add(1)).toVar(), reszta, s, gz, ge); });
  }

  const naKafel = (q, { bok, kat }) => obrot(q, kat).div(bok);
  /** Które bryły unosi siatka albo piksel o odstępie `odstep`. */
  const niesie = ({ bok }, odstep) => odw(smoothstep(bok / 20, bok / 7, odstep));

  /**
   * Ile świeżej ziemi: udział `slad` to prawdopodobieństwo, a o miejscu decyduje szum `n` (średnio 0,5). Osypka za wałem rzednie
   * więc grudkami i kępami, zamiast blednąć albo kończyć się równą krawędzią.
   */
  const maska = (slad, n) => { const t = slad.mul(-1.15).add(1.02).toVar(); return smoothstep(t.sub(0.10), t.add(0.20), n).mul(smoothstep(0.015, 0.09, slad)); };

  /** W głębi wykopu dawnej powierzchni nie ma, nawet gdy kadłub ominął pojedynczą próbkę. */
  const odkryte = s => { s.y.assign(max(s.y, smoothstep(2, 9, s.x.negate()))); };

  // ---- wierzchołek
  const gdzieJest = (lok, co) => { If(U.czynne.greaterThan(0), () => { const q = naPole(lok).toVar(); If(w(U.zakres, q), () => { co(q); }); }); };
  function przesun(lok, war) {
    const p = lok.toVar();
    gdzieJest(p, q => {
      const odstep = length(p.xy).mul(0.0125).add(1).toVar();
      If(ruszone(srednio(q, odstep)), () => { p.addAssign(U.pion.mul(wysokosc(q, odstep, war))); });
    });
    return p;
  }
  /** O ile metrów przesuwa się wierzchołek: na lądzie wykop z bryłami, na wodzie wychylenie tafli. `war` — `v.warunki` terenu albo null (sucho). */
  function wysokosc(q, odstep, war) {
    const s = vec4(0).toVar(), wzor = q.add(U.faza).toVar();
    s.assign(vec4(0));
    pole(wygnij(q).toVar(), odstep, s);
    odkryte(s);
    const dz = s.x.toVar();
    If(s.y.greaterThan(0.01), () => {
      // Bryły tylko tak drobne, jak siatka uniesie. Reszta jest w świetle piksela.
      const m = maska(s.y, ziarno.sample(naKafel(wzor, PLAMY)).level(0).r.sub(SREDNIA).mul(0.9).add(0.5)).toVar(), z = float(0).toVar();
      z.assign(0);
      for (const S of SKALE.slice(0, 3)) {
        const ile = niesie(S, odstep).toVar();
        If(ile.greaterThan(0), () => { z.addAssign(ziarno.sample(naKafel(wzor, S)).level(log2(max(1, odstep.mul(256 / S.bok)))).r.sub(SREDNIA).mul(ile).mul(S.h)); });
      }
      dz.addAssign(z.mul(m));
    });
    if (!war) return dz;
    const woda = max(smoothstep(0, 1.8, war.x.negate()), smoothstep(0, 0.0007, war.w.negate())).toVar();
    // Przy brzegu wykop zostawia groblę z nietkniętego gruntu. Bez niej morze kończyło się nad kraterem pionową ścianą wody.
    const grobla = smoothstep(0.05, 1.5, war.x).mul(smoothstep(0, 0.0022, war.w)).toVar();
    // Lej nie odsłania dna morza (pod taflą jest tylko woda).
    const dno = mix(float(-400), min(0, war.x.add(0.3)), smoothstep(0, 2, war.x.negate()));
    return mix(dz.max(0), dz, grobla).mul(odw(woda)).add(clamp(s.z.mul(woda), dno, 120));
  }
  /** Korzeń rośliny albo kamienia: w świeżej ziemi znika pod dnem, poza nią idzie z gruntem. */
  function korzen(lok) {
    gdzieJest(lok, q => {
      // Jedna próbka: woła to każdy wierzchołek każdej trawy i drzewa w okolicy.
      const s = czytaj(q, float(0)).toVar();
      lok.addAssign(U.pion.mul(s.x.sub(smoothstep(0.12, 0.24, max(s.y, s.x.mul(-0.05))).mul(4000))));
    });
  }

  // ---- piksel. Haki jednego piksela dzielą próbkę pola: kluczem jest węzeł `piksel`, nowy przy każdej budowie shadera.
  const pamiec = new WeakMap();
  function wPikselu(lok, piksel) {
    let W = pamiec.get(piksel);
    if (W) return W;
    const v2 = () => vec2(0).toVar(), v1 = () => float(0).toVar();
    W = { q: v2(), pole: v2(), wzor: v2(), s: vec4(0).toVar(), gz: v2(), ge: v2(), jest: v1(), swieza: v1(), pyl: v1(), stok: v2(), bryly: v1(), drobne: v1(), dx: vec3(0).toVar(), dy: vec3(0).toVar() };
    pamiec.set(piksel, W);
    // Pochodne przed warunkiem (w rozbieżnej gałęzi są nieokreślone).
    W.dx.assign(dFdx(lok)); W.dy.assign(dFdy(lok));
    for (const k of ['jest', 'swieza', 'pyl', 'bryly', 'drobne']) W[k].assign(0);
    for (const k of ['gz', 'ge', 'stok']) W[k].assign(vec2(0));
    W.s.assign(vec4(0));
    If(U.czynne.greaterThan(0), () => {
      W.q.assign(naPole(lok));
      If(w(U.zakres, W.q), () => {
        W.jest.assign(1);
        W.pole.assign(wygnij(W.q)); W.wzor.assign(W.q.add(U.faza));
        // Osypka sięga dalej niż ruszony grunt: rozmyty udział świeżej ziemi z pomniejszenia pola.
        const srednie = srednio(W.pole, piksel.mul(0.7)).toVar(), okolica = srednie.g;
        If(ruszone(srednie), () => { pole(W.pole, piksel.mul(0.7), W.s, W.gz, W.ge); odkryte(W.s); });
        If(max(W.s.y, okolica).greaterThan(0.012), () => {
          const dx = vec2(dot(U.osU, W.dx), dot(U.osV, W.dx)).toVar(), dy = vec2(dot(U.osU, W.dy), dot(U.osV, W.dy)).toVar();
          const kafelek = S => ziarno.sample(naKafel(W.wzor, S)).grad(naKafel(dx, S), naKafel(dy, S));
          const plamy = kafelek(PLAMY).r.toVar(), nachyl = v2(), h = v1(), drobne = v1();
          nachyl.assign(vec2(0)); h.assign(0); drobne.assign(0);
          const dolicz = (S, udzial) => {
            const t = kafelek(S).toVar();
            // Z osi kafla z powrotem na osie pola.
            nachyl.addAssign(obrot(t.yz.sub(0.5).mul(2 * SKALA_POCH * S.h / S.bok), -S.kat).mul(udzial));
            return t;
          };
          const a = dolicz(SKALE[0], 0.8), b = dolicz(SKALE[1], 1);
          h.assign(a.r.sub(SREDNIA).mul(0.9).add(b.r.sub(SREDNIA)));
          drobne.assign(a.a.sub(0.5).mul(0.5).add(b.a.sub(0.5)));
          for (const S of SKALE.slice(2)) If(piksel.lessThan(S.bok / 9), () => {
            const t = dolicz(S, niesie(S, piksel).toVar());
            h.addAssign(t.r.sub(SREDNIA).mul(0.8)); drobne.addAssign(t.a.sub(0.5).mul(0.8));
          });
          // Smugi po kadłubie, który sunął: ten sam kafel rozciągnięty wzdłuż drogi, tylko w wykopie.
          const slizg = U.slizg.z.mul(smoothstep(1, 12, W.s.x.negate())).toVar();
          If(slizg.greaterThan(0.02), () => {
            const os = U.slizg.xy, poprz = vec2(os.y.negate(), os.x), na = p => vec2(dot(p, os).div(BRUZDY.wzdluz), dot(p, poprz).div(BRUZDY.wpoprzek));
            const t = ziarno.sample(na(W.wzor)).grad(na(dx).mul(BRUZDY.rozmycie), na(dy).mul(BRUZDY.rozmycie)).toVar();
            nachyl.addAssign(poprz.mul(t.z.sub(0.5).mul(2 * SKALA_POCH * BRUZDY.h / BRUZDY.wpoprzek)).mul(slizg));
            h.addAssign(t.r.sub(SREDNIA).mul(0.8).mul(slizg));
          });
          // Na stromej ścianie kafel z góry rozciąga się w pionowe kreski: te same bryły idą tam po ścianie (jedna oś pola i pion).
          const stromo = smoothstep(0.75, 1.7, length(W.gz)).toVar();
          If(stromo.greaterThan(0.01), () => {
            const wzdluzU = W.gz.x.abs().lessThan(W.gz.y.abs()), na = p => vec2(wzdluzU.select(p.x, p.y), p.z).div(SKALE[1].bok);
            const t = ziarno.sample(na(vec3(W.wzor, dot(U.pion, lok.sub(U.srodek))))).grad(na(vec3(dx, dot(U.pion, W.dx))), na(vec3(dy, dot(U.pion, W.dy)))).toVar(), k = 2 * SKALA_POCH * SKALE[1].h / SKALE[1].bok;
            const bokiem = t.y.sub(0.5).mul(k), wDol = W.gz.div(max(0.1, length(W.gz))).mul(t.z.sub(0.5).mul(k));
            nachyl.assign(mix(nachyl, vec2(wzdluzU.select(bokiem, 0), wzdluzU.select(0, bokiem)).add(wDol).mul(1.6), stromo));
            h.assign(mix(h, t.r.sub(SREDNIA).mul(1.3), stromo)); drobne.assign(mix(drobne, t.a.sub(0.5), stromo));
          });
          const n = plamy.sub(SREDNIA).mul(0.9).add(b.r.sub(SREDNIA).mul(0.55)).add(a.r.sub(SREDNIA).mul(0.45)).add(drobne.mul(0.55)).add(h.mul(0.25)).add(0.5).toVar();
          W.swieza.assign(maska(W.s.y, n));
          // Pojedyncze grudki dalej za wałem, przez które widać dawną powierzchnię.
          W.pyl.assign(maska(max(okolica.mul(0.95), W.s.y).min(0.62), n.sub(plamy.sub(SREDNIA).mul(0.4))));
          W.stok.assign(nachyl.mul(max(W.swieza, W.pyl.mul(0.35)))); W.bryly.assign(h); W.drobne.assign(drobne);
        });
      });
    });
    return W;
  }
  const naTeren = g => U.osU.mul(g.x).add(U.osV.mul(g.y));

  /** Cień ściany i wału: najwyższy horyzont pola w stronę Słońca, coraz rzadsze próbki coraz bardziej uśrednionego pola. */
  function cienWykopu(q, h0) {
    const hor = float(-4).toVar(), d = float(CIEN[0]).toVar();
    hor.assign(-4); d.assign(CIEN[0]);
    Loop(U.probek, () => {
      hor.assign(max(hor, czytaj(q.add(U.slonce.xy.mul(d)), log2(d.mul(0.22 / 16)).max(0)).r.sub(h0).div(d)));
      If(hor.greaterThan(U.slonce.z.add(0.12)), () => { Break(); });
      d.mulAssign(CIEN[1]);
    });
    return smoothstep(-0.05, 0.10, hor.sub(U.slonce.z)).mul(U.slonce.w);
  }

  const kod = {
    grunt: (lok, v) => przesun(lok, v.warunki),
    /** Ciało bez wody: samo odkształcenie gruntu. */
    odksztalc: lok => przesun(lok, null),
    rosliny: korzen,
    kamienie: korzen,
    /** Nachylenie wykopu i brył [m/m] jako wektor w osiach terenu (E, N, pion) — do odjęcia od normalnej lądu. */
    rzezba(lok, piksel) { const W = wPikselu(lok, piksel); return naTeren(W.gz.add(W.stok)); },
    /** Ile zostaje faktury dawnego gruntu (skała i darń z rzutu na trzy płaszczyzny): na świeżej ziemi leży jej własna. */
    faktura: piksel => odw((pamiec.get(piksel)?.swieza ?? float(0)).mul(0.82)),
    /** Nachylenie tafli z wychylenia wody, w osiach planety jak fale pluska. */
    fale(lok, piksel, u) {
      const W = wPikselu(lok, piksel), g = W.ge.div(max(1, length(W.ge).mul(1.35))), t = naTeren(g);
      return u.E.mul(t.x).add(u.N.mul(t.y));
    },
    /**
     * Świeża ziemia przed światłem i mgłą sceny. `z`: lok, piksel, barwa, normalna, pion, wysokosc (terenu bez wykopu, nad R), u oraz
     * opcjonalnie snieg i piasek (udziały).
     * Zwraca barwę, mnożniki światła Słońca, nieba i roślin (ich cień i dalekie korony) oraz żar.
     */
    gleba(z) {
      const W = wPikselu(z.lok, z.piksel), R = { barwa: z.barwa.toVar(), slonce: float(1).toVar(), niebo: float(1).toVar(), rosliny: float(1).toVar(), zar: vec3(0).toVar() };
      R.barwa.assign(z.barwa); R.slonce.assign(1); R.niebo.assign(1); R.rosliny.assign(1); R.zar.assign(vec3(0));
      If(U.czynne.greaterThan(0), () => {
        const q = W.jest.greaterThan(0).select(W.q, naPole(z.lok)).toVar();
        If(w(U.cienie, q), () => {
          const m = W.jest.greaterThan(0).select(W.pole, wygnij(q)).toVar();
          R.slonce.assign(odw(cienWykopu(m, W.s.x)));
          // Dno i ściany widzą mniej nieba: jak nisko leżą wobec średniej okolicy.
          const nisko = max(czytaj(m, float(3)).r, czytaj(m, float(4)).r.mul(0.8)).sub(W.s.x).toVar();
          R.niebo.assign(odw(smoothstep(4, 170, nisko).mul(0.50)));
        });
        If(max(W.swieza, W.pyl).greaterThan(0.003), () => {
          // Głębokość pod dawną powierzchnią z samej siatki, a nie z pola: na urwisku pole zmienia się o sto metrów między
          // sąsiednimi pikselami i warstwy spływały pionowymi kreskami.
          const naSiatce = z.lok.z.add(z.u.baza).add(dot(z.lok.xy, z.lok.xy).div(U.promien.mul(2))).sub(z.wysokosc).toVar();
          const gleb = max(0, naSiatce.negate()).toVar(), h = W.bryly, d = W.drobne, stok = length(W.gz).toVar(), piasek = z.piasek ?? float(0);
          // Od darni w dół: próchnica, glina, wilgotny ił i skała. W ścianie warstwy idą za dawną powierzchnią.
          // Wał to ziemia z głębi: na wierzchu leży to, co było pod spodem.
          const g = gleb.add(naSiatce.clamp(0, 16).mul(0.36)).add(h.add(d.mul(0.8)).mul(mix(float(5), float(16), smoothstep(6, 40, gleb)))).add(1.2).toVar();
          const zMiejsca = z.barwa.mul(barwy.zMiejsca);
          const pod = mix(vec3(...barwy.ziemia), zMiejsca, max(piasek, barwy.miejscowa)).toVar();
          const wierzch = mix(vec3(...barwy.prochnica), pod.mul(0.86), max(piasek, barwy.miejscowa));
          const skala = mix(vec3(...barwy.skala), pod.mul(vec3(0.62, 0.60, 0.62)), barwy.miejscowa);
          const c = mix(wierzch, pod, smoothstep(1, 17, g)).toVar();
          c.assign(mix(c, skala, smoothstep(38, 120, g).mul(0.72)));
          const warstwy = sin(g.mul(0.43)).mul(0.5).add(sin(g.mul(1.07).add(1.3)).mul(0.32)).add(sin(g.mul(0.17).add(4)).mul(0.5)).mul(smoothstep(0.22, 0.7, stok).mul(1 - 0.9 * barwy.miejscowa)).toVar();
          c.mulAssign(warstwy.mul(vec3(0.17, 0.20, 0.23)).add(1));
          // Mokra ziemia w głębi jest ciemniejsza, przesuszone wierzchołki brył jaśniejsze, szczeliny czarne.
          c.mulAssign(odw(smoothstep(6, 90, gleb).mul(barwy.wilgoc)));
          c.mulAssign(h.mul(1.05).add(d.mul(0.42)).mul(1 - 0.45 * barwy.miejscowa).add(1).clamp(0.34, 1.6));
          if (z.snieg) {
            // Pod śniegiem jest ziemia, a wyrzucony śnieg miesza się z nią w bryłach.
            const biel = mix(vec3(0.60, 0.70, 0.82), vec3(0.72, 0.79, 0.88), sat(h.mul(2).add(0.5))).mul(h.mul(0.5).add(1));
            c.assign(mix(c, biel, z.snieg.mul(odw(smoothstep(-3, 9, g.add(d.mul(16)).add(naSiatce.clamp(0, 12).mul(0.35)).sub(1.5))))));
          }
          R.barwa.assign(mix(mix(z.barwa, c, W.pyl.mul(0.78)), c, W.swieza));
          R.niebo.mulAssign(mix(float(1), sat(h.mul(1.6).add(0.95)).mul(0.5).add(0.5), W.swieza));
          If(U.zarMoc.y.greaterThan(0.004), () => {
            const ab = U.zar.zw.sub(U.zar.xy).toVar(), t = sat(dot(q.sub(U.zar.xy), ab).div(max(dot(ab, ab), 1))), odl = length(q.sub(U.zar.xy).sub(ab.mul(t))).div(U.zarMoc.x);
            const miejsce = odw(smoothstep(0.25, 1, odl.add(d.mul(0.7)))).mul(smoothstep(3, 24, gleb));
            // Żarzą się tylko dna szczelin, ciemną czerwienią; dookoła ziemia jest osmalona. Bez bieli i bez poświaty.
            const szpary = odw(smoothstep(-0.44, -0.12, h.add(d.mul(0.4)).add(odw(U.zarMoc.y).mul(0.24)))).mul(miejsce).mul(W.swieza).toVar();
            R.barwa.mulAssign(odw(miejsce.mul(U.zarMoc.y.mul(0.7).add(0.3).min(1)).mul(0.62)));
            R.zar.assign(mix(vec3(0.085, 0.006, 0.001), vec3(0.30, 0.040, 0.006), szpary.mul(U.zarMoc.y)).mul(szpary).mul(U.zarMoc.y));
          });
        });
        R.rosliny.assign(odw(max(W.swieza, smoothstep(0.08, 0.2, W.s.y))));
      });
      return R;
    },
    /**
     * Piana i napowietrzona woda na gotowej barwie tafli, przed mgłą. `z`: lok, piksel, barwa, pion, slonce (dzień, 0…1), cien, sun,
     * wysokosc (dno nad poziomem morza: muł widać tylko z płytkiej wody). */
    piana(z) {
      const W = wPikselu(z.lok, z.piksel), wynik = z.barwa.toVar();
      wynik.assign(z.barwa);
      If(W.jest.greaterThan(0).and(max(W.s.w, W.s.z.abs()).greaterThan(0.02)), () => {
        const dryf = vec2(U.czas.mul(1.7), U.czas.mul(-1.1)), kaf = (bok, kat, ruch) => ziarno.sample(naKafel(W.wzor.add(ruch), { bok, kat })).level(log2(max(1, z.piksel.mul(256 / bok)))).r.sub(SREDNIA).toVar();
        const n1 = kaf(340, 0.6, dryf), n2 = kaf(96, 2.6, dryf.yx), n3 = kaf(27, 4.4, dryf.mul(0.6)), n4 = kaf(7.5, 1.4, dryf.mul(0.4));
        // Koronka: piana zbiera się w żyły (poziomice szumu) trzech wielkości, a między nimi prześwituje woda.
        const zyla = (n, k) => { const x = odw(n.abs().mul(k)).max(0).toVar(); return x.mul(x); };
        const koronka = zyla(n1.add(n2.mul(0.45)), 4.5).mul(0.24).add(zyla(n2.add(n3.mul(0.5)), 4.5).mul(0.36)).add(zyla(n3.add(n4.mul(0.6)), 4.5).mul(0.34)).add(n4.mul(0.9)).add(n3.mul(0.35)).add(0.12).toVar();
        // Rdzeń podaje, gdzie jest piana. Zbita i biała robi się dopiero na łamiącej się wodzie, na gładkiej zostaje sama koronka.
        const stromo = length(W.ge).toVar(), lamie = max(smoothstep(0.22, 1.15, stromo), smoothstep(14, 60, W.s.z).mul(0.42)).toVar();
        const ile = W.s.w.mul(W.s.w.mul(0.5).add(0.5)).mul(mix(float(0.36), float(0.86), lamie)).max(smoothstep(0.45, 1.0, stromo).mul(smoothstep(1, 6, W.s.z.abs())).mul(0.55)).toVar();
        const krycie = smoothstep(odw(ile).sub(0.52), odw(ile).add(0.30), koronka).mul(smoothstep(0, 0.16, ile)).toVar();
        const swiatlo = z.slonce.mul(z.cien.mul(0.66).add(0.34)).toVar(), nl = sat(dot(z.pion.sub(naTeren(W.ge.mul(0.8))).normalize(), z.sun)).toVar();
        // Wzburzona woda jest napowietrzona: jaśniejsza i zielona, najmocniej pod świeżą pianą. Przy odsłoniętym dnie niesie muł.
        const wzburzona = sat(W.s.w.mul(0.8).add(smoothstep(2, 50, W.s.z.negate()).mul(0.5))).toVar();
        wynik.assign(mix(wynik, vec3(0.040, 0.190, 0.220).mul(swiatlo).mul(nl.mul(0.8).add(0.35)), wzburzona.mul(koronka.mul(0.5).add(0.45)).clamp(0, 0.85)));
        wynik.assign(mix(wynik, vec3(...barwy.ziemia).mul(1.5).mul(swiatlo.mul(nl.mul(0.7).add(0.4))), smoothstep(0.1, 0.8, W.s.y).mul(0.62).mul(odw(smoothstep(40, 160, z.wysokosc.negate())))));
        // Piana przepuszcza i rozprasza światło: od strony cienia tylko sinieje.
        const grubosc = sat(krycie.mul(0.6).add(ile.mul(0.4)).add(n4.mul(0.9)).add(n3.mul(0.4))).toVar();
        const biel = mix(vec3(0.30, 0.50, 0.60), vec3(0.76, 0.87, 0.93), grubosc).mul(mix(vec3(0.46, 0.58, 0.70), vec3(1.06, 1.04, 1.0), nl)).mul(swiatlo);
        wynik.assign(mix(wynik, biel, krycie.mul(grubosc.mul(0.42).add(0.54))));
      });
      return wynik;
    }
  };
  return { U, kod };
}

/** Haki terenu (`ladowisko` sceny planety) z polem dołożonym po dotychczasowych: strugi dysz, cień okrętu i plusk zostają. */
export function zOsrodkiem(baza, kod) {
  return { ...baza,
    /** Sam kształt wykopu i wału, bez fal i strug: dla kerneli, które liczą wysokość terenu (`cienWzgorz.js`). */
    ksztalt: { grunt: kod.grunt, odksztalc: kod.odksztalc },
    grunt: (lok, v) => kod.grunt(baza.grunt(lok, v), v),
    odksztalc: kod.odksztalc, faktura: kod.faktura, kamienie: kod.kamienie, rzezba: kod.rzezba, gleba: kod.gleba, piana: kod.piana,
    rosliny(lok) { baza.rosliny(lok); kod.rosliny(lok); },
    fale: baza.fale ? (lok, piksel, u) => baza.fale(lok, piksel, u).add(kod.fale(lok, piksel, u)) : kod.fale };
}
