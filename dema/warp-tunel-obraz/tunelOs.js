// dema/warp-tunel-obraz/tunelOs.js
//
// CZYSTE FUNKCJE dema „Tunel wg obrazów” (2026-12-04): oś wijącego się tunelu, wychylenie i przechył OBRAZU modelu,
// prędkość widoczna wzoru, okno przy planecie (z funkcji zwolnienia skoku gry), fronty faz (wlot, zamknięcie kadru, rozdarcie).
// Bez three, bez DOM, bez alokacji w funkcjach klatki (wyniki do `out`). Te same wzory liczy shader tunelu (tunel3d.js) —
// zmiana tu = zmiana tam (oś: osG / osOffset ↔ `axisLat` w TSL).
//
// UKŁAD KURSU: u — wzdłuż kursu od statku [j.] (dodatnie przed dziobem), l — w poprzek (dodatnie w LEWO od kursu w scenie:
// scena = (x, −y) gry, lewo = obrót kursu o +90° wokół +Z). Pozycja statku z fizyki idzie prosto po kursie; zakręty
// tunelu to tylko obraz (gra: skok po prostej).

import { warpFlybyFactor, WARP_FLYBY_DEFAULTS } from '../../src/game/warpDrive.js';

const TAU = Math.PI * 2;

/** Strojenie osi i ruchu (jednostki świata gry, sekundy). */
export const TUNEL_OS = Object.freeze({
  // Oś: dwie sinusoidy (szerokie, powolne S — „rzeka”); |g| ≤ 1.
  bendAmp: 2400,        // [j.] amplituda wychylenia osi
  bendLen: 30000,       // [j.] długość fali głównej
  bendLen2: 67000,      // [j.] długość fali drugiej (łamie regularność)
  bendMix2: 0.34,       // udział fali drugiej
  bendPhase2: 1.7,      // [rad] przesunięcie fali drugiej
  // Tryb „statek prosto, tunel prostuje się przy statku”: tunel prosty do `straightNear` od statku, pełne zakręty od `straightFar`.
  straightNear: 1500,
  straightFar: 10000,
  // Przejście PŁYNIE → PROSTO przed wyjściem i w oknie: prosto tylko w okolicy statku (dalej wstęga dalej się wije).
  exitNear: 900,
  exitFar: 6500,
  // Narastanie zakrętów po kopie i prostowanie przed wyjściem [s].
  rampDelay: 0.35,
  rampIn: 1.8,
  rampOut: 1.5,
  // Prędkość widoczna wzoru: v / √(1 + v / visK) — skok 100–250 tys. j/s → ~25–40 tys. j/s na ekranie; w oknie → prawdziwa.
  visK: 7000,
  // Zakręty (i łuki nad tunelem) jadą wolniej niż żyły materii — ułamek prędkości widocznej.
  bendFrac: 0.3,
  // Przechył obrazu modelu w zakręcie: atan(v_z² · κ / bankAcc), nie więcej niż bankMax [rad].
  bankAcc: 9000,
  bankMax: 0.3
});

/** Okno przy planecie: bramka kadru i rozpiętość wzdłuż tunelu. */
export const TUNEL_OKNO = Object.freeze({
  gateMargin: 0.3,      // × pół szerokości kadru: bramka spada od brzegu kadru do tej odległości tarczy od kadru
  spanBody: 0.34,       // × promień tarczy: najmniejsza pół długość okna (przelot obok tarczy)
  spanPad: 0.05,        // × pół szerokości kadru: okno sięga dalej niż tarcza ciała wzdłuż kursu
  spanSoft: 0.3         // × pół szerokości kadru: miękkość brzegu okna wzdłuż tunelu (przy brzegach kadru ściana wraca)
});

/** Fronty faz (ułamki długości kadru wzdłuż kursu i sekundy). */
export const TUNEL_FAZY = Object.freeze({
  mouthAhead: 0.62,     // wlot w ładowaniu: zaczyna tyle długości kadru przed statkiem …
  mouthBow: 0.42,       // … i dochodzi do tyle długości kadłuba przed dziób (u = L · (0,5 + mouthBow))
  closeTime: 0.42,      // [s] front zamknięcia kadru od wlotu do tylnego brzegu kadru
  tearTime: 0.7,        // [s] rozdarcie od dziobu do tylnego brzegu kadru
  tearFade: 0.9,        // [s] strzępy gasną (od chwili rozdarcia danego miejsca)
  flashTime: 0.22       // [s] błysk przy dziobie
});

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** smootherstep (C2) na [0, 1]. */
export function smoother01(x) {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
export function smootherstep(e0, e1, x) {
  return smoother01((x - e0) / (e1 - e0));
}

// ---------------------------------------------------------------------------
// Oś tunelu
// ---------------------------------------------------------------------------

/** g(s) ∈ [−1, 1] — kształt osi (s — współrzędna tunelu [j.]). */
export function osG(s, P = TUNEL_OS) {
  const m = P.bendMix2;
  return (1 - m) * Math.sin(TAU * s / P.bendLen) + m * Math.sin(TAU * s / P.bendLen2 + P.bendPhase2);
}
/** g'(s). */
export function osG1(s, P = TUNEL_OS) {
  const m = P.bendMix2;
  const k1 = TAU / P.bendLen;
  const k2 = TAU / P.bendLen2;
  return (1 - m) * k1 * Math.cos(k1 * s) + m * k2 * Math.cos(k2 * s + P.bendPhase2);
}
/** g''(s). */
export function osG2(s, P = TUNEL_OS) {
  const m = P.bendMix2;
  const k1 = TAU / P.bendLen;
  const k2 = TAU / P.bendLen2;
  return -(1 - m) * k1 * k1 * Math.sin(k1 * s) - m * k2 * k2 * Math.sin(k2 * s + P.bendPhase2);
}

/** Tryby zakrętów (przyciski dema). */
export const ZAKRETY = Object.freeze({ PLYNIE: 0, PROSTO: 1, PROSTY: 2 });
export const ZAKRETY_IDS = Object.freeze(['plynie', 'prosto', 'prosty']);

/**
 * Wychylenie osi w poprzek kursu w odległości u od statku: out.a [j.], out.da (= da/du), out.dda (= d²a/du²).
 * phase — faza zakrętów (współrzędna tunelu pod statkiem, całkowana na CPU z prędkością zakrętów), amp — amplituda [j.]
 * (TUNEL_OS.bendAmp × obwiednia faz), mode — ZAKRETY.*:
 *   PLYNIE — oś przechodzi przez statek: a(u) = amp · (g(u + Φ) − g(Φ)) (statek „płynie” zakrętami, obraz modelu skręca);
 *   PROSTO — tunel prosty przy statku: a(u) = amp · w(u) · g(u + Φ), w(u) = smootherstep(near, far, |u|);
 *   PROSTY — a = 0.
 */
export function osOffset(u, phase, amp, mode, P = TUNEL_OS, out = { a: 0, da: 0, dda: 0 }) {
  if (mode === ZAKRETY.PROSTY) { out.a = 0; out.da = 0; out.dda = 0; return out; }
  return osOffsetW(u, phase, amp, mode === ZAKRETY.PLYNIE ? 1 : 0, mode === ZAKRETY.PROSTO ? 1 : 0, P, out);
}

/**
 * Wychylenie osi dla mieszanki trybów: wP — waga PŁYNIE (oś przez statek), wS — waga PROSTO (prosto przy statku, zakręty
 * dalej). Te same wagi idą do shadera (uniform `mode`). Przejście PŁYNIE → PROSTO przed wyjściem: przy statku tunel się
 * prostuje (zero wychylenia obrazu modelu), dalej dalej się wije.
 */
export function osOffsetW(u, phase, amp, wP, wS, P = TUNEL_OS, out = { a: 0, da: 0, dda: 0 }, near = P.straightNear, far = P.straightFar) {
  if (!(amp !== 0) || (!(wP > 0) && !(wS > 0))) { out.a = 0; out.da = 0; out.dda = 0; return out; }
  const s = u + phase;
  const g = osG(s, P);
  const g1 = osG1(s, P);
  const g2 = osG2(s, P);
  // PROSTO: w(|u|) z pochodnymi (smootherstep C2 — zero i jego pochodne przy statku); strefa prosta [near, far]
  const span = Math.max(1, far - near);
  const au = Math.abs(u);
  const x = (au - near) / span;
  let w = 0;
  let w1 = 0;
  let w2 = 0;
  if (x >= 1) w = 1;
  else if (x > 0) {
    w = x * x * x * (x * (x * 6 - 15) + 10);
    const sg = u < 0 ? -1 : 1;
    w1 = sg * (30 * x * x * (x - 1) * (x - 1)) / span;
    w2 = (60 * x * (2 * x - 1) * (x - 1)) / (span * span);
  }
  out.a = amp * (wP * (g - osG(phase, P)) + wS * w * g);
  out.da = amp * (wP * g1 + wS * (w1 * g + w * g1));
  out.dda = amp * (wP * g2 + wS * (w2 * g + 2 * w1 * g1 + w * g2));
  return out;
}

/**
 * Amplituda, wagi trybów i strefa prosta zakrętów w chwili skoku: kop — zakręty narastają od zera (`rampIn` po
 * `rampDelay`); w oknie (open) i przed wyjściem (`exitIn` → 0) tunel prostuje się PRZY STATKU — tryb PŁYNIE przechodzi
 * w PROSTO (wychylenie obrazu modelu 0), dalej tunel dalej się wije; w oknie strefa prosta rośnie do `winNear` (prosty
 * odcinek na całe okno). Wynik: out.amp [j.], out.wP, out.wS, out.near, out.far [j.]. mode — ZAKRETY.*.
 */
export function bendModes(mode, kickAge, exitIn, open, P = TUNEL_OS, out = { amp: 0, wP: 0, wS: 0, near: 0, far: 0 }, winNear = P.straightNear) {
  const inK = kickAge >= 0 ? smoother01((kickAge - P.rampDelay) / P.rampIn) : 0;
  out.amp = mode === ZAKRETY.PROSTY ? 0 : P.bendAmp * inK;
  const o = clamp01(open);
  const e = Math.max(1 - (exitIn > 0 ? smoother01(exitIn / P.rampOut) : 0), o);
  if (mode === ZAKRETY.PLYNIE) { out.wP = 1 - e; out.wS = e; }
  else if (mode === ZAKRETY.PROSTO) { out.wP = 0; out.wS = 1; }
  else { out.wP = 0; out.wS = 0; }
  const n0 = mode === ZAKRETY.PROSTO ? P.straightNear : P.exitNear;
  const span = mode === ZAKRETY.PROSTO ? P.straightFar - P.straightNear : P.exitFar - P.exitNear;
  out.near = n0 + Math.max(0, winNear - n0) * smoother01(o);
  out.far = out.near + span;
  return out;
}

const _o = { a: 0, da: 0, dda: 0 };

/**
 * Poza OBRAZU modelu w zakręcie (tylko PLYNIE; pozycja z fizyki bez zmian): out.yaw [rad] — odchylenie dziobu od kursu
 * (dodatnie w lewo, obrót sceny wokół +Z), out.bank [rad] — przechył w zakręt (obrót wokół osi kadłuba +X modelu:
 * skręt w lewo → lewa burta w dół → ujemny), out.lat — wychylenie osi pod statkiem (0 — oś przechodzi przez statek).
 * vBend — prędkość, z jaką zakręty mijają statek [j/s].
 */
export function shipImagePose(phase, amp, mode, vBend, P = TUNEL_OS, out = { yaw: 0, bank: 0, lat: 0 }, wP = 1) {
  if (mode !== ZAKRETY.PLYNIE || !(wP > 0)) { out.yaw = 0; out.bank = 0; out.lat = 0; return out; }
  // przy statku liczy się tylko część PŁYNIE (PROSTO ma przy statku a = a′ = a″ = 0)
  osOffsetW(0, phase, amp, wP, 0, P, _o);
  out.lat = _o.a;
  out.yaw = Math.atan(_o.da);
  const q = 1 + _o.da * _o.da;
  const kappa = _o.dda / (q * Math.sqrt(q));
  const lat = vBend * vBend * kappa;
  const b = Math.atan(lat / P.bankAcc);
  out.bank = -Math.max(-P.bankMax, Math.min(P.bankMax, b));
  return out;
}

/** Prędkość widoczna wzoru [j/s] z prędkości statku v; w oknie (open → 1) — prawdziwa (planeta i smugi w tym samym tempie). */
export function visibleSpeed(v, open = 0, P = TUNEL_OS) {
  const vv = Math.max(0, Number(v) || 0);
  const comp = vv / Math.sqrt(1 + vv / P.visK);
  return comp + (vv - comp) * clamp01(open);
}

// ---------------------------------------------------------------------------
// Okno przy planecie
// ---------------------------------------------------------------------------

/**
 * Bramka kadru ciała 0..1: 1, gdy tarcza (koło na ekranie, promień rDisp) dotyka kadru, gaśnie do 0, gdy jej brzeg jest
 * dalej niż `margin` od kadru. dx, dy — środek ciała względem środka kadru w płaszczyźnie gry [j.] (osie gry, y w dół,
 * kadr bez obrotu), cosT — cos pochylenia kamery (ekran: pion płaszczyzny × cos), halfW / halfH — pół kadru [j. ekranu].
 */
export function bodyFrameGate(dx, dy, rDisp, cosT, halfW, halfH, margin) {
  const sx = Math.abs(dx);
  const sy = Math.abs(dy * cosT);
  const ox = Math.max(0, sx - halfW);
  const oy = Math.max(0, sy - halfH);
  const d = Math.sqrt(ox * ox + oy * oy) - rDisp;
  if (d <= 0) return 1;
  return 1 - smoother01(d / Math.max(1, margin));
}

/**
 * Otwarcie okna 0..1 z funkcji zwolnienia skoku GRY: factor = warpFlybyFactor ciała w punkcie statku (1 — bez
 * zwolnienia, 1 − depth — najgłębsze), gate — bramka kadru. Otwarcie = smootherstep((1 − factor) / depth) · gate.
 */
export function windowOpenFromFactor(factor, gate, depth = WARP_FLYBY_DEFAULTS.depth) {
  const slow = (1 - Math.max(0, Math.min(1, Number(factor)))) / Math.max(1e-6, depth);
  return smoother01(slow) * clamp01(gate);
}

const _one = [null];
/**
 * Okno jednego ciała w punkcie statku: out.open (0..1), out.factor (warpFlybyFactor gry), out.gate, out.u (środek okna
 * wzdłuż kursu względem statku [j.]), out.half / out.soft (rozpiętość wzdłuż tunelu [j.]).
 * body: { x, y, r (promień zwolnienia = rysowanej kuli), reach?, rDisp (promień tarczy na ekranie) }, ship (x, y), (dirX, dirY) —
 * kurs w osiach gry, view: { cosT, halfW, halfH } (kadr w j. ekranu), flyby — parametry zwolnienia (domyślnie gry).
 */
export function bodyWindow(body, x, y, dirX, dirY, view, flyby = WARP_FLYBY_DEFAULTS, out = {}, W = TUNEL_OKNO) {
  _one[0] = body;
  const f = warpFlybyFactor(x, y, dirX, dirY, _one, 1, flyby);
  _one[0] = null;
  const dx = body.x - x;
  const dy = body.y - y;
  const rDisp = Number(body.rDisp) || Number(body.r) || 0;
  const gate = bodyFrameGate(dx, dy, rDisp, view.cosT, view.halfW, view.halfH, W.gateMargin * view.halfW);
  const along = dx * dirX + dy * dirY;
  const lat = dy * dirX - dx * dirY;
  // tarcza na osi kursu: cięciwa koła o promieniu rDisp w odległości |lat| od kursu (bez przecięcia — sam brzeg)
  const chord = Math.sqrt(Math.max(0, rDisp * rDisp - lat * lat));
  out.factor = f;
  out.gate = gate;
  out.open = windowOpenFromFactor(f, gate, flyby.depth);
  out.u = along;
  out.half = Math.max(chord, rDisp * W.spanBody) + W.spanPad * view.halfW;
  out.soft = W.spanSoft * view.halfW;
  return out;
}

/** Okno wzdłuż tunelu w punkcie u: 1 w środku okna, 0 poza nim (open — otwarcie w czasie). */
export function windowSpan(u, open, wu, half, soft) {
  if (!(open > 0)) return 0;
  return open * (1 - smoother01((Math.abs(u - wu) - half) / Math.max(1, soft)));
}

// ---------------------------------------------------------------------------
// Fronty faz (u — wzdłuż kursu od statku; frameLen — długość kadru wzdłuż kursu w płaszczyźnie [j.])
// ---------------------------------------------------------------------------

/** Brzeg tunelu w ładowaniu (wlot): od `mouthAhead` kadru przed statkiem do dziobu (charge01 0 → 1). */
export function mouthFront(charge01, frameLen, hullLen, F = TUNEL_FAZY) {
  const far = F.mouthAhead * frameLen;
  const near = hullLen * (0.5 + F.mouthBow);
  return far + (near - far) * smoother01(charge01);
}

/** Front zamknięcia kadru po kopie: od wlotu przy dziobie do tylnego brzegu kadru w `closeTime` s (potem dalej). */
export function closeFront(kickAge, frameLen, hullLen, F = TUNEL_FAZY) {
  const start = hullLen * (0.5 + F.mouthBow);
  if (!(kickAge > 0)) return start;
  const k = kickAge / F.closeTime;
  // przyspieszenie od dziobu (ease-in), potem stała prędkość: front mija rufę w ~0,15 s
  const travel = k < 1 ? k * k * (2 - k) : 1 + (k - 1) * 1.5;
  return start - travel * (start + 0.6 * frameLen);
}

/** Front rozdarcia przy wyjściu: od dziobu wstecz (tearAge — s od zdarzenia przylotu). */
export function tearFront(tearAge, frameLen, hullLen, F = TUNEL_FAZY) {
  const bow = hullLen * 0.5;
  if (!(tearAge > 0)) return bow;
  const k = tearAge / F.tearTime;
  return bow - k * (bow + 0.6 * frameLen);
}
