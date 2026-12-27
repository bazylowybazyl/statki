// Próby na rzeczywistych płytach, szkieletach i GLB. Stanowisko nieruchome,
// więc kąty mierzymy w osiach kadłuba. Ruch i rozkazy NPC w ostatniej próbie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu, saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { GESTOSC, ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { DYSZE_MODELI, MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { rozstawDysz } from '../src/okrety-szkielet/obraz/rozstawDysz.js';
import { promienWObiekty, strzal } from '../src/okrety-szkielet/plyty/bron.js';
import { NASTAWY_GRY, RODZINY_WIEZ } from '../src/okrety-szkielet/walka/bronie.js';
import { ZD_STRZAL, ramaWiezy, wylotLufy, torPrzezWlasnyOkret } from '../src/okrety-szkielet/walka/walka.js';
import { RODZAJ_MALEGO } from '../src/okrety-szkielet/walka/maleCele.js';
import { DT } from '../src/okrety-szkielet/stale.js';

const dane = { skip: !saDaneOkretow };
// [razem, pod kadłubem]. Każda komora lub wieża liczy się raz, bez względu na liczbę luf.
const uzbrojenie = {
  'supercapital-mars': { mars_phobos: [5, 2], mars_valkyrie: [3, 1], mars_pd: [4, 2], mars_flak: [3, 1], mars_hydra: [4, 0] },
  'supercapital-tn': { tn_orbis: [2, 0], tn_orbis_m: [10, 2], ciws_mk1: [10, 4], tn_fulmen: [8, 0] },
  'pancernik-tn': { tn_orbis_l: [4, 0], tn_orbis_m: [8, 2], ciws_mk1: [16, 6], tn_fulmen_s: [10, 0] },
  'niszczyciel-tn': { tn_orbis_m: [5, 0], ciws_mk1: [6, 2], tn_fulmen_s: [6, 0] },
  'fregata-tn': { tn_orbis_m: [2, 0], ciws_mk1: [4, 2], tn_fulmen_s: [1, 0], tn_fulmen_t: [1, 0] },
  'augusta-tn': { tn_orbis_g: [5, 0], tn_orbis: [17, 3], tn_orbis_m: [38, 8], ciws_mk1: [48, 10], tn_fulmen: [38, 0], tn_fulmen_t: [12, 0] },
  'olimp-mars': { mars_valkyrie4: [12, 3], mars_valkyrie: [42, 12], mars_phobos: [40, 14], mars_flak: [34, 12], mars_pd: [50, 16], mars_hydra: [30, 0], mars_kerber: [12, 0] },
  'pancernik-mars': { mars_valkyrie: [2, 0], mars_phobos: [4, 2], mars_hydra: [2, 0], mars_flak: [4, 2], mars_pd: [2, 2] },
  'niszczyciel-mars': { mars_valkyrie: [1, 0], mars_pd: [2, 0], mars_hydra: [1, 0], mars_phobos: [2, 2], mars_flak: [2, 2] },
  'fregata-mars': { mars_phobos: [2, 1], mars_hydra: [2, 0], torpedo_salvo: [2, 0], mars_flak: [1, 1], mars_pd: [1, 0] },
  atlas: { special_yamato_cannon: [8, 4], railgun_mk2: [12, 4], ciws_mk1: [19, 6], missile_rack: [19, 0] },
  bellator: { railgun_mk2: [10, 4], ciws_mk1: [6, 2], missile_rack: [4, 0] },
  'iron-skull': { pirate_ripper: [4, 2], pirate_fang: [8, 2] },
  hasta: { railgun_mk2: [4, 2], laser_pd_mk1: [4, 1] },
  custos: { railgun_mk2: [2, 1], laser_pd_mk1: [2, 1] },
  frachtowiec: { laser_pd_mk1: [3, 1] },
  'jacht-tn': { ciws_mk1: [6, 4] }
};

async function strzelnica(k, szkielet = 'rzadki') {
  const sc = new ScenaSzkieletu({ [k]: await daneModelu(k) },
    { gracz: k, kukly: [], szkielet, masy: 'gra', trybKukiel: 'dzialajace' });
  sc.gracz.ustawPoze(0, 0, 0, 0);
  sc.walka.ustawNastawy(NASTAWY_GRY);
  sc.walka.wiezeOkretu(sc.gracz);
  return sc;
}

function promien(w) {
  const r = RODZINY_WIEZ[w.rodzina];
  return Math.max(...r.lufy.map(([y, z], i) =>
    Math.hypot(r.t[0] + r.wylot + (r.przes?.[i] || 0), y, z))) * w.skala;
}

// Sprawdzamy rekord czytany przez obraz, łącznie z numerem lufy salwy.
function sprawdzStrzaly(sc, salwa) {
  const W = sc.walka, g = sc.gracz, T = g.walka, S = W.strzaly;
  for (let j = 0; j < W.nStrzalow; j++) {
    const o = j * ZD_STRZAL, i = S[o + 11], w = T.def[i], b = T.bron[i];
    const p = S.slice(o, o + 3), d = S.slice(o + 3, o + 6), laser = Number.isFinite(S[o + 12]);
    const P = [], M = [], L = [], D = [];
    ramaWiezy(g, w, P, M);
    // Impuls zapisuje koniec wiązki w polu 14, a automat wskazuje już kolejny emiter.
    const R = RODZINY_WIEZ[w.rodzina], n = R.lufy.length;
    const lufa = laser ? (b.naprzemienne ? (T.lufa[i] + n - 1) % n : 0) : S[o + 14];
    wylotLufy(w, T.yaw[i], T.pitch[i], lufa, P, M, L, D);
    assert.ok(T.pitch[i] >= R.katMin - 1e-6 && T.pitch[i] <= R.katMax + 1e-6, w.nazwa);
    assert.ok(p.every((v, a) => Math.abs(v - L[a]) < 1e-5), w.nazwa + ' wylot');
    assert.ok(Math.hypot(...D.map((v, a) => v - d[a])) <= (laser ? 0 : b.rozrzut) + 1e-6, w.nazwa + ' oś');
    assert.equal(torPrzezWlasnyOkret(W, g, w, p, d), false, w.nazwa + ' własny kadłub');
    if (laser) {
      const odc = p.map((v, a) => S[o + 12 + a] - v), dl = Math.hypot(...odc);
      assert.ok(dl > 0 && odc.every((v, a) => Math.abs(v / dl - D[a]) < 1e-6), 'koniec wiązki');
    }
    salwa.add(w);
  }
}

const sektory = {
  nad: [0, 3000, 1700], pod: [0, 3000, -1700], lewa: [0, 4000, 0], prawa: [0, -4000, 0],
  dziob: [3500, 0, -1700], rufa: [-3500, 0, -1700], pion: [30, 0, -3800], zasloniety: [0, 0, 0]
};
const male = {
  nad: [600, 500, 1000], pod: [600, 500, -1000], lewa: [0, 1400, 0], prawa: [0, -1400, 0],
  dziob: [1000, 0, -600], rufa: [-1000, 0, -600], pion: [135, 0, -1000], zasloniety: [0, 0, 0]
};
// Superkapitał ma 5,3 km długości i 2,3 km szerokości: punkty z tabel wyżej wypadałyby w jego kadłubie albo tuż przy nim.
// Małe kule przy lancy patrzą między kadłubami w górę, więc dostają jeszcze cele wysoko nad obiema burtami.
const DUZE = ['augusta-tn', 'olimp-mars'];
const sektoryOkretu = (k) => (!DUZE.includes(k) ? sektory : { ...Object.fromEntries(Object.entries(sektory).map(([n, p]) => [n, p.map((v) => 2 * v)])),
  nadLewa: [600, 2600, 5200], nadPrawa: [600, -2600, 5200], nadDziobem: [4200, 0, 4400], nadRufa: [-3600, 0, 4800] });
const maleOkretu = (k) => (!DUZE.includes(k) ? male : {
  nad: [600, 900, 1700], pod: [600, 900, -1700], lewa: [0, 2300, 0], prawa: [0, -2300, 0],
  dziob: [1800, 0, -1400], rufa: [-1500, 0, -1500], pion: [135, 0, -1800], zasloniety: [0, 0, 0]
});
// Cel pod samym kilem: działo z lufami nie podnosi się tak stromo, a kula laserowa (do 85°) i działo na pochyłej burcie sięgają go spod
// kadłuba. Podniesienie liczy się od płaszczyzny obrotu wieży, więc przy pochyłej osi trzeba mniej.
function siegaPionu(w, [x, y, z]) {
  const v = [x - w.p[0], y - w.p[1], z - w.p[2]], os = w.osie ? [w.osie[2], w.osie[5], w.osie[8]] : [0, 0, w.gora], R = RODZINY_WIEZ[w.rodzina];
  const kat = Math.asin((v[0] * os[0] + v[1] * os[1] + v[2] * os[2]) / Math.hypot(...v));
  return w.grupa <= 2 && w.gora < 0 && kat <= R.katMax && kat >= R.katMin;
}
/** Wieża na cokole obraca lufy ponad niższym sąsiadem (dolne czterolufowe „Olimpa” pod stępką). */
function ponad(w, v) {
  const lufy = (q) => -q.p[2] + RODZINY_WIEZ[q.rodzina].t[1] * q.skala, wysunieta = (q) => (RODZINY_WIEZ[q.rodzina].t[0] + RODZINY_WIEZ[q.rodzina].wylot) * q.skala;
  return lufy(w) + wysunieta(w) * Math.sin(RODZINY_WIEZ[w.rodzina].katMin) > lufy(v) + 15 * v.skala;
}
function sprawdzSektor(salwa, nazwa, pionowo) {
  const obie = nazwa === 'lewa' || nazwa === 'prawa';
  const cisza = nazwa === 'zasloniety' || (nazwa === 'pion' && !pionowo);
  // Wieże na skosach burt (okręty Marsa, `w.osie`) liczą się do pokładu (gora 1), ale sięgają też w dół za burtę —
  // w sektorze „pod” ich nie liczymy; w sektorach ciszy (zasłonięty cel, pion bez PD) nie strzela żadna.
  // (dolne działka jachtu też stoją na skosach, ale są dolne: gora −1).
  const strony = new Set([...salwa].filter(w => !w.osie || w.gora < 0 || nazwa !== 'pod').map(w => w.gora));
  assert.deepEqual(strony, new Set(cisza ? [] : obie ? [-1, 1] : [nazwa.startsWith('nad') ? 1 : -1]), nazwa);
}

for (const k of Object.keys(MODELE_SZKIELETU)) {
  if (MODELE_SZKIELETU[k].probny) continue;   // obiekt próbny szkła lata bez broni
  test(k + ' — wyposażenie, obrót luf, dysze i zerwanie każdej płyty nośnej', dane, async () => {
    for (const profil of ['rzadki', 'pelny']) {
      const sc = await strzelnica(k, profil), g = sc.gracz, T = g.walka, d = g.d, M = d.M;
      const stan = {}, dol = T.def.filter(w => w.gora < 0);
      const pj = d.pjWariantu || d.pj, ob = pj.obiekty;
      assert.ok(pj.objetoscDoMasy > 0);
      assert.equal(d.masaObjetosci, GESTOSC * pj.objetoscDoMasy);
      assert.deepEqual(ob.filter(o => o.ruchomaWieza).map(o => o.nazwa).sort(),
        T.def.filter(w => w.ukryjCzesc).map(w => w.nazwa).sort(), 'tylko części zastępowane ruchomą wieżą');
      for (const w of T.def) {
        const n = stan[w.bron] ??= [0, 0];
        n[0]++; if (w.gora < 0) n[1]++;
      }
      assert.deepEqual(stan, uzbrojenie[k]);
      const dysze = (DYSZE_MODELI[k] || rozstawDysz(d)).pion.filter(n => n.nz < 0);
      const zerwane = new Set();
      const plytaNosna = (w) => { let o = w.o; for (let j = 0; j < 2 && ob[o].podpora; j++) o = M.nazwa.indexOf(ob[o].podpora); return o; };
      for (const w of dol) {
        const wspolna = zerwane.has(plytaNosna(w));       // na superkapitale dwie wieże potrafią stać na jednej blasze: giną razem z nią
        assert.equal(T.zyje[T.def.indexOf(w)], wspolna ? 0 : 1, w.nazwa + ' działa po utracie sąsiednich płyt');
        if (wspolna) continue;
        const [x, y, z] = w.p.map((q, i) => q + d.com[i]);
        assert.ok(z < 0 && !w.wyrzutnia);
        for (const n of dysze) assert.ok(Math.hypot(n.x - x, n.y - y) > n.r + promien(w), w.nazwa + ' dysza');
        for (const v of dol) if (v !== w) {
          assert.ok(Math.hypot(v.p[0] - w.p[0], v.p[1] - w.p[1]) > promien(w) + promien(v) || ponad(w, v) || ponad(v, w), w.nazwa + ' i ' + v.nazwa);
        }
        const o = plytaNosna(w), stopa = w.ukryjCzesc ? M.nazwa.indexOf(ob[w.o].podpora) : w.o;
        zerwane.add(o);
        assert.equal(ob[o].typ, 'plyta', w.nazwa);
        // W osi czopa musi leżeć trójkąt wskazanej płyty, dosięgany przez barbetę.
        const [cx, cy, cz] = w.p, pudla = d.glb.trafienia.aabb;
        const traf = promienWObiekty(g.stan, d.glb.trafienia, cx, cy, cz, 0, 0, 1, i => i !== o);
        assert.ok(traf && traf.z <= pudla[6 * stopa + 5] + 0.01, w.nazwa + ' styk z pancerzem');
        const [px, py, pz] = M.srodek.slice(3 * o, 3 * o + 3);
        strzal(g.model, g.stan, g.X, { o, x: px, y: py, z: pz, nx: 0, ny: 0, nz: -1 },
          { obrazenia: 2 * g.stan.hp[o] / g.stan.pochlanianie[o], promien: 1, wybuch: 0 }, 0, 0, 1, sc.czas);
        assert.equal(g.stan.stan[o], 1);
        assert.equal(g.stan.stan[w.o], 1);
        sc.walka.krok();
        assert.equal(T.zyje[T.def.indexOf(w)], 0, w.nazwa);
      }
      assert.ok(T.def.every((w, i) => !!T.zyje[i] === (w.gora > 0)));
    }
  });

  if (k !== 'frachtowiec' && k !== 'jacht-tn') test(k + ' — artyleria w ośmiu sektorach', dane, async () => {
    const sc = await strzelnica(k), W = sc.walka, g = sc.gracz, T = g.walka, strzelaly = new Set();
    const S = sektoryOkretu(k);
    for (const [nazwa, punkt] of Object.entries(S)) {
      for (const a of [T.yaw, T.pitch, T.przel, T.salwa]) a.fill(0);
      W.ogien(g.id, 1, true, { punkt }); W.ogien(g.id, 2, true);
      const salwa = new Set();
      for (let j = 0; j < 380; j++) { W.krok(); sprawdzStrzaly(sc, salwa); }
      // Na obu lekkich okrętach TN pod kilem stoją wyłącznie działka obrony punktowej.
      if (k === 'niszczyciel-tn' || k === 'fregata-tn') {
        const wZasiegu = ['nad', 'lewa', 'prawa'].includes(nazwa);
        assert.deepEqual(new Set([...salwa].map(w => w.gora)), new Set(wZasiegu ? [1] : []), nazwa);
      } else sprawdzSektor(salwa, nazwa, T.def.some(w => siegaPionu(w, S.pion)));
      for (const w of salwa) strzelaly.add(w);
    }
    assert.deepEqual([...T.def.filter(w => w.grupa <= 2 && !strzelaly.has(w))], []);
  });

  test(k + ' — PD w ośmiu sektorach, nalot rakiety i myśliwca od dołu', dane, async () => {
    const sc = await strzelnica(k), W = sc.walka, g = sc.gracz, m = W.male;
    // Cele kontrolne mają własnego właściciela slotów. Nie zajmują puli rakiet okrętu.
    for (const rodzaj of [RODZAJ_MALEGO.RAKIETA, RODZAJ_MALEGO.MYSLIWIEC]) {
      const rak = rodzaj === RODZAJ_MALEGO.RAKIETA;
      for (const [nazwa, p] of Object.entries(maleOkretu(k))) {
        const nalot = nazwa === 'pod';
        if (!nalot && (rak || k === 'iron-skull')) continue;
        const v = p.map(x => nalot ? -x / 5 : 0), salwa = new Set();
        let zestrzelony = false;
        m.obsluga(rodzaj, () => { zestrzelony = true; });
        const s = m.dodaj(rodzaj, 99, 'piraci', rak ? 6 : 12, rak ? 60 : 100, ...p, ...v, -1, g.id), gen = m.gen[s];
        for (let j = 1; j <= 270 && !zestrzelony; j++) {
          m.nowyKrok(); m.przesun(s, gen, ...p.map((x, a) => x + v[a] * j * DT), ...v);
          W.krok(); sprawdzStrzaly(sc, salwa);
        }
        m.usun(s, gen);
        // górne działka jachtu stoją za garbem biodra: cel na wysokości okrętu biorą same dolne
        if (k === 'jacht-tn' && (nazwa === 'lewa' || nazwa === 'prawa')) assert.deepEqual(new Set([...salwa].map(w => w.gora)), new Set([-1]), nazwa);
        else if (k !== 'iron-skull') sprawdzSektor(salwa, nazwa, true);
        else assert.equal(salwa.size, 0, 'Iron Skull nie ma PD');
        if (nalot) assert.equal(zestrzelony, k !== 'iron-skull', rak ? 'rakieta' : 'myśliwiec');
      }
    }
  });
}

test('AUTO — dwie baterie tej samej grupy strzelają jednocześnie do różnych okrętów', dane, async () => {
  const sc = await scenaAi(), g = sc.gracz, W = sc.walka, T = W.wiezeOkretu(g);
  g.ustawPoze(0, 0, 0, 0);
  const cele = [1800, -1800].map(z => sc.dodajOkret('bellator', { x: 3500, y: 0, z, kurs: 0, ai: false }));
  W.ustawNastawy(NASTAWY_GRY); W.celeWskazane(g.id, cele); W.autoGrup(g.id, 1 << 1);
  for (let j = 0; j < 180; j++) {
    W.krok();
    const salwa = new Set();
    sprawdzStrzaly(sc, salwa);
    for (const w of salwa) assert.equal(T.celA[T.def.indexOf(w)], cele[w.gora > 0 ? 0 : 1]);
    if (new Set([...salwa].map(w => w.gora)).size === 2) return;
  }
  assert.fail('brak równoczesnej salwy');
});

test('NPC z włączonym AI otwiera ogień dolną baterią do Atlasa poniżej', dane, async () => {
  const sc = await scenaAi(), W = sc.walka, [x, y, z] = sc.gracz.model.ramaM.o;
  const id = sc.dodajOkret('bellator', { x, y: y + 3500, z: z + 1800, kurs: -Math.PI / 2, strona: 'piraci', ai: true });
  sc.ai.rozkaz('wlacz', id, true); W.ustawNastawy(NASTAWY_GRY);
  const T = W.wiezeOkretu(sc.okrety.find(o => o.id === id));
  for (let j = 0; j < 240; j++) {
    sc.krok();
    for (let i = 0; i < W.nStrzalow; i++) {
      const o = i * ZD_STRZAL;
      if (W.strzaly[o + 10] !== id) continue;
      const w = T.def[W.strzaly[o + 11]];
      if (w.grupa !== 1) continue;
      assert.equal(w.gora, -1); assert.ok(W.strzaly[o + 5] < 0);
      return;
    }
  }
  assert.fail('AI nie otworzyło ognia');
});
