// Miejsca startu i F9 przy stacji PORT: prawdziwy `modulStoczni.podejscie`, prawdziwa kamera (bez reżysera i z nim) i prawdziwe trójkąty ringu. Oko nie może stanąć w konstrukcji bramy
// G0001, znaku stacji ani portalu, a brama nie może zasłonić okrętu. Do tego kadr „M03 · przeładunek z bliska”, w którym okręt czeka niżej, odkąd nad nim wisi rampa portu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { krokKamery, utworzKamere, ustawZblizenie } from '../src/gra/kamera.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { utworzRezysera, wejscieRezysera } from '../src/gra/stocznia/rezyserRingu.js';
import { utworzPunktyWidokowe } from '../src/gra/stocznia/punktyWidokowe.js';
import { PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { PODEJSCIE_TORU, zPodejsciemToru } from '../src/gra/tor/stanToru.js';
import { czescToru, otoczenie, ringZKoleja, siatkaPrzeszkod } from './helpers/skrajniaRingu21.mjs';

const R = ringZKoleja('Ziemia'), { o, uklad } = R, SR = uklad.srodekRingu, OD = -32000, DO = 4000, LISTA = zPodejsciemToru(PODEJSCIE_ZIEMI, uklad), P = uklad.punkty.podejscia, DL = 1704;
const naLuk = (x, y) => { const X = x - SR.x, Y = y - SR.y; let s = (o.kat - Math.atan2(Y, X)) * o.r; s -= o.obwod * Math.round(s / o.obwod); return { s, bok: Math.hypot(X, Y) - o.r }; };
/** Sześć sekund po F9 na miejscu `id`: `co(klatka)` dziesięć razy na sekundę. */
function poF9(id, wariant, widoki, co, u_ = uklad) {
  const W = 1920, H = 1080, p = u_.punkty.podejscia[id], k = utworzKamere(W, H), u = { X: p.x, Y: p.y }, c = Math.cos(p.kurs), s = Math.sin(p.kurs), we = { u, dt: 1 / 60, poza: [0, 0, p.z], v: [0, 0], R: [c, -s, 0, s, c, 0, 0, 0, 1] }, t = { teraz: 0, dtK: 1 / 60, dtGry: 1 / 60, wej: {} };
  ustawZblizenie(k, DL, 300); k.ring = utworzKadrRingu(u_, 'auto'); if (widoki) k.ring.rezyser = utworzRezysera(u_, wariant, { widoki });
  const ctx = { kam: k, u, S: { mysz: { x: W / 2, y: H / 2 }, pauza: false }, okno: { W, H }, fiz: { gracz: { d: { com: [0, 0, 0] } }, napedStan: null, torStan: null }, hak: {}, przelaczniki: { wartosc: () => id }, F: { ustawGracza() {} }, okr3d: { obrazGracza: () => ({ rama: { pos: we.poza, R: we.R } }) } }, M = { ...modulStoczni, uklad: u_, obraz: null, dok: null, lotBrama: null };
  M.podejscie(ctx); let q = null, m = naLuk(p.x, p.y);
  for (let i = 0; i < 360; i++) { t.teraz = i * 1000 / 60; M.przedKrokiem(ctx, t); if (k.ring.rezyser) wejscieRezysera(k.ring.rezyser, ctx, t); const kad = krokKamery(k, we), e = kad.position; q = { ...naLuk(e.x, e.y), z: e.z, okret: { ...m, z: p.z } }; if (i % 6 === 0) co?.(q, i / 60); }
  return q;
}

test('F9 przy stacji PORT: oko poza bramą G0001, znakiem i portalem, a okręt niczym nie zasłonięty, z reżyserem kadru i bez niego', async () => {
  const K = o.krok, L = await otoczenie(R, Math.floor(OD / K) - 1, Math.ceil(DO / K) + 1), d = R.T.siec.stacje[0].dane;
  for (const [id, s] of [['wykop-stromy', (d.wykop[0] + d.wykop[1]) / 2], ['portal-stromy', (d.portal[0] + d.portal[1]) / 2]]) { const m = await czescToru(id), t = new Float64Array(m.length); for (let i = 0; i < m.length; i += 3) { t[i] = m[i] + s; t[i + 1] = m[i + 1] + 2900; t[i + 2] = m[i + 2]; } L.push({ nazwa: id, t }); }
  const S = siatkaPrzeszkod(L, { od: OD, dok: DO, b0: -6000, b1: 26000, z0: -4400 }), oko = { x0: -1, x1: 1, pol: 1, z0: -1, z1: 1 }, belka = { x0: -20, x1: 20, pol: 6, z0: -6, z1: 6 }, widoki = utworzPunktyWidokowe(uklad, { dworce: true, rozjazdy: true }), byly = [];
  for (const { wartosc: id } of LISTA.opcje) {
    const p = P[id]; if (!p || id === PODEJSCIE_TORU || Math.abs(p.z) > 2500) continue; const m = naLuk(p.x, p.y); if (m.s < OD + 6000 || m.s > DO - 7000) continue; byly.push(id);
    for (const wariant of ['wylaczony', 'filmowy']) poF9(id, wariant, widoki, (q, t) => {
      const gdzie = `${id}, ${wariant}, ${t.toFixed(1)} s, oko ${q.s | 0} / ${q.bok | 0} / ${q.z | 0}`; assert.equal(S.dotyka(oko, { s: q.s, y: q.bok, z: q.z, psi: 0 }, 15), '', gdzie);
      const ds = q.okret.s - q.s, db = q.okret.bok - q.bok, dz = q.okret.z - q.z, dl = Math.hypot(ds, db, dz), n = Math.ceil(dl / 36), psi = Math.atan2(db, ds); for (let j = 1; j < n && dl * (1 - j / n) > DL / 2; j++) { const f = j / n; assert.equal(S.dotyka(belka, { s: q.s + ds * f, y: q.bok + db * f, z: q.z + dz * f, psi }, 0), '', `${gdzie}: zasłania okręt`); }
    });
  }
  for (const id of ['STACJA', 'BRAMA', 'SLUZA', 'TRANSFER', 'KANAL', 'NABRZEZE']) assert.ok(byly.includes(id), `${id} nie sprawdzone`);
});

test('przeładunek z bliska: okręt czeka pod rampą portu, a oko patrzy na suwnicę z tej samej wysokości co bez tunelu', () => {
  const zRampa = poF9('PRZELADUNEK', 'wylaczony', null, null), bez = ringZKoleja('Ziemia', { tunelA: false }), stary = poF9('PRZELADUNEK', 'wylaczony', null, null, bez.uklad);
  assert.equal(P.PRZELADUNEK.z, bez.uklad.punkty.podejscia.PRZELADUNEK.z - 310); assert.ok(Math.abs(zRampa.z - stary.z) < .5 && Math.abs(zRampa.bok - stary.bok) < .5 && Math.abs(zRampa.s - stary.s) < .5, `oko ${zRampa.z.toFixed(1)} zamiast ${stary.z.toFixed(1)}`);
});
