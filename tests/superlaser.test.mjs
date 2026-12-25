// Superlaser superkapitału Marsa „Olimp” (`src/okrety-szkielet/walka/superlaser.js`): ładowanie i energia, stożek dziobu, tarcza, która
// zatrzymuje wiązkę, wiercenie w gołym kadłubie aż na wylot, pilot NPC, który nie strzela przez swoich, i droga do obrazu przez migawkę.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { daneModelu } from './helpers/aiScena.mjs';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { NASTAWY_GRY } from '../src/okrety-szkielet/walka/bronie.js';
import { osDeimosa } from '../src/okrety-szkielet/walka/deimos.js';
import { SUPERLASER, SUPERLASERY } from '../src/okrety-szkielet/walka/superlaser.js';
import { zbierzKrok, zastosujKrok } from '../src/okrety-szkielet/migawka.js';
import { CelownikSuperbroni } from '../src/gra/walka/superbronie.js';

const klucz = 'olimp-mars', dane = { skip: !existsSync(`assets/statki-szkielet/${klucz}/rzadki/plyty.json`) };
const K = MASTER_WEAPONS.mars_superlaser, L = K.superlaser;

async function scena(tarcze = false) {
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js'), modele = {};
  for (const k of [klucz, 'supercapital-tn', 'bellator']) modele[k] = await daneModelu(k);
  const sc = new ScenaSzkieletu(modele, { gracz: klucz, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  sc.gracz.ustawPoze(0, 0, 0, 0); sc.walka.ustawNastawy(NASTAWY_GRY); sc.tarczeWl = tarcze;
  sc.krok();
  const g = sc.gracz, S = g.superlaser, p = osDeimosa(g, [0, 0, 0], S.cfg);
  /** Okręt `d` jednostek przed wylotem, burtą do niego. */
  const cel = (d, o = {}) => sc.walka.okretId(sc.dodajOkret(o.model || 'supercapital-tn', { x: p[0] + d, y: p[1], z: p[2], kurs: Math.PI / 2, strona: 'piraci', ai: false, ...o }));
  return { sc, g, S, s: S.stan, p, cel, kroki: (sek) => { for (let i = Math.round(sek / DT); i > 0; i--) sc.krok(); } };
}

test('karta i miejsce na okręcie: tylko Mars, wąski stożek, zasięg większy niż każdej wieży, lufa w osi kadłuba', () => {
  assert.deepEqual(Object.keys(SUPERLASERY), [klucz]);
  assert.ok(SUPERLASER.kat < 8 * Math.PI / 180 && SUPERLASER.zasieg === 2 * K.baseRange);
  const c = SUPERLASERY[klucz];
  assert.ok(c.os[1] === 0 && c.os[2] === 0 && c.cewki.x1 < c.os[0] && c.cewki.x1 - c.cewki.x0 > 1500, 'cewki biegną przez pół okrętu');
  for (const W of Object.values(MASTER_WEAPONS)) if (W.superlaser) assert.ok(W.id.startsWith('mars_'), `${W.id}: superlasery ma tylko Mars`);
});

test('ładowanie: energia z góry, zwrot po anulowaniu, odmowa poza stożkiem i zasięgiem', dane, async () => {
  const { sc, g, S, s, p, cel, kroki } = await scena(), Z = g.walka.zasoby, U = sc.superbronie;
  const t = cel(5000), rozkaz = { okret: t.id, lokalny: [0, 0, 0] }, e0 = Z.energia;
  assert.equal(U.uruchom('superlaser', rozkaz), 'ok');
  assert.ok(Math.abs(e0 - Z.energia - K.energyCost) < 1, 'cena przy starcie ładowania');
  kroki(1);
  assert.ok(s.faza === 'ladowanie' && Math.abs(s.u - 1 / K.chargeTime) < 0.01);
  assert.equal(U.uruchom('superlaser', rozkaz), 'zajeta');
  assert.equal(s.faza, 'ladowanie', 'drugi rozkaz nie przerywa ładowania');
  U.uruchom('anuluj');
  assert.ok(s.faza === '' && s.wynik === 'anulowano' && Z.energia > e0 - 1 && !s.superlaser, 'energia wraca, bez przeładowania');
  const obok = [p[0] + 5000, p[1] + 5000 * Math.tan(SUPERLASER.kat * 1.2), p[2]];
  assert.equal(U.uruchom('superlaser', { punkt: obok }), 'os');
  assert.equal(U.uruchom('superlaser', { punkt: [p[0] + SUPERLASER.zasieg + 50, p[1], p[2]] }), 'zasieg');
  assert.equal(U.uruchom('deimos', { punkt: [p[0] + 5000, p[1], p[2]] }), 'ok', 'bateria Deimos ma własny rozkaz');
  U.uruchom('anuluj');
  Z.energia = K.energyCost - 1;
  assert.equal(U.uruchom('superlaser', { punkt: [p[0] + 5000, p[1], p[2]] }), 'energia');
  assert.equal(S.oplacone, 0);
});

test('tarcza zatrzymuje wiązkę i traci moc co impuls, kadłub za nią zostaje cały', dane, async () => {
  const { sc, s, cel, kroki } = await scena(true), t = cel(5000);
  kroki(4);
  const T = t.tarcza, hp0 = T.val, zerw0 = t.zerwLicz;
  assert.ok(T.blokuje() && hp0 > 0);
  sc.superbronie.uruchom('superlaser', { okret: t.id, lokalny: [0, 0, 0] });
  kroki(K.chargeTime + 0.5);
  assert.ok(s.faza === 'strzal' && s.pole === 1 && s.kontakt === 0);
  assert.ok(s.bx < t.model.bodies[0].pos.x - 100, 'wiązka kończy się na polu, przed kadłubem');
  assert.ok(hp0 - T.val > 4 * K.baseDamage * 0.5, `ubyło ${Math.round(hp0 - T.val)}`);
  assert.ok(s.belki === 0 && s.plyty === 0 && t.zerwLicz === zerw0);
});

test('bez tarczy wiązka wierci się w okręt, przechodzi na wylot i trafia następnego', dane, async () => {
  const { sc, s, cel, kroki } = await scena(), a = cel(4200), b = cel(6200, { model: 'bellator' });
  sc.superbronie.uruchom('superlaser', { okret: a.id, lokalny: [0, 0, 0] });
  kroki(K.chargeTime + 0.1);
  assert.equal(s.faza, 'strzal');
  const wejscie = s.ix, koniec0 = s.bx, v = L.wiercenie / Math.sqrt(a.d.twardosc);
  kroki(0.25);
  assert.ok(Math.abs(s.bx - koniec0 - v * 0.25) < 0.1 * v * 0.25 && s.bx < b.model.bodies[0].pos.x, 'czoło wiązki wchodzi coraz głębiej, w twardym kadłubie wolniej');
  assert.ok(Math.abs(s.ix - wejscie) < 60, 'żar stoi na wejściu');
  kroki(L.sustain - 0.45);
  assert.ok(s.belki > 40 && s.plyty > 5, `${s.belki} belek, ${s.plyty} płyt`);
  assert.ok(b.zerwLicz > 0 || (b.stan.licz.oderwane || 0) > 0, 'przewiercony okręt przepuszcza wiązkę do następnego');
  kroki(L.fade + 0.3);
  assert.ok(s.faza === '' && s.strzal === 1 && s.superlaser > K.cooldown - L.sustain - L.fade - 1);
  assert.equal(sc.superbronie.uruchom('superlaser', { punkt: [s.ax + 4000, s.ay, s.az] }), 'czekaj');
});

test('pilot NPC: strzela, gdy cel stoi przed dziobem, ale nie przez okręt swojej strony', dane, async () => {
  const { sc, S, p } = await scena(), npc = { strona: 'piraci' };
  const cel = sc.walka.okretId(sc.dodajOkret('supercapital-tn', { x: p[0] + 7000, y: p[1], z: p[2], kurs: Math.PI / 2, strona: 'tn', ai: false }));
  S.cel = cel; osDeimosa(sc.gracz, S.p, S.cfg); S.c.set([p[0] + 7000, p[1], p[2]]);
  assert.equal(S._wolno(sc, npc), true);
  const swoj = sc.walka.okretId(sc.dodajOkret('bellator', { x: p[0] + 3000, y: p[1] + 100, z: p[2], kurs: 0, strona: 'piraci', ai: false }));
  assert.equal(S._wolno(sc, npc), false, 'swój na linii');
  swoj.model.bodies[0].pos.y += 2000;
  assert.equal(S._wolno(sc, npc), true, 'swój odleciał z linii');
});

test('migawka niesie stan do obrazu, a klawisz 8 wybiera superlaser i liczy odpowiedzi osobno od Deimosa', dane, async () => {
  const { sc, s, p, kroki } = await scena(), lustro = await scena(), komunikaty = [];
  const F = { rozkazy: [], superbron: (...a) => F.rozkazy.push(a) };
  const C = new CelownikSuperbroni({ fiz: sc, F, S: { pauza: false }, kam: { cam: { prawo: [1, 0, 0] } }, komunikatWalki: (t) => komunikaty.push(t) }, null);
  C.wybierz('gungnir'); assert.equal(C.wybor, 'superlaser');
  assert.ok(C.ustawCel({ punkt: [p[0] + 5000, p[1], p[2]] }) && Math.abs(C.p[0] - p[0]) < 1, 'celuje od wylotu lufy');
  C.wybierz('hexlance'); assert.equal(C.wybor, 'deimos');
  C.anuluj(); assert.equal(zbierzKrok(sc, 0).superlaser, null, 'bez zmian nic nie wysyła');
  sc.superbronie.uruchom('superlaser', { punkt: [p[0] + 5000, p[1], p[2]] }); C.poKroku();
  assert.equal(C.faza, 'ladowanie'); assert.equal(komunikaty.length, 0);
  kroki(0.5); zastosujKrok(lustro.sc, zbierzKrok(sc, 0));
  assert.ok(lustro.s.faza === 'ladowanie' && Math.abs(lustro.s.u - s.u) < 1e-9);
  C.wybierz('gungnir'); assert.deepEqual(F.rozkazy.at(-1), ['anuluj'], 'ten sam klawisz przerywa ładowanie');
  sc.superbronie.uruchom('anuluj'); C.poKroku(); assert.equal(komunikaty.at(-1), 'ANULOWANO');
});
