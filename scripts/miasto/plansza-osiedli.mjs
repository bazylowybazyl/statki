// PLANSZA OSIEDLI z góry, bez przeglądarki: dzisiejszy układ stref i układ z drogami wewnętrznymi obok siebie. Zieleń, place zabaw i drzewa
// liczy prawdziwy kod wypełnień, drogi i dojazdy — `drogiOsiedli.js`. Rysuje Python (PIL): `plansza-osiedli.py`.
//   node scripts/miasto/plansza-osiedli.mjs [przed-po | poziom-4 | poziomy | z-bliska | za-sklepami | rondo | miasto] [plik.png] [nazwa miasta próbnego]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { utworzMiasto, wykonaj } from '../../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../../src/game/cityBuilder/katalogBudowy.js';
import { zabudujStrefeBudowy } from '../../src/game/cityBuilder/zabudowaBudowy.js';
import { zabudujOsiedle, DROGI_OSIEDLA } from '../../src/game/cityBuilder/osiedleUklad.js';
import { siecOsiedla, krawedzUlicy, sasiedztwoOsiedli } from '../../src/game/cityBuilder/drogiOsiedli.js';
import { dojsciaBudynkow, przeszkodyDrog, WYPELNIENIA_OSIEDLA } from '../../src/game/cityBuilder/osiedleGrunt.js';
import { rzutBudynku } from '../../src/game/cityBuilder/osiedleGeometria.js';
import { wypelnieniaMiasta, WYPELNIENIA } from '../../src/game/cityPlan/wypelnienia.js';
import { katalogDrzew } from '../../src/game/cityPlan/lasy.js';
import { naWielokaty, ramkaKsztaltu } from '../../src/game/cityPlan/ksztalty.js';
import { PRZEKROJE, RODZAJE, krawedzJezdni, krawedzPasa } from '../../src/game/cityPlan/grunt/przekroje.js';

const TU = dirname(fileURLToPath(import.meta.url)), KORZEN = join(TU, '..', '..'), O = 26;
const r1 = (v) => Math.round(v * 10) / 10, pkt = (P) => P.map(([x, y]) => [r1(x), r1(y)]);
const obrys = (b) => { const Q = rzutBudynku(b, 5); return Q.length === 1 ? Q[0] : [...Q.map((q) => q[0]), Q[Q.length - 1][1], Q[Q.length - 1][2], ...Q.slice().reverse().map((q) => q[3])]; };

/** Obrysy strefy i dziury w niej (tam zostaje goły teren). */
function pierscienie(ksztalt) {
  const W = { obrys: [], dziury: [] };
  for (const { p } of naWielokaty(ksztalt, { tol: 0.2 })) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; W[a > 0 ? 'obrys' : 'dziury'].push(pkt(p)); }
  return W;
}

/** Rysunek stref: `strefy` = [{ strefa, budynki, drogi: true | false }], ulice ze stanu. */
function panel(tytul, st, strefy, ramka) {
  const P = { tytul, ramka, ulice: st.krawedzie.map((k) => { const p = PRZEKROJE[k.klasa], A = st.wezly[k.a], B = st.wezly[k.b]; return { p: pkt([[A.x, A.y], [B.x, B.y]]), pas: 2 * krawedzPasa(p), jezdnia: 2 * krawedzJezdni(p) }; }), strefy: [] };
  for (const { strefa, budynki, drogi } of strefy) {
    const D = drogi ? siecOsiedla(strefa, budynki) : null, przem = strefa.typ === 'przemyslowa';
    const S = { typ: strefa.typ, ...pierscienie(strefa.ksztalt), grunt: [], drzewa: [], budynki: budynki.map((b) => pkt(obrys(b))), drogi: [], place: [], dojscia: [], wjazdy: [] };
    if (!przem) {
      const pozycje = budynki.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, rzut: [b.dl, b.gl], luk: b.luk || null, strefa: strefa.klucz, rola: b.rola === 'dzialka' ? 'pierzeja' : b.rola, lz: b.luk ? 'pierzeja' : undefined }));
      if (D) pozycje.push(...przeszkodyDrog(D, strefa.klucz, strefa.przejazdy));
      const w = wypelnieniaMiasta({ pozycje, wypelnienia: { kwartaly: [], strefy: [{ id: strefa.klucz, ksztalt: strefa.ksztalt, poziom: strefa.typ === 'mieszkaniowa' ? strefa.poziom : Math.max(3, strefa.poziom) }], szablony: {} } }, { ziarno: 7, gatunki: katalogDrzew(null), P: D ? WYPELNIENIA_OSIEDLA : WYPELNIENIA });
      const bez = new Set(['trawnik', 'bruk']);
      for (const k of w.dane.kawalki) for (let i = 0; i < k.indeksy.length; i += 3) {
        const v = [k.indeksy[i], k.indeksy[i + 1], k.indeksy[i + 2]], rodz = RODZAJE[k.pow[v[0] * 4]];
        if (bez.has(rodz) || (rodz === 'sciezka' && k.pozycje[v[0] * 3 + 2] < 0.18)) continue;
        S.grunt.push([rodz, ...v.flatMap((q) => [r1(k.pozycje[q * 3] + k.ox), r1(k.pozycje[q * 3 + 1] + k.oy)])]);
      }
      for (const p of w.propy) if (p.rodzina === 'las' || p.rodzina === 'drzewo') S.drzewa.push([r1(p.x), r1(p.y), r1(2.1 + 1.3 * (p.skala || 1) * 0.8)]);
    }
    if (D) {
      S.drogi = D.odcinki.filter((o) => o.rodzaj === 'droga' && o.klasa !== 'podjazd').map((o) => ({ p: pkt(o.pkt), szer: o.szer, chodnik: o.chodnik }));
      S.place = D.place.map((p) => [p.x, p.y, p.r]);
      // przejazd przez chodnik ulicy: od węzła wjazdu do krawężnika jezdni
      for (const w of D.wjazdy) if (w.rodzaj === 'droga') { const k = krawedzUlicy(st, w.x, w.y, w.kier), o = D.odcinki.find((q) => q.a === w.wezel || q.b === w.wezel); if (k && o.klasa !== 'podjazd') { const d = k.d - krawedzJezdni(PRZEKROJE[st.krawedzie[k.e].klasa]) + 0.6; S.wjazdy.push({ p: pkt([[w.x - w.kier[0] * 4, w.y - w.kier[1] * 4], [w.x + w.kier[0] * d, w.y + w.kier[1] * d]]), szer: o.szer }); } }
      S.dojscia = dojsciaBudynkow(D).filter((d) => !d.ulica).map((d) => ({ co: d.co, p: pkt([d.A, d.B]), szer: d.szer }));
    }
    P.strefy.push(S);
  }
  return P;
}

/** Miasto próbne: kwartał między dwiema ulicami, zamknięty z prawej, w całości w strefie `typ`. */
function kwartal(typ, dl = 21, gl = 13, przod = null) {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), rob = (p) => { const r = wykonaj(m, p); if (!r.ok && !/mają już ten typ/.test(r.blad)) throw new Error(`${JSON.stringify(p)}: ${r.blad}`); };
  const x0 = 7, x1 = 7 + dl;
  for (const [a, b, c, d] of [[x0, 0, x1, 0], [x1, 0, x1, gl], [x1, gl, x0, gl]]) rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[a * O, b * O], [c * O, d * O]] });
  for (const y of [3, gl - 3]) rob({ typ: 'wylej', strefa: typ, x: (x0 + dl / 2) * O, y: y * O });
  // `przod` — pierwszy rząd komórek przy obu ulicach należy do innej strefy
  if (przod) for (const y of [1, gl - 1]) rob({ typ: 'prostokat', strefa: przod, x0: (x0 + 1.2) * O, y0: y * O, x1: (x1 - 1.2) * O, y1: y * O });
  const s = m.stan.strefy.filter((q) => q.typ === typ).sort((a, b) => b.pole - a.pole)[0];
  return { m, s, styl: m.stan.zabudowa?.[typ] || null };
}
/** Rondo na skrzyżowaniu czterech ulic, strefy we wszystkich ćwiartkach. */
function skrzyzowanieZRondem() {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), rob = (p) => { const r = wykonaj(m, p); if (!r.ok && !/mają już ten typ/.test(r.blad)) throw new Error(`${JSON.stringify(p)}: ${r.blad}`); }, X = 27 * O, L = 20 * O;
  for (const [a, b] of [[[7 * O, 0], [X, 0]], [[X, 0], [X + L, 0]], [[X, 0], [X, L]], [[X, 0], [X, -L]]]) rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [a, b] });
  rob({ typ: 'rondo', x: X, y: 0, ksztalt: 'kolo' });
  const r = m.stan.ronda[0], d = (r.a + 60) * Math.SQRT1_2;
  for (const [sx, sy, strefa] of [[1, 1, 'mieszkaniowa'], [-1, 1, 'mieszkaniowa'], [-1, -1, 'handlowa'], [1, -1, 'biurowa']]) for (const [x, y] of [[X + sx * L * 0.6, sy * 60], [X + sx * 60, sy * L * 0.6], [X + sx * d, sy * d]]) rob({ typ: 'wylej', strefa, x, y });
  return { m, r };
}
const dawny = ({ m, s, styl }, lv) => zabudujStrefeBudowy({ ...s, poziom: lv }, { ziarno: m.stan.ziarno, katalog: m.katalog, styl }).map((b, i) => ({ id: `a${i}`, ...b }));
const nowy = ({ m, s, styl }, lv) => zabudujOsiedle(s, lv, { ziarno: m.stan.ziarno, katalog: m.katalog, styl }).map((b, i) => ({ id: `b${i}`, ...b }));

const co = process.argv[2] || 'przed-po', plik = process.argv[3] || join(KORZEN, 'docs', 'miasto', `drogi-osiedli-${co}.png`), W = { kolumny: 2, panele: [], wiersze: [], naglowki: [], tytul: '' };
/** Wszystkie strefy stanu z drogami; `lv` — wspólny poziom zabudowy albo null (poziom strefy). */
const zDrogami = (st, lv = null, bierz = () => true) => { const pola = sasiedztwoOsiedli(st, st.strefy); return st.strefy.filter(bierz).map((s0) => { const s = { ...s0, ...(pola.get(s0.klucz) || {}), poziom: lv || s0.poziom }; return { strefa: s, budynki: zabudujOsiedle(s, s.poziom, { ziarno: st.ziarno, styl: st.zabudowa?.[s.typ] || null }).map((b, i) => ({ id: `${s.klucz}/${i}`, ...b })), drogi: true }; }); };
const NAZWY = { mieszkaniowa: 'Mieszkaniowa', handlowa: 'Handlowa', biurowa: 'Biurowa', przemyslowa: 'Przemysłowa' };
const ramkaS = (s, z = 26) => { const r = ramkaKsztaltu(s.ksztalt); return [r.x0 - z, r.y0 - z, r.x1 + z, r.y1 + z]; };
if (co === 'przed-po') {
  W.tytul = 'Osiedla: dziś i z drogami wewnętrznymi'; W.kolumny = 4; W.naglowki = ['Dziś, poziom 1', 'Z drogami, poziom 1', 'Dziś, poziom 3', 'Z drogami, poziom 3'];
  for (const typ of ['mieszkaniowa', 'handlowa', 'biurowa', 'przemyslowa']) {
    const k = kwartal(typ), r = ramkaS(k.s);
    W.wiersze.push(NAZWY[typ]);
    for (const lv of [1, 3]) W.panele.push(panel('', k.m.stan, [{ strefa: { ...k.s, poziom: lv }, budynki: dawny(k, lv), drogi: false }], r), panel('', k.m.stan, [{ strefa: { ...k.s, poziom: lv }, budynki: nowy(k, lv), drogi: true }], r));
  }
} else if (co === 'poziom-4') {
  W.tytul = 'Najwyższy poziom: dziś i z drogami wewnętrznymi'; W.kolumny = 2; W.naglowki = ['Dziś, poziom 4', 'Z drogami, poziom 4'];
  for (const typ of ['mieszkaniowa', 'przemyslowa', 'handlowa', 'biurowa']) {
    const k = kwartal(typ), r = ramkaS(k.s), s = { ...k.s, poziom: 4 };
    W.wiersze.push(NAZWY[typ]);
    W.panele.push(panel('', k.m.stan, [{ strefa: s, budynki: dawny(k, 4), drogi: false }], r), panel('', k.m.stan, [{ strefa: s, budynki: nowy(k, 4), drogi: true }], r));
  }
} else if (co === 'poziomy') {
  W.tytul = 'To samo osiedle rośnie: wjazdy i droga osiedla zostają na miejscu'; W.kolumny = 2;
  const k = kwartal('mieszkaniowa'), r = ramkaS(k.s);
  for (const lv of [1, 2, 3, 4]) W.panele.push(panel(`Poziom ${lv}`, k.m.stan, [{ strefa: { ...k.s, poziom: lv }, budynki: nowy(k, lv), drogi: true }], r));
} else if (co === 'z-bliska') {
  // osiedle przy jednej ulicy z miasta próbnego: ścięte rogi, więc widać też ślepe końce z placami manewrowymi
  const st = JSON.parse(readFileSync(join(KORZEN, 'dema', 'agenci-miasta', 'miasta', 'srednie.json'), 'utf8')), s = st.strefy.filter((q) => q.typ === 'mieszkaniowa' && q.pole === 58422).sort((a, b) => a.front.p[0][1] - b.front.p[0][1])[0];
  W.tytul = 'Osiedle z bliska, poziom 1'; W.kolumny = 1;
  const f = s.front.p, y0 = f[0][1], x0 = Math.min(f[0][0], f[1][0]) - 36, x1 = Math.max(f[0][0], f[1][0]) + 36, bud = zabudujOsiedle(s, 1, { ziarno: st.ziarno, styl: 'terranova-nowe' }).map((b, i) => ({ id: `${i}`, ...b })), D = siecOsiedla(s, bud), P = panel('', st, [{ strefa: { ...s, poziom: 1 }, budynki: bud, drogi: true }], [x0, y0 - 46, x1, y0 + 186]);
  const G = DROGI_OSIEDLA.osiedle, wj = D.wjazdy.filter((w) => w.rodzaj === 'droga').sort((a, b) => a.x - b.x), y = (d) => y0 + 13 + d, konce = (d) => D.odcinki.filter((o) => o.rodzaj === 'droga' && o.pkt.every((q) => Math.abs(q[1] - y(d)) < 2)).flatMap((o) => o.pkt.map((q) => q[0])).sort((a, b) => a - b), pl = D.place.slice().sort((a, b) => b.y - a.y || b.x - a.x)[0];
  P.opisy = [
    { t: ['wjazd z ulicy:', 'przerwa w pierwszym rzędzie'], p: [wj[0].x, y(8)], o: [wj[0].x - 58, y(-44)] },
    { t: ['droga osiedla:', 'garaże pierwszego rzędu są od jej strony'], p: [wj[1].x, y(G.glowna.os)], o: [wj[1].x + 66, y(-44)] },
    { t: ['zaułek', 'między rzędami domów'], p: [konce(G.zaulek.os)[0] + 24, y(G.zaulek.os)], o: [x0 + 62, y(112)] },
    { t: ['druga droga', 'w głębi osiedla'], p: [konce(G.tylna.os)[0] + 24, y(G.tylna.os)], o: [x0 + 80, y(148)] },
    { t: ['plac manewrowy', 'na ślepym końcu'], p: [pl.x, pl.y], o: [x1 - 72, y(148)] }
  ];
  W.panele.push(P);
} else if (co === 'za-sklepami') {
  W.tytul = 'Sklepy w pierwszym rzędzie, mieszkania za nimi: osiedle wyjeżdża na ulicę przerwami między sklepami'; W.kolumny = 2;
  const k = kwartal('mieszkaniowa', 21, 13, 'handlowa'), r = ramkaS(k.s, 40), x = 7 * O;
  for (const lv of [1, 3]) W.panele.push(panel(`Poziom ${lv}`, k.m.stan, zDrogami(k.m.stan, lv, (s) => s.typ === 'mieszkaniowa' || s.typ === 'handlowa'), [Math.max(r[0], x), r[1], r[2], r[3]]));
} else if (co === 'rondo') {
  W.tytul = 'Rondo: osiedla układają się dookoła niego'; W.kolumny = 2;
  const { m, r } = skrzyzowanieZRondem(), R = 330, ramka = [r.x - R, r.y - R, r.x + R, r.y + R];
  for (const lv of [1, 3]) {
    W.panele.push(panel(`Dziś, poziom ${lv}`, m.stan, m.stan.strefy.map((s) => ({ strefa: { ...s, poziom: lv }, budynki: dawny({ m, s, styl: m.stan.zabudowa?.[s.typ] || null }, lv), drogi: false })), ramka));
    W.panele.push(panel(`Z drogami, poziom ${lv}`, m.stan, zDrogami(m.stan, lv), ramka));
  }
} else {
  const n = process.argv[4] || 'srednie', st = JSON.parse(readFileSync(join(KORZEN, 'dema', 'agenci-miasta', 'miasta', `${n}.json`), 'utf8')), r = [Infinity, Infinity, -Infinity, -Infinity];
  for (const w of st.wezly) { r[0] = Math.min(r[0], w.x - 180); r[1] = Math.min(r[1], w.y - 180); r[2] = Math.max(r[2], w.x + 180); r[3] = Math.max(r[3], w.y + 180); }
  W.tytul = `Miasto próbne „${n}” z drogami osiedli`; W.kolumny = 1;
  W.panele.push(panel('', st, zDrogami(st), r));
}
mkdirSync(dirname(plik), { recursive: true });
const json = `${plik}.json`;
writeFileSync(json, JSON.stringify(W));
const w = spawnSync('python', [join(TU, 'plansza-osiedli.py'), json, plik], { stdio: 'inherit' });
process.exit(w.status ?? 1);
