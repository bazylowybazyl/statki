// Nowa gra — KIEROWANIE OGNIEM GRACZA w rdzeniu (`src/okrety-szkielet/walka/automat.js`, `Walka.autoGrup`,
// `celeWskazane`, `salwaRakiet`): grupa na automacie bije wroga bez spustu, cele wskazane przed wrogami (kolejność listy),
// neutralny i bierna kukła tylko jako wskazane, zasięg po mnożniku, skok blokuje, wrak milczy, salwa rakiet rozdzielona
// między cele (bez wskazanych — wrogowie w zasięgu, bez wrogów — nic). Alokacje — `walkaAutomatAlokacje.test.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };
const DZIALA = 1, BATERIA = 2, RAKIETY = 3;
const maska = (...g) => g.reduce((m, x) => m | (1 << x), 0);

/** Okręt przed Atlasem (Atlas patrzy w +Y): odległość wzdłuż +Y, przesunięcie w X. */
function okret(sc, model, odl, o = {}) {
  const p = sc.gracz.model.ramaM.o;
  const id = sc.dodajOkret(model, { x: p[0] + (o.bok || 0), y: p[1] + odl, z: p[2] + (o.dz || 0), kurs: 0, strona: o.strona, ai: !!o.ai });
  const ok = sc.okrety.find((q) => q.id === id);
  if (o.ai) sc.ai.rozkaz('wlacz', id, true);
  return ok;
}
/** Kroki z licznikiem strzałów okrętu `id` po grupach i trafień w okręty. */
async function licz(sc, s, id) {
  const { ZD_STRZAL, ZD_TRAF } = await import('../src/okrety-szkielet/walka/walka.js');
  const W = sc.walka, ok = sc.okrety.find((q) => q.id === id), T = W.wiezeOkretu(ok);
  const r = { grupy: [0, 0, 0, 0, 0, 0, 0, 0], traf: new Map() };
  for (let k = 0, n = Math.round(s * 60); k < n; k++) {
    sc.krok();
    for (let i = 0; i < W.nStrzalow; i++) if (W.strzaly[i * ZD_STRZAL + 10] === id) r.grupy[T.def[W.strzaly[i * ZD_STRZAL + 11]].grupa]++;
    for (let i = 0; i < W.nTrafien; i++) {
      const o = i * ZD_TRAF;
      if (W.trafienia[o + 13] === id && W.trafienia[o + 10] >= 0) r.traf.set(W.trafienia[o + 10], (r.traf.get(W.trafienia[o + 10]) || 0) + 1);
    }
  }
  return r;
}
/** Wróg bez ruchu i bez ognia: AI włączone (wróg dla automatu), ale mózg i pilot nie działają (stoi jak tarcza). */
function zamrozAi(sc) { sc.ai.krok = () => {}; }
/** Atrapa napędu gracza (blokada broni: duch / ładowanie skoku); krok automatu bez wyjścia. */
const naped = (sc, duch, state) => ({ _gracz: sc.gracz, resetuj() {}, przeszkody: [], krok: () => null, wyj: { duch }, warp: { state } });

test('automat: grupa dział na AUTO bije wroga z AI w zasięgu bez spustu; bateria w RĘCE milczy', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  sc.walka.ustawNastawy({ zasiegDzial: 4 });
  zamrozAi(sc);
  const g = sc.gracz, b = okret(sc, 'bellator', 5000, { strona: 'piraci', ai: true });
  sc.walka.autoGrup(g.id, maska(DZIALA));
  const r = await licz(sc, 6, g.id);
  assert.ok(r.grupy[DZIALA] > 10, `działa na automacie strzelają: ${r.grupy[DZIALA]}`);
  assert.equal(r.grupy[BATERIA], 0, 'bateria w ręce bez spustu milczy');
  assert.equal(r.grupy[RAKIETY], 0, 'rakiety tylko salwą');
  assert.ok((r.traf.get(b.id) || 0) > 5, `trafienia we wroga: ${r.traf.get(b.id)}`);
  const W = sc.walka.wiezeOkretu(g);
  assert.ok([...W.celA].some((c) => c === b.id), 'cel wieży = wróg');
  // spust ręczny dalej działa obok automatu (LPM — grupy w ręce)
  sc.walka.ogien(g.id, BATERIA, true, { okret: b.id, lokalny: [0, 0, 0] });
  const r2 = await licz(sc, 3, g.id);
  assert.ok(r2.grupy[BATERIA] > 0 && r2.grupy[DZIALA] > 0, `ręka i automat razem: bateria ${r2.grupy[BATERIA]}, działa ${r2.grupy[DZIALA]}`);
});

test('automat: neutralny i bierna kukła (wróg bez AI) tylko jako WSKAZANE; wskazane przed wrogami, w kolejności listy', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  sc.walka.ustawNastawy({ zasiegDzial: 4 });
  zamrozAi(sc);
  const g = sc.gracz;
  const fr = okret(sc, 'frachtowiec', 4500, { strona: 'neutralny', bok: -1500 });
  const kukla = okret(sc, 'bellator', 4500, { strona: 'piraci', bok: 1500 });   // wróg bez AI — bierny
  sc.walka.autoGrup(g.id, maska(DZIALA));
  const r0 = await licz(sc, 4, g.id);
  assert.equal(r0.grupy[DZIALA], 0, 'neutralny i bierna kukła bez wskazania — automat milczy');
  sc.walka.celeWskazane(g.id, [fr.id]);
  const r1 = await licz(sc, 5, g.id);
  assert.ok(r1.grupy[DZIALA] > 5 && (r1.traf.get(fr.id) || 0) > 0, `wskazany neutralny: strzały ${r1.grupy[DZIALA]}, trafienia ${r1.traf.get(fr.id)}`);
  assert.equal(r1.traf.get(kukla.id) || 0, 0, 'bierna kukła niewskazana — bez ognia');
  // wróg z AI bliżej, ale wskazany frachtowiec pierwszy: wieże, które sięgają frachtowca, biją frachtowiec
  const wrog = okret(sc, 'bellator', 3000, { strona: 'piraci', ai: true });
  sc.walka.celeWskazane(g.id, [fr.id, kukla.id]);
  await licz(sc, 1, g.id);
  const W = sc.walka.wiezeOkretu(g);
  const naFr = [...W.celA].filter((c) => c === fr.id).length, naWroga = [...W.celA].filter((c) => c === wrog.id).length;
  assert.ok(naFr > 0, `wieże na pierwszym wskazanym: ${naFr}`);
  assert.ok(naFr >= naWroga, `wskazane przed wrogami: frachtowiec ${naFr}, wróg ${naWroga}`);
  // lista odwrócona: kukła pierwsza
  sc.walka.celeWskazane(g.id, [kukla.id, fr.id]);
  await licz(sc, 1, g.id);
  assert.ok([...W.celA].filter((c) => c === kukla.id).length > 0, 'kolejność listy: kukła pierwsza');
});

test('automat: zasięg po mnożniku (×1 — wróg za daleko, ×4 — w zasięgu); skok blokuje; wrak milczy', BEZ, async () => {
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scenaAi('atlas', []);
  zamrozAi(sc);
  const g = sc.gracz, T = bronOkretu('railgun_mk2');
  const b = okret(sc, 'bellator', T.zasieg * 2.5, { strona: 'piraci', ai: true });
  sc.walka.autoGrup(g.id, maska(DZIALA));
  sc.walka.ustawNastawy({ zasiegDzial: 1 });
  assert.equal((await licz(sc, 3, g.id)).grupy[DZIALA], 0, '×1: wróg 2,5 × zasięg karty — bez strzału');
  sc.walka.ustawNastawy({ zasiegDzial: 4 });
  assert.ok((await licz(sc, 3, g.id)).grupy[DZIALA] > 0, '×4: wróg w zasięgu po mnożniku');
  // ładowanie skoku / skok: automat milczy (blokada napędu jak spust)
  sc.naped = naped(sc, false, 'charging');
  assert.equal((await licz(sc, 2, g.id)).grupy[DZIALA], 0, 'ładowanie skoku — automat milczy');
  sc.naped = naped(sc, true, 'idle');
  assert.equal((await licz(sc, 2, g.id)).grupy[DZIALA], 0, 'skok (duch) — automat milczy');
  sc.naped = null;
  // wrak milczy: okręt TN z automatem (ta sama logika dla każdego okrętu) przestaje działać
  const tn = okret(sc, 'bellator', -3000, { strona: 'tn' });
  sc.walka.autoGrup(tn.id, maska(DZIALA, BATERIA));
  assert.ok((await licz(sc, 3, tn.id)).grupy.reduce((a, v) => a + v, 0) > 0, 'okręt TN na automacie bije pirata');
  tn.dzialajacy = false;
  assert.equal((await licz(sc, 2, tn.id)).grupy.reduce((a, v) => a + v, 0), 0, 'wrak milczy');
  void b;
});

test('salwa rakiet: rozdzielona między dwa cele wskazane; bez wskazanych — wrogowie w zasięgu; bez wrogów — nic', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  sc.walka.ustawNastawy({ zasiegRakiet: 3 });
  zamrozAi(sc);
  const g = sc.gracz, W = sc.walka, T = W.wiezeOkretu(g);
  // bez wrogów: nic
  assert.equal(W.salwaRakiet(g.id), 0);
  assert.equal(T.salwaCele, 0, 'brak celów');
  assert.equal((await licz(sc, 1, g.id)).grupy[RAKIETY], 0, 'bez celów — żadna rakieta');
  const a = okret(sc, 'frachtowiec', 6000, { strona: 'neutralny', bok: -2000 });
  const b = okret(sc, 'bellator', 7000, { strona: 'piraci', bok: 2000 });   // bierna kukła
  W.celeWskazane(g.id, [a.id, b.id]);
  const nr = T.salwaNr, wyrz = W.salwaRakiet(g.id);
  assert.equal(T.salwaNr, nr + 1); assert.equal(T.salwaCele, 2);
  assert.ok(wyrz >= 2, `wyrzutnie: ${wyrz}`);
  const naA = [...T.rakC].filter((c) => c === a.id).length, naB = [...T.rakC].filter((c) => c === b.id).length;
  assert.ok(naA > 0 && naB > 0 && Math.abs(naA - naB) <= 1, `wyrzutnie po równo: ${naA} / ${naB}`);
  // rakiety w locie mają cele obu okrętów
  await licz(sc, 0.5, g.id);
  const cele = new Map();
  for (let i = 0; i < W.n; i++) if (W.rak[i] >= 0) { const c = W.rakCel[W.rak[i]]; cele.set(c, (cele.get(c) || 0) + 1); }
  assert.ok((cele.get(a.id) || 0) > 0 && (cele.get(b.id) || 0) > 0, `rakiety na oba cele: ${[...cele]}`);
  // trafienia obu (czas lotu ~4 s)
  const r = await licz(sc, 8, g.id);
  assert.ok((r.traf.get(a.id) || 0) > 0 && (r.traf.get(b.id) || 0) > 0, `trafienia obu celów: ${[...r.traf]}`);
  // bez wskazanych: wróg z AI w zasięgu rakiet (bierna kukła i neutralny pominięte)
  W.celeWskazane(g.id, []);
  for (let i = 0; i < T.n; i++) { T.przel[i] = 0; T.salwa[i] = 0; }
  const w = okret(sc, 'iron-skull', 8000, { strona: 'piraci', ai: true });
  W.salwaRakiet(g.id);
  assert.equal(T.salwaCele, 1, 'jeden wróg z AI w zasięgu');
  assert.ok([...T.rakC].every((c) => c === -1 || c === w.id), 'wszystkie wyrzutnie we wroga');
  // skok blokuje salwę
  for (let i = 0; i < T.n; i++) { T.przel[i] = 0; T.salwa[i] = 0; T.rakC[i] = -1; }
  sc.naped = naped(sc, true, 'idle');
  assert.equal(W.salwaRakiet(g.id), 0); assert.equal(T.salwaCele, -1, 'broń zablokowana');
  sc.naped = null;
});

test('migawka: maska automatu, cel wieży i salwa idą do lustra', BEZ, async () => {
  const { zbierzWalke, zastosujWalke } = await import('../src/okrety-szkielet/walka/migawkaWalki.js');
  const sc = await scenaAi('atlas', []), lustro = await scenaAi('atlas', [], { lustro: true });
  sc.walka.ustawNastawy({ zasiegDzial: 4, zasiegRakiet: 3 });
  zamrozAi(sc);
  const g = sc.gracz, b = okret(sc, 'bellator', 5000, { strona: 'piraci', ai: true });
  lustro.dodajOkret('bellator', { x: b.model.ramaM.o[0], y: b.model.ramaM.o[1], z: b.model.ramaM.o[2], kurs: 0, strona: 'piraci' });
  sc.walka.autoGrup(g.id, maska(DZIALA));
  sc.walka.salwaRakiet(g.id);
  for (let k = 0; k < 30; k++) sc.krok();
  zastosujWalke(lustro, zbierzWalke(sc));
  const T = lustro.walka.wiezeOkretu(lustro.gracz), S = sc.walka.wiezeOkretu(g);
  assert.equal(T.autoMaska, maska(DZIALA)); assert.equal(T.auto[DZIALA], 1); assert.equal(T.auto[BATERIA], 0);
  assert.deepEqual([...T.celA], [...S.celA]);
  assert.equal(T.salwaNr, S.salwaNr); assert.equal(T.salwaCele, 1); assert.equal(T.salwaWyrz, S.salwaWyrz);
});

test('automat (runda 2): wieża bez celu szuka dopiero po zegarze, nie w każdym kroku; salwa bez żywych wyrzutni — wynik −2', BEZ, async () => {
  const { AUTOMAT } = await import('../src/okrety-szkielet/walka/automat.js');
  const { DT } = await import('../src/okrety-szkielet/stale.js');
  const sc = await scenaAi('atlas', []);
  zamrozAi(sc);
  const g = sc.gracz, W = sc.walka, T = W.wiezeOkretu(g);
  W.ustawNastawy({ zasiegDzial: 4 });
  W.autoGrup(g.id, maska(DZIALA));
  sc.krok();
  const i = T.def.findIndex((w) => w.grupa === DZIALA);
  assert.equal(T.celA[i], -1, 'brak wrogów — brak celu');
  assert.ok(Math.abs(T.celT[i] - AUTOMAT.odswiezS) < 1e-6, 'po wyborze bez wyniku — zegar od nowa');
  sc.krok();
  assert.ok(Math.abs(T.celT[i] - (AUTOMAT.odswiezS - DT)) < 1e-6, `drugi krok bez wyboru (zegar ${T.celT[i]})`);
  // cel znika — od razu następny wybór
  const a = okret(sc, 'bellator', 4000, { strona: 'piraci', ai: true });
  W.celeWskazane(g.id, []);
  sc.krok();
  assert.ok([...T.celA].some((c) => c === a.id), 'nowy wróg złapany po zmianie listy');
  // salwa bez żywych wyrzutni
  for (let k = 0; k < T.n; k++) if (T.def[k].grupa === RAKIETY) T.zyje[k] = 0;
  assert.equal(W.salwaRakiet(g.id), 0); assert.equal(T.salwaCele, -2);
});

test('linia ognia (runda 3): tor lufy przez własny okręt — wykryty po siatce trafień (płyty, belki, inne wieże), na zewnątrz — wolny', BEZ, async () => {
  const { torPrzezWlasnyOkret, ramaWiezy, wylotLufy } = await import('../src/okrety-szkielet/walka/walka.js');
  const sc = await scenaAi('atlas', []);
  sc.krok();
  const g = sc.gracz, W = sc.walka, T = W.wiezeOkretu(g);
  const c = g.model.bodies[0].pos;
  let wKadlub = 0, naZewnatrz = 0, n = 0;
  for (let i = 0; i < T.n; i++) {
    const w = T.def[i];
    if (!w.rodzina) continue;
    const P = new Float64Array(3), M = new Float64Array(9), wy = new Float64Array(3), kd = new Float64Array(3);
    ramaWiezy(g, w, P, M); wylotLufy(w, T.yaw[i], T.pitch[i], 0, P, M, wy, kd);
    // przez środek okrętu (poziomo, na wysokości środka ciała) — tor idzie przez kadłub
    const dx = c.x - wy[0], dy = c.y - wy[1], dz = c.z - wy[2], l = Math.hypot(dx, dy, dz);
    if (torPrzezWlasnyOkret(W, g, w, wy, [dx / l, dy / l, dz / l])) wKadlub++;
    // od kadłuba: od środka na zewnątrz przez wylot i w górę mocowania — wolny
    const ox = wy[0] - c.x, oy = wy[1] - c.y, ol = Math.hypot(ox, oy), up = [M[2], M[5], M[8]];
    const d2 = [ox / ol * 0.5 + up[0], oy / ol * 0.5 + up[1], up[2]], l2 = Math.hypot(...d2);
    if (!torPrzezWlasnyOkret(W, g, w, wy, d2.map((v) => v / l2))) naZewnatrz++;
    n++;
  }
  assert.ok(n > 10);
  assert.ok(wKadlub >= n - 2, `tor przez środek okrętu wykryty: ${wKadlub} / ${n}`);
  assert.ok(naZewnatrz >= n - 2, `tor od kadłuba wolny: ${naZewnatrz} / ${n}`);
});

test('linia ognia (runda 3): seria z automatu i z ręki w ruchu i w zwrocie — 0 trafień własnego kadłuba; bez ruchu nic nie ubywa', DLUGI, async () => {
  const { ZD_TRAF, ZD_STRZAL } = await import('../src/okrety-szkielet/walka/walka.js');
  const wyniki = {};
  for (const scen of ['stoi', 'auto-ruch', 'auto-zwrot', 'reka-zwrot']) {
    const sc = await scenaAi('atlas', []);
    sc.walka.ustawNastawy({ zasiegDzial: 4 });
    zamrozAi(sc);
    const g = sc.gracz, p = g.model.ramaM.o, W = sc.walka;
    const wrogowie = [];
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const id = sc.dodajOkret('bellator', { x: p[0] + Math.cos(a) * 4200, y: p[1] + Math.sin(a) * 4200, z: p[2] + ((k % 3) - 1) * 300, kurs: a + Math.PI / 2, strona: 'piraci', ai: true }); sc.ai.rozkaz('wlacz', id, true); wrogowie.push(id); }
    const reka = scen === 'reka-zwrot';
    if (!reka) W.autoGrup(g.id, maska(DZIALA, BATERIA));
    let strzaly = 0, wlasne = 0;
    for (let k = 0; k < 60 * 15; k++) {
      sc.wejscie.naprzod = scen !== 'stoi'; sc.wejscie.dopalacz = scen === 'auto-ruch';
      sc.wejscie.lewo = scen.endsWith('zwrot') && (k % 600) < 300; sc.wejscie.prawo = scen.endsWith('zwrot') && (k % 600) >= 300;
      if (reka && k % 30 === 0) { W.ogien(g.id, DZIALA, true, { okret: wrogowie[(k / 30) % 8], lokalny: [0, 0, 10] }); W.ogien(g.id, BATERIA, true); }
      sc.krok();
      for (let i = 0; i < W.nStrzalow; i++) if (W.strzaly[i * ZD_STRZAL + 10] === g.id) strzaly++;
      for (let i = 0; i < W.nTrafien; i++) { const o = i * ZD_TRAF; if (W.trafienia[o + 10] === g.id && W.trafienia[o + 13] === g.id) wlasne++; }
    }
    wyniki[scen] = { strzaly, wlasne, wstrzymane: W.licz.wlasnyTor };
    assert.equal(wlasne, 0, `${scen}: trafienia własnego kadłuba ${JSON.stringify(wyniki[scen])}`);
    assert.ok(strzaly > 100, `${scen}: wieże strzelają ${JSON.stringify(wyniki[scen])}`);
  }
  assert.equal(wyniki.stoi.wstrzymane, 0, 'bez ruchu filtr nie zabiera żadnego strzału');
  for (const k of ['auto-ruch', 'auto-zwrot', 'reka-zwrot']) assert.ok(wyniki[k].wstrzymane < 0.06 * (wyniki[k].strzaly + wyniki[k].wstrzymane), `${k}: ubyło za dużo ${JSON.stringify(wyniki[k])}`);
});

test('linia ognia (runda 3b): rakiety Bellatora z AI nie trafiają go przy wyjściu (uzbrojenie za obrysem) — bez poprawki trafienia w 1,65 i 1,82 s', BEZ, async () => {
  const { ZD_TRAF } = await import('../src/okrety-szkielet/walka/walka.js');
  const { RODZAJ } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scenaAi('atlas', []);
  sc.walka.ustawNastawy({ zasiegDzial: 4, zasiegRakiet: 3 });
  const g = sc.gracz, p = g.model.ramaM.o, W = sc.walka;
  const id = sc.dodajOkret('bellator', { x: p[0] + 4500, y: p[1], z: p[2], kurs: 0, strona: 'piraci', ai: true });
  sc.ai.rozkaz('wlacz', id, true);
  let rakiety = 0, wlasneRak = 0, wlasne = 0, nieuzbrDaleko = 0;
  const b = sc.okrety.find((o) => o.id === id);
  for (let k = 0; k < 60 * 4; k++) {
    sc.krok();
    for (let i = 0; i < W.nTrafien; i++) { const o = i * ZD_TRAF; if (W.trafienia[o + 10] >= 0 && W.trafienia[o + 10] === W.trafienia[o + 13]) { wlasne++; if (W.trafienia[o + 12] === RODZAJ.RAKIETA) wlasneRak++; } }
    const B = b.walka.obrys;
    for (let i = 0; i < W.n; i++) {
      if (W.rak[i] < 0 || W.strzelec[i] !== id) continue;
      if (W.wiek[i] === 0) rakiety++;
      if (!W.uzbr[i] && (W.px[i] < B[0] - 300 || W.px[i] > B[3] + 300 || W.py[i] < B[1] - 300 || W.py[i] > B[4] + 300)) nieuzbrDaleko++;
    }
  }
  assert.ok(rakiety > 5, `Bellator strzela rakietami: ${rakiety}`);
  assert.equal(wlasneRak, 0, 'rakiety w własny kadłub');
  assert.equal(wlasne, 0, 'trafienia własne');
  assert.equal(nieuzbrDaleko, 0, 'rakieta za obrysem jest uzbrojona');
});

test('linia ognia (runda 3b): wrogi Bellator z AI w walce z Atlasem — 0 trafień własnych (pociski w zwrocie, rakiety)', DLUGI, async () => {
  const { ZD_TRAF } = await import('../src/okrety-szkielet/walka/walka.js');
  let wlasne = 0, strzaly = 0;
  for (const [odl, bok] of [[5500, 0], [5000, 1200], [3000, -1500], [7000, 400]]) {
    const sc = await scenaAi('atlas', []);
    sc.walka.ustawNastawy({ zasiegDzial: 4, zasiegRakiet: 3 });
    const g = sc.gracz, p = g.model.ramaM.o, W = sc.walka;
    const id = sc.dodajOkret('bellator', { x: p[0] + bok, y: p[1] + odl, z: p[2], kurs: -Math.PI / 2, strona: 'piraci', ai: true });
    sc.ai.rozkaz('wlacz', id, true);
    W.autoGrup(g.id, maska(DZIALA));
    for (let k = 0; k < 60 * 40; k++) {
      sc.krok();
      strzaly += W.nStrzalow;
      for (let i = 0; i < W.nTrafien; i++) { const o = i * ZD_TRAF; if (W.trafienia[o + 10] >= 0 && W.trafienia[o + 10] === W.trafienia[o + 13]) wlasne++; }
    }
  }
  assert.ok(strzaly > 500, `strzały: ${strzaly}`);
  assert.equal(wlasne, 0, 'trafienia własne (gracz i NPC)');
});

// RAKIETY W STOJĄCY DUŻY OKRĘT (2026-12-15): punkt celu salwy leżał na pół wysokości OBRYSU — nad pokładem Atlasa w ~35%
// losowań; rakieta z zapalnikiem okrętowym (2 j.) dolatywała do punktu w powietrzu i wybuchała obok kadłuba (11 z 36
// w próżni). Punkt celu rakiety w pół kolumny kadłuba (`punktWKolumnie`) + wybuch obok kadłuba (`_wybuchObok`).
async function salwaWStojacy(model, strzelcy, odl) {
  const { NASTAWY_GRY } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scenaAi(model, []);
  zamrozAi(sc);
  sc.walka.ustawNastawy(NASTAWY_GRY);
  if (sc.walka.ustawObrone) sc.walka.ustawObrone('wyl');
  const W = sc.walka, cel = sc.gracz, p = cel.model.ramaM.o;
  const ws = strzelcy.map(([m, dx]) => {
    const id = sc.dodajOkret(m, { x: p[0] + dx, y: p[1] + odl, z: p[2], kurs: 0, strona: 'piraci', ai: true });
    return sc.okrety.find((q) => q.id === id);
  });
  const l0 = { ...W.licz };
  for (const s of ws) {
    const T = W.wiezeOkretu(s);
    for (let i = 0; i < T.n; i++) if (T.def[i].grupa === RAKIETY) T.przel[i] = 0;
    W.celeWskazane(s.id, [cel.id]);
    W.salwaRakiet(s.id);
  }
  for (let k = 0; k < 900; k++) { sc.krok(); if (k > 120 && W.male.ile === 0) break; }
  const d = (k) => W.licz[k] - l0[k];
  return { wystrz: d('rakWystrzelone'), kadlub: d('rakKadlub'), tarcza: d('rakTarcza'), proznia: d('rakProznia'), koniec: d('rakKoniec') };
}

test('rakiety: salwa trzech Bellatorów w stojącego Atlasa — wszystkie w kadłub, w próżni ≤ 1 (dawniej 11 z 36)', BEZ, async () => {
  const r = await salwaWStojacy('atlas', [['bellator', -1800], ['bellator', 0], ['bellator', 1800]], 9000);
  assert.ok(r.wystrz >= 30, `wystrzelone: ${r.wystrz}`);
  assert.ok(r.proznia <= 1, `w próżni: ${JSON.stringify(r)}`);
  assert.ok(r.kadlub >= r.wystrz - 2, `w kadłub: ${JSON.stringify(r)}`);
});

test('rakiety: punkt celu (`punktWKolumnie` z punktu `punktSrodkaKadluba`) leży w kolumnie kadłuba każdego modelu', BEZ, async () => {
  const { punktSrodkaKadluba, punktWKolumnie } = await import('../src/okrety-szkielet/walka/automat.js');
  const { kolumna } = await import('../src/okrety-szkielet/fizyka/pole.js');
  for (const m of ['atlas', 'bellator', 'frachtowiec', 'iron-skull']) {
    const sc = await scenaAi(m, []);
    const d = sc.gracz.d, A = new Float64Array(3), out = new Float64Array(3), k = {};
    let a = 11; const L = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
    let poza = 0, dawniejPoza = 0;
    for (let i = 0; i < 300; i++) {
      punktSrodkaKadluba(d.obrys, L, 0, A);
      const c0 = kolumna(d.mapa, A[0], A[1], k);
      if (!c0 || A[2] > c0.top || A[2] < c0.bot) dawniejPoza++;
      punktWKolumnie(d.obrys, d.mapa, A, 0, out);
      const c = kolumna(d.mapa, out[0], out[1], k);
      if (!c || out[2] > c.top || out[2] < c.bot) poza++;
    }
    assert.equal(poza, 0, `${m}: punkty poza kadłubem (dawniej ${dawniejPoza} / 300)`);
  }
});
