// Generator statków 3D — pancerz: KOMPOZYCJA płyty (czysty moduł: bez three, bez DOM, działa w Node).
//
// Z wnętrza płyty (obszar za rowkiem obwódki) robi układ: pola rozdzielone rowkami, pokrywę i łaty drugiej warstwy,
// kieszenie, detale i wolne pola pod naklejki / wieże. Wszystko liczy się w układzie PŁYTY (u — wzdłuż głównej
// krawędzi, v — w głąb płyty), więc linie idą równolegle i prostopadle do głównej krawędzi, a skosy mają 45° do niej.
//
// Zasady kompozycji (BRIEF § 1, § 9.2; wzor.md § 1.3, § 8):
//  - trzy skale: płyta → pokrywa / pola / łaty / kieszenie (20–60 j.) → drobiazg (4–12 j.);
//  - duże spokojne pola obok skupisk: detale ciążą do jednego–dwóch OGNISK, reszta płyty zostaje czysta;
//    najspokojniejsze miejsca idą pod naklejki (godło, napis) — żadna linia ich nie przecina;
//  - pancerz „jednolity”: pól jest kilka–kilkanaście (0,05–0,13 L), nie mozaika; podział gilotynowy o nierównych
//    proporcjach (duże pole obok dwóch mniejszych, styki w T), część cięć ma odcinek 45° (kształt Z) albo wycina
//    narożnik (kształt L ze skosem);
//  - elementy stoją w stałych odstępach od linii i krawędzi pola (kotwice w narożach i na osiach pola), nie „gdzieś”.

import { zetnijRogi, odsun } from '../geom/wielokat.js';
import {
  KR, kawalek, tnijProsta, tnijLamana, wytnijOtwor, czescWspolna, zawieraWielokat, nachodzi, odsunKawalek, pudloUV,
  poleKawalkow,
} from './pola.js';

const DUZO = 1e5;
const ogr = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Układ płyty: przeliczenia (x, y) ↔ (u, v) i prostokąty w osiach płyty. */
export function stworzUV(os) {
  const dl = Math.sqrt(os[0] * os[0] + os[1] * os[1]);
  const ox = os[0] / dl, oy = os[1] / dl;
  const naXY = (u, v) => [u * ox - v * oy, u * oy + v * ox];
  return {
    os: [ox, oy],
    naUV: (p) => [p[0] * ox + p[1] * oy, -p[0] * oy + p[1] * ox],
    naXY,
    /** Prostokąt w osiach płyty → wielokąt XY; `sciecia` — przyprostokątne ścięć rogów [u0v0, u1v0, u1v1, u0v1]. */
    prostokat(u0, v0, u1, v1, sciecia) {
      let w = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      if (sciecia) w = zetnijRogi(w, sciecia);
      return w.map((p) => naXY(p[0], p[1]));
    },
  };
}

const rozszerz = (r, m) => ({ u0: r.u0 - m, v0: r.v0 - m, u1: r.u1 + m, v1: r.v1 + m });
const przecina = (a, b) => a.u0 < b.u1 && b.u0 < a.u1 && a.v0 < b.v1 && b.v0 < a.v1;

/**
 * Układa wnętrze płyty.
 * @param {object} we
 * @param {object | null} we.plaskie   kawałek wnętrza części płaskiej (brzeg = rowek obwódki)
 * @param {object | null} we.polac     kawałek wnętrza połaci (albo null)
 * @param {number} we.cosPolaci        cos kąta połaci (rzut → powierzchnia)
 * @param {ReturnType<typeof stworzUV>} we.uv
 * @param {object} we.los              strumień losowy płyty
 * @param {object} we.par              parametry płyty (`parametryPlyty`)
 * @param {object} we.opcje            z opisu płyty: { pokrywa?, napis?, godlo?, wieze?, gestosc? }
 * @param {{ nx: number, ny: number, d0: number, d1: number }[]} [we.pasy]  pasy malowane (normalne jednostkowe) — elementy ich unikają
 * @returns {{ pola: object[], nakladki: object[], kieszenie: object[], detale: object[], wolne: object[] }}
 *   pola[i]      = { k: Kawałek[], ton, strona }                    — pola warstwy bazowej
 *   nakladki[i]  = { rodzaj: 'pokrywa' | 'lata', pola: [{ k, ton }], wys, poziom, pudlo }   poziom: 0 — na bazie, 1 — na pokrywie
 *   kieszenie[i] = { u0, v0, u1, v1, poziom, wariant }
 *   detale[i]    = { typ, u, v, du, dv, obrot, poziom, strona, h?, wariant? }   (u, v) — środek; obrot 0 — wzdłuż u, 90 — wzdłuż v
 *   wolne[i]     = { typ: 'napis' | 'godlo' | 'wieza', u0, v0, u1, v1, poziom }
 */
export function ulozWnetrze(we) {
  const { plaskie, polac, uv, los, par } = we;
  const opcje = we.opcje || {};
  const s = par.skala;
  const gestosc = opcje.gestosc == null ? 1 : opcje.gestosc;
  const wynik = { pola: [], nakladki: [], kieszenie: [], detale: [], wolne: [] };
  const zajete = [];                                   // { u0, v0, u1, v1, poziom, strona }
  const [ox, oy] = uv.os;
  const pasy = we.pasy || [];
  const wolny = (r, poziom, strona, m = 0) => {
    const rr = m ? rozszerz(r, m) : r;
    // pas malowany zostaje czysty: nic na nim nie stoi (linie podziału mogą go przecinać)
    for (let i = 0; i < pasy.length; i++) {
      const q = pasy[i];
      let mn = Infinity, mx = -Infinity;
      for (const [u, v] of [[rr.u0, rr.v0], [rr.u1, rr.v0], [rr.u1, rr.v1], [rr.u0, rr.v1]]) {
        const p = uv.naXY(u, v);
        const d = q.nx * p[0] + q.ny * p[1];
        if (d < mn) mn = d; if (d > mx) mx = d;
      }
      if (mn < q.d1 + 1.5 * s && mx > q.d0 - 1.5 * s) return false;
    }
    for (let i = 0; i < zajete.length; i++) {
      const z = zajete[i];
      if (z.poziom === poziom && z.strona === strona && przecina(rr, z)) return false;
    }
    return true;
  };
  const zajmij = (r, poziom, strona) => zajete.push({ u0: r.u0, v0: r.v0, u1: r.u1, v1: r.v1, poziom, strona });
  const wielokat = (r, m = 0) => uv.prostokat(r.u0 - m, r.v0 - m, r.u1 + m, r.v1 + m);

  // ── podział gilotynowy pola ───────────────────────────────────────────────────────────────────────────────
  function omin(c, kier, bb, cfg) {
    const mr = 2.2 * s;
    for (let iter = 0; iter < 4; iter++) {
      let ok = true;
      for (let i = 0; i < zajete.length; i++) {
        const r = zajete[i];
        if (r.poziom !== cfg.poziom || r.strona !== cfg.strona) continue;
        if (kier === 'u') {
          if (c > r.u0 - mr && c < r.u1 + mr && r.v1 > bb.v0 && r.v0 < bb.v1) { c = c - (r.u0 - mr) < r.u1 + mr - c ? r.u0 - mr : r.u1 + mr; ok = false; }
        } else if (c > r.v0 - mr && c < r.v1 + mr && r.u1 > bb.u0 && r.u0 < bb.u1) { c = c - (r.v0 - mr) < r.v1 + mr - c ? r.v0 - mr : r.v1 + mr; ok = false; }
      }
      if (ok) return c;
    }
    return null;
  }
  function pusteOdRezerw(bb, cfg) {
    const b = rozszerz(bb, 1);
    for (let i = 0; i < zajete.length; i++) {
      const r = zajete[i];
      if (r.poziom === cfg.poziom && r.strona === cfg.strona && przecina(b, r)) return false;
    }
    return true;
  }
  /**
   * Czy cięcie (kier 'u': u = c, 'v': v = c) mija któryś narożnik pola o mniej niż 6 j.: obok krawędzi prawie równoległej
   * do cięcia zostałaby drzazga (pasek 1–2 j. przy schodku pokrywy, trójkącik przy skośnym końcu płyty).
   */
  function zaBlisko(kawalki, kier, c) {
    const odstep = 6 * s;
    for (const k of kawalki) {
      for (let i = 0, n = k.w.length; i < n; i++) {
        if (k.f[i] === KR.SZEW && k.f[(i + n - 1) % n] === KR.SZEW) continue;      // punkt w środku pola (styk szwów)
        const d = Math.abs((kier === 'u' ? k.w[i][0] * ox + k.w[i][1] * oy : -k.w[i][0] * oy + k.w[i][1] * ox) - c);
        if (d > 0.05 * s && d < odstep) return true;
      }
    }
    return false;
  }
  function podziel(pole, cfg, gl) {
    if (gl >= cfg.maxGl) return [pole];
    const bb = pudloUV(pole.k, uv.os);
    const U = bb.u1 - bb.u0, V = bb.v1 - bb.v0;
    const maxU = cfg.maxU * los.zakres(0.82, 1.18), maxV = cfg.maxV * los.zakres(0.82, 1.18);
    const chceU = U > maxU, chceV = V > maxV && !cfg.tylkoU;
    if (!chceU && !chceV) return [pole];
    const kolej = chceU && chceV ? (U / maxU >= V / maxV ? ['u', 'v'] : ['v', 'u']) : chceU ? ['u'] : ['v'];
    for (const kier of kolej) {
      const dl = kier === 'u' ? U : V, a0 = kier === 'u' ? bb.u0 : bb.v0;
      const proby = los.tasuj([0.38, 0.62, 0.44, 0.56, 0.32, 0.68]);
      for (const f of proby) {
        let c = omin(a0 + dl * (f + los.zakres(-0.025, 0.025)), kier, bb, cfg);
        if (c == null || c - a0 < cfg.minBok || a0 + dl - c < cfg.minBok) continue;
        if (zaBlisko(pole.k, kier, c)) continue;
        const wzdluz = kier === 'u' ? V : U;                     // długość cięcia
        const waski = Math.min(c - a0, a0 + dl - c);
        let czesci, zet = false;
        const amp = ogr(0.22 * waski, 5 * s, 11 * s) * los.znak();
        if (cfg.z.ile > 0 && wzdluz >= 50 * s && waski >= 22 * s && pusteOdRezerw(bb, cfg) && !zaBlisko(pole.k, kier, c + amp) && los.szansa(cfg.z.szansa)) {
          const b0 = kier === 'u' ? bb.v0 : bb.u0;
          const tJ = b0 + wzdluz * los.zakres(0.36, 0.64) - Math.abs(amp) / 2;
          const pts = kier === 'v'
            ? [[-DUZO, c], [tJ, c], [tJ + Math.abs(amp), c + amp], [DUZO, c + amp]]
            : [[c, -DUZO], [c, tJ], [c + amp, tJ + Math.abs(amp)], [c + amp, DUZO]];
          czesci = tnijLamana(pole.k, pts.map((p) => uv.naXY(p[0], p[1])), cfg.flaga);
          zet = true;
        } else {
          czesci = kier === 'u' ? tnijProsta(pole.k, ox, oy, c, cfg.flaga) : tnijProsta(pole.k, -oy, ox, c, cfg.flaga);
        }
        const [A, B] = czesci;
        if (!A.length || !B.length || poleKawalkow(A) < cfg.minPole || poleKawalkow(B) < cfg.minPole) continue;
        if (zet) cfg.z.ile--;
        return podziel({ k: A }, cfg, gl + 1).concat(podziel({ k: B }, cfg, gl + 1));
      }
    }
    return [pole];
  }

  /** Narożnik: z pola wycina podpole w rogu linią L ze skosem 45° (dwa pola: narożnik wypukły i reszta w kształcie L). */
  function naroznik(pole, cfg) {
    const bb = pudloUV(pole.k, uv.os);
    const U = bb.u1 - bb.u0, V = bb.v1 - bb.v0;
    if (U < 46 * s || V < 28 * s || !pusteOdRezerw(bb, cfg)) return null;
    const su = los.znak(), sv = los.znak();
    const wu = U * los.zakres(0.36, 0.5), wv = V * los.zakres(0.4, 0.54);
    const uc = su > 0 ? bb.u1 - wu : bb.u0 + wu, vc = sv > 0 ? bb.v1 - wv : bb.v0 + wv;
    const cD = ogr(0.32 * Math.min(wu, wv), 4 * s, 9 * s);
    const pts = [[uc + su * DUZO, vc], [uc + su * cD, vc], [uc, vc + sv * cD], [uc, vc + sv * DUZO]];
    const [L, P] = tnijLamana(pole.k, pts.map((p) => uv.naXY(p[0], p[1])), cfg.flaga);
    const H = su * sv > 0 ? P : L, R = su * sv > 0 ? L : P;
    if (!H.length || !R.length || poleKawalkow(H) < cfg.minPole || poleKawalkow(R) < cfg.minPole) return null;
    return [{ k: H }, { k: R }];
  }

  // ── szukanie wolnego miejsca: środek najspokojniejszego obszaru (największy margines), potem preferencja ──────
  function wolneMiejsce(du, dv, pasuje, bb, preferencja) {
    const krok = 3 * s;
    const marg = [11 * s, 8 * s, 5.5 * s, 3.5 * s];
    let naj = null;
    for (let mi = 0; mi < marg.length && !naj; mi++) {
      const m = marg[mi];
      for (let v = bb.v0 + m; v + dv <= bb.v1 - m + 1e-9; v += krok) {
        for (let u = bb.u0 + m; u + du <= bb.u1 - m + 1e-9; u += krok) {
          const r = { u0: u, v0: v, u1: u + du, v1: v + dv };
          if (!pasuje(r, m)) continue;
          const oc = preferencja(r);
          if (!naj || oc > naj.oc) naj = { r, oc };
        }
      }
    }
    return naj ? naj.r : null;
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════════════
  let pokrywa = null;
  let stykPokrywy = null;                              // podział pól bazy pasami styku wzdłuż krawędzi pokrywy
  const STYK_A = 0.9 * s, STYK_B = 3.2 * s;            // pierścienie styku: tuż za ścianą elementu i tam, gdzie cień styku gaśnie
  let podPokrywa = null, widoczne = plaskie ? [plaskie] : [];
  const bbP = plaskie ? pudloUV([plaskie], uv.os) : null;
  const poleP = plaskie ? poleKawalkow([plaskie]) : 0;

  // ── 1. pokrywa: duża płyta drugiej warstwy po wewnętrznej stronie (dalej od głównej krawędzi) ──────────────────
  if (plaskie && opcje.pokrywa !== false) {
    const U = bbP.u1 - bbP.u0, V = bbP.v1 - bbP.v0;
    const wn = odsunKawalek(plaskie, () => par.margPokrywy);
    if (wn && U >= 70 * s && V >= 28 * s) {
      let kaw, ukryte;
      if (V >= 46 * s) {
        // krawędź w kształcie Z: prosto — skos 45° — prosto (motyw stylu: wzor.md § 1.4)
        const odwr = los.szansa(0.5);
        const fDuzy = los.zakres(0.30, 0.38), fMaly = los.zakres(0.56, 0.64);
        const vA = bbP.v0 + V * (odwr ? fDuzy : fMaly), vB = bbP.v0 + V * (odwr ? fMaly : fDuzy);
        const dl = Math.abs(vB - vA);
        const uJ = bbP.u0 + U * los.zakres(0.38, 0.58) - dl / 2;
        const lam = (e) => [[bbP.u0 - DUZO, vA + e], [uJ, vA + e], [uJ + dl, vB + e], [bbP.u1 + DUZO, vB + e]].map((p) => uv.naXY(p[0], p[1]));
        kaw = tnijLamana([wn], lam(0), KR.NAKLADKA)[0];
        ukryte = tnijLamana([plaskie], lam(2.2 * s), KR.SZEW);              // linia ukryta pod pokrywą: [pod, widoczne]
        stykPokrywy = (k) => { let t = k; for (const e of [-STYK_A, -STYK_B]) { const [a, b] = tnijLamana(t, lam(e), KR.SZEW); t = a.concat(b); } return t; };
      } else {
        // wąski pas: pokrywa-jęzor od jednego końca, wolny koniec ścięty 45° z obu stron
        const bw = pudloUV([wn], uv.os);
        const Vw = bw.v1 - bw.v0;
        const dlP = U * los.zakres(0.36, 0.46);
        const odLewej = los.szansa(0.5);
        const c = 0.3 * Vw;
        const jezor = (e) => (odLewej
          ? uv.prostokat(bw.u0 - 1, bw.v0 - 0.01, bw.u0 + dlP - e, bw.v1 + 0.01, [0, c, c, 0])
          : uv.prostokat(bw.u1 - dlP + e, bw.v0 - 0.01, bw.u1 + 1, bw.v1 + 0.01, [c, 0, 0, c]));
        kaw = czescWspolna([wn], jezor(0), KR.NAKLADKA);
        const w2 = jezor(2 * s);
        ukryte = [czescWspolna([plaskie], w2, KR.SZEW), wytnijOtwor([plaskie], w2, KR.SZEW)];
        stykPokrywy = (k) => { let t = k; for (const e of [-STYK_A, -STYK_B]) { const w = jezor(e); t = wytnijOtwor(t, w, KR.SZEW).concat(czescWspolna(t, w, KR.SZEW)); } return t; };
      }
      // pokrywa nie kończy się drzazgą: zostaje najdłuższy odcinek, na którym ma co najmniej 13 j. szerokości
      if (kaw.length) {
        const bk = pudloUV(kaw, uv.os);
        const krok = 3 * s, minSzer = 13 * s;
        let naj = null, biez = null;
        for (let u = bk.u0; u < bk.u1 - 1e-6; u += krok) {
          const u1 = Math.min(u + krok, bk.u1);
          const szer = poleKawalkow(czescWspolna(kaw, uv.prostokat(u, bk.v0 - 1, u1, bk.v1 + 1), KR.SZEW)) / (u1 - u);
          if (szer >= minSzer) { if (!biez) biez = [u, u1]; else biez[1] = u1; if (!naj || biez[1] - biez[0] > naj[1] - naj[0]) naj = biez; } else biez = null;
        }
        if (!naj) kaw = [];
        else {
          if (naj[0] > bk.u0 + 1e-6) kaw = tnijProsta(kaw, ox, oy, naj[0], KR.NAKLADKA)[1];
          if (naj[1] < bk.u1 - 1e-6) kaw = tnijProsta(kaw, ox, oy, naj[1], KR.NAKLADKA)[0];
        }
      }
      if (kaw.length && poleKawalkow(kaw) > 0.18 * poleP && ukryte[0].length && ukryte[1].length) {
        for (const k of kaw) k.f = k.f.map((f) => (f === KR.SZEW ? f : KR.NAKLADKA));
        pokrywa = { rodzaj: 'pokrywa', k: kaw, wys: par.wysPokrywy, poziom: 0, pudlo: pudloUV(kaw, uv.os) };
        podPokrywa = ukryte[0]; widoczne = ukryte[1];
      }
    }
  }

  // ── 2. wolne pola: napis (na pokrywie), godło i wieże (na bazie albo tam, gdzie się mieszczą) ───────────────────
  if (plaskie) {
    const naPokrywie = (r, m) => pokrywa && wolny(r, 1, 0, m * 0.5) && zawieraWielokat(pokrywa.k, wielokat(r, m));
    const naBazie = (r, m) => wolny(r, 0, 0, m * 0.5) && zawieraWielokat(widoczne, wielokat(r, m));
    const rezerwuj = (typ, du, dv, gdzie, preferencja) => {
      for (const g of gdzie) {
        if (g === 1 && !pokrywa) continue;
        const bb = g === 1 ? pokrywa.pudlo : pudloUV(widoczne, uv.os);
        const r = wolneMiejsce(du, dv, g === 1 ? naPokrywie : naBazie, bb, preferencja(bb));
        if (!r) continue;
        zajmij(r, g, 0);
        wynik.wolne.push({ typ, u0: r.u0, v0: r.v0, u1: r.u1, v1: r.v1, poziom: g });
        return true;
      }
      return false;
    };
    const U = bbP.u1 - bbP.u0;
    // wieże (barbeta 0,04 L z zapasem) — najpierw: mają pierwszeństwo przed naklejkami; na pokrywie, kolejne na bazie
    for (let i = 0, n = opcje.wieze || 0; i < n; i++) {
      rezerwuj('wieza', 27 * s, 27 * s, i % 2 ? [0, 1] : [1, 0], () => (r) => -(i % 2 ? r.u0 : -r.u0) * 0.01);
    }
    // napis TERRA NOVA: 0,118 × 0,024 L, wzdłuż głównej krawędzi, przy wewnętrznym brzegu pokrywy
    if (opcje.napis !== false && (opcje.napis === true || U >= 96 * s)) {
      rezerwuj('napis', 72 * s, 14.5 * s, [1, 0], (bb) => (r) => (r.v0 - bb.v0) * 0.08 - Math.abs((r.u0 + r.u1) / 2 - (bb.u0 + bb.u1) / 2) * 0.01);
    }
    // godło 0,04 L: środek największego spokojnego pola bazy, raczej w głębi płyty (przy głównej krawędzi staje wywietrznik)
    if (opcje.godlo !== false && (opcje.godlo === true || poleP >= 3200 * s * s)) {
      rezerwuj('godlo', 25 * s, 25 * s, [0, 1], (bb) => (r) => (r.v0 - bb.v0) * 0.02);
    }
  }

  // ── 3. pola warstwy bazowej ───────────────────────────────────────────────────────────────────────────────
  const zLicznik = { ile: opcje.ciecZ == null ? 2 : opcje.ciecZ, szansa: 0.6 };
  if (plaskie) {
    const cfg = {
      maxU: 60 * s / Math.sqrt(gestosc), maxV: 38 * s / Math.sqrt(gestosc), minBok: 15 * s, minPole: 230 * s * s, maxGl: 5,
      flaga: KR.ROWEK, poziom: 0, strona: 0, z: zLicznik, tylkoU: false,
    };
    let pola = podziel({ k: widoczne }, cfg, 0);
    // jeden narożnik L w największym spokojnym polu
    if (opcje.naroznik !== false) {
      const wgPola = pola.map((p, i) => [poleKawalkow(p.k), i]).sort((a, b) => b[0] - a[0]);
      for (const [, i] of wgPola) {
        const para = naroznik(pola[i], cfg);
        if (para) { pola = pola.slice(0, i).concat(para, pola.slice(i + 1)); break; }
      }
    }
    for (const p of pola) wynik.pola.push({ k: p.k, ton: los.zakres(-0.5, 0.5), strona: 0, widoczne: true });
    if (podPokrywa) wynik.pola.push({ k: podPokrywa, ton: los.zakres(-0.3, 0.3), strona: 0, widoczne: false });
  }

  // ── 4. pola pokrywy ───────────────────────────────────────────────────────────────────────────────────────
  if (pokrywa) {
    const cfg = {
      maxU: 78 * s, maxV: 46 * s, minBok: 18 * s, minPole: 320 * s * s, maxGl: 3,
      flaga: KR.ROWEK, poziom: 1, strona: 0, z: { ile: 0, szansa: 0 }, tylkoU: false,
    };
    pokrywa.pola = podziel({ k: pokrywa.k }, cfg, 0).map((p) => ({ k: p.k, ton: los.zakres(-0.25, 0.45) }));
    wynik.nakladki.push(pokrywa);
  }

  // ── 5. pola połaci: jeden pas dzielony w poprzek (duże pola — połać jest najspokojniejszą częścią płyty) ────────
  const polaPolaci = [];
  if (polac) {
    const cfg = {
      maxU: 66 * s, maxV: 1e9, minBok: 20 * s, minPole: 200 * s * s, maxGl: 4,
      flaga: KR.ROWEK, poziom: 0, strona: 1, z: { ile: 0, szansa: 0 }, tylkoU: true,
    };
    for (const p of podziel({ k: [polac] }, cfg, 0)) {
      const pole = { k: p.k, ton: los.zakres(-0.5, 0.5), strona: 1, widoczne: true };
      wynik.pola.push(pole); polaPolaci.push(pole);
    }
  }

  // ── kotwice elementu w polu: naroża i osie pola, w stałym odstępie od jego brzegu ────────────────────────────
  function kotwice(bb, du, dv, m) {
    const us = [bb.u0 + m, (bb.u0 + bb.u1 - du) / 2, bb.u1 - m - du];
    const vs = [bb.v0 + m, (bb.v0 + bb.v1 - dv) / 2, bb.v1 - m - dv];
    const lista = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      if (us[i] < bb.u0 + m - 1e-9 || vs[j] < bb.v0 + m - 1e-9) continue;
      lista.push({ u0: us[i], v0: vs[j], u1: us[i] + du, v1: vs[j] + dv, naroze: i !== 1 && j !== 1, srodek: i === 1 && j === 1 });
    }
    return lista;
  }
  /** Powierzchnie, na których stoją elementy: pola bazy widoczne (poziom 0), pola pokrywy (poziom 1), pola połaci. */
  const powierzchnie = [];
  for (const p of wynik.pola) if (p.widoczne) powierzchnie.push({ pole: p, poziom: 0, strona: p.strona });
  if (pokrywa) for (const p of pokrywa.pola) powierzchnie.push({ pole: p, poziom: 1, strona: 0 });
  for (const pw of powierzchnie) { pw.bb = pudloUV(pw.pole.k, uv.os); pw.pow = poleKawalkow(pw.pole.k); }

  /**
   * Stawia element du × dv: przegląda kotwice pól (posortowane oceną), pierwsza, która mieści się w polu z odstępem
   * `m` i nie nachodzi na nic zajętego. `filtr(pw)` wybiera powierzchnie, `ocena(r, pw, kotwica)` — im większa, tym lepiej.
   */
  function postaw(du, dv, m, filtr, ocena) {
    const kandydaci = [];
    for (const pw of powierzchnie) {
      if (!filtr(pw)) continue;
      const dvR = pw.strona === 1 ? dv * we.cosPolaci : dv;         // na połaci rzut jest krótszy w poprzek
      for (const k of kotwice(pw.bb, du, dvR, m)) kandydaci.push({ r: k, pw, oc: ocena(k, pw, k) + los.zakres(0, 0.01) });
    }
    kandydaci.sort((a, b) => b.oc - a.oc);
    for (const c of kandydaci) {
      if (!wolny(c.r, c.pw.poziom, c.pw.strona, m * 0.6)) continue;
      // na pokrywie odstęp liczy się od jej właściwej płyty (cofniętej o falc), nie od obrysu
      if (!zawieraWielokat(c.pw.pole.k, wielokat(c.r, m * 0.85 + (c.pw.poziom === 1 ? par.szerFalcu : 0)))) continue;
      zajmij(c.r, c.pw.poziom, c.pw.strona);
      return c;
    }
    return null;
  }
  const odl = (r, f) => Math.hypot((r.u0 + r.u1) / 2 - f[0], (r.v0 + r.v1) / 2 - f[1]);

  if (plaskie) {
    const U = bbP.u1 - bbP.u0, V = bbP.v1 - bbP.v0;
    // OGNISKA szczegółu: jedno przy końcu płyty (na bazie), drugie na pokrywie po przeciwnej stronie
    const koniec = los.szansa(0.5);
    const ogniskoA = [koniec ? bbP.u0 + U * 0.16 : bbP.u1 - U * 0.16, bbP.v0 + V * 0.22];
    const ogniskoB = pokrywa
      ? [koniec ? pokrywa.pudlo.u1 - U * 0.14 : pokrywa.pudlo.u0 + U * 0.14, pokrywa.pudlo.v1 - V * 0.16]
      : [koniec ? bbP.u1 - U * 0.2 : bbP.u0 + U * 0.2, bbP.v0 + V * 0.7];

    // ── 6. łaty drugiej warstwy: prostokąty ze ścięciami 45°, w narożu pola, krawędzie równoległe do linii ───────
    const ileLat = ogr(Math.round((poleP / (4200 * s * s)) * gestosc), 1, 3) + (opcje.laty || 0);
    for (let i = 0; i < ileLat; i++) {
      const naPokr = pokrywa && i === 1;
      const kand = powierzchnie.filter((pw) => pw.strona === 0 && pw.poziom === (naPokr ? 1 : 0) && pw.pow > 900 * s * s);
      if (!kand.length) continue;
      let ok = null;
      for (let proba = 0; proba < 3 && !ok; proba++) {
        const du = los.zakres(28, 48) * s * (1 - proba * 0.18), dv = los.zakres(14, 23) * s * (1 - proba * 0.15);
        ok = postaw(du, dv, 3.2 * s, (pw) => kand.includes(pw) && pw.bb.u1 - pw.bb.u0 >= du + 9 * s && pw.bb.v1 - pw.bb.v0 >= dv + 8 * s,
          (r, pw, k) => (k.naroze ? 1 : k.srodek ? -2 : 0) - odl(r, i === 0 ? ogniskoA : ogniskoB) / (U + V));
      }
      if (!ok) continue;
      const r = ok.r, c = Math.min(r.u1 - r.u0, r.v1 - r.v0) * los.zakres(0.2, 0.3);
      const rog = los.calk(0, 3);
      const sc = [0, 0, 0, 0]; sc[rog] = c; if (los.szansa(0.5)) sc[(rog + 1) % 4] = c;
      const wLaty = uv.prostokat(r.u0, r.v0, r.u1, r.v1, sc);
      wynik.nakladki.push({
        rodzaj: 'lata', pola: [{ k: [kawalek(wLaty, KR.NAKLADKA)], ton: los.zakres(-0.2, 0.5) }], wielokat: wLaty,
        wys: par.wysNakladki, poziom: ok.pw.poziom, pudlo: r, sruby: true, sciecia: sc,
      });
    }

    // ── 7. kieszenie: wpust prostokątny w polu (ciemne wnętrze z osprzętem) ───────────────────────────────────
    const ileKieszeni = Math.round(ogr(poleP / (4200 * s * s), 0, 2.4) * gestosc);
    const wariantKieszeni = los.calk(0, 2);
    for (let i = 0; i < ileKieszeni; i++) {
      const du = los.zakres(17, 23) * s, dv = los.zakres(8.5, 11) * s;
      const ok = postaw(du, dv, 4.2 * s, (pw) => pw.strona === 0 && (i === 0 ? pw.poziom === 0 : true) && pw.pow > 700 * s * s,
        (r, pw, k) => (k.naroze ? 0.6 : k.srodek ? -1 : 0) - odl(r, i === 0 ? ogniskoA : ogniskoB) / (U + V)
          - (wynik.kieszenie.some((q) => odl(r, [(q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2]) < 40 * s) ? 5 : 0));
      if (!ok) continue;
      ok.pw.pole.k = wytnijOtwor(ok.pw.pole.k, wielokat(ok.r), KR.KIESZEN);
      wynik.kieszenie.push({ ...ok.r, poziom: ok.pw.poziom, wariant: (wariantKieszeni + i) % 3 });
    }

    // ── 7b. luki serwisowe: pole w polu — prostokąt ze ściętym narożem obwiedziony rowkiem, w licu płyty ───────────
    const ileLukow = opcje.luki == null ? (poleP * gestosc >= 9000 * s * s ? 2 : poleP * gestosc >= 2600 * s * s ? 1 : 0) : opcje.luki;
    for (let i = 0; i < ileLukow; i++) {
      const du = los.zakres(13, 19) * s, dv = los.zakres(10, 14) * s;
      const ok = postaw(du, dv, 4 * s, (pw) => pw.strona === 0 && pw.pow > 800 * s * s,
        (r, pw, k) => (k.naroze ? 0.5 : -0.5) - odl(r, i ? ogniskoA : ogniskoB) / (U + V));
      if (!ok) continue;
      const r = ok.r;
      const sc = [0, 0, 0, 0]; sc[los.calk(0, 3)] = Math.min(du, dv) * 0.24;
      const w = uv.prostokat(r.u0, r.v0, r.u1, r.v1, sc);
      ok.pw.pole.k = wytnijOtwor(ok.pw.pole.k, w, KR.ROWEK);
      const luk = { k: [kawalek(w, KR.ROWEK)], ton: (ok.pw.pole.ton || 0) + 0.4, strona: 0, widoczne: true, luk: true };
      if (ok.pw.poziom === 1) pokrywa.pola.push(luk); else wynik.pola.push(luk);
      wynik.detale.push({ typ: 'sruby', u: (r.u0 + r.u1) / 2, v: (r.v0 + r.v1) / 2, du: du - 3 * s, dv: dv - 3 * s, obrot: 0, poziom: ok.pw.poziom, strona: 0, sciecia: sc });
    }

    // ── 8. detale: skupione wokół ognisk ─────────────────────────────────────────────────────────────────────
    const detal = (typ, du, dv, m, ognisko, filtr, extra) => {
      const ok = postaw(du, dv, m, filtr, (r, pw, k) => (k.srodek ? -0.5 : 0.2) - 2.5 * odl(r, ognisko) / (U + V));
      if (!ok) return null;
      const r = ok.r;
      const d = { typ, u: (r.u0 + r.u1) / 2, v: (r.v0 + r.v1) / 2, du, dv, obrot: 0, poziom: ok.pw.poziom, strona: ok.pw.strona, ...(extra || {}) };
      wynik.detale.push(d);
      return d;
    };
    const plaska = (pw) => pw.strona === 0;
    if (poleP >= 3000 * s * s) {
      detal('listwa', los.zakres(30, 40) * s, 5 * s, 3.4 * s, ogniskoB, (pw) => plaska(pw) && (!pokrywa || pw.poziom === 1));
    }
    const ileKlap = poleP * gestosc >= 13000 * s * s ? 2 : 1;
    for (let i = 0; i < ileKlap; i++) detal('klapa', los.zakres(15, 19) * s, los.zakres(11, 13.5) * s, 3.4 * s, i ? ogniskoB : ogniskoA, plaska);
    const ileBlokow = poleP * gestosc >= 13000 * s * s ? 2 : 1;
    for (let i = 0; i < ileBlokow; i++) {
      detal('blok', (los.zakres(8, 11) + 4) * s, los.zakres(6, 8) * s, 3.2 * s, i % 2 ? ogniskoA : ogniskoB, plaska, { h: los.zakres(2.0, 2.9) * s, zapas: 4 * s });
    }
    // wywietrznik przy głównej krawędzi, obok ogniska A (pod nim na ścianie stoi para lampek — plyta.js)
    detal('wywietrznik', 12.6 * s, 6.4 * s, 3 * s, [ogniskoA[0], bbP.v0], (pw) => plaska(pw) && pw.poziom === 0 && pw.bb.v0 < bbP.v0 + 6 * s);
    // para uchwytów przy ognisku
    detal('uchwyty', (2 * 3.4 + 2.2) * s, 1.2 * s, 2.6 * s, ogniskoA, plaska, { ile: 2 });
  }

  // połać: klapa i blok w jednym polu (reszta połaci czysta)
  if (polaPolaci.length) {
    const bbS = pudloUV([polac], uv.os);
    const szerP = (bbS.v1 - bbS.v0) / we.cosPolaci;
    const ogn = [bbS.u0 + (bbS.u1 - bbS.u0) * (los.szansa(0.5) ? 0.24 : 0.76), (bbS.v0 + bbS.v1) / 2];
    const naPolaci = (pw) => pw.strona === 1;
    const ocena = (r, pw, k) => (k.srodek ? 0.1 : 0) - 2.5 * odl(r, ogn) / (bbS.u1 - bbS.u0);
    if (szerP >= 13 * s) {
      const dv = Math.min(10.5 * s, szerP - 5 * s);
      const ok = postaw(15 * s, dv, 2.4 * s * we.cosPolaci, naPolaci, ocena);
      if (ok) wynik.detale.push({ typ: 'klapa', u: (ok.r.u0 + ok.r.u1) / 2, v: (ok.r.v0 + ok.r.v1) / 2, du: 15 * s, dv, obrot: 0, poziom: 0, strona: 1 });
      const dvB = Math.min(7 * s, szerP - 6 * s);
      const ok2 = postaw(9.5 * s, dvB, 2.4 * s * we.cosPolaci, naPolaci, ocena);
      if (ok2) wynik.detale.push({ typ: 'blok', u: (ok2.r.u0 + ok2.r.u1) / 2, v: (ok2.r.v0 + ok2.r.v1) / 2, du: 9.5 * s, dv: dvB, obrot: 0, poziom: 0, strona: 1, h: 2.2 * s, zapas: 0 });
    }
  }

  // ── 9. pierścienie styku: wierzchołki lica wokół elementów drugiej warstwy ──────────────────────────────────
  // AO siedzi w wierzchołkach, a pole ma je tylko w narożach i na siatce podziału — bez pierścienia element leży na
  // płycie „bez styku” (albo ciemna plama spod niego rozlewa się do najbliższego wierzchołka siatki). Pierścień to
  // podział pola SZWAMI (lico zostaje gładkie): strefa pod elementem, pas tuż za jego ścianą i pas, w którym cień
  // styku gaśnie. Z AO materiał bierze też brud — przy krawędzi nakładki zbiera się ciemniejszy pas 2–3 j.
  if (plaskie && opcje.styki !== false) {
    const pierscien = (pola, w0) => {
      const Pb = odsun(w0, -STYK_B), Pa = odsun(w0, -STYK_A), P0 = odsun(w0, 0.3 * s);
      if (Pb.length < 3 || Pa.length < 3) return;
      for (const p of pola) {
        if (!nachodzi(p.k, Pb)) continue;
        const wB = czescWspolna(p.k, Pb, KR.SZEW);
        const wA = czescWspolna(wB, Pa, KR.SZEW);
        p.k = wytnijOtwor(p.k, Pb, KR.SZEW).concat(wytnijOtwor(wB, Pa, KR.SZEW),
          P0.length >= 3 ? wytnijOtwor(wA, P0, KR.SZEW).concat(czescWspolna(wA, P0, KR.SZEW)) : wA);
      }
    };
    const polaPoziomu = (poziom) => (poziom === 1 ? (pokrywa ? pokrywa.pola : []) : wynik.pola.filter((p) => p.strona === 0 && p.widoczne));
    for (const nk of wynik.nakladki) if (nk.rodzaj === 'lata') pierscien(polaPoziomu(nk.poziom), nk.wielokat);
    for (const d of wynik.detale) {
      if (d.strona !== 0 || !['klapa', 'blok', 'listwa', 'wywietrznik'].includes(d.typ)) continue;
      pierscien(polaPoziomu(d.poziom), uv.prostokat(d.u - d.du / 2, d.v - d.dv / 2, d.u + d.du / 2, d.v + d.dv / 2));
    }
    if (pokrywa && stykPokrywy) for (const p of wynik.pola) if (p.strona === 0 && p.widoczne) p.k = stykPokrywy(p.k);
  }

  return wynik;
}
