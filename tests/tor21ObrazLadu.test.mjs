// Struna na lądzie. Rzeczywisty zestaw gry i listy dla karty, bez przeglądarki.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planRingu } from './helpers/scenaToru.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { utworzTraseSieci21 } from '../src/game/tor21/siec21.js';
import { zSiecia21 } from '../src/3d/tor21/zestaw21.js';
import { wygnijPunkt } from '../src/3d/tor21/luk21.js';
import { DROGA_LADU } from '../src/3d/tor21/szynyLadu.js';
import { POLA, TRYB, utworzRozklad } from '../src/3d/tor21/rozklad21.js';
import { macierzToru } from '../src/okrety-szkielet/naped/torPrzechyl.js';
import { modulToru } from '../src/gra/tor/modul.js';

const { orbita: o, srodek: S } = planRingu();
o.tunelA = true;
o.ladRingu = { r: o.r, kat: o.kat, seed: 1 };
const trasa = utworzTraseSieci21(o), { glowny, zjazd, zwrotnica, wjazdRonda, rondo, wyjazdRonda, odnoga } = trasa.siec.lad;
// Wystarczą rozmiary i liczby trójkątów z katalogu. Zestaw geometrii i WGSL sprawdza tor21ObrazSieci.
const opis = zSiecia21(JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url))));
const czesci = new Map();
for (const [id, c] of Object.entries(opis.czesci)) {
  const pudlo = c.poziomy[0].prostokat;
  czesci.set(id, { ...c, id, pudlo, polowa: (pudlo[3] - pudlo[0]) / 2, zasieg: 1, ile0: 140,
    trojkaty: c.poziomy.map((g) => g.trojkaty), pula: c.poziomy.map((g) => [0, g.trojkaty*3]),
    szklo: 0, ekrany: 0, dodatki: c.fala ? { fala: [0, c.fala.trojkaty*3] } : null });
}
const t = utworzRozklad({ trasa, opis, czesci }), { L, LAD, LUK, oko } = t;
const szyny = L.pelne.get('wiraz-szyna'), platformy = L.pelne.get('platforma-atlas');

function pokaz(s, wybor = 'lad', calosc = false, wyjscie = 'glowny') {
  const p = trasa.poza(s, 0, 0, {}), R = macierzToru(p);
  const e = { x: S.x + p.x - R[0]*3200 + R[2]*650, y: S.y + p.y - R[3]*3200 + R[5]*650, z: p.z - R[6]*3200 + R[8]*650 };
  const przod = [0, 3, 6].map((i) => R[i]*Math.cos(.16) - R[i+2]*Math.sin(.16));
  LAD.kierunek({ trzyma: true, wybor, wyjscie });
  t.ustawOko(e.x - S.x, e.y - S.y, e.z, calosc ? null : { przod, fov: 50, aspect: 16/9 });
  t.zbuduj(20, { ...p, s, v: 90000, jest: true, jedzie: true, swieci: true, pod: 0, przod: 0, tyl: 0 }, calosc ? 1.5 : 1);
  return p;
}

test('karta wygina szyny i kil według wspólnej osi każdej drogi', () => {
  assert.ok(LAD.liczba > 20000);
  assert.ok(LAD.boczne.length < LAD.liczba / 10, 'bez listy przęseł całego obwodu');
  for (const e of [...LAD.boczne, LAD.glowne]) {
    const b = LUK.bufor, j = e.nr*8;
    const m = { ...e, roll: b[j], skret: b[j+1], ky: b[j+2], kz: b[j+3], kat: b[j+4] };
    for (const t of [-1, 0, 1]) for (const [y,z] of [[0,0], [527,-465], [-452,-840], [0,-985]]) {
      const p = e.q.poza(e.u + t*e.dl/2, y, z, {}), w = wygnijPunkt(m, [t*e.skala*946, y, z]);
      const d = Math.hypot(w[0]-p.x, w[1]-p.y, w[2]-p.z);
      assert.ok(d < 1, `${e.q.id}, ${e.u} m, odchylenie ${d} m`);
    }
  }
});

test('iglica nad pasem głównym jest schowana podczas jazdy do Palma Nova', () => {
  function jest() {
    for (let i = 0; i < szyny.ile; i++) if (szyny.d[i*POLA + 13] === LAD.boczne[0].tryb) return true;
    return false;
  }
  pokaz(zwrotnica - 2000, 'zjazd'); assert.equal(jest(), false);
  pokaz(zwrotnica - 2000); assert.equal(jest(), true);
});

for (const tor of [rondo, odnoga]) test(`pozycja i trzy osie platformy zgadzają się z okrętem także w pionie, ${tor.id}`, () => {
  const plyta = { nad: -321.4, pod: -199 }, com = [75, -3, 25], rama = { pos: [0,0,0], R: null };
  const ctx = { u: { X: S.x, Y: S.y }, okr3d: { obrazGracza: () => ({ rama, okret: { d: { com } } }) } };
  const M = { srodek: S, trasa, plyta, rama: {}, drogaObrazu: modulToru.drogaObrazu,
    obraz: { rozklad: t, gracz(s) { assert.equal(trasa.odcinek(s), tor); } } };
  for (let i=0; i<=256; i++) {
    const u = tor.dl*i/256, p = tor.poza(u, 0, plyta.nad, {}), R = rama.R = macierzToru(p);
    for (let j=0; j<3; j++) rama.pos[j] = [p.x,p.y,p.z][j] + R[3*j]*com[0] + R[3*j+1]*com[1] + R[3*j+2]*com[2];
    modulToru.platforma.call(M, ctx, { s: tor.s0 + u, v: 10000 }, 1/120);
    const m = M.rama, q = tor.poza(u, 0, plyta.pod, {}), A = macierzToru(m);
    assert.ok(Math.hypot(m.x-q.x, m.y-q.y, m.z-q.z) < 1e-5);
    assert.ok(A.every((v,j) => Math.abs(v-R[j]) < 1e-6));
  }
});

test('pierwsza ćwiartka odnogi używa szyn ronda i tej samej fali cewek', () => {
  const u = odnoga.wspolne;
  const a = LAD.boczne.find((e) => e.q === odnoga), b = LAD.boczne.find((e) => e.q === rondo);
  assert.ok(Math.abs(a.u - a.dl/2 - u) < 1e-5);
  for (const s of [rondo.s0 + rondo.dl - 20, odnoga.s0 + 20]) {
    pokaz(s, 'lad', true, 'odnoga');
    let m = 0;
    for (let i=0; i<L.swiatlo.ile; i++) if (L.swiatlo.d[i*POLA + 13] === b.tryb) m++;
    assert.equal(m, 1, `cewka na styku przy ${s}`);
  }
});

test('widoczne przęsła lądu bez alokacji w pętli', async () => {
  const G = { jest: true, nr: glowny.nr, u: 7.5e5, swieci: true };
  pokaz(glowny.s0 + G.u);
  const listy = [L.sredni, L.sredniP, L.daleki, L.dalekiP, L.swiatlo, szyny,
    L.pelne.get('wiraz-kil'), L.pelneP.get('wiraz-kil'), L.pelneP.get('wiraz-szyna')];
  const klatka = () => {
    for (let i=0; i<listy.length; i++) listy[i].ile = 0;
    LAD.klatka(G, 6000);
  };
  function warm() { for (let i=0; i<400; i++) klatka(); }
  warm();
  const b = await untilSteady(() => allocatedBytes(klatka, 512)/512, (n) => n < 32, { warm });
  assert.ok(b < 32, `${b} B/klatkę`);
});

test('na zjeździe i dookoła Ziemi platforma, szyny i fala cewek są przy oku, także na szwie', () => {
  for (const q of [zjazd, glowny, wjazdRonda, rondo, wyjazdRonda, odnoga]) {
    for (let i = 0; i < 80; i++) {
      const s = q.s0 + (i === 79 ? q.dl - .5 : q.dl * i / 79), p = pokaz(s);
      assert.equal(t.stan.brak, 0, `brak miejsc przy ${s}`);
      assert.equal(platformy.ile, 1, `platforma przy ${s}`);
      const d = platformy.d;
      assert.ok(Math.hypot(d[0] + oko.x0 - p.x, d[1] + oko.y0 - p.y, d[2] - p.z) < .02);
      assert.ok(Math.abs(d[0]) < 30000 && Math.abs(d[1]) < 30000, 'bez dużych pozycji XY w float32');
      assert.equal(d[13], TRYB.wiraz);
      assert.ok(Math.abs(LUK.bufor[0] - p.przechyl) < 1e-5 && Math.abs(LUK.bufor[4] - p.kat) < 1e-5);
      let fala = false;
      for (let j = 0; j < L.swiatlo.ile; j++) if (Math.abs(L.swiatlo.d[j*POLA + 4] - DROGA_LADU) < 1100) fala = true;
      assert.ok(szyny.ile > 2 && fala, `szyna i cewki przy ${s}`);
      if (q === glowny && i >= 7) {
        assert.equal(t.stan.pojazdy, 0);
        assert.ok(t.stan.trojkaty < 1e6, `budżet przy ${s}`);
      }
    }
  }
  for (const s of [zjazd.s0 + 1e4, zjazd.s0 + zjazd.dl - 2e4, glowny.s0 + 7e5, rondo.s0, rondo.s0 + rondo.dl/4,
    ...odnoga.wezly.map((u) => odnoga.s0 + u)]) {
    pokaz(s, 'lad', true);
    assert.equal(t.stan.brak, 0, `widok ze wszystkich stron przy ${s}`);
  }
});
