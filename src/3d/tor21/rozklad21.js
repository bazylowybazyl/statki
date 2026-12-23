// TOR SZYBKIEGO RUCHU: co stoi na torze i w której postaci (czyste, bez three). Co klatkę powstają listy egzemplarzy: przęsła,
// rampa, platformy, statki i światło cewek. Duże liczby zostają tutaj w double, na kartę idą metry od początku przy oku.
//
// POZIOMY. Próg jest odległością PIKSELA od oka, nie środka przęsła: w pasie progu (± `pas`) przęsło stoi w obu listach, a karta
// dzieli piksele szumem według ich własnej odległości. Granica poziomów stoi więc w kadrze w jednym miejscu także przy 30 km/s
// i nic nie wyskakuje, gdy zmienia się lista. Listy „P” mają materiał z odrzucaniem pikseli, pozostałe nie płacą za niego.
// CZOŁA MIAST (`opis.czola`) to po kilka wielkich części w osiach krawędzi. Mają własne siatki na każdy poziom, bo w puli każdy egzemplarz
// płaci za największą część, i własne, dalsze progi.
//   0 pełny → 1 średni → 2 daleki → wstęga (przęsło wyciągnięte z przekroju; od miejsca, w którym całe przęsło ma na ekranie ~1 px)
import { KLAPA_KOLEJKI, PASY_TORU, PRZESLO_BRAMY, Z_TORU } from '../../game/tor21/trasa21.js';
import { WARSTW } from './geometria21.js';
export { PRZESLO_BRAMY, Z_TORU };

/** Liczb na egzemplarz: x y z kurs | sEgz pochylenie progBliski progDaleki | od ile warstwaCienia xWPrzesle | skala tryb bok rodzaj. */
export const POLA = 16;
/** Wzór o okresie `okres` [m] miga albo pozornie się cofa, gdy klatka 1/60 s przejeżdża ponad jego połowę (reguła `rozmycie-ruchu`). */
export function wygaszenie(v, okres) { const t = Math.min(1, Math.max(0, (v / 60 / okres - .5) / .5)); return t * t * (3 - 2 * t); }
/** Sposób ustawienia: prosto, wygięte po osi rampy, podpora rozciągana w pionie. Ułamek przy „prosto” to siła wygaszenia wsporników. */
export const TRYB = Object.freeze({ prosto: 0, rampa: 1, podpora: 2 });
/** Powierzchnia, a obok niej światło: + 8 · własne (0 — Słońce, 1… — zestaw linii tunelu) + 128 · poprzedniego przęsła + 2048 · następnego. */
export const RODZAJ = Object.freeze({ zwykly: 0, fabryka: 1, statek: 2, szyny: 3, wstega: 4, platforma: 5, rampa: 6, czolo: 7 });
export const PROGI_TORU = Object.freeze({ pelny: 11500, sredni: 70000, szyny: 26000, pas: .05, statek: 4600, statekSredni: 15000, statekKoniec: 95000, szklo: 21000, para: 16000, czoloPelne: 26000, czoloSrednie: 300000, czoloKoniec: 4000000, paraCzola: 45000 });
const NIC = 1e9;
/** W tunelu i przez jego portal widać oś aż tam, gdzie łuk ringu chowa ją za ścianą. Bliżej ucięty tunel miał na końcu czarną dziurę. */
const ZASIEG_TUNELU = 215000;
/** [m] szyny za zjazdem pustych platform, już pod dnem kanału: platforma znika na niej poza wzrokiem (`PLATFORMA_TORU.znika`). */
const POD_MIASTEM = 9000;

export function lista(ile) { return { d: new Float32Array(ile * POLA), ile: 0, max: ile, brak: 0 }; }

/**
 * `czesci` — id → { rodzaj, modul, pudlo, dlugosc }, `opis` — tor21.json, `swiatla` — id → nr zestawu linii (tunel),
 * `warstwy` — klucz otoczenia (`kluczPrzesla`) → warstwa mapy cienia, `platforma` — część pod okrętem gracza.
 */
export function utworzRozklad({ trasa, opis, czesci, swiatla = {}, warstwy = {}, platforma = 'platforma-atlas' }) {
  const { o } = trasa, K = o.krok, N0 = opis.pierwsze ?? 0, N1 = opis.koniec, sTunelu = trasa.sB, stosunek = (trasa.sKorony - trasa.sRampy) / opis.rampa.dlugosc;
  const L = { pelne: new Map(), pelneP: new Map(), szklo: new Map(), ekrany: new Map(), sredni: lista(320), sredniP: lista(320), daleki: lista(1900), dalekiP: lista(900), wstega: lista(1700), swiatlo: lista(760), drzewa: lista(260), czola: new Map() };
  const rytmiczne = []; for (const c of czesci.values()) { c.wygas = 0; if (c.rytm?.sila > .4) rytmiczne.push(c); }
  for (const [id, c] of czesci) { L.pelne.set(id, c.pelne = lista(c.ile0 ?? 12)); L.pelneP.set(id, c.pelneP = lista(c.ile0 ?? 12)); if (c.szklo) L.szklo.set(id, c.lSzklo = lista(40)); if (c.ekrany) L.ekrany.set(id, c.lEkrany = lista(40)); }
  for (const [id, c] of czesci) if (c.rodzaj === 'czolo') { L.czola.set(id, c.lCzola = { srednie: lista(1), dalekie: lista(1) }); }
  const wszystkie = [L.sredni, L.sredniP, L.daleki, L.dalekiP, L.wstega, L.swiatlo, L.drzewa, ...L.pelne.values(), ...L.pelneP.values(), ...L.szklo.values(), ...L.ekrany.values(), ...[...L.czola.values()].flatMap((q) => [q.srednie, q.dalekie])];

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
    p.czesci = p.ids.map((id) => czesci.get(id)); p.wstega = czesci.get('wstega:' + p.klucz) ?? null; p.szyna = p.naOsi.indexOf(true); p.efekt = p.czesci.findIndex((c, k) => k > 0 && c.rodzaj !== 'szyny' && c.dodatki);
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

  // ── Oko i widoczność ──
  const E = { x: 0, y: 0, z: 0, s: 0, bok: 0, odToru: 0, x0: 0, y0: 0, s0: 0, sektor: NaN, wTunelu: false, naRampie: false, blisko: false, stozek: false, px: 0, py: 0, pz: 0, tg: 0 };
  const stan = { trojkaty: 0, przesla: 0, pojazdy: 0, brak: 0, progWstegi: 0 };
  function ustawOko(x, y, z, cam) {
    const r = Math.sqrt(x * x + y * y); let s = (o.kat - Math.atan2(y, x)) * o.r; const srodek = (N0 + N1) / 2 * K; s -= o.obwod * Math.round((s - srodek) / o.obwod);
    E.x = x; E.y = y; E.z = z; E.s = s; E.bok = r - o.r; E.odToru = Math.sqrt(E.bok * E.bok + (z - Z_TORU) ** 2);
    const k = Math.max(N0, Math.min(N1, Math.round(s / K)));
    if (k !== E.sektor) { E.sektor = k; E.s0 = k * K; const a = o.kat - E.s0 / o.r; E.x0 = o.r * Math.cos(a); E.y0 = o.r * Math.sin(a); }
    // Tunel i rampa leżą w kadłubie: widać je z wnętrza, z otwartego toru przez portal i z kanału przez otwór w jego dnie.
    const nad = z - Z_TORU, wPrzekroju = Math.abs(E.bok) < 3000 && nad > -760 && nad < 930, wysRampy = s > trasa.sRampy - 500 && s < trasa.sPustych + 12000 && Math.abs(E.bok) < 1540 && z > -2760 && z < 1500;
    E.wTunelu = wPrzekroju && s > sTunelu - 200 && s < N1 * K; E.naRampie = wysRampy;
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
      const p = przesla[i]; if (p.tunel ? !(E.wTunelu || E.portal || (E.naRampie && Math.abs(p.s - E.s) < 16000)) : E.wTunelu && E.s > sTunelu + 90000 || E.naRampie) continue;
      const X = o.r * p.c, Y = o.r * p.t, dx = X - E.x, dy = Y - E.y, dz = Z_TORU - E.z;
      D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(p.promien)) continue;
      D.ex = -(dx * p.t - dy * p.c); D.ey = -(dx * p.c + dy * p.t); D.ez = -dz; D.sk = 1; odleglosci(p.pudlo);      // przód stycznej to (sin a, −cos a)
      const wP = p.tunel ? wT : w; if (D.min > wP * (1 + P)) continue;
      stan.przesla++;
      R.x = X - E.x0; R.y = Y - E.y0; R.z = Z_TORU; R.kurs = p.kurs; R.s = p.s - E.s0; R.kat = 0; R.warstwa = p.cien; R.xp = 0; R.skala = 1; R.tryb = 0; R.bok = 0;
      const n0 = D.min, n1 = D.max;
      for (let k = 0; k < p.ids.length; k++) {
        const c = p.czesci[k]; R.tryb = p.naOsi[k] ? TRYB.rampa : c.wygas; R.z = Z_TORU + p.dz[k]; R.rodzaj = (c.rodzaj === 'szyny' ? RODZAJ.szyny : p.fabryka ? RODZAJ.fabryka : RODZAJ.zwykly) + p.swiatla; D.min = n0; D.max = n1;
        // szyny są w każdym kadrze i mają tylko 14 tys. trójkątów: pełne sięgają dalej, a dalekie wchodzą dopiero ze wstęgą;
        // tak samo dalej sięga lekkie otoczenie (`zasieg` z liczby trójkątów, Struna ma ich 9 tys.)
        const szyny = c.rodzaj === 'szyny'; D.a = szyny ? PROGI_TORU.szyny * PR.q : Math.min(PROGI_TORU.szyny * PR.q, a * c.zasieg); D.b = szyny ? Math.min(wP, 90000) : Math.min(b, wP); D.c = p.tunel ? NIC : w; poziomy(c);
        // drzewa jadą z pełnym modelem: ten sam próg, ich miejsca leżą w buforze [R.od, R.od + R.ile)
        if (c.drzewa && n0 < D.a * (1 + P)) { R.od = c.drzewa[0]; R.ile = c.drzewa[1]; D.od = 0; D.po = D.a; dopisz(L.drzewa); stan.trojkaty += 2 * c.drzewa[1]; stan.drzewa += c.drzewa[1]; }
        D.od = 0; if (c.szklo && n0 < PROGI_TORU.szklo * PR.q) { D.po = PROGI_TORU.szklo * PR.q; dopisz(c.lSzklo); stan.trojkaty += c.szklo; }
        if (c.ekrany && n0 < b) { D.po = NIC; dopisz(c.lEkrany); }
      }
    }
  }
  function wstegaToru() {
    const { w } = PR, P = PROGI_TORU.pas;
    for (let i = 0; i < przesla.length; i++) {
      const p = przesla[i]; if (p.tunel || E.wTunelu && E.s > sTunelu + 90000 || E.naRampie) continue;
      const X = o.r * p.c, Y = o.r * p.t, dx = X - E.x, dy = Y - E.y, dz = Z_TORU - E.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      D.x = dx; D.y = dy; D.z = dz; if (d + 3700 < w * (1 - P) || !wKadrze(p.promien)) continue;
      const q = p.wstega; if (!q) continue;
      R.x = X - E.x0; R.y = Y - E.y0; R.z = Z_TORU; R.kurs = p.kurs; R.s = p.s - E.s0; R.kat = 0; R.od = q.pula[2][0]; R.ile = q.pula[2][1]; R.warstwa = -1; R.xp = 0; R.skala = 1; R.tryb = 0; R.bok = 0; R.rodzaj = RODZAJ.wstega;
      D.od = d - 3700 > w * (1 + P) ? 0 : w; D.po = NIC; dopisz(L.wstega); stan.trojkaty += q.trojkaty[2];
      const sz = p.czesci[0]; R.od = sz.pula[2][0]; R.ile = sz.pula[2][1]; R.rodzaj = RODZAJ.szyny; dopisz(L.wstega); stan.trojkaty += sz.trojkaty[2];
      if (p.szyna > 0) { const g = p.czesci[p.szyna]; R.od = g.pula[2][0]; R.ile = g.pula[2][1]; R.tryb = TRYB.rampa; dopisz(L.wstega); stan.trojkaty += g.trojkaty[2]; }
    }
  }
  function rampaToru() {
    if (!(E.wTunelu || E.naRampie) || E.s < trasa.sRampy - ZASIEG_TUNELU) return;
    for (const p of rampa) czescRampy(p);
  }
  function klapaKolejki() { if (!(E.wTunelu || E.naRampie || Math.abs(E.s - klapa.s) > 60000 || E.z < Z_TORU)) czescRampy(klapa); }
  function czescRampy(p) {
    const X = o.r * p.c, Y = o.r * p.t, z = Z_TORU + p.z, dx = X - E.x, dy = Y - E.y, dz = z + p.dz - E.z;
    D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(3200)) return;
    D.ex = -(dx * p.t - dy * p.c); D.ey = -(dx * p.c + dy * p.t); D.ez = -dz; D.sk = p.tryb === TRYB.podpora ? 1 : p.skala; odleglosci(p.pudlo);
    R.x = X - E.x0; R.y = Y - E.y0; R.z = z; R.kurs = p.kurs; R.s = p.s - E.s0; R.kat = 0; R.warstwa = -1; R.xp = p.s - p.pr.s; R.skala = p.skala; R.tryb = p.tryb; R.bok = 0;
    R.rodzaj = (p.tryb === TRYB.rampa ? RODZAJ.rampa : RODZAJ.zwykly) + p.pr.swiatla; D.a = PR.a; D.b = PR.b; D.c = 1e8; poziomy(p.czesc);
  }

  // ── Czoła miast ──
  const czola = Object.entries(opis.czola ?? {}).map(([nazwa, q], nr) => {
    const s = q.przeslo * K, a = o.kat - s / o.r, lista_ = q.czesci.map((id) => czesci.get(id)).filter(Boolean);
    return { nazwa, nr, s, c: Math.cos(a), t: Math.sin(a), kurs: a - Math.PI / 2, wTunel: s === sTunelu, czesci: lista_.map((c) => { const p = c.pudlo; return { c, sr: [(p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2], r: Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]) / 2 }; }) };
  });
  function czolaMiast() {
    const q = PR.q, P = PROGI_TORU.pas, a = PROGI_TORU.czoloPelne * q, b = PROGI_TORU.czoloSrednie * q;
    for (let i = 0; i < czola.length; i++) {
      const f = czola[i], zGlebi = E.wTunelu && E.s > f.s + 3000; if (E.wTunelu && !f.wTunel || E.naRampie) continue;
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
      const f = czola[i]; if (E.wTunelu || E.naRampie) continue; W.x = o.r * f.c; W.y = o.r * f.t; W.z = 0; W.ds = 0; const dx = W.x - E.x, dy = W.y - E.y, dz = Z_TORU - E.z;
      for (let k = 0; k < f.czesci.length; k++) {
        const e = f.czesci[k], m = e.sr; if (!e.c.dodatki?.para) continue; D.x = dx + m[0] * f.t + m[1] * f.c; D.y = dy - m[0] * f.c + m[1] * f.t; D.z = dz + m[2];
        if (Math.sqrt(D.x * D.x + D.y * D.y + D.z * D.z) - e.r < PROGI_TORU.paraCzola * PR.q && wKadrze(e.r)) dodajSwiatlo(e.c.dodatki.para, f, 2, TRYB.prosto);
      }
    }
  }

  // ── Platformy i statki ──
  const nazwy = (f) => Object.fromEntries(['jacht', 'liniowiec', 'kurier', 'fregata', 'niszczyciel'].map((n) => [n, czesci.get(f(n)) ?? null]));
  const PLATFORMY = nazwy((n) => 'platforma-' + n), PLATFORMY_WSTECZ = nazwy((n) => `platforma-${n}-pod-prad`), STATKI = nazwy((n) => 'statek-' + n);
  const pojazdy = [], goscie = []; let ile = 0;      // goscie: platformy pasa głównego z migawki { s, y, z, kat, rodzaj, v, swieci, pusta } (kolejka w wyrzutni), wypełnia je klej
  const wolny = () => pojazdy[ile] ?? (pojazdy[ile] = { s: 0, zwrot: 1, y: 0, rodzaj: '', v: 0, x: 0, py: 0, z: 0, c: 1, t: 0, d: 0, kat: 0, pas: 0, swieci: true, pusta: false, przod: 0, tyl: 0 });
  let pasTeraz = null; const zapisz = (s, rodzaj) => { const q = wolny(); q.s = s; q.rodzaj = rodzaj; q.zwrot = pasTeraz.zwrot; q.y = pasTeraz.y; q.v = pasTeraz.v; q.z = Z_TORU; q.kat = 0; q.pas = q.zwrot > 0 ? .5 : 1; q.swieci = true; q.pusta = false; ile++; };
  const zapiszGoscia = (g) => { const q = wolny(); q.s = g.s; q.rodzaj = g.rodzaj; q.zwrot = 1; q.y = g.y; q.v = g.v; q.z = g.z; q.kat = g.kat; q.pas = 0; q.swieci = g.swieci; q.pusta = g.pusta; ile++; };
  PLATFORMY.atlas = czesci.get('platforma-atlas');      // pusta platforma, z której zrezygnował gracz
  function ruch(czas) {
    ile = 0; const Z = PROGI_TORU.statekKoniec * PR.q, od = Math.max(N0 * K, E.s - Z), po = Math.min((N1 - 1) * K, E.s + Z);
    if (E.naRampie && !E.wTunelu && E.z > -2000) return;
    if (po > od) { pasTeraz = PASY_TORU.wewnetrzny; trasa.pojazdy('wewnetrzny', czas, od, po, zapisz); pasTeraz = PASY_TORU.zewnetrzny; trasa.pojazdy('zewnetrzny', czas, od, po, zapisz); }
    // goście nadjeżdżają kanałem miasta, jeszcze przed pierwszym przęsłem zestawu
    for (let i = 0; i < goscie.length; i++) if (Math.abs(goscie[i].s - E.s) < Z) zapiszGoscia(goscie[i]);
    for (let i = 0; i < ile; i++) {
      const p = pojazdy[i], a = o.kat - p.s / o.r; p.c = Math.cos(a); p.t = Math.sin(a); p.x = (o.r + p.y) * p.c; p.py = (o.r + p.y) * p.t;
      const dx = p.x - E.x, dy = p.py - E.y, dz = p.z - E.z; p.d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const tunel = p.s > sTunelu; p.widac = (tunel ? E.wTunelu || E.portal || E.naRampie && Math.abs(p.s - E.s) < 15000 : !(E.naRampie || E.wTunelu && E.s > sTunelu + 90000)) && p.d < Z;
      D.x = dx; D.y = dy; D.z = dz; if (!p.widac || !wKadrze(p.rodzaj === 'atlas' ? 1050 : 420)) continue;
      const n = nrPrzesla(p.s), pr = przesla[Math.max(0, Math.min(przesla.length - 1, n))];
      // `bok` = 2 m wyłącza palce, które na osi otwiera uchwyt platformy gracza
      R.x = p.x - E.x0; R.y = p.py - E.y0; R.z = p.z; R.s = p.s - E.s0; R.kat = p.kat; R.warstwa = pr.cien; R.xp = p.s - pr.s; R.skala = 1; R.tryb = 0; R.bok = p.pas === 0 && Math.abs(p.y) < 2 ? 2 : p.y; R.kurs = a - Math.PI / 2;
      const Q = PR.q * PROGI_TORU.statek, S = PR.q * PROGI_TORU.statekSredni; D.min = Math.max(0, p.d - 320); D.max = p.d + 320; stan.pojazdy++;
      R.rodzaj = RODZAJ.platforma + pr.swiatla; D.a = Q; D.b = S; D.c = Z; poziomy(p.zwrot > 0 ? PLATFORMY[p.rodzaj] : PLATFORMY_WSTECZ[p.rodzaj]);
      const st = p.pusta ? null : STATKI[p.rodzaj]; if (!st) continue;
      // pod prąd statek stoi obrócony, a jego oś trafia na tę samą stronę pasa
      R.z = p.z + opis.statki[p.rodzaj].nad_osia; if (p.zwrot < 0) { R.kurs += Math.PI; R.xp = 0; R.warstwa = -1; }
      R.rodzaj = RODZAJ.statek + pr.swiatla; D.min = Math.max(0, p.d - 320); D.max = p.d + 320; poziomy(st);
    }
  }
  const POD_GRACZEM = czesci.get(platforma), DUZA = platforma === 'platforma-atlas', PROMIEN = POD_GRACZEM.polowa + 125, FALA_GRACZA = POD_GRACZEM.polowa * 34 / 37, MOC_GRACZA = DUZA ? opis.fala.moc.atlas : { ...opis.fala.moc.mala, pelna: opis.fala.moc.atlas.pelna };      // cewki pasa głównego są szerokie i jacht ma je tuż przy kamerze
  /** Platforma gracza: G = { jest, x, y, z, kurs, kat, s, pod } względem środka ringu, `pod` — jej stała wysokość względem osi toru. */
  function platformaGracza(G) {
    if (!G.jest) return;
    const dx = G.x - E.x, dy = G.y - E.y, dz = G.z - E.z; D.x = dx; D.y = dy; D.z = dz; if (!wKadrze(PROMIEN)) return;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz), i = Math.max(0, Math.min(przesla.length - 1, nrPrzesla(G.s))), pr = przesla[i];
    R.x = G.x - E.x0; R.y = G.y - E.y0; R.z = G.z; R.kurs = G.kurs; R.s = G.s - E.s0; R.kat = G.kat; R.warstwa = pr.cien; R.xp = G.s - pr.s; R.skala = 1; R.tryb = 0; R.bok = 0;
    R.rodzaj = (G.s > sTunelu && G.z - G.pod > -2900 ? RODZAJ.rampa : RODZAJ.platforma) + pr.swiatla; D.min = Math.max(0, d - PROMIEN + 100); D.max = d + PROMIEN - 100; D.a = 1.4 * PR.a; D.b = PR.b; D.c = 1e8; poziomy(POD_GRACZEM);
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
  const F = opis.fala;
  /** Cewki pod jedną platformą: `p` = { s }, `m` — zasięgi z `opis.fala.moc`, `pas` 0 główny, .5 wewnętrzny, 1 zewnętrzny (pod prąd). */
  function falaPojazdu(p, polowa, m, pas) {
    const s = p.s, zapas = pas === 1 ? 180 : 0, dal = polowa * F.polowa + (Math.max(m.tyl, m.przod) + zapas) * F.koniec, i1 = Math.min(przesla.length - 1, nrPrzesla(s + Math.max(dal, pas === 0 ? p.przod : 0)));
    const tyl = pas === 0 ? p.tyl : 0;      // efekt pędu świeci dalej niż sama fala
    W.polowa = polowa; W.tyl = m.tyl + zapas; W.przod = m.przod + zapas; W.moc = m.pelna; W.pas = pas; W.skala = 1;
    for (let i = Math.max(0, nrPrzesla(s - Math.max(dal, tyl))); i <= i1; i++) {
      const q = przesla[i]; const os = pas === 0 && q.szyna > 0; if (pas === 0 && q.s > trasa.sRampy || !wKadrzePrzeslo(q, os ? 5200 : 2300)) continue;
      W.ds = s - q.s; dodajSwiatlo(q.czesci[os ? q.szyna : 0].dodatki?.fala, q, q.tunel ? .25 : 0, os ? TRYB.rampa : TRYB.prosto);
    }
  }
  function swiatla21(G) {
    for (let i = 0; i < ile; i++) { const p = pojazdy[i]; if (p.widac && p.swieci && p.d < 60000 * PR.q) falaPojazdu(p, PLATFORMY[p.rodzaj].polowa, F.moc.mala, p.pas); }
    if (G.swieci) {
      falaPojazdu(G, FALA_GRACZA, MOC_GRACZA, 0);
      if (E.wTunelu || E.naRampie) for (let i = 0; i < rampa.length; i++) { const p = rampa[i]; if (p.id !== 'szyny-rampa' || Math.abs(p.s - G.s) > 7000 || !wKadrzePrzeslo(p, 4500)) continue; W.ds = G.s - p.s; W.skala = p.skala; dodajSwiatlo(p.czesc.dodatki?.fala, p, .25, TRYB.rampa); }
    }
    const zas = Math.min(PR.w, 60000), i0 = Math.max(0, nrPrzesla(E.s - zas)), i1 = Math.min(przesla.length - 1, nrPrzesla(E.s + zas));
    W.polowa = 900; W.tyl = W.przod = W.pas = 0; W.moc = W.skala = 1;
    for (let i = i0; i <= i1; i++) {
      const p = przesla[i], c = p.czesci[p.efekt]; if (!c || p.tunel && !(E.wTunelu || E.portal) || !p.tunel && E.naRampie || !wKadrzePrzeslo(p, p.promien)) continue;
      W.z = p.dz[p.efekt]; W.ds = G.s - p.s; if (G.swieci && Math.abs(W.ds) < 16000) dodajSwiatlo(c.dodatki.fala, p, 1, TRYB.prosto);
      if (Math.abs(p.s - E.s) < PROGI_TORU.para * PR.q) dodajSwiatlo(c.dodatki.para, p, 2, TRYB.prosto);
    }
    mglaCzol();
  }

  /** Wszystkie listy klatki. `skala` — wielkość kadru względem 1080 wierszy i 50°, `v` — prędkość oka [m/s]. */
  function zbuduj(czas, G, skala = 1, v = 0) {
    for (let i = 0; i < rytmiczne.length; i++) { const c = rytmiczne[i]; c.wygas = .49 * c.rytm.sila * wygaszenie(v, c.rytm.okres); }
    for (let i = 0; i < wszystkie.length; i++) wszystkie[i].ile = wszystkie[i].brak = 0;
    stan.trojkaty = stan.przesla = stan.pojazdy = stan.drzewa = 0;
    PR.q = Math.max(.8, Math.min(1.5, skala)); PR.a = PROGI_TORU.pelny * PR.q;
    // z osi toru przęsła nachodzą na siebie i średni model sięga aż do wstęgi, a z boku każde widać osobno i małe
    const zBoku = Math.min(1, Math.max(0, (E.odToru - 12000) / 20000)); PR.b = PROGI_TORU.sredni * PR.q * (1 - .45 * zBoku);
    // Przęsło daleko przed okiem ma na ekranie 1892 · h / d²: h to odległość oka od toru, a z osi toru bok jego konstrukcji (z zapasem 3,6 km).
    PR.w = stan.progWstegi = Math.max(40000, Math.min(700000, 1650 * PR.q * Math.sqrt(Math.max(3600, E.odToru))));
    przeslaToru(); czolaMiast(); rampaToru(); klapaKolejki(); platformaGracza(G); ruch(czas); swiatla21(G); wstegaToru();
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
  return { L, stan, goscie, czola, najblizsze, oko: E, progi: PR, przesla, rampa, ustawOko, zbuduj, pojazdy, ilePojazdow: () => ile, stosunek, nrPrzesla };
}

/** Otoczenie przęsła jako klucz: te same części = ta sama mapa cienia i ta sama wstęga. */
export const kluczPrzesla = (ids) => ids.join('+');
