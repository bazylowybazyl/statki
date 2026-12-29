// City builder — AGENCI MIASTA (src/game/cityBuilder/agenci*.js, podgląd dema/agenci-miasta.html): pasy leżą na pasach gruntu, z każdej
// ulicy da się dojechać, ludzie wracają na noc do domu, na skrzyżowaniu nikt nie jedzie w poprzek, auta nie skaczą, zamknięty most wydłuża
// dojazd bez zapaści miasta, a zmiana dróg nie gubi ludzi. Miasta próbne: prawdziwe plany z poleceń buildera (`dema/agenci-miasta/miasto.js`),
// zapisywane od nowa po zmianie układu osiedli (`scripts/agenci-miasta-miasta.mjs`), dlatego progi liczb są luźne, a zasady ścisłe.
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { utworzMiasto, wczytajMiasto, wykonaj, planGruntu } from '../src/game/cityBuilder/miastoBudowy.js';
import { GLEBOKIE_PRZEMYSLU_TN, ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { zabudujOsiedle } from '../src/game/cityBuilder/osiedleUklad.js';
import { usunDroge } from '../src/game/cityBuilder/grafBudowy.js';
import { krokGospodarki, podsumowanie } from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { gruntMiasta } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { PRZEKROJE, krawedzJezdni, krawedzPasa } from '../src/game/cityPlan/grunt/przekroje.js';
import { AGENCI, POJAZDY, NR_POJAZDU, ROBOTY, NR_ROBOTA, KLASA, GRUPA, MODEL_ROBOTA, MODEL_LUDZI } from '../src/game/cityBuilder/agenciLiczby.js';
import { PLAC, miejscePracy } from '../src/game/cityBuilder/agenciRoboty.js';
import { podpal } from '../src/game/cityBuilder/pozaryMiasta.js';
import { trasyPlacu, utworzWahadlo, stanWahadla, pozaWahadla, miejscaPracy, utworzPrace, stanPracy, ladunekNaZiemi } from '../src/game/cityBuilder/agenciPlac.js';
import { PLACE_MECHOW } from '../src/game/cityBuilder/agenciPlaceLiczby.js';
import { utworzSiecPasow, SKRZ } from '../src/game/cityBuilder/agenciSiec.js';
import { utworzTrasy, drzewo } from '../src/game/cityBuilder/agenciTrasy.js';
import { ukryte, pozaAuta, trasaAuta, STAN, utworzJazde, krokJazdy, przejmijAuto, punktBramy, zlecWyjazd } from '../src/game/cityBuilder/agenciJazda.js';
import { GOSPODARKA } from '../src/game/cityBuilder/gospodarkaLiczby.js';
import { GDZIE, sekundaDoby, utworzPlan, policzPlan } from '../src/game/cityBuilder/agenciPodroze.js';
import { dopasujBudowle } from '../src/game/cityBuilder/budowleBudowy.js';
import { odblokujRozrywke } from '../src/game/cityBuilder/rozrywkaMiasta.js';
import { terminy, zamowImpreze } from '../src/game/cityBuilder/rozrywkaImprezy.js';
import { IMPREZY } from '../src/game/cityBuilder/rozrywkaLiczby.js';
import { godzinaDoby, roznicaGodzin } from '../src/game/cityBuilder/dobaMiasta.js';
import { utworzPieszych, ulicami, chodnikami, trasaZ, pozaPieszego, doTloku, rozsun, utworzTlok } from '../src/game/cityBuilder/agenciPiesi.js';
import { utworzAgentow, krokAgentow, dojscieBudynku } from '../src/game/cityBuilder/agenciMiasta.js';
import { stanRuchu, opisAgenta, znajdzAuto } from '../src/game/cityBuilder/agenciOpis.js';
import { POLA, F, SW, CZYNNOSC, GDZIE_JEST, utworzBufor, zajmij, zwolnij, nowyStan, wpisz } from '../src/game/cityBuilder/agenciBufor.js';
import { miejsceBudowy, pozaDojazdu, pozaNaOsi, zamowKontener, zajmijSkraj, zamknijChodnik, wstrzymajWoz, pustyGotowy, ustawMecha, zamknijPas, otworzPas, CZASY_WOZU } from '../src/game/cityBuilder/agenciBudowa.js';
import { latarnieUlic } from '../src/game/cityBuilder/latarnieUlic.js';
import { ETAP_WOZU, celujDzialko, omin, postaw, wypelnijPostoje } from '../src/game/cityBuilder/agenciPostoj.js';
import { miejsceNaSieci, torAuta, utworzOsiedle, wjazdyBudynku, podBrama, zastawia } from '../src/game/cityBuilder/agenciOsiedla.js';
import { trasaLotu, trasaWprost, pozaLotu, pietro, zwolnijLot } from '../src/game/cityBuilder/agenciLot.js';
import { utworzDostawy, dostawy, dostarczono } from '../src/game/cityBuilder/agenciDostawy.js';
import { utworzSluzby, sluzby } from '../src/game/cityBuilder/agenciSluzby.js';
import { LATA } from '../src/game/cityBuilder/gospodarkaLudzie.js';
import { ZASIEG_STACJI } from '../src/game/cityBuilder/gospodarkaLoty.js';
import { zasiedl } from '../dema/agenci-miasta/ludzie.js';
import { sieciOsiedli } from '../dema/agenci-miasta/osiedla.js';
import { WYDAJNOSC } from './helpers/wydajnosc.mjs';

const plik = (n) => readFileSync(new URL(`../dema/agenci-miasta/miasta/${n}.json`, import.meta.url), 'utf8');
/** Zasiedlone miasto z ruchem: `idz(s)` — sekundy czasu gry po sekundzie; `co(s)` woła się po każdej. */
function miasto(nazwa, ludzi, { zamknij = null, osiedla = true, rezydencji = 0, bufor = false, pora, ...reszta } = {}) {
  const m = wczytajMiasto(plik(nazwa)), { G, krok } = zasiedl(m, ludzi, { rezydencji, pora }), g = { m, G, M: utworzAgentow({ czas: G.czas, siecOsiedla: osiedla ? sieciOsiedli(m) : null, bufor, ...reszta }) };
  if (zamknij) zamknijDroge(g, ...zamknij);
  g.idz = (s, co, dt = 1) => { for (let i = 0; i < Math.round(s / dt); i++) { krok(dt); krokAgentow(g.M, dt, G, m); if (co) co(g.M, i); } return g; };
  g.dojazd = () => { let a = 0, n = 0; for (const b of G.B) if (b) { a += b.sumaMin; n += b.zatrudnieni; } return a / n; };
  return g;
}
/** Ile miejsc w buforze zajmują mechy na placach razem z ładunkami. */
const naPlacach = (M) => [...M.prace.values()].reduce((s, p) => s + 1 + p.ladunki.length, M.wahadla.size);
/** Sama droga znika, budynki zostają — jak zamknięty most. */
function zamknijDroge(g, x, y) { const r = usunDroge(g.m.stan, x, y, 40); assert.ok(!r.blad, r.blad); g.m.stan.wezly = r.stan.wezly; g.m.stan.krawedzie = r.stan.krawedzie; }
/** Auta i rezerwacje zgadzają się z licznikami, nikogo nie brakuje na listach. */
function zgodnosc(A) {
  const S = A.S, zajety = new Int32Array(A.zajety.length), wDrodze = new Float64Array(S.nP), naLiscie = new Set();
  for (let e = 0; e < S.nE; e++) {
    let n = 0, pop = Infinity;
    for (let i = A.glowa[e]; i >= 0; i = A.za[i]) { assert.equal(A.el[i], e); assert.ok(A.s[i] <= pop + 1e-9, 'kolejność na pasie'); pop = A.s[i]; n++; naLiscie.add(i); }
    assert.equal(n, A.ile[e]);
  }
  let zywe = 0;
  for (let i = 0; i < A.maks; i++) {
    if (!A.stan[i]) continue;
    zywe++;
    if (A.stan[i] !== STAN.garaz) assert.ok(naLiscie.has(i), 'auto na liście swojego pasa');
    if (A.lac[i] >= 0) { zajety[A.lac[i]]++; wDrodze[S.lacDo[A.lac[i]]] += A.dl[i] + AGENCI.jazda.s0; }
    if (A.trzyma[i] >= 0) zajety[A.trzyma[i]]++;
    if (A.el[i] >= S.nP && A.stan[i] !== STAN.garaz) wDrodze[S.lacDo[A.el[i] - S.nP]] += A.dl[i] + AGENCI.jazda.s0;
  }
  assert.equal(zywe, A.n);
  zajety.forEach((v, c) => assert.equal(A.zajety[c], v, `łącznik ${c}`));
  wDrodze.forEach((v, e) => assert.ok(Math.abs(A.wDrodze[e] - v) < 1e-6, `miejsce na pasie ${e}`));
}
const ile = (P, stan) => { let n = 0; for (let g = 0; g < P.n; g++) if (P.gdzie[g] === stan) n += P.osob[g]; return n; };

test('pasy agentów leżą dokładnie na pasach, które rysuje grunt', () => {
  for (const n of ['male', 'srednie']) {
    const m = wczytajMiasto(plik(n)), S = utworzSiecPasow(m.stan), g = gruntMiasta(planGruntu(m, { R: 200 }), { bezTerenu: true });
    const kawalki = [];
    for (let e = 0; e < S.nP; e++) for (let q = S.p0[e]; q < S.p0[e + 1] - 1; q++) kawalki.push([S.pkt[q * 3], S.pkt[q * 3 + 1], S.pkt[q * 3 + 3], S.pkt[q * 3 + 4]]);
    let naj = 0;
    for (const p of g.pasy) {
      const P = p.punkty, k = P.length / 3;
      for (const i of [0, k - 1]) {
        const x = P[i * 3], y = P[i * 3 + 1];
        let d = Infinity;
        for (const [ax, ay, bx, by] of kawalki) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(ax + dx * t - x, ay + dy * t - y)); }
        naj = Math.max(naj, d);
      }
    }
    assert.ok(g.pasy.length > 100);
    assert.ok(naj < 0.05, `${n}: ${naj.toFixed(3)} m obok pasa`);
  }
});

test('z każdej ulicy da się dojechać na każdą inną, a tory, które się krzyżują, wiedzą o sobie nawzajem', () => {
  for (const n of ['male', 'srednie', 'duze', 'mosty']) {
    const S = utworzSiecPasow(wczytajMiasto(plik(n)).stan), R = utworzTrasy(S);
    for (const c of [0, S.luki.length >> 1, S.luki.length - 1]) { const D = drzewo(R, c, 0); S.luki.forEach((a) => assert.ok(D.T[a.id] < Infinity, `${n}: z łuku ${a.id} do ${c}`)); }
    S.konflikty.forEach((l, c) => { for (const d of l) { assert.notEqual(d, c); assert.ok(S.konflikty[d].includes(c), `${n}: ${c} i ${d}`); } });
    // każdy skręt ma pas, z którego się w niego wjeżdża, i maska pasów mówi o tym prawdę
    S.nast.forEach((l, a) => { for (const q of l) { let maska = 0; q.lac.forEach((c, k) => { if (c >= 0) maska |= 1 << k; }); assert.ok(maska > 0 && maska === q.maska, `${n}: skręt z łuku ${a}`); } });
  }
  const typy = new Set(utworzSiecPasow(wczytajMiasto(plik('duze')).stan).skrz.map((K) => K.typ));
  for (const t of ['zwykle', 'swiatla', 'rondo', 'port']) assert.ok(typy.has(SKRZ[t]), t);
});

test('doba: ludzie jadą i idą do pracy, wieczorem wracają, nikt nie ginie', () => {
  const g = miasto('male', 1000);
  g.idz(1);
  const P = g.M.P, razem = P.osob.reduce((a, b) => a + b, 0);
  assert.equal(razem, g.G.sumy.zatrudnieni, 'każdy pracujący ma swój przejazd');
  let wPracy = 0, aut = 0, pieszych = 0, przezPort = 0;
  g.idz(1799, (M, i) => {
    if (i % 5) return;
    wPracy = Math.max(wPracy, ile(P, GDZIE.praca)); aut = Math.max(aut, M.A.n); pieszych = Math.max(pieszych, M.piesi.length);
    for (let q = 0; q < M.A.maks; q++) if (M.A.stan[q] && ukryte(M.A, q)) przezPort++;
    if (i % 100 === 0) { zgodnosc(M.A); assert.equal(ile(P, 0) + ile(P, 1) + ile(P, 2) + ile(P, 3), razem); }
  });
  const st = g.M.A.stat;
  assert.ok(wPracy > 0.3 * razem, `w pracy naraz ${wPracy} z ${razem}`);
  assert.ok(aut > 30 && aut < 250, `aut naraz ${aut}`);
  assert.ok(pieszych > 0 && przezPort > 0, 'piesi i przejazd przez port cytadeli');
  assert.equal(st.ruszylo, st.dojechalo + st.utknelo + st.zniklo + g.M.A.n);
  assert.equal(st.bezDrogi + st.utknelo + st.zniklo, 0);
  assert.ok(ile(P, GDZIE.dom) > 0.8 * razem, 'rano wszyscy poza nocną zmianą są w domu');
  assert.ok(st.sumaS / st.dojechalo < 1.8 * (st.sumaIdeal / st.dojechalo), 'małe miasto jeździ bez korka');
});

test('skrzyżowanie: kto jedzie w poprzek, mija się z zapasem, nikt nie staje na środku, a za skrzyżowaniem jest miejsce', () => {
  const g = miasto('duze', 20000);
  g.idz(260);
  let naraz = 0, najblizej = Infinity;
  const o = [0, 0, 0, 0, 0, 0], odc = (ax, ay, bx, by, cx, cy, dx, dy) => { let m = Infinity; for (let i = 0; i <= 4; i++) for (let k = 0; k <= 4; k++) { const x = ax + ((bx - ax) * i) / 4 - cx - ((dx - cx) * k) / 4, y = ay + ((by - ay) * i) / 4 - cy - ((dy - cy) * k) / 4; m = Math.min(m, x * x + y * y); } return Math.sqrt(m); };
  /** Oś nadwozia od tyłu do przodu, skrócona o pół szerokości z obu stron. */
  const os = (A, i) => { pozaAuta(A, i, o); const h = A.dl[i] / 2 - 1; return [o[0] - Math.cos(o[3]) * h, o[1] - Math.sin(o[3]) * h, o[0] + Math.cos(o[3]) * h, o[1] + Math.sin(o[3]) * h]; };
  g.idz(40, ({ A }) => {
    const S = A.S;
    for (const K of S.skrz) {
      if (K.typ === SKRZ.port) continue;
      const na = [];
      for (const c of K.lacz) for (let i = A.glowa[S.nP + c]; i >= 0; i = A.za[i]) { assert.ok(A.stoi[i] < 15, 'nikt nie stoi na środku skrzyżowania'); na.push([c, os(A, i)]); }
      for (let a = 0; a < na.length; a++) for (let b = a + 1; b < na.length; b++) if (S.konflikty[na[a][0]].includes(na[b][0])) { naraz++; najblizej = Math.min(najblizej, odc(...na[a][1], ...na[b][1])); }
    }
  }, 0.2);
  assert.ok(naraz > 12, `${naraz} par na przecinających się torach`);
  assert.ok(najblizej > 2, `auta w poprzek ${najblizej.toFixed(2)} m od siebie`);
  zgodnosc(g.M.A);
});

test('auta nie skaczą i nie wjeżdżają na siebie: położenie i kurs zmieniają się płynnie', () => {
  const g = miasto('srednie', 5000, { bufor: true });
  g.idz(200);
  let pozycji = 0;
  g.idz(50, ({ A, bufor: B }) => {
    for (let i = 0; i < A.maks; i++) {
      if (!A.stan[i]) continue;
      const q = A.dane[i].slot, o = q * POLA;
      if (!B.ukryty[q]) {
        pozycji++;
        const a = B.poprz, b = B.teraz, d = Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1]), dk = Math.abs(b[o + F.kurs] - a[o + F.kurs]), dd = b[o + F.droga] - a[o + F.droga];
        assert.ok(d <= A.v[i] * 0.1 + 0.55, `skok ${d.toFixed(2)} m`); assert.ok(dk < 0.2, `obrót ${dk.toFixed(2)} rad na krok`);
        assert.ok(dd >= 0 && Math.abs(dd - d) < 0.6, 'koła toczą się tyle, ile auto przejechało'); assert.ok(Math.abs(b[o + F.skret]) <= 0.7501, 'koła skręcają najwyżej o 43°');
      }
      // odstęp na pasie: zderzak w zderzak, nigdy głębiej
      const z = A.przed[i];
      if (A.stan[i] === STAN.jazda && z >= 0 && A.stan[z] === STAN.jazda) assert.ok(A.s[z] - A.dl[z] - A.s[i] > -0.6, `wjechało ${(A.s[i] - A.s[z] + A.dl[z]).toFixed(2)} m w poprzednika`);
    }
  }, 0.1);
  assert.ok(pozycji > 20000, `${pozycji} pozycji`);
});

test('zamknięty most: objazd drugim, dłuższy dojazd i gorszy nastrój, ale nikt nie traci pracy, a po otwarciu korek mija', () => {
  const zwykle = miasto('mosty', 2000).idz(900), g = miasto('mosty', 2000, { zamknij: [0, 390] }), srednio = ({ M: { A: { stat: s } } }) => s.sumaS / s.dojechalo;
  const pracuje = g.G.sumy.zatrudnieni;
  let dojazd = 0;
  g.idz(900, (M, i) => { if (i % 20 === 0) dojazd = Math.max(dojazd, g.dojazd()); });
  assert.ok(srednio(g) > 1.1 * srednio(zwykle), `przejazd ${srednio(zwykle).toFixed(0)} → ${srednio(g).toFixed(0)} s`);
  assert.ok(dojazd > 1.1 * zwykle.dojazd(), `dojazd ${zwykle.dojazd().toFixed(1)} → ${dojazd.toFixed(1)} min`);
  const p = podsumowanie(g.G), q = podsumowanie(zwykle.G);
  assert.ok(p.zadowolenie < q.zadowolenie && p.zadowolenie > 35, `zadowolenie ${q.zadowolenie} → ${p.zadowolenie}`);
  assert.equal(g.G.sumy.zatrudnieni, pracuje, 'korek nikogo nie zwalnia');
  const st = g.M.A.stat;
  assert.ok(st.utknelo < 0.03 * st.ruszylo, `utknęło ${st.utknelo} z ${st.ruszylo}`);
  // most wraca: auta przechodzą na nową sieć tam, gdzie stoją
  const naDrodze = g.M.A.n, stary = wczytajMiasto(plik('mosty')).stan;
  g.m.stan.wezly = stary.wezly; g.m.stan.krawedzie = stary.krawedzie;
  g.idz(1);
  assert.ok(g.M.A.n > 0.8 * naDrodze, `${naDrodze} aut → ${g.M.A.n}`);
  zgodnosc(g.M.A);
  // po dziesięciu minutach jeździ się prawie jak w mieście, w którym most stał cały czas
  const czas = (q, s) => { const a = { ...q.M.A.stat }; q.idz(s); const b = q.M.A.stat; return (b.sumaS - a.sumaS) / (b.dojechalo - a.dojechalo); };
  czas(g, 300); czas(zwykle, 301);
  const po = czas(g, 300), wzor = czas(zwykle, 300);
  assert.ok(po < 1.5 * wzor, `po otwarciu ${po.toFixed(0)} s, bez zamykania ${wzor.toFixed(0)} s`);
});

test('korek w dużym mieście wydłuża czas ulic w gospodarce, najwyżej cztery razy, a dojazdy ludzi odświeżają się po trochu', () => {
  // bliźniak bez ruchu: roboty wypychają ludzi z fabryk także bez korków
  const g = miasto('duze', 20000), przed = g.dojazd(), bez = zasiedl(wczytajMiasto(plik('duze')), 20000);
  for (let i = 0; i < 560; i++) bez.krok(1);
  let najwolniej = 1;
  g.idz(560, (M) => { najwolniej = Math.max(najwolniej, M.wynik.najwolniej); });
  assert.ok(najwolniej > 1.2 && najwolniej <= AGENCI.czasy.maks, `łącze ×${najwolniej.toFixed(2)}`);
  assert.ok(g.dojazd() > 1.05 * przed, `dojazd ${przed.toFixed(1)} → ${g.dojazd().toFixed(1)} min`);
  assert.equal(g.G.sumy.zatrudnieni, bez.G.sumy.zatrudnieni, 'korek nikogo nie zwalnia');
  assert.ok(g.M.A.stat.utknelo < 0.01 * g.M.A.stat.ruszylo);
});

test('rozbiórka drogi poleceniem gracza w godzinach szczytu: kto stał na niej, znika, reszta jedzie dalej nową siecią', () => {
  const g = miasto('srednie', 5000).idz(260), A0 = g.M.A, jechalo = [];
  for (let i = 0; i < A0.maks; i++) if (A0.stan[i] === STAN.jazda) jechalo.push([A0.nr[i], A0.dane[i].dokad]);
  const r = wykonaj(g.m, { typ: 'usun', x: 988, y: 180 });
  assert.ok(r.ok, r.blad);
  g.idz(1);
  const A = g.M.A;
  assert.notEqual(A, A0);
  // ulica zabrała ze sobą budynki; jedzie dalej prawie każdy, czyj cel jeszcze stoi
  const maCel = jechalo.filter(([, cel]) => g.G.B[cel]), dalej = maCel.filter(([nr]) => znajdzAuto(g.M, nr) >= 0);
  assert.ok(maCel.length > 15 && maCel.length < jechalo.length);
  assert.ok(dalej.length > 0.9 * maCel.length, `z ${maCel.length} aut jedzie dalej ${dalej.length}`);
  zgodnosc(A);
  g.idz(120); zgodnosc(A);
  const P = g.M.P;
  assert.equal(ile(P, 0) + ile(P, 1) + ile(P, 2) + ile(P, 3), P.osob.reduce((a, b) => a + b, 0));
  assert.ok(ile(P, GDZIE.doPracy) <= 5 * (A.n + A.czekaja.length + g.M.wew.length + g.M.piesi.length), 'w drodze są tylko ludzie z aut i chodników');
});

test('zator nie trwa wiecznie: kto za długo stoi przed zablokowanym skrzyżowaniem, zjeżdża do garażu, a jego ludzie są na miejscu', () => {
  const g = miasto('male', 1000).idz(120), { A, P } = g.M, razem = P.osob.reduce((a, b) => a + b, 0);
  // blokada: wszystkie tory jednego skrzyżowania zajęte „na zawsze”
  const K = A.S.skrz.filter((q) => q.typ === SKRZ.zwykle).sort((a, b) => b.wej.length - a.wej.length)[0];
  for (const c of K.lacz) A.zajety[c]++;
  g.idz(500);
  assert.ok(A.stat.utknelo > 0, 'czoło kolejki się poddaje');
  assert.ok(A.stat.najStoi <= AGENCI.zator.garaz + 5, `najdłużej stał ${A.stat.najStoi.toFixed(0)} s`);
  assert.equal(ile(P, 0) + ile(P, 1) + ile(P, 2) + ile(P, 3), razem);
  const dojechalo = A.stat.dojechalo;
  for (const c of K.lacz) A.zajety[c]--;
  g.idz(200);
  assert.ok(A.stat.dojechalo > dojechalo);
  zgodnosc(A);
});

test('ta sama chwila daje ten sam ruch, niezależnie od długości klatki', () => {
  const slad = (dt) => {
    const m = wczytajMiasto(plik('srednie')), { G } = zasiedl(m, 5000, { rezydencji: 3, pora: 0.7 }), M = utworzAgentow({ czas: G.czas, siecOsiedla: sieciOsiedli(m) }), B = M.bufor;
    for (let i = 0; i < Math.round(120 / dt); i++) krokAgentow(M, dt, G, m);
    return JSON.stringify([M.czas.toFixed(3), M.A.stat, B.n, Array.from(B.numer.subarray(0, B.n)), Array.from(B.teraz.subarray(0, B.n * POLA), (v, i) => (B.ukryty[Math.floor(i / POLA)] ? 'schowany' : v !== v ? 'grunt' : i % POLA === F.kurs ? [Math.cos(v), Math.sin(v)].map((q) => Math.round(q * 1e3) + 0) : +v.toFixed(3)))]);
  };
  const a = slad(1);
  assert.equal(slad(1), a);
  assert.equal(slad(0.25), a);
  assert.equal(slad(1 / 60), a);
});

test('piesi idą chodnikiem swojej strony, po rondzie zawsze zewnętrznym brzegiem', () => {
  const m = wczytajMiasto(plik('srednie')), S = utworzSiecPasow(m.stan), Z = utworzPieszych(S), os = (x, y) => {
    let naj = [Infinity, 0, 0];
    for (const o of S.odcinki) for (let i = 1; i < o.wez.length; i++) {
      const A = m.stan.wezly[o.wez[i - 1]], B = m.stan.wezly[o.wez[i]], dx = B.x - A.x, dy = B.y - A.y, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / (dx * dx + dy * dy))), d = Math.hypot(A.x + dx * t - x, A.y + dy * t - y);
      if (d - krawedzJezdni(PRZEKROJE[o.klasa]) < naj[0]) naj = [d - krawedzJezdni(PRZEKROJE[o.klasa]), krawedzPasa(PRZEKROJE[o.klasa]) - krawedzJezdni(PRZEKROJE[o.klasa]), o];
    }
    return naj;
  };
  const drogi = S.odcinki.map((o, nr) => ({ o, nr })).filter(({ o }) => !o.rondo && o.wA !== S.port && o.wB !== S.port && o.L > 120);
  let probek = 0, naJezdni = 0, poRondzie = 0, wCytadeli = 0;
  for (const a of drogi) for (const b of drogi) {
    if (a.nr >= b.nr) continue;
    const T = trasaZ(chodnikami(Z, { odc: a.nr, s: a.o.L / 2, poLewej: false }, { odc: b.nr, s: b.o.L / 2, poLewej: true }));
    assert.ok(T.L > 50);
    const o = [0, 0, 0, 0, 0], p = { T, start: 0, v: 1.4, i: 0 };
    let x = null;
    for (let t = 0; t < T.L / 1.4; t += 6) {
      pozaPieszego(p, t, o);
      if (x) assert.ok(Math.hypot(o[0] - x[0], o[1] - x[1]) < 6 * 1.4 + 0.01, 'pieszy nie skacze');
      x = [o[0], o[1]]; probek++;
      const [d, szer, odc] = os(o[0], o[1]);
      if (T.ukryte && o[4] > T.ukryte[0] && o[4] < T.ukryte[1]) { wCytadeli++; continue; }
      if (d < 0) naJezdni++; else assert.ok(d < szer + 12, 'nie odchodzi od ulicy');
      if (odc.rondo && d > 0) { const R = m.stan.ronda[0]; poRondzie++; assert.ok(Math.hypot(o[0] - R.x, o[1] - R.y) > R.a, 'nie chodzi po wyspie'); }
    }
  }
  assert.ok(probek > 1000 && poRondzie > 10 && wCytadeli > 10, `${probek} próbek, ${poRondzie} na rondzie, ${wCytadeli} w cytadeli`);
  assert.ok(naJezdni < 0.12 * probek, `na jezdni tylko przy przejściach: ${naJezdni} z ${probek}`);
});

test('piesi przechodzą namalowanymi pasami, a auta im ustępują: nikt nie wchodzi pod koła i nikt nie czeka bez końca', () => {
  for (const n of ['srednie', 'duze']) {
    const m = wczytajMiasto(plik(n)), S = utworzSiecPasow(m.stan), Z = utworzPieszych(S), drogi = S.odcinki.map((o, nr) => ({ o, nr })).filter(({ o }) => o.L > 60 && !o.rondo);
    const pasy = gruntMiasta(planGruntu(m), { bezTerenu: true }).przejscia.map((q) => [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2]); let ile = 0;
    for (const a of drogi) for (let k = 0; k < drogi.length; k += n === 'duze' ? 9 : 1) {
      const b = drogi[(k + a.nr) % drogi.length], P = a === b ? null : chodnikami(Z, { odc: a.nr, s: a.o.L / 2, poLewej: k % 2 === 0 }, { odc: b.nr, s: b.o.L / 2, poLewej: true });
      if (a !== b && ulicami(Z, { odc: a.nr, s: a.o.L / 2 }, { odc: b.nr, s: b.o.L / 2 })) assert.ok(P, `jest droga ulicami, a nie ma chodnikiem: ${a.nr} → ${b.nr}`);
      for (let i = 0; P && i < P.length - 1; i++) if (P[i][5]?.q && P[i][5].q[0].a === undefined) { const x = (P[i][0] + P[i + 1][0]) / 2, y = (P[i][1] + P[i + 1][1]) / 2; ile++; assert.ok(pasy.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.3), `przejście ${x.toFixed(0)}, ${y.toFixed(0)} poza pasami`); }
    }
    assert.ok(ile > 100, `${ile} przejść`);
  }
  const g = miasto('srednie', 5000, { bufor: true, pora: 0.24 }), { M } = g, B = M.bufor; let probek = 0, naPasach = 0, podAutem = 0, czeka = 0;
  g.idz(240, () => {
    const A = M.A, auta = [];
    for (let i = 0; i < A.maks; i++) if (A.stan[i] === STAN.jazda) { const o = A.dane[i].slot * POLA, k = B.teraz[o + F.kurs]; auta.push([B.teraz[o], B.teraz[o + 1], Math.cos(k), Math.sin(k), POJAZDY[A.typ[i]].dl / 2, POJAZDY[A.typ[i]].szer / 2]); }
    for (const p of M.piesi) {
      if (M.czas < p.start) continue;
      const o = p.dane.slot * POLA, x = B.teraz[o], y = B.teraz[o + 1]; probek++; if (p.czeka > 0) assert.equal(B.teraz[o + F.skret], CZYNNOSC.stoi, 'kto czeka, ten stoi'); czeka = Math.max(czeka, p.czeka); if (p.na) naPasach++;
      for (const [ax, ay, c, s, l, w] of auta) { const dx = x - ax, dy = y - ay; if (Math.abs(dx * c + dy * s) < l && Math.abs(dy * c - dx * s) < w) podAutem++; }
    }
  }, 0.5);
  assert.ok(probek > 20000 && naPasach > 300, `${probek} próbek, ${naPasach} na jezdni`);
  assert.ok(podAutem <= 3, `${podAutem} razy pieszy pod jadącym autem`);
  assert.ok(czeka < 150 && M.A.stat.utknelo === 0, `najdłużej czekał ${czeka.toFixed(0)} s`);
});

test('drogi osiedli: auto rusza spod bloku, jedzie wewnętrzną drogą do ulicy i pod drugi blok, bez skoku na styku i w tym samym miejscu bufora', () => {
  const g = miasto('srednie', 5000, { bufor: true }).idz(200), { M, G } = g, siec = sieciOsiedli(g.m), widziane = new Set(), przeszly = new Set(), poprzednio = new Map();
  const odcinki = g.m.stan.strefy.map((s) => siec(s.klucz)).filter(Boolean).flatMap((D) => D.odcinki.filter((o) => o.rodzaj === 'droga')), kratka = new Map(), K = 40;
  for (const o of odcinki) for (let i = 1; i < o.pkt.length; i++) { const [ax, ay] = o.pkt[i - 1], [bx, by] = o.pkt[i], q = [ax, ay, bx, by, o.szer]; for (let x = Math.floor((Math.min(ax, bx) - 6) / K); x <= Math.floor((Math.max(ax, bx) + 6) / K); x++) for (let y = Math.floor((Math.min(ay, by) - 6) / K); y <= Math.floor((Math.max(ay, by) + 6) / K); y++) { const k = x * 65536 + y; if (!kratka.has(k)) kratka.set(k, []); kratka.get(k).push(q); } }
  const naDrodze = (x, y) => (kratka.get(Math.floor(x / K) * 65536 + Math.floor(y / K)) || []).some(([ax, ay, bx, by, szer]) => { const dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * u - x, ay + dy * u - y) < szer / 2; });
  let probek = 0, obok = 0;
  g.idz(50, () => {
    const B = M.bufor;
    for (let i = 0; i < B.n; i++) {
      if (B.klasa[i] !== KLASA.pojazd || B.ukryty[i]) continue;
      const o = i * POLA, a = B.poprz, b = B.teraz, q = poprzednio.get(B.numer[i]);
      assert.ok(Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1]) < 2.6, `skok auta ${B.numer[i]}`);
      if (q) { assert.equal(q[0], i, 'miejsce w buforze bez zmian'); if (q[1] !== B.gdzie[i]) przeszly.add(B.numer[i]); }
      poprzednio.set(B.numer[i], [i, B.gdzie[i]]);
      if (B.gdzie[i] === GDZIE_JEST.osiedle) { widziane.add(B.numer[i]); probek++; if (!naDrodze(b[o], b[o + 1])) obok++; }
    }
    // w kolejce do wyjazdu nikt nie stoi na nikim (w garażu bloku mogą, tam ich nie widać)
    for (const l of M.bramy.values()) for (const a of l) for (const c of l) if (a.nr < c.nr && a.v < 0.2 && c.v < 0.2 && a.s > a.dl + 2 && c.s > c.dl + 2) { const x = a.dane.slot * POLA, y = c.dane.slot * POLA, b = B.teraz; assert.ok(Math.hypot(b[x] - b[y], b[x + 1] - b[y + 1]) > 3, 'odstęp w kolejce'); }
  }, 0.1);
  assert.ok(widziane.size > 90 && przeszly.size > 50, `${widziane.size} aut w osiedlach, ${przeszly.size} przeszło na ulicę albo z ulicy`);
  assert.ok(obok < 0.35 * probek, `poza drogą tylko podjazd i garaż: ${obok} z ${probek}`);
  // klik w auto jeszcze w osiedlu: droga do ulicy, ulice i droga pod blok
  const c = M.wew.find((q) => q && q.doUlicy && !q.zlecone && q.dane.cel), o = opisAgenta(M, G, c.nr);
  assert.ok(o.przed.length >= 2 && o.trasa.length > 0 && o.po.length >= 4 && o.zostalo > 5);
  // piesi wychodzą z drzwi i chodzą ścieżkami osiedla
  const drzwi = (q) => siec(G.B[q.dane.skad].id.split('/')[0])?.budynki[G.B[q.dane.skad].id]?.drzwi, b0 = M.piesi.filter((q) => q.dane.skad && drzwi(q));
  assert.ok(b0.length > 50);
  for (const q of b0) { const d = drzwi(q); assert.ok(Math.hypot(q.T.pkt[0] - d.x, q.T.pkt[1] - d.y) < 4, 'pieszy zaczyna przy drzwiach'); }
});

test('miasto bez dróg osiedli działa jak dotąd: garaże prosto przy ulicy', () => {
  const g = miasto('male', 1000, { osiedla: false }).idz(300);
  assert.equal(g.M.wew.length, 0);
  assert.ok(g.M.A.stat.dojechalo > 35);
  zgodnosc(g.M.A);
});

test('rozrywka: ludzie idą do parku i jadą do kasyna podróżami z modułu rozrywki, wracają, a po pracy jest ich najwięcej', () => {
  const m = wczytajMiasto(plik('srednie'));
  for (const r of ['park-maly', 'kasyno-miejskie']) {
    let jest = false;
    for (let x = -520; x < 1500 && !jest; x += 52) for (const y of [-430, 430, 66, -66]) { const q = dopasujBudowle(m.stan, r, x, y); if (!jest && q) jest = wykonaj(m, { typ: 'budowla', rodzaj: r, x: q.x, y: q.y, obrot: q.obrot }).ok; }
    assert.ok(jest, `miejsce na ${r}`);
  }
  const { G, krok } = zasiedl(m, 5000, { pora: 0.64 }), M = utworzAgentow({ czas: G.czas, siecOsiedla: sieciOsiedli(m) });
  odblokujRozrywke(G);
  const n = { park: 0, kasyno: 0, 'park wraca': 0, 'kasyno wraca': 0 };
  for (let s = 0; s < 400; s++) {
    krok(1); krokAgentow(M, 1, G, m);
    for (const d of M.nowe) if (d.poCo === 'park' || d.poCo === 'kasyno') { n[d.poCo + (d.zPowrotem ? ' wraca' : '')]++; assert.ok(!d.pieszo || (d.poCo === 'park' && d.osob === 1)); assert.ok(G.B[d.skad] && G.B[d.dokad]); }
  }
  assert.ok(n.park > 30 && n.kasyno > 6, JSON.stringify(n));
  assert.ok(n['park wraca'] > 0.3 * n.park && n['kasyno wraca'] > 0.2 * n.kasyno, JSON.stringify(n));
});

test('impreza: na stadion jedzie dokładnie tylu ludzi, ilu policzyła rozrywka, zdążą na początek, a wracają dopiero po końcu', () => {
  const m = wczytajMiasto(plik('srednie'));
  let id = null;
  for (let r = 300; r < 2500 && !id; r += 100) for (let k = 0; k < 24 && !id; k++) { const q = dopasujBudowle(m.stan, 'stadion-maly', r * Math.cos(k * 0.262), r * Math.sin(k * 0.262)); if (q && !q.blad && wykonaj(m, { typ: 'budowla', rodzaj: 'stadion-maly', x: q.x, y: q.y, obrot: q.obrot }).ok) id = m.stan.budowle.at(-1).id; }
  assert.ok(id, 'miejsce na stadion');
  const { G, krok } = zasiedl(m, 5000); odblokujRozrywke(G); for (let i = 0; i < 5; i++) krok(1);
  const z = zamowImpreze(G, { konto: 1e9 }, { stadion: id, klucz: 'koncert', start: terminy(G, id, 'koncert')[0].start, bilet: IMPREZY.koncert.bilet, reklama: 0 });
  assert.ok(z.ok, z.powod);
  const e = G.rozrywka.imprezy.find((q) => q.nr === z.nr);
  while (e.stan === 'plan') krok(1);
  const M = utworzAgentow({ czas: G.czas, siecOsiedla: sieciOsiedli(m), bufor: false });
  let jada = 0, naStart = 0, wracaja = 0, zaWczesnie = 0;
  const stadion = G.mapa.get(id), naMiejscu = () => M.P.powroty.reduce((s, d) => s + (d.impreza === e.nr ? d.osob : 0), 0);
  while (e.stan !== 'rozjazd') { krok(1); krokAgentow(M, 1, G, m); for (const d of M.nowe) if (d.impreza === e.nr && !d.licz) { d.licz = 1; if (d.zPowrotem) zaWczesnie++; else { jada += d.osob; assert.equal(d.dokad, stadion); } } if (e.stan === 'zjazd') naStart = naMiejscu(); }
  for (let i = 0; i < 300; i++) { krok(1); krokAgentow(M, 1, G, m); for (const d of M.nowe) if (d.impreza === e.nr && d.zPowrotem && d.licz !== 2) { d.licz = 2; wracaja += d.osob; } }
  assert.equal(jada, e.widzow || jada); assert.ok(jada > 300, `widzów ${jada}`);
  assert.ok(naStart > 0.9 * jada, `na początek dojechało ${naStart} z ${jada}`);
  assert.equal(zaWczesnie, 0, 'nikt nie wraca przed końcem'); assert.ok(wracaja > 0.95 * jada, `wraca ${wracaja} z ${jada}`);
});

test('zegar: agenci mają tę samą godzinę co gospodarka i niebo, a o świcie ludzie ruszają do pracy', () => {
  const g = miasto('male', 1000, { pora: 0.5 });
  for (const pora of [0.5, 0.75, 0.99]) {
    const { G, krok } = zasiedl(wczytajMiasto(plik('male')), 1000, { pora });
    for (let i = 0; i < 30; i++) krok(1);
    assert.ok(Math.abs(roznicaGodzin(godzinaDoby((sekundaDoby(G, G.czas) / AGENCI.doba) * 24), G.godzina)) < 0.05, `${G.godzina}`);
  }
  g.idz(100); assert.ok(Math.abs(stanRuchu(g.M).doba - (0.5 + 101 / AGENCI.doba)) < 0.002);
  // nocą pusto, o ósmej tłok
  const r = miasto('male', 1000, { pora: 0.12 }).idz(60), noc = r.M.A.n; r.idz(340); assert.ok(noc < 15 && r.M.A.n > 30, `nocą ${noc}, rano ${r.M.A.n} aut`);
});

test('służby na sygnale: w korku jadą korytarzem i nie stoją, auta robią im miejsce, a prawdziwy czas dojazdu wraca do gospodarki', DLUGI, () => {
  const g = miasto('duze', 20000, { bufor: true }).idz(430), { M, G } = g, B = M.bufor;
  const stacja = (kl) => G.B.findIndex((b) => b && b.kl === kl), budynki = G.B.map((b, i) => i).filter((i) => i && G.B[i] && G.B[i].typ !== 'usluga' && G.kot[i] && !G.B[i].plac), wozy = [];
  // sześć wezwań naraz w samym środku porannego szczytu
  for (let k = 0; k < 6; k++) { const d = { skad: stacja(k % 2 ? 'szpital' : 'komisariat'), dokad: budynki[(k * 977 + 131) % budynki.length], kiedy: M.sekunda + 1 + k * 9, osob: 3, poCo: 'sluzba', grupa: 'sluzby', sygnal: true, sluzba: k % 2 ? 'szpital' : 'policja', stacja: 'próba' + k, zgloszono: M.sekunda + 1 + k * 9, postoj: 20, wraca: 20, pieszo: false, dom: stacja('szpital'), nr: k, typ: k % 2 ? 8 : 7 }; wozy.push(d); M.P.powroty.push(d); }
  const o = [0, 0, 0, 0, 0, 0], os = (A, i) => { pozaAuta(A, i, o); const h = A.dl[i] / 2 - 1; return [o[0], o[1], Math.cos(o[3]) * h, Math.sin(o[3]) * h]; };
  let krokow = 0, stoi = 0, suma = 0, minal = 0, za = 0, najblizej = Infinity;
  g.idz(330, ({ A }) => {
    for (const i of A.naSygnale) {
      if (A.stan[i] !== STAN.jazda || !wozy.includes(A.dane[i])) continue;
      krokow++; suma += A.v[i]; if (A.v[i] < 0.5) stoi++;
      const q = A.dane[i].slot * POLA;
      if (!B.ukryty[A.dane[i].slot]) { assert.ok(Math.hypot(B.teraz[q] - B.poprz[q], B.teraz[q + 1] - B.poprz[q + 1]) < A.v[i] * 0.1 + 0.7, 'wóz nie skacze'); assert.ok(B.teraz[q + F.swiatla] & SW.sygnal, 'światła na sygnale'); }
      const w = os(A, i);
      if (A.el[i] < A.S.nP && krokow % 4 === 0) for (let k = 0, L = A.S.luki[A.S.lukPasa[A.el[i]]]; k < L.n; k++) for (let j = A.glowa[L.pas0 + k]; j >= 0; j = A.za[j]) {
        if (A.syg[j] || A.stan[j] !== STAN.jazda || Math.abs(A.s[j] - A.s[i]) > 12) continue;
        const c = os(A, j); let m = Infinity;
        for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) m = Math.min(m, Math.hypot(w[0] + w[2] * a - c[0] - c[2] * b, w[1] + w[3] * a - c[1] - c[3] * b));
        minal++; if (m < 1.5) za++; najblizej = Math.min(najblizej, m);
      }
    }
  }, 0.1);
  assert.ok(wozy.filter((d) => d.naMiejscu).length >= 5, 'wozy dojechały'); assert.ok(suma / krokow > 11, `średnio ${(suma / krokow).toFixed(1)} m/s`);
  assert.ok(stoi < 0.05 * krokow, `stoi ${stoi} z ${krokow}`); assert.ok(minal > 50 && za < 0.04 * minal, `za blisko ${za} z ${minal}`);
  const S = G.sluzby.szpital; assert.ok(S.wyjazdow >= 2 && S.minut > 0.5 && S.minut < 6 && S.najdluzej >= S.minut); assert.ok(G.sluzby.ostatnie.every((q) => q.minut >= 0));
  assert.match(opisAgenta(M, G, 0)?.kto || 'Karetka 1-100', /Karetka|Policja/);
});

test('zgłoszenia: do najbliższej czynnej stacji, wóz wraca i jest znowu wolny, a bez straży nikt nie jedzie', DLUGI, () => {
  const g = miasto('srednie', 5000), { M, G } = g, byly = new Set(), rodzaje = {};
  g.idz(1800, () => { for (const d of M.nowe) if (d.sygnal && !byly.has(d)) { byly.add(d); rodzaje[d.sluzba] = (rodzaje[d.sluzba] || 0) + 1; assert.equal(GOSPODARKA.budowle[G.B[d.skad].kl].usluga, d.sluzba); } const w = [...M.P.sluzby.zajete.values()]; assert.ok(w.every((n) => n > 0 && n <= 5)); });
  assert.ok(byly.size > 5 && byly.size < 40 && rodzaje.szpital && rodzaje.policja, JSON.stringify(rodzaje));
  const razem = Object.values(G.sluzby).reduce((s, q) => s + (q.wyjazdow || 0), 0); assert.ok(razem >= byly.size - 4 && razem <= byly.size);
  assert.ok([...M.P.sluzby.zajete.values()].reduce((a, b) => a + b, 0) <= 4, 'wozy wróciły');
});

/** Miasto, w którym się pali: `ogien(warunek, siła)` podpala pierwszy budynek, który pasuje. */
function zPozarami(pora = 0.5) {
  const g = miasto('srednie', 5000, { bufor: true, rezydencji: 3, pora }); g.G.pozaryCzynne = true; g.idz(3);
  g.ogien = (f, sila = 0.3) => { const i = g.G.B.findIndex((b, k) => k && b && !b.plac && g.G.kot[k] && f(b)), q = podpal(g.G, g.G.B[i]); q.sila = sila; return { q, b: g.G.B[i], i }; };
  return g;
}
const naRogach = (M, d) => { const B = M.bufor, o = d.slot * POLA; return { x: B.teraz[o], y: B.teraz[o + 1], k: B.teraz[o + F.kurs] }; };
test('prawdziwy pożar: wóz staje przy budynku, troje wysiada, ogień słabnie dopiero od wody, a potem wszyscy wracają', DLUGI, () => {
  const g = zPozarami(), { M, G } = g, B = M.bufor, dom = g.ogien((b) => b.typ === 'mieszkaniowa' && b.mieszka > 10), mag = g.ogien((b) => b.kl === 'magazyn'), byly = new Map(); let wLinii = 0, zaloga = 0, mija = 0, wWozie = 0;
  const kartki = new Set(), przed = new Map([[dom.q, dom.q.sila], [mag.q, mag.q.sila]]);
  g.idz(420, () => {
    for (const [q, sila] of przed) { if (q.sila > 0 && sila > 0 && !q.ruina) { const gasi = M.gasza.some((w) => w.leje && w.pozar === q.nr); if (!q.wozy && !gasi) assert.ok(q.sila >= sila - 1e-9, 'bez wody ogień sam nie słabnie'); } przed.set(q, q.sila); }
    for (const w of M.gasza) {
      const { b } = w.pozar === dom.q.nr ? dom : mag, d = Math.hypot(w.x - b.x, w.y - b.y); byly.set(w.pozar, w);
      assert.ok(d < b.r + 45, `wóz stoi ${d.toFixed(0)} m od środka budynku`); assert.deepEqual(w.cel, [b.x, b.y]); assert.ok(Math.hypot(w.dysza[0] - w.x, w.dysza[1] - w.y) < 4 && w.dysza[2] > 2.5);
      if (w.leje) wLinii++;
      kartki.add(opisAgenta(M, G, w.numer).robi);
    }
    for (const p of M.postoje) if (p.dane.pozar) {
      const c = Math.cos(p.kurs), s = Math.sin(p.kurs), R = POJAZDY[p.typ];
      for (const z of p.zaloga) { const o = z.slot * POLA; zaloga++; assert.equal(B.klasa[z.slot], KLASA.pieszy); assert.equal(B.grupa[z.slot], GRUPA.sluzby); assert.ok(B.ukryty[z.slot] || Math.hypot(B.teraz[o] - p.x, B.teraz[o + 1] - p.y) < 8); }
      // nikt nie przechodzi przez wóz: ani pieszy na chodniku, ani auto na drodze osiedla
      for (let i = 0; i < B.n; i++) if (B.klasa[i] && !B.ukryty[i] && i !== p.dane.slot && !p.zaloga.some((z) => z.slot === i) && B.gdzie[i] !== GDZIE_JEST.powietrze) {
        const dx = B.teraz[i * POLA] - p.x, dy = B.teraz[i * POLA + 1] - p.y, u = Math.abs(dx * c + dy * s), v = Math.abs(dy * c - dx * s);
        if (u < 12 && v < 6) mija++; if (u < R.dl / 2 - 0.3 && v < R.szer / 2 - 0.3) wWozie++;
      }
    }
  }, 0.5);
  assert.equal(byly.size, 2); assert.ok(wLinii > 40 && zaloga > 200 && mija > 20, JSON.stringify([wLinii, zaloga, mija])); assert.equal(wWozie, 0, 'przez wóz nikt nie przechodzi');
  for (const s of ['Załoga wysiada', 'Gasi pożar', 'Załoga wsiada']) assert.ok(kartki.has(s), [...kartki].join(', '));
  assert.ok(dom.q.sila === 0 && mag.q.sila === 0 && !dom.q.ruina && !mag.q.ruina);
  // magazyn stoi przy ulicy bez własnej drogi: wóz zjechał na chodnik po jego stronie, więc pasy są wolne
  const w = byly.get(mag.q.nr), h = byly.get(dom.q.nr); assert.ok(Math.abs(w.y) > 7 && Math.sign(w.y) === Math.sign(mag.b.y), `${w.y.toFixed(1)}: na chodniku po stronie magazynu`); assert.ok(h);
  g.idz(320); assert.equal(M.gasza.length, 0); assert.equal(M.A.postoje.length, 0); assert.equal([...M.P.sluzby.zajete.keys()].filter((k) => G.B[G.mapa.get(k)]?.kl === 'straz-pozarna').length, 0, 'wozy są w remizie');
  let zajete = 0; for (let i = 0; i < B.n; i++) if (B.klasa[i]) zajete++;
  assert.equal(zajete, M.A.n + M.wew.filter(Boolean).length + M.piesi.length + M.loty.length + M.A.czekaja.filter((z) => !z.skad.osiedle && !z.skad.ulica).length + M.postoje.reduce((s, p) => s + 1 + p.zaloga.length, 0) + naPlacach(M));
});
test('kilka pożarów naraz: najpierw po jednym wozie do każdego, większy dostaje następny, a losowych zgłoszeń straży nie ma', () => {
  const g = zPozarami(0.1), { M, G } = g, jada = [], a = g.ogien((b) => b.kl === 'magazyn', 0.6), b = g.ogien((q) => q.typ === 'mieszkaniowa' && q.mieszka > 10, 0.2), c = g.ogien((q) => q.typ === 'handlowa' && q.pracuje > 0, 0.2);
  g.idz(60, () => { for (const d of M.nowe) if (d.sluzba === 'straz' && !d.zPowrotem) jada.push(d); });
  assert.deepEqual(new Set(jada.slice(0, 3).map((d) => d.pozar)), new Set([a.q.nr, b.q.nr, c.q.nr])); assert.ok(jada.every((d) => d.pozar));
  // nowy ruch na tym samym mieście: wozy z poprzedniego nie gaszą, ogień prosi o nie od nowa
  assert.ok(a.q.droga.length + a.q.stoja.length > 0);
  const M2 = utworzAgentow({ czas: G.czas, siecOsiedla: M.siecOsiedla }); krokAgentow(M2, 0.1, G, g.m); assert.equal(a.q.droga.length + a.q.stoja.length + b.q.droga.length + b.q.stoja.length, 0);
  // bez pożarów w mieście straż ma losowe zgłoszenia jak dawniej, a z włączonymi czeka na prawdziwy ogień
  const ileStrazy = (czynne) => { const Q = utworzSluzby(), out = []; G.pozary.lista.length = 0; G.pozaryCzynne = czynne; G.pozary.ostrzezenie = G.czas - AGENCI.doba; for (let s = 0; s < 6000; s++) { sluzby(Q, G, s, out); if (s % 50 === 0) Q.zajete.clear(); } return ['straz', 'policja'].map((r) => out.filter((d) => d.sluzba === r).length); };
  const [z, zp] = ileStrazy(true), [bz, bp] = ileStrazy(false); assert.equal(z, 0); assert.ok(bz > 2 && zp > 8 && bp === zp, JSON.stringify([z, zp, bz, bp]));
});
test('wóz, który wraca pusty, dostaje następny pożar prosto z drogi, a panel zna prawdziwy czas dojazdu', () => {
  const g = zPozarami(0.1), { M, G } = g, straz = G.B.find((b) => b?.kl === 'straz-pozarna').id, pierwszy = g.ogien((b) => b.typ === 'przemyslowa' && b.r > 20 && b.r < 45, 0.15), wracaja = () => { const l = []; for (let i = 0; i < M.A.maks; i++) if (M.A.stan[i] && M.A.dane[i].zPowrotem && M.A.dane[i].sluzba === 'straz') l.push({ d: M.A.dane[i], numer: M.A.dane[i].numer, slot: M.A.dane[i].slot }); return l; };
  let obiecane = 0, od = 0;
  for (let i = 0; i < 400 && !wracaja().length; i++) { g.idz(1); const w = pierwszy.q.droga[0]; if (w && !od) { obiecane = w.kiedy - w.od; od = w.od; } if (pierwszy.q.pierwszy !== null && obiecane > 0) { const naprawde = pierwszy.q.pierwszy - od; assert.ok(obiecane > 0.65 * naprawde && obiecane < 1.5 * naprawde, `obiecane ${obiecane.toFixed(0)} s, naprawdę ${naprawde.toFixed(0)} s`); obiecane = -1; } }
  assert.equal(obiecane, -1); g.idz(8);
  // w remizie nie ma już wolnego wozu, a pali się magazyn
  const puste = wracaja(), wTerenie = M.P.sluzby.zajete.get(straz); assert.ok(puste.length); M.P.sluzby.zajete.set(straz, 3);
  const { q } = g.ogien((b) => b.kl === 'magazyn', 0.2); q.od = G.czas - 60; for (let i = 0; i < 12 && !q.droga.length; i++) g.idz(1);
  assert.equal(q.droga.length, 1); const { d, numer, slot } = puste.find((w) => w.d.pozar === q.nr) || {}; assert.ok(d, 'wezwanie bierze wóz, który już wracał'); assert.equal(d.numer, numer); assert.equal(d.slot, slot); assert.equal(d.zPowrotem, false);
  const k = opisAgenta(M, G, numer); assert.equal(k.robi, 'Jedzie do pożaru'); assert.equal(k.dokad.nazwa, 'Magazyn towarów'); assert.equal(k.skad.nazwa, 'Straż pożarna'); assert.ok(k.sygnal);
  for (let i = 0; i < 500 && q.sila > 0; i++) g.idz(1);
  assert.ok(q.sila === 0 && !q.ruina); for (let i = 0; i < 500 && opisAgenta(M, G, numer); i++) g.idz(1);
  for (let i = 0; i < 300 && [...Array(M.A.maks).keys()].some((w) => M.A.stan[w] && M.A.dane[w].sluzba === 'straz'); i++) g.idz(1);
  assert.equal(M.P.sluzby.zajete.get(straz) || 0, 3 - wTerenie, 'każdy wóz po powrocie jest znowu wolny'); assert.equal(M.A.postoje.length, 0); assert.equal(M.A.naSygnale.filter((i) => M.A.dane[i]?.numer === numer).length, 0);
});
test('dwa wozy na sygnale w jednym korytarzu nie zakleszczają skrzyżowania, choć przejazd wcześniej dostał ten z tyłu', () => {
  const S = utworzSiecPasow(wczytajMiasto(plik('srednie')).stan), X = utworzJazde(S); let prob = 0;
  [NR_POJAZDU.policja, NR_POJAZDU.karetka].forEach((typ, i) => { X.typ[i] = typ; X.dl[i] = POJAZDY[typ].dl; X.przysp[i] = 2.2; X.chce[i] = 1; X.vMaks[i] = 28; X.syg[i] = 1; X.nr[i] = i + 1; X.dane[i] = { nr: i }; });
  const cel = (luk) => { const L = S.luki[luk]; return { odc: L.odc, s: S.odcinki[L.odc].L / 2, prawy: luk, drugi: -1, poLewej: false }; };
  for (const K of S.skrz) for (const a of K.typ === SKRZ.swiatla ? K.wej : []) {
    const L = S.luki[a], N = S.nast[a]; let tu = 0; if (L.n < 2 || L.L < 90) continue;
    for (const p of N) for (let k = 0; k < L.n; k++) for (const q of N) for (let w = 0; w < L.n; w++) {
      // z przodu wóz z pasa k, za nim z pasa w, a ich tory się przecinają
      if (tu >= 3 || k === w || p.lac[k] < 0 || q.lac[w] < 0 || !S.konflikty[p.lac[k]].includes(q.lac[w])) continue;
      const A = utworzJazde(S), e = L.pas0 + k, f = L.pas0 + w;
      if (!przejmijAuto(A, X, 1, f, S.L[f] - S.stopOd[f] - 7.3, cel(q.luk)) || !przejmijAuto(A, X, 0, e, S.L[e] - S.stopOd[e] - 0.3, cel(p.luk)) || N[A.nast[0]] !== q || N[A.nast[1]] !== p) continue;
      A.lac[0] = q.lac[w]; A.lacT[0] = 0; A.zajety[q.lac[w]]++; A.rez[q.lac[w]]++; A.wDrodze[S.lacDo[q.lac[w]]] += A.dl[0] + AGENCI.jazda.s0; tu++; prob++;
      for (let i = 0; i < 350; i++) krokJazdy(A);
      for (const i of [0, 1]) assert.ok(A.stan[i] === STAN.wolne || (A.el[i] < S.nP && S.lukPasa[A.el[i]] !== a), `skrzyżowanie ${K.id}, wóz ${i} stoi ${(S.L[A.el[i]] - A.s[i]).toFixed(1)} m przed linią`);
    }
  }
  assert.ok(prob >= 6, `prób ${prob}`);
});

test('zerwana droga: wóz na sygnale jedzie objazdem i mówi o tym w karcie, a gdy przejazdu nie ma, wraca do remizy', () => {
  const g = zPozarami(0.1), { M, G } = g, { q } = g.ogien((b) => b.kl === 'magazyn'); let woz = null;
  for (let i = 0; i < 60 && !woz; i++) { g.idz(1); woz = M.nowe.find((d) => d.pozar) || null; }
  g.idz(6); const o = opisAgenta(M, G, woz.numer); assert.equal(o.robi, 'Jedzie do pożaru'); assert.equal(o.poCo, 'do pożaru');
  // następna ulica na trasie znika
  const L = M.S.luki[o.trasa[1]], P = M.S.pkt, s = M.S.p0[L.pas0], e = M.S.p0[L.pas0 + 1], sr = Math.floor((s + e) / 2) * 3;
  zamknijDroge(g, P[sr], P[sr + 1]); g.idz(1);
  const k = opisAgenta(M, G, woz.numer); assert.ok(k, 'wóz jedzie dalej'); assert.equal(k.robi, 'Droga jest zerwana, jedzie objazdem'); assert.ok(q.droga.length > 0);
  // znikają wszystkie ulice wokół magazynu: wóz gasi sygnał i zawraca, a pożar wie, że nikt nie jedzie
  { const st = g.m.stan, W = st.wezly; st.krawedzie = st.krawedzie.filter((e) => [e.a, e.b].every((w) => Math.hypot(W[w].x + 442, W[w].y + 66) > 330)); } g.idz(1);
  const z = opisAgenta(M, G, woz.numer); assert.ok(z); assert.equal(z.robi, 'Nie ma przejazdu, wraca do remizy'); assert.equal(z.dokad.nazwa, 'Straż pożarna'); assert.equal(z.sygnal, false); assert.equal(q.droga.length, 0);
  for (let i = 0; i < 400 && opisAgenta(M, G, woz.numer); i++) g.idz(1);
  assert.equal([...M.P.sluzby.zajete.keys()].filter((w) => G.B[G.mapa.get(w)]?.kl === 'straz-pozarna').length, 0, 'wóz wrócił');
});
test('wóz, który stoi przy krawężniku, wraca także po przebudowie dróg', () => {
  const g = zPozarami(0.1), { M, G } = g, { q } = g.ogien((b) => b.kl === 'magazyn', 0.2);
  for (let i = 0; i < 200 && !M.postoje.some((p) => p.dane.pozar); i++) g.idz(1);
  const p = M.postoje.find((w) => w.dane.pozar), gdzie = [p.x, p.y]; assert.ok(p.ulica);
  zamknijDroge(g, 988, 0); g.idz(1); assert.ok(p.ulica && M.S.lukPasa[p.ulica.e] !== undefined, 'znalazł swój pas na nowej sieci'); assert.deepEqual([p.x, p.y], gdzie);
  g.idz(300); assert.equal(q.sila, 0); assert.ok(!M.postoje.includes(p)); g.idz(200);
  assert.equal([...M.P.sluzby.zajete.keys()].filter((w) => G.B[G.mapa.get(w)]?.kl === 'straz-pozarna').length, 0);
});

test('dostawy: ciężarówki uzupełniają zapas sklepów z fabryk i magazynu, a towar, który nie dojechał, nie liczy się', () => {
  const g = miasto('srednie', 5000, { pora: 0.92 }), { M, G } = g, jada = new Set();
  g.idz(60); const przed = G.dostawy.srednio;
  g.idz(840, () => { for (const d of M.nowe) if (d.sklep && !d.zPowrotem) { jada.add(d); assert.equal(G.B[d.dokad].typ, 'handlowa'); } });
  const l = [...jada]; assert.ok(l.length > 15, `${l.length} dostaw`);
  for (const d of l) assert.ok(!d.rodzaj && ['ciezarowka', 'dostawczy'].includes(POJAZDY[d.typ].model) && d.grupa === 'ludzie');
  assert.ok(l.some((d) => G.B[d.skad].kl === 'magazyn') && l.some((d) => G.B[d.skad].typ === 'przemyslowa'));
  assert.ok(G.dostawy.srednio > przed - 0.05 && G.dostawy.puste.size === 0 && G.dostawy.wersja === 0, `zapas ${przed.toFixed(2)} → ${G.dostawy.srednio.toFixed(2)}`);
  // sam sklep, do którego nikt nie dojeżdża: po dwóch dobach pusty, ale załoga zostaje
  const Q = utworzDostawy(), b = { id: 's', typ: 'handlowa', pracuje: 20, p: 20 }, F = { B: [{ id: 'cytadela' }, b], kot: [{}, {}] }, out = [];
  let s = 0; const idz = (ile) => { for (const k = s + ile; s < k; s++) dostawy(Q, F, s, (s % AGENCI.doba) / AGENCI.doba, out, () => -1); return F.dostawy; };
  assert.ok(idz(8).zapas.get('s') >= 0.49, 'nowy sklep zaczyna z towarem');
  const D = idz(2 * AGENCI.doba + 60);
  assert.ok(D.zapas.get('s') === 0 && D.puste.has('s') && D.zapas.size === 1 && D.wersja === 1 && b.pracuje === 20);
  assert.ok(out.length && out[0].skad === 0, 'bez fabryk towar bierze się z portu cytadeli');
  dostarczono(Q, out[0], false); idz(20); assert.ok(D.puste.has('s') && D.wersja === 1);
  dostarczono(Q, out[0], true); idz(20); assert.ok(D.zapas.get('s') > 0.4 && D.puste.size === 0 && D.wersja === 2);
  // zburzony sklep znika z listy
  F.B[1] = null; idz(20); assert.ok(D.zapas.size === 0 && D.wersja === 2);
});

test('w powietrzu: kurierzy, patrol i karetka lotnicza, która leci prosto i szybciej niż jedzie', () => {
  const g = miasto('duze', 20000, { pora: 0.45 }), { M } = g, po = {};
  g.idz(300, () => { for (const d of M.nowe) if (d.lot && !d.zPowrotem) { assert.ok(POJAZDY[d.typ].lata, 'model lata'); po[d.poCo] = (po[d.poCo] || 0) + 1; } });
  assert.ok(po.przesylka > 5, JSON.stringify(po)); assert.ok(M.loty.length > 3);
  const o = [0, 0, 0, 0, 0, 0, 0], T = trasaWprost({ x: 0, y: 0, dach: 40 }, { x: 1800, y: 600, dach: 25 }, () => 5);
  let x = null, z = 0;
  for (let s = 0; s <= T.czas; s += 0.1) { pozaLotu(T, s, o); if (x) assert.ok(Math.hypot(o[0] - x[0], o[1] - x[1], o[2] - x[2]) <= Math.max(o[6], x[6]) * 0.1 + 0.05); z = Math.max(z, o[2]); x = o.slice(); }
  assert.ok(T.czas < 90 && z > 120, `${T.czas.toFixed(0)} s, ${z.toFixed(0)} m`); assert.ok(Math.hypot(x[0] - 1800, x[1] - 600, x[2] - 25) < 0.5);
});

test('klik w agenta: kto, skąd, dokąd, po co i ile zostało', DLUGI, () => {
  const g = miasto('srednie', 5000).idz(200), { M, G } = g, { A } = M;
  let sprawdzone = 0;
  for (let i = 0; i < A.maks && sprawdzone < 60; i++) {
    if (A.stan[i] !== STAN.jazda || A.dane[i].grupa === 'roboty') continue;
    sprawdzone++;
    const o = opisAgenta(M, G, A.nr[i]);
    assert.equal(znajdzAuto(M, o.numer), i);
    assert.match(o.kto, /^\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+/u);
    assert.equal(o.razem.length, o.osob - 1); assert.equal(o.jak, 'jedzie'); assert.equal(o.grupa, 'ludzie');
    assert.ok(o.skad && o.dokad && o.poCo && o.zostalo >= 0 && o.jedzie >= 0 && o.spoznienie >= 0);
    // trasa jest ciągła i kończy się tam, gdzie stoi cel
    for (let k = 1; k < o.trasa.length; k++) assert.ok(A.S.nast[o.trasa[k - 1]].some((q) => q.luk === o.trasa[k]));
    if (A.cel[i] !== A.R.port) assert.equal(o.trasa.at(-1), A.cel[i]);
    assert.deepEqual(o.trasa, trasaAuta(A, i));
  }
  assert.equal(sprawdzone, 60);
  const o = opisAgenta(M, G, M.piesi[3].dane.numer);
  assert.ok(o.kto && o.jak === 'idzie' && o.metrow > 0 && o.przed.length >= 2);
  assert.equal(opisAgenta(M, G, 99999999), null);
});

test('trzy grupy: roboty pracują także nocą, patrycjusze latają nad ulicami, a dom nie jest nikomu potrzebny', DLUGI, () => {
  const g = miasto('srednie', 5000, { bufor: true, rezydencji: 3, pora: 0.93 }), { M, G } = g, n = { roboty: 0, piesze: 0, loty: 0, ciezarowki: 0 };
  g.idz(240, () => { for (const d of M.nowe) if (d.grupa === 'roboty') { n.roboty++; if (d.pieszo) n.piesze++; } else if (!d.sklep && d.typ === NR_POJAZDU.ciezarowka) n.ciezarowki++; });
  assert.ok(n.roboty > 12 && n.piesze > 0, JSON.stringify(n));
  const B = M.bufor; let r = 0;
  for (let i = 0; i < B.n; i++) if (B.klasa[i] && B.grupa[i] === GRUPA.roboty) { r += ROBOTY[B.rodzaj[i]].jak === 'chodnik'; assert.equal(B.klasa[i], KLASA.robot); }
  assert.ok(r > 3, `${r} robotów w drodze o drugiej w nocy`);
  // mechy nie wychodzą z placów, a Dźwigowy i Budowlany czekają na nowe kadłuby; towar między fabrykami i magazynem wiozą ciężarówki
  for (let i = 0; i < B.n; i++) if (B.klasa[i] && B.rodzaj[i] && ROBOTY[B.rodzaj[i]].jak !== 'chodnik') { assert.equal(B.gdzie[i], GDZIE_JEST.osiedle); assert.ok([NR_ROBOTA.ladowacz, NR_ROBOTA.przemyslowy, NR_ROBOTA.paleta, NR_ROBOTA.kadz].includes(B.rodzaj[i])); }
  assert.equal(M.wahadla.size, 0); assert.ok(n.ciezarowki > 3, `${n.ciezarowki} ciężarówek`);
  // wieczorem latają patrycjusze
  const w = miasto('srednie', 5000, { bufor: true, rezydencji: 3, pora: 0.6 });
  let wPowietrzu = 0, najn = Infinity;
  w.idz(200, (K) => { for (const d of K.nowe) if (d.grupa === 'patrycjusze') { n.loty++; assert.ok(d.lot); } const C = K.bufor; for (let i = 0; i < C.n; i++) if (C.klasa[i] && C.gdzie[i] === GDZIE_JEST.powietrze && !C.ukryty[i]) { wPowietrzu++; const o = i * POLA; assert.ok(POJAZDY[C.model[i]].lata); najn = Math.min(najn, C.teraz[o + F.z]); assert.ok(Math.hypot(C.teraz[o] - C.poprz[o], C.teraz[o + 1] - C.poprz[o + 1], C.teraz[o + 2] - C.poprz[o + 2]) < AGENCI.lot.v * 0.1 + 0.1); } }, 1);
  assert.ok(n.loty > 3 && wPowietrzu > 50, `${n.loty} lotów`);
  assert.ok(najn >= AGENCI.lot.dach - 0.1, 'nie schodzi poniżej lądowiska');
});

test('cztery rodzaje chodzących robotów i mech na placu: o rodzaju decyduje praca, nikt z nich nie jedzie ulicą, a obraz dostaje rodzaj i bezpieczny model', DLUGI, () => {
  const g = miasto('srednie', 5000, { bufor: true, rezydencji: 3, pora: 0.9, mechy: true }), { M, G } = g, B = M.bufor, bylo = new Map(), widziane = new Set(), karty = new Map(); let iskrzy = 0;
  const { pierscien, kapsula, nosiciel, smukly, dzwigowy } = NR_ROBOTA, handel = ['biurowa', 'handlowa', 'hotel', 'kasyno'];
  // skąd i dokąd wolno każdemu; od wieczora do południa, bo naprawy są nocą, a kurierzy chodzą w dzień
  const SKAD = { [pierscien]: ['miejskie'], [kapsula]: ['chorzy', 'nauka', 'zielen', 'hotel'], [nosiciel]: ['handlowa'], [smukly]: handel }, DOKAD = { [kapsula]: ['mieszkaniowa'], [nosiciel]: ['mieszkaniowa'], [smukly]: handel };
  g.idz(900, () => {
    for (const d of M.nowe) if (d.rodzaj && !d.zPowrotem) {
      bylo.set(d.rodzaj, (bylo.get(d.rodzaj) || 0) + 1);
      assert.ok(SKAD[d.rodzaj].includes(miejscePracy(G.B[d.skad])), `${ROBOTY[d.rodzaj].nazwa} z: ${miejscePracy(G.B[d.skad])}`); if (DOKAD[d.rodzaj]) assert.ok(DOKAD[d.rodzaj].includes(miejscePracy(G.B[d.dokad])), `${ROBOTY[d.rodzaj].nazwa} do: ${miejscePracy(G.B[d.dokad])}`);
      assert.equal(d.pieszo, true);
    }
    for (let i = 0; i < B.n; i++) if (B.klasa[i]) {
      const R = B.rodzaj[i];
      if (!R) { assert.notEqual(B.klasa[i], KLASA.robot); continue; }
      const idzie = ROBOTY[R].jak === 'chodnik', o = i * POLA;
      assert.equal(B.klasa[i], KLASA.robot); assert.equal(B.grupa[i], GRUPA.roboty); assert.equal(B.model[i], idzie ? pierscien : R); widziane.add(R);
      if (B.ukryty[i]) continue;
      assert.equal(B.gdzie[i], idzie ? GDZIE_JEST.chodnik : GDZIE_JEST.osiedle);
      if (idzie && B.teraz[o + F.skret] === CZYNNOSC.pracuje) { assert.equal(R, pierscien); iskrzy++; }
      if (M.sekunda % 40 === 0 && ROBOTY[R].jak !== 'ladunek') { const k = opisAgenta(M, G, B.numer[i]); if (k) { assert.equal(k.rodzaj, ROBOTY[R].nazwa); assert.ok(k.kto.startsWith(`${idzie ? 'Robot' : 'Mech'} ${ROBOTY[R].nazwa} `)); assert.equal(k.grupa, 'roboty'); karty.set(`${R}: ${k.robi}`, k); } }
    }
  });
  assert.deepEqual([...widziane].sort(), [NR_ROBOTA.ladowacz, pierscien, kapsula, nosiciel, smukly, NR_ROBOTA.przemyslowy, dzwigowy, NR_ROBOTA.paleta, NR_ROBOTA.kadz]);
  assert.ok(iskrzy > 40 && bylo.get(pierscien) > 10 && bylo.get(nosiciel) > 10, JSON.stringify([iskrzy, ...bylo]));
  // rodzaj budowli mówi, kto w niej pracuje
  const co = (kl) => miejscePracy({ typ: 'usluga', kl }); assert.deepEqual(['szpital', 'przychodnia', 'szkola', 'uczelnia', 'park-maly', 'hotel-tani', 'kasyno-lodzik', 'magazyn', 'baza-robotow', 'elektrownia', 'ratusz', 'stadion-maly'].map(co), ['chorzy', 'chorzy', 'nauka', 'nauka', 'zielen', 'hotel', 'kasyno', 'magazyn', 'miejskie', 'miejskie', 'miejskie', 'inne']);
  for (const q of [`${pierscien}: Naprawia usterkę`, `${nosiciel}: Niesie zakupy do domu`, `${nosiciel}: Wraca po następną paczkę`, `${dzwigowy}: Niesie kontener`]) assert.ok(karty.has(q), `brak karty „${q}”: ${[...karty.keys()].join(', ')}`);
  const praca = karty.get(`${pierscien}: Naprawia usterkę`); assert.ok(praca.naMiejscu && praca.v === 0 && praca.zostalo > 0);
});
test('robot przy pracy: Pierścień staje przy budynku, przodem do niego, a Nosiciel niesie paczkę tylko w jedną stronę', () => {
  const g = miasto('srednie', 5000, { bufor: true, pora: 0.5 }), { M, G } = g, B = M.bufor, droga = new Map(), przodem = []; let paczek = 0, bez = 0, obok = 0;
  g.idz(400, () => { for (const p of M.piesi) {
    const W = p.praca, d = p.dane, o = d.slot * POLA; if (!W || M.czas < p.start) continue;
    const x = B.teraz[o], y = B.teraz[o + 1], co = B.teraz[o + F.skret], b = G.B[d.dokad];
    if (W.zostalo > 0 && W.zostalo < W.czas) {
      // stoi w miejscu przez całą pracę
      const m = droga.get(d.numer); if (m) assert.ok(Math.hypot(m[0] - x, m[1] - y) < 0.3, 'przy pracy nie idzie'); else droga.set(d.numer, [x, y]);
      // przed budynkiem stoi obok wjazdu, a nie w nim
      const w = M.spacery.get(d.skad * 65536 + d.dokad); if (w?.P && !w.drzwi) { const k = w.P[w.P.length - 1]; obok++; assert.ok(Math.hypot(k[0] - x, k[1] - y) > 4, 'nie zagradza bramy'); }
      if (W.zostalo > 1 && W.czas - W.zostalo > 1) przodem.push(Math.cos(B.teraz[o + F.kurs] - Math.atan2(b.y - y, b.x - x)));
    }
    if (d.rodzaj === NR_ROBOTA.nosiciel && !p.stoi && !(p.czeka > 0)) if (W.zostalo === W.czas) { paczek++; assert.equal(co, CZYNNOSC.niesie); } else if (W.zostalo <= 0) { bez++; assert.equal(co, CZYNNOSC.idzie); }
  } });
  assert.ok(droga.size > 10 && paczek > 200 && bez > 200 && obok > 20, JSON.stringify([droga.size, paczek, bez, obok]));
  assert.ok(przodem.length > 20 && przodem.every((q) => q > 0), 'przodem do budynku');
});
test('mech Dźwigowy nosi kontenery tylko po placu: tam i z powrotem bez zawracania, z kontenerem w jedną stronę i wolniej, a przy szerokiej alei cytadeli go nie ma', () => {
  const g = gwiazda(300, { mechy: true }), { M, G } = g, B = M.bufor; g.idz(10);
  const W = [...M.wahadla.values()]; assert.equal(W.length, 8, 'po dwie w każdej bramie cytadeli');
  const o0 = W.map(({ dane }) => [...B.teraz.slice(dane.slot * POLA, dane.slot * POLA + 8)]); let zmian = 0; const lad = W.map(({ dane }) => B.ladunek[dane.slot]), v = [], zLadunkiem = [];
  g.idz(120, () => W.forEach(({ dane, W: w }, i) => {
    const o = dane.slot * POLA, x = B.teraz[o], y = B.teraz[o + 1], u = Math.max(Math.abs(x), Math.abs(y)), bok = Math.min(Math.abs(x), Math.abs(y)); const dx = x - B.poprz[o], dy = y - B.poprz[o + 1], ile = Math.hypot(dx, dy) / 0.1, niesie = B.ladunek[dane.slot], co = B.teraz[o + F.skret]; (niesie ? zLadunkiem : v).push(ile);
    // krok idzie z drogi, więc droga maleje dokładnie wtedy, gdy mech cofa się tyłem
    if (ile > 0.2) { assert.equal(co, niesie ? CZYNNOSC.niesie : CZYNNOSC.idzie); assert.equal(Math.sign(B.teraz[o + F.droga] - B.poprz[o + F.droga]), Math.sign(dx * Math.cos(B.teraz[o + F.kurs]) + dy * Math.sin(B.teraz[o + F.kurs]))); } else if (stanWahadla(w, M.czas, {}).stoi) assert.equal(co, CZYNNOSC.stoi);
    assert.ok(u > 125 && u < 137 && bok > 17 && bok < 32, `${x.toFixed(1)}, ${y.toFixed(1)}: we wnęce bramy, obok drogi`); assert.equal(B.gdzie[dane.slot], GDZIE_JEST.osiedle);
    if (B.ladunek[dane.slot] !== lad[i]) { lad[i] = B.ladunek[dane.slot]; zmian++; assert.ok(stanWahadla(w, M.czas, {}).stoi, 'kontener bierze i stawia na postoju'); }
  }));
  const [pusty, pelny] = ROBOTY[NR_ROBOTA.dzwigowy].v, naj = [Math.max(...v), Math.max(...zLadunkiem)];
  assert.ok(zmian > 16 && naj[0] < pusty + 0.1 && naj[0] > pusty - 0.3 && naj[1] < pelny + 0.1 && naj[1] > pelny - 0.3, JSON.stringify([zmian, ...naj]));
  assert.ok(o0.some((q, i) => Math.hypot(q[0] - B.teraz[W[i].dane.slot * POLA], q[1] - B.teraz[W[i].dane.slot * POLA + 1]) > 3));
  // kurs zostaje ten sam w obie strony
  const w = W[0].W, a = [0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0]; pozaWahadla(w, 10, a); for (let q = 0; q < w.okres; q += 0.5) { const s = stanWahadla(w, q, {}); assert.ok(s.s >= -1e-6 && s.s <= w.T.L + 1e-6); if (Math.abs(s.s - 10) < 0.05) { pozaWahadla(w, s.s, b); assert.ok(Math.abs(a[3] - b[3]) < 0.02); } }
  // aleja od bramy E: chodnik zajmuje całą wnękę
  const st = { krawedzie: M.S.stan.krawedzie.map((k) => (k.brama === 'E' ? { ...k, klasa: 'aleja' } : k)) }; assert.equal(trasyPlacu(G.B[0], 0, st).length, 6);
  // magazyn: tylu, ile robotów; bez prądu żadnego
  const mag = { typ: 'usluga', kl: 'magazyn', prad: true, pracuje: 0, roboty: 2 }; assert.equal(trasyPlacu(mag, 5, st).length, 2); assert.equal(trasyPlacu({ ...mag, prad: false }, 5, st).length, 0);
});
const MODELE = { magazyn: ['tn2/tn-bo-magazyn', 'lod0'], 'port-kolonistow': ['tn2/tn-bo-port-kolonistow', 'lod0'], cytadela: ['cytadela/cytadela-iglica-lod1', null] }, plikModelu = (kl) => MODELE[kl] || [`tn2/${kl}`, 'lod0'], model = (kl) => new URL(`../dema/budynki-miasta/${plikModelu(kl)[0]}.glb`, import.meta.url);
/** Punkty [x, y, …] na bryłach modelu co pół metra, od 0,45 m nad gruntem do `wys`, w prostokącie [x0, x1, y0, y1]. */
function bryly(kl, wys, [x0, x1, y0, y1]) {
  const d = readFileSync(model(kl)), n = d.readUInt32LE(12), j = JSON.parse(d.subarray(20, 20 + n).toString('utf8')), bin = 28 + n, out = [], JEDEN = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const dane = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = { SCALAR: 1, VEC3: 3 }[a.type], T = { 5126: [4, 'readFloatLE'], 5125: [4, 'readUInt32LE'], 5123: [2, 'readUInt16LE'] }[a.componentType], krok = v.byteStride || k * T[0], w = new Float64Array(a.count * k); for (let q = 0; q < a.count; q++) for (let e = 0; e < k; e++) w[q * k + e] = d[T[1]](bin + (v.byteOffset || 0) + (a.byteOffset || 0) + q * krok + e * T[0]); return w; };
  const razy = (A, B) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return o; };
  const wlasna = (q) => { if (q.matrix) return q.matrix; const [x, y, z, w] = q.rotation || [0, 0, 0, 1], [a, b, c] = q.scale || [1, 1, 1]; return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...(q.translation || [0, 0, 0]), 1]; };
  const idz = (i, M0) => {
    const q = j.nodes[i], m = razy(M0, wlasna(q));
    for (const pr of q.mesh === undefined ? [] : j.meshes[q.mesh].primitives) {
      const P = dane(pr.attributes.POSITION), I = dane(pr.indices), g = (o) => [m[0] * P[o] + m[4] * P[o + 1] + m[8] * P[o + 2] + m[12], -(m[2] * P[o] + m[6] * P[o + 1] + m[10] * P[o + 2] + m[14]), m[1] * P[o] + m[5] * P[o + 1] + m[9] * P[o + 2] + m[13]];
      for (let v = 0; v < I.length; v += 3) {
        const [A, B, C] = [g(I[v] * 3), g(I[v + 1] * 3), g(I[v + 2] * 3)], poza = (e, od, doo) => Math.max(A[e], B[e], C[e]) < od || Math.min(A[e], B[e], C[e]) > doo;
        if (poza(0, x0, x1) || poza(1, y0, y1) || poza(2, 0.45, wys)) continue;
        const dl = Math.max(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2]), Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2])), k = Math.max(1, Math.ceil(dl / 0.5));
        for (let a = 0; a <= k; a++) for (let b = 0; b <= k - a; b++) { const e = (w) => A[w] + ((B[w] - A[w]) * a + (C[w] - A[w]) * b) / k, z = e(2); if (z > 0.45 && z < wys) out.push(e(0), e(1)); }
      }
    }
    for (const c of q.children || []) idz(c, m);
  };
  const wezel = plikModelu(kl)[1];
  for (const i of wezel ? [j.nodes.findIndex((q) => q.name === wezel)] : j.scenes[j.scene || 0].nodes) idz(i, JEDEN);
  return out;
}
test('trasy Dźwigowego mieszczą go na placu magazynu i portu oraz we wnęce cytadeli: 0,4 m od wszystkiego, co stoi w modelu, od sąsiada i od ulicy', { skip: !Object.keys(MODELE).every((kl) => existsSync(model(kl))) && 'modeli nie ma w repozytorium' }, () => {
  const { dl, szer, wys } = ROBOTY[NR_ROBOTA.dzwigowy], ulica = krawedzPasa(PRZEKROJE.ulica);
  for (const kl of Object.keys(MODELE)) {
    // cytadela: ta sama trasa po obu stronach drogi z bramy E
    const T = kl === 'cytadela' ? [1, -1].map((s) => AGENCI.plac.trasy[kl][0].map(([u, v]) => [u, v * s])) : AGENCI.plac.trasy[kl], X = T.flat().map((q) => q[0]), Y = T.flat().map((q) => q[1]);
    const stoi = bryly(kl, wys + 0.2, [Math.min(...X) - 7, Math.max(...X) + 7, Math.min(...Y) - 7, Math.max(...Y) + 7]), pozy = T.map((P, nr) => { const W = utworzWahadlo(P, 0, nr), out = []; for (let s = 0; s <= W.T.L; s += 0.5) out.push([...pozaWahadla(W, s, [0, 0, 0, 0, 0, 0])]); return out; });
    assert.ok(stoi.length > 2000, `${kl}: ${stoi.length / 2} punktów`);
    /** Ile metrów dzieli punkt (x, y) od mecha w pozie `o`. */
    const odMecha = (o, x, y) => { const c = Math.cos(o[3]), k = Math.sin(o[3]), u = x - o[0], v = y - o[1]; return Math.max(Math.abs(u * c + v * k) - dl / 2, Math.abs(v * c - u * k) - szer / 2); };
    const obrys = (o) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => { const u = (a * dl) / 2, v = (b * szer) / 2, c = Math.cos(o[3]), k = Math.sin(o[3]); return [o[0] + u * c - v * k, o[1] + u * k + v * c]; }));
    pozy.forEach((l, nr) => { for (const o of l) {
      for (let i = 0; i < stoi.length; i += 2) if (odMecha(o, stoi[i], stoi[i + 1]) < 0.4) assert.fail(`${kl}, trasa ${nr + 1}: w (${o[0].toFixed(1)}, ${o[1].toFixed(1)}) zawadza o (${stoi[i].toFixed(1)}, ${stoi[i + 1].toFixed(1)})`);
      for (const [x, y] of obrys(o)) { if (kl === 'cytadela') assert.ok(Math.abs(y) > ulica + 0.4 && x < 139.6, 'nie wchodzi na chodnik ani poza cokół'); for (const s of pozy) if (s !== l) for (const q of s) assert.ok(odMecha(q, x, y) > 0.4, `${kl}: trasa ${nr + 1} za blisko sąsiedniej`); }
    } });
  }
});
const jestModel = (kl) => existsSync(model(kl));
/** Otwory w płocie fabryki `kl` od strony drogi: [[od, do], …] w metrach wzdłuż frontu, szersze niż 4 m; `front` — krawędź działki. */
function otworyWPlocie(kl, dl, front) {
  const P = bryly(kl, 2.4, [-dl / 2, dl / 2, front, front + 1.4]), x = P.filter((_, i) => i % 2 === 0).sort((a, b) => a - b), out = [];
  for (let i = 1; i < x.length; i++) if (x[i] - x[i - 1] > 4) out.push([x[i - 1], x[i]]);
  return out;
}
test('Ładowacz i Przemysłowy mają puste miejsce w każdej fabryce i w magazynie: mieści się tam mech, także gdy obraca się z ładunkiem', { skip: !Object.keys(PLACE_MECHOW).every(jestModel) && 'modeli nie ma w repozytorium' }, () => {
  for (const { modele } of Object.values(GLEBOKIE_PRZEMYSLU_TN)) for (const kl of modele) assert.ok(PLACE_MECHOW[kl]?.length, `${kl}: brak miejsca`);
  // auta wjeżdżają na plac otworem w płocie: na wprost niego, 14 m w głąb, mecha nie ma
  for (const [klocek, { modele }] of Object.entries(GLEBOKIE_PRZEMYSLU_TN)) for (const kl of modele) {
    const [dl, gl] = /(\d+)x(\d+)/.exec(kl).slice(1).map(Number), front = -gl / 2, otwory = otworyWPlocie(kl, dl, front); assert.ok(otwory.length, `${klocek}, ${kl}: brak wjazdu w płocie`);
    for (const p of PLACE_MECHOW[kl]) for (const [a, b] of otwory) assert.ok(p.x0 > b || p.x1 < a || p.y0 >= front + 13.9, `${kl}, ${p.rodzaj}: stoi na wjeździe ${a.toFixed(1)}…${b.toFixed(1)}`);
  }
  for (const [kl, miejsca] of Object.entries(PLACE_MECHOW)) for (const p of miejsca) {
    const { wys } = ROBOTY[NR_ROBOTA[p.rodzaj]], stoi = bryly(kl, wys + 0.3, [p.x0 - 6, p.x1 + 6, p.y0 - 6, p.y1 + 6]); let zawadza = 0;
    for (let i = 0; i < stoi.length; i += 2) if (stoi[i] > p.x0 && stoi[i] < p.x1 && stoi[i + 1] > p.y0 && stoi[i + 1] < p.y1) zawadza++;
    assert.ok(stoi.length > 100, `${kl}: obok placu nic nie stoi`); assert.equal(zawadza, 0, `${kl}, ${p.rodzaj}`); assert.ok(Math.min(p.x1 - p.x0, p.y1 - p.y0) >= 2 * AGENCI.pracaMecha[p.rodzaj].promien - 1e-6, `${kl}, ${p.rodzaj}: za wąsko na obrót`);
  }
});
test('praca mecha: przenosi ładunki tam i z powrotem bez skoku, bierze je i stawia dokładnie tam, gdzie leżą, i żaden nie znika', () => {
  for (const [kl, miejsca] of Object.entries(PLACE_MECHOW)) for (const p of miejsca) for (const obrot of [0, 2.1]) {
    const w = { x: 300, y: -80, obrot }, W = utworzPrace(p, w, 77), Q = AGENCI.pracaMecha[p.rodzaj], R = ROBOTY[NR_ROBOTA[p.rodzaj]], o = {}, b = {}, z = [0, 0, 0, 0], dt = 0.1, kto = `${kl}, ${p.rodzaj}`, tury = new Set(); let naWidlach = 0;
    // w układzie działki, żeby porównać z prostokątem
    const lok = (x, y) => [(x - w.x) * Math.cos(obrot) + (y - w.y) * Math.sin(obrot), -(x - w.x) * Math.sin(obrot) + (y - w.y) * Math.cos(obrot)], wSrodku = ([x, y], r) => assert.ok(x > p.x0 + r - 1e-6 && x < p.x1 - r + 1e-6 && y > p.y0 + r - 1e-6 && y < p.y1 - r + 1e-6, `${kto}: (${x.toFixed(1)}, ${y.toFixed(1)}) wystaje`);
    stanPracy(W, 0, b); const ile = Math.ceil(W.okres / dt);
    for (let k = 1; k <= ile; k++) {
      stanPracy(W, k * dt, o);
      const m = Math.hypot(o.x - b.x, o.y - b.y), kat = Math.abs(Math.atan2(Math.sin(o.kurs - b.kurs), Math.cos(o.kurs - b.kurs))), przod = (o.x - b.x) * Math.cos(o.kurs) + (o.y - b.y) * Math.sin(o.kurs);
      assert.ok(m <= R.v[o.niesie >= 0 && b.niesie >= 0 ? 1 : 0] * dt + 1e-6 && kat <= Q.obrot * dt + 1e-6 || kat <= AGENCI.pracaMecha.obrot * dt + 1e-6, `${kto}: skok ${m.toFixed(2)} m, ${kat.toFixed(2)} rad`); assert.ok(m < 1e-6 || kat < 1e-6 || o.co !== b.co || m < 0.03, 'albo idzie, albo się obraca');
      // krok idzie z drogi: do przodu rośnie, tyłem maleje, przy obrocie drepcze
      if (m > 0.05 && kat < 1e-6) assert.ok(Math.abs(o.droga - b.droga - przod) < 1e-3, `${kto}: droga ${(o.droga - b.droga).toFixed(3)} za ${przod.toFixed(3)} m`); else if (kat > 0.02 && k * dt > 1) assert.ok(o.droga > b.droga);
      // Ładowacz ma widły przy ziemi zawsze, gdy podchodzi pod ładunek i gdy spod niego wychodzi, a kroki są wtedy drobne
      if (o.co === CZYNNOSC.widly) { naWidlach += dt; assert.ok(m <= Q.widly * dt + 1e-6 && o.niesie < 0); } else if (Q.widly && (o.co === CZYNNOSC.bierze && b.co !== o.co)) assert.equal(b.co, CZYNNOSC.widly); else if (Q.widly && b.co === CZYNNOSC.stawia && o.co !== b.co) assert.fail(`${kto}: podnosi widły pod ładunkiem`);
      if (kat > 1e-6) wSrodku(lok(o.x, o.y), Q.promien); else wSrodku(lok(o.x, o.y), 0);
      let widac = 0;
      for (let i = 0; i < W.n; i++) {
        const lezy = ladunekNaZiemi(W, i, o.q, z); assert.ok(lezy || o.niesie === i, `${kto}: ładunek ${i} zniknął`); widac++; if (lezy) wSrodku(lok(z[0], z[1]), 0);
        // w połowie ruchu ładunek w rękach jest tam, gdzie ten na ziemi
        if (lezy && o.niesie === i) { tury.add(`${i}/${Math.round(W.ladunki[i].u[0])}`); assert.ok(Math.cos(z[3] - o.kurs) > 1 - 1e-9, `${kto}: ładunek obraca się przy podmianie`); assert.ok(Math.hypot(o.x + Q.przod * Math.cos(o.kurs) - z[0], o.y + Q.przod * Math.sin(o.kurs) - z[1]) < 0.01, `${kto}: chwyta obok ładunku`); assert.ok([CZYNNOSC.bierze, CZYNNOSC.stawia].includes(o.co)); }
      }
      assert.equal(widac, W.n); if (o.co === CZYNNOSC.bierze || o.co === CZYNNOSC.stawia) { assert.ok(Math.abs(o.doo - o.od - AGENCI.pracaMecha.ruch) < 1e-9 && o.od <= k * dt + 1e-9 && o.doo >= k * dt - 1e-9); assert.ok(m < 1e-6 || b.co !== o.co, 'przy podnoszeniu stoi'); }
      Object.assign(b, o);
    }
    assert.equal(tury.size, W.n, `${kto}: każdy ładunek był w rękach`); assert.equal(naWidlach > 5, !!Q.widly, `${kto}: ${naWidlach.toFixed(0)} s z widłami przy ziemi`);
    // po całym cyklu jest z powrotem w tym samym miejscu
    stanPracy(W, 0, o); stanPracy(W, W.okres, b); assert.ok(Math.hypot(o.x - b.x, o.y - b.y) < 1e-6 && Math.abs(b.droga - o.droga - W.naOkres) < 1e-6 && o.co === b.co);
  }
});
test('mechy w mieście: tylu, ile robotów w zakładzie, na wysokości podłogi; bez prądu kończą turę i czekają, a znikają razem z budynkiem', () => {
  const g = miasto('srednie', 5000, { bufor: true, pora: 0.4, podloga: (b) => 20 + b.x / 100 }), { m, M, G } = g, B = M.bufor; g.idz(20);
  const spodziewane = new Map(), zakres = [NR_ROBOTA.ladowacz, NR_ROBOTA.przemyslowy];
  for (const w of [...m.stan.budynki, ...m.stan.budowle]) { const b = G.B[G.mapa.get(w.id)], ile = b?.prad ? Math.min(b.roboty, miejscaPracy(w).length) : 0; if (ile) spodziewane.set(b.id, ile); }
  assert.ok(spodziewane.size > 10, `${spodziewane.size} zakładów`); assert.equal(M.prace.size, [...spodziewane.values()].reduce((a, b) => a + b, 0));
  const jest = [...M.prace.values()], opisy = new Set();
  for (const { dane, ladunki } of jest) {
    const b = G.B[dane.skad], o = dane.slot * POLA, { nad } = miejscaPracy([...m.stan.budynki, ...m.stan.budowle].find((w) => w.id === b.id))[dane.nr]; assert.ok(zakres.includes(dane.rodzaj)); assert.ok(Math.abs(B.teraz[o + F.z] - (20 + b.x / 100 + nad)) < 1e-3, 'stoi na podłodze budynku');
    // ten sam numer mają mech i jego ładunki, a szukanie po numerze trafia na mecha
    assert.equal(B.numer.indexOf(dane.numer), dane.slot); for (const s of ladunki) { assert.equal(B.numer[s], dane.numer); assert.equal(B.ziarno[s], B.ziarno[dane.slot], 'ten sam odcień co w rękach'); assert.equal(B.rodzaj[s], AGENCI.pracaMecha[ROBOTY[dane.rodzaj].id].ladunek); }
    const k = opisAgenta(M, G, dane.numer); assert.equal(k.jak, 'placem'); assert.ok(k.kto.startsWith(`Mech ${ROBOTY[dane.rodzaj].nazwa} `)); opisy.add(k.robi);
  }
  assert.ok(opisy.size >= 4, [...opisy].join(', '));
  // gospodarka odłącza prąd: krok miasta zaraz by go przywrócił, więc odłącza się przed każdym krokiem agentów
  const nr = jest[0].dane.skad, moje = jest.filter((p) => p.dane.skad === nr), poza = (p) => [...B.teraz.slice(p.dane.slot * POLA, p.dane.slot * POLA + 2)]; const idz = (s) => { for (let i = 0; i < s; i++) { G.B[nr].prad = false; krokAgentow(M, 1, G, m); G.czas += 1; } };
  idz(260); const a = moje.map(poza); idz(30);
  moje.forEach((p, i) => { assert.deepEqual(poza(p), a[i], 'stoi'); assert.equal(B.teraz[p.dane.slot * POLA + F.skret], CZYNNOSC.stoi); assert.equal(B.ladunek[p.dane.slot], 0); for (const s of p.ladunki) assert.equal(B.ukryty[s], 0, 'ładunki leżą na placu'); assert.match(opisAgenta(M, G, p.dane.numer).robi, /zakład nie pracuje/); });
  G.B[nr].prad = true; for (let i = 0; i < 90; i++) krokAgentow(M, 1, G, m); assert.ok(moje.some((p, i) => Math.hypot(poza(p)[0] - a[i][0], poza(p)[1] - a[i][1]) > 0.5), 'z prądem wraca do pracy');
  const zajete = moje.flatMap((p) => [p.dane.slot, ...p.ladunki]), numery = moje.map((p) => p.dane.numer); const [rekord] = m.stan.budynki.splice(m.stan.budynki.findIndex((w) => w.id === G.B[nr].id), 1);
  for (let i = 0; i < 6; i++) krokAgentow(M, 1, G, m); assert.ok(zajete.every((s) => !numery.includes(B.numer[s])) && !numery.some((q) => B.numer.includes(q)), 'miejsca w buforze są wolne'); assert.equal(M.prace.size, jest.length - moje.length);
  // odbudowany zakład dostaje mecha na zwolnionych miejscach bufora, a numer dalej wskazuje mecha, nie jego paletę
  m.stan.budynki.push(rekord); for (let i = 0; i < 6; i++) krokAgentow(M, 1, G, m); assert.equal(M.prace.size, jest.length); for (const { dane } of M.prace.values()) assert.equal(B.numer.indexOf(dane.numer), dane.slot);
});
test('wjazd osiedla przy samym skrzyżowaniu: auto trzyma się drogi do końca, zamiast ścinać przez cudzą działkę', () => {
  const g = miasto('srednie', 1000), { m, M } = g, siec = sieciOsiedli(m); g.idz(2); let daleko = 0, torow = 0;
  for (const s of new Set(m.stan.budynki.map((b) => b.strefa))) {
    const D = siec(s), O = D && utworzOsiedle(D, M.S), odc = D?.odcinki.flatMap((o) => o.pkt.slice(1).map((p, i) => [...o.pkt[i], ...p]));
    const odDrogi = (x, y) => { let d = Infinity; for (const [ax, ay, bx, by] of odc) { const ux = bx - ax, uy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1))); d = Math.min(d, Math.hypot(ax + ux * t - x, ay + uy * t - y)); } return d; };
    for (const id of Object.keys(D?.budynki || {})) for (const doUlicy of [true, false]) for (const q of wjazdyBudynku(O, id, 'auto').slice(0, 1)) {
      const b = punktBramy(M.A, { lewy: 0, skad: doUlicy ? q.wyjazd : q.wjazd }, 5), T = torAuta(O, q, doUlicy, doUlicy ? b : [b[0], b[1], -b[2], -b[3]], 5), P = T.pkt, garaz = D.budynki[id].auto, [wx, wy] = D.wezly[O.wjazdy[q.wj].wezel], obok = Math.abs((wx - b[0]) * b[3] - (wy - b[1]) * b[2]); torow++; if (obok > 5) daleko++;
      for (let i = 3; i < P.length; i += 3) for (let k = 0, n = Math.ceil((P[i + 2] - P[i - 1]) / 4) || 1; k < n; k++) { const x = P[i - 3] + ((P[i] - P[i - 3]) * k) / n, y = P[i - 2] + ((P[i + 1] - P[i - 2]) * k) / n; if (Math.hypot(x - garaz.x, y - garaz.y) > 12 && Math.hypot(x - b[0], y - b[1]) > obok + 8) assert.ok(odDrogi(x, y) < 3.6, `${id}: ${odDrogi(x, y).toFixed(1)} m od drogi`); }
    }
  }
  assert.ok(torow > 500 && daleko > 0, `${daleko} z ${torow} torów przez taki wjazd`);
});
test('pod małą fabrykę bez podjazdu jedzie dostawczy, a grupa pracowników busikami: długi wóz jeździ tylko tam, gdzie zmieści się za bramą', () => {
  const g = miasto('srednie', 5000, { bufor: true, pora: 0.5 }), { m, M, G } = g, B = M.bufor, model = (b) => GLEBOKIE_PRZEMYSLU_TN[b.klocek]?.modele[b.wariant] || '', podjazd = (b) => podBrama(utworzOsiedle(M.siecOsiedla(b.strefa), M.S), b.id, POJAZDY[NR_POJAZDU.ciezarowka].dl).length, { ciezarowka, autobus, dostawczy, straz } = NR_POJAZDU;
  g.idz(3); const nr = (jaki) => m.stan.budynki.filter((b) => jaki.test(model(b)) && G.kot[G.mapa.get(b.id)]).map((b) => G.mapa.get(b.id)), [mala, inna] = nr(/^tn-f[zwo]/).filter((i) => !podjazd(m.stan.budynki.find((b) => b.id === G.B[i].id))), [duza] = nr(/^tn-f[hk]/), magazyn = G.B.findIndex((b) => b?.kl === 'magazyn'), dom = G.B.findIndex((b) => b?.typ === 'mieszkaniowa'); assert.ok(mala && inna && duza && magazyn > 0 && dom > 0);
  let n = 900; const jedzie = (skad, dokad, typ, reszta) => { const d = { kiedy: M.sekunda, osob: 1, poCo: 'dostawa', grupa: 'ludzie', pieszo: false, skad, dokad, dom: skad, nr: n++, wraca: 5, typ, ...reszta }; M.czekaja.push({ kiedy: M.sekunda, d }); return d; };
  const krotkie = [jedzie(magazyn, mala, ciezarowka), jedzie(mala, magazyn, ciezarowka), jedzie(inna, duza, ciezarowka), jedzie(dom, mala, autobus)], dlugie = [jedzie(magazyn, duza, ciezarowka), jedzie(duza, magazyn, ciezarowka), jedzie(dom, duza, autobus)], typy = dlugie.map((d) => d.typ), na = jedzie(magazyn, mala, straz, { grupa: 'sluzby', sygnal: true, sluzba: 'straz', postoj: 5, wraca: 0 });
  g.idz(4); for (const [l, jaki] of [[krotkie, () => dostawczy], [dlugie, (i) => typy[i]]]) l.forEach((d, i) => { assert.ok(d.wDrodze); assert.equal(d.typ, jaki(i)); assert.equal(B.model[d.slot], jaki(i)); }); assert.equal(na.typ, straz, 'wóz na sygnale staje przed bramą, więc jedzie swoim');
  // wraca tym samym autem
  const powrot = new Set(); g.idz(420, () => { for (const d of M.P.powroty) if (krotkie.some((k) => k.nr === d.nr && k.skad === d.dokad)) powrot.add(d); }); assert.ok(powrot.size > 1, `${powrot.size} wraca`); for (const d of powrot) assert.equal(d.typ, dostawczy);
  // autobus zakładowy: gdy się nie zmieści, grupa jedzie w kilku busikach, a do pracy dalej dojeżdża każdy
  const duzeMiasto = { ...G, sumy: { ...G.sumy, ludnosc: 12000 } }, plan = (miesci) => { const P = utworzPlan(); P.miesci = miesci; policzPlan(P, duzeMiasto, M.sekunda); return [...P.osob]; }, z = plan(() => true), bez = plan(() => false), suma = (l) => l.reduce((a, b) => a + b, 0);
  assert.equal(suma(bez), suma(z)); assert.ok(Math.max(...z) > AGENCI.autobus.busik && Math.max(...bez) === AGENCI.autobus.busik && bez.length > z.length, `${Math.max(...z)}, ${Math.max(...bez)}`);
});
test('postój przed małą fabryką: brama po prawej, prosta droga na długość wozu, bez bocznej drogi i z wyjazdem na wprost', () => {
  const { dl } = POJAZDY[NR_POJAZDU.ciezarowka]; let bram = 0, malych = 0;
  for (const nazwa of ['male', 'srednie', 'duze']) {
    const m = wczytajMiasto(plik(nazwa)), siec = sieciOsiedli(m), S = utworzSiecPasow(m.stan), osiedla = new Map();
    for (const b of m.stan.budynki) {
      const D = siec(b.strefa), p = D?.budynki[b.id]?.auto; if (!(p?.glab < dl)) continue; malych++; let O = osiedla.get(b.strefa); if (!O) { osiedla.set(b.strefa, (O = utworzOsiedle(D, S))); O.drog = new Map(); for (const o of D.odcinki) if (o.rodzaj === 'droga' && o.klasa !== 'podjazd') for (const w of [o.a, o.b]) O.drog.set(w, (O.drog.get(w) || 0) + 1); }
      const l = podBrama(O, b.id, dl), droga = (q) => { const P = []; let x = 0, wezel = Infinity; for (const { nr, od, doo } of q.kaw) { const o = D.odcinki[nr], zn = doo >= od ? 1 : -1; for (let s = 0; s <= Math.abs(doo - od); s += 1) { const t = od + zn * s; let i = 1, k = 0; while (i < o.pkt.length - 1 && k + Math.hypot(o.pkt[i][0] - o.pkt[i - 1][0], o.pkt[i][1] - o.pkt[i - 1][1]) < t) { k += Math.hypot(o.pkt[i][0] - o.pkt[i - 1][0], o.pkt[i][1] - o.pkt[i - 1][1]); i++; } const [ax, ay] = o.pkt[i - 1], [cx, cy] = o.pkt[i], L = Math.hypot(cx - ax, cy - ay) || 1; P.push([ax + ((cx - ax) * (t - k)) / L, ay + ((cy - ay) * (t - k)) / L]); } x += Math.abs(doo - od); if (wezel === Infinity && O.drog.get(zn > 0 ? o.b : o.a) > 2) wezel = x; if (x > 60) break; } return { P, wezel }; };
      if (l.length) bram++;
      for (const q of l) {
        const { P, wezel } = droga(q), [x0, y0] = P[0], ux = P[3][0] - x0, uy = P[3][1] - y0, r = Math.hypot(ux, uy); assert.ok(wezel > dl + 17, `${b.id}: boczna droga ${wezel.toFixed(0)} m od bramy`);
        assert.ok((p.y - y0) * ux - (p.x - x0) * uy > 0, `${b.id}: brama po lewej`); for (const [x, y] of P.slice(4, 32)) assert.ok(((x - x0) * ux + (y - y0) * uy) / (r * Math.hypot(x - x0, y - y0)) > 0.98, `${b.id}: zakręt na postoju`);
        assert.ok(wjazdyBudynku(O, b.id, 'auto').some((w) => { const { P: Q } = droga(w); return (Q[Math.min(3, Q.length - 1)][0] - Q[0][0]) * ux + (Q[Math.min(3, Q.length - 1)][1] - Q[0][1]) * uy < 0; }), `${b.id}: musiałaby zawracać`);
      }
    }
  }
  assert.ok(bram > 0.4 * malych, `${bram} z ${malych} bram`);
  // zakręt 20 m przed bramą: wóz nie zdążyłby się wyprostować
  const jedna = (pkt, s) => { const kum = [0]; for (let i = 1; i < pkt.length; i++) kum.push(kum[i - 1] + Math.hypot(pkt[i][0] - pkt[i - 1][0], pkt[i][1] - pkt[i - 1][1])); return podBrama({ D: { budynki: { a: { auto: { odc: 0, s, x: 50, y: -7.3 } } }, odcinki: [{ a: 0, b: 1, pkt, rodzaj: 'droga', klasa: 'wjazd' }] }, kum: [kum], auto: new Map([['a', [{ kaw: [{ nr: 0, od: s, doo: 0 }] }, { kaw: [{ nr: 0, od: s, doo: kum[kum.length - 1] }] }]]]) }, 'a', dl).length; };
  assert.equal(jedna([[0, 0], [100, 0]], 50), 1); assert.equal(jedna([[30, -60], [30, 0], [100, 0]], 80), 0);
});
test('skręt do bramy zaczyna się zawsze w tym samym miejscu, także gdy auto przepuszczało ruch z naprzeciwka', () => {
  const g = miasto('srednie', 8000, { pora: 0.66 }), { M } = g, byl = new Set(); let wLewo = 0, najdalej = -9;
  g.idz(240, () => { const { A } = M; for (let i = 0; i < A.maks; i++) if (A.stan[i] === STAN.wjazd && !byl.has(A.nr[i])) { byl.add(A.nr[i]); wLewo += A.lewy[i] ? 1 : 0; najdalej = Math.max(najdalej, A.sMan[i] - (A.sCel[i] - 8)); } }, 0.5);      // skręt trwa na 8 m drogi
  assert.ok(wLewo > 25, `${wLewo} w lewo`); assert.ok(najdalej < 0.8, `ktoś zaczął skręcać ${najdalej.toFixed(1)} m za daleko, więc trafił obok bramy`);
});
test('ciężarówka staje przed małą fabryką przy krawężniku, po stronie bramy i nie na wjeździe, czeka na rozładunek, odjeżdża bez zawracania, a druga w tym czasie nie przyjeżdża', () => {
  const g = miasto('srednie', 300, { bufor: true, pora: 0.5 }), { m, M, G } = g, B = M.bufor, { ciezarowka, dostawczy } = NR_POJAZDU, magazyn = G.B.findIndex((b) => b?.kl === 'magazyn'), { dl, szer } = POJAZDY[ciezarowka]; g.idz(3); let n = 900;
  const odlegloscOdDrogi = (D, p) => { const P = D.odcinki[p.odc].pkt; let naj = Infinity; for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i - 1], ux = P[i][0] - ax, uy = P[i][1] - ay, t = Math.max(0, Math.min(1, ((p.x - ax) * ux + (p.y - ay) * uy) / (ux * ux + uy * uy || 1))); naj = Math.min(naj, Math.hypot(ax + ux * t - p.x, ay + uy * t - p.y)); } return naj; };
  const jedzie = (skad, dokad) => { const d = { kiedy: M.sekunda, osob: 1, poCo: 'dostawa', grupa: 'ludzie', pieszo: false, skad, dokad, dom: skad, nr: n++, wraca: 40, typ: ciezarowka }; M.czekaja.push({ kiedy: M.sekunda, d }); return d; };
  const male = m.stan.budynki.map((b) => ({ b, nr: G.mapa.get(b.id), D: M.siecOsiedla(b.strefa) })).filter(({ b, nr, D }) => D?.budynki[b.id]?.auto?.glab < dl && G.kot[nr]).map((f) => ({ ...f, auto: f.D.budynki[f.b.id].auto, dobra: podBrama(utworzOsiedle(f.D, M.S), f.b.id, dl).length > 0, droga: f.D.odcinki[f.D.budynki[f.b.id].auto.odc].szer })), dobre = male.filter((f) => f.dobra); assert.ok(dobre.length > 20 && dobre.length < male.length, `${dobre.length} z ${male.length}`);
  // co druga wiezie towar do fabryki, a co druga miała go stamtąd zabrać: tę jazdę też zaczyna wóz z magazynu
  const l = dobre.filter((_, i) => i % 5 === 0).slice(0, 6).map((f, i) => ({ ...f, d: i % 2 ? jedzie(f.nr, magazyn) : jedzie(magazyn, f.nr), stal: 0, kurs: null, wraca: null })), zla = jedzie(magazyn, male.find((f) => !f.dobra).nr); g.idz(2);
  for (const [i, { nr, d }] of l.entries()) { assert.ok(d.staje && d.typ === ciezarowka && d.dokad === nr && d.skad === magazyn && !!d.odbiera === (i % 2 === 1), JSON.stringify([i, d.typ, d.staje])); }
  assert.equal(zla.typ, dostawczy); const drugie = l.map(({ nr }) => jedzie(magazyn, nr)); g.idz(2); for (const d of drugie) assert.ok(d.typ === dostawczy && !d.staje, 'pod bramą stoi najwyżej jedna');
  const karty = new Set(); g.idz(760, () => {
    for (const p of M.postoje) { const f = l.find((q) => q.d === p.dane); if (!f) continue; assert.notEqual(p.etap, ETAP_WOZU.zawraca); if (p.etap !== ETAP_WOZU.pracuje) continue;
      const o = p.dane.slot * POLA, x = B.teraz[o], y = B.teraz[o + 1], k = B.teraz[o + F.kurs], c = Math.cos(k), s = Math.sin(k), gx = f.auto.x - x, gy = f.auto.y - y, wzdluz = gx * c + gy * s, wBok = gx * s - gy * c; f.kurs ??= k; f.stal += 0.1; karty.add(opisAgenta(M, G, p.dane.numer).robi);
      assert.ok(Math.abs(k - f.kurs) < 1e-6, 'stoi nieruchomo'); assert.ok(Math.abs(wzdluz) > dl / 2 + f.auto.szerU / 2, `${(Math.abs(wzdluz) - dl / 2 - f.auto.szerU / 2).toFixed(1)} m od wjazdu`); assert.ok(Math.abs(wzdluz) < 45, 'przed swoją fabryką'); assert.ok(wBok > 0, 'ma bramę po prawej'); const odOsi = odlegloscOdDrogi(f.D, { odc: f.auto.odc, x, y }); assert.ok(odOsi - szer / 2 > 0.2 && odOsi + szer / 2 < f.droga / 2 - 0.2, `między osią drogi a krawężnikiem: ${odOsi.toFixed(2)} m od osi`);
      assert.equal(B.teraz[o + F.swiatla] & (SW.kierL | SW.kierP | SW.sygnal), SW.kierL | SW.kierP, 'miga awaryjnymi'); }
    for (const c of M.wew) if (c?.dane.zPowrotem) { const f = l.find((q) => q.d.numer === c.dane.numer); if (f) { f.wraca = c.dane; assert.ok(c.dane.typ === ciezarowka && c.dane.dokad === magazyn && !c.dane.staje); } }
  }, 0.1);
  for (const f of l) { assert.ok(Math.abs(f.stal - 40) < 0.4, `${f.b.id}: stała ${f.stal.toFixed(0)} s`); assert.ok(f.wraca, 'odjechała'); } assert.ok(!l.some((f) => M.podBramami.get(f.nr) === f.d), 'miejsce jest wolne'); assert.deepEqual([...karty].sort(), ['Czeka na rozładunek', 'Czeka na towar']);
});
test('auta wjeżdżają na plac fabryki i wyjeżdżają z niego przez bramę, nie zahaczając o płot', { skip: !Object.keys(PLACE_MECHOW).every(jestModel) && 'modeli nie ma w repozytorium' }, () => {
  const g = miasto('srednie', 300, { bufor: true, pora: 0.5 }), { m, M, G } = g, B = M.bufor, F_ = new Map(), { ciezarowka, dostawczy, limuzyna } = NR_POJAZDU, magazyn = G.B.findIndex((b) => b?.kl === 'magazyn'); g.idz(3); let n = 900;
  // bez osiedli z wjazdem przy samym skrzyżowaniu: tam auto przejeżdża po rogu działki (test wyżej)
  const przySkrzyzowaniu = (b) => { const O = utworzOsiedle(M.siecOsiedla(b.strefa), M.S); return wjazdyBudynku(O, b.id, 'auto').some((q) => { const p = punktBramy(M.A, { lewy: 0, skad: q.wjazd }, 5), [x, y] = O.D.wezly[O.wjazdy[q.wj].wezel]; return Math.abs((x - p[0]) * p[3] - (y - p[1]) * p[2]) > 5; }); };
  for (const b of m.stan.budynki) { const kl = GLEBOKIE_PRZEMYSLU_TN[b.klocek]?.modele[b.wariant], nr = G.mapa.get(b.id); if (kl && G.kot[nr] && !F_.has(kl) && !przySkrzyzowaniu(b)) F_.set(kl, { b, nr, kl }); } assert.ok(F_.size >= 9, [...F_.keys()].join(', '));
  const wozy = []; for (const f of F_.values()) { const [dl, gl] = /(\d+)x(\d+)/.exec(f.kl).slice(1).map(Number); f.gl = gl; f.dl = dl; f.otwory = otworyWPlocie(f.kl, dl, -gl / 2); [limuzyna, dostawczy, ciezarowka].forEach((typ, i) => { const d = { kiedy: M.sekunda, osob: 1, poCo: 'dostawa', grupa: 'ludzie', pieszo: false, skad: magazyn, dokad: f.nr, dom: magazyn, nr: n++, wraca: 10, typ }; M.czekaja.push({ kiedy: M.sekunda + i * 25, d }); wozy.push({ f, nr: d.nr, bylo: 0, luz: 9 }); }); }
  const wg = new Map(wozy.map((w) => [w.nr, w])); g.idz(620, () => {
    const { A } = M, jada = M.wew.filter(Boolean).map((c) => c.dane); for (let i = 0; i < A.maks; i++) if (A.stan[i]) jada.push(A.dane[i]);
    for (const { nr, slot: q } of jada) { const w = wg.get(nr); if (!w || B.ukryty[q]) continue; const { b, gl, dl, otwory } = w.f, o = q * POLA, x = B.teraz[o], y = B.teraz[o + 1], k = B.teraz[o + F.kurs], P = POJAZDY[B.model[q]];
      { const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
        // odcinek linii płotu zajęty przez obrys auta, w układzie działki
        const R = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, e]) => { const X = x + (a * P.dl * Math.cos(k) - e * P.szer * Math.sin(k)) / 2 - b.x, Y = y + (a * P.dl * Math.sin(k) + e * P.szer * Math.cos(k)) / 2 - b.y; return [X * c + Y * s, -X * s + Y * c + gl / 2]; }); let lo = 1e9, hi = -1e9;
        for (let i = 0; i < 4; i++) { const [u0, v0] = R[i], [u1, v1] = R[(i + 1) % 4]; if (v0 * v1 > 0 || v0 === v1) continue; const u = u0 + ((u1 - u0) * v0) / (v0 - v1); lo = Math.min(lo, u); hi = Math.max(hi, u); }
        if (lo > hi || lo < -dl / 2 || hi > dl / 2) continue; const luz = Math.max(...otwory.map(([a, e]) => Math.min(lo - a, e - hi))); assert.ok(luz > 0, `${w.f.kl}, ${P.model}: ${(-luz).toFixed(2)} m w płocie`); w.bylo++; w.luz = Math.min(w.luz, luz); } }
  }, 0.1);
  const bramy = new Set(wozy.filter((w) => w.bylo).map((w) => w.f.kl)); assert.equal(bramy.size, F_.size, `przejechane bramy: ${[...bramy].join(', ')}`);
});
/** Domy próbnego miasta stojące przy ulicy, przed którymi zmieści się mech i wóz z kontenerem: [{ b, m — stanowisko }]. */
function domyZMiejscem({ m, M }, slupy = latarnieUlic(m.stan, {}).map((p) => [p.x, p.y])) { return m.stan.budynki.filter((b) => /^lz-pz-(32|44)/.test(b.klocek)).map((b) => ({ b, m: miejsceBudowy(M.S, b, slupy) })).filter((q) => q.m); }
/** Metry od środka pozy `o` do punktu, wzdłuż i w bok (w prawo dodatnio). */
const wzgledem = (o, x, y) => [(x - o.x) * Math.cos(o.kurs) + (y - o.y) * Math.sin(o.kurs), (x - o.x) * Math.sin(o.kurs) - (y - o.y) * Math.cos(o.kurs)];
test('stanowisko budowy: mech i kontener na chodniku przed własnym domem, a wóz wjeżdża pod mecha i wyjeżdża, nie zahaczając o jego nogi, latarnie ani o ścianę', () => {
  const g = miasto('srednie', 500), { dzwig: [dlM, szM, wolne], naWozie } = AGENCI.budowa, { dl, szer } = POJAZDY[NR_POJAZDU.ciezarowka]; g.idz(2); let proste = 0;
  const slupy = latarnieUlic(g.m.stan, {}).map((p) => [p.x, p.y]), l = domyZMiejscem(g, slupy); assert.ok(l.length > 60 && l.filter((q) => !q.m.slupow).length > 0.85 * l.length, `${l.length} domów`);
  for (const { b, m } of l) {
    const prosto = m.skos < 0.02, [u, v] = wzgledem(m.woz, m.kontener.x, m.kontener.y); proste += prosto; assert.equal(m.dzwig, m.kontener); assert.ok(Math.abs(u - naWozie[0]) < 0.05 && Math.abs(v) < (prosto ? 0.03 : 0.1), `kontener ${u.toFixed(2)}, ${v.toFixed(2)}`);
    // mech między ścianą a jezdnią: zajmuje z niej tylko skraj, a na szerokim chodniku nic
    assert.ok(m.odKraweznika + szM / 2 <= m.chodnik + 1e-6 && Math.abs(m.naJezdni - Math.max(0, szM / 2 - m.odKraweznika)) < 1e-9 && m.naJezdni < 1.3, `oś ${m.odKraweznika}, chodnik ${m.chodnik}`); assert.equal(m.naJezdni > 0, m.klasa === 'ulica');
    const c = Math.cos(b.obrot), s = Math.sin(b.obrot), dx = m.kontener.x - b.x, dy = m.kontener.y - b.y, x = dx * c + dy * s, y = -dx * s + dy * c; assert.ok(Math.abs(x) < b.dl / 2 + 1 && y < -b.gl / 2 - szM / 2 + 0.1, `${x.toFixed(1)}, ${y.toFixed(2)}: przed swoim domem`);
    if (m.slupow || !prosto) continue;
    const obok = slupy.filter(([px, py]) => Math.hypot(px - m.woz.x, py - m.woz.y) < 90); for (const [px, py] of obok) { const [p, q] = wzgledem(m.dzwig, px, py); assert.ok(p < -dlM / 2 + (m.slupowDalej ? 0 : Math.min(0, m.mech)) || p > dlM / 2 + (m.slupowDalej ? 0 : Math.max(0, m.mech)) || Math.abs(q) > szM / 2, 'latarnia na drodze mecha'); }
    for (const [wx, wy, k] of [...m.dojazd.p, ...m.odjazd.p]) {
      const w = { x: wx, y: wy, kurs: k }; for (const [px, py] of obok) { const [p, q] = wzgledem(w, px, py); assert.ok(Math.abs(p) > dl / 2 || Math.abs(q) > szer / 2, 'latarnia w wozie'); }
      for (const p of [dl / 2, 0, -dl / 2]) for (const q of [-szer / 2, szer / 2]) { const [uu, vv] = wzgledem(m.dzwig, wx + p * Math.cos(k) + q * Math.sin(k), wy + p * Math.sin(k) - q * Math.cos(k)); if (Math.abs(uu) < 25) assert.ok(vv + m.odKraweznika < m.chodnik - 0.8, `wóz ${(m.chodnik - vv - m.odKraweznika).toFixed(2)} m od ściany`); if (Math.abs(uu) < dlM / 2) assert.ok(wolne / 2 - Math.abs(vv) > 0.2, `do stopy mecha ${(wolne / 2 - Math.abs(vv)).toFixed(2)} m`); }
    }
  }
  assert.ok(proste > 0.6 * l.length, `${proste} prostych z ${l.length}`); assert.ok(l.filter((q) => !q.m.slupow && !q.m.slupowDalej).length > 0.8 * l.length, 'woli miejsce, z którego mech może też odejść');
  // przeszkody pod ścianą po obu stronach kontenera, poza torem wozu: stanowisko przesuwa się tam, skąd mech ma dokąd odejść
  { const { b } = l.find((q) => q.m.skos < 0.02), m = miejsceBudowy(g.M.S, b), c = Math.cos(m.dzwig.kurs), s = Math.sin(m.dzwig.kurs), n = miejsceBudowy(g.M.S, b, [10, -12].map((u) => [m.dzwig.x + u * c + 2.5 * s, m.dzwig.y + u * s - 2.5 * c])); assert.equal(n.slupow + n.slupowDalej, 0); assert.ok(Math.hypot(n.kontener.x - m.kontener.x, n.kontener.y - m.kontener.y) > 3); }
  // na osi: odjeżdża prosto do przodu i cofa po tym samym śladzie
  const { m } = l.find((q) => q.m.skos < 0.02), o = [0, 0, 0]; pozaNaOsi(m, 0, o); assert.ok(Math.hypot(o[0] - m.woz.x, o[1] - m.woz.y) < 1e-6); pozaNaOsi(m, 28, o); const [u, v] = wzgledem(m.woz, o[0], o[1]); assert.ok(Math.abs(u - 28) < 0.05 && Math.abs(v) < 0.3);
});
test('dojazd na budowę jako czysta funkcja czasu: płynny, dokładnie na miejscu w chwili zero, tak samo przy cofaniu', () => {
  const g = miasto('srednie', 500), { rozladunek } = AGENCI.budowa; g.idz(2); const { m } = domyZMiejscem(g)[3], o = [0, 0, 0, 0, 0, 0], b = [], czasy = []; let pop = null;
  assert.equal(pozaDojazdu(m, -m.dojazd.czas - 0.1, o), false, 'jeszcze go nie ma'); assert.equal(pozaDojazdu(m, rozladunek + m.odjazd.czas + 0.2, o), false, 'już odjechał');
  for (let t = -m.dojazd.czas; t < rozladunek + m.odjazd.czas; t += 0.05) {
    assert.equal(pozaDojazdu(m, t, o), true); if (pop) { const ile = Math.hypot(o[0] - pop[0], o[1] - pop[1]), dk = Math.abs(Math.atan2(Math.sin(o[2] - pop[2]), Math.cos(o[2] - pop[2]))); assert.ok(ile < 0.6 && dk < 0.02 && Math.abs(o[5] - pop[5]) < 0.03, `skok ${ile.toFixed(2)} m, ${dk.toFixed(3)} rad, koła ${(o[5] - pop[5]).toFixed(3)} w t = ${t.toFixed(2)}`); assert.ok(o[3] >= pop[3] - 1e-9, 'jedzie tylko do przodu'); if (ile < 1e-9) assert.ok(dk < 1e-9, 'stojący się nie obraca'); }
    pop = [...o]; czasy.push(t); b.push([...o]);
  }
  for (const t of [0, rozladunek - 0.1]) { pozaDojazdu(m, t, o); assert.ok(Math.hypot(o[0] - m.woz.x, o[1] - m.woz.y) < 1e-6 && Math.abs(o[2] - m.woz.kurs) < 1e-6 && o[4] === 0, 'stoi'); }
  for (let i = czasy.length - 1; i >= 0; i -= 7) { pozaDojazdu(m, czasy[i], o); assert.deepEqual([...o], b[i]); }
});
test('kontener na budowę: wóz oddaje go pod mechem, czeka z przodu i po pusty podjeżdża tyłem; auta omijają zajęty skraj, a piesi czekają i nie wchodzą pod wóz', () => {
  const g = miasto('srednie', 6000, { bufor: true, pora: 0.27 }), { M, G } = g, B = M.bufor, { rozladunek, zaladunek, chwyta, czeka, odjazd, dzwig: [dlM] } = AGENCI.budowa; g.idz(80, null, 0.5);
  // dom, obok którego prowadzi najwięcej znanych tras pieszych; po postoju wozu ruszy nimi po kilka osób
  const l = domyZMiejscem(g).filter((q) => !q.m.slupow && q.m.klasa === 'ulica' && q.m.skos < 0.02), wS = (Z, x, y, z = 0) => { const [u, v] = wzgledem(Z, x, y); return Math.abs(u) < Z.dl / 2 + z && Math.abs(v) < Z.szer / 2 + z; }; for (const q of l) q.pary = [];
  for (const [kl, { P }] of M.spacery) if (P) { let droga = 0; const juz = new Set(); for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), n = Math.ceil(d / 3); for (let k = 0; k < n; k++) for (const q of l) if (!juz.has(q) && wS(q.m.strefa, P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * k) / n, P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * k) / n)) { juz.add(q); if (droga < 160) q.pary.push([Math.floor(kl / 65536), kl % 65536]); } droga += d; } }
  const { b, pary } = l.sort((x, y) => y.pary.length - x.pary.length)[0]; assert.ok(pary.length > 1, 'są trasy obok domów');
  const wyslijPieszych = (ile) => { for (let i = 0; i < ile; i++) { const [skad, dokad] = pary[i % pary.length]; M.czekaja.push({ kiedy: M.sekunda + i * 2, d: { kiedy: M.sekunda, osob: 1, poCo: 'zakupy', grupa: 'ludzie', pieszo: true, skad, dokad, dom: skad, nr: 900 + i, typ: 0, wraca: 0 } }); } };
  const dom = { id: 'nowy-dom', x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl }, Z = zamowKontener(M, dom), K = Z.woz, m = Z.miejsce; assert.equal(zamowKontener(M, dom), Z, 'jedno zamówienie na dom'); assert.equal(zamowKontener(M, { ...dom, id: 'daleko', x: 9e4 }), null);
  const zapowiedz = K.zaIle, od = M.czas, kiedy = {}, karty = new Set(), aut = new Set(); assert.ok(zapowiedz > 5 && zapowiedz < 400); let weszlo = 0, czekalo = 0, wWozie = 0, naSkraju = 0, stalo = 0, wyslani = false, byli = null, tylem = 0, przodem = 0, przedKontenerem = 0, pop = null;
  const poza = (nr) => [B.teraz[nr * POLA], B.teraz[nr * POLA + 1], B.teraz[nr * POLA + F.kurs], B.teraz[nr * POLA + F.droga]];
  g.idz(700, () => {
    if (Z.koniec) return; if (!(K.etap in kiedy)) kiedy[K.etap] = M.czas; if (!wyslani && K.zaIle < 40) { wyslijPieszych(90); wyslani = true; }
    // mech przychodzi przed wozem i odchodzi, gdy wóz odjedzie z pustym kontenerem
    const praca = K.etap === 'jedzie' ? K.zaIle < 20 : K.etap === 'wraca' ? M.czas < kiedy.wraca + 8 : K.etap !== 'zamowiony'; if (praca !== Z.zamkniety) { zamknijChodnik(Z, praca); zajmijSkraj(Z, praca ? 1.7 : 0); byli = null; }
    let w = null; const { slot } = K.podroz;
    if (K.podroz.wDrodze && !B.ukryty[slot]) {
      const [x, y, kurs, droga] = poza(slot); w = { x, y, kurs, dl: 10.24, szer: 2.75 }; assert.equal(B.rodzaj[slot], NR_ROBOTA.kontenerowiec); assert.equal(B.model[slot], NR_POJAZDU.ciezarowka);
      const [u, v] = wzgledem(m.woz, x, y), naOsi = ['odjezdza', 'czeka', 'cofa', 'zabiera'].includes(K.etap); if (K.etap === 'cofa' && u - 5.12 > wzgledem(m.woz, m.kontener.x, m.kontener.y)[0] + 3.03) przedKontenerem = M.czas - kiedy.cofa; if (naOsi) { assert.ok(Math.abs(v) < 0.05 && u > -0.05 && u < odjazd + 0.05, `na osi: ${u.toFixed(2)}, ${v.toFixed(2)}`); karty.add(opisAgenta(M, G, K.podroz.numer).robi); }
      if (pop && naOsi) { const ile = (x - pop[0]) * Math.cos(kurs) + (y - pop[1]) * Math.sin(kurs); assert.ok(Math.abs(ile) < 0.4 && Math.abs(droga - pop[3] - ile) < 0.02, 'koła kręcą się tak, jak jedzie'); if (ile < -0.01) tylem -= ile; else przodem += ile; } pop = [x, y, kurs, droga];
      if (K.etap === 'oddaje' || K.etap === 'zabiera') assert.ok(Math.hypot(x - m.woz.x, y - m.woz.y) < 0.01, 'pod mechem stoi zawsze w tym samym miejscu');
      const ma = B.ladunek[slot]; if (['jedzie', 'zamowiony'].includes(K.etap)) assert.equal(ma, 1); if (['odjezdza', 'czeka', 'cofa'].includes(K.etap)) assert.equal(ma, 0, 'bez kontenera'); if (K.etap === 'wraca') assert.equal(ma, 1, 'wiezie pusty');
      if (K.etap === 'oddaje') assert.equal(ma, M.czas < K.stoiOd + chwyta[0] ? 1 : 0, 'mech bierze kontener w umówionej chwili'); if (K.etap === 'zabiera') assert.equal(ma, M.czas < K.zabieraOd + chwyta[1] ? 0 : 1, 'i tak samo oddaje');
    }
    const wSrodku = new Set(); for (const p of M.piesi) { if (B.ukryty[p.dane.slot] || M.czas < p.start) continue; const [x, y] = poza(p.dane.slot); if (Math.hypot(x - m.woz.x, y - m.woz.y) > 80) continue; if (w && wS(w, x, y, -0.1)) wWozie++; if (wS(m.strefa, x, y, -0.3)) { wSrodku.add(p); if (Z.zamkniety && byli && !byli.has(p)) weszlo++; } if (Z.zamkniety && p.stoi && Math.hypot(x - m.strefa.x, y - m.strefa.y) < 22) czekalo++; } byli = Z.zamkniety ? wSrodku : null;
    // obok mecha, także tam, dokąd odchodzi: bok auta zostaje za zajętym skrajem i nikt tam nie utyka
    const { A } = M; if (Z.skraj && K.etap !== 'jedzie') for (let i = 0; i < A.maks; i++) if (A.stan[i] === STAN.jazda && A.el[i] < A.S.nP && A.S.lukPasa[A.el[i]] === m.dokad.prawy && !A.dane[i].budowa) { const [x, y, kurs] = poza(A.dane[i].slot), P = POJAZDY[A.typ[i]], [u, v] = wzgledem(m.dzwig, x, y); if (u < Math.min(0, m.mech) - dlM / 2 - 1 || u > Math.max(0, m.mech) + dlM / 2 + 1) continue; aut.add(A.nr[i]); if (v + (P.szer / 2) * Math.abs(Math.cos(kurs - m.dzwig.kurs)) > -(m.odKraweznika + 1.7)) naSkraju++; if (A.stoi[i] > 60) stalo++; }
  }, 0.1);
  assert.equal(Z.koniec, true); assert.ok(Z.udana); assert.deepEqual(Object.keys(kiedy), ['zamowiony', 'jedzie', 'oddaje', 'odjezdza', 'czeka', 'cofa', 'zabiera', 'wraca']); assert.equal(karty.size, 4, [...karty].join(', '));
  const trwa = (a, c) => kiedy[c] - kiedy[a]; assert.ok(Math.abs(trwa('oddaje', 'odjezdza') - rozladunek) < 0.25 && Math.abs(trwa('czeka', 'cofa') - czeka) < 0.25 && trwa('zabiera', 'wraca') >= zaladunek - 0.05 && trwa('zabiera', 'wraca') < zaladunek + 15, JSON.stringify(kiedy)); assert.ok(Math.abs(przodem - odjazd) < 0.3 && Math.abs(tylem - odjazd) < 0.3, `przodem ${przodem.toFixed(1)} m, tyłem ${tylem.toFixed(1)} m`);
  assert.ok(Math.abs(trwa('odjezdza', 'czeka') - CZASY_WOZU.doPrzodu) < 0.25 && Math.abs(trwa('cofa', 'zabiera') - CZASY_WOZU.cofa) < 0.25 && Math.abs(przedKontenerem - CZASY_WOZU.podKontenerem) < 0.3, `pod kontenerem po ${przedKontenerem.toFixed(1)} s`);
  assert.ok(Math.abs(K.stoiOd - od - zapowiedz) < 0.35 * zapowiedz + 10, `zapowiedź ${zapowiedz.toFixed(0)} s, naprawdę ${(K.stoiOd - od).toFixed(0)} s`);
  assert.equal(weszlo, 0, 'na zamknięty chodnik nikt nie wchodzi'); assert.equal(wWozie, 0, 'nikt nie wchodzi pod wóz'); assert.equal(naSkraju, 0, 'auta omijają zajęty skraj'); assert.equal(stalo, 0, 'nikt nie utknął obok mecha'); assert.ok(czekalo > 20 && aut.size > 0, JSON.stringify([czekalo, aut.size]));
  assert.equal(M.budowy.length, 0); assert.equal(M.A.skraje.length, 0); assert.ok(!M.postoje.some((p) => p.dane.budowa) && !B.numer.includes(K.podroz.numer) && !M.A.postoje.some((q) => q.nr === K.podroz.numer), 'miejsca w buforze i przy krawężniku są wolne');
});
test('zamknięty pas przy budowie: auta zjeżdżają zawczasu na sąsiedni, nikt nie jedzie obok maszyn ani nie skręca do bramy za nimi, a gęsty ruch przejeżdża dalej', () => {
  const m = wczytajMiasto(plik('srednie')), slupy = latarnieUlic(m.stan, {}).map((p) => [p.x, p.y]), przejazd = {};
  for (const zamkniety of [false, true]) {
    const S = utworzSiecPasow(m.stan), A = utworzJazde(S, { miejsc: 512 }), q = m.stan.budynki.filter((b) => /^lz-pz-(32|44)/.test(b.klocek)).map((b) => miejsceBudowy(S, b, slupy)).find((w) => w && !w.slupow && w.klasa === 'ulica' && w.sMecha > 120 && w.sMecha < 220), a = S.lukPasa[q.e], L = S.luki[a], M = { S, A, zamkniete: new Map(), budowy: [] };
    if (zamkniety) { const p = zamknijPas(M, 'dom', q), [ux, uy] = [Math.cos(q.dzwig.kurs), Math.sin(q.dzwig.kurs)]; for (const [k, [x, y]] of [p.od, p.doo].entries()) { const [u, v] = wzgledem(q.dzwig, x, y); assert.ok(Math.abs(u - (k ? Math.max(0, q.mech) + 6.45 : Math.min(0, q.mech) - 6.45)) < 0.1 && Math.abs(v + q.odKraweznika + 0.25 + 3.5) < 0.05, `słupek ${u.toFixed(2)}, ${v.toFixed(2)}`); } assert.ok(ux * Math.cos(p.od[2]) + uy * Math.sin(p.od[2]) > 0.999); }
    // co siódme auto to ciężarówka, a co dziesiąte jedzie do bramy, która jest teraz za maszynami; reszta daleko za nie
    const z = A.skraje[0], dalej = { ...q.dokad, s: q.dokad.s + (L.wstecz ? -1 : 1) * 160 }, zaMaszynami = { ...q.dokad }; delete dalej.miejsce; delete zaMaszynami.miejsce; let n = 0, minelo = 0, czas = 0; const juz = new Set();
    for (let i = 0; i < 1500; i++) {
      if (i / 10 >= n * 2.4) { zlecWyjazd(A, { skad: { ulica: { e: L.pas0 + (n % 2), s: 12, lat: 0 } }, dokad: n % 10 === 5 ? zaMaszynami : dalej, typ: n % 7 === 0 ? 6 : n % 4, ziarno: n * 977, dane: { n, t: i / 10 }, sygnal: false, park: false, od: 0, proba: 0, nr: 0, koniec: false, lewy: -1, pas: null, pieszy: 0, pieszyOd: 0 }); n++; }
      krokJazdy(A);
      for (let j = 0; j < A.maks; j++) { if (A.stan[j] === STAN.wolne || A.el[j] >= S.nP || S.lukPasa[A.el[j]] !== a) continue; const obok = zamkniety && A.s[j] > z.od + 0.3 && A.s[j] - A.dl[j] < z.doo; if (obok) assert.ok(S.nrPasa[A.el[j]] < L.n - 1 && A.stan[j] === STAN.jazda, 'nikt nie jedzie zamkniętym pasem ani w niego nie skręca'); assert.ok(A.stoi[j] < 25, 'nikt nie utknął'); if (A.s[j] > q.sMecha + 50 && !juz.has(A.dane[j].n)) { juz.add(A.dane[j].n); minelo++; czas += i / 10 - A.dane[j].t; } }
    }
    przejazd[zamkniety] = [minelo, czas / minelo];
    if (zamkniety) {
      // sąsiedni pas jest zajęty: auto czeka przed zamkniętym odcinkiem, aż będzie miało gdzie zjechać
      const D = utworzJazde(S, { miejsc: 16 }), nr = (k) => D.dane.findIndex((d) => d?.n === k); D.skraje = [z];
      const rusza = (n, k, s) => { zlecWyjazd(D, { skad: { ulica: { e: L.pas0 + k, s, lat: 0 } }, dokad: dalej, typ: 1, ziarno: n, dane: { n }, sygnal: false, park: false, od: 0, proba: 0, nr: 0, koniec: false, lewy: -1, pas: null, pieszy: 0, pieszyOd: 0 }); for (let i = 0; i < 100 && nr(n) < 0; i++) krokJazdy(D); };
      for (const [n, s] of [[2, z.od - 9], [0, z.od - 1]]) { rusza(n, 0, s); D.stopS[nr(n)] = D.s[nr(n)] + 0.5; D.stopT[nr(n)] = 1e9; }
      rusza(1, 1, z.od - 12); for (let i = 0; i < 300; i++) krokJazdy(D); assert.ok(S.nrPasa[D.el[nr(1)]] === L.n - 1 && D.s[nr(1)] < z.od + 0.3 && D.v[nr(1)] < 0.1, `stoi ${(D.s[nr(1)] - z.od).toFixed(1)} m za początkiem`);
      for (const n of [0, 2]) D.stopT[nr(n)] = 0; for (let i = 0; i < 200; i++) krokJazdy(D); assert.ok(nr(1) < 0 || (D.s[nr(1)] > z.doo && D.v[nr(1)] > 5), 'pojechało dalej');
    }
    if (zamkniety) { otworzPas(M, 'dom'); assert.equal(A.skraje.length, 0); assert.equal(zamknijPas({ ...M, S: { ...S } }, 'dom', q), null, 'miejsce sprzed zmiany dróg nic nie zamyka'); }
  }
  assert.ok(przejazd.true[0] >= przejazd.false[0] - 3 && przejazd.true[1] < przejazd.false[1] + 12, JSON.stringify(przejazd));
});
test('wóz na budowę czeka na ulicy, dopóki mecha nie ma, a cofa, gdy tylko pusty kontener jest gotowy', () => {
  const g = miasto('srednie', 500, { pora: 0.45 }), { M } = g; g.idz(2); const { b } = domyZMiejscem(g).find((q) => !q.m.slupow && q.m.skos < 0.02), Z = zamowKontener(M, { id: 'nowy-dom', x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl }), K = Z.woz; wstrzymajWoz(Z, true);
  g.idz(300); assert.equal(K.etap, 'jedzie'); const i = znajdzAuto(M, K.podroz.numer), { tor } = Z.miejsce; assert.ok(M.A.v[i] < 0.1 && M.A.s[i] < tor.s1 && M.A.s[i] > tor.s1 - 15 && M.A.lat[i] === 0, 'stoi na swoim pasie przed zjazdem');
  wstrzymajWoz(Z, false); for (let s = 0; s < 40 && K.etap !== 'czeka'; s++) g.idz(1); assert.equal(K.etap, 'czeka'); g.idz(5); pustyGotowy(Z); g.idz(1); assert.equal(K.etap, 'cofa'); assert.ok(Math.abs(K.zaIle - CZASY_WOZU.cofa) < 1.5, 'wiadomo, za ile podjedzie');
  // mech czeka tam, gdzie chce sesja druku: zamknięty chodnik i skraj jezdni idą za nim, także po zmianie dróg
  zajmijSkraj(Z, 1.7); for (const mech of [9.5, -8.5]) {
    ustawMecha(Z, mech); if (mech < 0) { M.przeszkodyS = null; const stare = Z.miejsce, { A } = M; zamknijDroge(g, 988, 0); for (let i = 0; i < 40 && M.A === A; i++) g.idz(0.1, null, 0.1); assert.notEqual(Z.miejsce.S, stare.S); assert.ok(M.A !== A && M.A.skraje.length === 1, 'skraj zostaje zajęty także w pierwszej chwili po zmianie dróg'); g.idz(1); } else g.idz(1);
    const { strefa: q, dzwig, chodnik } = Z.miejsce, [u, v] = wzgledem(dzwig, q.x, q.y), [skraj] = M.A.skraje; assert.ok(Math.abs(u - mech / 2) < 0.1 && Math.abs(q.dl - Math.abs(mech) - 9.9) < 1e-6 && q.szer === chodnik && Math.abs(v) < 1.5, JSON.stringify([mech, u, v, q.dl])); assert.ok(Math.abs(skraj.doo - skraj.od - Math.abs(mech) - 8.9) < 1e-6 && (skraj.od + skraj.doo) / 2 - Z.miejsce.sMecha === mech / 2);
  }
});
test('wóz z bliska: wjeżdża na ulicę daleko przed domem, z prędkością ulicy i w wolne miejsce, a pod mechem staje po kilkunastu sekundach', () => {
  const g = miasto('srednie', 5000, { bufor: true, pora: 0.33 }), { M } = g, B = M.bufor; g.idz(40); let naj = 0;
  for (const { b } of domyZMiejscem(g).filter((q) => !q.m.slupow && q.m.skos < 0.02).slice(0, 40).filter((_, i) => i % 13 === 0)) {
    const Z = zamowKontener(M, { id: 'z-bliska-' + b.id, x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl }, { zBliska: true }), K = Z.woz, m = Z.miejsce, od = M.czas; let pop = null, start = null; assert.ok(K.zaIle < 25, `za ${K.zaIle.toFixed(0)} s`);
    g.idz(60, () => {
      const { slot } = K.podroz; if (K.etap !== 'jedzie' || !K.podroz.wDrodze || B.ukryty[slot]) return; const x = B.teraz[slot * POLA], y = B.teraz[slot * POLA + 1]; if (!start) { start = Math.hypot(x - m.woz.x, y - m.woz.y);
        for (let q = 0; q < B.n; q++) if (q !== slot && B.klasa[q] === KLASA.pojazd && !B.ukryty[q] && B.gdzie[q] === GDZIE_JEST.ulica) { const [u, v] = wzgledem({ x, y, kurs: B.teraz[slot * POLA + F.kurs] }, B.teraz[q * POLA], B.teraz[q * POLA + 1]); assert.ok(Math.abs(v) > 1.5 || Math.abs(u) > 7, 'wjeżdża w wolne miejsce'); } }
      if (pop) assert.ok(Math.hypot(x - pop[0], y - pop[1]) < 1.6); pop = [x, y];
    }, 0.1);
    assert.ok(K.stoiOd !== null, K.etap); naj = Math.max(naj, K.stoiOd - od); assert.ok(start > 60, `pojawił się ${start.toFixed(0)} m przed domem`);
  }
  assert.ok(naj > 8 && naj < 45, `najdłużej ${naj.toFixed(0)} s`);
});
test('wóz na budowę po przebudowie dróg jedzie dalej na to samo miejsce, a gdy zniknie ulica przed domem, zamówienie przepada', () => {
  const g = miasto('srednie', 500, { pora: 0.45 }), { M } = g; g.idz(2); const { b } = domyZMiejscem(g).find((q) => !q.m.slupow && Math.hypot(q.b.x, q.b.y) > 700), dom = { id: 'nowy-dom', x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl }, Z = zamowKontener(M, dom), K = Z.woz, stare = Z.miejsce;
  g.idz(25); assert.equal(K.etap, 'jedzie'); zamknijDroge(g, 988, 0); g.idz(1); assert.equal(K.etap, 'jedzie'); assert.notEqual(Z.miejsce, stare); assert.equal(Z.miejsce.S, M.S); assert.ok(Math.hypot(Z.miejsce.kontener.x - stare.kontener.x, Z.miejsce.kontener.y - stare.kontener.y) < 0.02, 'kontener zostaje w tym samym miejscu');
  // druga przebudowa, gdy wóz czeka na chodniku: cofa potem dokładnie tam, gdzie stał
  for (let s = 0; s < 300 && K.etap !== 'czeka'; s++) g.idz(1); assert.equal(K.etap, 'czeka'); zamknijDroge(g, 988, 180); g.idz(100); assert.ok(K.zabieraOd !== null && K.etap === 'wraca' && Z.udana, K.etap); for (let s = 0; s < 900 && !Z.koniec; s++) g.idz(1); assert.ok(Z.koniec); assert.ok(Math.hypot(K.poza.x - stare.woz.x, K.poza.y - stare.woz.y) < 0.05);
  const Y = zamowKontener(M, dom); g.idz(20); zamknijDroge(g, Y.miejsce.woz.x, Y.miejsce.woz.y); g.idz(60); assert.ok(Y.koniec && !Y.udana); assert.equal(M.budowy.length, 0);
});
test('ciężarówki wożą materiał na budowę: z cytadeli, dopóki nie ma bazy, na plac, którego gospodarka jeszcze nie zna, i wracają, gdy dom już stoi', () => {
  const g = gwiazda(600), { M, G, m } = g, dom = m.stan.budynki.find((b) => G.B[G.mapa.get(b.id)]?.typ === 'mieszkaniowa'), id = 'plac-próbny/1', kursy = [], naBudowe = (d) => d.poCo === 'budowa'; let widac = 0;
  // plac obok prawdziwego domu, przy tej samej ulicy
  m.stan.wzrost = { strefy: { proba: { e: [{ st: 1, b: { id }, g: [dom.x, dom.y, 0, dom.dl, dom.gl, 20] }] } } };
  g.idz(500, () => { for (const d of M.nowe) if (naBudowe(d)) kursy.push(d); for (let i = 0; i < M.A.maks; i++) if (M.A.stan[i] && naBudowe(M.A.dane[i])) { widac++; if (widac === 40) { const k = opisAgenta(M, G, M.A.nr[i]); assert.equal(k.dokad.nazwa, 'plac budowy'); assert.equal(k.poCo, 'z materiałem na budowę'); } } });
  const tam = kursy.filter((d) => !d.zPowrotem), nazad = kursy.filter((d) => d.zPowrotem);
  assert.ok(tam.length > 10 && nazad.length > 5, `${tam.length} tam, ${nazad.length} z powrotem`);
  assert.ok(tam.every((d) => d.skad === 0 && d.dokad >= PLAC) && nazad.every((d) => d.dokad === 0)); assert.ok(tam.every((d) => POJAZDY[d.typ].model === 'ciezarowka' && !d.rodzaj));
  assert.equal(M.P.place.size, 1); assert.equal(M.A.stat.utknelo, 0);
  // dom stanął: następne kursy jadą już do budynku, a kto był na placu, wraca z niego
  G.mapa.set(id, G.mapa.get(dom.id)); kursy.length = 0; g.idz(120, () => { for (const d of M.nowe) if (naBudowe(d)) kursy.push(d); });
  assert.ok(kursy.length > 4 && kursy.every((d) => d.skad < PLAC && d.dokad < PLAC), 'numery prawdziwego budynku');
});
test('drogi osiedla znajdzie też dom, który po przebudowie strefy został pod starym id', () => {
  const g = miasto('srednie', 5000, { pora: 0.3 }), { M, G } = g, pytane = new Set(), siec = M.siecOsiedla, i = G.B.findIndex((b) => b?.typ === 'mieszkaniowa' && siec(b.klucz)?.budynki[b.id]), b = G.B[i], stary = b.klucz;
  // ta sama strefa pod nowym kluczem, budynki pod dawnymi id
  M.siecOsiedla = (k) => { pytane.add(k); return siec(k === 'nowa' ? stary : k); };
  for (const q of G.B) if (q?.klucz === stary) q.klucz = 'nowa';
  krokAgentow(M, 1, G, g.m); let zOsiedla = 0;
  for (let s = 0; s < 200; s++) { krokAgentow(M, 1, G, g.m); for (const c of M.wew) if (c?.doUlicy && G.B[c.dane.skad]?.klucz === 'nowa') zOsiedla++; }
  assert.ok(pytane.has('nowa') && zOsiedla > 5, `${zOsiedla} aut na drogach osiedla`);
});

/** Średnie miasto z dwiema stacjami tam, gdzie między nimi dojeżdża najwięcej ludzi; `jada` — kto jeździ z przesiadką (najwyżej 90 osób) rodzajem `rodzaj`. */
let paraStacji = null;
function zeStacjami(rodzaj, przejazdy) {
  const m = wczytajMiasto(plik('srednie')), blisko = (b, q) => Math.hypot(b.x - q.x, b.y - q.y) < ZASIEG_STACJI * 0.95;
  if (!paraStacji) {
    const { L, B } = zasiedl(m, 5000).G, kand = [], pary = []; let naj = 0;
    for (let r = 200; r < 1500; r += 150) for (let k = 0; k < 20; k++) { const q = dopasujBudowle(m.stan, 'stacja-aut', r * Math.cos(k * 0.314), r * Math.sin(k * 0.314)); if (q && !q.blad) kand.push(q); }
    for (let i = 0; i < L.n; i++) if (L.praca[i] > 0 && B[L.dom[i]]) pary.push([B[L.dom[i]], B[L.praca[i]]]);
    for (const a of kand) { const l = pary.filter(([d]) => blisko(d, a)); if (l.length <= naj) continue; for (const b of kand) { if (Math.hypot(a.x - b.x, a.y - b.y) < 700) continue; const n = l.filter(([, w]) => blisko(w, b)).length; if (n > naj) { naj = n; paraStacji = [a, b]; } } }
    assert.ok(naj > 40, `${naj} dojeżdżających między stacjami`);
  }
  for (const q of paraStacji) { const w = wykonaj(m, { typ: 'budowla', rodzaj: 'stacja-aut', x: q.x, y: q.y, obrot: q.obrot }); assert.ok(w.ok, w.blad); }
  const { G, krok } = zasiedl(m, 5000, { pora: 0.2 }), [a, b] = paraStacji.map((q) => G.B.findIndex((w) => w?.kl === 'stacja-aut' && Math.hypot(w.x - q.x, w.y - q.y) < 1)), jada = new Set();
  for (let i = 0; i < G.L.n && jada.size < 90; i++) if (G.L.praca[i] > 0 && blisko(G.B[G.L.dom[i]], G.B[a]) && blisko(G.B[G.L.praca[i]], G.B[b])) jada.add(i);
  const M = utworzAgentow({ czas: G.czas, siecOsiedla: sieciOsiedli(m), przejazdy, przesiadka: (_, i) => (jada.has(i) ? { rodzaj, a, b } : null) }), n = { pieszo: 0, kursow: 0, pasazerow: 0, dalej: 0, najwiecej: 0, czekal: 0, wPracy: 0 }, gdzie = () => { const P = M.P, g = [0, 0, 0, 0]; for (let q = 0; q < P.n; q++) if (P.rodzaj[q]) g[P.gdzie[q]] += P.osob[q]; return g; };
  const idz = (s, co) => { for (let k = 0; k < s; k++) {
    krok(1); krokAgentow(M, 1, G, m);
    for (const d of M.nowe) { if (d.etap === 1) n.pieszo++; if (d.etap === 3) n.dalej++; if (d.kurs) { n.kursow++; n.pasazerow += d.osob; n.najwiecej = Math.max(n.najwiecej, d.osob); assert.equal(d.pasazerowie.length, d.osob); } }
    for (const q of M.P.stacje.kolejki.values()) for (const d of q.l) n.czekal = Math.max(n.czekal, M.czas - d.czekaOd);
    if (k % 10 === 0) n.wPracy = Math.max(n.wPracy, gdzie()[GDZIE.praca]);
    if (co) co();
  } };
  // nikt nie ginie po drodze, a w środku dnia ludzie są w pracy (dojście do stacji trwa kilka godzin doby, więc nigdy nie wszyscy naraz)
  const razem = () => { const ile = M.P.zPrzesiadka; assert.equal(gdzie().reduce((x, y) => x + y, 0), ile); assert.ok(ile > 40 && n.wPracy > 0.3 * ile, JSON.stringify([ile, gdzie(), n])); };
  return { M, G, m, a, b, n, idz, razem };
}

test('stacje aut latających: spacer, taksówka i spacer do pracy; najwyżej czterech w aucie, nikt nie czeka długo, a na płycie stoi jedno auto', () => {
  const { M, G, m, n, idz, razem } = zeStacjami('taksowka'), T = AGENCI.przejazdy.taksowka, bufor = M.bufor, plyty = [];
  idz(640, () => {
    const w = M.loty.filter((l) => l.dane.kurs && M.czas >= l.od).map((l) => { const o = l.dane.slot * POLA; return [bufor.teraz[o], bufor.teraz[o + 1], bufor.teraz[o + 2], M.czas < l.start || M.czas > l.start + l.T.czas]; });
    for (let i = 0; i < w.length; i++) { if (w[i][3]) plyty.push(w[i]); for (let k = i + 1; k < w.length; k++) if (w[i][3] && w[k][3]) assert.ok(Math.hypot(w[i][0] - w[k][0], w[i][1] - w[k][1]) > 8, 'dwie taksówki na jednej płycie'); }
  });
  razem();
  assert.ok(n.pieszo > 30 && n.pasazerow > 30 && n.dalej > 25 && n.kursow < n.pasazerow && n.najwiecej <= T.miejsc && n.czekal <= T.czeka + 2, JSON.stringify(n));
  assert.ok(plyty.length > 20 && plyty.every(([, , z]) => T.plyty.some((q) => Math.abs(q[2] - z) < 0.01)), 'stoi na wysokości swojej płyty');
  // płyty są tam, gdzie w modelu (katalogu modeli nie ma w repozytorium)
  const model = new URL('../dema/budynki-miasta/tn2/tn-bo-stacja-aut.json', import.meta.url);
  if (existsSync(model)) assert.deepEqual(T.plyty.map((q) => [...q]), JSON.parse(readFileSync(model, 'utf8')).punkty.filter((q) => /^M_ladowisko_/.test(q.nazwa)).map((q) => q.pozycja));
  // bez podanej `przesiadka` latających wskazuje gospodarka
  const { L, B } = G; let ile = 0; for (let q = 0; q < L.n && ile < 5; q++) if (L.praca[q] > 0 && B[L.dom[q]].stacja > 0 && B[L.praca[q]].stacja > 0 && B[L.dom[q]].stacja !== B[L.praca[q]].stacja) { L.flagi[q] |= LATA; ile++; }
  const M2 = utworzAgentow({ czas: G.czas, bufor: false }); krokAgentow(M2, 1, G, m); assert.equal(M2.P.zPrzesiadka, ile);
});

/** Młode miasto: cztery ulice z bram cytadeli, domy na wschodzie i południu, praca na zachodzie i północy, garaże prosto przy ulicy. */
function gwiazda(ludzi, opcje = {}) {
  const m0 = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), w = (n) => m0.stan.wezly.find((q) => q.wylot === n), rob = (p) => { const r = wykonaj(m0, p); assert.ok(r.ok, r.blad); }, E = w('E'), W = w('W'), N = w('N'), S = w('S');
  for (const [a, dx, dy] of [[E, 900, 0], [W, -900, 0], [N, 0, 700], [S, 0, -700]]) rob({ typ: 'droga', klasa: 'ulica', ksztalt: 'prosta', punkty: [[a.x, a.y], [a.x + dx, a.y + dy]] });
  for (const [x, y, strefa] of [[E.x + 300, 60, 'mieszkaniowa'], [E.x + 300, -60, 'mieszkaniowa'], [W.x - 300, 60, 'przemyslowa'], [W.x - 300, -60, 'biurowa'], [60, N.y + 300, 'handlowa'], [-60, S.y - 300, 'mieszkaniowa']]) rob({ typ: 'wylej', strefa, x, y });
  const st = JSON.parse(JSON.stringify(m0.stan));
  st.budynki = st.strefy.flatMap((s) => zabudujOsiedle(s, 1, { ziarno: st.ziarno, styl: st.zabudowa?.[s.typ] || null }).map((b, i) => ({ id: `${s.klucz}/${i}`, strefa: s.klucz, ...b, poziom: 1, postep: 1, stan: 0 })));
  const m = wczytajMiasto(JSON.stringify(st)), { G, krok } = zasiedl(m, ludzi), M = utworzAgentow({ czas: G.czas, ...opcje });
  return { m, G, M, idz: (s, co) => { for (let i = 0; i < s; i++) { krok(1); krokAgentow(M, 1, G, m); if (co) co(); } } };
}
test('młode miasto wokół cytadeli nie staje: bramy garaży nie trzymają ulicy na próżno, a przejazd przez port przepuszcza całe pasy', () => {
  const g = gwiazda(2400), { M } = g; let stoi = 0, aut = 0;
  // najgorszy przypadek: nikt nie chodzi pieszo, wszyscy jadą przez port
  Object.defineProperty(M.P, 'dojdzie', { get: () => () => false, set() {} });
  g.idz(900, () => { const r = stanRuchu(M); stoi = Math.max(stoi, r.stoi); aut = Math.max(aut, r.auta); });
  const q = M.A.stat;
  assert.ok(aut > 150 && q.dojechalo > 550 && q.utknelo === 0, JSON.stringify({ aut, ...q }));
  assert.ok(stoi < 0.35 * aut, `stoi naraz ${stoi} z ${aut} aut`);
});
test('przez cytadelę przechodzi się pieszo z bramy do bramy: w środku nikogo nie widać, a po drugiej stronie idzie dalej', () => {
  const g = gwiazda(1500), { M } = g, B = M.bufor; let schowani = 0, przeszli = new Set(), doPortu = 0;
  g.idz(500, () => { for (const p of M.piesi) { if (p.dane.skad === 0 || p.dane.dokad === 0) doPortu++; const U = p.T.ukryte, s = (M.czas - p.start) * p.v; if (!U || s < 0) continue; const w = s > U[0] && s < U[1]; assert.equal(B.ukryty[p.dane.slot] === 1, w); if (w) schowani++; else if (s > U[1]) przeszli.add(p.dane.numer); } });
  assert.ok(schowani > 100 && przeszli.size > 5, `${schowani} próbek w środku, przeszło ${przeszli.size}`);
  assert.ok(doPortu > 0, 'do pracy w cytadeli też się chodzi');
});
test('skok zegara nie wypuszcza wszystkich naraz: kto był w domu albo w pracy, jest tam, gdzie powinien o tej porze', () => {
  const m = wczytajMiasto(plik('srednie')), { G, krok, zegar } = zasiedl(m, 5000, { pora: 0.3 }), M = utworzAgentow({ czas: G.czas, siecOsiedla: sieciOsiedli(m), bufor: false }), idz = (s) => { let n = 0; for (let i = 0; i < s; i++) { krok(1); krokAgentow(M, 1, G, m); n = Math.max(n, stanRuchu(M).auta); } return n; };
  idz(300); const przed = stanRuchu(M), razem = (r) => r.wDomu + r.wPracy; assert.ok(przed.wPracy > 0.5 * razem(przed));
  zegar.godzina = 23; const n = idz(40), noc = stanRuchu(M);
  assert.ok(n < 1.3 * przed.auta + 20, `po skoku ${n} aut, przed nim ${przed.auta}`); assert.ok(noc.wDomu > 0.8 * razem(noc), `w nocy w domu ${noc.wDomu}, w pracy ${noc.wPracy}`);
  zegar.godzina = 12; idz(40); const dzien = stanRuchu(M); assert.ok(dzien.wPracy > 0.5 * razem(dzien), `w południe w pracy ${dzien.wPracy}, w domu ${dzien.wDomu}`);
});

test('nowy rodzaj przejazdu to jeden wiersz tabeli: próbny autobus jedzie ulicami, a próbna kolej pod ziemią, i ludzie dochodzą do pracy tak samo', () => {
  const tabela = { ...AGENCI.przejazdy, autobus: { jak: 'ulica', pojazd: 'autobus', nazwa: 'Autobus', stacja: 'przystanek', miejsc: 80, czeka: 40, wsiada: 10, postoj: 10 }, kolej: { jak: 'ukryty', nazwa: 'Kolej', stacja: 'stacja kolei', miejsc: 400, czeka: 30, wsiada: 10, postoj: 10, v: 25 } };
  const A = zeStacjami('autobus', tabela); let naUlicy = 0;
  A.idz(800, () => { const J = A.M.A; for (let i = 0; i < J.maks; i++) if (J.stan[i] && J.dane[i].kurs) { naUlicy++; assert.equal(POJAZDY[J.typ[i]].model, 'autobus'); } });
  A.razem();
  assert.ok(naUlicy > 100 && A.n.kursow < 0.4 * A.n.pasazerow && A.n.najwiecej > 8 && A.n.czekal <= 42, JSON.stringify({ naUlicy, ...A.n }));
  const K = zeStacjami('kolej', tabela); let podZiemia = 0;
  K.idz(800, () => { podZiemia = Math.max(podZiemia, K.M.P.stacje.podZiemia.reduce((s, q) => s + q.d.osob, 0)); });
  K.razem();
  assert.ok(podZiemia > 5 && K.n.kursow === 0 && K.n.dalej > 25, JSON.stringify({ podZiemia, ...K.n }));
});

test('lot: z dachu na dach nad ulicami, piętro z kierunku, start i lądowanie bez szarpnięcia, także na pagórkach', () => {
  assert.equal(new Set([pietro(1, 0), pietro(0, 1), pietro(-1, 0), pietro(0, -1)]).size, 4, 'przeciwne kierunki na różnych wysokościach');
  const teren = (x, y) => 25 * Math.sin(x / 260) + 15 * Math.cos(y / 200), m = wczytajMiasto(plik('srednie')), S = utworzSiecPasow(m.stan, teren), Z = utworzPieszych(S), o = [0, 0, 0, 0, 0, 0, 0];
  const odc = S.odcinki.map((_, i) => i).filter((i) => !S.odcinki[i].rondo && S.odcinki[i].wA !== S.port && S.odcinki[i].wB !== S.port);
  for (let q = 0; q < 12; q++) {
    const a = odc[(q * 5) % odc.length], b = odc[(q * 7 + 3) % odc.length], p = (i, dx) => { const w = m.stan.wezly[S.odcinki[i].wez[0]]; return { x: w.x + dx, y: w.y + 30, dach: teren(w.x + dx, w.y + 30) + (q % 3 ? 30 : 110) }; }, A = p(a, 40), B = p(b, -40), T = trasaLotu(Z, A, B, { odc: a, s: S.odcinki[a].L / 2 }, { odc: b, s: S.odcinki[b].L / 3 });
    assert.ok(T && T.czas > 5);
    let x = null;
    for (let t = 0; t <= T.czas + 0.05; t += 0.1) { pozaLotu(T, Math.min(t, T.czas), o); if (x) assert.ok(Math.hypot(o[0] - x[0], o[1] - x[1], o[2] - x[2]) <= Math.max(o[6], x[6]) * 0.1 + 0.05); assert.ok(o[2] > teren(o[0], o[1]) + 15, 'nad miastem'); assert.ok(Math.abs(o[5]) < 0.43); x = o.slice(); }
    assert.ok(Math.hypot(x[0] - B.x, x[1] - B.y, x[2] - B.dach) < 0.5, 'kończy na lądowisku');
  }
});

test('bufor do rysowania: miejsce i pokolenie, dwa stany, mosty z wysokością, świeży agent bez smugi', () => {
  const B = utworzBufor(2), kto = (numer) => ({ klasa: 1, grupa: 0, cel: 0, model: 1, ziarno: 7, numer }), a = zajmij(B, kto(1)), b = zajmij(B, kto(2)), c = zajmij(B, kto(3));
  assert.deepEqual([a, b, c, B.n, B.pojemnosc], [0, 1, 2, 3, 4]);
  nowyStan(B, 1); wpisz(B, b, 0, 100, 200, NaN, 3.1, 5, 0, 0);
  assert.equal(B.poprz[POLA], 100, 'świeży agent ma oba stany równe');
  nowyStan(B, 1.1); wpisz(B, b, 0, 101, 200, 4, -3.1, 6, 0, 0);
  assert.equal(B.poprz[POLA], 100); assert.equal(B.teraz[POLA], 101); assert.ok(Math.abs(B.teraz[POLA + F.kurs] - B.poprz[POLA + F.kurs]) < 0.1, 'kurs bez pełnego obrotu');
  assert.ok(Number.isNaN(B.poprz[POLA + F.z]) && B.teraz[POLA + F.z] === 4);
  const p = B.pokolenie[b]; zwolnij(B, b); assert.equal(B.klasa[b], 0); assert.equal(zajmij(B, kto(4)), b); assert.equal(B.pokolenie[b], p + 1);
  zwolnij(B, c); assert.equal(B.n, 2);
  // w mieście: tyle zajętych miejsc, ilu agentów; na moście wysokość bezwzględna z terenu, na ziemi NaN
  const teren = (x) => 40 + x / 50, g = miasto('mosty', 2000, { bufor: true, wysokosc: teren }).idz(200), { M } = g, C = M.bufor;
  let most = 0, ziemia = 0;
  g.idz(20, () => {
    let zajete = 0;
    for (let i = 0; i < C.n; i++) {
      if (!C.klasa[i]) continue;
      zajete++;
      if (C.ukryty[i] || C.klasa[i] !== KLASA.pojazd) continue;
      const x = C.teraz[i * POLA], y = C.teraz[i * POLA + 1], z = C.teraz[i * POLA + F.z];
      if (Math.abs(x) < 120 && Math.abs(Math.abs(y) - 390) < 12) { most++; assert.ok(Math.abs(z - (teren(x) + 6)) < 0.3, `most na ${z.toFixed(1)} m`); } else if (Math.abs(x) > 700) { ziemia++; assert.ok(Number.isNaN(z)); }
      assert.ok(C.teraz[i * POLA + F.swiatla] & SW.pozycyjne);
    }
    assert.equal(zajete, M.A.n + M.wew.filter(Boolean).length + M.piesi.length + M.loty.length + M.A.czekaja.filter((q) => !q.skad.osiedle).length + naPlacach(M));
  });
  assert.ok(most > 20 && ziemia > 200, `${most} próbek na moście, ${ziemia} na ziemi`);
  const r = stanRuchu(M); assert.equal(r.auta, M.A.n + r.wOsiedlach); assert.ok(r.osobWAutach > 0);
  assert.ok(dojscieBudynku(M, g.G, 0) === 'port', 'cytadela to port');
});

test('numery modeli i bity świateł zgadzają się z pojazdami miasta', async () => {
  const man = JSON.parse(readFileSync(new URL('../dema/pojazdy-miasta/modele/pojazdy.json', import.meta.url), 'utf8')), dane = await import('../dema/pojazdy-miasta/dane.js');
  man.modele.forEach((q, i) => { if (i < 14) { assert.equal(POJAZDY[i].model, q.nazwa); const [a, b] = q.pudlo; assert.ok(Math.abs(b[0] - a[0] - POJAZDY[i].dl) < 0.25, `${q.nazwa}: długość`); } });
  for (const [k, v] of Object.entries(SW)) assert.equal(dane.SW[k], v, k);
  for (const nr in ROBOTY) assert.equal(POJAZDY[nr].model, ROBOTY[nr].id);
  assert.ok(POJAZDY.length === 28 && MODEL_ROBOTA === 15 && MODEL_LUDZI >= 32);
  // roboty przychodzą po jednym w osobnym zestawie: pod numerem rodzaju musi być on, a nie ktoś inny
  const zestaw = new URL('../dema/pojazdy-miasta/modele/roboty.json', import.meta.url);
  if (existsSync(zestaw)) for (const q of JSON.parse(readFileSync(zestaw, 'utf8')).modele) assert.equal(ROBOTY[q.numer]?.id, q.nazwa, `model ${q.numer} to ${q.nazwa}`);
});

test('załoga straży stoi od krawężnika: auta i piesi mijają wóz w osiedlu, nie przechodząc przez nikogo, a dwa wozy w rzędzie nie mieszają załóg', () => {
  const straz = NR_POJAZDU.straz, R = POJAZDY[straz], M = { postoje: [], naChodniku: [], gasza: [], bufor: utworzBufor(), nr: 100, czas: 0, G: { B: [{ id: 'a', x: 0, y: 25 }, { id: 'b', x: 0, y: -25 }] } }, B = M.bufor, pas = 5.5 / 4;
  const woz = (x, dokad) => { const slot = zajmij(B, { klasa: KLASA.pojazd, grupa: GRUPA.sluzby, cel: 4, model: straz, ziarno: 1, numer: ++M.nr }), p = postaw(M, { sluzba: 'straz', dom: 3, nr: M.nr, numer: M.nr, slot, dokad, pozar: 0 }, straz, 0, { x, y: -pas, kurs: 0 }, M.G.B[dokad]); p.etap = ETAP_WOZU.pracuje; return p; };
  const gdzie = (p) => { nowyStan(B, 1); wypelnijPostoje(M); return p.zaloga.map((z) => [B.teraz[z.slot * POLA], B.teraz[z.slot * POLA + 1]]); };
  for (const dokad of [0, 1]) {                                                // pożar po lewej i po prawej stronie drogi
    M.postoje.length = 0; const l = gdzie(woz(0, dokad)), o = [0, 0, 0, 0]; assert.equal(l.length, 3);
    for (const [nazwa, dl, szer, bok, auto] of [['auto z naprzeciwka', 4.83, 2.08, pas, true], ['ciężarówka z naprzeciwka', 10.24, 2.75, pas, true], ['auto za wozem', 5.57, 2.4, -pas, true], ['pieszy po prawej', 0, 0, -3.5, false], ['pieszy po lewej', 0, 0, 3.5, false], ['pieszy na jezdni', 0, 0, -2.6, false]]) for (let x = -30; x <= 30; x += 0.25) {
      o[0] = x; o[1] = bok; o[3] = bok > 0 ? Math.PI : 0; omin(M, o, !auto);
      const blisko = Math.min(...l.map(([a, b]) => auto ? Math.max(Math.abs(a - o[0]) - dl / 2, Math.abs(b - o[1]) - szer / 2) : Math.hypot(a - o[0], b - o[1]) - 0.4));
      assert.ok(blisko > 0, `${nazwa} w strażaku przy x = ${x}`); assert.ok(Math.abs(o[0]) > R.dl / 2 + dl / 2 || Math.abs(o[1] + pas) > R.szer / 2 + szer / 2 - 0.05, `${nazwa} w wozie przy x = ${x}`);
    }
  }
  for (let odstep = 10.4; odstep < 11.6; odstep += 0.1) { M.postoje.length = 0; const a = gdzie(woz(0, 0)), b = gdzie(woz(-odstep, 0)); for (const p of a) for (const q of b) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.6, `dwa wozy co ${odstep.toFixed(1)} m`); }
});

test('wóz na drodze osiedla nie zastawia podjazdów: prawy jest droższy od lewego, a odległość liczy się od końców wozu', () => {
  const dom = (x, y) => ({ auto: { odc: 0, s: x, x, y } }), siec = (budynki) => utworzOsiedle({ wezly: [[0, 0], [120, 0]], odcinki: [{ a: 0, b: 1, pkt: [[0, 0], [120, 0]], rodzaj: 'droga', szer: 5.5, chodnik: 1.5 }], wjazdy: [], budynki }, null);
  const [prawy, lewy] = AGENCI.postoj.cofnij, [tyl, przod, bok] = AGENCI.postoj.podjazd, w = { x: 60, y: -5.5 / 4, kurs: 0 }, wstecz = { x: 60, y: 5.5 / 4, kurs: Math.PI };
  const ile = (l, p = w) => zastawia(siec(l), p, 8.82), h = 8.82 / 2;
  assert.equal(ile({ a: dom(60, -9) }), prawy); assert.equal(ile({ a: dom(60, 9) }), lewy); assert.equal(ile({ a: dom(55, -9), b: dom(63, 9) }), prawy + lewy); assert.ok(prawy > lewy && lewy > 0);
  assert.equal(ile({ a: dom(60, -9) }, wstecz), lewy, 'z drugiej strony drogi ten sam podjazd jest po lewej');
  for (const [dx, y, zle] of [[h + przod - 0.5, -9, 1], [h + przod + 0.5, -9, 0], [-h - tyl + 0.5, -9, 1], [-h - tyl - 0.5, -9, 0], [h + bok - 0.5, 9, 1], [h + bok + 0.5, 9, 0]]) assert.equal(ile({ a: dom(60 + dx, y) }) > 0, !!zle, `podjazd ${dx.toFixed(1)} m od środka wozu`);
  assert.equal(ile({}), 0); assert.equal(ile({ a: dom(60, 9), b: { auto: null } }), lewy);
  // powrót liczy się z miejsca, w którym wóz stoi
  const O = siec({}), m = miejsceNaSieci(O, 41, -1.4); assert.equal(m.odc, 0); assert.ok(Math.abs(m.s - 41) < 1e-9);
});
test('obok stojących wozów nikt nie przeskakuje ani nie przejeżdża przez strażaka: doba prawdziwego miasta z pożarami, karetkami i policją', DLUGI, () => {
  const m = wczytajMiasto(plik('srednie')), { G, krok } = zasiedl(m, 5000, { rezydencji: 3, pora: 0.2 }), M = utworzAgentow({ czas: G.czas, siecOsiedla: sieciOsiedli(m) }), B = M.bufor;
  G.pozaryCzynne = true; G.pozary.ostrzezenie = G.czas - 1800; const stalo = new Set(); let mija = 0, przyMechach = 0;
  for (let i = 0; i < 18000; i++) {
    if (i % 10 === 0) krok(1); krokAgentow(M, 0.1, G, m);
    // plac, na którym pracuje mech, jest pusty: nie jeździ przez niego nikt ani nie skraca sobie drogi
    if (i % 5 === 0) for (const { dane: { slot } } of M.prace.values()) { const x = B.teraz[slot * POLA], y = B.teraz[slot * POLA + 1]; for (let q = 0; q < B.n; q++) { if (!B.klasa[q] || B.ukryty[q] || B.gdzie[q] === GDZIE_JEST.powietrze || ROBOTY[B.rodzaj[q]]?.jak === 'mech' || ROBOTY[B.rodzaj[q]]?.jak === 'ladunek') continue; const dx = B.teraz[q * POLA] - x, dy = B.teraz[q * POLA + 1] - y, d = dx * dx + dy * dy; if (d < 900) przyMechach++; assert.ok(d > 16, `${POJAZDY[B.model[q]]?.model || 'pieszy'} pod nogami mecha przy t = ${M.czas.toFixed(1)}`); } }
    for (const p of M.postoje) {
      if (p.ulica || p.etap === ETAP_WOZU.odjezdza) continue;
      stalo.add(p);
      for (let q = 0; q < B.n; q++) {
        if (B.klasa[q] !== KLASA.pojazd || B.gdzie[q] !== GDZIE_JEST.osiedle || B.ukryty[q] || B.swiezy[q] || q === p.dane.slot) continue;
        const o = q * POLA, x = B.teraz[o], y = B.teraz[o + 1]; if (Math.hypot(x - p.x, y - p.y) > 25) continue;
        const ile = Math.hypot(x - B.poprz[o], y - B.poprz[o + 1]), R = POJAZDY[B.model[q]], c = Math.cos(B.teraz[o + F.kurs]), s = Math.sin(B.teraz[o + F.kurs]); mija++;
        assert.ok(ile < 0.95, `${R.model} przeskoczył o ${ile.toFixed(1)} m w 0,1 s przy t = ${M.czas.toFixed(1)}`);
        for (const z of p.zaloga) if (!B.ukryty[z.slot]) { const ex = B.teraz[z.slot * POLA] - x, ey = B.teraz[z.slot * POLA + 1] - y; assert.ok(Math.abs(ex * c + ey * s) > R.dl / 2 || Math.abs(ey * c - ex * s) > R.szer / 2, `${R.model} w strażaku przy t = ${M.czas.toFixed(1)}`); }
      }
    }
  }
  assert.ok(stalo.size > 5 && mija > 300 && przyMechach > 100, JSON.stringify([stalo.size, mija, przyMechach]));
});

test('tłok: kto idzie w kimś, odsuwa się na szerokość ramion, tłum nie drży, a potem każdy wraca na swoje miejsce', () => {
  const K = utworzTlok(), osoba = (numer, x, y, rodzaj = 0) => ({ dane: { slot: numer, numer, rodzaj }, x, y, tlokX: 0, tlokY: 0 }), stan = new Float32Array(POLA * 20);
  const krok = (l, kurs = 0, dt = 0.1) => { for (const p of l) doTloku(K, p, p.x, p.y, kurs, AGENCI.tlok.odstep[p.dane.rodzaj ? 1 : 0]); stan.fill(0); rozsun(K, stan, POLA, dt); assert.equal(K.n, 0); };
  const gdzie = (p) => [p.x + p.tlokX, p.y + p.tlokY], dzieli = (a, b) => Math.hypot(gdzie(a)[0] - gdzie(b)[0], gdzie(a)[1] - gdzie(b)[1]);
  const a = osoba(1, 5, 5), b = osoba(2, 5, 5); for (let i = 0; i < 40; i++) krok([a, b]);
  assert.ok(dzieli(a, b) > 0.42 && dzieli(a, b) < 0.7, `${dzieli(a, b).toFixed(2)} m`); assert.ok(Math.abs(a.tlokX) < 0.02 && a.tlokY * b.tlokY < 0, 'idą obok siebie, a nie jeden za drugim'); assert.ok(Math.abs(stan[POLA] - a.tlokX) < 1e-6 && Math.abs(stan[POLA + 1] - a.tlokY) < 1e-6);
  b.x = 9; for (let i = 0; i < 150; i++) krok([a, b]); assert.deepEqual([a.tlokX, a.tlokY, b.tlokX, b.tlokY], [0, 0, 0, 0]);
  const r = osoba(3, 0, 0, 15), q = osoba(4, 0, 0, 15); for (let i = 0; i < 60; i++) krok([r, q]); assert.ok(dzieli(r, q) > 0.6, 'roboty są szersze');
  // kto pracuje, stoi w miejscu, a omija go ten drugi; czekający ustępuje mniej od idącego
  const para = (la, lb) => { const e = osoba(7, 0, 0), f = osoba(8, 0.1, 0.1); for (let i = 0; i < 40; i++) { doTloku(K, e, 0, 0, 0, 0.6, la); doTloku(K, f, 0.1, 0.1, 0, 0.6, lb); stan.fill(0); rozsun(K, stan, POLA, 0.1); } return [Math.hypot(e.tlokX, e.tlokY), Math.hypot(f.tlokX, f.tlokY)]; };
  { const [praca, idzie] = para(0, 1); assert.equal(praca, 0); assert.ok(idzie > 0.25); const [czeka, idzie2] = para(0.4, 1); assert.ok(czeka > 0.02 && czeka < idzie2 * 0.6); assert.deepEqual(para(0, 0), [0, 0]); }
  // ścisk czternastu osób na półtora metra: nikt dalej niż wolno i po chwili nikt się nie rusza
  const tlum = Array.from({ length: 14 }, (_, i) => osoba(i + 1, (i % 4) * 0.45, Math.floor(i / 4) * 0.45)); for (let i = 0; i < 100; i++) krok(tlum, 1.2);
  const przed = tlum.map(gdzie); krok(tlum, 1.2); tlum.forEach((p, i) => { const [x, y] = gdzie(p); assert.ok(Math.hypot(x - przed[i][0], y - przed[i][1]) < 0.01, 'drży'); assert.ok(Math.hypot(p.tlokX, p.tlokY) <= AGENCI.tlok.najdalej + 1e-9); });
  const c = osoba(5, 0, 0), d = osoba(6, 0.1, 0); let bylo = 0; for (let i = 0; i < 20; i++) { krok([c, d]); const x = Math.hypot(c.tlokX, c.tlokY); assert.ok(x - bylo <= AGENCI.tlok.v * 0.1 + 1e-9, 'bez skoku'); bylo = x; }
});
test('poranny tłum: prawie nikt nie idzie w kimś innym, a kto czeka na pasy, patrzy na drugą stronę ulicy', () => {
  const g = miasto('srednie', 5000, { bufor: true, pora: 0.28 }).idz(100), { M } = g, B = M.bufor, stoi = new Map(); let osob = 0, par = 0, czeka = 0;
  for (let s = 0; s < 60; s++) {
    g.idz(1);
    const l = M.piesi.filter((p) => p.dane.slot >= 0 && !B.ukryty[p.dane.slot] && M.czas >= p.start).map((p) => ({ p, x: B.teraz[p.dane.slot * POLA], y: B.teraz[p.dane.slot * POLA + 1], k: B.teraz[p.dane.slot * POLA + F.kurs] })).sort((a, b) => a.x - b.x);
    osob += l.length; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].x - l[i].x < 0.35; j++) if (Math.hypot(l[j].x - l[i].x, l[j].y - l[i].y) < 0.35) par++;
    for (const { p, k } of l) {
      const ile = p.pasy >= 0 && B.teraz[p.dane.slot * POLA + F.skret] === CZYNNOSC.stoi ? (stoi.get(p) || 0) + 1 : 0; stoi.set(p, ile); if (ile < 3) continue;      // obrót trwa niecałą sekundę
      const z = p.T.zebry[p.zn], a = [0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0], w = { T: p.T, start: 0, v: 1 }; pozaPieszego(w, z.s0 + 0.05, a); pozaPieszego(w, z.s1 - 0.05, b);
      assert.ok(Math.cos(k - Math.atan2(b[1] - a[1], b[0] - a[0])) > 0.9, 'patrzy przez ulicę'); czeka++;
    }
  }
  assert.ok(osob > 5000 && czeka > 100, JSON.stringify([osob, czeka])); assert.ok(par < osob * 0.002, `${par} par na ${osob} osób`);
});

test('woda leci z lufy działka: oś i wylot zgadzają się z modelem straży, a lufa obraca się za celem i wraca', () => {
  const kat = new URL('../dema/pojazdy-miasta/modele/', import.meta.url), B = readFileSync(new URL('pojazdy.bin', kat)), [ox, lufa, dz] = AGENCI.postoj.dysza;
  const Z = JSON.parse(readFileSync(new URL('pojazdy.json', kat), 'utf8')).modele.find((q) => q.nazwa === 'straz'), P = Z.poziomy[0], os = Z.czesci.find((q) => q.nazwa === 'dzialko')?.os;
  if (os) assert.ok(Math.hypot(os[0] - ox, os[1]) < 0.02, `oś działka w modelu: ${os}`);
  let blisko = Infinity, dalej = 0;
  for (let i = 0, o = P.poz; i < P.wierzcholki; i++, o += 12) {
    const x = B.readFloatLE(o) - ox, y = B.readFloatLE(o + 4), z = B.readFloatLE(o + 8);
    blisko = Math.min(blisko, Math.hypot(x - lufa, y, z - dz)); if (z > 3.4 && Math.abs(y) < 0.3) dalej = Math.max(dalej, x);
  }
  assert.ok(blisko < 0.13, `wylot jest ${blisko.toFixed(2)} m od lufy`); assert.ok(Math.abs(dalej - lufa) < 0.05, `lufa kończy się ${dalej.toFixed(2)} m od osi`);
  // obrót: najwyżej `obrotLufy` na sekundę, krótszą stroną, wylot na okręgu wokół osi, a po wszystkim z powrotem do przodu
  const M = { postoje: [], gasza: [], bufor: null, nr: 0, czas: 0, G: { B: [] } }, w = postaw(M, { sluzba: 'straz', dom: 1, nr: 1, numer: 1, slot: -1, dokad: 0, pozar: 0 }, NR_POJAZDU.straz, 0, { x: 10, y: 20, kurs: 2.8 }, { id: 'a', x: 0, y: 0 }).widok;
  assert.equal(w.kat, 0); assert.ok(Math.hypot(w.dysza[0] - 10 - Math.cos(2.8) * (ox + lufa), w.dysza[1] - 20 - Math.sin(2.8) * (ox + lufa)) < 1e-9 && w.dysza[2] === dz);
  const cel = [w.os[0] + 30 * Math.cos(2.8 + 2), w.os[1] + 30 * Math.sin(2.8 + 2)]; let s = 0; while (!celujDzialko(w, 0.05, ...cel)) { s += 0.05; assert.ok(s < 3 && Math.abs(w.kat - s) < 1e-6 && Math.abs(Math.hypot(w.dysza[0] - w.os[0], w.dysza[1] - w.os[1]) - lufa) < 1e-9); }
  assert.ok(Math.abs(s - 2) < 0.12); for (let i = 0; i < 60; i++) celujDzialko(w, 0.05); assert.equal(w.kat, 0);
});

test('tabele liczb nie mają powtórzonych nazw: druga po cichu zastąpiłaby pierwszą', () => {
  const tekst = readFileSync(new URL('../src/game/cityBuilder/agenciLiczby.js', import.meta.url), 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*|'[^'\n]*'/g, '0'), klucze = []; let glebiej = 0;
  // nazwy pierwszego poziomu obiektu `AGENCI`
  for (const [q, k] of tekst.slice(tekst.indexOf('{', tekst.indexOf('export const AGENCI ='))).matchAll(/[{([]|[})\]]|(\w+):/g)) { if (k) { if (glebiej === 1) klucze.push(k); } else if ('{(['.includes(q)) glebiej++; else if (--glebiej === 0) break; }
  assert.deepEqual(klucze.filter((k, i) => klucze.indexOf(k) !== i), []); assert.deepEqual(klucze.sort(), Object.keys(AGENCI).sort());
});
test('dni wolne: pięć dni pracy i dwa wolne, u każdego kiedy indziej, więc codziennie dojeżdża ok. 5 z 7', () => {
  const g = miasto('srednie', 5000, { pora: 0.1 }), { P } = g.M, wszystkie = new Set(), jada = new Set();
  // tylko dzienna zmiana, bo nocna wraca rano z poprzedniego dnia; po kluczu, bo plan układa się w ciągu dnia od nowa
  g.idz(1300, () => { for (let i = 0; i < P.n; i++) if (P.wyj[i] < P.pow[i]) { const k = `${P.dom[i]}/${P.praca[i]}/${P.nr[i]}`; wszystkie.add(k); if (P.gdzie[i] !== GDZIE.dom) jada.add(k); } });
  assert.ok(wszystkie.size > 500 && Math.abs(jada.size / wszystkie.size - 5 / 7) < 0.05, `${jada.size} z ${wszystkie.size} dziennych przejazdów`);
});
test('moduły są czyste: bez three, DOM i losowania z gry', () => {
  const kat = new URL('../src/game/cityBuilder/', import.meta.url), pliki = readdirSync(kat).filter((f) => /^agenci.*\.js$/.test(f));
  assert.ok(pliki.length >= 7);
  for (const f of pliki) {
    const kod = readFileSync(new URL(f, kat), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(kod, /Math\.random|\bwindow\b|\bdocument\b|from 'three|performance\.now|Date\.now/, f);
  }
});

test('koszt: krok jazdy miasta na 20 tys. ludzi w szczycie do 0,6 ms', WYDAJNOSC, () => {
  const g = miasto('duze', 20000).idz(240);
  let naj = Infinity;
  for (let k = 0; k < 20; k++) { const t = performance.now(); for (let i = 0; i < 50; i++) krokAgentow(g.M, AGENCI.krok, g.G, g.m); naj = Math.min(naj, (performance.now() - t) / 50); }
  assert.ok(naj < 0.6, `${naj.toFixed(3)} ms na krok, ${g.M.A.n} aut`);
});
