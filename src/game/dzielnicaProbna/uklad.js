// PRÓBNA DZIELNICA: układ z ziarna na modułach city buildera (czysty, bez three i DOM; liczy go worker przy starcie gry z włączoną próbą).
// Osie dzielnicy w metrach: x i y od `SRODEK` (`miejsce.js`), z w górę. Kratka ulic trzyma odstępy buildera, więc kwartały wypełniają się domami bez luk.
// Zabudowa rośnie ku alei i obwodnicy, czyli ku placowi: od niskich szeregowców na wschodzie do biurowców przy alei.
import { utworzMiasto, wykonaj, strefaMiasta, planGruntu, gruntStrefy, scalKawalki } from '../cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA, ZESTAWY_STREF, polSzerokosci, wariantBudynku } from '../cityBuilder/katalogBudowy.js';
import { zabudujStrefeBudowy } from '../cityBuilder/zabudowaBudowy.js';
import { drogiOsiedla, siecOsiedla } from '../cityBuilder/drogiOsiedli.js';
import { dodatkiDrog } from '../cityBuilder/dodatkiDrog.js';
import { latarnieUlic } from '../cityBuilder/latarnieUlic.js';
import { nadGruntem } from '../cityBuilder/podlogaBudynku.js';
import { tarasyStrefy } from '../cityBuilder/tarasyOsiedla.js';
import { naTrojkaty, naWielokaty, odlKsztaltu, pas, prostokat, roznica, suma, wielokat } from '../cityPlan/ksztalty.js';
import { gruntMiasta, KAWALEK } from '../cityPlan/grunt/gruntMiasta.js';
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { R as RODZ } from '../cityPlan/grunt/przekroje.js';
import { indeksWpisu, katalogDrzew } from '../cityPlan/lasy.js';
import { katalogPropow } from '../cityPlan/wypelnienia.js';
import { OBRYS, SRODEK } from './miejsce.js';

export const ZIARNO = 1229;
/** Obwodnica centrum to koło wokół placu: [środek x, y, brzeg kwartału, oś ulicy dzielnicy, krawędź jezdni obwodnicy] w osiach dzielnicy. */
const KOLO = { x: -SRODEK[0], y: -75000 - SRODEK[1], brzeg: 10610, os: 10655, jezdnia: 10481 }, naKole = (r, x) => KOLO.y + Math.sqrt(r * r - (x - KOLO.x) ** 2);
/** Osie ulic północ–południe i wschód–zachód. Ostatnia ulica na południu biegnie wzdłuż obwodnicy. */
const X = [-1404, -1040, -702, -364, 0, 364, 702, 1040, 1404], Y = [1508, 1170, 806, 442, 104, -234, -572, -910], SKOS = (x) => Math.round(naKole(KOLO.os, x) * 100) / 100;
/** Ostatni rząd ulic w każdej kolumnie: dalej kwartał sięga ulicy przy obwodnicy. */
const OSTATNI = [5, 5, 5, 6, 6, 6, 7, 7];
const ALEJE_X = new Set([-1404, 0, 1404]), ALEJE_Y = new Set([806]);
/** Wyloty: ulice przez bulwar do jezdni alei (rząd albo `skos`) i do jezdni obwodnicy (kolumny). Kończą się równo na krawędzi `ALEJA_JEZDNIA`. */
const WYLOTY_Y = [1508, 806, 104], WYLOTY_X = [-1404, 0, 702, 1404], ALEJA_JEZDNIA = 1168 - SRODEK[0], ZA = 46;

/** Rodzaj i poziom kwartału w kolumnie `c` i rzędzie `r`. */
export function strefaKwartalu(c, r) {
  if (c === 0) return ['biurowa', 4]; if (c === 1) return ['biurowa', 3];
  const naSkosie = r === OSTATNI[c], poziom = c <= 3 ? 3 : c <= 5 ? 2 : 1; return ['mieszkaniowa', Math.min(3, poziom + (naSkosie || r === 1 || r === 2 ? 1 : 0))];
}
const srodekStrefy = (s) => { const r = naWielokaty(s.ksztalt, { tol: 1 })[0].p; let x = 0, y = 0; for (const p of r) { x += p[0]; y += p[1]; } return [x / r.length, y / r.length]; };

/**
 * MNIEJ RODZAJÓW, WSZYSTKIE DOPRACOWANE: pełny model waży kilka megabajtów bez względu na to, ile razy stoi, więc rodzaj spotykany kilka razy jest najdroższy. Domy o tym samym obrysie dostają
 * wspólny model, a dwa duże rodzaje bez odpowiednika dzielą się na mniejsze: dom na całą głębokość kwartału na dwa rzędy z podwórkiem, największy biurowiec na cztery wieże.
 */
const ZAMIANA = { 'tn-kw-78-w': 'tn-kw-78-n', 'tn-os-104x78-h': 'tn-os-104x78-w', 'tn-ba-78x26': 'tn-ba-78x26-h', 'tn-br-52x26': 'tn-br-52x26-h' }, RZAD = 23.2, WIEZA = 51.7, WIEZE = ['tn-bs-52', 'tn-bw-52', 'tn-bl-52', 'tn-bs-52'];
export function mniejRodzajow(b) {
  const czesc = (klocek, lx, ly, dl, gl, obrot, luk) => ({ ...b, klocek, x: b.x + Math.cos(b.obrot) * lx - Math.sin(b.obrot) * ly, y: b.y + Math.sin(b.obrot) * lx + Math.cos(b.obrot) * ly, dl, gl, obrot: b.obrot + obrot, luk });
  if (b.klocek.startsWith('tn-pg-') && !b.luk?.kappa) { const y = (b.gl - RZAD) / 2, k = b.klocek.replace('tn-pg-', 'lz-pz-'), luk = b.luk && { ...b.luk, yF: -RZAD / 2 }; return [czesc(k, 0, -y, b.dl, RZAD, 0, luk), czesc(k, 0, y, b.dl, RZAD, Math.PI, luk)]; }
  if (b.klocek === 'tn-bx-117') { const x = (b.dl - WIEZA) / 2, y = (b.gl - WIEZA) / 2; return WIEZE.map((k, i) => czesc(k, i % 2 ? x : -x, i < 2 ? -y : y, WIEZA, WIEZA, i < 2 ? 0 : Math.PI, b.luk)); }
  return [ZAMIANA[b.klocek] ? { ...b, klocek: ZAMIANA[b.klocek] } : b];
}

/** Drogi, strefy i domy: { miasto, strefy: [{ klucz, strefa, budynki }], uwagi }. */
export function miastoDzielnicy({ ziarno = ZIARNO } = {}) {
  const uwagi = [], m = utworzMiasto({ ziarno, x: -5600, y: -5600, zabudowa: { ...ZABUDOWA_DOMYSLNA, biurowa: 'terranova-biura' }, osiedla: true });
  const rob = (co, p) => { const r = wykonaj(m, p); if (r.blad && !/mają już ten typ/.test(r.blad)) uwagi.push(`${co}: ${r.blad}`); }, droga = (klasa, a, b) => rob(`${klasa} ${a} → ${b}`, { typ: 'droga', klasa, ksztalt: 'prosta', punkty: [a, b], dokladnie: true });
  const skraj = X.length - 1, zachod = ALEJA_JEZDNIA - ZA;
  for (let i = 0; i < skraj; i++) droga('aleja', [X[i], SKOS(X[i])], [X[i + 1], SKOS(X[i + 1])]);
  X.forEach((x) => droga(ALEJE_X.has(x) ? 'aleja' : 'ulica', [x, Y[0]], [x, SKOS(x)]));
  Y.forEach((y, r) => droga(ALEJE_Y.has(y) ? 'aleja' : 'ulica', [X[OSTATNI.findIndex((q) => q >= r)], y], [X[skraj], y]));
  for (const y of WYLOTY_Y) droga(ALEJE_Y.has(y) ? 'aleja' : 'ulica', [X[0], y], [zachod, y]);
  droga('aleja', [X[0], SKOS(X[0])], [zachod, SKOS(X[0]) + 40]);
  for (const x of WYLOTY_X) droga(ALEJE_X.has(x) ? 'aleja' : 'ulica', [x, SKOS(x)], [x, Math.round(naKole(KOLO.jezdnia, x) - ZA)]);
  // Każdy bok kwartału maluje się osobno, od swojej ulicy: komórki sięgają w głąb do rzędów z naprzeciwka, więc razem zakrywają cały kwartał.
  const kto = [];
  for (let c = 0; c < skraj; c++) for (let r = 0; r <= OSTATNI[c]; r++) {
    const x0 = X[c], x1 = X[c + 1], x = (x0 + x1) / 2, skos = r === OSTATNI[c], g = Y[r], dol = (q) => (skos ? SKOS(q) : Y[r + 1]), [typ, poziom] = strefaKwartalu(c, r), w = (k) => (ALEJE_X.has(k) ? 30 : 13) + 8, gora = (ALEJE_Y.has(g) ? 30 : 13) + 8, dolW = (skos || ALEJE_Y.has(Y[r + 1]) ? 30 : 13) + 9; kto.push({ x0, x1, g, dol, typ, poziom });
    for (const [px, py] of [[x, g - gora], [x, dol(x) + dolW], [x0 + w(x0), (g + dol(x0)) / 2], [x1 - w(x1), (g + dol(x1)) / 2]]) rob(`strefa ${c},${r}`, { typ: 'wylej', x: px, y: py, strefa: typ });
  }
  const strefy = m.stan.strefy.map((s) => {
    const { strefa } = strefaMiasta(m, s.klucz), [x, y] = srodekStrefy(strefa), q = kto.find((k) => x > k.x0 && x < k.x1 && y < k.g && y > k.dol(x)), S = { ...strefa, poziom: q?.poziom ?? 2 };
    return { klucz: s.klucz, strefa: S, budynki: zabudujStrefeBudowy(S, { ziarno, katalog: m.katalog, styl: m.stan.zabudowa?.[S.typ] || null, osiedla: true }).flatMap(mniejRodzajow).map((b, i) => ({ ...b, id: `${s.klucz}/${i}`, klucz: s.klucz })) };
  });
  return { miasto: m, strefy, uwagi };
}

const ELEMENTY = { mieszkaniowa: ZESTAWY_STREF.mieszkaniowa['terranova-nowe'].elementy, biurowa: ZESTAWY_STREF.biurowa['terranova-biura'].elementy };
/** Ile odmian jednego domu bierze próba. Pełny katalog ma ich 121 i sam waży 350 MB na karcie, więc wielkie modele mają po jednej, a najczęstsze kamienice po trzy (`mniejRodzajow`). */
const odmiany = (W) => (W.length >= 6 ? (/-(24|32|44)-/.test(W[0]) ? [W[0], W[3], W[4]] : /-60-w/.test(W[0]) ? [W[0], W[3]] : [W[0]]) : /tn-(sz|bg-26x26-h|wp|zg-32)/.test(W[0]) ? W.slice(0, 2) : W.slice(0, 1));
/** Model tn-1 stojący w miejscu elementu katalogu. */
export function modelDomu(b, typ) { const W = ELEMENTY[typ]?.[b.klocek]; if (!W) return b.klocek; const o = odmiany(W); return o[wariantBudynku(b.id, o.length)]; }

/** Obrys całej dzielnicy w jej osiach: kwartał miasta wojskowego poszerzony na południu do ulicy przy obwodnicy. */
export function obrysDzielnicy() {
  const x0 = OBRYS.x0 - SRODEK[0], x1 = OBRYS.x1 - SRODEK[0], y1 = OBRYS.y1 - SRODEK[1], w = [];
  for (let i = 0; i <= 24; i++) { const x = x0 + (x1 - x0) * i / 24; w.push([x, naKole(OBRYS.kolo[1], x)]); } w.push([x1, y1], [x0, y1]); return w;
}

/** Obcina trójkąty kawałka półpłaszczyzną: zostaje `f(x, y) ≥ 0` (metry dzielnicy). Nowe wierzchołki dostają wartości pośrednie. */
export function przytnij(k, f) {
  const n = k.pozycje.length / 3, d = new Float64Array(n); let zle = 0; for (let i = 0; i < n; i++) { d[i] = f(k.pozycje[3 * i] + k.ox, k.pozycje[3 * i + 1] + k.oy); if (d[i] < 0) zle++; } if (!zle) return k;
  const P = Array.from(k.pozycje), N = Array.from(k.normalne), W = Array.from(k.pow), C = Array.from(k.noc), I = [], mapa = new Map();
  const miedzy = (a, b) => { const kl = a < b ? a * 1e7 + b : b * 1e7 + a; let v = mapa.get(kl); if (v !== undefined) return v; const t = d[a] / (d[a] - d[b]); v = P.length / 3; mapa.set(kl, v); for (const [A, s] of [[P, 3], [N, 3], [W, 4], [C, 4]]) for (let q = 0; q < s; q++) A.push(A[a * s + q] + (A[b * s + q] - A[a * s + q]) * t); return v; };
  for (let i = 0; i < k.indeksy.length; i += 3) {
    const w = [k.indeksy[i], k.indeksy[i + 1], k.indeksy[i + 2]], o = []; for (let j = 0; j < 3; j++) { const a = w[j], b = w[(j + 1) % 3]; if (d[a] >= 0) o.push(a); if ((d[a] >= 0) !== (d[b] >= 0)) o.push(miedzy(a, b)); }
    for (let j = 2; j < o.length; j++) I.push(o[0], o[j - 1], o[j]);
  }
  return { ...k, pozycje: Float32Array.from(P), normalne: Float32Array.from(N), pow: Float32Array.from(W), noc: Float32Array.from(C), indeksy: P.length / 3 > 65535 ? Uint32Array.from(I) : Uint16Array.from(I) };
}

/** Jedna strefa z domami: rekordy domów, grunt, meble i drzewa dopisane do `cel` { domy, kawalki, propy, wjazdy }. */
export function obsadzStrefe({ strefa, budynki, st, ziarno, katalog, gatunki, rabata }, cel) {
  for (const b of budynki) cel.domy.push({ id: b.id, model: modelDomu(b, strefa.typ), typ: strefa.typ, x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, z: nadGruntem(b), kappa: b.luk?.kappa || 0, yF: b.luk?.yF || 0 });
  const g = gruntStrefy(strefa, budynki, { ziarno, stan: st, domyDrog: budynki, katalog, gatunki, handel: true, rabaty: rabata }); cel.kawalki.push(...g.kawalki); cel.propy.push(...(g.propy || [])); cel.wjazdy.push(...(drogiOsiedla(st, strefa, budynki)?.wjazdy ?? []));
  if (strefa.typ === 'mieszkaniowa') { const T = tarasyStrefy({ typ: strefa.typ, budynki, siec: siecOsiedla(strefa, budynki), grunt: () => 0, podworka: { model: (b) => modelDomu(b, strefa.typ), katalog, gatunki, rabaty: rabata, ziarno }, wStrefie: (x, y) => odlKsztaltu(strefa.ksztalt, x, y) < -0.6 }); cel.kawalki.push(...T.kawalki); cel.propy.push(...T.propy); }
}
/** Pasy wszystkich dróg stanu. Aleja kończy się prosto: zaokrąglony koniec szerszy niż poprzeczna ulica zostawiał w trawniku półokrągłą dziurę. */
export const pasyDrog = (st) => suma(...st.krawedzie.map((k) => { const a = st.wezly[k.a], b = st.wezly[k.b], p = polSzerokosci(k.klasa) - 0.02; return k.klasa === 'ulica' ? pas([[a.x, a.y], [b.x, b.y]], p) : prostokat((a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(b.y - a.y, b.x - a.x), Math.hypot(b.x - a.x, b.y - a.y), 2 * p); }));
/** Płaska nawierzchnia rodzaju `rodzaj` z trójkątów `naTrojkaty` na wysokości `z`. → kawałki gruntu. */
export function wypelnij(tr, rodzaj, z, B = new Bufor(KAWALEK)) {
  if (!tr.indeksy.length) return []; for (let q = 0; q < tr.indeksy.length; q += 3) { const w = [0, 1, 2].map((i) => [tr.pozycje[2 * tr.indeksy[q + i]], tr.pozycje[2 * tr.indeksy[q + i] + 1]]); B.zacznij('grunt', (w[0][0] + w[1][0] + w[2][0]) / 3, (w[0][1] + w[1][1] + w[2][1]) / 3).pedzel(rodzaj, null, 0); B.t(...w.map(([x, y]) => B.v(x, y, z, 0, 0, 1, x, y))); } return B.wynik();
}
/** Drzewa z listy propów, z wysokością i rodzajem z katalogu. */
export function drzewaZ(propy, gatunki) {
  const w = []; if (gatunki) for (const p of propy) if (p.rodzina === 'las') { const k = gatunki.wpisy[Math.max(0, indeksWpisu(gatunki, p.gatunek, p.wariant))]; w.push({ x: p.x, y: p.y, z: p.z || 0, kat: p.kat || 0, wys: k.wysokosc * (p.skala || 1), ziarno: p.ziarno || 0, odcien: p.odcien || 0, gatunek: p.gatunek, bor: k.grupa === 'iglaste' }); } return w;
}

/**
 * Cała dzielnica: { domy: [{ id, model, typ, x, y, obrot, dl, gl, z, kappa, yF }], kawalki — grunt, propy — meble, drzewa i latarnie, uwagi, czasy }.
 * `propy` i `drzewa` — manifesty zestawów buildera, `rabata` — promień modelu rabaty [m].
 */
export function ukladDzielnicy({ propy: mPropy = null, drzewa: mDrzewa = null, rabata = 0, ziarno = ZIARNO }) {
  const T0 = performance.now(), czasy = {}, czas = (n) => { czasy[n] = Math.round(performance.now() - T0); };
  const D = miastoDzielnicy({ ziarno }), { miasto: m, strefy } = D, st = m.stan; czas('domy');
  const katalog = mPropy ? katalogPropow(mPropy) : null, gatunki = mDrzewa ? katalogDrzew(mDrzewa) : null, domy = [], propy = [];
  let kawalki = [...gruntMiasta(planGruntu(m, {}), { bezTerenu: true }).kawalki, ...dodatkiDrog(st, {}).kawalki]; czas('ulice');
  // Wyloty kończą się równo na krawędzi jezdni alei i obwodnicy: dalej leży nawierzchnia miasta wojskowego.
  const wGranicach = (x, y) => Math.min(x - ALEJA_JEZDNIA, Math.sqrt((x - KOLO.x) ** 2 + (y - KOLO.y) ** 2) - KOLO.jezdnia); kawalki = kawalki.map((k) => przytnij(k, (x) => x - ALEJA_JEZDNIA)).map((k) => przytnij(k, (x, y) => Math.sqrt((x - KOLO.x) ** 2 + (y - KOLO.y) ** 2) - KOLO.jezdnia));
  const wjazdy = [];
  for (const { strefa, budynki } of strefy) obsadzStrefe({ strefa, budynki, st, ziarno, katalog, gatunki, rabata }, { domy, kawalki, propy, wjazdy });
  czas('strefy');
  propy.push(...latarnieUlic(st, { stanUjsc: st, ujscia: wjazdy }).filter((p) => wGranicach(p.x, p.y) > 2));
  // Zieleń na brzegu i w klinach przy skosie: wszystko w obrysie, czego nie zajęły ulice ani strefy.
  const obrys = obrysDzielnicy(); {
    const drogi = pasyDrog(st), reszta = roznica(wielokat(obrys), drogi, suma(...strefy.map((s) => s.strefa.ksztalt))), tr = naTrojkaty(reszta, { tol: 0.1 }), B = new Bufor(KAWALEK);
    kawalki.push(...wypelnij(tr, RODZ.trawnik, 0.14, B));
    czas('brzeg'); D.reszta = reszta;
  }
  // Drzewa dostają wysokość i rodzaj z katalogu, żeby strona nie musiała go wczytywać.
  const drzewa = drzewaZ(propy, gatunki);
  kawalki = scalKawalki(kawalki); czas('razem'); return { domy, kawalki, drzewa, propy: propy.filter((p) => p.rodzina !== 'las'), obrys, stan: st, uwagi: D.uwagi, czasy, reszta: D.reszta };
}
