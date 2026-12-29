// City builder — OSIEDLA, PRZEMYSŁ: drogi i działki strefy przemysłowej. Czysty JS, bez three, DOM i Math.random.
//
// GRZEBIEŃ. Od ulicy w głąb strefy idą proste drogi (ZĘBY) co ok. 124 m, a w kwartale między dwiema ulicami biegną na wylot. Działki stoją
// frontem do nich po obu stronach, ściana w ścianę, więc nie zostają puste pasy ani między działkami, ani na tyłach strefy. Huta mieści się
// między dwoma zębami, a za nią dwie małe działki. Kombinat zajmuje dwa takie miejsca i ząb między nimi; obok zostaje plac dla ciężarówek.
// Na zewnątrz zakrętu ulicy zęby rozeszłyby się w klin, dlatego sąsiednie łączy tam DROGA PO ŁUKU za działkami frontowymi.
//
// Miejsca zębów wybiera programowanie dynamiczne: największe pole działek 54,4 m głębokości po obu stronach. Zależą tylko od kształtu strefy
// i ulic, tak jak reszta szkieletu (`osiedleUklad.js`).
import { GLEBOKIE_PRZEMYSLU_TN as TYPY, PROGRAMY_PRZEMYSLU_TN, wariantBudynku } from './katalogBudowy.js';
import { Linia, Zajete, BRZEG, biegiLinii, zaokraglona, naCieciwie, rzutBudynku, rozdzielone, korytarz, blisko, h01, r2 } from './osiedleGeometria.js';

/** Zasady grzebienia [m]: krok szukania, głębokość działki, odstęp od drogi, odległość zęba od narożnika dwóch ulic i od końca strefy. */
export const GRZEBIEN = Object.freeze({ krok: 4, dzialka: 54.4, bok: 51.7, luz: 0.15, odNaroza: 26, odKonca: 10, prosta: 1 / 400, zakret: 9 });
const C = GRZEBIEN;

/** Kawałki [a, b] linii, na których spełniony jest warunek (próbki co ~3 m), nie krótsze niż `min`. */
function czesci(a, b, ok, min) {
  const out = [], n = Math.max(1, Math.ceil((b - a) / 3)), k = (b - a) / n;
  let od = -1;
  for (let i = 0; i <= n; i++) {
    const s = a + k * i, v = ok(s);
    if (v && od < 0) od = s;
    if (od >= 0 && (!v || i === n)) { const e = v ? s : s - k; if (e - od >= min) out.push([od, e]); od = -1; }
  }
  return out;
}

/** Dopisuje do szkieletu `Sz` drogi strefy przemysłowej: `drogi`, `wjazdy` i `grzebien` [{ L, a, b, d0, ulica, zeby }]. */
export function szkieletPrzemyslu(Sz, strefa) {
  const { T, W } = Sz, G = W.glowna, w = W.wjazd, zaj = new Zajete(64), przed = strefa.bramyPrzed || [];
  // linia, od której zaczynają się działki: chodnik ulicy, a za inną strefą jej tylna krawędź
  const bazy = T.linie(0.02, [0, 0], 14).map((L) => ({ L, d0: 0.02, ulica: true }));
  for (const L of T.linie(BRZEG.przemysl + 0.1, [0, 0], 14)) for (const [a, b] of czesci(0, L.L, (s) => { const p = L.obok(s, 1); return T.strona(p[0], p[1]).ulica !== 0; }, 40)) bazy.push({ L: new Linia(L.wytnij(a, b)), d0: BRZEG.przemysl + 0.1, ulica: false });
  const biegi = [];
  for (const B of bazy) for (const [a, b] of biegiLinii(B.L)) for (const [c, d] of czesci(a, b, (s) => Math.abs(B.L.krzywizna(Math.max(a, s - 14), Math.min(b, s + 14))) < C.prosta, 20)) {
    const nar = (s, konA) => (Math.abs(s - (konA ? a : b)) < 1 && !(B.L.zamknieta ? false : konA ? a < 0.1 : b > B.L.L - 0.1) ? C.odNaroza : C.odKonca);
    biegi.push({ ...B, a: c, b: d, od: c + nar(c, true), dok: d - nar(d, false), zeby: [] });
  }
  biegi.sort((p, q) => q.b - q.a - (p.b - p.a) || p.L.P[0][0] - q.L.P[0][0]);

  /** Ząb w miejscu `s` biegu: { s, p0, n, dl, przelot } albo null; `dl` — jak daleko od linii `B.L` sięga droga. */
  const zab = (B, s) => {
    const p0 = B.L.punkt(s), k = B.L.kier(s), n = [-k[1], k[0]], q = (t) => [p0[0] + n[0] * t, p0[1] + n[1] * t], o = T.strona(...q(2)), u = o.ulica - B.d0;
    // prosto do chodnika prawdziwej ulicy, a przez strefę z przodu tylko tam, gdzie nie stoi budowla osobna
    if (Math.abs(T.odChodnika(...q(u))) > 0.4) return null;
    if (u < -1 && strefa.przedStrefa?.some((r) => !rozdzielone(korytarz(p0, n, 0, u, 0, w.pol + 1.6), r, 0))) return null;
    let t = 0, druga = false;
    for (; t < 460; t += 8) {
      const r = korytarz(p0, n, 0, t, t + 8, w.pol);
      if (!T.zawiera(r) || zaj.trafia(r, 0.1)) break;
      if (T.gleb(...q(t + 8)) < B.d0 + t + 6) druga = true;
    }
    for (const kr of [4, 2, 1]) { const r = korytarz(p0, n, 0, t, t + kr, w.pol); if (T.zawiera(r) && !zaj.trafia(r, 0.1)) t += kr; }
    // na wylot: do chodnika ulicy naprzeciw
    let przelot = false;
    if (druga && T.odChodnika(...q(t)) < 3) { let a = t, b = t + 6; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (T.odChodnika(...q(m)) > 0.02) a = m; else b = m; } if (b < t + 5.9) { t = a; przelot = true; } }
    if (przelot && blisko(strefa.skrzyzowania, ...q(t))) { przelot = false; t -= 12; }
    return t < 40 ? null : { s, p0, n, dl: t, przelot, u };
  };
  const dzialka = (z, bok, t) => { const a = w.pol + C.luz, x = z.n[1] * bok, y = -z.n[0] * bok, P = (l, g) => [z.p0[0] + z.n[0] * l + x * g, z.p0[1] + z.n[1] * l + y * g]; return [P(t, a), P(t + C.bok, a), P(t + C.bok, a + C.dzialka), P(t, a + C.dzialka)]; };
  /** Działki 51,7 m wzdłuż zęba po jednej stronie: czworokąty od ulicy w głąb. */
  const kolumna = (z, bok) => { const out = []; for (let t = 0.1; t + C.bok / 2 <= z.dl;) { const q = dzialka(z, bok, t); if (T.zawiera(q) && !zaj.trafia(q, 0.1)) { out.push(q); t += C.bok + 0.3; } else t += 6; } return out; };
  const POLE = C.bok * C.dzialka, JEDEN = Math.ceil((C.dzialka + 2 * w.pol + 1) / C.krok), DWA = Math.ceil((2 * C.dzialka + 2 * w.pol + 0.6) / C.krok), PRZES = Math.round((w.pol + C.dzialka + 0.6) / C.krok), WPR = Math.round(w.pol / C.krok) + 1, FRONT = Math.ceil((C.bok + 0.3) / C.krok);
  // ząb przy skrzyżowaniu tylko wtedy, gdy strefa nie miałaby inaczej żadnego wjazdu
  for (const przySkrzyzowaniu of [false, true]) if (!Sz.wjazdy.length) for (const B of biegi) {
    const n = Math.floor((B.dok - B.od) / C.krok);
    if (n < 0) continue;
    const Z = [];
    for (let i = 0; i <= n; i++) {
      const z = zab(B, B.od + i * C.krok);
      if (!z || (!przySkrzyzowaniu && blisko(strefa.skrzyzowania, z.p0[0] + z.n[0] * z.u, z.p0[1] + z.n[1] * z.u))) { Z.push(null); continue; }
      z.kol = [kolumna(z, -1), kolumna(z, 1)];
      z.v = -700;
      // strefa za inną strefą: tam, gdzie tamta ma już wjazd, a nigdy tuż obok
      for (const b of przed) { const dx = b[0] - z.p0[0], dy = b[1] - z.p0[1], d = Math.abs(dx * z.n[1] - dy * z.n[0]); if (b[2] * z.n[0] + b[3] * z.n[1] > 0.98 && Math.abs(dx * z.n[0] + dy * z.n[1]) < 260) z.v += d < 2.2 ? 6000 : d < 24 ? -9000 : 0; }
      Z.push(z);
    }
    // f[j] — największe pole działek od miejsca j; moduł: ząb z dwiema kolumnami, z jedną (lewą albo prawą) albo działka frontem do ulicy
    const J = n + PRZES + JEDEN + 2, f = new Float64Array(J + DWA + 2), co = new Int8Array(J + 1), zeb = (j) => (j >= 0 && j <= n ? Z[j] : null);
    const front = (j) => { if (!B.ulica) return false; const s = B.od + (j - PRZES) * C.krok; if (s < 0.05 || s + C.bok > B.L.L) return false; const q = naCieciwie(B.L, s, { dl: C.bok, gl: C.dzialka }, 0.1); return !!q && T.zawiera(q.q) && !zaj.trafia(q.q, 0.1); };
    for (let j = J; j >= 0; j--) {
      let v = f[j + 1], c = 0;
      const M = zeb(j), P = zeb(j - PRZES + WPR), dodaj = (x, k) => { if (x > v + 1e-6) { v = x; c = k; } };
      if (M) { const l = M.kol[0].length, p = M.kol[1].length; if (l && p) dodaj((l + p) * POLE + M.v + f[j + DWA], 1); if (l) dodaj(l * POLE + M.v + f[j + JEDEN], 2); }
      if (P && P.kol[1].length) dodaj(P.kol[1].length * POLE + P.v + f[j + JEDEN], 3);
      if (front(j)) dodaj(0.9 * POLE + f[j + FRONT], 4);
      f[j] = v; co[j] = c;
    }
    for (let j = 0; j < J;) {
      const c = co[j];
      if (c === 1 || c === 2 || c === 3) {
        const z = zeb(c === 3 ? j - PRZES + WPR : j);
        zaj.dodaj(korytarz(z.p0, z.n, 0, 0, z.dl, w.pol));
        for (const k of c === 1 ? [0, 1] : [c - 2]) for (const q of z.kol[k]) zaj.dodaj(q);
        B.zeby.push(dodajZab(Sz, B, z, biegi));
      } else if (c === 4) zaj.dodaj(naCieciwie(B.L, B.od + (j - PRZES) * C.krok, { dl: C.bok, gl: C.dzialka }, 0.1).q);
      j += c === 1 ? DWA : c === 2 || c === 3 ? JEDEN : c === 4 ? FRONT : 1;
    }
  }
  for (const B of biegi) B.zeby.sort((p, q) => p.s - q.s);
  Sz.grzebien = biegi;
  drogiPoLuku(Sz, strefa, biegi, G);
}

/** Ząb jako droga; na wylot — dwie drogi, każda z własnym wjazdem, spotykają się w środku kwartału. Zwraca rekord biegu { s, drogi }. */
function dodajZab(Sz, B, z, biegi) {
  const { T, W } = Sz, w = W.wjazd, G = W.glowna, q = (t) => [z.p0[0] + z.n[0] * t, z.p0[1] + z.n[1] * t];
  const zrob = (od, dokad, n, u, cudza) => {
    // `p` — punkt na głębokości drogi głównej, jak przy wjazdach osiedli
    const m = G.os - u, wj = { nrA: -1, s: 0, p: [od[0] + n[0] * m, od[1] + n[1] * m], n, u, przejazd: cudza, brama: true, koniec: null, doTylnej: false, zab: true };
    const d = { id: Sz.drogi.length, rodzaj: 'wjazd', L: new Linia([od, dokad]), jezdnia: w.jezdnia, chodnik: w.chodnik, pol: w.pol, kiedy: null, wjazd: wj, zUlicy: true, od: u, do: null, zab: true, dojazdy: [0] };
    Sz.wjazdy.push(wj); Sz.drogi.push(d);
    return d;
  };
  const srodek = q(z.dl / 2), a = zrob(q(z.u), z.przelot ? srodek : q(z.dl), z.n, z.u + B.d0, z.u < -1);
  const rek = { s: z.s, drogi: [a] };
  if (!z.przelot) return rek;
  const kon = q(z.dl), nn = [-z.n[0], -z.n[1]], o = T.strona(...q(z.dl - 2)), b = zrob(kon, srodek, nn, o.ulica, false);
  for (const C2 of biegi) { const r = C2.L.rzut(kon[0], kon[1]); if (C2 !== B && r.d < 1.5) { C2.zeby.push({ s: r.s, drogi: [b] }); break; } }
  return rek;
}

/** Droga po łuku na zewnątrz zakrętu ulicy: od ostatniego zęba przed zakrętem do pierwszego za nim. */
function drogiPoLuku(Sz, strefa, biegi, G) {
  const { T, W } = Sz;
  for (const A of T.linie(G.os, [G.pol - 0.15, G.pol], 24)) {
    const prosto = (s) => { const p = A.punkt(s); return biegi.some((B) => { const r = B.L.rzut(p[0], p[1]); return Math.abs(r.d - (G.os - B.d0)) < 1.5 && r.s >= B.a - 1 && r.s <= B.b + 1; }); };
    const zeby = Sz.wjazdy.filter((w) => w.zab).map((w) => A.rzut(w.p[0], w.p[1])).filter((r) => r.d < 0.8).map((r) => r.s).sort((a, b) => a - b);
    for (const [u0, u1] of czesci(0, A.L, (s) => !prosto(s), 24)) {
      if (A.krzywizna(u0 + 1, u1 - 1) > -1 / 1500) continue;                 // po wewnętrznej stronie zakrętu zęby same pokrywają ziemię
      const lewe = zeby.filter((s) => s <= u0 + 12 && s > u0 - 220), prawe = zeby.filter((s) => s >= u1 - 12 && s < u1 + 220), s0 = lewe.length ? lewe[lewe.length - 1] : u0, s1 = prawe.length ? prawe[0] : u1;
      if (s1 - s0 < 24) continue;
      const L = new Linia(A.wytnij(s0, s1)), dojazdy = [];
      if (lewe.length) dojazdy.push(0);
      if (prawe.length) dojazdy.push(L.L);
      if (!dojazdy.length) {
        // cała strefa na łuku: jeden wjazd tam, gdzie ulica jest najprostsza
        let naj = Infinity, sN = -1;
        for (let s = 10; s < L.L - 10; s += 3) { const p = L.punkt(s), k = L.kier(s), n = [-k[1], k[0]], kr = Math.abs(L.krzywizna(s - 9, s + 9)); if (kr < naj - 1e-6 && T.zawiera(korytarz(p, n, G.os, 0.05, G.os, W.wjazd.pol)) && Math.abs(T.odChodnika(p[0] - n[0] * G.os, p[1] - n[1] * G.os)) < 0.4) { naj = kr; sN = s; } }
        if (sN < 0) continue;
        const p = L.punkt(sN), k = L.kier(sN), n = [-k[1], k[0]], u = T.strona(p[0], p[1]).ulica, wj = { nrA: -1, s: sN, p, n, u, przejazd: false, brama: true, koniec: null, doTylnej: false };
        Sz.wjazdy.push(wj);
        Sz.drogi.push({ id: Sz.drogi.length, rodzaj: 'wjazd', L: new Linia([[p[0] + n[0] * (u - G.os), p[1] + n[1] * (u - G.os)], p]), jezdnia: W.wjazd.jezdnia, chodnik: W.wjazd.chodnik, pol: W.wjazd.pol, kiedy: null, wjazd: wj, zUlicy: true, od: u, do: G.os, dojazdy: [0] });
        dojazdy.push(sN);
      }
      Sz.A.push(L); Sz.konceA.push(null);
      Sz.drogi.push({ id: Sz.drogi.length, rodzaj: 'glowna', L: zaokraglona(L, C.zakret), jezdnia: G.jezdnia, chodnik: G.chodnik, pol: G.pol, kiedy: null, nrA: Sz.A.length - 1, dojazdy });
    }
  }
}

// ------------------------------------------------------------------------------------------------ działki

/** Działki strefy przemysłowej: `U` — układacz (`Uklad` z `osiedleUklad.js`) z drogami strefy jako przeszkodami. */
export function zabudujPrzemysl(strefa, lv, zs, Sz, U) {
  const { T, W } = Sz, progr = PROGRAMY_PRZEMYSLU_TN[Math.max(1, Math.min(4, lv))], prog = progr[(zs >>> 0) % progr.length];
  const male = [...new Set([...prog.front, ...prog.tyl, 'tn-f-52x54'])].map((k) => TYPY[k]).filter((e) => e.wielkosc <= 2).map((e) => ({ klocek: e.klocek, dl: e.dl, gl: e.gl, waga: 1, off: 0.1 })), o = { odstep: 0.3, odDrogi: 0.15, rozstaw: 0 };
  if (prog.front.some((k) => TYPY[k].wielkosc > 2)) duzeZaklady(U, Sz, prog, zs, lv);
  U.bloki(bokiZebow(U.drogi), male, { ...o, nrRzedu: 1 });
  U.bloki(T.linie(0.02), male, { ...o, rola: 'dzialka', nrRzedu: 0, przyDrodze: false });
  U.bloki(T.linie(W.linia2), male, { ...o, nrRzedu: 2 });                    // za drogą po łuku
  // sąsiednie działki tego samego miejsca dostają różne pliki
  const ileM = new Map(), rz = U.out.map((b) => rzutBudynku(b)[0]);
  U.out.forEach((b, i) => {
    const n = TYPY[b.klocek].modele.length, k = ileM.get(b.klocek) || 0, zajete = new Set();
    ileM.set(b.klocek, k + 1);
    let v = wariantBudynku(`${strefa.klucz}|${b.klocek}/${k}`, n);
    if (n > 1) { for (let j = 0; j < i; j++) if (U.out[j].klocek === b.klocek && !rozdzielone(rz[i], rz[j], 2)) zajete.add(U.out[j].wariant); for (let t = 0; t < n && zajete.has(v); t++) v = (v + 1) % n; }
    b.wariant = v;
  });
  return U.out;
}
/** Etaty jako miara: kombinat, huta i mała działka (średnio) — z `gospodarkaLiczby.js`, tylko do wyboru najlepszego rozkładu. */
const ETATY = Object.freeze({ kombinat: 600, huta: 200, mala: 43 });
/**
 * Huty i kombinaty między zębami, bramą do ulicy. Huta wchodzi między dwa sąsiednie zęby. Kombinat zabiera ząb, na którym staje; przy jednej
 * drodze zostaje obok niego kolumna małych działek, przy drugiej plac dla ciężarówek. Poziomy 2 i 3 idą kolejnością programu, a gdy kombinat się
 * nie mieści, staje tam huta. Na poziomie 4 rozkład wybiera programowanie dynamiczne: najwięcej miejsc pracy, także po dwa i trzy kombinaty ściana
 * w ścianę między drogami odległymi o trzy albo cztery odstępy.
 */
function duzeZaklady(U, Sz, prog, zs, lv) {
  const { T, W } = Sz, pol = W.wjazd.pol, KOL = C.dzialka + 0.4, typ = (w) => prog.front.map((k) => TYPY[k]).find((e) => (w > 3 ? e.wielkosc > 3 : e.wielkosc === 3)) || null, K = typ(4), H = typ(3) || (K && TYPY['tn-fh-104']);
  Sz.grzebien.forEach((B, nr) => {
    if (!B.ulica || !B.zeby.length) return;
    // węzły: początek prostego odcinka ulicy, zęby, koniec; za skrajnym zębem też jest miejsce, jeśli on sam ustąpi
    const X = [{ s: B.a, pol: 0.1, drogi: [], skraj: true }, ...B.zeby.map((z) => ({ ...z, pol })), { s: B.b, pol: 0.1, drogi: [], skraj: true }], n = X.length;
    const wolne = (i, j) => (j < n ? X[j].s - X[j].pol - X[i].s - X[i].pol : 0);
    /** Miejsce dla `ile` budynków `e` między węzłami i oraz j (zęby pomiędzy ustępują): { Q, zeby, kolumna } albo null. */
    const miejsce = (e, i, j, ile) => {
      const szer = wolne(i, j), zajmie = ile * e.dl + (ile - 1) * 0.4, luz = szer - zajmie;
      if (luz < 0.3) return null;
      const od = X[i].s + X[i].pol, lewa = !X[i].skraj && luz >= KOL + 0.3 ? od + KOL + 0.1 : null, prawa = !X[j].skraj && luz >= KOL + 0.3 ? od + luz - KOL - 0.1 : null, zeby = X.slice(i + 1, j).flatMap((x) => x.drogi);
      const kolej = h01(zs, nr * 31 + i, 9) < 0.5 ? [lewa, prawa] : [prawa, lewa];
      for (const s0 of [...kolej, od + luz / 2, od + 0.15, od + luz - 0.15, od + luz * 0.25, od + luz * 0.75]) {
        if (s0 === null) continue;
        const Q = [];
        for (let k = 0; k < ile; k++) {
          const q = naCieciwie(B.L, s0 + k * (e.dl + 0.4), e, 0.1);
          // połówka drogi od ulicy naprzeciw kończy się w środku kwartału, tuż przy tylnej ścianie kombinatu
          if (!q || !T.zawiera(q.q) || U.Z.trafia(q.q, 0.05, (d) => zeby.includes(d) || (d?.zab && !U.Z.trafia(q.q, -0.6, (o) => o !== d)))) break;
          Q.push(q);
        }
        if (Q.length === ile) return { e, Q, zeby, kolumna: s0 === lewa || s0 === prawa };
      }
      return null;
    };
    const stawiaj = (m) => { for (const q of m.Q) U.stoi({ klocek: m.e.klocek, x: r2(q.x), y: r2(q.y), obrot: +q.obrot.toFixed(5), dl: m.e.dl, gl: m.e.gl, rola: 'dzialka', rzad: 0 }, [q.q]); if (m.zeby.length) U.zdejmijDrogi(m.zeby); };
    if (lv >= 4 && K) {
      // ile małych działek mieści się przy zębach w przerwie i…i+1, od głębokości `t0`
      const male = (i, t0) => { let ile = 0; for (const [z, bok] of [[X[i], 1], [X[i + 1], -1]]) { if (z.skraj) continue; for (let t = t0; t < 156; t += C.bok + 0.3) { const p = B.L.obok(z.s + bok * (pol + C.luz + C.dzialka / 2), t + C.bok / 2), k = B.L.kier(z.s); const dx = k[0] * (C.dzialka / 2), dy = k[1] * (C.dzialka / 2), ex = -k[1] * (C.bok / 2), ey = k[0] * (C.bok / 2), q = [[p[0] - dx - ex, p[1] - dy - ey], [p[0] + dx - ex, p[1] + dy - ey], [p[0] + dx + ex, p[1] + dy + ey], [p[0] - dx + ex, p[1] - dy + ey]]; if (T.zawiera(q) && !U.Z.trafia(q, 0.02)) ile++; } } return ile; };
      const f = new Float64Array(n + 4), co = new Array(n).fill(null);
      for (let i = n - 2; i >= 0; i--) {
        f[i] = ETATY.mala * male(i, 0.1) + f[i + 1];
        const proba = (m, v, o) => { if (m && v * (0.95 + 0.1 * h01(zs, nr * 53 + i, o)) + f[i + o] > f[i]) { f[i] = v * (0.95 + 0.1 * h01(zs, nr * 53 + i, o)) + f[i + o]; co[i] = { m, o }; } };
        if (H) proba(miejsce(H, i, i + 1, 1), ETATY.huta + ETATY.mala * male(i, 104.3), 1);
        for (const [o, ile] of [[4, 3], [3, 2], [2, 1], [1, 1]]) if (i + o < n) { const m = miejsce(K, i, i + o, ile); proba(m, ETATY.kombinat * ile + (m?.kolumna ? 3 * ETATY.mala : 0), o); }
      }
      for (let i = 0; i + 1 < n;) { if (co[i]) { stawiaj(co[i].m); i += co[i].o; } else i++; }
      return;
    }
    let k = Math.floor(h01(zs, nr, 5) * prog.front.length), malych = 0;
    for (let i = 0; i + 1 < n; k++) {
      const e = TYPY[prog.front[k % prog.front.length]];
      let m = null, krok = 1;
      // od poziomu 2 same małe działki są w co drugiej kolejce programu: tyle miejsc pracy co bez dróg wymaga dużych zakładów
      if (e.wielkosc <= 2) { if (lv >= 2 && malych++ % 2 === 0) continue; } else {
        if (e.wielkosc > 3) for (const o of [2, 1]) if (!m && i + o < n && (m = miejsce(e, i, i + o, 1))) krok = o;
        if (!m && H) { m = miejsce(H, i, i + 1, 1); krok = 1; }
      }
      if (m) stawiaj(m);
      i += krok;
    }
  });
}
/**
 * Linie zabudowy po obu bokach zębów (działki po lewej stronie linii); o pół działki dłuższe niż droga. Początek i długość dobrane tak, że miejsca
 * co 1 m wypadają po obu stronach na głębokościach k + 0,2 m: za hutą (103,8 m) zostaje na działkę 51,7 m tylko pół metra luzu.
 */
function bokiZebow(drogi) {
  const out = [];
  for (const d of drogi) {
    if (!d.zab) continue;
    const n = d.wjazd.n, w = d.pol + C.luz, P = d.L.P[0], dl = Math.ceil(d.L.L + 25 - C.bok) + C.bok, A = [P[0] + n[0] * 0.2, P[1] + n[1] * 0.2], B = [A[0] + n[0] * dl, A[1] + n[1] * dl];
    out.push(new Linia([[A[0] - n[1] * w, A[1] + n[0] * w], [B[0] - n[1] * w, B[1] + n[0] * w]]), new Linia([[B[0] + n[1] * w, B[1] - n[0] * w], [A[0] + n[1] * w, A[1] - n[0] * w]]));
  }
  return out;
}
