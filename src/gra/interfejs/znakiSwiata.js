// ============================================================
// NOWA GRA — ZNAKI OKRĘTÓW W ŚWIECIE (kanwa 2D, co klatkę). Wybór użytkownika 2026-12-25: „Oznaczenia: terra nova (twoja)”.
//
// Wróg — czerwony romb, swój — zielone koło, neutralny — niebieski kwadrat, wrak — szary krzyżyk; te same znaki na radarze,
// na mapie i w ekranach (`rysik.js`, `godlo`). Wypełnienie znaku = kadłub, niebieski obrys = tarcza. Duży okręt ma znak nad sobą na nóżce, mały
// albo daleki — dwie otwarte połówki po bokach, więc kadłuba nic nie zasłania. Namierzony: złote łuki wokół kadłuba i nitka do
// opisu (nazwa, odległość, klasa, tarcza, kadłub), który staje tam, gdzie nie zasłania innych okrętów. Poza kadrem — ostrze przy
// krawędzi z odległością: cel, najbliżsi wrogowie i swoi ze skrzydła. BEZ RAMEK.
//
// TŁUM przy ringu (100+ neutralnych): pełny znak mają najbliżsi, dalsi — mały kwadrat, bardzo dalecy — nic.
// Bez alokacji w klatce: rzuty w tablicach typowanych, napisy odległości pamiętane w ćwiartkach dziesiątej kilometra.
// ============================================================
import { B, C, OBW, STRONA, ZLOTO } from './barwy.js';
import { godlo, granice, kroj, luk, naTekst, obwodkaTarczy, odcinek, szerKroju, szerTekstu, tekst, wygladz } from './rysik.js';

const MAKS = 320, WROG = 0, SWOJ = 1, NEUTRALNY = 2, WRAK = 3;
export const NAZWA_STRONY = Object.freeze(['wrog', 'swoj', 'neutralny', 'wrak']);
export const nrStrony = (e) => (e.isWreck ? WRAK : e.strona === 'wrog' ? WROG : e.strona === 'sojusznik' || e.strona === 'gracz' ? SWOJ : NEUTRALNY);

/** Neutralni: do `blisko` [j.] pełny znak (najwyżej `pelnych` w kadrze), do `daleko` — mały kwadrat, dalej nic. */
const TLUM = Object.freeze({ blisko: 9000, pelnych: 14, daleko: 40000 });
/** Ostrza przy krawędzi: ile i z jakiej odległości [j.]. */
const POZA = Object.freeze({ wrogow: 6, zasiegWroga: 60000, swoich: 4, zasiegSwoich: 15000, obok: 5000 });

const KM = new Map();
/** Odległość tekstem; napis pamiętany co 0,1 km (do 100 km) albo co kilometr. */
export function kmTekst(m) {
  const k = m < 99500 ? Math.round(m / 100) : 100000 + Math.round(m / 1000);
  let t = KM.get(k);
  if (t === undefined) { if (KM.size > 3000) KM.clear(); KM.set(k, t = m < 99500 ? `${naTekst(k / 10, 1)} km` : `${naTekst(k - 100000)} km`); }
  return t;
}
const PCT = Array.from({ length: 101 }, (_, i) => `${i}%`), NUMERY = Array.from({ length: 13 }, (_, i) => String(i));

export function utworzZnaki() {
  const TAR = new Float64Array(MAKS);
  const X0 = new Float32Array(MAKS), Y0 = new Float32Array(MAKS), X1 = new Float32Array(MAKS), Y1 = new Float32Array(MAKS), CX = new Float32Array(MAKS), CY = new Float32Array(MAKS), OD = new Float32Array(MAKS), KAD = new Float32Array(MAKS);
  const ST = new Uint8Array(MAKS), W_KADRZE = new Uint8Array(MAKS), PRZED = new Uint8Array(MAKS), NR = new Uint8Array(MAKS), KTO = new Array(MAKS).fill(null);
  const p = { x: 0, y: 0, depth: 1 };
  let n = 0, nCel = -1, E = null, dolny = 0;
  /** Własny kadłub na ekranie: opis celu na nim nie staje, gdy ma gdzie indziej. */
  const ja = { x0: 0, y0: 0, x1: 0, y1: 0, jest: false };
  // ostrza przy krawędzi
  const gx = new Float32Array(16), gy = new Float32Array(16), ga = new Float32Array(16), gi = new Int16Array(16), gb = new Uint8Array(16);
  let ng = 0;
  const kol = new Int16Array(MAKS);
  const st = { cel: null, z: 1, o: 0, strona: 0, nazwa: '', klasa: '', klasaTxt: '', dist: '', opis: '', poza: false };
  /** Plan opisu celu tej klatki: { jest, x, y, w, h, i (indeks rzutu), od } — zajmuje miejsce w układzie napisów przed innymi. */
  const plan = { jest: false, x: 0, y: 0, w: 0, h: 0, i: -1, wariant: 0, a: 0, b: 0, pole: null };

  const Z = {
    stat: { znakow: 0, malych: 0, poza: 0, wskazane: 0 },
    /** Rzuty okrętów tej klatki. `v` — widok (`widok.js`), `hud` — wysokość pasa [px]. */
    zbierz(ekran, v, gracz, okrety, cel, hud) {
      const bylo = n; E = ekran; n = 0; nCel = -1; dolny = E.H - hud;
      rzutuj(v, gracz); ja.jest = _r[6] === 1; ja.x0 = _r[0]; ja.y0 = _r[1]; ja.x1 = _r[2]; ja.y1 = _r[3];
      for (let i = 0; i < okrety.length && n < MAKS; i++) {
        const e = okrety[i]; if (e.dead || (e.isWreck && e !== cel && e.czesc)) continue;
        const dx = e.x - gracz.x, dy = e.y - gracz.y, dz = (e.z || 0) - (gracz.z || 0), d = Math.sqrt(dx * dx + dy * dy + dz * dz), s = nrStrony(e);
        if (e !== cel && ((s === NEUTRALNY && d > TLUM.daleko) || (s === WRAK && d > 15000))) continue;
        rzutuj(v, e); X0[n] = _r[0]; Y0[n] = _r[1]; X1[n] = _r[2]; Y1[n] = _r[3]; CX[n] = _r[4]; CY[n] = _r[5]; PRZED[n] = _r[6];
        const w = _r[6] && CX[n] > 8 && CX[n] < E.W - 8 && CY[n] > 8 && CY[n] < E.H - 8;
        const wPasie = w && CY[n] > dolny && Math.abs(CX[n] - E.W / 2) < 960 * E.s;
        W_KADRZE[n] = w && !wPasie ? 1 : 0;
        NR[n] = 0; OD[n] = d; ST[n] = s; KTO[n] = e; KAD[n] = e.isWreck ? 0 : granice((e.hp || 0) / Math.max(1, e.maxHp || 100), 0, 1);
        TAR[n] = !e.isWreck && e.tarczaMax > 0 ? granice((e.tarcza || 0) / e.tarczaMax, 0, 1) : 0;
        if (e === cel) nCel = n;
        n++;
      }
      if (n < bylo) KTO.fill(null, n, bylo);      // usunięte okręty nie zostają w pamięci
      return n;
    },
    /** Cele wskazane (tryb namierzania): numer kolejności przy znaku i przy ostrzu. `ids` — id okrętów świata. */
    numeruj(ids, ile) {
      Z.stat.wskazane = 0;
      for (let k = 0; k < ile && k < 12; k++) for (let i = 0; i < n; i++) if (KTO[i]._ok && KTO[i]._ok.id === ids[k]) { NR[i] = k + 1; Z.stat.wskazane++; break; }
    },
    /** Okręt pod kursorem (najmniejszy prostokąt pod punktem) albo null. */
    pod(x, y) {
      let naj = null, w = 1e9;
      for (let i = 0; i < n; i++) if (W_KADRZE[i] && x > X0[i] - 10 && x < X1[i] + 10 && y > Y0[i] - 30 * E.u && y < Y1[i] + 10 && X1[i] - X0[i] < w) { w = X1[i] - X0[i]; naj = KTO[i]; }
      return naj;
    },
    /**
     * Miejsce opisu celu — przed rysunkiem, żeby skan i nazwy planet go omijały. `kursor` { x, y } — opis nie staje pod celownikiem;
     * `pole` — prostokąt celownika z napisami: gdy stoi on na celu, złote łuki schodzą z boków nad i pod okręt, a nitka zaczyna się za napisami.
     */
    planCelu(g, uklad, cel, dt, poza, kursor, pole = null) {
      if (cel !== st.cel) { st.cel = cel; st.z = 0; plan.wariant = -1; }
      st.z = Math.min(1, st.z + dt / 0.22); st.poza = poza; plan.jest = false; plan.i = nCel; plan.pole = null;
      if (nCel < 0 || !W_KADRZE[nCel]) { st.o = 0; return; }
      const u = E.u, i = nCel;
      if (st.nazwa !== cel.nazwa) { st.nazwa = cel.nazwa; st.opis = String(cel.nazwa || '').toUpperCase(); }
      const W = granice(szerKroju(st.opis, 17 * u) + 4 * u, 182 * u, 236 * u), H = 80 * u, a = (X1[i] - X0[i]) / 2 + 16 * u, b = Math.max(18 * u, (Y1[i] - Y0[i]) / 2 + 9 * u), dol = dolny - H - 12 * u;
      const yB = Math.max(26 * u, Math.min(CY[i] - 22 * u, dol)), xC = granice(CX[i] - W / 2, 14 * u, E.W - W - 14 * u);
      // celownik stoi na celu: opis nad celem omija też jego napisy
      const na = !!kursor && Math.abs(kursor.x - CX[i]) < a + 40 * u && Math.abs(kursor.y - CY[i]) < b + 26 * u, gora = na && pole ? Math.min(CY[i] - b, pole.y0) : CY[i] - b;
      let naj = 0, nk = 1e12;
      for (let k = 0; k < 4; k++) {
        const x = k === 0 ? CX[i] + a + 32 * u : k === 1 ? CX[i] - a - 32 * u - W : xC, y = k < 2 ? yB : k === 2 ? CY[i] + b + 44 * u : gora - H - 8 * u;
        let c = k * 5 - (k === plan.wariant ? 200 : 0);
        if (x < 10 * u || x + W > E.W - 10 * u || y < 22 * u || y > dol) c += 1e6;
        c += 2 * uklad.zajete(x - 4, y - 20 * u, x + W + 4, y + H - 18 * u);
        if (kursor) c += 40 * wchodzi(x, y, W, H, kursor.x - 110 * u, kursor.y - 30 * u, kursor.x + 210 * u, kursor.y + 40 * u, 0);
        if (ja.jest) c += 0.6 * wchodzi(x, y, W, H, ja.x0, ja.y0, ja.x1, ja.y1, 0);
        for (let j = 0; j < n; j++) if (j !== i && W_KADRZE[j] && ST[j] !== WRAK) c += wchodzi(x, y, W, H, X0[j], Y0[j], X1[j], Y1[j], 24 * u);
        if (c < nk) { nk = c; naj = k; plan.x = x; plan.y = y; }
      }
      plan.wariant = naj; plan.w = W; plan.h = H; plan.jest = true; plan.a = a; plan.b = b;
      st.o += ((na ? 1 : 0) - st.o) * (1 - Math.exp(-dt * 16)); plan.pole = na ? pole : null;
      uklad.zajmij(plan.x - 4, plan.y - 20 * u, plan.x + W + 4, plan.y + H - 18 * u, '◆ cel');
    },
    /** Znaki wrogów i swoich zajmują miejsce, zanim staną nazwy planet i podpisy (najwyżej 48, reszta tłumu i tak jest gęsta). */
    zajmijZnaki(uklad) {
      const u = E.u; let ile = 0;
      for (let i = 0; i < n && ile < 48; i++) {
        if (!W_KADRZE[i] || ST[i] > SWOJ) continue;
        miejsceZnaku(i, u); ile++;
        const zapas = maTarcze(i) ? 7 : 0, rx = (9 + zapas) * u, ry = (12 + zapas) * u;
        uklad.zajmij(_z[0] - rx, _z[1] - ry, _z[0] + rx, _z[1] + ry, '◇ znak');
        // mały okręt razem z nawiasami i łukami celu, osobno od znaku (obok niego staje podpis skanu); nazwa planety nad wielkim kadłubem nikomu nie przeszkadza
        if (X1[i] - X0[i] < 220 * u) { const w = i === nCel ? plan.a + 6 * u : (X1[i] - X0[i]) / 2 + 9 * u; uklad.zajmij(CX[i] - w, Y0[i] - 2 * u, CX[i] + w, Y1[i] + 8 * u, '◇ kadłub'); }
      }
    },
    /** Znaki, ostrza przy krawędzi i cel. `nad` — okręt pod kursorem (dostaje podpis, a pod celownikiem z polem `pole` — nad nim), `skan` — podpisy po skanie X, `uklad` — układ napisów. */
    rysuj(g, uklad, nad, skan, pole = null) {
      const u = E.u; Z.stat.malych = 0; Z.stat.znakow = 0; let pelnych = 0;
      ostrza(uklad);
      // od najdalszych; neutralni pod spodem, bo kolejność list nie ma znaczenia dla czytelności znaków
      for (let i = 0; i < n; i++) kol[i] = i;
      for (let warstwa = NEUTRALNY; warstwa >= WROG; warstwa--) for (let k = 0; k < n; k++) {
        const i = kol[k]; if (!W_KADRZE[i] || i === nCel || (ST[i] === WRAK ? NEUTRALNY : ST[i]) !== warstwa) continue;
        const opis = KTO[i] === nad || (skan !== null && skan.count > 0 && skan.podpisany(KTO[i]));
        if (ST[i] === NEUTRALNY && !opis && !NR[i] && (OD[i] > TLUM.blisko || ++pelnych > TLUM.pelnych)) { malyKwadrat(g, i, u); Z.stat.malych++; continue; }
        znak(g, i, u, opis ? podpis(i) : null, uklad, KTO[i] === nad, pole); Z.stat.znakow++;
      }
      for (let k = 0; k < ng; k++) ostrze(g, k, u);
      Z.stat.poza = ng;
      if (nCel >= 0 && W_KADRZE[nCel]) { cel(g, u); znak(g, nCel, u, null, uklad, false); }
    },
    /** Maszyny (myśliwce): mały romb tylko przy wrogich; nad napisami klatki (opis celu, celownik, podpisy) znika. */
    maszyny(g, v, lista, uklad) {
      const u = E.u;
      for (let i = 0; i < lista.length; i++) { const e = lista[i]; if (e.dead || e.strona !== 'wrog') continue; v.project(e.x, e.y, p, e.z || 0); if (!(p.depth > 0) || p.x < 0 || p.x > E.W || p.y < 0 || p.y > dolny || !uklad.wolne(p.x - 5 * u, p.y - 18 * u, p.x + 5 * u, p.y - 8 * u)) continue; godlo(g, 'wrog', p.x, p.y - 13 * u, 3.6 * u, u, 1, 1.4, 1.2); }
    },
    /** Rzut celu ostatniej klatki → `out` { x, y, krawedz (poza kadrem) }; false — nie ma celu. */
    celNa(out) { if (nCel < 0) return false; out.x = CX[nCel]; out.y = CY[nCel]; out.krawedz = !W_KADRZE[nCel]; return true; },
    /** To samo z miejscem opisu (narzędzia, nowy obiekt): { x, y, wKadrze, opis } albo null. */
    celPx() { return nCel < 0 ? null : { x: CX[nCel], y: CY[nCel], wKadrze: !!W_KADRZE[nCel], opis: plan.jest ? [plan.x, plan.y, plan.w, plan.h] : null }; },
    lista: () => Array.from({ length: n }, (_, i) => ({ nazwa: KTO[i].nazwa, strona: NAZWA_STRONY[ST[i]], x: +CX[i].toFixed(1), y: +CY[i].toFixed(1), wKadrze: !!W_KADRZE[i], km: +(OD[i] / 1000).toFixed(2) }))
  };

  // ---- rzut kadłuba: środek, dziób, rufa i burty na wysokości okrętu
  const _r = new Float64Array(7);
  function rzutuj(v, e) {
    const L = 0.5 * (e.dlugosc || 200), S = 0.5 * (e.szerokosc || 80), c = Math.cos(e.angle || 0), s = Math.sin(e.angle || 0), z = e.z || 0;
    v.project(e.x, e.y, p, z); const przed = p.depth > 0; _r[4] = p.x; _r[5] = p.y; _r[6] = przed ? 1 : 0; _r[0] = _r[2] = p.x; _r[1] = _r[3] = p.y;
    if (!przed) { _r[4] = p.x; _r[5] = p.y; return; }
    for (let k = 0; k < 4; k++) {
      const f = k === 0 ? L : k === 1 ? -L : 0, b = k === 2 ? S : k === 3 ? -S : 0;
      v.project(e.x + c * f - s * b, e.y + s * f + c * b, p, z); if (!(p.depth > 0)) continue;
      if (p.x < _r[0]) _r[0] = p.x; if (p.x > _r[2]) _r[2] = p.x; if (p.y < _r[1]) _r[1] = p.y; if (p.y > _r[3]) _r[3] = p.y;
    }
  }
  function wchodzi(x, y, W, H, a0, b0, a1, b1, m) { const X = Math.min(x + W, a1 + m) - Math.max(x, a0 - m), Y = Math.min(y + H, b1 + m) - Math.max(y - 18 * E.u, b0 - m * 1.6); return X > 0 && Y > 0 ? 100 + X * Y : 0; }
  function podpis(i) { const e = KTO[i], t = kmTekst(OD[i]); if (e._pt !== t) { e._pt = t; e._podpis = `${e.nazwa} ${t}`; } return e._podpis; }

  // Rezerwujemy miejsce również przy 0 HP, żeby podpis i numer nie skakały, gdy pole pęka lub wraca.
  function maTarcze(i) { return ST[i] !== WRAK && KTO[i].tarczaMax > 0; }

  /** Gdzie stoi znak okrętu: _z = [x, y, promień, góra kadłuba]. */
  const _z = new Float64Array(4);
  function miejsceZnaku(i, u) {
    const duzy = X1[i] - X0[i] > 96 * u, r = (duzy ? 8.5 : 7) * u, y0 = duzy ? Math.max(Y0[i] + (Y1[i] - Y0[i]) * 0.16, 8 * u) : Y0[i];
    _z[0] = granice(CX[i], 16 * u, E.W - 16 * u); _z[1] = Math.max(26 * u, y0 - (duzy ? 20 : 9) * u - r * 1.3); _z[2] = r; _z[3] = y0;
  }
  function malyKwadrat(g, i, u) { g.globalAlpha = 0.85 - 0.45 * granice(OD[i] / TLUM.daleko, 0, 1); godlo(g, 'neutralny', CX[i], Math.min(Y0[i], CY[i]) - 9 * u, 2.7 * u, u, 1, 1.2, 1); g.globalAlpha = 1; }
  function znak(g, i, u, napis, uklad, zawsze, pole = null) {
    miejsceZnaku(i, u); const strona = NAZWA_STRONY[ST[i]], duzy = X1[i] - X0[i] > 96 * u, zx = _z[0], zy = _z[1], r = _z[2], y0 = _z[3];
    if (zy + r * 1.3 < y0) odcinek(g, zx, zy + r * 1.3, zx, y0, u, STRONA[strona], 1.5, 1.5);
    if (!duzy && ST[i] !== WRAK) polowki(g, i, u, strona);
    godlo(g, strona, zx, zy, r, u, KAD[i]);
    obwodkaTarczy(g, strona, zx, zy, r, u, TAR[i]);
    if (NR[i]) kroj(g, NUMERY[NR[i]], zx - r - (maTarcze(i) ? 10 : 6) * u, zy + 7 * u, 14 * u, ZLOTO, 'ostry', 'right', 2.6 * u);
    if (!napis) return;
    const px = 16 * u, sz = szerTekstu(g, napis, px), odstep = r + (maTarcze(i) ? 11 : 9) * u;
    let x = zx + odstep + sz > E.W - 8 * u ? zx - odstep - sz : zx + odstep, y = zy;
    // podpisy po skanie nie nachodzą na siebie; pod kursorem — zawsze, a gdy stoi tam celownik, nad znakiem i celownikiem
    if (!uklad.wolne(x, zy - 9 * u, x + sz, zy + 8 * u)) { if (!zawsze) return; x = granice(zx - sz / 2, 8 * u, E.W - sz - 8 * u); y = Math.max(14 * u, Math.min(zy - r * 1.3 - 14 * u, pole ? pole.y0 - 10 * u : zy)); }
    uklad.zajmij(x, y - 9 * u, x + sz, y + 8 * u, napis); tekst(g, napis, x, y + 5.4 * u, px, B.kosc, 600, 'left', Math.max(1.6, 2.7 * u));
  }
  /** Mały albo daleki okręt: dwie otwarte połówki znaku po bokach. */
  function polowki(g, i, u, strona) {
    const a = Math.max(15 * u, (X1[i] - X0[i]) / 2 + 7 * u), b = Math.max(11 * u, (Y1[i] - Y0[i]) / 2 + 5 * u), x = CX[i], y = CY[i], c = STRONA[strona];
    if (strona === 'swoj') { luk(g, x, y, a, b, -0.72, 0.72, u, c, 1.8, 1.6); luk(g, x, y, a, b, Math.PI - 0.72, Math.PI + 0.72, u, c, 1.8, 1.6); return; }
    const e = Math.min(b, 13 * u); g.beginPath();
    for (const s of BOKI) if (strona === 'wrog') { g.moveTo(x + s * (a - e * 0.62), y - e); g.lineTo(x + s * a, y); g.lineTo(x + s * (a - e * 0.62), y + e); } else { g.moveTo(x + s * (a - 5 * u), y - e * 0.8); g.lineTo(x + s * a, y - e * 0.8); g.lineTo(x + s * a, y + e * 0.8); g.lineTo(x + s * (a - 5 * u), y + e * 0.8); }
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 5 * u; g.strokeStyle = OBW; g.stroke(); g.lineWidth = 1.8 * u; g.strokeStyle = c; g.stroke();
  }

  /** Namierzony: złote łuki, nitka i opis. */
  function cel(g, u) {
    const i = nCel, e = KTO[i], q = wygladz(st.z), roz = (1 - q) * 26 * u, a = plan.a + roz, b = plan.b + roz;
    g.save(); g.globalAlpha = q;
    const k = st.o * Math.PI / 2, bo = b + (Math.max(b, 31 * u) - b) * st.o;
    luk(g, CX[i], CY[i], a, bo, k - 0.5, k + 0.5, u, ZLOTO, 2.4, 1.9); luk(g, CX[i], CY[i], a, bo, k + Math.PI - 0.5, k + Math.PI + 0.5, u, ZLOTO, 2.4, 1.9);
    if (plan.jest) {
      const { x, y, w, h, wariant, pole } = plan, sx = granice(CX[i], x + 4 * u, x + w - 4 * u), p0 = pole ? Math.max(CX[i] + a, pole.x1 + 5 * u) : CX[i] + a, l0 = pole ? Math.min(CX[i] - a, pole.x0 - 5 * u) : CX[i] - a;
      if (wariant === 0) { if (x - 10 * u - p0 > 4 * u) odcinek(g, p0, CY[i], x - 10 * u, CY[i], u, ZLOTO, 1.6, 1.6); } else if (wariant === 1) { if (l0 - x - w - 8 * u > 4 * u) odcinek(g, l0, CY[i], x + w + 8 * u, CY[i], u, ZLOTO, 1.6, 1.6); }
      else if (wariant === 2) odcinek(g, sx, CY[i] + b * 0.72, sx, y - 22 * u, u, ZLOTO, 1.6, 1.6); else odcinek(g, sx, CY[i] - b * 0.72, sx, y + h - 12 * u, u, ZLOTO, 1.6, 1.6);
      let hN = 17 * u; const sz = szerKroju(st.opis, hN); if (sz > w) hN *= w / sz;
      kroj(g, st.opis, x, y, hN, '#fff', 'ostry', 'left', 2.8 * u);
      const km = kmTekst(OD[i]), kl = e.isWreck ? 'wrak' : ranny(e);
      if (st.dist !== km || st.klasa !== kl || st.pozaTxt !== st.poza) { st.dist = km; st.klasa = kl; st.pozaTxt = st.poza; st.klasaTxt = `${km}${st.poza ? ', poza zasięgiem' : ` ${kl}`}`; }
      tekst(g, st.klasaTxt, x, y + 21 * u, 16.5 * u, st.poza ? B.plomien : B.kosc, 600, 'left', 2.7 * u);
      pasek(g, 'Tarcza', TAR[i], x, y + 38 * u, u, B.tarcza); pasek(g, 'Kadłub', KAD[i], x, y + 55 * u, u, STRONA[NAZWA_STRONY[ST[i]]]);
    }
    g.restore();
  }
  /** Klasa okrętu, a po trafieniu we wnętrzności — to, co ucierpiało: „niszczyciel, rdzeń 40%, silniki 2/3”. */
  function ranny(e) {
    const rd = Math.max(1, Math.round((e.rdzen ?? 1) * 100)), sil = e.silniki > 0 && e.silnikiZywe < e.silniki ? e.silnikiZywe * 100 + e.silniki : 0, k = rd * 10000 + sil;
    if (e._rk !== k) { e._rk = k; e._ranny = `${e.klasa || 'okręt'}${rd < 100 ? `, rdzeń ${rd}%` : ''}${sil ? `, silniki ${e.silnikiZywe}/${e.silniki}` : ''}`; }
    return e._ranny;
  }
  function pasek(g, t, v, x, y, u, barwa) {
    const a = x + 46 * u, b = 92 * u;
    tekst(g, t, x, y + 5 * u, 14.5 * u, C('#f0dcd2'), 400, 'left', 2.4 * u); odcinek(g, a, y, a + b, y, u, C('rgba(255,240,230,.28)'), 3, 1.7);
    if (v > 0.01) odcinek(g, a, y, a + b * v, y, u, barwa, 3.2, 0);
    tekst(g, PCT[Math.round(v * 100)], a + b + 40 * u, y + 5 * u, 14.5 * u, B.kosc, 600, 'right', 2.4 * u);
  }

  // ---- ostrza przy krawędzi kadru
  /** Kto dostaje ostrze (cel zawsze, potem najbliżsi wrogowie i swoi) i gdzie stoi; stoją w odstępach i omijają panele. */
  function ostrza(uklad) {
    ng = 0; if (nCel >= 0 && !W_KADRZE[nCel]) gi[ng++] = nCel;
    for (let i = 0; i < n && ng < 8; i++) if (NR[i] && !W_KADRZE[i] && i !== nCel) gi[ng++] = i;
    najblizsi(WROG, POZA.wrogow, POZA.zasiegWroga); najblizsi(SWOJ, POZA.swoich, POZA.zasiegSwoich, POZA.obok);      // eskorta tuż za rufą robiłaby tłok, a widać ją na radarze
    const u = E.u, X = E.W / 2, Y = Math.min(E.H * 0.46, dolny / 2 + 20 * u), m = 34 * u, dol = Math.max(m + 60 * u, dolny - 24 * u);
    for (let k = 0; k < ng; k++) {
      // za kamerą rzut wypada po przeciwnej stronie ŚRODKA ekranu, a promień ostrza wychodzi wyżej (Y)
      const i = gi[k]; let dx = (PRZED[i] ? CX[i] : E.W - CX[i]) - X, dy = (PRZED[i] ? CY[i] : E.H - CY[i]) - Y; if (!dx && !dy) dy = 1;
      const t = Math.min(dx ? ((dx > 0 ? E.W - m : m) - X) / dx : 1e9, dy < 0 ? (m - Y) / dy : 1e9, dy > 0 ? (dol - Y) / dy : 1e9);
      gx[k] = X + dx * t; gy[k] = Y + dy * t; ga[k] = Math.atan2(dy, dx); gb[k] = gx[k] < m + 2 || gx[k] > E.W - m - 2 ? 1 : 0;
    }
    for (let it = 0; it < 6; it++) for (let a = 0; a < ng; a++) for (let b = 0; b < ng; b++) {
      if (a === b) continue; const ddx = gx[a] - gx[b], ddy = gy[a] - gy[b], d = Math.sqrt(ddx * ddx + ddy * ddy), po = 62 * u; if (d >= po) continue;
      const c = (po - d) / 2, pion = gb[a] === 1, w = pion ? ddy : ddx, s = w === 0 ? (gi[a] > gi[b] ? 1 : -1) : Math.sign(w);
      if (pion) gy[a] = granice(gy[a] + s * c, m, dol); else gx[a] = granice(gx[a] + s * c, m, E.W - m);
    }
    for (let k = 0; k < ng; k++) { if (uklad.wCichej(gx[k] - 12, gy[k] - 12, gx[k] + 12, gy[k] + 12)) { gi[k] = gi[ng - 1]; gx[k] = gx[ng - 1]; gy[k] = gy[ng - 1]; ga[k] = ga[ng - 1]; gb[k] = gb[ng - 1]; ng--; k--; continue; } uklad.zajmij(gx[k] - 22 * u, gy[k] - 22 * u, gx[k] + 22 * u, gy[k] + 22 * u, '▸ poza kadrem'); }
  }
  function najblizsi(strona, ile, zasieg, od = 0) {
    for (let k = 0; k < ile && ng < 14; k++) {
      let naj = -1, d = zasieg;
      for (let i = 0; i < n; i++) if (ST[i] === strona && !W_KADRZE[i] && i !== nCel && OD[i] < d && OD[i] >= od) { let jest = false; for (let q = 0; q < ng; q++) if (gi[q] === i) { jest = true; break; } if (!jest) { d = OD[i]; naj = i; } }
      if (naj < 0) return; gi[ng++] = naj;
    }
  }
  function ostrze(g, k, u) {
    const i = gi[k], x = gx[k], y = gy[k], ex = Math.cos(ga[k]), ey = Math.sin(ga[k]), strona = NAZWA_STRONY[ST[i]], wCelu = i === nCel;
    const zapas = maTarcze(i) ? 5 : 0, q = (21 + zapas) * u, s = 5.5 * u;
    g.beginPath(); g.moveTo(x + ex * q, y + ey * q); g.lineTo(x + ex * (q - 8 * u) - ey * s, y + ey * (q - 8 * u) + ex * s); g.lineTo(x + ex * (q - 8 * u) + ey * s, y + ey * (q - 8 * u) - ex * s); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 4.2 * u; g.strokeStyle = OBW; g.stroke(); g.fillStyle = wCelu ? ZLOTO : STRONA[strona]; g.fill();
    godlo(g, strona, x, y, 6.8 * u, u, KAD[i]);
    obwodkaTarczy(g, strona, x, y, 6.8 * u, u, TAR[i]);
    if (wCelu) { const a = ga[k] + Math.PI / 2, r = (13.8 + zapas) * u; luk(g, x, y, r, r, a - 0.6, a + 0.6, u, ZLOTO, 2, 1.6); luk(g, x, y, r, r, a + Math.PI - 0.6, a + Math.PI + 0.6, u, ZLOTO, 2, 1.6); }
    if (NR[i]) kroj(g, NUMERY[NR[i]], x - ex * 4 * u, y - (12 + zapas) * u, 13 * u, ZLOTO, 'ostry', 'center', 2.4 * u);
    const t = wCelu ? podpis(i) : kmTekst(OD[i]), px = 15 * u, pion = !gb[k] || Math.abs(ey) > 0.8;      // na dole i u góry ostrza stoją obok siebie, więc odległość idzie nad albo pod znak
    let tx = x - ex * (17 + zapas) * u, ty = y + 5 * u; if (pion) { const sz = szerTekstu(g, t, px); tx = granice(x, sz / 2 + 8 * u, E.W - sz / 2 - 8 * u); ty = y - Math.sign(ey) * (17 + zapas) * u + (ey > 0 ? 0 : 11 * u); }
    tekst(g, t, tx, ty, px, B.kosc, 600, pion ? 'center' : ex > 0 ? 'right' : 'left', Math.max(1.6, 2.7 * u));
  }
  return Z;
}
const BOKI = Object.freeze([-1, 1]);
