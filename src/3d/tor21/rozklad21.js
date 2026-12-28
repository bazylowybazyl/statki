// TOR SZYBKIEGO RUCHU: co stoi na torze i w której postaci (czyste, bez three). Co klatkę powstają listy egzemplarzy: przęsła,
// rampa, platformy, statki i światło cewek. Duże liczby zostają tutaj w double, na kartę idą metry od początku przy oku.
//
// POZIOMY. Próg jest odległością PIKSELA od oka, nie środka przęsła: w pasie progu (± `pas`) przęsło stoi w obu listach, a karta
// dzieli piksele szumem według ich własnej odległości. Granica poziomów stoi więc w kadrze w jednym miejscu także przy 30 km/s
// i nic nie wyskakuje, gdy zmienia się lista. Listy „P” mają materiał z odrzucaniem pikseli, pozostałe nie płacą za niego.
// CZOŁA MIAST (`opis.czola`) to po kilka wielkich części w osiach krawędzi. Mają własne siatki na każdy poziom, bo w puli każdy egzemplarz
// płaci za największą część, i własne, dalsze progi.
//   0 pełny → 1 średni → 2 daleki → wstęga (przęsło wyciągnięte z przekroju; od miejsca, w którym całe przęsło ma na ekranie ~1 px)
import { KLAPA_KOLEJKI, MOST_POWROTU, POLA_RUCHU, PRZESLO_BRAMY, S_OBWODU, S_POWROTU, STATKI_TORU, STATKI_WIELKIE, USTEPOWANIE, Z_TORU } from '../../game/tor21/trasa21.js';
import { WARSTW } from './geometria21.js';
import { DROGA_MOSTU_A, DROGA_OBWODU, MIEJSCE_GRACZA, miejsceNaLuku, utworzLuk, wygnijPunkt } from './luk21.js';
import { PROGI_SIECI, STREFA, utworzSiecToru } from './siecToru21.js';
import { DROGA_LADU, utworzSzynyLadu } from './szynyLadu.js';
import { POD_PRAD, PROGI_TORU, RODZAJ, TRYB } from '../../game/tor21/stale21.js';
export { PRZESLO_BRAMY, Z_TORU };
// jedne drzwi: stałe egzemplarza i progi bierze stąd reszta obrazu
export * from '../../game/tor21/stale21.js';

/** Liczb na egzemplarz: x y z kurs | sEgz pochylenie progBliski progDaleki | od ile warstwaCienia xWPrzesle | skala tryb bok rodzaj. */
export const POLA = 16;
/** Wzór o okresie `okres` [m] miga albo pozornie się cofa, gdy klatka 1/60 s przejeżdża ponad jego połowę (reguła `rozmycie-ruchu`). */
export function wygaszenie(v, okres) { const t = Math.min(1, Math.max(0, (v / 60 / okres - .5) / .5)); return t * t * (3 - 2 * t); }
const NIC = 1e9;
const REFLEKTOR = [1, .95, .86], TYLNE = [1, .12, .055], BURSZTYN = [1, .52, .06], TURKUS = [.08, .74, 1];
/** Najwięcej lamp statków w kadrze: rysuje je `swiatlaRuchu.js`. */
export const LAMP_NAJWIECEJ = 1000;
/** W tunelu i przez jego portal widać oś aż tam, gdzie łuk ringu chowa ją za ścianą. Bliżej ucięty tunel miał na końcu czarną dziurę. */
const ZASIEG_TUNELU = 215000;
/** [m] szyny za zjazdem pustych platform, już pod dnem kanału: platforma znika na niej poza wzrokiem (`PLATFORMA_TORU.znika`). */
const POD_MIASTEM = 9000;
/** Tyle tunelu przed portalem Klifu widać z niego odkryty tor [m]. */
const PRZED_KLIFEM = 90000;
/** Dno kanału nad tunelem i spód wnętrza tunelu [m]: oko powyżej dna widzi to, co pod nim, tylko przez otwory. */
const DNO_KANALU = -2740, SPOD_TUNELU = -4300;
/** Rampa stoi w kanale na 2,7 km wysoko: dopiero z tak daleka ma na ekranie ok. dwóch pikseli i rozpływa się. */
const ZASIEG_RAMPY = 1.5e6;

export function lista(ile) { return { d: new Float32Array(ile * POLA), ile: 0, max: ile, brak: 0 }; }

/**
 * `czesci` — id → { rodzaj, modul, pudlo, dlugosc }, `opis` — tor21.json, `swiatla` — id → nr zestawu linii (tunel),
 * `warstwy` — klucz otoczenia (`kluczPrzesla`) → warstwa mapy cienia, `platforma` — część pod okrętem gracza. Z trasą z siecią (`trasa.siec`) dochodzi kolej w mieście A (`siecToru21.js`).
 */
export function utworzRozklad({ trasa, opis, czesci, swiatla = {}, warstwy = {}, platforma = 'platforma-atlas' }) {
  const { o } = trasa, K = o.krok, N0 = opis.pierwsze ?? 0, N1 = opis.koniec, sTunelu = trasa.sB, stosunek = (trasa.sKorony - trasa.sRampy) / opis.rampa.dlugosc;
  const lad = trasa.siec?.lad;
  const L = { pelne: new Map(), pelneP: new Map(), szklo: new Map(), ekrany: new Map(), sredni: lista(lad ? 1200 : trasa.siec ? 760 : 480), sredniP: lista(480), daleki: lista(lad ? 6000 : trasa.siec ? 4000 : 2600), dalekiP: lista(lad ? 1600 : trasa.siec ? 1200 : 900), wstega: lista(1700), swiatlo: lista(trasa.siec ? 2700 : trasa.obwod ? 2200 : 1100), drzewa: lista(260), czola: new Map(), lustra: new Map() };
  const rytmiczne = []; for (const c of czesci.values()) { c.wygas = 0; if (c.rytm?.sila > .4) rytmiczne.push(c); }
  for (const [id, c] of czesci) {
    // Przy rondzie w zasięgu oka są jednocześnie oba łączniki, główny i całe koło.
    if (lad && (id === 'wiraz-szyna' || id === 'wiraz-kil')) c.ile0 = 220;
    // części, które stoją pojedynczo (hale komór, windy, portale), mają jedną listę na materiale z progiem: połowa rysunków
    L.pelneP.set(id, c.pelneP = lista(c.ile0 ?? 12)); if (c.jeden) c.pelne = c.pelneP; else L.pelne.set(id, c.pelne = lista(c.ile0 ?? 12)); if (c.szklo) L.szklo.set(id, c.lSzklo = lista(40)); if (c.ekrany) { const wzor = c.wzorEkranow ?? id; if (!L.ekrany.has(wzor)) L.ekrany.set(wzor, lista(c.wzorEkranow ? 160 : 40)); c.lEkrany = L.ekrany.get(wzor); } }
  for (const [id, c] of czesci) if (c.odbicie) { const l = lista(c.ile0 ?? 12); L.lustra.set(id, c.lustro = { pelne: l, pelneP: l }); }
  for (const [id, c] of czesci) if (c.rodzaj === 'czolo') { L.czola.set(id, c.lCzola = { srednie: lista(1), dalekie: lista(1) }); }
  const wszystkie = [L.sredni, L.sredniP, L.daleki, L.dalekiP, L.wstega, L.swiatlo, L.drzewa, ...L.pelne.values(), ...L.pelneP.values(), ...L.szklo.values(), ...L.ekrany.values(), ...[...L.czola.values()].flatMap((q) => [q.srednie, q.dalekie]), ...[...L.lustra.values()].map((q) => q.pelneP)];

  // Przęsła: otoczenie bez zmian przez całą grę, więc wszystko poza położeniem liczy się raz.
  const przesla = [];
  for (let n = N0; n < N1; n++) {
    const ids = opis.przesla[n]; if (!ids) continue;
    const otoczenie = ids.filter((id) => czesci.get(id)?.rodzaj !== 'szyny'), klucz = kluczPrzesla(ids), pudlo = [-K / 2, -3000, -900, K / 2, 3000, 500];
    const s = (n + .5) * K, a = o.kat - s / o.r, wys = opis.wysokosci?.[n], hO = (x) => trasa.os(s + x, { z: 0, kat: 0 }).z - Z_TORU;
    // zejście z miasta A: domy stoją na tarasach (`wysokosci`), a szynę główną gnie na opadającą oś shader
    const dz = ids.map((id) => wys?.[id] ?? 0), naOsi = ids.map((id) => !!czesci.get(id).naOsi);
    ids.forEach((id, i) => { const p = czesci.get(id).pudlo, h = naOsi[i] ? [hO(K / 2), hO(-K / 2)] : [dz[i], dz[i]]; for (let k = 0; k < 3; k++) { pudlo[k] = Math.min(pudlo[k], p[k] + (k === 2 ? h[0] : 0)); pudlo[k + 3] = Math.max(pudlo[k + 3], p[k + 3] + (k === 2 ? h[1] : 0)); } });
    const promien = Math.max(3700, Math.hypot(K / 2, Math.max(-pudlo[1], pudlo[4]), Math.max(-pudlo[2], pudlo[5])));
    przesla.push({ n, ids, klucz, pudlo, promien, dz, naOsi, podMiastem: n < PRZESLO_BRAMY, s, c: Math.cos(a), t: Math.sin(a), kurs: a - Math.PI / 2, tunel: s > sTunelu, warstwa: warstwy[klucz] ?? -1, swiatlo: otoczenie.reduce((w, id) => w || (swiatla[id] ?? 0), 0), fabryka: otoczenie.some((id) => czesci.get(id).modul === 'o_akcelerator') });
  }
  przesla.forEach((p, i) => {
    p.poprzednia = i ? przesla[i - 1].warstwa : -1; p.cien = p.podMiastem ? -2 : p.warstwa < 0 ? -1 : p.warstwa + WARSTW * (Math.max(-1, p.poprzednia) + 1);      // −2: szyb pod miastem A, bez Słońca
    p.czesci = p.ids.map((id) => czesci.get(id)); p.wstega = czesci.get('wstega:' + p.klucz) ?? null; p.szyna = p.naOsi.indexOf(true); p.plaska = p.czesci.find((c, k) => c.rodzaj === 'szyny' && !p.naOsi[k]) ?? null; p.efekt = p.czesci.findIndex((c, k) => k > 0 && c.rodzaj !== 'szyny' && c.dodatki); p.powrot = p.czesci.find((c) => c.id.startsWith('szyny-powrot')) ?? null;
    const obok = (q) => q?.swiatlo || p.swiatlo; p.swiatla = 8 * p.swiatlo + 128 * obok(przesla[i - 1]) + 2048 * obok(przesla[i + 1]);
  });
  const nrPrzesla = (s) => Math.floor(s / K) - N0;

  // Rampa: miejsca z Blendera przeskalowane do długości rampy na tej planecie.
  const rampa = [], poza = { z: 0, kat: 0 };
  function naRampe(id, s, z, skala, tryb, obrot = 0) {
    const a = o.kat - s / o.r, p = czesci.get(id).pudlo;
    rampa.push({ id, czesc: czesci.get(id), s, z, skala, tryb, c: Math.cos(a), t: Math.sin(a), kurs: a - Math.PI / 2 + obrot, pr: przesla[Math.max(0, Math.min(przesla.length - 1, nrPrzesla(s)))], dz: tryb === TRYB.rampa ? trasa.osPustej(s, poza).z - Z_TORU : 0, pudlo: tryb === TRYB.podpora ? [p[0], p[1], 0, p[3], p[4], skala + 30] : p });
  }
  for (const e of opis.rampa.elementy) {
    if (e.czesc === 'rampa-czolo-koniec') continue;      // szyna biegnie dalej za Koronę
    let x = e.x * (e.rama === 'os' || e.skala ? stosunek : 1), skala = e.rama === 'os' || e.skala === 'dlugosc' ? stosunek : 1, z = e.z, tryb = e.rama === 'os' ? TRYB.rampa : TRYB.prosto;
    if (e.czesc === 'rampa-podpora') {       // wysokość z osi rampy na tej planecie, wzór jak w `t_akwedukt.rampa`
      trasa.os(trasa.sRampy + x, poza); skala = poza.z - 735 - (Z_TORU - 690); tryb = TRYB.podpora;
      if (skala < 120 || poza.z - 735 > -2740) continue;
    }
    naRampe(e.czesc, trasa.sRampy + x, z, skala, tryb);
    // zjazd pustych platform: podpory, stropy i obramienie otworu odbite względem Korony (obramienie ma attykę po stronie Korony)
    if (tryb !== TRYB.rampa && e.czesc !== 'rampa-koniec-nawy') naRampe(e.czesc, 2 * trasa.sKorony - trasa.sRampy - x, z, skala, tryb, e.czesc === 'rampa-wylot' ? Math.PI : 0);
  }
  {
    const dl = opis.rampa.odcinek * stosunek; let s = trasa.sRampy + opis.rampa.odcinki * dl;
    for (; s < trasa.sPustych + POD_MIASTEM; s += dl) for (const id of ['szyny-rampa', 'rampa-obudowa']) naRampe(id, s + dl / 2, 0, stosunek, TRYB.rampa);
    naRampe('rampa-czolo-koniec', s, 0, 1, TRYB.rampa);
  }
  // Obramienie klapy w mieście A, z której wynurzają się platformy kolejki: ta sama rama co przy otworze rampy.
  naRampe('rampa-wylot', KLAPA_KOLEJKI.przeslo * K + (KLAPA_KOLEJKI.od + KLAPA_KOLEJKI.do) / 2, 900, (KLAPA_KOLEJKI.do - KLAPA_KOLEJKI.od) / opis.czesci['rampa-wylot'].dlugosc, TRYB.prosto);
  const klapa = rampa.pop();
  // Stacja przy Koronie miasta B: te same jarzma co w wyrzutni, na wierzchołku szyny (jej kanał ma ten sam przekrój).
  if (trasa.powrot && czesci.has('wyrzutnia-jarzma')) naRampe('wyrzutnia-jarzma', trasa.sKorony, -Z_TORU, 1, TRYB.prosto);
  const jarzmaB = trasa.powrot && czesci.has('wyrzutnia-jarzma') ? rampa.pop() : null;

  /**
   * Otwory w dnie kanału, przez które z góry widać tunel: rampy (`otwor` z zestawu, w metrach od początku rampy) i zjazdu pustych platform (jego odbicie względem Korony) i studnie nawy.
   * Z każdego oka widać pod dnem pas dłuższy od otworu, tym dłuższy, im płasko się patrzy. `przezOtwor(s, pol)` — czy odcinek toru leży w takim pasie.
   */
  const otwory = [...(opis.rampa.otwory ?? [opis.rampa.otwor, opis.rampa.otwor.map((x) => 2 * opis.rampa.dlugosc - x).reverse()]).map(([a, b]) => ({ a: trasa.sRampy + a * stosunek, b: trasa.sRampy + b * stosunek, od: .5, do: .5, widac: false })), ...przesla.filter((p) => p.ids.includes('tunel-akwedukt-studnia')).map((p) => ({ a: p.s - K / 2, b: p.s + K / 2, od: .5, do: .5, widac: false }))];
  function ustawOtwory() {
    const nad = E.z - DNO_KANALU, glab = DNO_KANALU - SPOD_TUNELU;
    for (let i = 0; i < otwory.length; i++) {
      const q = otwory[i], d = Math.max(0, q.a - E.s, E.s - q.b), r2 = d * d + E.bok * E.bok + nad * nad; q.widac = nad > 0 && (q.b - q.a) * nad * 400 > r2 - 4e6; if (!q.widac) continue;      // poniżej trzech pikseli otwór to kreska
      const k = Math.min(16000, glab / Math.max(nad, 100) * Math.max(0, E.s - q.a)), m = Math.min(16000, glab / Math.max(nad, 100) * Math.max(0, q.b - E.s)); q.od = q.a - k; q.do = q.b + m;
    }
  }
  function przezOtwor(s, pol) { for (let i = 0; i < otwory.length; i++) { const q = otwory[i]; if (q.widac && s + pol > q.od && s - pol < q.do) return true; } return false; }
  /** Koniec bryły rampy: razem ze zjazdem pustych platform za Koroną, gdy trasa go ma. */
  const sKoncaRampy = trasa.sPustych ?? trasa.sKorony + 14000;

  // ── Oko i widoczność ──
  const E = { x: 0, y: 0, z: 0, s: 0, bok: 0, odToru: 0, x0: 0, y0: 0, s0: 0, sektor: NaN, wTunelu: false, naRampie: false, widacRampe: false, blisko: false, stozek: false, px: 0, py: 0, pz: 0, tg: 0, podMiastemA: false, zamknieteA: false };
  /** Pierwsze przęsło, przy którym może stać początek list: z siecią kolej zaczyna się w mieście A, przed stacją PORT. */
  const N_OKA = trasa.siec ? -60 : N0; let SIEC = null;
  const LUK = utworzLuk({ trasa, opis, czesci }), LAMPY = { d: new Float32Array(LAMP_NAJWIECEJ * 8), ile: 0 };
  const stan = { trojkaty: 0, przesla: 0, pojazdy: 0, brak: 0, progWstegi: 0 };
  function ustawOko(x, y, z, cam) {
    const r = Math.sqrt(x * x + y * y); let s = (o.kat - Math.atan2(y, x)) * o.r; const srodek = (N0 + N1) / 2 * K; s -= o.obwod * Math.round((s - srodek) / o.obwod);
    E.x = x; E.y = y; E.z = z; E.s = s; E.bok = r - o.r; E.odToru = Math.sqrt(E.bok * E.bok + (z - Z_TORU) ** 2);
    // Struna na lądzie okrąża całą Ziemię. Także po drugiej stronie początek instancji zostaje przy oku.
    const k = lad ? Math.round(s / K) : Math.max(N_OKA, Math.min(N1, Math.round(s / K)));
    if (k !== E.sektor) { E.sektor = k; E.s0 = k * K; const a = o.kat - E.s0 / o.r; E.x0 = o.r * Math.cos(a); E.y0 = o.r * Math.sin(a); }
    // Tunel i rampa leżą w kadłubie: widać je z wnętrza, z otwartego toru przez portal i z kanału przez otwór w jego dnie.
    const nad = z - Z_TORU, wPrzekroju = Math.abs(E.bok) < 3000 && nad > -760 && nad < 930, wysRampy = s > trasa.sRampy - 500 && s < sKoncaRampy && Math.abs(E.bok) < 1540 && z > -2760 && z < 1500;
    E.wTunelu = wPrzekroju && s > sTunelu - 200 && s < N1 * K; E.naRampie = wysRampy;
    // Rampa wystaje ponad dno, więc widać ją z całego kanału, znad miasta i z boku; spod dna tylko z tunelu.
    E.widacRampe = E.wTunelu || wysRampy || z > DNO_KANALU && s > sTunelu - 1e5; ustawOtwory();
    SIEC?.ustawOko();
    E.portal = s <= sTunelu && Math.abs(E.bok) < 5000 + (sTunelu - s) * .5 && Math.abs(nad) < 4000 + (sTunelu - s) * .5 && s > sTunelu - 400000;
    E.stozek = !!cam?.przod;
    if (E.stozek) { E.px = cam.przod[0]; E.py = cam.przod[1]; E.pz = cam.przod[2]; const t = Math.tan((cam.fov || 50) * Math.PI / 360), a = cam.aspect || 16 / 9; E.tg = t * Math.sqrt(1 + a * a) * 1.06; }
    return E;
  }
  // Liczby między funkcjami idą przez pola `D`: argument ułamkowy zwykłego wywołania to za każdym razem obiekt na stercie.
  const D = { x: .5, y: .5, z: .5, min: .5, max: .5, ex: .5, ey: .5, ez: .5, sk: .5, a: .5, b: .5, c: .5, od: .5, po: .5 };
  /** Kula o promieniu `r` ze środkiem D.x, D.y, D.z (względem oka) w stożku kadru? */
  function wKadrze(r) {
    if (!E.stozek) return true;
    const dx = D.x, dy = D.y, dz = D.z, g = dx * E.px + dy * E.py + dz * E.pz; if (g < -r) return false;
    const q = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - g * g)); return q - r * Math.sqrt(1 + E.tg * E.tg) < Math.max(0, g) * E.tg;
  }

  // Jeden rekord egzemplarza do wypełnienia przed `dopisz`: bez tablic i obiektów na klatkę.
  const R = { x: 0, y: 0, z: 0, kurs: 0, s: 0, kat: 0, od: 0, ile: 0, warstwa: -1, xp: 0, skala: 1, tryb: 0, bok: 0, rodzaj: 0 };
  function dopisz(l) {
    if (l.ile >= l.max) { l.brak++; return; }
    const d = l.d; let i = l.ile++ * POLA;
    d[i] = R.x; d[++i] = R.y; d[++i] = R.z; d[++i] = R.kurs; d[++i] = R.s; d[++i] = R.kat; d[++i] = D.od; d[++i] = D.po;
    d[++i] = R.od; d[++i] = R.ile; d[++i] = R.warstwa; d[++i] = R.xp; d[++i] = R.skala; d[++i] = R.tryb; d[++i] = R.bok; d[++i] = R.rodzaj;
  }
  /** D.min, D.max — najbliższa i najdalsza odległość oka od pudła części; oko w jej osiach: D.ex, D.ey, D.ez, `D.sk` — skala wzdłuż X. */
  function odleglosci(p) {
    const ex = D.ex, ey = D.ey, ez = D.ez, x0 = p[0] * D.sk, x1 = p[3] * D.sk, ax = Math.max(x0 - ex, 0, ex - x1), ay = Math.max(p[1] - ey, 0, ey - p[4]), az = Math.max(p[2] - ez, 0, ez - p[5]), bx = Math.max(Math.abs(ex - x0), Math.abs(ex - x1)), by = Math.max(Math.abs(ey - p[1]), Math.abs(ey - p[4])), bz = Math.max(Math.abs(ez - p[2]), Math.abs(ez - p[5]));
    D.min = Math.sqrt(ax * ax + ay * ay + az * az); D.max = Math.sqrt(bx * bx + by * by + bz * bz);
  }
  /** Rozdziela część `q` na poziomy według progów D.a (pełny / średni), D.b (średni / daleki) i D.c (koniec dalekiego). */
  function poziomy(q) {
    const a = D.a, b = D.b, c = D.c, P = PROGI_TORU.pas, m = 1 - P, w = 1 + P;
    if (D.min < a * w) { const caly = D.max <= a * m; D.od = 0; D.po = caly ? NIC : a; dopisz(caly ? q.pelne : q.pelneP); stan.trojkaty += q.trojkaty[0]; }
    if (!q.trojkaty[2]) return;      // część zejścia bez własnych uproszczonych poziomów
    if (D.max > a * m && D.min < b * w) {
      R.od = q.pula[1][0]; R.ile = q.pula[1][1]; const l = D.min >= a * w, d = D.max <= b * m;
      D.od = l ? 0 : a; D.po = d ? NIC : b; dopisz(l && d ? L.sredni : L.sredniP); stan.trojkaty += q.trojkaty[1];
    }
    if (D.max > b * m && D.min < c * w) {
      R.od = q.pula[2][0]; R.ile = q.pula[2][1]; const l = D.min >= b * w, d = D.max <= c * m;
      D.od = l ? 0 : b; D.po = d ? NIC : c; dopisz(l && d ? L.daleki : L.dalekiP); stan.trojkaty += q.trojkaty[2];
    }
  }

  const PR = { a: .5, b: .5, w: .5, q: 1.5 };
  function przeslaToru() {
    const { a, b, w } = PR, P = PROGI_TORU.pas, wT = E.wTunelu || E.portal ? Math.max(w, ZASIEG_TUNELU) : w, zas = wT * (1 + P) + K, i0 = Math.max(0, nrPrzesla(E.s - zas)), i1 = Math.min(przesla.length - 1, nrPrzesla(E.s + zas)), ie = Math.max(i0, Math.min(i1, nrPrzesla(E.s)));
    // od najbliższych: karta odrzuca zasłonięte piksele, zanim policzy im światło
    for (let q = 0, n = 2 * Math.max(ie - i0, i1 - ie); q <= n; q++) {
      const i = q & 1 ? ie - (q + 1 >> 1) : ie + (q >> 1);
      if (i < i0 || i > i1) continue;
      const p = przesla[i]; if (p.tunel ? !(E.wTunelu || E.portal || przezOtwor(p.s, K / 2)) : E.wTunelu && E.s > sTunelu + 90000 || E.naRampie || E.zamknieteA || p.podMiastem && E.podMiastemA) continue;      // z tunelu nie widać wyrzutni w kanale nad nim
      const X = o.r * p.c, Y = o.r * p.t, dx = X - E.x, dy = Y - E.y, dz = Z_TORU - E.z;
      D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(p.promien)) continue;
      D.ex = -(dx * p.t - dy * p.c); D.ey = -(dx * p.c + dy * p.t); D.ez = -dz; D.sk = 1; odleglosci(p.pudlo);      // przód stycznej to (sin a, −cos a)
      const wP = p.tunel ? wT : w; if (D.min > wP * (1 + P)) continue;
      stan.przesla++;
      R.x = X - E.x0; R.y = Y - E.y0; R.z = Z_TORU; R.kurs = p.kurs; R.s = p.s - E.s0; R.kat = 0; R.warstwa = p.cien; R.xp = 0; R.skala = 1; R.tryb = 0; R.bok = 0;
      const n0 = D.min, n1 = D.max;
      for (let k = 0; k < p.ids.length; k++) {
        const c = p.czesci[k]; R.tryb = p.naOsi[k] ? TRYB.rampa : c.wygas; R.z = Z_TORU + p.dz[k];
        // opuszczona iglica zejścia leży w szynie głównej
        const iglica = p.naOsi[k] && SIEC !== null ? SIEC.szynaIglicy(p.n) : 1; if (iglica === 0) continue;
        R.rodzaj = (c.rodzaj === 'szyny' ? RODZAJ.szyny : p.fabryka ? RODZAJ.fabryka : RODZAJ.zwykly) + p.swiatla; D.min = n0; D.max = n1;
        // szyny są w każdym kadrze i mają tylko 14 tys. trójkątów: pełne sięgają dalej, a dalekie wchodzą dopiero ze wstęgą;
        // tak samo dalej sięga lekkie otoczenie (`zasieg` z liczby trójkątów, Struna ma ich 9 tys.)
        const szyny = c.rodzaj === 'szyny'; D.a = szyny ? PROGI_TORU.szyny * PR.q : Math.min(PROGI_TORU.szyny * PR.q, a * c.zasieg); D.b = szyny ? Math.min(wP, 90000) : Math.min(b, wP); D.c = p.tunel ? NIC : w; poziomy(c);
        // drzewa jadą z pełnym modelem: ten sam próg, ich miejsca leżą w buforze [R.od, R.od + R.ile)
        if (c.drzewa && n0 < D.a * (1 + P)) {
          D.od = 0; D.po = D.a; stan.trojkaty += 2 * c.drzewa[1]; stan.drzewa += c.drzewa[1];
          if (!c.bloki) { R.od = c.drzewa[0]; R.ile = c.drzewa[1]; dopisz(L.drzewa); }
          else { const x = R.x, y = R.y, z = R.z; for (let j = 0; j < c.bloki.length; j++) { const w = c.bloki[j]; R.x = x + w[3] * p.c; R.y = y + w[3] * p.t; R.z = z + w[4]; R.od = c.drzewa[0] + w[0]; R.ile = w[1]; dopisz(L.drzewa); } R.x = x; R.y = y; R.z = z; }      // daleko od osi: bloki z własnym początkiem
        }
        D.od = 0; if (c.szklo && n0 < PROGI_TORU.szklo * PR.q) { D.po = PROGI_TORU.szklo * PR.q; dopisz(c.lSzklo); stan.trojkaty += c.szklo; }
        if (c.ekrany && n0 < b) { D.po = NIC; dopisz(c.lEkrany); }
        if (iglica === 2) { R.x = X - E.x0; R.y = Y - E.y0; R.kurs = p.kurs; R.skala = 1; R.warstwa = p.cien; }
      }
    }
  }
  /** Cudza platforma na pasie gracza: cewki pasa głównego świecą pod nią tak jak pod nim, bez efektu pędu. */
  function falaCudza(p, polowa, m) { NAG.s = p.s; falaPojazdu(NAG, polowa, m, 0, false, false, p.zwrot); }
  const NAG = { s: .5, przod: 0, tyl: 0 };
  function wstegaToru() {
    const { w } = PR, P = PROGI_TORU.pas;
    for (let i = 0; i < przesla.length; i++) {
      const p = przesla[i]; if (p.tunel || E.wTunelu && E.s > sTunelu + 90000 || E.naRampie || E.zamknieteA) continue;
      const X = o.r * p.c, Y = o.r * p.t, dx = X - E.x, dy = Y - E.y, dz = Z_TORU - E.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      D.x = dx; D.y = dy; D.z = dz; if (d + 3700 < w * (1 - P) || !wKadrze(p.promien)) continue;
      const q = p.wstega; if (!q) continue;
      R.x = X - E.x0; R.y = Y - E.y0; R.z = Z_TORU; R.kurs = p.kurs; R.s = p.s - E.s0; R.kat = 0; R.od = q.pula[2][0]; R.ile = q.pula[2][1]; R.warstwa = -1; R.xp = 0; R.skala = 1; R.tryb = 0; R.bok = 0; R.rodzaj = RODZAJ.wstega;
      D.od = d - 3700 > w * (1 + P) ? 0 : w; D.po = NIC; dopisz(L.wstega); stan.trojkaty += q.trojkaty[2];
      const sz = p.czesci[0]; R.od = sz.pula[2][0]; R.ile = sz.pula[2][1]; R.rodzaj = RODZAJ.szyny; dopisz(L.wstega); stan.trojkaty += sz.trojkaty[2];
      if (p.szyna > 0 && !(SIEC !== null && SIEC.szynaIglicy(p.n) !== 1)) { const g = p.czesci[p.szyna]; R.od = g.pula[2][0]; R.ile = g.pula[2][1]; R.tryb = TRYB.rampa; dopisz(L.wstega); stan.trojkaty += g.trojkaty[2]; }
    }
  }
  function rampaToru() {
    if (!E.widacRampe || E.s < trasa.sRampy - ZASIEG_TUNELU) return;
    for (let i = 0; i < rampa.length; i++) czescRampy(rampa[i]);
  }
  /** Obramienie klapy kolejki w mieście A. */
  function klapaKolejki() { if (!(E.wTunelu || E.naRampie || Math.abs(E.s - klapa.s) > 60000 || E.z < DNO_KANALU)) czescRampy(klapa); if (jarzmaB !== null && E.z > DNO_KANALU && Math.abs(E.s - jarzmaB.s) < 400000) czescRampy(jarzmaB, 0); }
  function czescRampy(p, swiatla = p.pr.swiatla) {
    // odcinek w całości pod dnem kanału widać z góry tylko przez otwór
    if (p.tryb === TRYB.rampa && p.dz < 1200 && E.z > DNO_KANALU && !przezOtwor(p.s, 240)) return;
    const X = o.r * p.c, Y = o.r * p.t, z = Z_TORU + p.z, dx = X - E.x, dy = Y - E.y, dz = z + p.dz - E.z;
    D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(3200)) return;
    D.ex = -(dx * p.t - dy * p.c); D.ey = -(dx * p.c + dy * p.t); D.ez = -dz; D.sk = p.tryb === TRYB.podpora ? 1 : p.skala; odleglosci(p.pudlo);
    R.x = X - E.x0; R.y = Y - E.y0; R.z = z; R.kurs = p.kurs; R.s = p.s - E.s0; R.kat = 0; R.warstwa = -1; R.xp = p.s - p.pr.s; R.skala = p.skala; R.tryb = p.tryb; R.bok = 0;
    R.rodzaj = (p.tryb === TRYB.rampa ? RODZAJ.rampa : RODZAJ.zwykly) + swiatla; D.a = PR.a; D.b = PR.b; D.c = ZASIEG_RAMPY * PR.q; if (D.min < D.c * 1.05) poziomy(p.czesc);
  }

  // ── Obwód: łuk nad planetą i zjazd do miasta A ──
  /** Droga gracza na obwodzie i na moście powrotu dla karty: `LUK.droga`; poza nimi jak wszystko, względem `E.s0`, na szynie zbiorczej w jej strefie. */
  let uGracza0 = 0; const MG = { luk: false, lad: false, u: 0, sr: 0, zwrot: 1, nr: 0 }, drogaGracza = (s) => { miejsceNaLuku(trasa, s, MG); return MG.lad ? DROGA_LADU : MG.luk ? MG.u - uGracza0 + DROGA_OBWODU : MG.sr - E.s0 + (MG.nr >= 10 ? STREFA.gracz : 0); };
  /** Wracając z miasta B, gracz widzi przez portal Klifu most i odkryty tor, zanim wyjedzie z tunelu. */
  let wraca = false; const zamkniete = () => E.zamknieteA || E.naRampie || E.wTunelu && !(wraca && E.s < sTunelu + PRZED_KLIFEM);
  function obwodToru() {
    if (zamkniete()) return;
    const a = PR.a, b = PR.b, P = PROGI_TORU.pas;
    for (let i = 0; i < LUK.elementy.length; i++) {
      const e = LUK.elementy[i]; if (e.ruchoma && LUK.podniesienie(e) < .002) continue;      // opuszczona iglica leży w szynie pasa
      const dx = e.x - E.x, dy = e.y - E.y, dz = e.z - E.z; D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(e.promien)) continue;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz), n0 = Math.max(0, d - e.promien), n1 = d + e.promien; stan.przesla++;
      R.x = e.x - E.x0; R.y = e.y - E.y0; R.z = e.z; R.kurs = e.kurs; R.s = e.u - uGracza0 + DROGA_OBWODU; R.kat = 0; R.warstwa = -1; R.xp = 0; R.skala = e.skala; R.tryb = e.tryb; R.bok = 0;
      for (let k = 0; k < e.czesci.length; k++) {
        const c = e.czesci[k], szyny = c.rodzaj === 'szyny'; R.rodzaj = szyny ? RODZAJ.szyny : RODZAJ.zwykly; D.min = n0; D.max = n1;
        D.a = szyny ? PROGI_TORU.szyny * PR.q : Math.min(PROGI_TORU.szyny * PR.q, a * c.zasieg); D.b = Math.max(D.a, b); D.c = NIC; poziomy(c);
        D.od = 0; if (c.ekrany && n0 < b) { D.po = NIC; dopisz(c.lEkrany); }
      }
    }
    for (let i = 0; i < LUK.slupy.length; i++) {
      const e = LUK.slupy[i], dx = e.x - E.x, dy = e.y - E.y, dz = e.z + e.h / 2 - E.z; D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(e.promien)) continue;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz); D.min = Math.max(0, d - e.promien); D.max = d + e.promien;
      R.x = e.x - E.x0; R.y = e.y - E.y0; R.z = e.z; R.kurs = e.kurs; R.s = e.s - uGracza0 + DROGA_OBWODU; R.kat = 0; R.warstwa = -1; R.xp = 0; R.skala = e.h; R.tryb = TRYB.podpora; R.bok = 0; R.rodzaj = RODZAJ.zwykly; D.a = a; D.b = b; D.c = NIC; poziomy(e.czesc);
    }
  }

  // ── Kolej w mieście A ──
  const KOLEJ = trasa.siec ? utworzSiecToru({ trasa, opis, czesci, swiatla, pierwsze: LUK.bufor.length / 8, N: { E, D, R, PR, L, stan, wKadrze, poziomy, odleglosci, dopisz, POLA, typCewek: (tunel, zwrot) => typCewek(tunel, zwrot) } }) : null; SIEC = KOLEJ;
  if (SIEC) { LUK.powieksz(SIEC.M.miejsca.length); for (const m of SIEC.M.miejsca) LUK.wpiszMiejsce(m); SIEC.gnijIglice(LUK.wpiszMiejsce); SIEC.wezZmiane(); for (const q of SIEC.M.wDnie) otwory.push({ a: q.od, b: q.do, od: .5, do: .5, widac: false }); }

  // ── Czoła miast ──
  const czola = Object.entries(opis.czola ?? {}).map(([nazwa, q], nr) => {
    const s = q.przeslo * K, a = o.kat - s / o.r, lista_ = q.czesci.map((id) => czesci.get(id)).filter(Boolean);
    return { nazwa, nr, s, c: Math.cos(a), t: Math.sin(a), kurs: a - Math.PI / 2, wTunel: s === sTunelu, czesci: lista_.map((c) => { const p = c.pudlo; return { c, sr: [(p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2], r: Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]) / 2 }; }) };
  });
  function czolaMiast() {
    const q = PR.q, P = PROGI_TORU.pas, a = PROGI_TORU.czoloPelne * q, b = PROGI_TORU.czoloSrednie * q;
    for (let i = 0; i < czola.length; i++) {
      const f = czola[i], zGlebi = E.wTunelu && E.s > f.s + 3000 || E.podMiastemA && E.s < f.s - 3000; if (E.wTunelu && !f.wTunel || E.naRampie || E.podMiastemA && (f.wTunel || E.zamknieteA)) continue;
      const X = o.r * f.c, Y = o.r * f.t, dx = X - E.x, dy = Y - E.y, dz = Z_TORU - E.z, px = f.t, py = -f.c;      // przód stycznej i bok (od planety)
      for (let k = 0; k < f.czesci.length; k++) {
        const e = f.czesci[k], c = e.c, m = e.sr; if (zGlebi && (c.pudlo[1] > 0 || c.pudlo[4] < 0)) continue;      // z głębi tunelu widać tylko portal
        D.x = dx + m[0] * px + m[1] * f.c; D.y = dy + m[0] * py + m[1] * f.t; D.z = dz + m[2]; if (!wKadrze(e.r)) continue;
        // oko bywa w środku kuli kilkunastokilometrowej części: jej pudło całe za plecami odpada osobno
        if (E.stozek) { const p = c.pudlo, fx = E.px * px + E.py * py, fy = E.px * f.c + E.py * f.t; if (D.x * E.px + D.y * E.py + D.z * E.pz + ((p[3] - p[0]) * Math.abs(fx) + (p[4] - p[1]) * Math.abs(fy) + (p[5] - p[2]) * Math.abs(E.pz)) / 2 < 0) continue; }
        D.ex = -(dx * px + dy * py); D.ey = -(dx * f.c + dy * f.t); D.ez = -dz; D.sk = 1; odleglosci(c.pudlo); if (D.min > PROGI_TORU.czoloKoniec) continue;
        // `bok` = 2 m wyłącza palce platformy w atrybucie, w którym czoło wozi łunę (`zrodloAtrybuty`)
        R.x = X - E.x0; R.y = Y - E.y0; R.z = Z_TORU; R.kurs = f.kurs; R.s = f.s - E.s0; R.kat = 0; R.od = R.ile = 0; R.warstwa = f.nr; R.xp = 0; R.skala = 1; R.tryb = 0; R.bok = 2; R.rodzaj = RODZAJ.czolo;
        const n0 = D.min, n1 = D.max;
        if (n0 < a * (1 + P)) { const caly = n1 <= a * (1 - P); D.od = 0; D.po = caly ? NIC : a; dopisz(caly ? c.pelne : c.pelneP); stan.trojkaty += c.trojkaty[0]; }
        if (n1 > a * (1 - P) && n0 < b * (1 + P)) { D.od = n0 >= a * (1 + P) ? 0 : a; D.po = n1 <= b * (1 - P) ? NIC : b; dopisz(c.lCzola.srednie); stan.trojkaty += c.trojkaty[1]; }
        if (n1 > b * (1 - P)) { D.od = n0 >= b * (1 + P) ? 0 : b; D.po = NIC; dopisz(c.lCzola.dalekie); stan.trojkaty += c.trojkaty[2]; }
        D.od = 0; if (c.szklo && n0 < PROGI_TORU.szklo * q) { D.po = PROGI_TORU.szklo * q; dopisz(c.lSzklo); stan.trojkaty += c.szklo; }
        if (c.ekrany && n0 < b) { D.po = NIC; dopisz(c.lEkrany); }
        if (c.drzewa && c.bloki && n0 < a) for (let j = 0; j < c.bloki.length; j++) {
          const w = c.bloki[j], wx = w[2] * px + w[3] * f.c, wy = w[2] * py + w[3] * f.t; D.x = dx + wx; D.y = dy + wy; D.z = dz + w[4];
          if (D.x * D.x + D.y * D.y + D.z * D.z > (a + 1900) ** 2 || !wKadrze(1900)) continue;
          R.x = X - E.x0 + wx; R.y = Y - E.y0 + wy; R.z = Z_TORU + w[4]; R.od = c.drzewa[0] + w[0]; R.ile = w[1]; R.warstwa = -1; R.bok = 0; R.rodzaj = 0; D.od = 0; D.po = a; dopisz(L.drzewa); stan.drzewa += w[1]; stan.trojkaty += 2 * w[1];
        }
      }
    }
  }
  /** Mgła kaskad: ta sama warstwa co para fabryki, rysowana z przezroczystościami. */
  function mglaCzol() {
    for (let i = 0; i < czola.length; i++) {
      const f = czola[i]; if (E.wTunelu || E.naRampie || E.podMiastemA) continue; W.x = o.r * f.c; W.y = o.r * f.t; W.z = 0; W.ds = 0; const dx = W.x - E.x, dy = W.y - E.y, dz = Z_TORU - E.z;
      for (let k = 0; k < f.czesci.length; k++) {
        const e = f.czesci[k], m = e.sr; if (!e.c.dodatki?.para) continue; D.x = dx + m[0] * f.t + m[1] * f.c; D.y = dy - m[0] * f.c + m[1] * f.t; D.z = dz + m[2];
        if (Math.sqrt(D.x * D.x + D.y * D.y + D.z * D.z) - e.r < PROGI_TORU.paraCzola * PR.q && wKadrze(e.r)) dodajSwiatlo(e.c.dodatki.para, f, 2, TRYB.prosto);
      }
    }
  }

  // ── Platformy i statki ──
  // Pasy z `ruch21.js`: małe i wielki powrotny. Statek z pasa od planety bywa na pasie gracza i ustępuje mu (`zjechal`).
  const RODZAJE = [...STATKI_TORU, ...STATKI_WIELKIE], DNO_DUZEJ = czesci.get('platforma-atlas')?.pudlo[2] ?? -448;
  const wzory = Object.fromEntries(RODZAJE.map((n) => { const z = czesci.get('platforma-' + n) ?? null, w = czesci.get(`platforma-${n}-pod-prad`) ?? null, st = czesci.get('statek-' + n) ?? null, c = z ?? w, dl = c ? c.pudlo[3] - c.pudlo[0] : 640;
    return [n, c ? { z, w, st, dl, promien: Math.max(320, dl * .55), skala: Math.max(1, Math.min(3.4, dl / 640)), nad: opis.statki[n]?.nad_osia ?? 0, pod: DNO_DUZEJ - c.pudlo[2], polowa: c.polowa, moc: STATKI_WIELKIE.includes(n) ? 'atlas' : 'mala', dziob: opis.statki[n]?.hi[0] ?? dl / 2, rufa: opis.statki[n]?.lo[0] ?? -dl / 2, szer: opis.statki[n]?.hi[1] ?? 60, wys: (opis.statki[n]?.hi[2] ?? 80) } : null]; }));
  // goście: platformy pasa głównego z migawki { s, y, z, kat, rodzaj, v, zwrot, swieci, pusta } (kolejka na stacji), wypełnia je klej; `kat` w osiach rosnącej drogi ringu
  const goscie = [], PAS_GOSCI = Object.freeze({ nazwa: 'glowny', y: 0, z: 0, zwrot: 1, nowy: false, wielki: false });
  /** Rzecz na szynie nad dnem kanału miasta B: świeci jej kanał, a nie tunel pod nim, i widać ją z kanału. */
  const nadDnemB = (s, z) => s > trasa.sRampy && z > DNO_KANALU - 160;
  const pojazdy = []; let ile = 0, pasTeraz = null, pierwszenstwo = true, pustyDo = -Infinity; const BIEG = { s: .5, czas: .5 };
  const wolny = () => pojazdy[ile] ?? (pojazdy[ile] = { s: 0, zwrot: 1, y: 0, dol: 0, rodzaj: '', v: 0, x: 0, py: 0, z: 0, c: 1, t: 0, d: 0, zjazd: 1, kat: .5, skos: .5, lacznica: -1, swieci: true, pusta: false, pas: null, wzor: null, widac: false, siec: null, kolejki: false, strefa: 0, cien: false });
  const { WE, WY, ZJ } = trasa.ruch, LA_ = trasa.lacznice ?? null;
  function zapisz(i) {
    const P = pasTeraz, k = P.slot[WY[i * POLA_RUCHU + 2]], w = wzory[k.rodzaj]; if (!w) return;
    const q = wolny(); q.s = WY[i * POLA_RUCHU]; q.rodzaj = k.rodzaj; q.wzor = w; q.zwrot = P.zwrot; q.v = WY[i * POLA_RUCHU + 1]; q.pas = P; q.y = P.y; q.dol = P.z; q.zjazd = 1; q.kat = q.skos = 0; q.lacznica = -1; q.swieci = true; q.pusta = q.cien = false; q.siec = null; q.strefa = 0; ile++;
    if (k.zjezdza && LA_) { const w_ = LA_.R; w_[0] = q.s; if ((q.lacznica = LA_.gdzie()) >= 0) { q.y = w_[1]; q.dol = w_[2]; q.skos = Math.atan(w_[3]); q.kat = Math.atan(w_[4] / Math.sqrt(1 + w_[3] * w_[3])); } }
    if (k.ustepuje && !(E.wTunelu || E.naRampie)) { ZJ[0] = q.s; ZJ[1] = q.s - BIEG.s; trasa.ruch.ustap(pierwszenstwo); const z = q.zjazd = ZJ[2]; if (z < 1) { q.y = P.y * z; q.dol = w.pod * (1 - z) + USTEPOWANIE.unosi * Math.sin(Math.PI * z); } }
  }
  function zapiszGoscia(g) {
    const w = wzory[g.rodzaj]; if (!w) return; const q = wolny(); q.s = g.s; q.rodzaj = g.rodzaj; q.wzor = w; q.zwrot = g.zwrot ?? 1; q.v = g.v; q.pas = PAS_GOSCI; q.y = g.y; q.dol = g.z - Z_TORU; q.kat = g.kat; q.skos = 0; q.zjazd = 0; q.lacznica = -1; q.swieci = g.swieci; q.pusta = g.pusta === true; ile++;
    // gość z lewego pokładu: jego szyna (kolejki albo gracza, gdy wraca pusta platforma) i odcinek, na którym stoi
    q.siec = null; q.kolejki = false; q.strefa = 0; q.cien = false; if (SIEC === null || g.y < 1700) return;
    q.kolejki = g.y > 3800; q.strefa = q.kolejki ? STREFA.kolejka : STREFA.gracz; for (let i = 0; i < SIEC.grupy.length; i++) if (g.s > SIEC.grupy[i].q.od - 2500) q.siec = SIEC.grupy[i];
  }
  /**
   * Gość na szynie lewego pokładu: na płycie stoi w świetle pokładu, za licem portalu w świetle rury. Na zjeździe platforma jest pochylona do 39°, więc statek siedzi nad nią
   * wzdłuż jej pionu, a światła wnętrza liczą się od osi szyny: oboje mają własne miejsce w buforze gięcia.
   */
  function goscPokladu(p, w, nr, a) {
    const g = p.siec, lico = p.kolejki ? g.portalKolejki : g.portal, wRurze = p.s - w.promien > lico, N_ = SIEC.NAD; p.widac = p.d < PROGI_TORU.statekKoniec * PR.q && (wRurze ? !N_.pod && E.s < lico + 6000 && p.s < lico + 5000 || N_.pod && (N_.glowny ? p.s > g.kres - 500 : SIEC.grupy[N_.rura] === g) : !N_.pod || N_.rura >= 0 && SIEC.grupy[N_.rura] === g);
    p.cien = !N_.pod && !wRurze; if (!p.widac || !wKadrze(w.promien + 100)) return;
    const Q = PR.q * PROGI_SIECI.gosc * w.skala, S = PR.q * PROGI_TORU.statekSredni * w.skala, m = 1 + 2 * nr, gnie = m + 1 < LUK.stale, fx = Math.sin(a), fy = -Math.cos(a), ck = Math.cos(p.kat), sk = Math.sin(p.kat); stan.pojazdy++;
    R.x = p.x - E.x0; R.y = p.py - E.y0; R.z = p.z; R.s = p.s - E.s0 + p.strefa; R.xp = 0; R.skala = 1; R.kurs = a - Math.PI / 2; R.kat = p.kat; R.tryb = 0; R.bok = p.y; R.rodzaj = SIEC.oswietl(RODZAJ.platforma, g, p.kolejki, p.s, p.y, w.promien, 0);
    if (gnie) { LUK.jedzie(m, p.kat, p.y, SIEC.SW.dy, SIEC.SW.dz); R.tryb = TRYB.wiraz + m; R.kat = 0; R.bok = 2; }
    D.min = Math.max(0, p.d - w.promien); D.max = p.d + w.promien; D.a = Q; D.b = S; D.c = PROGI_TORU.statekKoniec * PR.q; poziomy(w.z ?? w.w); if (p.pusta || !w.st) return;
    R.x -= fx * sk * w.nad; R.y -= fy * sk * w.nad; R.z += ck * w.nad; R.rodzaj = SIEC.oswietl(RODZAJ.statek, g, p.kolejki, p.s, p.y, w.promien, w.nad);
    if (gnie) { LUK.jedzie(m + 1, p.kat, p.y, SIEC.SW.dy, SIEC.SW.dz); R.tryb = TRYB.wiraz + m + 1; }
    D.min = Math.max(0, p.d - w.promien); D.max = p.d + w.promien; poziomy(w.st); lampyStatku(p, w, nr);
  }
  function ruch(czas) {
    ile = LAMPY.ile = 0; const Z = PROGI_TORU.statekKoniec * PR.q, od = Math.max(N0 * K, E.s - Z), po = Math.min((N1 - 1) * K, E.s + Z);
    if (E.odToru > Z) return; const samiGoscie = E.naRampie && !E.wTunelu && E.z > -2000;
    // goście nadjeżdżają kanałem miasta, jeszcze przed pierwszym przęsłem zestawu
    for (let i = 0; i < goscie.length; i++) if (Math.abs(goscie[i].s - E.s) < Z) zapiszGoscia(goscie[i]);
    WE[0] = BIEG.czas = czas; WE[1] = od; WE[2] = po;
    if (po > od && !samiGoscie) for (let k = 0; k < trasa.ruch.lista.length; k++) { pasTeraz = trasa.ruch.lista[k]; WE[3] = pasTeraz.wielki ? pustyDo : -Infinity; const n = trasa.ruch.zbierz(pasTeraz); for (let i = 0; i < n; i++) zapisz(i); }
    for (let i = 0; i < ile; i++) {
      const p = pojazdy[i], w = p.wzor, a = o.kat - p.s / o.r; p.c = Math.cos(a); p.t = Math.sin(a); p.x = (o.r + p.y) * p.c; p.py = (o.r + p.y) * p.t; p.z = Z_TORU + p.dol;
      const dx = p.x - E.x, dy = p.py - E.y, dz = p.z - E.z; p.d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (p.siec !== null) { D.x = dx; D.y = dy; D.z = dz; goscPokladu(p, w, i, a); continue; }
      const tunel = p.s > sTunelu, wKanaleB = p.pas === PAS_GOSCI && nadDnemB(p.s, p.z), swiatla = wKanaleB ? 0 : -1; p.widac = (wKanaleB ? true : tunel ? E.wTunelu || E.portal || przezOtwor(p.s, w.dl / 2) : !(E.naRampie || E.zamknieteA && p.s > trasa.sA + 500 || E.wTunelu && E.s > sTunelu + 90000)) && p.d < Z;
      D.x = dx; D.y = dy; D.z = dz; if (!p.widac || !wKadrze(w.promien + 100)) continue;
      const n = nrPrzesla(p.s), pr = przesla[Math.max(0, Math.min(przesla.length - 1, n))];
      R.x = p.x - E.x0; R.y = p.py - E.y0; R.z = p.z; R.s = p.s - E.s0; R.kat = p.kat; R.warstwa = pr.cien; R.xp = p.s - pr.s; R.skala = 1; R.tryb = 0; R.bok = Math.abs(p.y) < 2 ? 2 : p.y; R.kurs = a - Math.PI / 2 + p.skos;      // bok 0 to platforma gracza z ruchomymi palcami
      const Q = PR.q * PROGI_TORU.statek * w.skala, S = PR.q * PROGI_TORU.statekSredni * w.skala; D.min = Math.max(0, p.d - w.promien); D.max = p.d + w.promien; stan.pojazdy++;
      // pod kanałem miasta A świeci tunel: statki pasów bocznych za Bramą i platformy, które wynurzają się klapą
      const wTuneluA = SIEC !== null && p.s < trasa.sA && p.z < DNO_KANALU, kodSw = wTuneluA ? SIEC.przesloA(p.s).swiatla : swiatla ? pr.swiatla : 0; if (wTuneluA) R.warstwa = -2;
      R.rodzaj = (wKanaleB ? RODZAJ.rampa : RODZAJ.platforma) + kodSw; D.a = Q; D.b = S; D.c = Z; poziomy(p.zwrot > 0 ? w.z ?? w.w : w.w ?? w.z); if (p.pusta || !w.st) continue;
      // pod prąd statek stoi obrócony, a jego oś trafia na tę samą stronę pasa
      R.z = p.z + w.nad; if (p.zwrot < 0) { R.kurs += Math.PI; R.xp = 0; R.warstwa = -1; R.kat = -p.kat; }
      R.rodzaj = RODZAJ.statek + kodSw; D.min = Math.max(0, p.d - w.promien); D.max = p.d + w.promien; poziomy(w.st);
      lampyStatku(p, w, i);
    }
  }
  /**
   * Światła statku: reflektory z przodu, czerwone lampy z tyłu (silniki są zgaszone, wiezie platforma), bursztynowe błyski, gdy zjeżdża graczowi z drogi. Każda lampa to
   * [x, y, z od początku grupy, promień m | r, g, b, moc]; rozmiar na ekranie ma dolną granicę, więc sznur widać jako rząd świateł z daleka.
   */
  const LA = { wz: .5, bok: .5, gora: .5, r: .5, moc: .5 };
  function lampa(p, barwa) {
    if (LAMPY.ile >= LAMP_NAJWIECEJ) return; const d = LAMPY.d, i = LAMPY.ile++ * 8;
    d[i] = p.x - E.x0 + LA.wz * p.t + LA.bok * p.c; d[i + 1] = p.py - E.y0 - LA.wz * p.c + LA.bok * p.t; d[i + 2] = p.z + LA.gora; d[i + 3] = LA.r; d[i + 4] = barwa[0]; d[i + 5] = barwa[1]; d[i + 6] = barwa[2]; d[i + 7] = LA.moc;
  }
  function lampyStatku(p, w, nr) {
    const zn = p.zwrot, r = 11 * Math.sqrt(w.skala), blisko = p.d < 14000 * w.skala, przodem = (E.s - p.s) * zn > 0, barwa = przodem ? REFLEKTOR : TYLNE; LA.gora = w.nad + w.wys * .35;
    LA.wz = zn * (przodem ? w.dziob * .84 : w.rufa * .94); LA.r = r * (przodem ? 1 : .8) * (blisko ? 1 : 1.5); LA.moc = (przodem ? 1 : .8) * (blisko ? 1 : 1.25);
    if (blisko) { LA.bok = w.szer * .72; lampa(p, barwa); LA.bok = -LA.bok; lampa(p, barwa); } else { LA.bok = 0; lampa(p, barwa); }
    if (p.zjazd < 1 && p.zjazd > .001 && Math.sin(BIEG.czas * 16 + nr) > 0) { LA.wz = 0; LA.gora += w.wys * .5; LA.r = r; LA.moc = 1.3; LA.bok = w.szer * 1.2; lampa(p, BURSZTYN); LA.bok = -LA.bok; lampa(p, BURSZTYN); }
  }
  /**
   * ŚWIATŁA PROWADZĄCE. Zwrotnica ma się czytać z daleka: szyna obwodu ma na krawędziach bursztynowe lampy, droga do miasta turkusowe, a błysk biegnie po nich w
   * stronę jazdy. Wybrany kierunek świeci pełną mocą, drugi słabo. Zapalają się 450 km przed zwrotnicą, a na końcu obwodu turkus prowadzi do miasta A.
   */
  const PROW = { od: 450000, narasta: 150000, obwod: 130000, gasnie: 40000, przed: 40, zjazd: 300000, r: 24, bok: 500, gora: -450 }, WP = [0, 0, 0], WX = [0, 0, 0], przelej = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const nrZwrotnicy = trasa.obwod ? nrPrzesla(trasa.sRozjazdu + 1) : 0;
  function prowadzaca(barwa, moc, i, czas) {
    const f = i / 7 - czas * 1.4, m = moc * (.4 + .6 * Math.exp(-6 * (f - Math.floor(f)))); D.x = WP[0] - E.x; D.y = WP[1] - E.y; D.z = WP[2] - E.z; if (LAMPY.ile >= LAMP_NAJWIECEJ || !wKadrze(80)) return;
    const d = LAMPY.d, k = LAMPY.ile++ * 8; d[k] = WP[0] - E.x0; d[k + 1] = WP[1] - E.y0; d[k + 2] = WP[2]; d[k + 3] = PROW.r; d[k + 4] = barwa[0]; d[k + 5] = barwa[1]; d[k + 6] = barwa[2]; d[k + 7] = m;
  }
  function prowadzaceLuku(od, ile, barwa, moc, czas, zwrot) {
    for (let i = od; i < od + ile; i++) { const e = LUK.elementy[i]; if (!e) return; for (let q = -1; q < 2; q += 2) { WX[0] = 0; WX[1] = q * PROW.bok; WX[2] = PROW.gora; wygnijPunkt(e, WX, WP); prowadzaca(barwa, moc, zwrot * (i - od), czas); } }
  }
  function prowadzaceToru(od, ile, barwa, moc, czas) {
    for (let i = Math.max(0, od); i < Math.min(przesla.length, od + ile); i++) { const p = przesla[i]; for (let q = -1; q < 2; q += 2) { const r = o.r + q * PROW.bok; WP[0] = r * p.c; WP[1] = r * p.t; WP[2] = Z_TORU + PROW.gora; prowadzaca(barwa, moc, i - nrZwrotnicy, czas); } }
  }
  function prowadzenie(czas, G, luk, u) {
    const O = trasa.obwod; if (!O || !G.jest || zamkniete() || !LUK.elementy.length) return;
    if (LUK.ileMostuA && LUK.mostAPodniesiony > .5 && (G.nr || luk)) { prowadzaceLuku(LUK.odMostuA, LUK.ileMostuA, TURKUS, .75, czas, 1); if (G.nr || G.zwrot > 0 && u > O.uPowrotu) return; }
    if (G.nr) return;
    if (G.zwrot < 0) { if (LUK.ileMostu && LUK.mostPodniesiony > .5) prowadzaceLuku(LUK.odMostu, LUK.ileMostu, TURKUS, .75, czas, 1); return; }
    const w = luk ? 1 - przelej((u - PROW.obwod + PROW.gasnie) / PROW.gasnie) : przelej((G.s - trasa.sRozjazdu + PROW.od) / PROW.narasta), a = LUK.podniesiona;
    if (w > 0 && (luk || G.s < trasa.sB)) {
      prowadzaceLuku(0, Math.ceil(PROW.obwod / K), BURSZTYN, w * (.28 + .72 * a), czas, 1); prowadzaceToru(nrZwrotnicy, 857 - 800, TURKUS, w * (1 - .72 * a), czas); prowadzaceToru(nrZwrotnicy - PROW.przed, PROW.przed, a > .5 ? BURSZTYN : TURKUS, w * .75, czas);
    }
    if (luk) { const z = przelej((u - O.uZjazdu + PROW.zjazd) / PROW.narasta); if (z > 0) prowadzaceLuku(LUK.odZjazdu, LUK.odLacznic - LUK.odZjazdu, TURKUS, z, czas, -1); }
  }
  const POD_GRACZEM = czesci.get(platforma), DUZA = platforma === 'platforma-atlas', PROMIEN = POD_GRACZEM.polowa + 125, FALA_GRACZA = POD_GRACZEM.polowa * 34 / 37, MOC_GRACZA = DUZA ? opis.fala.moc.atlas : { ...opis.fala.moc.mala, pelna: opis.fala.moc.atlas.pelna };      // cewki pasa głównego są szerokie i jacht ma je tuż przy kamerze
  /** Platforma gracza: G = { jest, x, y, z, kurs, kat, s, pod } względem środka ringu, `pod` — jej stała wysokość względem osi toru. */
  function platformaGracza(G) {
    if (!G.jest) return;
    const dx = G.x - E.x, dy = G.y - E.y, dz = G.z - E.z; D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(PROMIEN)) return;
    if (G.nr >= 10 && !G.lad) { platformaPokladu(G, dx, dy, dz); return; }
    const luk = G.luk, d = Math.sqrt(dx * dx + dy * dy + dz * dz), i = Math.max(0, Math.min(przesla.length - 1, nrPrzesla(luk && G.zwrot > 0 ? trasa.sRingu(G.s) : G.sr))), pr = przesla[i];
    R.x = G.x - E.x0; R.y = G.y - E.y0; R.z = G.z; R.kurs = G.kurs; R.s = drogaGracza(G.s); R.kat = G.kat; R.warstwa = luk ? -1 : pr.cien; R.xp = luk ? 0 : G.sr - pr.s; R.skala = 1; R.tryb = luk ? TRYB.wiraz + MIEJSCE_GRACZA : 0; R.bok = !luk && G.zwrot < 0 ? POD_PRAD : 0;
    if (luk) { LUK.gracz(G.kat, G.przechyl); R.rodzaj = RODZAJ.platforma; }
    else R.rodzaj = (G.sr > sTunelu && G.z - G.pod > -2900 ? RODZAJ.rampa : RODZAJ.platforma) + pr.swiatla;
    // tor główny pod miastem A i rampa portu: światła przęsła, w którym jest platforma, a nad dnem kanału jego światło
    if (G.nr && !luk && G.sr < trasa.sA) { const q = SIEC.przesloA(G.sr), nadDnem = G.z - G.pod > -2900; R.warstwa = -2; R.xp = G.sr - q.s; R.rodzaj = nadDnem ? RODZAJ.rampa + q.swiatla : RODZAJ.platforma + q.swiatla; }
    D.min = Math.max(0, d - PROMIEN + 100); D.max = d + PROMIEN - 100; D.a = 1.4 * PR.a; D.b = PR.b; D.c = 1e8; poziomy(POD_GRACZEM);
  }

  /** Platforma gracza na lewym pokładzie, w zjeździe i w komorze; `kat` niesie miejsce 0 bufora, `bok` 0 zostawia ruchome palce. */
  function platformaPokladu(G, dx, dy, dz) {
    const { g } = SIEC.odcinekDrogi(G.s); if (g === null) return; const d = Math.sqrt(dx * dx + dy * dy + dz * dz), bok = Math.sqrt(G.x * G.x + G.y * G.y) - o.r;
    R.x = G.x - E.x0; R.y = G.y - E.y0; R.z = G.z; R.kurs = G.kurs; R.s = drogaGracza(G.s); R.kat = 0; R.xp = 0; R.skala = 1; R.tryb = TRYB.wiraz + MIEJSCE_GRACZA; R.bok = 0; R.rodzaj = SIEC.oswietl(RODZAJ.platforma, g, false, G.sr, bok, PROMIEN, G.pod);
    LUK.jedzie(MIEJSCE_GRACZA, G.kat, bok, SIEC.SW.dy, SIEC.SW.dz); D.min = Math.max(0, d - PROMIEN + 100); D.max = d + PROMIEN - 100; D.a = 1.4 * PR.a; D.b = PR.b; D.c = 1e8; poziomy(POD_GRACZEM);
  }

  // ── Światło: cewki pod platformami, pole jarzm, prąd w łękach, para ──
  /** typ: 0 — cewki, 1 — otoczenie (pole i prąd), 2 — para. Pola egzemplarza mają tu inne znaczenie, opis w `swiatloToru.js`. */
  const W = { x: .5, y: .5, z: .5, ds: .5, polowa: .5, tyl: .5, przod: .5, moc: .5, pas: .5, skala: .5 };
  function dodajSwiatlo(g, p, typ, tryb) {
    const l = L.swiatlo; if (!g) return; if (l.ile >= l.max) { l.brak++; return; }
    const d = l.d; let i = l.ile++ * POLA; d[i] = W.x - E.x0; d[++i] = W.y - E.y0; d[++i] = Z_TORU + W.z; d[++i] = p.kurs; d[++i] = p.s - E.s0; d[++i] = W.ds; d[++i] = W.polowa; d[++i] = W.tyl;
    d[++i] = g[0]; d[++i] = g[1]; d[++i] = W.przod; d[++i] = W.moc; d[++i] = W.skala; d[++i] = tryb; d[++i] = W.pas; d[++i] = typ; stan.trojkaty += g[1] / 3;
  }
  function wKadrzePrzeslo(p, r) { W.x = o.r * p.c; W.y = o.r * p.t; W.z = 0; D.x = W.x - E.x; D.y = W.y - E.y; D.z = Z_TORU - E.z; return wKadrze(r); }
  const F = opis.fala, FALA_KOLEJKI = { tyl: opis.fala.moc.mala.przod, przod: opis.fala.moc.mala.tyl, pelna: opis.fala.moc.mala.pelna };      // warstwa `fala` małej szyny jest pasem pod prąd
  /**
   * Cewki pod jedną platformą: `p` = { s }, `m` — zasięgi z `opis.fala.moc`, `pas` 0 główny, .5 wewnętrzny, 1 zewnętrzny (pod prąd). `powrot` — szyny
   * od planety: tam 0 to wielki pas, .5 mały z naprzeciwka, 1 dolny.
   */
  function falaPojazdu(p, polowa, m, pas, powrot = false, wstecz = pas === 1, zwrot = 1) {
    if (powrot) return falaPowrotu(p, polowa, m, pas, wstecz);
    const s = p.s, zapas = pas === 1 ? 180 : 0, dal = polowa * F.polowa + (Math.max(m.tyl, m.przod) + zapas) * F.koniec, i1 = Math.min(przesla.length - 1, nrPrzesla(s + Math.max(dal, pas === 0 ? (zwrot > 0 ? p.przod : p.tyl) : 0)));
    const tyl = pas === 0 ? (zwrot > 0 ? p.tyl : p.przod) : 0;      // efekt pędu świeci dalej niż sama fala
    W.polowa = polowa; W.tyl = m.tyl + zapas; W.przod = m.przod + zapas; W.moc = m.pelna; W.pas = pas; W.skala = 1;
    for (let i = Math.max(0, nrPrzesla(s - Math.max(dal, tyl))); i <= i1; i++) {
      const q = przesla[i]; const os = pas === 0 && q.szyna >= 0 && !nisko, szyna = os ? q.czesci[q.szyna] : q.plaska; if (pas === 0 && q.s > trasa.sRampy || !wKadrzePrzeslo(q, os ? 5200 : 2300)) continue;
      W.ds = s - q.s; dodajSwiatlo(szyna?.dodatki?.fala, q, typCewek(q.tunel, zwrot), os ? TRYB.rampa : TRYB.prosto);
    }
  }
  /** Platforma jedzie torem głównym na −3600, pod opadającą szyną zejścia: świecą jej cewki szyny przęsła, nie zejścia. */
  let nisko = false; const falaPrzeslaA = (p, ds, g) => { if (!wKadrzePrzeslo(p, 2300)) return; W.ds = ds; W.skala = p.skala; dodajSwiatlo(g, p, typCewek(true, nagZwrot), TRYB.prosto); W.skala = 1; }; let nagZwrot = 1;
  /** Fala pod platformą, która jedzie torem głównym pod miastem A, na rampie portu albo przez Bramę: { sr, przod, tyl, zwrot }. */
  function falaTunelu(q, polowa, m) {
    W.polowa = polowa; W.tyl = m.tyl; W.przod = m.przod; W.moc = m.pelna; W.pas = 0; W.skala = 1; nagZwrot = q.zwrot; SIEC.falaPodMiastem(q.sr, polowa, m, q.zwrot, q.przod, q.tyl, falaPrzeslaA);
    if (q.zwrot < 0 && q.sr < SIEC.M.stopa + 12000) SIEC.falaSzyn(SIEC.szynyRampy, q.sr, polowa, m, 0, q.zwrot, q.przod, q.tyl);
    if (q.sr > trasa.sA - 30000) { nisko = true; NAP.s = q.sr; NAP.przod = q.przod; NAP.tyl = q.tyl; falaPojazdu(NAP, polowa, m, 0, false, false, q.zwrot); nisko = false; }
  }
  /** `gracz` — platforma gracza: razem z falą idzie po szynie efekt pędu, więc kierunek niesie typ warstwy, a nie zamienione zasięgi. */
  function falaPowrotu(p, polowa, m, pas, wstecz, gracz = null) {
    const s = p.s, zapas = wstecz && !gracz ? 180 : 0, zamien = wstecz && !gracz, dal0 = polowa * F.polowa + (Math.max(m.tyl, m.przod) + zapas) * F.koniec, dal = gracz ? Math.max(dal0, gracz.tyl) : dal0, przed = gracz ? Math.max(dal0, gracz.przod) : dal0, i1 = Math.min(przesla.length - 1, nrPrzesla(s + dal));
    W.polowa = polowa; W.tyl = (zamien ? m.przod : m.tyl) + zapas; W.przod = (zamien ? m.tyl : m.przod) + zapas; W.moc = m.pelna; W.pas = pas; W.skala = 1;
    for (let i = Math.max(0, nrPrzesla(s - przed)); i <= i1; i++) { const q = przesla[i]; if (!q.powrot || !wKadrzePrzeslo(q, 6000)) continue; W.ds = s - q.s; dodajSwiatlo(q.powrot.dodatki?.fala, q, gracz ? typCewek(false, -1) : 0, TRYB.prosto); }
  }
  /** Typ warstwy cewek dla karty (`swiatloToru.js`): ułamek .25 to tunel, minus — platforma jedzie ku malejącemu X przęsła. */
  const typCewek = (tunel, zwrot) => (zwrot > 0 ? (tunel ? .25 : 0) : tunel ? -1.25 : -1);
  /** Fala pod platformą gracza na obwodzie i na moście powrotu: te same cewki na wygiętych szynach. */
  function falaObwodu(G, polowa, m) {
    const u = G.u, dal = Math.max(polowa * F.polowa + Math.max(m.tyl, m.przod) * F.koniec, G.przod, G.tyl) + 1000;
    W.polowa = polowa; W.tyl = m.tyl; W.przod = m.przod; W.moc = m.pelna; W.pas = 0; W.z = 0;
    for (let i = 0; i < LUK.elementy.length; i++) {
      const e = LUK.elementy[i]; if (!e.szyna || Math.abs(e.u - u) > dal || e.ruchoma && LUK.podniesienie(e) < .5) continue; D.x = e.x - E.x; D.y = e.y - E.y; D.z = e.z - E.z; if (!wKadrze(1200)) continue;
      const l = L.swiatlo, g = e.szyna.dodatki.fala; if (l.ile >= l.max) { l.brak++; return; }
      const d = l.d; let k = l.ile++ * POLA; d[k] = e.x - E.x0; d[++k] = e.y - E.y0; d[++k] = e.z; d[++k] = e.kurs; d[++k] = e.u - uGracza0 + DROGA_OBWODU; d[++k] = u - e.u; d[++k] = polowa; d[++k] = m.tyl;
      d[++k] = g[0]; d[++k] = g[1]; d[++k] = m.przod; d[++k] = m.pelna; d[++k] = e.skala; d[++k] = e.tryb; d[++k] = 0; d[++k] = typCewek(false, G.zwrot); stan.trojkaty += g[1] / 3;
    }
    if (G.nr) {      // most na tor główny: schodzi z pasa powrotnego i kończy w szynie głównej
      const w = DROGA_MOSTU_A - G.u; NAP.s = G.sr; NAP.przod = G.przod; NAP.tyl = G.tyl; if (w < dal) falaPowrotu(NAP, polowa, m, 0, true, G); if (w > MOST_POWROTU.koniec - dal) { nisko = true; falaPojazdu(NAP, polowa, m, 0, false, false, -1); nisko = false; } return;
    }
    if (G.zwrot < 0) {      // most: jego początek leży w szynie pasa głównego, koniec w powrotnej
      const w = G.s - S_POWROTU, P = trasa.powrot; NAP.s = G.sr; NAP.przod = G.przod; NAP.tyl = G.tyl;
      if (w < P.wMostu + dal) falaPojazdu(NAP, polowa, m, 0, false, false, -1); if (w > P.wPasa - dal) falaPowrotu(NAP, polowa, m, 0, true, G); return;
    }
    // na pasie powrotnym leży ta sama szyna co dla reszty ruchu, a gracz jedzie nią pod prąd drogi ringu
    if (u > trasa.obwod.uPowrotu - dal && u < trasa.obwod.uZjazdu + dal) { NAP.s = trasa.obwod.naRing(u); falaPowrotu(NAP, polowa, m, 0, true, G); }
  }
  /** Fala pod statkiem na łącznicy: szyna tego przęsła i sąsiednich. */
  function falaLacznicy(p, polowa, m) {
    const dal = polowa * F.polowa + Math.max(m.tyl, m.przod) * F.koniec + 1000; W.polowa = polowa;
    for (let i = LUK.odLacznic; i < LUK.elementy.length; i++) {
      const e = LUK.elementy[i]; if (e.lacznica !== p.lacznica || !e.szyna || Math.abs(e.s - p.s) > dal) continue; D.x = e.x - E.x; D.y = e.y - E.y; D.z = e.z - E.z; if (!wKadrze(1200)) continue;
      const l = L.swiatlo, g = e.szyna.dodatki.fala; if (l.ile >= l.max) { l.brak++; return; }
      const d = l.d; let k = l.ile++ * POLA; d[k] = e.x - E.x0; d[++k] = e.y - E.y0; d[++k] = e.z; d[++k] = e.kurs; d[++k] = e.u - uGracza0 + DROGA_OBWODU; d[++k] = p.s - e.s; d[++k] = polowa; d[++k] = m.tyl;
      d[++k] = g[0]; d[++k] = g[1]; d[++k] = m.przod; d[++k] = m.pelna; d[++k] = e.skala; d[++k] = e.tryb; d[++k] = 1; d[++k] = 0; stan.trojkaty += g[1] / 3;
    }
  }
  const NAP = { s: .5, przod: 0, tyl: 0 };
  /** Fala na szynie rampy i zjazdu za Koroną pod platformą w drodze ringu `s`. */
  function falaRampy(s, polowa, m, zwrot) {
    W.polowa = polowa; W.tyl = m.tyl; W.przod = m.przod; W.moc = m.pelna; W.pas = 0;
    for (let i = 0; i < rampa.length; i++) { const p = rampa[i]; if (p.id !== 'szyny-rampa' || Math.abs(p.s - s) > 7000 || !wKadrzePrzeslo(p, 4500)) continue; W.ds = s - p.s; W.skala = p.skala; dodajSwiatlo(p.czesc.dodatki?.fala, p, typCewek(true, zwrot), TRYB.rampa); }
  }
  function swiatla21(G) {
    for (let i = 0; i < ile; i++) {
      const p = pojazdy[i]; if (!p.widac || !p.swieci || p.d > 60000 * PR.q * Math.min(1.5, p.wzor.skala)) continue; const w = p.wzor, m = F.moc[w.moc], P = p.pas;
      if (p.siec !== null) { if (p.kolejki) SIEC.falaSzyn(p.siec.szynyKolejki, p.s, w.polowa, FALA_KOLEJKI, 1, 1); else SIEC.falaSzyn(p.siec.szyny, p.s, w.polowa, F.moc.mala, 0, p.zwrot); continue; }
      if (p.lacznica >= 0) falaLacznicy(p, w.polowa, m); else if (P.nowy) falaPojazdu(p, w.polowa, m, P.wielki ? 0 : P.z ? 1 : .5, true, P.zwrot < 0);
      else if (p.zjazd > .5) falaPojazdu(p, w.polowa, m, P.zwrot > 0 ? .5 : 1); else { falaCudza(p, w.polowa, m); if (p.pas === PAS_GOSCI && p.s > trasa.sRampy) falaRampy(p.s, w.polowa, m, p.zwrot); }
    }
    if (G.lad) { /* Cewki na lądzie są dopisywane razem z widoczną szyną. */ }
    else if (G.swieci && G.nr >= 10) { const { g } = SIEC.odcinekDrogi(G.s); if (g !== null) { SIEC.falaSzyn(g.szyny, G.sr, FALA_GRACZA, MOC_GRACZA, 0, 1, G.przod, G.tyl); if (G.sr > g.q.bokDrogi[g.q.bokDrogi.length - 1][0] - 12000) falaTunelu(G, FALA_GRACZA, MOC_GRACZA); } }
    else if (G.swieci && G.nr && !G.luk) falaTunelu(G, FALA_GRACZA, MOC_GRACZA);
    else if (G.swieci && G.luk) falaObwodu(G, FALA_GRACZA, MOC_GRACZA);
    else if (G.swieci) {
      NAP.s = G.sr; NAP.przod = G.przod; NAP.tyl = G.tyl; falaPojazdu(NAP, FALA_GRACZA, MOC_GRACZA, 0, false, false, G.zwrot);
      if (E.wTunelu || E.naRampie) falaRampy(G.sr, FALA_GRACZA, MOC_GRACZA, G.zwrot);
    }
    const zas = Math.min(PR.w, 60000), i0 = Math.max(0, nrPrzesla(E.s - zas)), i1 = Math.min(przesla.length - 1, nrPrzesla(E.s + zas));
    W.polowa = 900; W.tyl = W.przod = W.pas = 0; W.moc = W.skala = 1;
    for (let i = i0; i <= i1; i++) {
      const p = przesla[i], c = p.czesci[p.efekt]; if (!c || p.tunel && !(E.wTunelu || E.portal) || !p.tunel && (E.naRampie || E.zamknieteA) || !wKadrzePrzeslo(p, p.promien)) continue;
      W.z = p.dz[p.efekt]; W.ds = (G.luk ? 1e9 : G.sr) - p.s; if (G.swieci && Math.abs(W.ds) < 16000) dodajSwiatlo(c.dodatki.fala, p, 1, TRYB.prosto);
      if (Math.abs(p.s - E.s) < PROGI_TORU.para * PR.q) dodajSwiatlo(c.dodatki.para, p, 2, TRYB.prosto);
    }
    mglaCzol();
  }

  /**
   * Wielki pas powrotny ma prędkość 22 km/s, a gracz jedzie nim do 90, więc przed nim nie może być nikogo. Statek rozpoznaje się po chwili wjazdu na pas:
   * znikają te, które wjechały przed `pustyDo`. Dzieje się to, gdy gracz jest na łuku ponad 170 km od ringu i pasa nie widać. Za nim, dalej niż sięga
   * rysunek, ruch wraca, a po puszczeniu okrętu próg zostaje, więc nikt nie wyskakuje.
   */
  const PUSTO = { od: 290000, za: 150000 };
  function oproznijPowrot(czas, G, luk, u) {
    const O = trasa.obwod; if (!O) return; if (pustyDo > czas) pustyDo = -Infinity;      // zegar gry ruszył od nowa
    if (!G.jest || G.lad) return;
    if (G.zwrot < 0) { const p = trasa.ruch.pasy.powrotny, s = G.sr + PUSTO.za; pustyDo = s >= p.s1 ? czas : czas - p.calosc + trasa.ruch.czasDo('powrotny', s); return; }      // z miasta B: pas pusty od chwili, gdy platforma stoi na stacji, 600 km dalej za tunelem
    if (!luk) { if (G.sr < trasa.sA) pustyDo = -Infinity; return; }
    if (u < PUSTO.od) return;
    const p = trasa.ruch.pasy.powrotny, s = (u < O.uPowrotu ? O.sPowrotu + O.uPowrotu - u : O.naRing(u)) + PUSTO.za; pustyDo = s >= p.s1 ? czas : czas - p.calosc + trasa.ruch.czasDo('powrotny', s);
  }
  /** Cienie szyn, statków kolejki i platformy gracza na płycie lewego pokładu. */
  function cieniePokladu(G) {
    SIEC.cienie(KSZTALT_CIENIA, pojazdy, ile); if (!G.jest || G.nr < 10 || G.lad || SIEC.NAD.pod || G.z < -700 || KSZTALT_CIENIA === null) return;
    const bok = Math.sqrt(G.x * G.x + G.y * G.y) - o.r, dol = G.z - G.pod - 448 - POKLAD_Z, C = SIEC.C; C.s = G.sr; C.bok = bok; C.a = PROMIEN - 160; C.b = POD_GRACZEM.pudlo[4] * .8; C.dol = Math.max(0, dol); C.gora = Math.max(60, dol + (G.pusta ? 160 : 420)); C.moc = .72; SIEC.cienRzeczy(KSZTALT_CIENIA);
  }
  const KSZTALT_CIENIA = czesci.get('cien')?.dodatki?.fala ?? null, POKLAD_Z = -842;
  const LAD = lad ? utworzSzynyLadu({ trasa, czesci, LUK, N: { D, R, E, PR, stan, wKadrze, poziomy, TRYB, RODZAJ, PROGI_TORU, cewki: cewkiLadu } }) : null;
  function cewkiLadu(g) {
    const l = L.swiatlo;
    if (!g) return;
    if (l.ile >= l.max) { l.brak++; return; }
    const d = l.d; let k = l.ile++ * POLA;
    d[k] = R.x; d[++k] = R.y; d[++k] = R.z; d[++k] = R.kurs;
    d[++k] = R.s; d[++k] = DROGA_LADU - R.s; d[++k] = FALA_GRACZA; d[++k] = MOC_GRACZA.tyl;
    d[++k] = g[0]; d[++k] = g[1]; d[++k] = MOC_GRACZA.przod; d[++k] = MOC_GRACZA.pelna;
    d[++k] = R.skala; d[++k] = R.tryb; d[++k] = 0; d[++k] = typCewek(false, 1);
    stan.trojkaty += g[1] / 3;
  }
  /** Wszystkie listy klatki. `skala` — wielkość kadru względem 1080 wierszy i 50°, `v` — prędkość oka [m/s]. */
  function zbuduj(czas, G, skala = 1, v = 0) {
    miejsceNaLuku(trasa, G.s, G); const { luk, u: uG } = G; uGracza0 = luk && !G.lad ? K * Math.round(uG / K) : 0; wraca = G.jest && G.zwrot < 0 && !G.nr;
    // na obwodzie gracz nikomu na pasie głównym nie przeszkadza, a wielki pas powrotny opróżnia się dla niego (`oproznijPowrot`)
    BIEG.s = G.jest && !luk && !wraca && G.nr < 4 ? G.sr : NaN; pierwszenstwo = G.priorytet !== false; oproznijPowrot(czas, G, luk, uG);
    for (let i = 0; i < rytmiczne.length; i++) { const c = rytmiczne[i]; c.wygas = .49 * c.rytm.sila * wygaszenie(v, c.rytm.okres); }
    for (let i = 0; i < wszystkie.length; i++) wszystkie[i].ile = wszystkie[i].brak = 0;
    stan.trojkaty = stan.przesla = stan.pojazdy = stan.drzewa = 0;
    PR.q = Math.max(.8, Math.min(1.5, skala)); PR.a = PROGI_TORU.pelny * PR.q;
    // z osi toru przęsła nachodzą na siebie i średni model sięga aż do wstęgi, a z boku każde widać osobno i małe
    const zBoku = Math.min(1, Math.max(0, (E.odToru - 12000) / 20000)); PR.b = PROGI_TORU.sredni * PR.q * (1 - .45 * zBoku);
    // Przęsło daleko przed okiem ma na ekranie 1892 · h / d²: h to odległość oka od toru, a z osi toru bok jego konstrukcji (z zapasem 3,6 km).
    PR.w = stan.progWstegi = Math.max(40000, Math.min(700000, 1650 * PR.q * Math.sqrt(Math.max(3600, E.odToru))));
    przeslaToru(); obwodToru(); czolaMiast(); rampaToru(); klapaKolejki();
    if (SIEC !== null) SIEC.klatka(czas, goscie, przezOtwor, G.jest && G.nr >= 10 && !G.lad && G.jedzie && !G.pusta && G.v !== 0);
    if (LAD && !zamkniete()) LAD.klatka(G, Math.max(FALA_GRACZA * F.polowa + Math.max(MOC_GRACZA.tyl, MOC_GRACZA.przod) * F.koniec, G.przod, G.tyl) + 1000);
    platformaGracza(G); ruch(czas); if (SIEC !== null) cieniePokladu(G); prowadzenie(czas, G, luk, uG); swiatla21(G); wstegaToru();
    stan.brak = 0; for (let i = 0; i < wszystkie.length; i++) stan.brak += wszystkie[i].brak;
    return L;
  }
  /** Najbliższe pojazdy do `zasieg` metrów od oka, od najbliższego: referencje w `cel` (stała tablica), zwraca liczbę. */
  function najblizsze(cel, zasieg) {
    let n = 0;
    for (let i = 0; i < ile; i++) {
      const p = pojazdy[i]; if (!p.widac || p.d > zasieg || n === cel.length && p.d >= cel[n - 1].d) continue;
      let k = n < cel.length ? n++ : n - 1; for (; k > 0 && cel[k - 1].d > p.d; k--) cel[k] = cel[k - 1]; cel[k] = p;
    }
    return n;
  }
  return { L, LUK, LAMPY, SIEC, LAD, drogaGracza, stan, goscie, czola, najblizsze, oko: E, progi: PR, przesla, rampa, jarzmaB, ustawOko, zbuduj, pojazdy, ilePojazdow: () => ile, stosunek, nrPrzesla };
}

/** Otoczenie przęsła jako klucz: te same części = ta sama mapa cienia i ta sama wstęga. */
export const kluczPrzesla = (ids) => ids.join('+');
