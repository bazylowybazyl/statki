// ============================================================
// WEZWANIA — KOLUMNA W RINGU (moduł czysty rdzenia): między ścianami eskorta leci po śladzie gracza, w dwóch rzędach za jego rufą.
//
// Szyk przy graczu ma prawie 4 km szerokości, a brama ringu 3,3 km i za nią zakręt do kanału. Tam, gdzie gracz już przeleciał, ścian nie ma, więc okręt
// w płycie ringu (`plyta` kuli napędu, `src/gra/naped/kule.js`) dostaje miejsce NA ŚLADZIE gracza, w jednym z dwóch rzędów za jego rufą. Okręt daleko od
// swojego miejsca najpierw wchodzi na ślad, a potem leci po nim i nie ścina zakrętów. Miejsca, do którego ślad jeszcze nie sięga, nie ma: okręt czeka.
// ============================================================

import { DT } from '../stale.js';

/** Odstęp punktów śladu i ich liczba (32 km), dłuższy skok gracza zaczyna ślad od nowa [j.]. */
const KROK = 200, ILE = 160, SKOK = 3000, PEWNY = 60;
/** Dalej od śladu okręt już na niego nie wraca [j.]. */
const ZGUBIONY = 8000;
/** Od rufy gracza i między okrętami w rzędzie, od osi śladu do burty, zapas strefy przed płytą [j.]. */
const PRZERWA = 170, OD_OSI = 170, PRZED_PLYTA = 1200;
/** O tyle rozciąga się każda przerwa w rzędzie na 1 j./s prędkości gracza [s]. */
const ROZCIAGA = 0.15;
/** Najdalszy punkt śladu, do którego okręt celuje, goniąc i zostając w tyle; od tylu przed swoim miejscem schodzi ku osi; tyle od osi mieści brama [j.]. */
const NAPRZOD = 700, WSTECZ = 500, ZEJSCIE = 700, PAS = 1250;
/** Na prostej okręt zmienia pas dyszami bocznymi, z dziobem najwyżej tyle od kierunku lotu [rad]. */
const WYCHYL = 0.2;
/** Cosinus kąta między dziobem gracza a jego śladem, od którego gracz zawraca. */
const ZAWROT = -0.5;
/** Łuk śladu przed okrętem sprawdzany w czterech kawałkach takiej długości [j.]. */
const LUK = 400;
/** Część ciągu bocznego, na którą okręt liczy w łuku: reszta trzyma go w rzędzie. */
const W_LUKU = 0.6;
/** Najdłuższe wyprzedzenie kierunku lotu w łuku [s]. */
const WYPRZEDZA = 1.2;
/** Kolumna ustawia się, gdy gracz ruszy [j./s]. */
const RUSZA = 40;
/** Poza ringiem okręty wychodzą z kolumny do szyku dopiero wtedy, gdy gracz leci wolniej [j./s]: przy pełnej prędkości mijałyby go na styk. */
const SZYK = 300;
/** Co tyle sekund wychodzi następny okręt rzędu, od czoła: wszystkie naraz przecinałyby sobie drogę. */
const CO_ILE = 1.2;
/** O tyle na decyzję zwalnia okręt, który czeka na ślad [j./s]: tak samo wszystkie, więc żaden nie najeżdża na poprzedni. */
const ZWALNIA = 25;

/** Płyta ringu pod punktem `p` { x, y, z }: czy leży między jej promieniami i wysokościami. */
function wPlycie(k, p) {
  const q = k.plyta, x = p.x - k.x, y = p.y - k.y, z = p.z - k.z, r2 = x * x + y * y, od = q.od - PRZED_PLYTA, dokad = q.dokad + PRZED_PLYTA;
  return z > q.dol && z < q.gora && r2 > od * od && r2 < dokad * dokad;
}
function plyta(sc) { const L = sc.naped?.kule; if (L) for (let i = 0; i < L.length; i++) if (L[i].plyta) return L[i]; return null; }

function rozwiaz(sc, S) { S.koniec = S.szer = S.wyjscie = 0; S.zawrot = false; for (const o of sc.okrety) if (o.ai) o.ai.kolumna = null; }

/** Raz na krok AI: dopisuje drogę gracza do śladu; cofanie po własnym śladzie go skraca. Gdy z ringu wyjdą wszyscy, a gracz zwolni, okręty po kolei wracają do szyku. */
export function sledzGracza(sc) {
  const g = sc.gracz, k = g && plyta(sc); if (!k) return;
  const S = sc.sladGracza ??= { P: new Float64Array(3 * ILE), n: 0, kx: 1, ky: 0, koniec: 0, lewy: 0, prawy: 0, ileL: 0, ileP: 0, szer: 0, wyjscie: 0, zawrot: false }, P = S.P, p = g.model.bodies[0].pos, v = g.model.bodies[0].vel;
  if (S.koniec) {
    const wolno = v.x * v.x + v.y * v.y < SZYK * SZYK && !wPlycie(k, p) && !sc.okrety.some((o) => o.ai?.kolumna && eskorta(o) && wPlycie(k, o.model.bodies[0].pos)); S.wyjscie = wolno ? S.wyjscie + DT : 0;
    if (wolno) { let zostal = false; for (const o of sc.okrety) if (o.ai?.kolumna) { if (S.wyjscie > (o.ai.kolumna.nr - 1) * CO_ILE) o.ai.kolumna = null; else zostal = true; } if (!zostal) rozwiaz(sc, S); }
  }
  const R = g.model.ramaM.R, l = Math.sqrt(R[0] * R[0] + R[3] * R[3]) || 1, dx = R[0] / l, dy = R[3] / l;
  // dziób zawrócony: gracz wróci przez kolumnę, więc ślad zaczyna się od nowa, a okręty robią mu przejście
  if (S.n > 1) {
    const o = 3 * (S.n - 2), x = P[o + 3] - P[o], y = P[o + 4] - P[o + 1], m = Math.sqrt(x * x + y * y);
    if (x * dx + y * dy < ZAWROT * m) { S.n = 0; rozwiaz(sc, S); S.zawrot = true; S.kx = -x / m; S.ky = -y / m; }
  }
  if (S.n) {
    let o = 3 * (S.n - 1), x = p.x - P[o], y = p.y - P[o + 1], d2 = x * x + y * y;
    while (S.n > 1) {
      const a = p.x - P[o - 3], b = p.y - P[o - 2], c = P[o] - P[o - 3], d = P[o + 1] - P[o - 2]; if (a * a + b * b >= c * c + d * d) break;
      S.n--; o -= 3; x = a; y = b; d2 = a * a + b * b;
    }
    if (d2 < KROK * KROK) return;
    if (d2 > SKOK * SKOK) S.n = 0;
  }
  if (!S.n && !S.zawrot) { S.kx = dx; S.ky = dy; }
  if (S.n === ILE) { P.copyWithin(0, 3 * ILE / 4); S.n -= ILE / 4; S.kx = P[3] - P[0]; S.ky = P[4] - P[1]; const l = Math.sqrt(S.kx * S.kx + S.ky * S.ky) || 1; S.kx /= l; S.ky /= l; }
  const o = 3 * S.n++; P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z;
}

const _m = { x: 0, y: 0, z: 0, kx: 1, ky: 0 };
/** Miejsce `d` j. za graczem, liczone po śladzie → `_m` z kierunkiem lotu; przed początkiem śladu i przed dziobem (d < 0) po prostej. Kierunku nie bierze z krótkiego kawałka przy graczu. */
function naSladzie(S, p, d) {
  let x = p.x, y = p.y, z = p.z;
  for (let o = 3 * (S.n - 1); o >= 0; o -= 3) {
    const dx = x - S.P[o], dy = y - S.P[o + 1], l = Math.sqrt(dx * dx + dy * dy);
    if (l > PEWNY && d <= l) { const t = d / l; _m.x = x - dx * t; _m.y = y - dy * t; _m.z = z + (S.P[o + 2] - z) * Math.max(t, 0); _m.kx = dx / l; _m.ky = dy / l; return; }
    d -= l; x = S.P[o]; y = S.P[o + 1]; z = S.P[o + 2];
  }
  _m.x = x - S.kx * d; _m.y = y - S.ky * d; _m.z = z; _m.kx = S.kx; _m.ky = S.ky;
}
/** Długość śladu od gracza do jego początku. */
function dlugoscSladu(S, p) { let s = 0, x = p.x, y = p.y; for (let o = 3 * (S.n - 1); o >= 0; o -= 3) { const a = x - S.P[o], b = y - S.P[o + 1]; s += Math.sqrt(a * a + b * b); x = S.P[o]; y = S.P[o + 1]; } return s; }
/** Ile za graczem, licząc po śladzie, leży jego punkt najbliższy (x, y). */
function odGracza(S, p, x, y) {
  let ax = p.x, ay = p.y, s = 0, naj = Infinity, wynik = 0;
  for (let o = 3 * (S.n - 1); o >= 0; o -= 3) {
    const ux = S.P[o] - ax, uy = S.P[o + 1] - ay, l = Math.sqrt(ux * ux + uy * uy);
    if (l > 1) { let t = ((x - ax) * ux + (y - ay) * uy) / (l * l); t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = ax + ux * t - x, dy = ay + uy * t - y, d2 = dx * dx + dy * dy; if (d2 < naj) { naj = d2; wynik = s + l * t; } }
    s += l; ax = S.P[o]; ay = S.P[o + 1];
  }
  const t = -(x - ax) * S.kx - (y - ay) * S.ky; if (t > 0) { const dx = ax - S.kx * t - x, dy = ay - S.ky * t - y; if (dx * dx + dy * dy < naj) wynik = s + t; }
  return wynik;
}

const dlugosc = (ok) => ok.d.obrys.x1 - ok.d.obrys.x0, szerokosc = (ok) => ok.d.obrys.y1 - ok.d.obrys.y0;
const eskorta = (ok) => !!ok.ai?.eskorta && ok.dzialajacy;
/** Gdzie okręt `p` jest względem gracza → `_g`: s — ile za nim po śladzie (przed dziobem ujemne), bok — od osi śladu w lewo, odl2 — kwadrat odległości od śladu. */
const _g = { s: 0, bok: 0, odl2: 0 };
function gdzie(S, g, p) {
  naSladzie(S, g, 0); const x = p.x - g.x, y = p.y - g.y, przod = _m.kx * x + _m.ky * y;
  if (przod > 0) { _g.s = -przod; _g.bok = _m.kx * y - _m.ky * x; _g.odl2 = x * x + y * y; return _g; }
  _g.s = odGracza(S, g, p.x, p.y); naSladzie(S, g, _g.s); const dx = p.x - _m.x, dy = p.y - _m.y; _g.bok = _m.kx * dy - _m.ky * dx; _g.odl2 = dx * dx + dy * dy; return _g;
}

/**
 * Miejsca w kolumnie dla okrętów, które ich jeszcze nie mają: dwa rzędy, każdy okręt po tej stronie, po której leci, i w tej samej kolejności, więc nikt
 * nikogo nie wyprzedza. `pas` — jak daleko od osi okręt przepuszcza gracza i gotową część kolumny, `za` — następny w rzędzie, który ustępuje przed nim,
 * `przed` — poprzedni, w którego nie wjeżdża.
 */
function ustaw(sc, S, g) {
  const L = [], G = sc.gracz; if (!sc.okrety.some((o) => eskorta(o) && o.ai.kolumna)) S.koniec = S.szer = 0;
  for (const o of sc.okrety) if (eskorta(o)) {
    if (!o.ai.kolumna) { const q = gdzie(S, g.pos, o.model.bodies[0].pos); L.push({ o, s: q.s, bok: q.bok || (o.id & 1 ? 1 : -1) }); }
    S.szer = Math.max(S.szer, szerokosc(o));
  }
  L.sort((a, b) => a.s - b.s || a.o.id - b.o.id); if (!S.koniec) { S.lewy = S.prawy = S.koniec = dlugosc(G) / 2 + PRZERWA; S.ileL = S.ileP = 0; }
  const ostatni = [null, null], obok = Math.max(szerokosc(G) / 2, OD_OSI + S.szer) + PRZERWA / 2;
  for (const { o, bok } of L) {
    const l = bok > 0 ? 1 : 0, k = l ? 1 : -1, m = dlugosc(o), w = szerokosc(o) / 2, od = l ? S.lewy : S.prawy; if (l) S.lewy += m + PRZERWA; else S.prawy += m + PRZERWA;
    o.ai.kolumna = { d: od + m / 2, bok: k * (OD_OSI + w), pas: k * Math.max(obok + w, Math.min(PAS - w, Math.abs(bok))), za: null, przed: ostatni[l], nr: (ostatni[l]?.ai.kolumna.nr ?? (l ? S.ileL : S.ileP)) + 1 };
    if (ostatni[l]) ostatni[l].ai.kolumna.za = o; ostatni[l] = o; if (l) S.ileL++; else S.ileP++;
  }
}

/** Najbliższy okręt tego samego rzędu, który leci w kolumnie (nie walczy): `za` albo `przed`. */
function sasiad(K, co) { let o = K[co]; while (o && !(eskorta(o) && o.ai.wSzyku)) o = o.ai?.kolumna?.[co]; return o || null; }

/** Zamiar lotu w ringu: miejsce w kolumnie na śladzie gracza → `Z`. false — ani gracz, ani okręt nie są w płycie ringu. */
export function wKolumnie(sc, ok, Z, przybycie, dopalacz) {
  const k = plyta(sc), S = sc.sladGracza; if (!k || !S?.n) return false;
  const G = sc.gracz, g = G.model.bodies[0], b = ok.model.bodies[0]; if (!ok.ai.kolumna && !wPlycie(k, g.pos) && !wPlycie(k, b.pos)) return false;
  if (!ok.ai.kolumna) { if (!S.koniec && !S.zawrot && g.vel.x * g.vel.x + g.vel.y * g.vel.y < RUSZA * RUSZA) return true; ustaw(sc, S, g); }      // gracz stoi: okręty stoją tam, gdzie przyleciały
  const K = ok.ai.kolumna, sp = ok.ai.lot?.spec, m = dlugosc(ok), w = szerokosc(ok) / 2, { s, bok: obok, odl2 } = gdzie(S, g.pos, b.pos), kx = _m.kx, ky = _m.ky;
  if (odl2 > ZGUBIONY * ZGUBIONY) return wPlycie(k, b.pos);      // gracz skoczył daleko: okręt w ringu stoi, zamiast lecieć do niego przez ściany
  // Ślad jeszcze nie sięga miejsca okrętu: czeka w swoim pasie, aż gracz przeleci. Miejsca poza śladem nie ma, bo nie wiadomo, czy nie stoi tam ściana.
  const D = K.d + K.nr * ROZCIAGA * Math.sqrt(g.vel.x * g.vel.x + g.vel.y * g.vel.y);
  if (D > dlugoscSladu(S, g.pos)) {
    const dal = s < 0 ? Math.max(Math.abs(K.pas), Math.abs(obok)) * Math.sign(K.pas) - obok : 0, v = Math.max(0, b.vel.x * kx + b.vel.y * ky - ZWALNIA);
    Z.px = b.pos.x - ky * dal; Z.py = b.pos.y + kx * dal; Z.mvx = kx * v; Z.mvy = ky * v; Z.face = Math.atan2(ky, kx); Z.wychyl = WYCHYL; Z.przybycie = przybycie;
    return true;
  }
  const za = sasiad(K, 'za'), przed = sasiad(K, 'przed'); let cel = D;
  if (za) cel = Math.min(cel, gdzie(S, g.pos, za.model.bodies[0].pos).s - (m + dlugosc(za) + PRZERWA) / 2);
  // przed dziobem gracza najpierw schodzi mu z drogi, dopiero potem go przepuszcza
  if (s < 0 && Math.abs(obok) < szerokosc(G) / 2 + w + PRZERWA / 3) cel = Math.min(cel, -(dlugosc(G) + m) / 2 - 2 * PRZERWA);
  // miejsce jedzie po śladzie tak szybko, jak gracz posuwa się wzdłuż niego (cofający się gracz cofa kolumnę)
  naSladzie(S, g.pos, 0); let v = g.vel.x * _m.kx + g.vel.y * _m.ky; const brak = D - s;
  if (przed) {
    const q = przed.model.bodies[0], stop = gdzie(S, g.pos, q.pos).s + (m + dlugosc(przed) + PRZERWA) / 2;
    if (stop > cel) { cel = stop; v = Math.min(v, Math.max(0, q.vel.x * _m.kx + q.vel.y * _m.ky)); }
  }
  const tu = Math.max(s - NAPRZOD, Math.min(s + WSTECZ, cel)); naSladzie(S, g.pos, tu);
  const bok = K.pas + (K.bok - K.pas) * Math.max(0, Math.min(1, 1 - brak / ZEJSCIE));
  Z.px = _m.x - _m.ky * bok; Z.py = _m.y + _m.kx * bok; Z.zc = _m.z; Z.przybycie = przybycie;
  // w łuk wchodzi wcześniej o tyle, ile trwa skręcenie prędkości ciągiem bocznym: inaczej ciężki okręt wynosi o pół kilometra na zewnątrz
  const bokA = sp ? sp.strafeAccel + 0.25 * sp.accel : 300; naSladzie(S, g.pos, tu - v * Math.min(WYPRZEDZA, 0.3 * Math.abs(v) / bokA)); Z.mvx = _m.kx * v; Z.mvy = _m.ky * v;
  const prosto = kx * _m.kx + ky * _m.ky > 0.995; Z.face = Math.atan2(_m.ky, _m.kx) + (v < -60 ? Math.PI : 0); Z.wychyl = prosto ? WYCHYL : Infinity;
  Z.dopalacz = prosto && (-brak > dopalacz || v > 0.9 * (ok.ai.lot?.spec.maxSpeed || 500));
  // przed łukiem śladu tyle prędkości, ile okręt utrzyma swoim ciągiem bocznym
  if (sp && s > 0) {
    let ax = kx, ay = ky;
    for (let n = 1; n <= 4; n++) {
      naSladzie(S, g.pos, s - n * LUK);
      const skret = Math.atan2(ax * _m.ky - ay * _m.kx, ax * _m.kx + ay * _m.ky), kat = Math.abs(skret);
      ax = _m.kx; ay = _m.ky;
      if (kat > 0.02) {
        // Wewnętrzny rząd ma ciaśniejszy łuk. Przy prędkości z osi drogi wynosiło pancernik na sąsiada.
        // Przy nawrocie ślad jest za ciasny dla dwóch rzędów, więc poprawka sięga najwyżej połowy promienia.
        const r = LUK / kat, promien = r - Math.min(0.5 * r, Math.max(0, Math.sign(skret) * K.bok));
        Z.limit = Math.min(Z.limit, Math.sqrt(W_LUKU * bokA * promien + sp.decel * (n - 1) * LUK));
      }
      if (s < n * LUK) break;
    }
  }
  return true;
}
