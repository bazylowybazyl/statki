// src/3d/warp/axialLens.js
//
// SOCZEWKA OSIOWA świata w skoku gracza (demo „Kilwater”, 2026-12-04 — dema/warp-kilwater.html; NIEWPIĘTA w grę).
// Rzut izometryczny bez obrotu kadru: statek leci w dowolnym kierunku ekranu, więc soczewka nie ma punktu zbiegu — mapa
// w UKŁADZIE KURSU na płaszczyźnie gry:
//
//   a — odległość wzdłuż kursu od statku (+ przed dziobem), l — w poprzek kursu (oś n = (−cy, cx))
//   obraz:  a' = F(a) = sgn(a) · s · A · ln(1 + |a| / A),   l' = s · l          (s — STAŁA skala w poprzek)
//   wielkość obrazu ciała: k(a) = kMul · F'(a) = kMul · s / (1 + |a| / A)      (największa w trawersie, a = 0)
//
// Skutki: F monotoniczna, F(0) = 0, F'(0) = s — tory ciał są PROSTE i RÓWNOLEGŁE do kursu (l' stałe), bez punktu zbiegu
// i bez zawijania; ciało daleko przed dziobem pełznie (F' ~ 1 / a), w trawersie przelatuje najszybciej, za rufą znów
// zwalnia; wielkość rośnie do trawersu i maleje za rufą jak tempo, więc układ księżyców wokół planety zostaje spójny
// (położenia wzdłuż kursu i promień mają tę samą skalę F'). Ciało, przez które przechodzi oś kursu (|l| < r), przechodzi
// tarczą POD statkiem (kMul = 1: tarcza zakrywa oś ⟺ statek naprawdę nad ciałem).
//
// UDZIAŁ SOCZEWKI β (oś faz — scena dema): mieszanie GEOMETRYCZNE — a_β = a · (F(a) / a)^β, l_β = s^β · l, wielkość
// k_β = k^β (każde β — tory proste i równoległe, F_β = |a|^(1−β) · |F(a)|^β monotoniczna). Położenie i wielkość skalują
// się tą samą potęgą, więc bliski brzeg ciała przy statku (planeta startu w ładowaniu) zostaje przy nim, gdy świat się
// ściska — przy mieszaniu liniowym położenia środek wracał wolniej niż promień i tarcza odjeżdżała za kadr. Kropka
// ≥ minDot px × β. β = 0 — DOKŁADNIE prawdziwy obraz (`image` zwraca false: ciało rysuje gra jak zawsze).
//
// PRZEJŚCIA (ciało nie przelatuje przez kadr i nie wjeżdża pod statek): tryb ciała ustalany RAZ na przejście (wejście =
// pierwsza klatka soczewki, wyjście = pierwsza klatka wyjścia):
//   RUCH — prawdziwy obraz ciała jest w kadrze (planeta startu, ciało tuż przy statku) albo to cel przy wyjściu:
//          położenie i wielkość z β;
//   WYNURZENIE / ZANURZENIE — reszta: ciało stoi w miejscu obrazu soczewki (β położenia = 1), promień × smoothstep(β)
//          (prawdziwe miejsce i tak jest za kadrem).
//
// KIESZEŃ KADŁUBA: soczewka ściska też odstęp statku od planety startu (2,6 tys. j. → setki j.), więc obraz ciała w ruchu przy
// wejściu, leżący za rufą, zostaje co najmniej `hullHalf` [j.] za środkiem statku (brzeg sylwetki na ekranie; `sl` — skrót
// kierunku kursu na ekranie przy kamerze pochylonej) — przesunięcie wzdłuż kursu, ciągłe (max), gaśnie samo, gdy statek
// odleci. Ciało mijane (wynurzone) przechodzi pod statkiem bez kieszeni.
//
// Wpięcie: scena dema podaje obraz ciał przez hak `BODY_IMAGE` (src/3d/planet3d.assets.js) — `frame(ctx)` raz na klatkę,
// `image(kind, id, x, y, r, out)` dla każdego ciała. Czysty moduł (bez three, DOM i importów), bez alokacji w klatce
// (poza pierwszym spotkaniem ciała — rekord stanu przejścia).

export const AXIAL_LENS_DEFAULTS = Object.freeze({
  s: 0.12,          // skala w poprzek kursu (obraz / świat) — Jowisz (48 tys. j.) w trawersie ~5,8 tys. j. ≈ 40% kadru lotu
  A: 20000,         // [j.] długość ściskania wzdłuż kursu: do A prawie liniowo, dalej logarytm (cel 3 mln j. ~12 tys. j. obrazu)
  kMul: 1,          // wielkość obrazu / tempo wzdłuż kursu (1 — tarcza zakrywa oś kursu tylko przy prawdziwym przelocie)
  minDot: 2,        // [px] planety i słońce nie mniejsze (× β)
  frameMargin: 0.08, // zapas kadru (ułamek mniejszego boku) przy decyzji trybu przejścia
  fadeLo: 0.12, fadeHi: 0.85, // wynurzenie / zanurzenie: promień × smoothstep(fadeLo, fadeHi, β)
  pocket: true      // KIESZEŃ KADŁUBA: ciało startu (ruch przy wejściu, za rufą) nie wchodzi tarczą pod kadłub
});

export const AXIAL_MODE = Object.freeze({ NONE: 0, MOVE: 1, FADE: 2 });

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export function smooth01(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** F(a) — obraz odległości wzdłuż kursu [j.]. Monotoniczna, nieparzysta, F(0) = 0, F'(0) = s. */
export function axialF(a, s = AXIAL_LENS_DEFAULTS.s, A = AXIAL_LENS_DEFAULTS.A) {
  const m = a < 0 ? -a : a;
  const f = s * A * Math.log1p(m / A);
  return a < 0 ? -f : f;
}

/** F'(a) — tempo obrazu wzdłuż kursu (obraz / świat). */
export function axialFPrime(a, s = AXIAL_LENS_DEFAULTS.s, A = AXIAL_LENS_DEFAULTS.A) {
  const m = a < 0 ? -a : a;
  return s / (1 + m / A);
}

/** Odwrotność F (HUD, narzędzia): a = sgn(a') · A · (exp(|a'| / (s · A)) − 1). */
export function axialFInverse(ap, s = AXIAL_LENS_DEFAULTS.s, A = AXIAL_LENS_DEFAULTS.A) {
  const m = ap < 0 ? -ap : ap;
  const a = A * Math.expm1(m / (s * A));
  return ap < 0 ? -a : a;
}

/**
 * Obraz punktu względem statku. dx, dy — prawdziwe przesunięcie od statku [świat gry, y w dół]; cx, cy — kurs (wektor
 * jednostkowy); beta — udział soczewki położenia; betaK — udział soczewki wielkości (domyślnie beta). out: x, y — przesunięcie
 * obrazu od statku [świat gry], a, l — układ kursu (prawdziwy), k — skala wielkości obrazu (1 — prawdziwa).
 */
export function axialLensMap(dx, dy, cx, cy, beta, P = AXIAL_LENS_DEFAULTS, out = { x: 0, y: 0, a: 0, l: 0, k: 1 }, betaK = beta) {
  const b = clamp01(beta);
  const bk = clamp01(betaK);
  const a = dx * cx + dy * cy;
  const l = -dx * cy + dy * cx;
  // F(a) / a (dla a → 0 granica s); mieszanie w logarytmie stosunku
  const m = a < 0 ? -a : a;
  const ratio = m > 1e-9 ? axialF(m, P.s, P.A) / m : P.s;
  const ap = b > 0 ? a * Math.exp(b * Math.log(ratio)) : a;
  const lp = b > 0 ? l * Math.exp(b * Math.log(P.s)) : l;
  out.a = a;
  out.l = l;
  out.x = ap * cx - lp * cy;
  out.y = ap * cy + lp * cx;
  const kl = P.kMul * axialFPrime(a, P.s, P.A);
  out.k = bk > 0 ? Math.exp(bk * Math.log(kl)) : 1;
  return out;
}

/** Krąg (px płaszczyzny od środka kadru) zachodzi na kadr W × H z zapasem m [px]. */
export function axialDiscInFrame(x, y, r, W, H, m = 0) {
  const ex = Math.max(0, Math.abs(x) - W * 0.5 - m);
  const ey = Math.max(0, Math.abs(y) - H * 0.5 - m);
  return ex * ex + ey * ey < r * r;
}

const _m = { x: 0, y: 0, a: 0, l: 0, k: 1 };

/**
 * Soczewka osiowa klatki (kadr bez obrotu). `frame(ctx)` — stan klatki: beta (0..1), exiting (wyjście ze skoku), angle
 * (kurs [rad]), shipX / shipY (statek w pozie renderu), camX / camY (środek kadru w płaszczyźnie gry), zoom [px / j.], W, H
 * (kadr ekranu [px]), tiltCos (cos pochylenia kamery; 1 — z góry), targetId (cel skoku albo null), hullHalf
 * (kieszeń kadłuba: pół długości kadłuba + odstęp [j.]), sl (długość jednostkowego kursu na ekranie, kamera pochylona).
 * `image(kind, id, x, y, r, out)` — obraz ciała (środek, out.k = promień obrazu / prawdziwy, out.shadow — siła smugi cienia);
 * false — prawdziwy obraz.
 */
export class AxialLens {
  constructor(params = {}) {
    this.params = { ...AXIAL_LENS_DEFAULTS, ...params };
    this.stats = { bodies: 0, move: 0, fade: 0 };
    this._ctx = { beta: 0, exiting: false, cx: 1, cy: 0, shipX: 0, shipY: 0, camX: 0, camY: 0, zoom: 1, W: 1, H: 1, tiltCos: 1, targetId: null, hullHalf: 0, sl: 1 };
    this._on = false;
    this._exitOn = false;
    this._epoch = 0;       // numer przejścia (tryb ciała raz na przejście)
    this._state = new Map();  // id ciała → { epoch, mode }
    this._frameNo = 0;
    this._statsFrame = -1;
  }

  /** Klatka bez soczewki (β = 0): następna klatka z β > 0 to nowe wejście. */
  reset() {
    this._on = false;
    this._exitOn = false;
    this._ctx.beta = 0;
  }

  frame(ctx) {
    const c = this._ctx;
    const beta = clamp01(Number(ctx.beta) || 0);
    const exiting = ctx.exiting === true;
    if (!(beta > 1e-6)) { this.reset(); return; }
    if (!this._on) { this._on = true; this._exitOn = exiting; this._epoch++; }
    else if (exiting !== this._exitOn) { this._exitOn = exiting; this._epoch++; }
    const ang = Number(ctx.angle) || 0;
    c.beta = beta;
    c.exiting = exiting;
    c.cx = Math.cos(ang);
    c.cy = Math.sin(ang);
    c.shipX = Number(ctx.shipX) || 0;
    c.shipY = Number(ctx.shipY) || 0;
    c.camX = Number(ctx.camX) || 0;
    c.camY = Number(ctx.camY) || 0;
    c.zoom = Math.max(1e-9, Number(ctx.zoom) || 1);
    c.W = Math.max(1, Number(ctx.W) || 1);
    c.H = Math.max(1, Number(ctx.H) || 1);
    c.tiltCos = Number(ctx.tiltCos) > 0 ? Math.min(1, Number(ctx.tiltCos)) : 1;
    c.targetId = ctx.targetId == null ? null : String(ctx.targetId);
    c.hullHalf = Math.max(0, Number(ctx.hullHalf) || 0);
    c.sl = Math.max(0.05, Number(ctx.sl) || 1);
    this._frameNo++;
  }

  /** Udział soczewki tej klatki (0 — prawdziwy świat). */
  get beta() { return this._on ? this._ctx.beta : 0; }

  image(kind, id, x, y, r, out) {
    const c = this._ctx;
    if (!this._on || !(c.beta > 1e-6)) return false;
    const P = this.params;
    const key = String(id);
    let st = this._state.get(key);
    if (!st) { st = { epoch: -1, mode: AXIAL_MODE.NONE }; this._state.set(key, st); }
    if (st.epoch !== this._epoch) {
      // decyzja trybu: prawdziwy obraz w kadrze (albo cel przy wyjściu) — RUCH, inaczej wynurzenie / zanurzenie; w px EKRANU
      // (kamera pochylona: pion płaszczyzny × cos, sylwetka kuli — koło o promieniu kuli)
      const tx = (x - c.camX) * c.zoom;
      const ty = (y - c.camY) * c.zoom * c.tiltCos;
      const inFrame = axialDiscInFrame(tx, ty, Math.max(1, r * c.zoom), c.W, c.H, P.frameMargin * Math.min(c.W, c.H));
      st.mode = (inFrame || (c.exiting && c.targetId !== null && key === c.targetId)) ? AXIAL_MODE.MOVE : AXIAL_MODE.FADE;
      st.epoch = this._epoch;
    }
    if (this._statsFrame !== this._frameNo) {
      this._statsFrame = this._frameNo;
      this.stats.bodies = 0; this.stats.move = 0; this.stats.fade = 0;
    }
    this.stats.bodies++;
    const move = st.mode === AXIAL_MODE.MOVE;
    if (move) this.stats.move++; else this.stats.fade++;
    const bp = move ? c.beta : 1;
    axialLensMap(x - c.shipX, y - c.shipY, c.cx, c.cy, bp, P, _m);
    out.x = c.shipX + _m.x;
    out.y = c.shipY + _m.y;
    let k = _m.k;
    if ((kind === 'planet' || kind === 'sun') && P.minDot > 0 && r > 0) k = Math.max(k, (P.minDot * bp) / (r * c.zoom));
    if (!move) k *= smooth01(P.fadeLo, P.fadeHi, c.beta);
    // kieszeń kadłuba (ciało startu za rufą przy wejściu): brzeg sylwetki obrazu ≥ hullHalf za środkiem statku
    if (P.pocket && move && !c.exiting && c.hullHalf > 0 && _m.a < 0) {
      const along = _m.x * c.cx + _m.y * c.cy;
      const lat = -_m.x * c.cy + _m.y * c.cx;
      const rImg = r * k;
      // odstęp nie większy niż prawdziwy (brzeg sylwetki od statku przy β = 0) — przejście ciągłe od pierwszej klatki
      const gap = Math.min(c.hullHalf, Math.max(0, -_m.a - r / c.sl));
      if (Math.abs(lat) < rImg + c.hullHalf) {
        const need = rImg / c.sl + gap;
        if (-along < need) {
          const sh = -need - along;
          out.x += sh * c.cx;
          out.y += sh * c.cy;
        }
      }
    }
    out.k = Math.max(1e-6, k);
    // smuga cienia ciała w masce słońca gaśnie z soczewką (mała tarcza obrazu z cieniem na pół kadru czytała się jak rura)
    out.shadow = 1 - bp;
    return true;
  }
}
