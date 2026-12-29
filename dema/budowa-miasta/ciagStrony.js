// CIĄG BUDOWY NA STRONIE: który dom go dostaje, kiedy się zaczyna i co się dzieje po ostatnim montażu. Obraz robi `ciagBudowy3D.js`,
// plan `src/game/cityBuilder/ciagBudowy.js`.
//
// W stanie wzrostu leży tylko `W.ciag` = { k, id, t0, T, model, ziarno, od }: strefa, dom, początek i czas druku, chwila przydziału. Ciąg zaczyna się,
// gdy drukarka rusza na działkę, bo dźwigowy i ciężarówka mają być na miejscu przed nią. Reszta liczy się z `W.czas`, więc pauza,
// 3×, zapis w środku budowy i cofnięcie nie potrzebują osobnej obsługi: `klatka` porównuje ten wpis z tym, co właśnie pokazuje.
import { CIAG, etapCiagu, probaCiagu } from '../../src/game/cityBuilder/ciagBudowy.js';
import { miejsceBudowy, otworzPas, pozaDojazdu, zamknijPas } from '../../src/game/cityBuilder/agenciBudowa.js';
import { odbudujWpis, opisSkonczonego, przyszlyDruk } from '../../src/game/cityBuilder/wzrostBudowy.js';
import { NAJKROCEJ } from '../../src/game/cityBuilder/oknaDomu.js';
import { utworzCiag3D, wygnij } from './ciagBudowy3D.js';

/** Najwięcej tyle radianów może być skręcona ulica względem domu i tyle metrów może się wznosić na długości dojazdu. */
const SKOS = 0.03, STROMO = 6;
const _w = [0, 0, 0];

/** Punkt układu domu → świat [x, y]. */
export function zDomu(b, x, y) {
  wygnij(x, y, b.luk?.kappa ?? 0, b.luk?.yF ?? 0, _w);
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  return [b.x + _w[0] * c - _w[1] * s, b.y + _w[0] * s + _w[1] * c];
}
/** Świat → układ domu: [x, y, kurs] (odwrotność `zDomu`, także na łuku). */
export function doDomu(b, X, Y, kurs, o = [0, 0, 0]) {
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot), dx = X - b.x, dy = Y - b.y, x = dx * c + dy * s, y = -dx * s + dy * c, k = b.luk?.kappa ?? 0;
  o[0] = x; o[1] = y; o[2] = kurs - b.obrot;
  if (Math.abs(k) > 1e-7) { const yF = b.luk.yF, R = 1 / k, zn = Math.sign(R), a = Math.atan2(zn * x, zn * (R - (y - yF))); o[0] = a / k; o[1] = yF + R - zn * Math.sqrt(x * x + (R - (y - yF)) ** 2); o[2] -= a; }
  o[2] = Math.atan2(Math.sin(o[2]), Math.cos(o[2]));
  return o;
}
/**
 * Postój auta przed domem `b` (raport modelu `r`) w układzie domu, z prawdziwej sieci pasów `S` (`miejsceBudowy` agentów): pola jak w `prostyPostoj`
 * i `krawedz`; null — dom nie stoi przy ulicy z chodnikiem albo nie ma miejsca między latarniami.
 */
export function postojPrzedDomem(S, b, r, slupy = []) {
  const m = S && miejsceBudowy(S, { id: b.id, x: b.x, y: b.y, obrot: b.obrot, dl: r.rzut[0], gl: -2 * r.front }, slupy);
  if (!m || m.slupow) return null;
  const [x, y, kurs] = doDomu(b, m.kontener.x, m.kontener.y, m.kontener.kurs), kier = Math.cos(kurs) > 0 ? 1 : -1;
  if (Math.abs(Math.sin(kurs)) > SKOS || m.skos > SKOS) return null;
  const w = doDomu(b, m.woz.x, m.woz.y, 0), _p = [0, 0, 0, 0, 0, 0], poza = (t, o) => { const ok = pozaDojazdu(m, t, _p, 0); if (ok) doDomu(b, _p[0], _p[1], _p[2], o); return ok; };
  return { m, x, y, kier, naWozie: kier * (x - w[0]), krawedz: y - m.odKraweznika, dojazdCzas: m.dojazd.czas, dojazd: poza, odjazd: poza,
    slupy: slupy.filter(([X, Y]) => (X - b.x) ** 2 + (Y - b.y) ** 2 < 8100).map(([X, Y]) => doDomu(b, X, Y, 0)).filter((q) => Math.abs(q[1] - y) < 4.5).map((q) => q[0]) };
}

/** `U`, `budynki`, `siec()` (sieć pasów agentów), `ruch()` (agenci miasta albo null), `slupy()` → [[x, y], …] latarnie, `wzrost()` (stan wzrostu albo null), `wysokosc(x, y)`, `srodek()` → [x, y] kadru, `ludzie(id)` → udział zajętych mieszkań albo null. */
export function utworzCiagStrony({ U, budynki, pojazdy = () => null, siec, ruch = () => null, slupy = () => [], wzrost, wysokosc, srodek, ludzie, uwaga = console.warn, zegar = () => performance.now() }) {
  const obraz = utworzCiag3D({ U, budynki, pojazdy, uwaga });
  let wl = false, klucz = '', C = null, dom = null, kandydat = null, chce = null, sprawdzone = 0, ostatni = null, proba = false, ludzieOd = 0, probaOd = 0;
  const zepsute = new Set(), gotowe = new Map();                 // modele bez ciągu; model → paczka
  const kl = (c) => (c ? `${c.id}|${c.t0}|${c.model}` : '');
  /** Wpis domu `id` w strefie `k`: { q, i } albo null. */
  function wpis(W, k, id) { const e = W.strefy[k]?.e, i = e ? e.findIndex((q) => q.b?.id === id && q.st !== 6) : -1; return i < 0 ? null : { q: e[i], i }; }
  /** Czy dom nadaje się do ciągu; zwraca { d (model), u (ulica) } albo null. */
  let ocenaS = null, nowych = 0;
  const oceny = new Map();                                       // id domu → wynik; szukanie miejsca przy ulicy kosztuje milisekundy
  function nadaje(b) {
    if (siec() !== ocenaS) { ocenaS = siec(); oceny.clear(); }
    const klucz = b && `${b.id}|${b.x}|${b.y}|${slupy().length}`;
    if (!oceny.has(klucz)) { nowych++; oceny.set(klucz, ocen(b)); }
    const o = oceny.get(klucz);
    return o && !zepsute.has(o.d.nazwa) ? o : null;
  }
  function ocen(b) {
    const d = b && budynki.domDoCiagu(b);
    if (!d || zepsute.has(d.nazwa)) return null;
    const u = postojPrzedDomem(siec(), b, d.raport, slupy());
    if (!u) return null;
    const h = [-50, -25, 0, 25, 50].map((x) => { const p = zDomu(b, u.x + x, u.y); return wysokosc(p[0], p[1]); });
    return Math.max(...h) - Math.min(...h) > STROMO ? null : { d, u };
  }
  function wczytaj(b) {
    const d = budynki.domDoCiagu(b);
    if (!d || gotowe.has(d.nazwa) || zepsute.has(d.nazwa)) return;
    gotowe.set(d.nazwa, null);
    obraz.wczytajMaszyny();
    obraz.przygotuj(b).then((M) => { M.siatki ??= M.zrob(); gotowe.set(d.nazwa, M); }).catch((e) => { zepsute.add(d.nazwa); gotowe.delete(d.nazwa); uwaga(`ciąg budowy ${d.nazwa}: ${e?.message || e}`); });
  }
  /** Najbliższy środkowi kadru dom w stanie z `stany`. */
  function najblizszy(W, stany) {
    const [x, y] = srodek(), l = [];
    for (const [k, z] of Object.entries(W.strefy)) {
      if (z.typ !== 'mieszkaniowa' || z.przejscie) continue;
      z.e.forEach((q, i) => { if (q.b && !q.stary && stany.includes(q.st) && (q.st !== 1 || z.druk[i]?.tp === null)) l.push({ k, i, b: q.b, d: (q.b.x - x) ** 2 + (q.b.y - y) ** 2 }); });
    }
    l.sort((a, b) => a.d - b.d);
    nowych = 0;
    for (const q of l.slice(0, 40)) { if (nadaje(q.b)) return q; if (nowych >= 4) break; }      // reszta w następnych sprawdzeniach
    return null;
  }
  /** Drukarka ruszyła na działkę kandydata: ten dom dostaje cały ciąg. */
  function przydziel(W) {
    const w = kandydat && wpis(W, kandydat.k, kandydat.id), f = w && przyszlyDruk(W, kandydat.k, w.i), b = w?.q.b, d = f && budynki.domDoCiagu(b);
    if (!d || !gotowe.get(d.nazwa) || W.styl === 'dawny') return;
    W.ciag = { k: kandydat.k, id: b.id, t0: Math.max(f.t0, Math.round((W.czas + CIAG.wyprzedzenie) * 1000) / 1000), T: f.T, model: d.nazwa, ziarno: Math.floor(Math.abs(b.x * 13 + b.y * 7)) % 997, od: W.czas };
    kandydat = null; chce = null;
  }
  /** Skrajny pas przy maszynach: zamknięty od przydziału działki do odlotu dźwigowego. To stan ruchu, nie funkcja czasu, więc wołany co klatkę pilnuje chwili, cofnięcia i nowej sieci dróg. */
  let pas = null, slupki = null;
  function pilnujPasa(b, t) {
    const M = ruch(), chce = !!(M && b && C && t < C.t.rusza + 6.6);
    if (pas && (!chce || pas.M !== M || pas.S !== M.S || pas.id !== b.id)) { otworzPas(pas.M, pas.id); pas = null; }
    if (!chce || pas) return;
    const u = nadaje(b)?.u; pas = { M, S: M.S, id: b.id };
    const p = u && zamknijPas(M, b.id, u.m, u.kier * (C.czeka - u.x));
    slupki = null; if (!p) return;
    const A = doDomu(b, p.od[0], p.od[1], 0), Z = doDomu(b, p.doo[0], p.doo[1], 0), n = Math.max(2, Math.round(Math.sqrt((Z[0] - A[0]) ** 2 + (Z[1] - A[1]) ** 2) / 2.2));
    slupki = Array.from({ length: n + 1 }, (_, i) => [A[0] + (Z[0] - A[0]) * i / n, A[1] + (Z[1] - A[1]) * i / n]);
  }
  function sprzatnij() {
    pilnujPasa(null, 0); slupki = null;
    if (dom) { if (proba) budynki.ustawProbePradu(dom.id, null); budynki.ustawCiag(null); }
    obraz.koniec(); C = null; dom = null; klucz = ''; proba = false;
  }
  /** Obraz dla wpisu `c`: false — model jeszcze się wczytuje. */
  function pokaz(W, c, w) {
    const b = w.q.b, M = gotowe.get(c.model);
    if (budynki.domDoCiagu(b)?.nazwa !== c.model) return null;
    if (dom?.id !== b.id) { sprzatnij(); dom = b; budynki.ustawCiag(b); }
    if (!M) { wczytaj(b); return zepsute.has(c.model) ? null : false; }
    const n = nadaje(b);
    if (!n) return null;
    if (w.q.st === 2 && !budynki.numerDruku(b.id)) budynki.drukuj(b, opisSkonczonego(W, c.k, w.i, c.t0, c.T));       // wczytane po druku: wnętrza i tak widać przez otwory
    const z0 = budynki.rekordDomu(b)[7], h = (x, y) => { const p = zDomu(b, x, y); return wysokosc(p[0], p[1]); };
    const h0 = h(n.u.x, n.u.y), profil = Float64Array.from({ length: 41 }, (_, i) => h(-150 + i * 7.5, n.u.y) - h0);
    const spadek = (x) => { const f = Math.min(39.999, Math.max(0, (x + 150) / 7.5)), i = Math.floor(f); return profil[i] + (profil[i + 1] - profil[i]) * (f - i); };
    const q = budynki.numerDruku(b.id);
    C = obraz.start(M, b, { nr: q?.nr ?? budynki.numerCzeka, t0: q ? c.t0 : 1e9, druk: c.T, ziarno: c.ziarno, krawedz: n.u.krawedz, postoj: n.u, dz: h0 - z0, spadek });
    c.gotowy = c.t0 + C.t.poProbie;                      // od tej chwili dom ma prąd i przyjmuje mieszkańców
    klucz = kl(c); ostatni = { k: c.k, id: c.id };
    budynki.ustawMieszkancow(b.id, 0);
    return true;
  }
  /** Klatka strony po kroku wzrostu. `px` — funkcja (x, y) → piksele na metr. */
  function klatka({ noc = 0, px = null } = {}) {
    const W = wzrost(), c = W?.ciag;
    if (!W) { if (dom) sprzatnij(); return; }
    if (c) {
      const w = wpis(W, c.k, c.id);
      if (!w || w.q.st === 0) { delete W.ciag; sprzatnij(); return; }                              // zburzony, cofnięty albo od nowa
      if (klucz !== kl(c)) { const r = pokaz(W, c, w); if (r === null) { delete W.ciag; sprzatnij(); return; } if (!r) return; }
      const t = W.czas - c.t0, q = budynki.numerDruku(c.id);
      if (t >= C.t.koniec) { ludzieOd = W.czas; delete W.ciag; sprzatnij(); return; }
      pilnujPasa(dom, t);
      const swieci = probaCiagu(C, t);
      if (t < C.t.proba) { if (q) obraz.ustawDruk(q.nr, q.t0); } else if (q) { obraz.pokazDom(false); budynki.ustawCiag(null); }      // od próby prądu dom rysuje miasto
      if (swieci === swieci) { if (!proba) probaOd = zegar(); proba = true; budynki.ustawProbePradu(c.id, swieci); } else if (proba) {
        // przy 3× czas gry ucieka: próba dochodzi do końca w sekundach prawdziwych
        const trwa = t > C.t.poProbie && zegar() - probaOd < NAJKROCEJ * 1050;
        if (!trwa) proba = false;
        budynki.ustawProbePradu(c.id, trwa ? 1 : null);
      }
      obraz.klatka(t, { pxNaM: px ? px(dom.x, dom.y) : 10, noc, slupki });
      return;
    }
    if (dom) sprzatnij();
    if (wl) przydziel(W);
    // po budowie świateł przybywa razem z mieszkańcami
    if (ostatni && W.czas - ludzieOd > 1) { ludzieOd = W.czas; const u = ludzie?.(ostatni.id); if (u !== null && u !== undefined) budynki.ustawMieszkancow(ostatni.id, u); }
    if (!wl || W.ciag || Math.abs(W.czas - sprawdzone) < 0.5) return;
    sprawdzone = W.czas;
    const q = chce && wpis(W, chce.k, chce.id) ? { k: chce.k, b: wpis(W, chce.k, chce.id).q.b } : najblizszy(W, [0, 1]);
    kandydat = q ? { k: q.k, id: q.b.id, x: q.b.x, y: q.b.y } : null;
    if (q) wczytaj(q.b);
  }
  /** Przełącznik; wyłączenie w środku budowy zostawia dom gotowy. */
  function ustaw(tak) { if (tak !== undefined && !!tak !== wl) { wl = !!tak; kandydat = chce = null; sprawdzone = -1; if (!wl) { const W = wzrost(); if (W) delete W.ciag; sprzatnij(); } } return wl; }
  /** Gdzie patrzeć: dom w budowie, czekający albo ostatni; null — nie ma. */
  function miejsce() {
    const W = wzrost();
    if (dom) return { id: dom.id, x: dom.x, y: dom.y };
    if (kandydat) return { id: kandydat.id, x: kandydat.x, y: kandydat.y };
    const w = W && ostatni && wpis(W, ostatni.k, ostatni.id);
    return w ? { id: ostatni.id, x: w.q.b.x, y: w.q.b.y } : null;
  }
  /** „Jeszcze raz”: ostatni dom ciągu, a gdy go nie ma, najbliższy gotowy, wraca na plac. Zwraca budynek do zdjęcia z obrazu albo null. */
  function jeszczeRaz() {
    const W = wzrost();
    if (!W) return null;
    if (W.ciag) {
      const w = wpis(W, W.ciag.k, W.ciag.id);
      if (w?.q.st !== 2) return null;                                                              // jeszcze się drukuje
      ostatni = { k: W.ciag.k, id: W.ciag.id }; delete W.ciag; sprzatnij();
    }
    let q = ostatni && wpis(W, ostatni.k, ostatni.id), k = ostatni?.k;
    if (!q || q.q.st !== 2 || !nadaje(q.q.b)) { const n = najblizszy(W, [2]); if (!n) return null; k = n.k; q = { q: W.strefy[k].e[n.i], i: n.i }; }
    if (!odbudujWpis(W, k, q.i)) return null;
    wl = true; chce = { k, id: q.q.b.id }; kandydat = { ...chce, x: q.q.b.x, y: q.q.b.y }; wczytaj(q.q.b);
    return q.q.b;
  }
  return {
    grupa: obraz.grupa, klatka, ustaw, miejsce, jeszczeRaz, wymusInstancje: obraz.wymusInstancje,
    stats: () => { const W = wzrost(); return { wl, etap: C && W?.ciag ? etapCiagu(C, W.czas - W.ciag.t0) : null, t: W?.ciag ? +(W.czas - W.ciag.t0).toFixed(2) : null, plan: C ? { ...C.t } : null, kandydat, wczytane: [...gotowe].filter(([, m]) => m).map(([n]) => n), ...obraz.stats() }; }
  };
}
