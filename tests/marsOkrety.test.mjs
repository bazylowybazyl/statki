// Pancernik, niszczyciel M-07 i fregata M-14 Marsa w grze: rejestr, uzbrojenie na stanowiskach modelu, dolne baterie,
// wnętrzności, tarcza, dysze MAIN ARES, działo osiowe Grot, AI w walce (scripts/blender/mars/eksport_gry.py <model>).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { MODELE_SZKIELETU, masaGryModelu } from '../src/okrety-szkielet/modele.js';
import { wiezeModelu, liczbyGrup, WIENIEC_PODSTAWY } from '../src/okrety-szkielet/walka/gniazda.js';
import { GRUPY, RODZINY_WIEZ, WIENIEC_MARSA, bronOkretu } from '../src/okrety-szkielet/walka/bronie.js';
import { wylotLufy, ID_BRONI, ZD_STRZAL, ZD_TRAF } from '../src/okrety-szkielet/walka/walka.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { tarczaModelu } from '../src/okrety-szkielet/tarcze/tarcza.js';
import { RDZENIE_MODELI } from '../src/okrety-szkielet/wnetrznosci/dane.js';
import { stronaModelu } from '../src/okrety-szkielet/ai/strony.js';
import { DZIALA_OSIOWE, osDeimosa, wylotDeimosa } from '../src/okrety-szkielet/walka/deimos.js';
import { DyszeOkretu } from '../src/3d/okretySzkielet/dysze3D.js';
import { Dziala3D, profilDziala } from '../src/3d/weapons/dziala3D.js';
import { flotaMarsa, SKLAD_MARSA } from '../src/gra/ai/panelFlot.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { daneModelu } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';

/** Scena jak w grze (rzadki szkielet, masy z gry) z Atlasem gracza i okrętami Marsa do dodawania. */
async function scena() {
  const modele = {};
  for (const k of ['atlas', 'bellator', ...NOWE]) modele[k] = await daneModelu(k);
  return new ScenaSzkieletu(modele, { gracz: 'atlas', kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
}

const NOWE = ['pancernik-mars', 'niszczyciel-mars', 'fregata-mars'];
const dane = { skip: NOWE.some((k) => !existsSync(`assets/statki-szkielet/${k}/rzadki/plyty.json`)) };

// Uzbrojenie na stanowiskach modelu: broń → [górne, dolne].
const UZBROJENIE = {
  'pancernik-mars': { mars_valkyrie: [2, 0], mars_flak: [2, 2], mars_phobos: [2, 2], mars_hydra: [2, 0], mars_pd: [0, 2] },
  'niszczyciel-mars': { mars_valkyrie: [1, 0], mars_pd: [2, 0], mars_hydra: [1, 0], mars_phobos: [0, 2], mars_flak: [0, 2] },
  'fregata-mars': { mars_phobos: [1, 1], mars_pd: [1, 0], mars_hydra: [2, 0], torpedo_salvo: [2, 0], mars_flak: [0, 1] }
};
const SILNIKI = { 'pancernik-mars': 6, 'niszczyciel-mars': 3, 'fregata-mars': 2 };
// Odpowiednik TN tej samej klasy (tarcza, reaktor, masa): Mars najwyżej ~30% wyżej.
const TN = { 'pancernik-mars': 'bellator', 'niszczyciel-mars': 'hasta', 'fregata-mars': 'custos' };

test('Rejestr: trzy okręty Marsa bez strony domyślnej, liczby w paśmie odpowiednika TN', () => {
  for (const k of NOWE) {
    const m = MODELE_SZKIELETU[k];
    assert.ok(m.mars && m.wiezeZPodstawy, k);
    assert.equal(stronaModelu(k), 'neutralny', 'strona tylko z panelu G');
    const tn = TN[k];
    for (const [a, b] of [[tarczaModelu(k).max, tarczaModelu(tn).max], [RDZENIE_MODELI[k].hp, RDZENIE_MODELI[tn].hp],
      [masaGryModelu(k), masaGryModelu(tn)]]) assert.ok(a >= b && a <= 1.3 * b, `${k}: ${a} wobec ${b}`);
    assert.ok(tarczaModelu(k).max < tarczaModelu('supercapital-mars').max);
  }
  assert.deepEqual(flotaMarsa(Object.fromEntries(SKLAD_MARSA.map((k) => [k, {}]))), [...SKLAD_MARSA]);
  assert.deepEqual(flotaMarsa({ 'fregata-mars': {} }), ['fregata-mars', 'fregata-mars', 'fregata-mars']);
});

for (const k of NOWE) {
  test(`${k}: wieże na stanowiskach modelu, skala z podstawy, dolne baterie, wyrzutnie bez wieży`, dane, async () => {
    const d = await daneModelu(k), wieze = wiezeModelu(d), licz = {};
    for (const w of wieze) {
      const l = (licz[w.bron] ??= [0, 0]);
      l[w.gora > 0 ? 0 : 1]++;
      assert.equal(w.ukryjCzesc, false, 'podstawa zostaje w obrazie');
      const e = d.pj.obiekty[w.o], R = w.rodzina && RODZINY_WIEZ[w.rodzina];
      if (R) {
        // promień podstawy: z eksportu (mocowania pochylone — `wieniec`) albo pół mniejszego boku pudła
        const r = e.wieniec > 0 ? e.wieniec / WIENIEC_PODSTAWY : 0.5 * Math.min(e.pudlo.max[0] - e.pudlo.min[0], e.pudlo.max[1] - e.pudlo.min[1]);
        assert.ok(Math.abs(w.skala * WIENIEC_MARSA[w.rodzina] - WIENIEC_PODSTAWY * r) < 1e-9, `${w.nazwa} wieniec na podstawie`);
        assert.ok(r > 3 && r < 25, w.nazwa);
        // dolna wieża pod dnem, górna nad pokładem w swoim miejscu (oś Z gniazda)
        assert.equal(w.gora, Math.sign(e.transformacja.macierz[2][2]));
        if (w.osie) assert.ok(Math.abs(w.osie[8]) < 0.95, `${w.nazwa}: oś pochylona jak w modelu`);
      } else {
        assert.ok(w.wyrzutnia && bronOkretu(w.bron).rodzaj === 1, `${w.nazwa}: wyrzutnia bez wieży`);
        assert.equal(w.skala, 1);
      }
    }
    assert.deepEqual(licz, UZBROJENIE[k]);
    const g = liczbyGrup(wieze);
    assert.ok(g[GRUPY.DZIALA] > 0 && g[GRUPY.RAKIETY] > 0 && g[GRUPY.OBRONA] > 0, JSON.stringify(g));
    if (k === 'fregata-mars') {
      // Wyloty torped: wylot przed czołem tuby, kierunek osi dziobu; wyrzutnie pionowe — w górę.
      const P = [0, 0, 0], M = [1, 0, 0, 0, 1, 0, 0, 0, 1], o = [0, 0, 0], dir = [0, 0, 0];
      const tuby = wieze.filter((w) => w.tuba), vls = wieze.filter((w) => w.bron === 'mars_hydra');
      assert.equal(tuby.length, 2);
      wylotLufy(tuby[0], 0, 0, 1, P, M, o, dir);
      assert.deepEqual(dir, [1, 0, 0]);
      wylotLufy(vls[0], 0, 0, 0, P, M, o, dir);
      assert.deepEqual(dir, [0, 0, 1]);
    }
  });

  test(`${k}: silniki MAIN z części modelu w barwie ARES, komora reaktora w kadłubie, tarcza`, dane, async () => {
    const d = await daneModelu(k), M = d.M;
    const poza = new Float32Array(M.n * POZA_FLOAT);
    for (let b = 0; b < poza.length; b += POZA_FLOAT) poza[b] = poza[b + 5] = poza[b + 10] = 1;
    const dy = new DyszeOkretu({ d, stan: { M, poza, stan: new Uint8Array(M.n) } }, {}, { struga: 1, blysk: 0 });
    assert.equal(dy.glowne.length, SILNIKI[k]);
    const ares = new DyszeOkretu({ d: await daneModelu('supercapital-mars'), stan: { M, poza, stan: new Uint8Array(M.n) } }, {}, null);
    assert.equal(dy.paletaMain, ares.paletaMain);
    const tyl = d.obrys.x0;
    for (const n of dy.glowne) {
      assert.match(M.nazwa[n.plyta], /^czesc__silnik-/);
      assert.ok(n.r > 5 && n.r < 25, `promień ${n.r}`);
      assert.ok(n.p[0] < tyl + 0.4 * (d.obrys.x1 - d.obrys.x0), 'wylot na rufie');
    }
    const R = RDZENIE_MODELI[k];
    const x = R.x - d.com[0], i = Math.floor((x - d.mapa.x0) / d.mapa.cell), j = Math.floor((-d.com[1] - d.mapa.y0) / d.mapa.cell);
    const c = j * d.mapa.W + i;
    assert.ok(R.z - d.com[2] > d.mapa.bot[c] && R.z - d.com[2] < d.mapa.top[c], 'komora reaktora między dnem a pokładem');
  });
}

test('Niszczyciel M-07: działo osiowe Grot w stałych szynach dziobu strzała tylko w stożku, AI go używa', dane, async () => {
  const cfg = DZIALA_OSIOWE['niszczyciel-mars'];
  assert.equal(cfg.karta.id, 'mars_grot');
  assert.ok(cfg.kat < DZIALA_OSIOWE['supercapital-mars'].kat);
  const sc = await scena();
  const g = sc.gracz, b = g.model.bodies[0].pos;
  const id = sc.dodajOkret('niszczyciel-mars', { x: b.x - 4200, y: b.y, z: b.z, kurs: 0, strona: 'piraci', ai: true });
  const npc = sc.walka.okretId(id), s = npc.deimos.stan;
  assert.ok(npc.deimos.o >= 0, 'część czesc__bron-grot-001');
  const wylot = wylotDeimosa(npc, 0, []), os = osDeimosa(npc, []);
  assert.ok(wylot[0] > os[0], 'wylot przed osią w stronę dziobu');
  sc.ai.rozkaz('wlacz', id, true);
  const strzaly = [];
  let traf = 0;
  for (let i = 0; i < Math.round(40 / DT) && !strzaly.length; i++) {
    sc.krok();
    const W = sc.walka;
    for (let j = 0; j < W.nStrzalow; j++) if (ID_BRONI[W.strzaly[j * ZD_STRZAL + 9]] === 'mars_grot') strzaly.push(W.strzaly[j * ZD_STRZAL + 10]);
    for (let j = 0; j < W.nTrafien; j++) if (ID_BRONI[W.trafienia[j * ZD_TRAF + 9]] === 'mars_grot') traf++;
  }
  assert.deepEqual(strzaly, [id], 'AI oddało strzał z Grota');
  assert.ok(s.deimos > 0, 'przeładowanie po strzale');
  assert.equal(g.deimos, null);
  void traf;
});

test('Okręty Marsa pod AI lecą do celu, obracają wieże, strzelają i giną', dane, async () => {
  const sc = await scena();
  const g = sc.gracz, b = g.model.bodies[0].pos;
  const ids = NOWE.map((k, i) => sc.dodajOkret(k, { x: b.x + 5000, y: b.y + (i - 1) * 900, z: b.z, kurs: Math.PI, strona: 'piraci', ai: true }));
  for (const id of ids) sc.ai.rozkaz('wlacz', id, true);
  const okr = ids.map((id) => sc.walka.okretId(id)), start = okr.map((o) => ({ ...o.model.bodies[0].pos }));
  const yaw0 = okr.map((o) => sc.walka.wiezeOkretu(o).yaw.slice());
  for (let i = 0; i < Math.round(20 / DT); i++) sc.krok();
  okr.forEach((o, i) => {
    const p = o.model.bodies[0].pos;
    assert.ok(Math.hypot(p.x - start[i].x, p.y - start[i].y) > 50, `${o.d.klucz} leci`);
    assert.ok(o.strzalyLicz > 0, `${o.d.klucz} strzela`);
    const W = sc.walka.wiezeOkretu(o);
    assert.ok(W.yaw.some((v, j) => Math.abs(v - yaw0[i][j]) > 0.05), `${o.d.klucz} obraca wieże`);
  });
  // Rdzeń reaktora (jak rozkaz narzędzi `zniszczRdzen`): okręt ginie w najbliższym kroku i milknie.
  sc.wnetrznosci.ustaw(true);
  for (const o of okr) sc.wnetrznosci.stan(o).hp = 0;
  for (let i = 0; i < 5; i++) sc.krok();
  for (const o of okr) assert.ok(!o.dzialajacy, `${o.d.klucz} po zniszczeniu rdzenia jest wrakiem`);
});

test('Grot w partii efektów Marsa: skończone dane strzału i trafienia', () => {
  const d = new Dziala3D(new THREE.Scene(), new THREE.Texture(), { point() {} });
  const p = profilDziala('', 'mars_grot'), x = 6600000, y = -8300000;
  assert.ok(p && p.szyna);
  d.poczatek(x, y);
  d.pocisk(p, 'Capital', x, y, 5, 16000, 0, 0, 0.07, 0.3);
  d.zdarzenie(p, 'Capital', true, 0.04, x, y, 0, 0, 0, 0, 0, 0, 0, true);
  d.koniec(0.1);
  assert.ok(d.ile > 1 && d.dane.subarray(0, d.ile * 16).every(Number.isFinite));
});
