// src/3d/planetGen/planetGenPatch.js
//
// WYCINEK MAPY PLANETY POD KAMERĄ. Mapa całej planety (planetGenBaker.js, 1024–4096 px) niesie kształt; przy zbliżeniu
// jej teksel ma dziesiątki pikseli. Wycinek to te same grafy wypieku (to samo pole, te same progi z próby całej
// planety) policzone tylko dla okna, które widać w kadrze, w rozdzielczości dobranej do kadru — detal drobniejszy niż
// teksel mapy powstaje w wypieku, z operatorami na sąsiadach (nachylenia, cień terenu po mipmapach wycinka), a koszt
// klatki zostaje na poziomie próbek tekstur. Materiał: planetGenSurfaceNear.tsl.js.
//
// UKŁAD WYCINKA: siatka długość / szerokość w układzie OBRÓCONYM tak, żeby okno leżało przy „równiku” układu (teksele
// prawie kwadratowe także na biegunach planety). Układów jest sześć (ściany sześcianu: środek ±X, ±Y, ±Z planety) —
// osie to permutacje osi planety, obrót jest dokładny. Kierunek z kątów (a — na wschód, b — na północ układu):
// (cos a cos b, sin b, −sin a cos b) w osiach układu — jak SphereGeometry z u = ½ + a / 2π, v = ½ + b / π.
//
// SIATKA STAŁA: poziom k ma teksel 2π / (szerokość mapy planety · 2^k), a początek okna jest wielokrotnością
// PATCH_SNAP tekseli. Ten sam punkt planety trafia więc po przesunięciu okna w ten sam teksel (i te same mipmapy do
// poziomu log2(PATCH_SNAP)) — przesuwanie okna za kamerą nie zmienia obrazu. Obraz zmienia się przy zmianie poziomu
// i układu (przejście przez krawędź ściany) — materiał przenika wtedy stary wycinek w nowy (dwa miejsca A / B, wagi
// `mix`). Nowe okno piecze się W PASACH przez kilka klatek (krok na klatkę), zanim kadr dojdzie do brzegu starego.
//
// OSTROŚĆ (`view` = { pixel, focus } od wołającego): poziom okna dobiera się do PIKSELA EKRANU w punkcie skupienia —
// teksel okna nie większy niż piksel — w krokach ćwierć oktawy (PATCH_STEPS), a okno leży wokół punktu skupienia.
// Dobór „okno obejmuje cały kadr z zapasem, poziom zaokrąglony w dół do oktawy” (bez `view`) dawał teksel 1,2–2,3×
// większy niż piksel w widoku z góry i kilka razy większy w widoku orbitalnym (kadr sięga horyzontu): planeta była
// nieostra i schodkowa. Gdy kadr jest większy niż okno (widok orbitalny), okno obejmuje pudełko wokół punktu
// skupienia, a resztę kadru rysuje mapa planety — tam piksel i tak obejmuje więcej terenu.
//
// Moduł czysty (bez three i GPU) poza `PlanetGenPatches`, który woła wypiekacz.

/** Osie układów wycinka w układzie planety: x — środek okna, y — północ okna, z = x × y. */
export const PATCH_FRAMES = Object.freeze([
  { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] },
  { x: [-1, 0, 0], y: [0, 1, 0], z: [0, 0, -1] },
  { x: [0, 0, 1], y: [0, 1, 0], z: [-1, 0, 0] },
  { x: [0, 0, -1], y: [0, 1, 0], z: [1, 0, 0] },
  { x: [0, 1, 0], y: [-1, 0, 0], z: [0, 0, 1] },
  { x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1] }
].map((f) => Object.freeze(f)));

/** Początek okna = wielokrotność tylu tekseli (mipmapy do poziomu log2 stabilne przy przesuwaniu okna). */
export const PATCH_SNAP = 16;
/** Kroki poziomu na oktawę przy doborze z piksela (ćwierć oktawy: teksel między 0,84 a 1 piksela). */
export const PATCH_STEPS = 4;
/** Kadr do tego ułamka okna jest obejmowany cały; większy — okno obejmuje pudełko PATCH_BOX okna wokół punktu skupienia. */
export const PATCH_FULL = 0.96;
export const PATCH_BOX = 0.7;
/**
 * O tyle kroków poziomu (ćwierci oktawy) okno może być grubsze niż piksel, żeby objąć CAŁY kadr. Kadr na kuli bywa
 * szerszy, niż wynika z piksela w punkcie skupienia (miejsce z dala od środka tarczy: łuk rośnie jak 1 / cos kąta).
 * Ponad ten zapas (szeroki kadr z brzegiem tarczy, widok orbitalny po horyzont) okno ma teksel z piksela i obejmuje
 * pudełko wokół punktu skupienia, a resztę kadru rysuje okno-zapas stosu (oktawę grubsze).
 */
export const PATCH_SOFT = 1;
/**
 * WYPRZEDZENIE (dobór z piksela): okno planowane dla kadru za tyle sekund — poziom z przewidywanego piksela (tempo
 * zbliżania), środek przesunięty w stronę ruchu punktu skupienia. Okno piecze się kilkanaście klatek i wchodzi
 * z przenikaniem: planowane „na teraz” przy ciągłym zbliżaniu było stale o ponad oktawę za grube, a przy przesuwaniu
 * kadr stale wychodził poza nie.
 */
export const PATCH_LEAD = 0.5;
/** Kadr za tyle sekund ruchu ma jeszcze leżeć w oknie — inaczej rusza wypiek okna przesuniętego. */
export const PATCH_AHEAD = 0.06;
/** Oddalanie: kadr za tyle sekund ma jeszcze leżeć w oknie aktywnym — inaczej rusza wypiek okna szerszego. */
export const PATCH_GROW = 0.2;
/** Kadr za tyle sekund przesuwania ma jeszcze leżeć w oknie-zapasie — inaczej zapas jest przesuwany. */
export const PATCH_WIDE_AHEAD = 0.2;
/** Po tylu sekundach bez wypieku okna głównego stos dopieka okno-zapas (oktawę grubsze, dwa razy szersze). */
export const PATCH_IDLE = 0.25;
/** Czas wejścia nowego okna w stosie [s] (okno drobniejsze wyostrza obraz nad poprzednim, poprzednie nie gaśnie). */
export const PATCH_STACK_FADE = 0.2;
/** Kroki wypieku okna na sekundę przy doborze z piksela (niezależnie od liczby klatek: 1 krok na klatkę przy 240 Hz). */
export const PATCH_STEP_RATE = 240;

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Układ dla kierunku: ściana o największym rzucie; `current` zostaje, póki inna nie wygrywa o `hyst`. */
export function patchFrameFor(dir, current = -1, hyst = 0.08) {
  let best = 0;
  let bestD = -2;
  for (let i = 0; i < PATCH_FRAMES.length; i++) {
    const d = dot3(dir, PATCH_FRAMES[i].x);
    if (d > bestD) { bestD = d; best = i; }
  }
  if (current >= 0 && current < PATCH_FRAMES.length && dot3(dir, PATCH_FRAMES[current].x) > bestD - hyst) return current;
  return best;
}

/** Kierunek planety → kąty (a, b) układu `frame` [rad]; `front` — rzut na oś środka (≤ 0: tylna półkula układu). */
export function dirToPatch(frame, dir, out = {}) {
  const dx = dot3(dir, frame.x);
  const dy = dot3(dir, frame.y);
  const dz = dot3(dir, frame.z);
  out.a = Math.atan2(-dz, dx);
  out.b = Math.asin(Math.max(-1, Math.min(1, dy)));
  out.front = dx;
  return out;
}

/** Kąty układu → kierunek planety. */
export function patchToDir(frame, a, b) {
  const cb = Math.cos(b);
  const x = Math.cos(a) * cb;
  const y = Math.sin(b);
  const z = -Math.sin(a) * cb;
  return [
    frame.x[0] * x + frame.y[0] * y + frame.z[0] * z,
    frame.x[1] * x + frame.y[1] * y + frame.z[1] * z,
    frame.x[2] * x + frame.y[2] * y + frame.z[2] * z
  ];
}

/**
 * Zakres kątów kadru w układzie: `dirs` — kierunki planety widoczne w kadrze (rogi, krawędzie, środek).
 * Wynik { frame, aMin, aMax, bMin, bMax } albo null (nic nie widać / kadr sięga tylnej półkuli układu).
 * Z `focus` (kierunek punktu skupienia — dobór okna do piksela): układ wybiera punkt skupienia, a kierunki z tylnej
 * półkuli układu są pomijane (okno i tak obejmuje pudełko wokół punktu skupienia) — kadr z brzegiem tarczy też
 * dostaje okno. Bez `focus` układ wybiera średni kierunek kadru.
 */
export function patchViewBounds(dirs, current = -1, focus = null) {
  if (!dirs.length) return null;
  const c = [0, 0, 0];
  if (focus) { c[0] = focus[0]; c[1] = focus[1]; c[2] = focus[2]; } else for (const d of dirs) { c[0] += d[0]; c[1] += d[1]; c[2] += d[2]; }
  const l = Math.hypot(c[0], c[1], c[2]);
  if (l < 1e-6) return null;
  c[0] /= l; c[1] /= l; c[2] /= l;
  const frame = patchFrameFor(c, current);
  const F = PATCH_FRAMES[frame];
  const t = {};
  let aMin = Infinity; let aMax = -Infinity; let bMin = Infinity; let bMax = -Infinity;
  for (const d of dirs) {
    dirToPatch(F, d, t);
    if (t.front < 0.15) { if (focus) continue; return null; }
    if (t.a < aMin) aMin = t.a;
    if (t.a > aMax) aMax = t.a;
    if (t.b < bMin) bMin = t.b;
    if (t.b > bMax) bMax = t.b;
  }
  if (!(aMax >= aMin)) return null;
  return { frame, aMin, aMax, bMin, bMax };
}

/**
 * Część kadru, którą ma objąć okno o rozmiarze kątowym `w` × `h`: cały kadr, gdy mieści się w PATCH_FULL okna;
 * inaczej (w każdej osi osobno) pudełko PATCH_BOX okna wokół punktu skupienia `focus` (kierunek planety), przycięte
 * do kadru. Bez `focus` — cały kadr.
 */
/** Zakres kadru przeskalowany `g` razy wokół punktu skupienia `focus` (kadr po zbliżeniu g < 1 albo oddaleniu g > 1). */
export function patchScaleBounds(bounds, focus, g) {
  if (!bounds || !focus || !(g > 0) || g === 1) return bounds;
  const t = dirToPatch(PATCH_FRAMES[bounds.frame], focus);
  return {
    frame: bounds.frame, aMin: t.a + (bounds.aMin - t.a) * g, aMax: t.a + (bounds.aMax - t.a) * g,
    bMin: t.b + (bounds.bMin - t.b) * g, bMax: t.b + (bounds.bMax - t.b) * g
  };
}

export function patchFocusBox(bounds, focus, w, h) {
  if (!bounds || !focus) return bounds;
  const fitA = bounds.aMax - bounds.aMin <= w * PATCH_FULL;
  const fitB = bounds.bMax - bounds.bMin <= h * PATCH_FULL;
  if (fitA && fitB) return bounds;
  const t = dirToPatch(PATCH_FRAMES[bounds.frame], focus);
  const axis = (lo, hi, c, size, fit) => {
    if (fit) return [lo, hi];
    const s = size * PATCH_BOX;
    const a = Math.max(lo, Math.min(hi - s, c - s / 2));
    return [a, a + s];
  };
  const A = axis(bounds.aMin, bounds.aMax, t.a, w, fitA);
  const B = axis(bounds.bMin, bounds.bMax, t.b, h, fitB);
  return { frame: bounds.frame, aMin: A[0], aMax: A[1], bMin: B[0], bMax: B[1] };
}

/**
 * Plan okna dla zakresu kadru. `globalWidth` — szerokość mapy planety [px] (teksel poziomu 0), `width` × `height` —
 * rozmiar celu wycinka, `maxLevel` — najdrobniejszy poziom [oktawy].
 *   • z `view` = { pixel — kąt jednego piksela ekranu w punkcie skupienia [rad], focus — kierunek punktu skupienia }:
 *     poziom z PIKSELA (teksel ≤ piksel, kroki ćwierć oktawy), okno wokół `patchFocusBox`;
 *   • bez `view`: okno = cały kadr × `margin`, poziom całkowity zaokrąglony w dół (wycinki chmur, dawny dobór).
 * Wynik { frame, level (ułamkowy przy `view`), st, a0, b0, key } albo null (kadr za szeroki — wystarcza mapa planety).
 */
export function planPatch(bounds, { globalWidth, width, height, margin = 1.5, minLevel = 1, maxLevel = 8, view = null, soft = PATCH_SOFT }) {
  if (!bounds) return null;
  const stG = 2 * Math.PI / globalWidth;
  if (view && view.pixel > 0) {
    // `view.grow` — okno planowane z wyprzedzeniem: kadr za chwilę będzie tyle razy większy (oddalanie) albo mniejszy
    if (view.grow > 0 && view.grow !== 1) bounds = patchScaleBounds(bounds, view.focus, view.grow);
    // (okno już od ćwierci oktawy ponad mapę planety: między widokiem całej planety a poziomem 1 mapa planety ma
    // teksel do 2 pikseli)
    let q = Math.min(maxLevel * PATCH_STEPS, Math.ceil(PATCH_STEPS * Math.log2(stG / view.pixel) - 1e-6));
    // najdrobniejszy poziom, przy którym cały kadr mieści się w PATCH_FULL okna — wybierany, gdy jest najwyżej
    // PATCH_SOFT kroków grubszy niż poziom z piksela
    const need = Math.max((bounds.aMax - bounds.aMin) / (width * PATCH_FULL), (bounds.bMax - bounds.bMin) / (height * PATCH_FULL), 1e-12);
    const qCover = Math.floor(PATCH_STEPS * Math.log2(stG / need) + 1e-6);
    if (qCover < q && q - qCover <= soft) q = qCover;
    if (q < 1) return null;
    const st = stG / Math.pow(2, q / PATCH_STEPS);
    const box = patchFocusBox(bounds, view.focus, width * st, height * st);
    const snap = PATCH_SNAP * st;
    // środek okna: środek pudełka, przesunięty w stronę ruchu (`view.lead` [rad]) najwyżej o wolny zapas okna
    let ca = (box.aMin + box.aMax) / 2;
    let cb = (box.bMin + box.bMax) / 2;
    if (view.lead) {
      const sa = Math.max(0, (width * st - (box.aMax - box.aMin)) / 2) * 0.9;
      const sb = Math.max(0, (height * st - (box.bMax - box.bMin)) / 2) * 0.9;
      ca += Math.max(-sa, Math.min(sa, view.lead[0]));
      cb += Math.max(-sb, Math.min(sb, view.lead[1]));
    }
    const ia = Math.round((ca - width * st / 2) / snap);
    const ib = Math.round((cb - height * st / 2) / snap);
    return { frame: bounds.frame, level: q / PATCH_STEPS, st, a0: ia * snap, b0: ib * snap, key: `${bounds.frame}:q${q}:${ia}:${ib}` };
  }
  const need = Math.max((bounds.aMax - bounds.aMin) * margin / width, (bounds.bMax - bounds.bMin) * margin / height, 1e-9);
  const level = Math.min(maxLevel, Math.floor(Math.log2(stG / need)));
  if (level < minLevel) return null;
  const st = stG / Math.pow(2, level);
  const snap = PATCH_SNAP * st;
  const ia = Math.round(((bounds.aMin + bounds.aMax) / 2 - width * st / 2) / snap);
  const ib = Math.round(((bounds.bMin + bounds.bMax) / 2 - height * st / 2) / snap);
  return { frame: bounds.frame, level, st, a0: ia * snap, b0: ib * snap, key: `${bounds.frame}:${level}:${ia}:${ib}` };
}

/** Czy okno `win` (plan + rozmiar celu) pokrywa zakres kadru z zapasem `pad` (ułamek rozmiaru okna z każdej strony). */
export function patchCovers(win, bounds, width, height, pad = 0.05) {
  if (!win || !bounds || win.frame !== bounds.frame) return false;
  const w = width * win.st;
  const h = height * win.st;
  return bounds.aMin >= win.a0 + w * pad && bounds.aMax <= win.a0 + w * (1 - pad)
    && bounds.bMin >= win.b0 + h * pad && bounds.bMax <= win.b0 + h * (1 - pad);
}

/**
 * Wycinki jednej planety: dwa miejsca (A, B) i przenikanie starego w nowe. `update(dirs, dt)` co klatkę: gdy kadr
 * zbliża się do brzegu okna albo zbliżył się o oktawę — wypiek nowego okna do wolnego miejsca W PASACH, po kroku
 * na klatkę (okno 4096 × 2048 to ~16 ms GPU naraz — w pasach ~2 ms na klatkę przez kilka klatek), potem przenikanie
 * przez `fade` sekund. Wartości dla materiału zbliżenia: `slots[i]` = { win, mix (waga 0…1), set }.
 * `kind`: 'surface' — dzień, rzeźba i maski; 'clouds' — mapa chmur (okno w układzie kuli chmur).
 */
const PAIR = [0, 1];

export class PlanetGenPatches {
  constructor(baker, base, { width = 2048, height = 1024, margin = 1.5, maxLevel = 8, fade = 0.3, kind = 'surface', pad = 0.06, stepsPerFrame = 1 } = {}) {
    this.baker = baker;
    this.base = base;
    this.kind = kind;
    this.width = width;
    this.height = height;
    this.margin = margin;
    this.maxLevel = maxLevel;
    this.fade = fade;
    this.pad = pad;                       // wypiek rusza, gdy kadr podejdzie do brzegu okna bliżej niż ten ułamek okna
    this.stepsPerFrame = stepsPerFrame;
    this.globalWidth = base.size;
    const tag = (i) => `${kind}:${base.spec.type}:${base.spec.seed}:${i}`;
    this.slots = [0, 1].map((i) => ({
      set: kind === 'clouds' ? baker.createCloudPatchTarget(width, height, tag(i)) : baker.createPatchTargets(width, height, tag(i)), win: null, mix: 0
    }));
    this.active = -1;         // miejsce z aktualnym oknem (−1: sama mapa planety)
    this.under = -1;          // stos: drugie widoczne okno (zapas albo poprzednie okno główne)
    this.shown = [0, 1];      // stos: miejsca pod literami A i B materiału (−1: litera wolna)
    this._idle = 0;
    this._bounds = null;
    this.job = null;          // wypiek w toku: { plan, slot, steps, i, tu, ms }
    this._tu = new Map();     // poziom → uniformsFor rodzaju (liczby oktaw, kratery)
    this.stats = { bakes: 0, slides: 0, lastMs: 0, level: 0, steps: 0 };
    this.enabled = true;
    // POGODA (wycinki chmur): `weather()` → stan pogody zamrażany na cały wypiek okna (albo null); `refresh()` —
    // następny krok piecze okno od nowa także przy tym samym kadrze (chmury w oknie się zestarzały)
    this.weather = null;
    this._refresh = false;
    this._mv = null;          // ruch kadru (dobór okna z piksela)
    // STOS (dobór z piksela, wycinki powierzchni): poprzednie okno nie gaśnie — zostaje pod nowym jako zapas brzegów
    // kadru, aż jego miejsce weźmie następny wypiek; na wierzchu leży okno drobniejsze (`top`)
    this.stack = false;
  }

  /** Miejsca widoczne w materiale (litery A i B): indeksy `slots` albo −1. Bez stosu zawsze [0, 1]. */
  get visible() { return this.stack ? this.shown : PAIR; }

  /** Miejsce na wierzchu stosu: z widocznych okno drobniejsze, przy równym tekselu — główne; −1 bez stosu. */
  get top() {
    if (!this.stack) return -1;
    let best = -1;
    for (const i of this.shown) {
      if (i < 0 || !this.slots[i].win) continue;
      if (best < 0) { best = i; continue; }
      const d = this.slots[i].win.st - this.slots[best].win.st;
      if (d < 0 || (d === 0 && i === this.active)) best = i;
    }
    return best;
  }

  /** Okno do przepieczenia przy tym samym kadrze (po kroku na klatkę, z przenikaniem jak zmiana okna). */
  refresh() { this._refresh = true; this._refreshWide = true; }

  /** Bajty GPU obu miejsc (bez celu pola wypiekacza: szerokość × wysokość × 16). */
  get bytes() { return this.slots.reduce((a, sl) => a + sl.set.bytes, 0); }

  /**
   * `dirs` — kierunki planety (układ obiektu) widoczne w kadrze; `dt` [s]. Zwraca true, gdy w tej klatce skończył
   * się wypiek okna. `force` — nowe okno także przy tym samym kadrze i cały wypiek od razu (pomiary, zmiana planety).
   * `view` = { pixel, focus } (wycinki powierzchni) — dobór okna z piksela ekranu i STOS okien (`_updateStack`).
   */
  update(dirs, dt, force = false, view = null) {
    if (view && view.pixel > 0 && this.kind === 'surface') return this._updateStack(dirs, dt, force, view);
    if (this.stack) this._leaveStack();
    const cur = this.active >= 0 ? this.slots[this.active] : null;
    const bounds = this.enabled ? patchViewBounds(dirs, cur?.win ? cur.win.frame : -1) : null;
    const plan = planPatch(bounds, this);
    // wypiek w toku, którego okno nie pokryje już kadru (szybki przelot, oddalenie) — porzucony
    if (this.job && !(bounds && patchCovers(this.job.plan, bounds, this.width, this.height, 0.0))) this.job = null;
    if (plan && !this.job) {
      const covers = cur && patchCovers(cur.win, bounds, this.width, this.height, this.pad);
      // drugie miejsce jeszcze gaśnie na ekranie — nie wolno w nie piec
      const fading = this.slots.some((s, i) => i !== this.active && s.mix > 0);
      // za grubo: kadr zbliżył się o ponad oktawę względem okna (z zapasem — bez przełączania tam i z powrotem)
      const coarse = cur?.win && plan.level > cur.win.level && (plan.level - cur.win.level > 1 || this._needRatio(bounds, cur.win) < 0.42);
      const again = this._refresh && !!cur;
      if ((!cur || !covers || coarse || force || again) && (!fading || force) && (!cur || force || again || plan.key !== cur.win.key)) this._start(plan);
    } else if (!plan && !this.job && cur && !(bounds && patchCovers(cur.win, bounds, this.width, this.height, 0.0))) {
      // kadr za szeroki na wycinek (albo wycinki wyłączone): wraca sama mapa planety
      this.active = -1;
    }
    const done = this.job ? this._run(force ? Infinity : this.stepsPerFrame) : false;
    // przenikanie: aktywne miejsce rośnie do 1, drugie maleje do 0
    const step = this.fade > 0 ? dt / this.fade : 1;
    for (let i = 0; i < 2; i++) {
      const s = this.slots[i];
      s.mix = i === this.active ? Math.min(1, s.mix + step) : Math.max(0, s.mix - step);
    }
    this.stats.level = this.active >= 0 ? this.slots[this.active].win.level : 0;
    return done;
  }

  /*
   * STOS OKIEN (dobór z piksela ekranu, wycinki powierzchni). Trzy miejsca: dwa WIDOCZNE — okno główne (`active`:
   * teksel z piksela, wokół punktu skupienia) i drugie (`under`: okno-zapas oktawę grubsze i dwa razy szersze albo
   * poprzednie okno główne) — oraz jedno WOLNE, do którego idzie wypiek. Widoczne okno nie znika na czas wypieku
   * nowego: gotowe okno zastępuje to z widocznych, które jest już zbędne (`_pickDrop`). W materiale okno drobniejsze
   * leży na wierzchu (`top`), grubsze rysuje to, czego drobniejsze nie obejmuje — zamiast mapy planety.
   *   • zbliżanie: okno drobniejsze (planowane z wyprzedzeniem — mniejsze niż kadr) wchodzi z przenikaniem NAD
   *     poprzednie okno główne, które zostaje jako tło brzegów kadru;
   *   • oddalanie: okno szersze wchodzi POD dotychczasowe (od razu, w miejsce zbędnego zapasu);
   *   • przesuwanie: okno przesunięte (kopia części wspólnej + paski) zastępuje główne od razu; zapas zostaje;
   *   • bezruch: po PATCH_IDLE s dopiekane jest okno-zapas — następny ruch kadru ma już tło.
   */
  _updateStack(dirs, dt, force, view) {
    const W = this.width;
    const H = this.height;
    if (!this.stack) {
      if (this.slots.length < 3) this.slots.push({ set: this.baker.createPatchTargets(W, H, `${this.kind}:stos`), win: null, mix: 0 });
      this.stack = true;
      this.job = null;
      this.shown = [0, 1];
      const o = this.active === 0 ? 1 : 0;
      this.under = this.active >= 0 && this.slots[o].win && this.slots[o].mix > 0 ? o : -1;
      this._idle = 0;
    }
    const cur = this.active >= 0 ? this.slots[this.active] : null;
    const und = this.under >= 0 ? this.slots[this.under] : null;
    const bounds = this.enabled ? patchViewBounds(dirs, cur?.win ? cur.win.frame : -1, view.focus) : null;
    this._bounds = bounds;
    // ruch kadru: tempo zbliżania [oktawy / s, + = oddalanie] i prędkość punktu skupienia w układzie okna [rad / s];
    // okno planowane dla kadru za PATCH_LEAD s (poziom z przewidywanego piksela, rozmiar kadru, środek w stronę ruchu)
    const mv = bounds ? this._motion(view, bounds.frame, dt) : null;
    const zr = mv ? Math.pow(2, Math.max(-0.75, Math.min(0.75, mv.r * PATCH_LEAD))) : 1;
    const plan = planPatch(bounds, {
      globalWidth: this.globalWidth, width: W, height: H, maxLevel: this.maxLevel,
      view: mv ? { pixel: view.pixel * zr, grow: zr, focus: view.focus, lead: [mv.va * PATCH_LEAD, mv.vb * PATCH_LEAD] } : view
    });
    // część kadru, którą ma obejmować okno `win` (cały kadr albo pudełko wokół punktu skupienia)
    const boxFor = (win) => patchFocusBox(bounds, view.focus, W * win.st, H * win.st);
    // wypiek w toku, którego okno nie pokryje już kadru (szybki przelot, oddalenie) — porzucony
    if (this.job && !(bounds && patchCovers(this.job.plan, boxFor(this.job.plan), W, H, 0.0))) this.job = null;
    let need = false;
    let slide = false;
    let target = plan;
    if (plan && !cur) need = true;
    else if (plan) {
      const win = cur.win;
      const again = this._refresh;
      // ODDALANIE (tempo ponad 0,3 oktawy / s): każde okno z czasem robi się ostrzejsze, więc nie jest „za grube”
      const zoomOut = !!mv && mv.r > 0.3;
      // kadr za PATCH_GROW s oddalania
      const gz = mv && mv.r > 0.05 ? Math.pow(2, Math.min(0.75, mv.r * PATCH_GROW)) : 1;
      const grown = gz !== 1 ? patchScaleBounds(bounds, view.focus, gz) : bounds;
      const fast = (w) => !!mv && (Math.abs(mv.va) + Math.abs(mv.vb)) * PATCH_AHEAD > w.st;
      const still = !mv || (Math.abs(mv.r) < 0.05 && !fast(win));
      // okno `w` jako główne: obejmuje kadr (przesuwanie: kadr za PATCH_AHEAD s — okno przesunięte zdąży się dopiec),
      // teksel nie większy niż piksel (ani ponad 1,8× za drobny), kadr z niego nie wychodzi (gdy plan dałby okno
      // grubsze, które kadr obejmie — samo `covers` patrzy na pudełko wokół punktu skupienia)
      const judge = (w) => {
        const box = boxFor(w);
        const covers = fast(w)
          ? patchCovers(w, { frame: box.frame, aMin: box.aMin + mv.va * PATCH_AHEAD, aMax: box.aMax + mv.va * PATCH_AHEAD, bMin: box.bMin + mv.vb * PATCH_AHEAD, bMax: box.bMax + mv.vb * PATCH_AHEAD }, W, H, 0.0)
          : patchCovers(w, box, W, H, 0.005);
        // (w bezruchu próg „za drobne” jest ciaśniejszy: okno planowane z wyprzedzeniem przy zbliżaniu jest drobniejsze
        // i mniejsze, niż trzeba — po zatrzymaniu ustępuje oknu z piksela, które obejmuje większą część kadru)
        const coarse = !zoomOut && (w.st > view.pixel * 1.03 || w.st < view.pixel / (still ? 1.3 : 1.8));
        const outgrown = !zoomOut && plan.st > w.st && !patchCovers(w, grown, W, H, 0.0) && patchCovers(plan, grown, W, H, 0.0);
        return covers && !coarse && !outgrown;
      };
      // zbliżanie: okno drobniejsze wejdzie w miejsce drugiego widocznego — chwila zwłoki, aż kadr zmieści się w oknie
      // głównym (kadr maleje — zaraz się zmieści), najdalej do teksela 1,25 piksela
      let hold = false;
      if (!force && !again && und?.win && mv && mv.r < -0.05 && plan.st < win.st && win.st <= view.pixel * 1.25 && plan.frame === win.frame) {
        const over = Math.max((bounds.aMax - bounds.aMin) / (W * win.st), (bounds.bMax - bounds.bMin) / (H * win.st));
        hold = over > 1 && over <= 1.3;
      }
      need = (force || again || (!judge(win) && plan.key !== win.key)) && !hold;
      slide = !force && !again;
      // drugie widoczne okno spełnia już warunki okna głównego (np. powrót po jednym kroku oddalenia) — zamiana ról
      // bez wypieku
      if (need && !force && !again && und?.win && und.win.frame === plan.frame && judge(und.win)) {
        const t = this.active;
        this.active = this.under;
        this.under = t;
        need = false;
      } else if (zoomOut && !force && !again) {
        // DRABINKA oddalania: gdy kadr (za PATCH_GROW s) wychodzi z okna głównego albo okno jest już 1,5× za drobne,
        // głównym zostaje okno oktawę grubsze i dwa razy szersze — okno-zapas, jeśli już jest (zamiana ról, bez
        // wypieku), albo nowy wypiek. Dotychczasowe (drobniejsze) zostaje na wierzchu: środek kadru ostry, a jedno
        // okno starcza na całą oktawę oddalania
        const wide = this._widePlan(win, grown, view, null);
        const step = !!wide && ((!patchCovers(win, grown, W, H, 0.0) && patchCovers(wide, grown, W, H, 0.0)) || win.st < view.pixel * gz / 1.5);
        if (step) {
          const u = und ? und.win : null;
          if (u && u.frame === win.frame && u.st >= win.st * 1.5 && patchCovers(u, patchFocusBox(grown, view.focus, W * u.st, H * u.st), W, H, 0.0)) {
            const t = this.active;
            this.active = this.under;
            this.under = t;
            need = false;
          } else {
            need = true;
            target = wide;
            slide = false;
          }
        }
      }
    }
    if (!this.job) {
      const main = this.active >= 0 ? this.slots[this.active] : null;
      const second = this.under >= 0 ? this.slots[this.under] : null;
      // OKNO-ZAPAS: 0 — jest i wystarcza, 1 — do dopieczenia przy okazji, 2 — pilnie (kadr wystaje poza okno główne,
      // a z zapasu zaraz wyjdzie: brzeg kadru rysowałaby mapa planety)
      let wideNeed = 0;
      let wide = null;
      if (main && plan && !force) {
        wide = this._widePlan(main.win, bounds, view, mv);
        if (wide) {
          // za zapas uchodzi każde okno grubsze od głównego (przy zbliżaniu: poprzednie okno główne)
          const w = second && second.win && second.win.frame === main.win.frame && second.win.st >= main.win.st * 1.18 ? second.win : null;
          const box = patchFocusBox(bounds, view.focus, W * wide.st, H * wide.st);
          const va = mv ? mv.va * PATCH_WIDE_AHEAD : 0;
          const vb = mv ? mv.vb * PATCH_WIDE_AHEAD : 0;
          // w ruchu: kadr za PATCH_WIDE_AHEAD s jeszcze w zapasie; w bezruchu: zapas z luzem wokół kadru (krok
          // oddalenia, początek przesuwania) — zapas ustawiony w stronę ruchu luzu z tyłu nie ma, stąd dwa warunki
          const moving = Math.abs(va) + Math.abs(vb) > 4 * wide.st;
          const ahead = !!w && patchCovers(w, { frame: box.frame, aMin: box.aMin + va, aMax: box.aMax + va, bMin: box.bMin + vb, bMax: box.bMax + vb }, W, H, 0.0);
          const roomy = !!w && patchCovers(w, patchScaleBounds(box, view.focus, 1.25), W, H, 0.0);
          const zooming = !!mv && Math.abs(mv.r) > 0.3;
          // (`_refreshWide`: treść okien się zmieniła — `refresh()`; zapas pieczony od nowa także przy tym samym kadrze)
          if (w && wide.key === w.key && !this._refreshWide) wideNeed = 0;
          else if (!ahead && !zooming && !patchCovers(main.win, bounds, W, H, 0.0)) wideNeed = 2;
          else if (this._refreshWide || (moving ? !ahead : (!roomy || w.st > wide.st * 1.5))) wideNeed = 1;
        }
      }
      // (pilny zapas przed oknem głównym, ale nie dwa razy z rzędu — okno główne nie może czekać bez końca)
      if (wideNeed === 2 && main.mix >= 1 && !(need && this._lastRole === 'wide')) {
        this._startStack(wide, 'wide', !this._refreshWide);
      } else if (need) {
        this._startStack(target, 'main', slide);
        this._idle = 0;
      } else if (!plan) {
        // kadr za szeroki na wycinek (albo wycinki wyłączone): okna gasną, wraca sama mapa planety
        if (main && !(bounds && patchCovers(main.win, boxFor(main.win), W, H, 0.0))) { this.active = -1; this.under = -1; }
      } else if (main && !force) {
        this._idle += dt;
        if (wideNeed === 1 && main.mix >= 1) {
          // zapas tego samego poziomu, tylko odsunięty (przesuwanie kadru) — przesuwany od razu; nowy zapas (po
          // zmianie poziomu okna głównego) — po PATCH_IDLE s bez wypieku okna głównego i bez zmiany zbliżenia
          const same = !!second && !!second.win && second.win.frame === wide.frame && second.win.st === wide.st;
          if (same || this._refreshWide || (this._idle >= PATCH_IDLE && !(mv && Math.abs(mv.r) > 0.3))) this._startStack(wide, 'wide', !this._refreshWide);
        }
      }
    }
    // kroki wypieku według czasu (tyle samo kroków na sekundę przy 60 i przy 240 klatkach)
    const steps = Math.max(this.stepsPerFrame, Math.min(6, Math.round(dt * PATCH_STEP_RATE)));
    const done = this.job ? this._run(force ? Infinity : steps) : false;
    // wagi: okna widoczne w stosie rosną do 1; okno bez roli (po wygaszeniu stosu) maleje i zwalnia literę
    const step = this.fade > 0 ? dt / Math.min(this.fade, PATCH_STACK_FADE) : 1;
    for (let k = 0; k < 2; k++) {
      const i = this.shown[k];
      if (i < 0) continue;
      const s = this.slots[i];
      if ((i === this.active || i === this.under) && s.win) s.mix = Math.min(1, s.mix + step);
      else {
        s.mix = Math.max(0, s.mix - step);
        if (s.mix <= 0) { s.win = null; this.shown[k] = -1; }
      }
    }
    this.stats.level = this.active >= 0 ? this.slots[this.active].win.level : 0;
    return done;
  }

  // wyjście ze stosu (kadr bez punktu skupienia): okna od zera, dalej dwa miejsca z przenikaniem
  _leaveStack() {
    this.stack = false;
    this.job = null;
    for (const s of this.slots) { s.win = null; s.mix = 0; }
    this.active = -1;
    this.under = -1;
    this.shown = [0, 1];
  }

  // Okno-zapas dla okna głównego `win`: oktawę grubsze (dwa razy szerszy obszar), a gdy kadr z luzem 1,25× się w nim
  // nie mieści (kadr z brzegiem tarczy: łuk na kuli rośnie jak 1 / cos kąta) — tyle grubsze, żeby go objęło. Ułożone
  // przez planistę wokół kadru `bounds`, z przesunięciem w stronę ruchu `mv` (kadr zostaje w zapasie możliwie długo).
  _widePlan(win, bounds, view, mv) {
    const q = Math.round(win.level * PATCH_STEPS) - PATCH_STEPS;
    if (q < 1 || !bounds) return null;
    const st = (2 * Math.PI / this.globalWidth) / Math.pow(2, q / PATCH_STEPS);
    return planPatch(bounds, {
      globalWidth: this.globalWidth, width: this.width, height: this.height, maxLevel: this.maxLevel,
      view: { pixel: st, focus: view.focus, grow: 1.25, lead: mv ? [mv.va * PATCH_LEAD, mv.vb * PATCH_LEAD] : null },
      soft: 64
    });
  }

  // Część okna `d` leżąca w kadrze mieści się w oknie `n` (tolerancja 2 tekseli `n`); okno poza kadrem nic nie wnosi.
  _insideInFrame(d, n) {
    const b = this._bounds;
    if (!b || d.frame !== n.frame || b.frame !== n.frame) return false;
    const W = this.width;
    const H = this.height;
    const t = 2 * n.st;
    const a0 = Math.max(d.a0, b.aMin);
    const a1 = Math.min(d.a0 + W * d.st, b.aMax);
    const b0 = Math.max(d.b0, b.bMin);
    const b1 = Math.min(d.b0 + H * d.st, b.bMax);
    if (a1 <= a0 || b1 <= b0) return true;
    return a0 >= n.a0 - t && a1 <= n.a0 + W * n.st + t && b0 >= n.b0 - t && b1 <= n.b0 + H * n.st + t;
  }

  // Które z dwóch widocznych okien (miejsca `ai` — główne, `ui` — drugie) ustępuje nowemu oknu głównemu `n`:
  //   1. okno ZBĘDNE — nie drobniejsze niż `n` i w kadrze całe objęte przez `n` (z dwóch zbędnych: drobniejsze);
  //   2. `n` drobniejsze od obu (zbliżanie): grubsze, jeśli drobniejsze obejmuje to, co grubsze rysuje w kadrze;
  //      inaczej drobniejsze (grubsze trzyma brzegi kadru);
  //   3. `n` grubsze od obu (oddalanie): najdrobniejsze (teksel dawno poniżej piksela);
  //   4. w pozostałych przypadkach — okno najbliższe poziomem.
  _pickDrop(n, ai, ui) {
    const A = this.slots[ai].win;
    const U = this.slots[ui].win;
    const domA = A.st >= n.st * (1 - 1e-9) && this._insideInFrame(A, n);
    const domU = U.st >= n.st * (1 - 1e-9) && this._insideInFrame(U, n);
    if (domA && domU) return A.st <= U.st ? ai : ui;
    if (domA) return ai;
    if (domU) return ui;
    const f = A.st <= U.st ? ai : ui;
    const c = f === ai ? ui : ai;
    const F = this.slots[f].win;
    const C = this.slots[c].win;
    if (F.st > n.st) return this._insideInFrame(C, F) ? c : f;
    if (C.st < n.st) return f;
    return Math.abs(Math.log(F.st / n.st)) <= Math.abs(Math.log(C.st / n.st)) ? f : c;
  }

  // Wypiek do WOLNEGO miejsca stosu. `role`: 'main' — okno główne, 'wide' — okno-zapas. `slide` — wolno przesunąć:
  // to samo okno przesunięte (ten sam układ i teksel co poprzednik w tej roli) bierze wspólną część z poprzednika
  // (kopia) i piecze tylko odsłonięte paski (`patchSlideSteps` wypiekacza).
  _startStack(plan, role, slide) {
    let slot = [0, 1, 2].find((i) => i !== this.active && i !== this.under && !this.shown.includes(i));
    if (slot === undefined) slot = [0, 1, 2].find((i) => i !== this.active && i !== this.under);
    const k = this.shown.indexOf(slot);
    if (k >= 0) this.shown[k] = -1;
    const s = this.slots[slot];
    s.mix = 0;
    s.win = null;
    if (role === 'main') this._refresh = false;
    else this._refreshWide = false;
    this._lastRole = role;
    const srcIdx = role === 'wide' ? this.under : this.active;
    const src = srcIdx >= 0 ? this.slots[srcIdx] : null;
    let steps = null;
    if (slide && src && src.win && src.win.frame === plan.frame && src.win.st === plan.st && typeof this.baker.patchSlideSteps === 'function') {
      const dx = Math.round((plan.a0 - src.win.a0) / plan.st);
      const dy = Math.round((plan.b0 - src.win.b0) / plan.st);
      if ((dx || dy) && Math.abs(dx) < this.width * 0.6 && Math.abs(dy) < this.height * 0.6) {
        steps = this.baker.patchSlideSteps(s.set, dx, dy);
        steps[0].from = src.set;
      }
    }
    this.job = {
      plan: { ...plan, axes: PATCH_FRAMES[plan.frame] }, slot, i: 0, ms: 0, slide: !!steps, role, stack: true,
      steps: steps || this.baker.patchSteps(s.set, this.kind), tu: this._tu.get(plan.level) || null,
      wx: this.weather ? this.weather() : null
    };
  }

  // Gotowe okno wchodzi do stosu: które widoczne ustępuje, role miejsc, waga startowa i litera materiału.
  _finishStack(job) {
    const n = job.plan;
    const s = this.slots[job.slot];
    const ai = this.active;
    const ui = this.under;
    const hasA = ai >= 0 && !!this.slots[ai].win;
    const hasU = ui >= 0 && !!this.slots[ui].win;
    const wasTop = this.top;
    let drop = -1;
    if (job.role === 'wide') drop = hasU ? ui : -1;
    else if (job.slide) drop = ai;
    else if (hasA && hasU) drop = this._pickDrop(n, ai, ui);
    let main;
    let under;
    if (job.role === 'wide') { main = ai; under = job.slot; } else {
      main = job.slot;
      under = drop === ai ? (hasU ? ui : -1) : (hasA ? ai : -1);
    }
    const other = job.role === 'wide' ? (hasA ? this.slots[ai].win : null) : (under >= 0 ? this.slots[under].win : null);
    const onTop = !other || n.st < other.st || (n.st === other.st && job.role !== 'wide');
    // waga startowa: okno na wierzchu wchodzi z przenikaniem, gdy pod nim zostaje to, co było widać dotąd (obraz
    // tylko się wyostrza); gdy zastępuje okno z wierzchu albo wchodzi pod spód w miejsce innego — od razu (bez chwili
    // z mapą planety albo z oknem grubszym)
    s.mix = job.slide ? 1 : (onTop ? (drop >= 0 && drop === wasTop ? 1 : 0) : (drop >= 0 ? 1 : 0));
    s.win = n;
    s.wx = job.wx;
    // litera materiału: po oknie, które ustępuje, albo wolna
    let k = drop >= 0 ? this.shown.indexOf(drop) : this.shown.indexOf(-1);
    if (k < 0) k = this.shown.findIndex((i) => i !== ai && i !== ui);
    if (k < 0) k = 0;
    const gone = this.shown[k];
    if (gone >= 0 && gone !== job.slot) { this.slots[gone].win = null; this.slots[gone].mix = 0; }
    this.shown[k] = job.slot;
    this.active = main;
    this.under = under;
    if (job.role === 'wide') this.stats.wides = (this.stats.wides || 0) + 1;
  }

  // Ruch kadru z kolejnych klatek (wygładzony, stała czasu ~0,12 s): r — tempo zmiany piksela [oktawy / s],
  // va, vb — prędkość punktu skupienia w układzie `frame` [rad / s]. Zmiana układu albo przerwa zerują prędkość.
  _motion(view, frame, dt) {
    const t = dirToPatch(PATCH_FRAMES[frame], view.focus);
    const lp = Math.log2(view.pixel);
    const m = this._mv;
    if (!m || m.frame !== frame || !(dt > 0) || dt > 0.25) {
      this._mv = { frame, lp, a: t.a, b: t.b, r: 0, va: 0, vb: 0 };
      return this._mv;
    }
    const k = 1 - Math.exp(-dt / 0.12);
    m.r += ((lp - m.lp) / dt - m.r) * k;
    m.va += ((t.a - m.a) / dt - m.va) * k;
    m.vb += ((t.b - m.b) / dt - m.vb) * k;
    m.lp = lp; m.a = t.a; m.b = t.b;
    return m;
  }

  // jaka część okna (w osi ciaśniejszej) jest potrzebna kadrowi z zapasem — poniżej ~½ opłaca się poziom drobniejszy
  _needRatio(bounds, win) {
    return Math.max((bounds.aMax - bounds.aMin) * this.margin / (this.width * win.st), (bounds.bMax - bounds.bMin) * this.margin / (this.height * win.st));
  }

  // wypiek do drugiego miejsca (bez stosu)
  _start(plan) {
    const slot = this.active === 0 ? 1 : 0;
    const s = this.slots[slot];
    s.mix = 0;
    s.win = null;
    this._refresh = false;
    this.job = {
      plan: { ...plan, axes: PATCH_FRAMES[plan.frame] }, slot, i: 0, ms: 0, slide: false,
      steps: this.baker.patchSteps(s.set, this.kind), tu: this._tu.get(plan.level) || null,
      wx: this.weather ? this.weather() : null
    };
  }

  // kolejne kroki wypieku (pas jednego przejścia na krok); po ostatnim okno wchodzi do miejsca: bez stosu zaczyna
  // przenikać, w stosie — `_finishStack`
  _run(n) {
    const job = this.job;
    const s = this.slots[job.slot];
    const w = { frame: job.plan.axes, a0: job.plan.a0, b0: job.plan.b0, st: job.plan.st };
    const t0 = performance.now();
    for (let k = 0; k < n && job.i < job.steps.length; k++, job.i++) {
      job.tu = this.baker.bakePatchStep(this.base, w, s.set, job.tu, job.steps[job.i], job.wx);
      this.stats.steps++;
    }
    job.ms += performance.now() - t0;
    if (job.i < job.steps.length) return false;
    if (job.tu) this._tu.set(job.plan.level, job.tu);
    if (job.stack) this._finishStack(job);
    else {
      s.win = job.plan;
      s.wx = job.wx;            // stan pogody, w którym upieczono okno (ślizg okna z wiatrem do następnego wypieku)
      s.mix = 0;
      this.active = job.slot;
    }
    this.stats.bakes++;
    if (job.slide) this.stats.slides++;
    this.stats.lastMs = job.ms;
    this.job = null;
    return true;
  }

  dispose() {
    this.job = null;
    for (const s of this.slots) s.set.dispose();
  }
}
