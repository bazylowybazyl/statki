// WIELKA KOLEJKA: co i w której postaci rysować w tej klatce (czyste: bez three i DOM). Trasa i rozkład: `src/game/miastoB/kolejka.js`.
//
// Belka to odcinki ok. 120 m w jednej partii. Każdy ma w tabeli `tor` 25 punktów osi z ramą, w metrach od swojego środka, więc float32 trzyma ułamki
// milimetra, a sąsiednie odcinki kończą się w tym samym punkcie. Wagon ma ramę w `wagony`, człowiek stoi w układzie wagonu na numerze miejsca.
// Rysunki idą rekordami drawIndexedIndirect (para model i poziom), wszystkie jednym wywołaniem three, jak w `zestaw.js`.
import { RAMA, utworzRameToru } from '../../game/miastoB/kolejka.js';

/** Części odcinka w tabeli toru, liczb na punkt, na odcinek, na wagon. */
export const CZESCI = 24, NA_PUNKT = 8, NA_ODCINEK = 8, NA_WAGON = 20, REKORD = 5;
/** Progi [m od oka przy 1080 wierszach i 50°]: poziomy belki i wagonu, ludzie pojedynczo (pełny, średni, daleki), piana, smuga. */
export const PROGI = Object.freeze({ belka: [2000, 10000], wagon: [900, 4600], ludzie: [13, 50, 300], piana: 9000, smuga: 26000, koniec: 90000 });
/** Rodzaj rzeczy na liście (bity 20–22): od niego zależy, skąd shader bierze ramę. */
export const RZECZ = Object.freeze({ belka: 0, wagon: 1, czlowiek: 2 });
export const BITY_MIEJSCA = 12, BITY_RZECZY = 20, SLAD = 1900;
const { sqrt, floor, min, max, abs, sin, cos, tan } = Math;
const los = (a, b) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s); };

/** Kierunek jednostkowy z `Q[i … i + 2]` → dwie liczby (ośmiościan) w `T[o]`. */
export function oktaedr(Q, i, T, o) {
  const x = Q[i], y = Q[i + 1], z = Q[i + 2], d = 1 / (abs(x) + abs(y) + abs(z)), a = x * d, b = y * d;
  if (z < 0) { T[o] = (1 - abs(b)) * (a >= 0 ? 1 : -1); T[o + 1] = (1 - abs(a)) * (b >= 0 ? 1 : -1); } else { T[o] = a; T[o + 1] = b; }
}

/** `K` — `utworzKolejke`, `uklad` — `utworzUkladB`, `modele` — `kolejka.json`: modele. */
export function utworzListyKolejki(K, uklad, modele) {
  // ── Wzory: para (model, poziom) ──
  const wzory = [], nrWzoru = {};
  for (const [id, poziomy] of Object.entries(modele)) { nrWzoru[id] = wzory.length; for (const [p, g] of poziomy.entries()) wzory.push({ id, poziom: p, ...g }); }
  const W = wzory.length, wz = (id, p) => nrWzoru[id] + min(p, modele[id].length - 1), rekordy = new Uint32Array(W * REKORD), pudla = new Float32Array(W * 8);
  wzory.forEach((g, i) => { rekordy.set([g.ile, 0, g.od, g.baza, 0], i * REKORD); pudla.set([...g.pudlo.slice(0, 3), 0, g.pudlo[3] - g.pudlo[0], g.pudlo[4] - g.pudlo[1], g.pudlo[5] - g.pudlo[2], 0], i * 8); });
  const WB = [[0, 1, 2].map((p) => wz('belka', p)), [0, 1, 2].map((p) => wz('belka_naped', p))], WW = ['dziob', 'srodek', 'koniec'].map((r) => [0, 1, 2].map((p) => wz('wagon_' + r, p))), WT = wz('tlum', 0), WF = [wz('fotel', 0), wz('fotel', 1)];
  const ODMIAN = Object.keys(modele).filter((k) => k.startsWith('pasazer_')).length, WP = Array.from({ length: ODMIAN }, (_, i) => [0, 1, 2].map((p) => wz(`pasazer_${String(i).padStart(2, '0')}`, p))), WS = wz('slad', 0), WX = wz('pioropusz', 0);

  const naRame = utworzRameToru(uklad);
  // ── Odcinki belki: iglice rozjazdu (tabela zmienia się co klatkę), cztery tory dworca, reszta trasy bez głębi tunelu ──
  const { L } = K, lista = [], dodaj = (a, b, ile, tor) => { for (let i = 0; i < ile; i++) lista.push({ s0: a + (b - a) * i / ile, s1: a + (b - a) * (i + 1) / ile, tor }); };
  dodaj(K.rozjazdOd, K.peronyOd, 3, -2); dodaj(K.peronyDo, K.rozjazdDo, 2, -2); const IGLIC = lista.length;
  for (let t = 0; t < 4; t++) dodaj(K.peronyOd, K.peronyDo, 6, t);
  const TORY = lista.length, a = K.rozjazdDo, b = K.rozjazdOd + L, ile = Math.round((b - a) / 120), dl = (b - a) / ile, nrGlowny = new Int32Array(ile).fill(-1), [t0, t1] = K.tunel;
  for (let i = 0; i < ile; i++) { const s0 = a + dl * i, s1 = s0 + dl; if (s0 > t0 + 880 && s1 < t1 - 920) continue; nrGlowny[i] = lista.length; lista.push({ s0, s1, tor: -1 }); }
  const N = lista.length, tor = new Float32Array(N * (CZESCI + 1) * NA_PUNKT), odcinki = new Float32Array(N * NA_ODCINEK), srodki = new Float64Array(N * 3), wTunelu = new Uint8Array(N), naped = new Uint8Array(N), slady = new Float32Array(N * 4), q = new Float64Array(RAMA.ILE);

  const nS = K.skladow, nW = K.wagonow, S = new Float64Array(nS), J = new Uint8Array(nS), V = new Float32Array(nS);      // droga, tor dworca i prędkość składów
  /** Punkty osi odcinka `i` względem jego środka; iglica idzie za składami. */
  function wpiszOdcinek(i) {
    const o = lista[i], C = srodki, k = i * 3;
    for (let j = 0; j <= CZESCI; j++) {
      q[0] = o.s0 + (o.s1 - o.s0) * j / CZESCI; if (o.tor === -2) K.ramkaIglicy(q, S, J); else K.ramkaToru(q, o.tor); naRame(q);
      const p = (i * (CZESCI + 1) + j) * NA_PUNKT; tor[p] = q[0] - C[k]; tor[p + 1] = q[1] - C[k + 1]; tor[p + 2] = q[2] - C[k + 2]; tor[p + 3] = o.tor < 0 && o.tor !== -2 ? K.sierp(o.s0 + (o.s1 - o.s0) * j / CZESCI) : 0; oktaedr(q, 9, tor, p + 4); oktaedr(q, 3, tor, p + 6);
    }
  }
  for (let i = 0; i < N; i++) {
    const o = lista[i], m = (o.s0 + o.s1) / 2; K.ramka(m, q, o.tor === -2 ? -1 : o.tor); naRame(q); for (let k = 0; k < 3; k++) srodki[i * 3 + k] = Math.fround(q[k]);
    naped[i] = o.tor !== -1 || K.naped(m); wTunelu[i] = o.s0 > t0 + 60 && o.s1 < t1 - 40 ? 1 : 0; odcinki.set([srodki[i * 3], srodki[i * 3 + 1], srodki[i * 3 + 2], i * (CZESCI + 1), o.s1 - o.s0, naped[i], los(i, 3), wTunelu[i]], i * NA_ODCINEK);
    if (o.tor !== -2) wpiszOdcinek(i);
  }

  // Kto siedzi na którym miejscu: numer sylwetki albo 255 (puste, co dwudzieste). Sąsiedzi są różni: numer idzie krokiem względnie pierwszym z liczbą sylwetek.
  const RZ = K.opis.miejsca.rzedy, KOL = K.opis.miejsca.kolumny, MIEJSC = RZ.length * KOL.length, obsada = new Uint8Array(nS * nW * MIEJSC);
  for (let nr = 0; nr < nS * nW; nr++) for (let i = 0; i < RZ.length; i++) for (let j = 0; j < KOL.length; j++) obsada[nr * MIEJSC + i * 16 + j] = los(nr * 1.7, i * 16 + j) < .05 ? 255 : (j * 5 + i * 3 + floor(los(nr, i) * ODMIAN)) % ODMIAN;

  // ── Stan klatki ──
  const wagony = new Float32Array(nS * nW * NA_WAGON), ramy = new Float64Array(nS * nW * RAMA.ILE), jestSklad = new Uint8Array(nS), POJ = 1 << 15, tw = new Uint8Array(POJ), tx = new Uint32Array(POJ), licz = new Uint32Array(W), odW = new Uint32Array(W), wpis = new Uint32Array(POJ * 2);
  if (W > 255) throw new Error('kolejka: za dużo wzorów na bajt');
  const wynik = { rekordy, pudla, wzory, tor, odcinki, slady, wagony, lista: wpis, ile: 0, bryly: new Int32Array(W), ileBryl: 0, swiatla: new Int32Array(2), ileSwiatel: 0, trojkaty: 0, ludzi: 0, skladow: 0, odcinkow: N, iglic: IGLIC, brak: 0, zmianaTabeli: false, S, J, ramy, jestSklad, V };
  const bryly = [], swiatla = []; for (let i = 0; i < W; i++) (i === WS || i === WX ? swiatla : bryly).push(i);
  let n = 0; const wstaw = (w, x) => { if (n >= POJ) { wynik.brak++; return; } tw[n] = w; tx[n++] = x >>> 0; licz[w]++; };

  const polSkladu = K.opis.dl / 2;
  /** Odcinek `i` za ogonem składu `k`: dwa najbliższe ogony z przodu. */
  function wlozSlad(i, k) {
    const moc = min(1, V[k] / 60); let d = S[k] - polSkladu - lista[i].s0; d -= floor(d / L) * L; if (d > SLAD * 1.35) return; const o = i * 4;
    if (d < slady[o]) { slady[o + 2] = slady[o]; slady[o + 3] = slady[o + 1]; slady[o] = d; slady[o + 1] = moc; } else if (d < slady[o + 2]) { slady[o + 2] = d; slady[o + 3] = moc; }
  }
  function sladySkladow() {
    for (let i = 0; i < N * 4; i += 4) { slady[i] = 1e9; slady[i + 1] = 0; slady[i + 2] = 1e9; slady[i + 3] = 0; }
    for (let k = 0; k < nS; k++) {
      for (let i = 0; i < IGLIC; i++) wlozSlad(i, k); for (let i = 0; i < 6; i++) wlozSlad(IGLIC + J[k] * 6 + i, k);
      let c = S[k] - polSkladu - a; c -= floor(c / L) * L; const j = floor(min(c, b - a - .01) / dl); for (let i = j; i >= 0 && i > j - 23; i--) if (nrGlowny[i] >= 0) wlozSlad(nrGlowny[i], k);
      if (c < SLAD * 1.35) for (let i = ile - 1; i > ile - 24; i--) if (nrGlowny[i] >= 0) wlozSlad(nrGlowny[i], k);
    }
  }

  function wpiszSklad(k) {
    for (let i = 0; i < nW; i++) {
      const o = (k * nW + i) * RAMA.ILE; q[0] = S[k] + ((nW - 1) / 2 - i) * K.podzialka; K.ramkaToru(q, J[k]); naRame(q); for (let j = 0; j < 12; j++) ramy[o + j] = q[j];
    }
    const pol = K.podzialka / 2;
    for (let i = 0; i < nW; i++) {
      const o = (k * nW + i) * RAMA.ILE, p = (k * nW + i) * NA_WAGON, R = ramy; for (let j = 0; j < 3; j++) { wagony[p + j] = R[o + j]; wagony[p + 4 + j] = R[o + 3 + j]; wagony[p + 8 + j] = R[o + 9 + j]; } wagony[p + 3] = 0; wagony[p + 7] = k * nW + i; wagony[p + 11] = V[k];
      // przegub: środek między końcami sąsiednich wagonów, w osiach tego wagonu
      for (let e = 0; e < 2; e++) {
        const m = e ? i + 1 : i - 1, c = p + 12 + e * 4; if (m < 0 || m >= nW) { wagony[c] = wagony[c + 1] = wagony[c + 2] = 0; continue; } const u = (k * nW + m) * RAMA.ILE, z = e ? -1 : 1; let dx = 0, dy = 0, dz = 0;
        for (let j = 0; j < 3; j++) { const d = ((R[u + j] - R[u + 3 + j] * pol * z - R[u + 9 + j] * 7) - (R[o + j] + R[o + 3 + j] * pol * z - R[o + 9 + j] * 7)) / 2; dx += d * R[o + 3 + j]; dy += d * R[o + 6 + j]; dz += d * R[o + 9 + j]; }
        wagony[c] = dx; wagony[c + 1] = dy; wagony[c + 2] = dz;
      }
    }
  }

  // Kadr tej klatki w tablicy: liczba zwracana z funkcji albo zapisana w zmiennej domknięcia to w V8 nowy obiekt, a tu idzie tysiąc na klatkę.
  // 0–2 oko, 3–5 kierunek, 6 i 7 cosinus i sinus stożka, 8 skala progów, 9 odległość z ostatniego `widac`
  const C = new Float64Array(10);
  /** Czy kula o środku w `T[o … o + 2]` i promieniu `r` [całe metry] wchodzi w stożek kadru; jej odległość od oka zostaje w `C[9]`. */
  function widac(T, o, r) { const x = T[o] - C[0], y = T[o + 1] - C[1], z = T[o + 2] - C[2], d2 = x * x + y * y + z * z, d = sqrt(d2); C[9] = d; if (d < r) return true; const w = x * C[3] + y * C[4] + z * C[5], p = sqrt(max(0, d2 - w * w)); return !(p * C[6] - w * C[7] > r || w < -r); }

  /**
   * Lista na tę klatkę. `oko` { x, y, z } w ramie miasta, `czas` [s] bez zawijania, `widok` { przod, fov, aspect, wiersze }.
   * Zwraca `wynik`: `rekordy` i `lista` gotowe do wysyłki, `bryly` (`ileBryl`) i `swiatla` (`ileSwiatel`) — numery niepustych rekordów.
   */
  function klatka(oko, czas, widok) {
    K.drogi(czas, S); K.tory(czas, J); K.predkosci(S, V);
    n = 0; licz.fill(0); wynik.brak = 0; wynik.ludzi = 0; wynik.skladow = 0; wynik.trojkaty = 0; C[0] = oko.x; C[1] = oko.y; C[2] = oko.z; for (let k = 0; k < 3; k++) C[3 + k] = widok.przod[k];
    const tf = tan(widok.fov * Math.PI / 360), kat = Math.atan(tf * sqrt(1 + widok.aspect * widok.aspect)) + .02, sk = min(1600, max(900, widok.wiersze || 1080)) / 1080 * .46631 / tf; C[6] = cos(kat); C[7] = sin(kat); C[8] = sk;
    const b0 = PROGI.belka[0], b1 = PROGI.belka[1], w0 = PROGI.wagon[0], w1 = PROGI.wagon[1], l2 = PROGI.ludzie[2];

    wynik.zmianaTabeli = widac(srodki, 0, 900); if (wynik.zmianaTabeli) for (let i = 0; i < IGLIC; i++) wpiszOdcinek(i);
    sladySkladow();
    for (let i = 0; i < N; i++) {
      if (!widac(srodki, i * 3, 78)) continue; const o = max(0, C[9] - 60) / sk; if (o > PROGI.koniec) continue;
      wstaw(WB[naped[i]][o < b0 ? 0 : o < b1 ? 1 : 2], i); if (o < PROGI.smuga && slady[i * 4] < SLAD * 1.3 && slady[i * 4 + 1] > .05) wstaw(WS, i);
    }
    for (let k = 0; k < nS; k++) {
      jestSklad[k] = 0; if (S[k] > t0 + 1000 && S[k] < t1 - 1050) continue;
      q[0] = S[k]; K.ramkaToru(q, J[k]); naRame(q); if (!widac(q, 0, 165)) continue;
      const h = q[2] + 419 - 36; wpiszSklad(k); jestSklad[k] = 1; wynik.skladow++;
      for (let i = 0; i < nW; i++) {
        const nr = k * nW + i, r = nr * RAMA.ILE; if (!widac(ramy, r, i ? 21 : 30)) continue;
        const o = max(0, C[9] - 13) / sk, x = nr | RZECZ.wagon << BITY_RZECZY; wstaw(WW[i === 0 ? 0 : i === nW - 1 ? 2 : 1][o < w0 ? 0 : o < w1 ? 1 : 2], x); if (o >= w0) continue;
        if (o > l2) { wstaw(WT, x); continue; }
        ludzie(nr, r);
      }
      // lądowanie na wodzie: stępka pod lustrem laguny, a skład jeszcze pędzi
      const zan = 14 - h; if (zan > 0 && zan < 40 && !K.wTunelu(S[k]) && V[k] > 24 && widac(q, 0, 260) && C[9] / sk < PROGI.piana) { const m = min(1, zan / 7) * min(1, (V[k] - 24) / 55); wagony[(k * nW) * NA_WAGON + 3] = m; wstaw(WX, k * nW | RZECZ.wagon << BITY_RZECZY); }
    }
    // ── Rekordy: egzemplarze każdego wzoru w jednym kawałku listy ──
    let od = 0, suma = 0, nB = 0, nL = 0; for (let w = 0; w < W; w++) { odW[w] = od; rekordy[w * REKORD + 1] = licz[w]; rekordy[w * REKORD + 4] = od; od += licz[w]; suma += licz[w] * wzory[w].ile; } wynik.trojkaty = suma / 3;
    for (let i = 0; i < bryly.length; i++) if (licz[bryly[i]]) wynik.bryly[nB++] = bryly[i]; for (let i = 0; i < swiatla.length; i++) if (licz[swiatla[i]]) wynik.swiatla[nL++] = swiatla[i]; wynik.ileBryl = nB; wynik.ileSwiatel = nL;
    for (let i = 0; i < n; i++) { const w = tw[i], o = odW[w]++; wpis[o * 2] = tx[i]; wpis[o * 2 + 1] = w; }
    wynik.ile = n; return wynik;
  }

  function ludzie(nr, r) {
    const l0 = PROGI.ludzie[0], l1 = PROGI.ludzie[1], R = ramy, sk = C[8], ex = C[0] - R[r], ey = C[1] - R[r + 1], ez = C[2] - R[r + 2], X = ex * R[r + 3] + ey * R[r + 4] + ez * R[r + 5], Y = ex * R[r + 6] + ey * R[r + 7] + ez * R[r + 8], Z = ex * R[r + 9] + ey * R[r + 10] + ez * R[r + 11] + .9;
    for (let i = 0; i < RZ.length; i++) for (let j = 0; j < KOL.length; j++) {
      const dx = X - RZ[i], dy = Y - KOL[j], d = sqrt(dx * dx + dy * dy + Z * Z) / sk, m = i * 16 + j, x = nr | m << BITY_MIEJSCA | RZECZ.czlowiek << BITY_RZECZY, p = d < l0 ? 0 : d < l1 ? 1 : 2, kto = obsada[nr * MIEJSC + m], pusty = kto === 255;
      if (p < 2 || pusty) wstaw(WF[p ? 1 : 0], x); if (pusty) continue;
      wstaw(WP[kto][p], x); wynik.ludzi++;
    }
  }
  return { wynik, klatka, srodki, listaOdcinkow: lista, nrGlowny, WZ: { WB, WW, WT, WF, WP, WS, WX }, wTunelu, naped };
}
