// KOLIZJE NA LEWEJ STRONIE RINGU I W KOLEI MIASTA A na prawdziwym polu: stacja PORT, odcinki M1…M5, wykopy, rury, komory, tunel pod miastem i rampa portu. Trzy pytania: czy okręt
// prowadzony przez stację ma wszędzie wolną drogę, czy budowle zatrzymują tego, kto leci sam, i czy pole zgadza się z obrazem. Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { DLUGI, TESTY_DLUGIE } from './helpers/dlugie.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { budowa, kroki, naRingu, postaw as postawOkret, ring, scenaPrzyRingu, stan, wRingu } from './helpers/ringGry.mjs';
import { ZD_RINGU } from '../src/okrety-szkielet/ring/stan.js';
import { NAZWY_SCIAN } from '../src/okrety-szkielet/ring/budowa.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { daneToru, rozkazToru } from '../src/okrety-szkielet/naped/tor.js';
import { daneDoku } from '../src/okrety-szkielet/dok/stanowiska.js';
import { rozkazDoku } from '../src/okrety-szkielet/dok/dok.js';
import { lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { kadlubOkretu, wybierzPlatforme } from '../src/gra/tor/platforma.js';
import { PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { zPodejsciemToru } from '../src/gra/tor/stanToru.js';
import { nrDrogi } from '../src/game/tor21/trasa21.js';
import { CO_LEWA, POKLAD_LEWY, PROFILE_ZJAZDU, bokZjazdu, lewaOrbity21, zZjazdu } from '../src/game/ringStocznia/lewa21.js';
import { LINIA_RUCHU, STATKI_RUCHU, TYP_RUCHU, numerKlucza, odcinekKlucza, utworzRuchRingu21 } from '../src/game/ringStocznia/ruchRingu21.js';
import { zSiecia21 } from '../src/3d/tor21/zestaw21.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, DLUGIE = { ...DLUGI, skip: BEZ.skip || DLUGI.skip };
const ZESTAW = zSiecia21(JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url), 'utf8'))), SOJUSZNIK = { wojskowy: 1, reputacja: 100 };
const caly = (ok) => { const s = stan(ok); return s.belki === 0 && s.plyty === 0 && !s.zginal; }, przeswit = (sc) => sc.ring.przeswit(sc.gracz);
const licznik = (sc) => { const w = { n: 0, sciany: new Set(), krok() { const Z = sc.ring.migawka(); if (Z) for (let q = 0; q < Z.length; q += ZD_RINGU) if (Z[q + 2] === sc.gracz.id) w.n++; } }; return w; };

/** Scena z koleją jak w grze: okręt dostaje swoją platformę, a trasa ma sieć miasta A. */
async function kolej(k, planeta = 'Ziemia', ruch = false) {
  const w = ring(planeta, { przerwa: true }), sc = await scenaPrzyRingu(k, w, { ruch }), P = wybierzPlatforme(ZESTAW, kadlubOkretu(sc.gracz.d)); sc.naped = utworzNapedSceny(sc); assert.ok(P, `${k}: brak platformy`);
  assert.ok(rozkazToru(sc, 'trasa', daneToru(w.o, w.uklad.srodekRingu, w.u, undefined, P.nad, true, { pod: P.pod, pol: P.polowa }, true)).ok); rozkazToru(sc, 'gracz', SOJUSZNIK);
  const t = sc.tor, zero = () => { sc.reset(); sc.naped = utworzNapedSceny(sc); }, stacja = (id) => t.stacje.find((q) => q.id === id), tor = sc.ring.pole.zabudowa.kawalki.find((q) => q.iglica);
  const postaw = (s, y, z, psi = 0, v = 0) => { postawOkret(w, sc.gracz, { luk: s, bok: y, z, kurs: psi, v }); kroki(sc, 2); };
  const czekaj = (co, war, s, krok = () => {}) => { let n = 0; while (!war()) { assert.ok(n++ < s * 60, `${k}, ${co}: ${JSON.stringify([t.st?.id, t.zam?.faza, t.stan])}`); sc.krok(); krok(n); } return n / 60; };
  return { w, sc, t, tor, stacja, zero, postaw, czekaj };
}

/** Okręt woła platformę z kanału `ds` metrów przed miejscem, siada na niej i rezygnuje: przez całą drogę nic go nie dotyka. */
async function dokuj(k, stacje, starty, planeta) {
  const { sc, t, stacja, zero, postaw, czekaj, w } = await kolej(k, planeta);
  for (const id of stacje) for (const [ds, y, z, psi, v] of starty) {
    zero(); const S = stacja(id), s0 = S.slot - S.s0, co = `${planeta ?? 'Ziemia'}, ${k}, ${id}, ${[ds, y, z, psi, v]}`; postaw(s0 + ds, y, z, psi, v); assert.ok(przeswit(sc).odstep > 10, `${co}: miejsce próby w ścianie`); const r = rozkazToru(sc, 'zamow', SOJUSZNIK); assert.ok(r.ok, `${co}: ${r.powod}`); assert.equal(t.st.id, id, co);
    const U = licznik(sc); let naj = { d: 1e9 }; const mierz = (n) => { U.krok(); if (n % 12 === 0 && t.prowadzi) { const q = przeswit(sc); if (q.odstep < naj.d) naj = { d: q.odstep, przy: [q.luk, q.bok, q.z].map(Math.round), faza: t.zam?.faza ?? t.stan }; } };
    czekaj(co, () => t.stan === 'czeka' && t.uchwyt === 1, 60, mierz); assert.ok(naj.d > 8, `${co}: ${JSON.stringify(naj)}`); const naPlatformie = przeswit(sc).odstep; assert.ok(naPlatformie > 8, `${co}: na platformie ${naPlatformie.toFixed(0)} m od szyny`);
    assert.ok(rozkazToru(sc, 'rezygnuj').ok, co); czekaj(co + ', rezygnacja', () => !t.prowadzi && !t.stan, 30, mierz); assert.ok(naj.d > 8, `${co}, rezygnacja: ${JSON.stringify(naj)}`); kroki(sc, 5 * 60, {}, U.krok); assert.equal(U.n, 0, `${co}: po rezygnacji okręt dotknął ściany`); assert.ok(caly(sc.gracz), co);
  }
}
const ZA_BRAMA = [[-3900, 0, 0, 90, 0]], ROZNE = [...ZA_BRAMA, [600, -800, -1300, 0, 0], [2500, 700, -200, 180, 200], [-1500, 0, 900, -100, 0]];
test('stacja PORT i odcinek M1: Atlas woła platformę zaraz za bramą, siada na niej i rezygnuje, a po drodze nic go nie dotyka', DLUGIE, () => dokuj('atlas', ['PORT', 'M1'], ZA_BRAMA));
test('to samo Aquilą, jachtem i Custosem na stacji PORT', BEZ, async () => { for (const k of ['supercapital-tn', 'jacht-tn', 'custos']) await dokuj(k, ['PORT'], ZA_BRAMA); });
test('wszystkie miejsca wsiadania, cztery kadłuby, z różnych stron kanału, także nad Planetą 21', DLUGIE, async () => { for (const k of ['atlas', 'supercapital-tn', 'jacht-tn', 'custos']) { await dokuj(k, ['PORT', 'M1', 'M2', 'M3', 'M4', 'M5'], ROZNE); await dokuj(k, ['PORT', 'M2'], ZA_BRAMA, 'Planeta 21'); } });

/** Jazda od wejścia na platformę do puszczenia: najmniejszy prześwit kadłuba w całej drodze. */
async function przejazd(k, id, { powrot = false, planeta } = {}) {
  const { sc, t, tor, stacja, postaw, czekaj, w } = await kolej(k, planeta), U = licznik(sc); let naj = { d: 1e9 }, iglica = 0;
  const wsiadz = (S, s) => { postaw(s, 0, 0, 0, 0); czekaj('stacja ' + S.id, () => t.st === S, 20); assert.ok(rozkazToru(sc, 'zamow', { ...SOJUSZNIK, cel: 'PN' }).ok); czekaj('dokowanie ' + S.id, () => t.stan === 'czeka' && t.uchwyt === 1 && S.kol.wolna(), 120); };
  const jedz = () => { assert.ok(rozkazToru(sc, 'jedz').ok); let n = 0; czekaj('jazda', () => !t.trzyma, 130, () => { U.krok(); if (n++ % 3 || !t.trzyma) return; if (nrDrogi(t.s) === 4 && t.s - 4e8 < 40000 && tor.mostPortuPodniesiony) iglica++; const q = przeswit(sc); if (q.odstep < naj.d) naj = { d: q.odstep, przy: [q.luk, q.bok, q.z].map(Math.round), km: +(t.T.sRingu(t.s) / 1e3).toFixed(1), nr: nrDrogi(t.s) }; }); };
  const S = stacja(id); wsiadz(S, S.slot - S.s0); if (id === 'PORT') assert.ok(tor.pomost(0), 'platforma stoi na szynie, którą wywiozła winda'); jedz(); assert.ok(naj.d > 5, `${k}, ${id}: ${JSON.stringify(naj)}`);
  if (powrot) {
    // hamowanie w kanale Palma Nova, wezwanie przy Koronie i cała droga do portu
    czekaj('odjazd platformy', () => !t.stan, 10); let n = 0; while (n++ < 40 * 60 && Math.hypot(sc.gracz.model.bodies[0].vel.x, sc.gracz.model.bodies[0].vel.y) > 60) kroki(sc, 1, { wstecz: true }, U.krok); kroki(sc, 1);
    const B = stacja('B'); assert.equal(t.st, B); assert.ok(rozkazToru(sc, 'zamow', SOJUSZNIK).ok); czekaj('dokowanie B', () => t.stan === 'czeka' && t.uchwyt === 1 && B.kol.wolna(), 180); naj = { d: 1e9 }; jedz(); assert.ok(naj.d > 5, `${k}, powrót: ${JSON.stringify(naj)}`); assert.ok(iglica > 0, 'most do portu stoi podniesiony');
    const q = wRingu(w, sc.gracz.model.bodies[0].pos); assert.ok(Math.abs(q.luk - 24600) < 1500, `puszczony na km ${(q.luk / 1e3).toFixed(1)}`); czekaj('odjazd platformy', () => !t.stan, 30, U.krok); assert.ok(!tor.mostPortuPodniesiony, 'po przejeździe iglice mostu do portu znów leżą'); kroki(sc, 15 * 60, { naprzod: true }, U.krok);
  }
  assert.equal(U.n, 0, `${k}, ${id}: dotknięcia ścian`); assert.ok(caly(sc.gracz), `${k}, ${id}`);
}
test('przejazd PORT → Palma Nova → port Atlasem: zjazd, rura, komora, tunel pod miastem, Brama, most i rampa są wolne, a po puszczeniu okręt leci kanałem', DLUGIE, () => przejazd('atlas', 'PORT', { powrot: true }));
test('to samo jachtem, Custosem i Aquilą, a z odcinków M1…M5 każdym kadłubem na zmianę', DLUGIE, async () => { for (const k of ['jacht-tn', 'custos', 'supercapital-tn']) await przejazd(k, 'PORT', { powrot: true }); for (const [i, id] of ['M1', 'M2', 'M3', 'M4', 'M5'].entries()) for (const k of [['supercapital-tn', 'custos'], ['atlas', 'jacht-tn']][i & 1]) await przejazd(k, id); await przejazd('atlas', 'PORT', { powrot: true, planeta: 'Planeta 21' }); });

test('bramy G, kanał i dok R01 zostały wolne dla Custosa, jachtu, Atlasa i Aquili', BEZ, async () => {
  const w = ring('Ziemia', { przerwa: true }), port = w.uklad.punkty.porty.find((q) => q.id === 'R01');
  for (const k of ['custos', 'jacht-tn', 'atlas', 'supercapital-tn']) {
    const sc = await scenaPrzyRingu(k, w), U = licznik(sc), luz = (co, m, ile) => { postawOkret(w, sc.gracz, m); const q = przeswit(sc); assert.ok(q.odstep > ile, `${k}, ${co}, ${JSON.stringify(m)}: ${JSON.stringify(q)}`); };
    for (const nr of [0, 1, 2, 3, 4, 5, 6, 250, 800]) { const s = lukBramy21(w.o, nr); for (let b = 17000; b > 1100; b -= 380) luz('brama G' + nr, { luk: s, bok: b, z: 0, kurs: -90 }, 150); }
    for (let s = -60000; s < 285000; s += 730) for (const b of k === 'custos' || k === 'jacht-tn' ? [0, -600, 600] : [0]) luz('kanał', { luk: s, bok: b, z: 0, kurs: 0 }, 60);
    // dok jak u gracza: automat od bramy na stanowisko i z powrotem
    sc.naped = utworzNapedSceny(sc); rozkazDoku(sc, 'miejsca', daneDoku(port, w.u)); const m = sc.dok.miejsca[k === 'atlas' ? 1 : 0], c = Math.cos(m.kat), s = Math.sin(m.kat); sc.reset(); sc.naped = utworzNapedSceny(sc); sc.gracz.ustawPoze(m.x + c * 13500, m.y + s * 13500, 0, m.kat + Math.PI, -c * 200, -s * 200, 0); kroki(sc, 2);
    const r = rozkazDoku(sc, 'dok'); assert.ok(r.ok, `${k}: ${r.powod}`); let n = 0; while (sc.dok.faza !== 'stoi' && n++ < 110 * 60) { sc.krok(); U.krok(); } assert.equal(sc.dok.faza, 'stoi', k); assert.ok(przeswit(sc).odstep > 60, k); rozkazDoku(sc, 'dok'); n = 0; while (sc.dok.faza && n++ < 40 * 60) { sc.krok(); U.krok(); } kroki(sc, 6 * 60, { naprzod: true }, U.krok); assert.equal(U.n, 0, `${k}: dok`); assert.ok(caly(sc.gracz), k);
  }
});

test('każde miejsce startu z listy w grze jest wolne także na nowym pokładzie', BEZ, async () => {
  const w = ring('Ziemia', { przerwa: true }), P = w.uklad.punkty.podejscia, L = zPodejsciemToru(PODEJSCIE_ZIEMI, w.uklad).opcje.filter((q) => P[q.wartosc]); assert.ok(L.length > 30);
  for (const k of ['atlas', 'supercapital-tn']) { const sc = await scenaPrzyRingu(k, w); for (const { wartosc: id } of L) { const p = P[id]; sc.reset(); sc.gracz.ustawPoze(p.x - w.u.X, p.y - w.u.Y, p.z, p.kurs, 0, 0, 0); sc.krok(); const q = przeswit(sc); assert.ok(q.odstep > 40, `${k}, ${id}: ${JSON.stringify(q)}`); } }
});

test('budowle lewej strony są twarde, wykopy i tunel otwarte, a w miejscu dawnych bloków ORC jest sam pokład', () => {
  const w = ring('Ziemia', { przerwa: true }), P = budowa(w).ring.pole, L = lewaOrbity21(w.o), K = w.o.krok, out = { n: [0, 0, 0], rodzaj: 0 }, d = (s, b, z) => P.odstep(s, b, z, out), co = () => NAZWY_SCIAN[out.rodzaj], Z = POKLAD_LEWY.z;
  // stacja: ściana hali, dach, znak, keja, pawilon, maszt; środek hali i perony są puste, bo jedzie tamtędy kolejka
  assert.ok(d(-12700, 4215, -760) < 12 && co() === 'budowla na lewym pokładzie', co()); assert.ok(d(-12900, 4700, -120) < 130 && d(-12900, 4700, -230) < 25, 'dach hali'); for (const z of [-520, -410, -330]) assert.ok(d(-12700, 4700, z) > 60, 'nad szyną w hali jest pusto, bo jedzie tamtędy kolejka'); assert.ok(d(-11000, 2000, 0) < 0 || d(-11000, 1760, 0) < 60, 'znak stacji'); assert.ok(d(104000, 1500, -690) < 0 && d(104000, 1340, -565) < 0, 'keja');
  for (const q of L.odcinki) {      // droga gracza od miejsca wsiadania do toru głównego jest wolna na całej skrajni, posadzka i ściany wykopu stoją
    const p = PROFILE_ZJAZDU[q.profil], kres = q.bokDrogi.at(-1)[0]; for (let s = q.szczyt; s < kres; s += 90) { const b = bokZjazdu(q, s), z = zZjazdu(p, s - q.szczyt); for (const [y, h] of [[0, 0], [-380, 0], [380, 0], [0, 300], [0, -200]]) assert.ok(d(s, b + y, z + h) > 25, `${q.id}, km ${(s / 1e3).toFixed(2)}, bok ${y}, ${h} m nad osią: ${d(s, b + y, z + h).toFixed(0)} m, ${co()}`); }
    const s = q.wykop[1] - 400, z = zZjazdu(p, s - q.szczyt); assert.ok(d(s, POKLAD_LEWY.szyna, z - 640) < 0, `${q.id}: szyna w wykopie`); assert.ok(d(s, POKLAD_LEWY.szyna + 700, z) < 0, `${q.id}: ściana wykopu`); assert.ok(d(q.portal[1] + 400, POKLAD_LEWY.szyna, Z + 6) < 10, `${q.id}: za portalem pokład jest zamknięty`);
  }
  for (let km = 39; km < 301; km += 3.7) for (const y of [0, -600, 600]) assert.ok(d(km * 1e3, y, -3500) > 100, `tor główny, km ${km}: ${co()}`);
  // dawne elektrownie ORC: wszędzie poza dokami i portami nad pokładem jest wolno do samej płyty
  const q = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 }; let ile = 0; for (let k = 200; k < w.o.liczba && ile < 60; k += 7) { if (L.przeslo(k, q).co !== CO_LEWA.poklad) continue; ile++; for (const b of [3000, 5200, 7400]) assert.ok(Math.abs(d((k + .5) * K, b, Z + 90) - 90) < 22, `przęsło ${k}, bok ${b}: ${d((k + .5) * K, b, Z + 90).toFixed(0)} m, ${co()}`); } assert.ok(ile > 40, `${ile}`);
});

test('nalot na stację i otarcie o keję: hala rozbija Atlasa, a wolny ślizg wzdłuż kei nie robi mu szkody', BEZ, async () => {
  const w = ring('Ziemia', { przerwa: true }), sc = await scenaPrzyRingu('atlas', w, {}), U = licznik(sc); postawOkret(w, sc.gracz, { luk: -12900, bok: 7600, z: -420, kurs: -90, v: 260 }); kroki(sc, 16 * 60, {}, U.krok); const q = wRingu(w, sc.gracz.model.bodies[0].pos); assert.ok(U.n > 0 && stan(sc.gracz).plyty > 10, `hala: ${U.n} uderzeń, ${JSON.stringify(stan(sc.gracz))}`); assert.ok(q.bok > 5200, `okręt przeleciał przez halę na bok ${q.bok.toFixed(0)}`);
  sc.reset(); const y0 = 1326 - Math.max(-sc.gracz.d.obrys.y0, sc.gracz.d.obrys.y1) - 12; postawOkret(w, sc.gracz, { luk: 104000, bok: y0, z: -520, kurs: 2, v: 90 }); kroki(sc, 12 * 60); const b = stan(sc.gracz); assert.ok(b.belki <= 6 && !b.zginal, `keja: ${JSON.stringify(b)}`); assert.ok(wRingu(w, sc.gracz.model.bodies[0].pos).bok < 1326, 'okręt nie wszedł w keję');
});

test('statki na parkingu i kolejka na szynie zderzają się jak statki w kanale: mały ginie w miejscu dotyku i znika z łoża, w duży okręt się wgniata, platforma jedzie dalej', BEZ, async () => {
  const F = await kolej('custos', 'Ziemia', true), L = lewaOrbity21(F.w.o), p = L.parkingi.find((q) => q.id === 'PORT'), nrP = L.parkingi.indexOf(p), wy = {}, zbieraj = (sc, zd) => () => zd.push(...sc.ruchRingu.zdarzenia);
  { // fregata wzdłuż środkowego rzędu najmniejszych łóż, tuż nad płytą
    const { w, sc } = F, R = sc.ruchRingu.R, zd = []; postawOkret(w, sc.gracz, { luk: p.start + 150, bok: 7860, z: POKLAD_LEWY.loze + 8 - sc.gracz.d.obrys.z0, kurs: 0, v: 130 }); kroki(sc, 5 * 60, {}, zbieraj(sc, zd)); const male = zd.filter((z) => z.rodzaj === 'rozbicie' && z.linia === LINIA_RUCHU.PARKING); assert.ok(male.length > 1, `rozbite: ${male.length}, ${JSON.stringify(wRingu(w, sc.gracz.model.bodies[0].pos))}`);
    assert.ok(male.every((z) => odcinekKlucza(z.klucz) === nrP && STATKI_RUCHU[z.typ].maly && Math.abs(z.cz - POKLAD_LEWY.loze) < 12) && male.some((z) => z.predkosc > 60)); const k = male[0].klucz; L.loze(p.id, numerKlucza(k), wy); assert.ok(wy.zajete || wy.ruch, 'rozbity statek stał na swoim łożu'); assert.ok(R.brak(k), 'i już go tam nie ma');
    const obraz = utworzRuchRingu21({ orbita: w.o, montaz: w.uklad.droga.montaz }); obraz.wczytaj(structuredClone(R.zapisz())); assert.ok(male.every((z) => obraz.brak(z.klucz)), 'obraz dowiaduje się o tym migawką');
  }
  const { w, sc, t } = await kolej('atlas', 'Ziemia', true), zd = [], krok = zbieraj(sc, zd);
  // jacht w łożu przy kanale: duży statek, więc styk węzłów, a nie samo trafienie
  let j = -1; for (let i = 0; i < p.miejsca && j < 0; i++) { L.loze(p.id, i, wy); if (wy.rzad === 1 && wy.zajete && wy.s > p.start + 1500) j = i; } postawOkret(w, sc.gracz, { luk: wy.s, bok: wy.bok + 2200, z: POKLAD_LEWY.loze + 50 - sc.gracz.d.obrys.z0, kurs: -90, v: 200 }); kroki(sc, 10 * 60, {}, krok); assert.ok(zd.some((z) => z.typ === TYP_RUCHU.JACHT && z.linia === LINIA_RUCHU.PARKING), JSON.stringify([wRingu(w, sc.gracz.model.bodies[0].pos), zd.slice(0, 3)])); assert.ok(sc.ruchRingu.licz.styki > 0);
  // kolejka na odkrytej szynie odcinka M2: okręt wpływa na nią bokiem od kosmosu
  sc.reset(); sc.naped = utworzNapedSceny(sc); zd.length = 0; const S = t.stacje.find((q) => q.id === 'M2'); postawOkret(w, sc.gracz, { luk: S.dane.front - 700, bok: 6200, z: -330, kurs: -90, v: 90 }); kroki(sc, 12 * 60, { naprzod: true }, krok); assert.equal(t.st, S); assert.ok(zd.some((z) => z.rodzaj === 'styk' && z.typ === -1), 'platforma kolejki');
});

test('pomosty wind gracza: opuszczony przy okręcie, podniesiony dalej i razem z platformą', () => {
  const w = ring('Ziemia', { przerwa: true }), tor = budowa(w).ring.pole.zabudowa.kawalki.find((q) => q.iglica), M2 = lewaOrbity21(w.o).odcinki.find((q) => q.id === 'M2'), W = tor.lista.filter((e) => e.winda !== undefined).sort((a, b) => a.winda - b.winda), nr = (s) => W.find((e) => Math.abs(e.postoj - s) < 1).winda, d = (s) => tor.odstep(s, POKLAD_LEWY.szyna, -640, null);
  assert.equal(tor.windy, 9); const [a, b] = M2.windy; tor.GDZIE.set([a + 500, NaN, 0]); tor.windyGracza(false); assert.ok(!tor.pomost(nr(a)) && tor.pomost(nr(b))); assert.ok(d(a) > 100 && d(b) < 0); tor.GDZIE.set([a + 500, a, .9]); tor.windyGracza(false); assert.ok(tor.pomost(nr(a)) && d(a) < 0, 'platforma wyjechała'); tor.GDZIE.set([a + 500, NaN, 0]); tor.windyGracza(true); assert.ok(tor.pomost(nr(a)), 'gracz jedzie: wszystkie na górze');
});

test('pole i obraz kolei: co widać, to zatrzymuje, a w wolnym miejscu nie stoi nic niewidzialnego', DLUGI, async () => {
  const { czesciKolei, trojkatyLewej } = await import('../scripts/kolizje21/obrazKolei.mjs'), { losowe, porownaj } = await import('../scripts/kolizje21/porownaj.mjs');
  for (const planeta of TESTY_DLUGIE ? ['Ziemia', 'Planeta 21'] : ['Ziemia']) {
    const w = ring(planeta, { przerwa: true }), P = budowa(w).ring.pole, tor = P.zabudowa.kawalki.find((k) => k.iglica), C = czesciKolei(tor.trasa), los = losowe(planeta.length * 13), K = w.o.krok; tor.GDZIE.set([-14110, NaN, 0]); tor.windyGracza(false);
    const M = [['stacja PORT', -13500, 3700, -450], ['wykop', -11300, 2900, -800], ['portal', -9650, 2900, -900], ['rura', 1000, 3350, -3600], ['styk nawy', 23 * K, 0, -3500], ['tunel', 60000, 0, -3600]]; if (TESTY_DLUGIE) M.push(['znak', -11000, 2000, -300], ['rura arkada', 33000, 4200, -3600], ['nawa', 40000, 0, -3500], ['rampa góra', 28000, 0, -1500], ['czoło komory', 23 * K + 80, 3900, -3500], ['wykop długi', 133000, 2900, -900], ['portal długi', 135450, 2900, -1100], ['parking', 235000, 6600, -800], ['zajezdnia', 12500, 6500, -600], ['keja', 110000, 1650, -650], ['wieża nadzoru', -10100, 8300, -700]);
    for (const [nazwa, ...p] of M) {
      const r = 600, { t, nazwy } = await trojkatyLewej(w.uklad, tor.trasa, C, ...p, r), q = porownaj({ odstep: (a, b, c) => P.odstep(a, b, c, null), t, nazwy, srodek: p, r, los, probek: 1200, promieni: 700 }), gdzie = `${planeta}, ${nazwa}: ${JSON.stringify(q)}`;
      assert.deepEqual(q.widac.partie.filter(([n]) => !n.startsWith('ring:')), [], 'widać, a nie zatrzymuje — ' + gdzie); assert.ok(q.widac.ponad5 <= 3 && q.widac.ponad2 <= 30, gdzie);      // „ring:” to sąsiedzi z pola kanału i portów, które ma własną tolerancję (`ring21Bryly`) assert.ok(q.niewidac.ponad20 <= q.niewidac.n * .06, 'zatrzymuje, a nie widać — ' + gdzie); assert.ok(q.zawyza.p999 < 11, 'pole zawyża odległość — ' + gdzie);
    }
  }
});

test('pytania o pole przy stacji i w tunelu nie zostawiają śmieci na stercie', async () => {
  const P = budowa(ring('Ziemia', { przerwa: true })).ring.pole, Q = new Float64Array(8), M = [[-12900, 4300, -500], [-11300, 2900, -900], [1000, 3350, -3500], [46000, 3000, -3400], [92000, 2500, -2000], [60000, 300, -3500], [235000, 6600, -780], [33000, 100, -2500]].map((q) => Float64Array.from(q)); let i = 0;
  const f = () => { const m = M[i++ & 7]; Q[0] = m[0] + (i % 97) * 3; Q[1] = m[1]; Q[2] = m[2]; Q[3] = 400; Q[4] = Q[5] = Q[6] = Q[7] = 0; P.zbierz(Q); }, b = await untilSteady(() => allocatedBytes(f, 20000), (x) => x / 20000 < 2, { warm: () => { for (let n = 0; n < 40000; n++) f(); } }); assert.ok(b / 20000 < 2, `${(b / 20000).toFixed(1)} B na pytanie`);
});
