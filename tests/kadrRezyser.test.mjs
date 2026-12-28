// REŻYSER KADRU W RINGU (`src/gra/stocznia/rezyserRingu.js`): progi miary we wszystkich lotach, dzisiejsza kamera bez zmian po wyłączeniu, celowanie, kółko,
// Alt, F9, pauza i przełącznik bez skoku, zero śmieci w klatce. Bez karty i bez Chrome. Umowa: docs/nowa-gra/KONTRAKT-rezyser-kadru-ringu.md.
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ringMiary } from '../scripts/ring-kadr/ring.mjs';
import { utworzMury } from '../scripts/ring-kadr/mury.mjs';
import { SCENY } from '../scripts/ring-kadr/sceny.mjs';
import { miejscaZGry, wKadrze } from '../scripts/ring-kadr/miejsca.mjs';
import { KOLUMN, Z, podsumuj, przebieg } from '../scripts/ring-kadr/miara.mjs';
import { przeswitZGry, sterownikWariantu, widokiRingu } from '../scripts/ring-kadr/warianty.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { RD, createRingDirectorRig, snapRingDirector, stepRingDirector } from '../src/game/cameraRig.js';
import { kolko, krokKamery, przelaczTryb, rzutNaEkran, utworzKamere } from '../src/gra/kamera.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { utworzKadrToru } from '../src/gra/tor/kadrToru.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { modulRezysera } from '../src/gra/stocznia/rezyserModul.js';
import { modulWalki } from '../src/gra/walka/modul.js';
import { PRZELACZNIK_REZYSERA, stanRezysera, ustawTrybRezysera, utworzRezysera, wejscieRezysera, wymusUjecie } from '../src/gra/stocznia/rezyserRingu.js';
import { uspokojenie } from '../src/gra/stocznia/rezyserMiejsce.js';
import { utworzPunktyWidokowe } from '../src/gra/stocznia/punktyWidokowe.js';
import { lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';

const R = ringMiary('ziemia'), mury = utworzMury(R), miejsca = await miejscaZGry(R), przeswitGry = await przeswitZGry(R), DEG = 180 / Math.PI, zawin = (a) => a - 360 * Math.round(a / 360);
const pamiec = new Map(), bieg = async (id, wariant, o = {}) => { const k = id + wariant + JSON.stringify(o); if (!pamiec.has(k)) pamiec.set(k, przebieg(R, id, { mury, sterownik: await sterownikWariantu(R, wariant), wariant, ...(o.lekko ? {} : { miejsca, przeswitGry }), ...o })); return pamiec.get(k); };

// ── Dzisiejsza kamera ──
test('wyłączony: kamera jest dokładnie ta sama co bez reżysera, a ta — ta sama co przed jego wpięciem', async () => {
  const W = JSON.parse(readFileSync(new URL('./helpers/kameraRinguPrzed.json', import.meta.url), 'utf8')), kol = ['okoX', 'okoY', 'okoZ', 'px', 'py', 'pz', 'odl'];
  assert.deepEqual(Object.keys(W.sceny).filter((id) => !SCENY[id]), []);      // sceny dopisane później nie mają zapisu sprzed wpięcia
  for (const id of Object.keys(SCENY)) {
    const bez = przebieg(R, id, { mury, lekko: true }), wyl = await bieg(id, 'wylaczony', { lekko: true });
    assert.ok(bez.Z.every((v, i) => Object.is(v, wyl.Z[i])), id + ': bit w bit');
    W.sceny[id]?.forEach((r, j) => r.forEach((v, c) => { const w = bez.Z[j * W.co * KOLUMN + Z[kol[c]]]; assert.ok(Math.abs(w - v) < (c > 2 && c < 6 ? 2e-6 : 2e-3), `${id}, ${j * 3} s, ${kol[c]}: ${w} zamiast ${v}`); }));
  }
});

// ── Progi miary ──
/**
 * Czego scena nie musi spełnić i dlaczego. Tor: jego ujęcia zostają takie, jakie są. Dolot do doku: kadr patrzy na dok, a nie na miejsca z boku. Nad dachem miasta reżyser śpi.
 * Wróg za rufą: zwykły kadr z widocznym okrętem jest ważniejszy, a kierunek pokazuje grot na brzegu ekranu. Zwrot w miejscu między murami: okręt robi do 30° na sekundę, a oko musi w tym
 * czasie przejść z rufy nad okręt, więc pochyla się szybciej niż w locie. Prosty przekrój przyrządu (`przeswit`, `zasloniety`) ma w miejscu kominów, mostów i nabrzeża jednolity mur:
 * tam rozstrzyga prześwit z gry (`przeswitGry`), sprawdzony na trójkątach, i ten próg obowiązuje wszędzie.
 */
const WOLNO = {
  'tor-start': ['pokazane'], 'tor-miasto': ['pokazane', 'drogaPx', 'zakryta'], 'dok-d01': ['pokazane'], 'korona-dach': ['pokazane'], 'walka-tyl': ['wrog', 'pokazane'], szarpanie: ['przyspObrotu'],
  'bokiem-tylem': ['pokazane', 'przeswit', 'zasloniety'], zapadlisko: ['pokazane', 'pochylenie', 'zasloniety'], 'przy-fabrykach': ['przeswit'], 'obrot-w-miejscu': ['droga', 'drogaPx', 'pochylenie', 'przeswit', 'zasloniety'], 'zawis-port': ['pokazane', 'odleglosc']
};
/**
 * Wlot bramą G0001: stacja PORT stoi trzy kilometry dalej, za ścianą tej bramy wysoką na 2,4 km, więc nie pokaże jej żadna kamera i w tych dwóch lotach nie liczy się do „pokazane”.
 * Wszystko inne tam się liczy, a samą stację sprawdza lot `stacja-port`.
 */
const ZA_BRAMA = ['brama-lewo', 'brama-prawo'], bezStacji = (id, B) => (ZA_BRAMA.includes(id) ? { ...B, miejsca: B.miejsca.filter((o) => o.m.id !== 'STACJA-PORT') } : B);
test('stacja PORT: z wlotu bramą G0001 zasłania ją ściana bramy, a w locie kanałem od stoczni reżyser ją pokazuje', async () => {
  const m = miejsca.find((q) => q.id === 'STACJA-PORT'), p = {}, luk = lukBramy21(R.o, 0); assert.ok(m, 'jest w spisie');
  for (const bok of [17000, 13000, 9000, 6000]) { R.naScene(luk, bok, 750, p); let widac = 0; for (let k = 0; k < m.n; k++) widac += mury.widac(p.x, p.y, p.z, m.P[3 * k], m.P[3 * k + 1], m.P[3 * k + 2], 300) ? 1 : 0; assert.equal(widac, 0, `z ${bok} m w bramie widać ${widac} punktów`); }
  const w = podsumuj(await bieg('stacja-port', 'filmowy')).miejsca.lista.find((q) => q.id === 'STACJA-PORT'); assert.ok(w.wKadrzeS > 12, `stacja w kadrze ${w.wKadrzeS} s z ${w.obokS}`);
});
for (const id of Object.keys(SCENY)) test(`progi, filmowy: ${id}`, async () => {
  const B = bezStacji(id, await bieg(id, 'filmowy')), W = podsumuj(B, { B240: await bieg(id, 'filmowy', { fps: 240, lekko: true }), baza: await bieg(id, 'wylaczony', { lekko: true }) }), zle = W.ocena.filter((o) => !(WOLNO[id] ?? []).includes(o.prog));
  assert.deepEqual(zle.map((o) => o.slowo), []); assert.ok(B.Z.every((v, i) => Number.isFinite(v) || [Z.wyjscie, Z.droga, Z.drogaPx, Z.okoGry, Z.bliskoGry].includes(i % KOLUMN)), 'same liczby');
});
for (const id of ['kanal-700', 'brama-lewo', 'centralny', 'palma', 'korona-zawis']) test(`progi, spokojny: ${id}`, DLUGI, async () => {
  const W = podsumuj(bezStacji(id, await bieg(id, 'spokojny')), { baza: await bieg(id, 'wylaczony', { lekko: true }) }); assert.deepEqual(W.ocena.map((o) => o.slowo), []); assert.ok(W.dodane.wychylenie <= 13.5, `wychylenie ${W.dodane.wychylenie}°`);
});
test('reżyser pokazuje więcej niż dzisiejsza kamera i naprawia miejsca, w których ona gubi kurs', DLUGI, async () => {
  const w = async (id, v) => podsumuj(await bieg(id, v));
  let zysk = 0; for (const id of ['centralny', 'brama-lewo', 'tunel-r01', 'korona-zawis']) { const a = await w(id, 'wylaczony'), b = await w(id, 'filmowy'); assert.ok(b.miejsca.pokazane >= a.miejsca.pokazane, `${id}: ${a.miejsca.pokazane} → ${b.miejsca.pokazane}%`); zysk += b.miejsca.pokazane - a.miejsca.pokazane; } assert.ok(zysk > 40, `razem ${zysk} punktów`);
  const a = await w('centralny', 'wylaczony'), b = await w('centralny', 'filmowy'); assert.ok(a.kamera.obrot > 100 && b.kamera.obrot < 13 && a.przeswit.blisko < 0 && b.przeswit.blisko > 300, 'Brama miasta A');
  assert.ok((await w('zapadlisko', 'wylaczony')).przeswit.gra.blisko < -400 && (await w('zapadlisko', 'filmowy')).przeswit.gra.blisko > 0, 'Zapadlisko');
  const q = (await w('walka-bok', 'filmowy')).miejsca.lista.find((m) => m.id === 'wrog'); assert.ok(q.wKadrzeS > .95 * q.obokS, 'wróg z boku');
});

/** Lot sceny z reżyserem: co klatkę `co(D, cam, t, i)`. */
async function zReżyserem(id, co, o = {}) { const S = await sterownikWariantu(R, 'filmowy'), po = S.po; let i = 0; S.po = (ctx, t) => { po(ctx, t); co(S.rezyser, t.cam, t, i++); }; return przebieg(R, id, { mury, sterownik: S, wariant: 'filmowy', lekko: true, ...o }); }
test('oglądane miejsce naprawdę jest w kadrze: co najmniej 70% ujęcia po dojeździe, a wychylenie nie rośnie do końca', async () => {
  const M = new Map(miejsca.map((m) => [m.id, m])), wy = {}; let ujec = 0;
  for (const id of ['kanal-300', 'kanal-700', 'centralny', 'brama-lewo', 'brama-prawo', 'palma', 'tunel-r01', 'zapadlisko']) {
    let nr = -1, n = 0, ok = 0, od = 0, id0 = ''; const koniec = () => { if (n > 6) { ujec++; assert.ok(ok >= .7 * n, `${id}: ${id0} od ${od.toFixed(1)} s w kadrze ${Math.round(100 * ok / n)}% czasu`); } n = ok = 0; };
    await zReżyserem(id, (D, cam, t, i) => { const W = D.W, w = W.rodzajU === 1 ? W.nr : -1; if (w !== nr) { koniec(); nr = w; od = i / 60; id0 = w >= 0 ? D.V.miejsca[w].id : ''; } if (nr < 0 || i % 12 || i / 60 < od + 1.5 || Math.abs(D.R.pos[RD.look]) < 4) return; n++; if (wKadrze(cam, M.get(id0), mury, wy).jest) ok++; }); koniec();
  }
  assert.ok(ujec >= 8, `ujęć z obrotem: ${ujec}`);
});
test('ściana pod Koroną nie obraca kadru: pałacu na jej dachu z kanału i tak nie widać', async () => { for (const id of ['kanal-300', 'kanal-700', 'centralny', 'palma']) await zReżyserem(id, (D) => { if (D.W.rodzajU === 1) assert.notEqual(D.V.miejsca[D.W.nr].rodzaj, 'korona', id); }); });
test('własny okręt ma rozmiar: w locie co najmniej 2,9% kadru, w walce 2,5%, a przyparty do muru najwyżej 13%', async () => {
  const E = {}, B = [-850, 857, -281, 281, -82, 265], pole = (cam, t, p, kurs) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const c = Math.cos(kurs), d = Math.sin(kurs); for (let i = 0; i < 8; i++) { const x = B[i & 1], y = B[2 + (i >> 1 & 1)]; rzutNaEkran(cam, p[0] + x * c - y * d, p[1] + x * d + y * c, p[2] + B[4 + (i >> 2)], E); x0 = Math.min(x0, E.x); x1 = Math.max(x1, E.x); y0 = Math.min(y0, E.y); y1 = Math.max(y1, E.y); } return 100 * (Math.min(1920, x1) - Math.max(0, x0)) * (Math.min(1080, y1) - Math.max(0, y0)) / (1920 * 1080); };
  for (const [id, od, doIlu] of [['kanal-700', 2.9, 13], ['centralny', 2.9, 13], ['tunel-r01', 2.9, 13], ['brama-lewo', 2.9, 13], ['palma', 2.9, 13], ['przy-fabrykach', 2.9, 13], ['obrot-w-miejscu', 2.9, 13], ['zapadlisko', 2.9, 13], ['walka-bok', 2.5, 13], ['walka-tyl', 2.5, 13], ['walka-przod', 2.5, 13]]) {
    let naj = 99, najw = 0; await zReżyserem(id, (D, cam, t, i) => { const O = D.okret, w = pole(cam, t, O, O[3]); if (i > 5) { naj = Math.min(naj, w); najw = Math.max(najw, w); } }); assert.ok(naj >= od && najw <= doIlu, `${id}: ${naj.toFixed(1)}–${najw.toFixed(1)}% kadru`);
  }
});

// ── Jeden okręt w kanale, sterowany z testu ──
const V = widokiRingu(R);
/**
 * Lot prosto kanałem: `t.krok(n)` — n klatek; `t.k`, `t.D`; `t.wej` — wejście gracza jak w grze. Domyślne miejsce leży nad czwartą wyspą miasta: między
 * wyspami dużej Ziemi nie ma na co patrzeć, więc kadr stoi i te testy niczego by nie sprawdzały.
 */
function lot({ s = 120000, v = 700, tryb = 'filmowy', fps = 60, bok = 0, z = 0, psi = 0, R0 = R, widoki = V } = {}) {
  const k = utworzKamere(1920, 1080), r = k.ring = utworzKadrRingu(R0.uklad, 'auto'), D = r.rezyser = utworzRezysera(R0.uklad, tryb, { widoki }), p = {}, u = R0.u, ob = { pos: [0, 0, 0], R: new Float64Array(9) }, we = { dt: 1 / fps, u, poza: ob.pos, R: ob.R, v: [0, 0], kule: null };
  const S = { mysz: { x: 900, y: 500, lewy: false, prawy: false }, pauza: false }, ctx = { kam: k, u, S, okno: { W: 1920, H: 1080 }, fiz: { napedStan: null, torStan: null }, hak: { interfejs: { celNamiaru: () => t.namiar, strefyUi: () => t.strefy } } };
  const t = { k, r, D, S, ctx, we, s, bok, z, v, psi, vz: 0, wej: {}, namiar: null, strefy: null, czas: 0, cam: null, okret: p,
    krok(n = 1, co = null) {
      for (let i = 0; i < n; i++) {
        const dt = S.pauza ? 0 : we.dt; t.s += t.v * Math.cos(t.psi) * dt; t.bok += t.v * Math.sin(t.psi) * dt; t.z += t.vz * dt; R0.naScene(t.s, t.bok, t.z, p); const a = p.kurs + t.psi, c = Math.cos(a), d = Math.sin(a);
        ob.pos[0] = p.x - u.X; ob.pos[1] = p.y - u.Y; ob.pos[2] = t.z; ob.R[0] = c; ob.R[1] = -d; ob.R[3] = d; ob.R[4] = c; ob.R[8] = 1; we.v[0] = t.v * c; we.v[1] = t.v * d; p.a = a; if (!t.czas && !t.cam) r.start = { x: p.x, y: p.y };
        t.czas += dt; wejscieRezysera(D, ctx, { wej: t.wej, dtK: we.dt, dtGry: dt }); t.cam = krokKamery(k, we); co?.(t);
      }
      return t;
    },
    az: () => k.az };
  return t.krok();
}
/** Największa zmiana kadru z klatki na klatkę: kąty [°], odległość [%], miejsce okrętu na ekranie [px]. */
function skoki(t, n) {
  const w = { az: 0, kat: 0, odl: 0, px: 0 }, e = {}; rzutNaEkran(t.cam, t.okret.x, t.okret.y, t.z, e); let b = [t.k.az, t.k.kat, t.cam.odleglosc, e.x, e.y];      // od kadru sprzed zmiany: skok bywa w pierwszej klatce
  t.krok(n, () => { const c = t.cam; rzutNaEkran(c, t.okret.x, t.okret.y, t.z, e); { w.az = Math.max(w.az, Math.abs(zawin(t.k.az - b[0]))); w.kat = Math.max(w.kat, Math.abs(t.k.kat - b[1])); w.odl = Math.max(w.odl, Math.abs(c.odleglosc / b[2] - 1) * 100); w.px = Math.max(w.px, Math.hypot(e.x - b[3], e.y - b[4])); } b = [t.k.az, t.k.kat, c.odleglosc, e.x, e.y]; });
  return w;
}
const spokojnie = (w, co, az = .25) => assert.ok(w.az < az && w.kat < .5 && w.odl < 1.6 && w.px < 14, `${co}: ${JSON.stringify(w)}`);

test('ujęcie: przy Zapadlisku kadr obraca się ku niemu, okręt schodzi na przeciwną stronę, a droga zostaje w kadrze', () => {
  const t = lot({ s: R.B.droga(7000), v: 300 }).krok(60 * 5), st = stanRezysera(t.D), e = {}; assert.equal(st.ujecie, 'widok'); assert.ok(st.wychylenie < -10 && st.wychylenie > -25, `miasto jest z prawej: ${st.miejsce} ${st.wychylenie}`);
  rzutNaEkran(t.cam, t.okret.x, t.okret.y, 0, e); assert.ok(e.x < 1920 * .46 && e.x > 1920 * .33, `okręt na ${(e.x / 1920).toFixed(2)}`); const p = {}; R.naScene(t.s + 9000, 0, 0, p); rzutNaEkran(t.cam, p.x, p.y, 0, e); assert.ok(e.przed && e.x > 200 && e.x < 1500, 'droga');
});
test('celowanie: przy strzelaniu obrót stoi, a po puszczeniu rusza miękko', () => {
  const t = lot().krok(60 * 5); let b = t.k.az, ruch = 0; t.krok(60 * 3, () => { ruch = Math.max(ruch, Math.abs(zawin(t.k.az - b)) * 60); b = t.k.az; }); assert.ok(ruch > .3, `kadr akurat się obraca (${ruch.toFixed(2)}°/s)`);
  t.S.mysz.lewy = true; t.krok(40); const az = t.k.az, kat = t.k.kat, odl = t.cam.odleglosc, kurs = t.okret.a * DEG; t.krok(60 * 12);
  assert.ok(Math.abs(zawin(t.k.az - az - (t.okret.a * DEG - kurs))) < .06, `obrót ${zawin(t.k.az - az)}`); assert.ok(Math.abs(t.k.kat - kat) < .1 && Math.abs(t.cam.odleglosc / odl - 1) < .003);
  // skręt okrętu nadal obraca kadr: sterowanie jest względem okrętu
  const a0 = t.k.az; t.krok(60, () => { t.psi += .2 / 60; }); assert.ok(zawin(t.k.az - a0) > 2);
  t.psi = 0; t.krok(60); const az1 = t.k.az; t.S.mysz.lewy = false; t.krok(60); assert.ok(Math.abs(zawin(t.k.az - az1)) < .3, 'przerwa między seriami: kadr jeszcze stoi'); let b1 = t.k.az, tempo = 0; t.krok(60 * 3, () => { tempo = Math.max(tempo, Math.abs(zawin(t.k.az - b1)) * 60); b1 = t.k.az; }); assert.ok(tempo < 6.2, `potem wraca powoli: ${tempo.toFixed(1)}°/s`);
});
test('LPM w prawdziwej grze: klik zabiera moduł walki, a obrót i tak staje', () => {
  const t = lot().krok(60 * 5), klik = (typ) => modulWalki.wskaznik(typ, { clientX: 900, clientY: 500, button: 0 }, t.ctx); t.ctx.F = { ogien() {} }; t.ctx.hak.walka = modulWalki.hak(t.ctx); t.krok(60); assert.equal(t.D.we.strzela, false);
  assert.equal(klik('down'), true, 'powłoka nie zapisze więc `mysz.lewy`'); t.krok(40); assert.equal(t.S.mysz.lewy, false); assert.equal(t.D.we.strzela, true); const az = t.k.az, kurs = t.okret.a * DEG; t.krok(60 * 4); assert.ok(Math.abs(zawin(t.k.az - az - (t.okret.a * DEG - kurs))) < .06, 'kadr stoi podczas ognia');
  klik('up'); t.krok(); assert.equal(t.D.we.strzela, false); t.ctx.superbronie = { wybor: 'hexlance' }; t.krok(); assert.equal(t.D.we.strzela, true, 'nakierowanie superbroni też zatrzymuje kadr'); t.ctx.superbronie.wybor = ''; t.krok(); assert.equal(t.D.we.strzela, false);
});
test('ruch myszy wstrzymuje obrót tylko wtedy, gdy jest do czego celować', () => {
  const t = lot().krok(30); t.S.mysz.x += 40; t.krok(); assert.equal(t.D.we.celuje, false); t.namiar = { x: t.okret.x + 4000, y: -t.okret.y, z: 0, radius: 500 }; t.S.mysz.x += 40; t.krok(); assert.equal(t.D.we.celuje, true); t.krok(120); assert.equal(t.D.we.celuje, false);
});
test('walka: kadr dojeżdża do wroga także wtedy, gdy mysz cały czas się rusza, a potem stoi pod celownikiem', () => {
  const t = lot({ s: 205000, v: 250 }).krok(60 * 3), C = { n: 2, px: [0, 0], py: [0, 0], pz: [0, 700], pr: [850, 700] }, a = t.okret.a, dx = 900, dy = -3400; C.px[1] = Math.cos(a) * dx - Math.sin(a) * dy; C.py[1] = Math.sin(a) * dx + Math.cos(a) * dy; t.k.bitwa.cele = C;
  let i = 0; const mysz = () => { t.S.mysz.x = 900 + 60 * Math.sin(i++ * .3); }; t.krok(60 * 6, mysz); assert.equal(stanRezysera(t.D).ujecie, 'walka'); assert.equal(t.D.we.celuje, true); const e = {}; rzutNaEkran(t.cam, t.okret.x + C.px[1], t.okret.y + C.py[1], 700, e); assert.ok(e.przed && e.x > 60 && e.x < 1860 && e.y > 40 && e.y < 900, `wróg na ${Math.round(e.x)}, ${Math.round(e.y)}`);
  const az = t.k.az; t.krok(60 * 4, mysz); assert.ok(Math.abs(zawin(t.k.az - az)) < .3, 'kadr stoi pod celownikiem');
});
test('kółko: wielkość kadru zmienia się od razu i reżyser jej nie poprawia', () => {
  const t = lot({ s: 200000, v: 250 }).krok(300), a = t.cam.odleglosc; kolko(t.k, -260); t.krok(45); const b = t.cam.odleglosc; assert.ok(b < a * .82, `${a.toFixed(0)} → ${b.toFixed(0)}`); t.krok(120); assert.ok(Math.abs(t.cam.odleglosc / b - 1) < .1, 'przez dwie sekundy zostaje to, co ustawił gracz');
  t.krok(900); assert.ok(t.cam.odleglosc < a * .88, 'i później też bliżej niż przed ruchem kółka');
});
test('Alt: wolna kamera przejmuje kadr bez skoku i oddaje go bez skoku', () => {
  const t = lot({ v: 300 }).krok(60 * 6), p = { ...t.cam.position }, q = { ...t.cam.quaternion }, zoom = t.cam.zoom; przelaczTryb(t.k); const s0 = t.s; t.v = 0; t.krok(); assert.equal(t.s, s0);
  assert.ok(Math.hypot(t.cam.position.x - p.x, t.cam.position.y - p.y, t.cam.position.z - p.z) < 1e-6 && Math.abs(t.cam.quaternion.x - q.x) < 1e-12 && Math.abs(t.cam.zoom / zoom - 1) < 1e-12);
  t.krok(90); przelaczTryb(t.k); const w = skoki(t, 180); assert.ok(w.odl < 1.5 && w.az < 3 && w.px < 30, JSON.stringify(w)); assert.equal(t.cam.stan, 'zablokowana');
});
test('przełącznik na żywo i pauza: bez skoku; wyłączony po chwili to dokładnie dawna kamera', () => {
  const t = lot().krok(60 * 8), bez = lot({ tryb: 'wylaczony' }).krok(60 * 8); ustawTrybRezysera(t.D, 'wylaczony'); bez.krok(600); spokojnie(skoki(t, 600), 'wyłączenie');
  assert.equal(t.D.kadr.waga, 0); assert.deepEqual([t.k.az, t.k.kat, t.cam.zoom, t.cam.position.x, t.cam.position.z], [bez.k.az, bez.k.kat, bez.cam.zoom, bez.cam.position.x, bez.cam.position.z]);
  ustawTrybRezysera(t.D, 'spokojny'); spokojnie(skoki(t, 600), 'włączenie'); assert.equal(t.D.waga, 1); ustawTrybRezysera(t.D, 'filmowy'); spokojnie(skoki(t, 300), 'filmowy');
  t.S.pauza = true; t.we.v[0] = t.we.v[1] = 0; t.krok(60); const az = t.k.az; t.krok(300); assert.ok(Math.abs(t.k.az - az) < .02, 'w pauzie kadr stoi'); t.S.pauza = false; spokojnie(skoki(t, 120), 'po pauzie');
});
test('powrót reżysera po dłuższym locie bez niego: od pierwszej klatki bez skoku', () => {
  const ciagle = (t, n, co, maksObrot) => { const e = {}; rzutNaEkran(t.cam, t.okret.x, t.okret.y, t.z, e); const p = [t.k.az, t.k.kat, t.cam.odleglosc, e.x, e.y], kurs = t.okret.a * DEG; t.krok(); rzutNaEkran(t.cam, t.okret.x, t.okret.y, t.z, e);
    const w = [Math.abs(zawin(t.k.az - p[0] - (t.okret.a * DEG - kurs))), Math.abs(t.k.kat - p[1]), Math.abs(t.cam.odleglosc / p[2] - 1) * 100, Math.hypot(e.x - p[3], e.y - p[4])]; assert.ok(w[0] < .3 && w[1] < .3 && w[2] < .5 && w[3] < 6, `${co}, pierwsza klatka: ${w.map((x) => x.toFixed(2))}`);
    let b = t.k.az, naj = 0; t.krok(n, () => { naj = Math.max(naj, Math.abs(zawin(t.k.az - b)) * 60); b = t.k.az; }); assert.ok(naj < maksObrot, `${co}: obrót ${naj.toFixed(0)}°/s`); };
  for (const v of [300, 700]) {
    let t = lot({ v }).krok(60 * 6); ustawTrybRezysera(t.D, 'wylaczony'); t.krok(60 * 22); ustawTrybRezysera(t.D, 'filmowy'); ciagle(t, 600, `F2 wyłączony → filmowy przy ${v} m/s`, 12.1);
    t = lot({ v }).krok(60 * 6); t.r.tryb = 'przekroj'; t.krok(60 * 15); t.r.tryb = 'auto'; ciagle(t, 600, `F2 przekrój → automatyczna przy ${v} m/s`, 90);
  }
  // Skok napędu albo hipercruise zaczęty w ringu: reżyser sam obraca kadr do widoku z góry, a po nim z powrotem, wolniej niż dawna kamera (160°/s)
  const t = lot({ v: 300 }).krok(60 * 6); t.k.bitwa.blokada = true; ciagle(t, 60 * 5, 'blokada napędu', 90); assert.ok(Math.abs(t.k.az) < 2 && Math.abs(t.k.kat - 40) < .5, 'widok z góry gotowy po kilku sekundach'); t.v = 5000; t.krok(60 * 3); t.v = 300; t.k.bitwa.blokada = false; ciagle(t, 60 * 8, 'koniec blokady', 90); assert.ok(Math.abs(zawin(t.k.az + 90 - t.okret.a * DEG)) < 26, 'kadr znów za rufą');
});
test('Alt i kółko w wolnej kamerze: wielkość kadru po powrocie dojeżdża z tego, co było na ekranie', () => {
  for (const delta of [-900, 900]) for (const s of [3, 20]) { const t = lot({ v: 300 }).krok(60 * 6); przelaczTryb(t.k); t.krok(20); kolko(t.k, delta); t.krok(60 * s); const a = t.cam.odleglosc; przelaczTryb(t.k); t.krok(); assert.ok(Math.abs(t.cam.odleglosc / a - 1) < .02, `kółko ${delta}, ${s} s: ${a.toFixed(0)} → ${t.cam.odleglosc.toFixed(0)}`); const w = skoki(t, 300); assert.ok(w.odl < 6 && w.kat < 3, JSON.stringify(w)); }
});
test('F9 i nowe podejście: kadr od razu gotowy, bez dojeżdżania', () => {
  const t = lot().krok(60 * 8), mod = { uklad: R.uklad, dok: null, obraz: null }, p = R.uklad.punkty.podejscia.KANAL ?? Object.values(R.uklad.punkty.podejscia)[0], id = Object.keys(R.uklad.punkty.podejscia).find((k) => R.uklad.punkty.podejscia[k] === p);
  const D = t.D; modulStoczni.podejscie.call(mod, { kam: t.k, u: R.u, przelaczniki: { wartosc: () => id }, F: { ustawGracza() {} } }); assert.equal(t.k.ring.rezyser, D, 'ten sam reżyser na nowym kadrze'); assert.equal(D.kadr.waga, 0);
  const we = t.we, c = Math.cos(p.kurs), s = Math.sin(p.kurs), krok = () => { we.poza[0] = p.x - R.u.X; we.poza[1] = p.y - R.u.Y; we.poza[2] = p.z; we.R[0] = c; we.R[1] = -s; we.R[3] = s; we.R[4] = c; we.v[0] = we.v[1] = 0; D.we.ster = true; return krokKamery(t.k, we); };
  krok(); const az = t.k.az, kat = t.k.kat, odl = t.k.cam.odleglosc; assert.equal(D.waga, 1); for (let i = 0; i < 40; i++) krok(); assert.ok(Math.abs(zawin(t.k.az - az)) < 2 && Math.abs(t.k.kat - kat) < 1 && Math.abs(t.k.cam.odleglosc / odl - 1) < .03);
});
test('postój: po kilku sekundach bardzo wolny dryf, pierwszy ruch gracza kończy go miękko', () => {
  const t = lot({ s: 291000, v: 0 }); t.krok(60 * 4); const a = t.D.W.faza; assert.equal(a, 0); let w = 0, b = t.k.az; t.krok(60 * 30, () => { w = Math.max(w, Math.abs(zawin(t.k.az - b)) * 60); b = t.k.az; }); assert.ok(t.D.W.faza > 20 && w < 10, `${w}°/s`);
  let c = t.k.az, wolno = 0; t.krok(300, () => { wolno = Math.max(wolno, Math.abs(zawin(t.k.az - c)) * 60); c = t.k.az; }); assert.ok(wolno > .05 && wolno < 2.2, `dryf ${wolno.toFixed(2)}°/s`); t.wej.naprzod = true; spokojnie(skoki(t, 240), 'koniec dryfu'); assert.equal(t.D.W.faza, 0);
  const s = lot({ s: 291000, v: 0, tryb: 'spokojny' }).krok(60 * 20); assert.equal(s.D.W.faza, 0, 'spokojny się nie rozgląda');
});
test('tor: na stojącej platformie kadr rozgląda się w miejscu, a oko zostaje w skrajni; w jeździe zostaje kadr toru', () => {
  const t = lot({ s: R.trasa.sStart, v: 0 }), K = t.r.tor = utworzKadrToru(R.trasa, { dl: 1698, nad: 0 }); K.trzyma = true; t.wej.dol = true; t.krok(480); t.wej.dol = false; assert.equal(stanRezysera(t.D).ujecie, 'tor'); const o = { ...t.cam.position }; let look = 0, oko = 0;
  t.krok(60 * 40, () => { look = Math.max(look, Math.abs(stanRezysera(t.D).wychylenie)); oko = Math.max(oko, Math.hypot(t.cam.position.x - o.x, t.cam.position.y - o.y, t.cam.position.z - o.z)); }); assert.ok(look > 8 && look <= 11.1, `obrót ${look}°`); assert.ok(oko < 120, `oko przesunęło się o ${oko.toFixed(0)} m`);
  t.wej.naprzod = true; t.krok(60 * 5); assert.ok(Math.abs(stanRezysera(t.D).wychylenie) < .5); assert.ok(Math.abs(t.k.kat - t.r.kat - t.r.pochyl) < .05 && Math.abs(zawin(t.k.az - t.r.az)) < .5, 'kadr toru bez zmian');
});
test('cel gracza waży więcej niż widok; zamówiona platforma trzyma kadr na wprost', () => {
  const t = lot({ s: R.B.droga(7000), v: 300 }).krok(60 * 5); assert.ok(stanRezysera(t.D).wychylenie < -8); const p = {}; R.naScene(t.s + 9000, 4500, 0, p); t.namiar = { x: p.x, y: -p.y, z: 0, radius: 400 }; t.krok(60 * 5); assert.equal(stanRezysera(t.D).ujecie, 'cel'); assert.ok(stanRezysera(t.D).wychylenie > 5, 'cel z lewej burty'); t.namiar = null;
  R.naScene(t.s + 20000, 0, 0, p); t.ctx.tor = { miejsceWsiadania: () => p }; t.krok(60 * 5); assert.ok(Math.abs(stanRezysera(t.D).wychylenie) < 3);
});
test('cel gracza na granicy kadru: kadr nie łapie go i nie puszcza w kółko', () => {
  for (const kat of [40, 60, 66, 70]) for (const str of [1, -1]) {
    const t = lot({ s: 140000, v: 150 }).krok(300); let i = 0, ujec = 0, byl = '', zmian = 0, znak = 0, b = t.D.R.pos[RD.look];
    t.krok(60 * 60, () => { t.psi = .05 * Math.sin(i++ / 40); const a = R.o.kat - t.s / R.o.r - Math.PI / 2 + str * kat / DEG; t.namiar = { x: t.okret.x + Math.cos(a) * 9000, y: -(t.okret.y + Math.sin(a) * 9000), z: 200, radius: 500 }; const u = stanRezysera(t.D).ujecie; if (u !== byl) { ujec++; byl = u; } const l = t.D.R.pos[RD.look], v = (l - b) * 60; b = l; if (Math.abs(v) > 1.2) { if (znak && Math.sign(v) !== znak) zmian++; znak = Math.sign(v); } });
    assert.ok(ujec <= 6 && zmian <= 6, `cel ${str * kat}°: ${ujec} ujęć i ${zmian} zmian kierunku na minutę`);
  }
});
test('wróg za rufą nie odsuwa kamery, a panele nie zasłaniają wroga z boku', () => {
  const nowa = (dx, dy, strefy) => { const t = lot({ s: 205000, v: 250 }); t.strefy = strefy; const C = { n: 2, px: [0, 0], py: [0, 0], pz: [0, 200], pr: [850, 700] }, a = t.okret.a; C.px[1] = Math.cos(a) * dx - Math.sin(a) * dy; C.py[1] = Math.sin(a) * dx + Math.cos(a) * dy; t.k.bitwa.cele = C; const o = t.cam.odleglosc; t.krok(60 * 5); const e = {}; rzutNaEkran(t.cam, t.okret.x + C.px[1], t.okret.y + C.py[1], 200, e); return [t.cam.odleglosc / o, e, t]; };
  const [r, , t] = nowa(-4200, 300, null); assert.ok(r < 1.15, `odległość × ${r.toFixed(2)}`); assert.ok(Math.abs(t.D.R.pos[RD.look]) < 1);
  const lista = [{ x0: 1372, y0: 12, x1: 1908, y1: 255 }, { x0: 1594, y0: 263, x1: 1924, y1: 461 }, { x0: 698, y0: 822, x1: 1223, y1: 1080 }, { x0: 334, y0: 776, x1: 714, y1: 989 }]; for (const dy of [-3400, 3400]) { const [q, e] = nowa(900, dy, lista); assert.ok(q < 1.3 && e.przed && e.x > 1920 * .12 && e.x < 1920 * .88 && !lista.some((z) => e.x > z.x0 && e.x < z.x1 && e.y > z.y0 && e.y < z.y1), `${Math.round(e.x)}, ${Math.round(e.y)}, × ${q.toFixed(2)}`); }
});
test('wróg z boku wchodzi w kadr mimo paneli po prawej i zostaje w nim, gdy gracz strzela seriami', () => {
  const p = {}, e = {}, C = { n: 2, px: [0, 0], py: [0, 0], pz: [0, 0], pr: [850, 750] }, t = lot({ s: 256000, v: 200 }); t.k.zoom = t.k.zoomCel = 1080 / 4800; t.strefy = [{ x0: 1370, y0: 15, x1: 1905, y1: 310 }, { x0: 1575, y0: 330, x1: 1905, y1: 520 }, { x0: 340, y0: 776, x1: 700, y1: 1000 }, { x0: 830, y0: 822, x1: 1090, y1: 1080 }]; let w = 0, n = 0;
  for (let i = 0; i < 60 * 20; i++) { const T = i / 60; t.v = Math.min(507, 200 + 150 * T); R.naScene(t.s + 900 - 60 * T, -3600, 900, p); C.px[1] = p.x - t.okret.x; C.py[1] = p.y - t.okret.y; C.pz[1] = 893; t.k.bitwa.cele = C; t.S.mysz.lewy = T > 3 && T % 6 < 4.5; t.krok(); rzutNaEkran(t.cam, p.x, p.y, 900, e); if (T > 3) { n++; if (e.przed && e.x > 200 && e.x < 1880) w++; } }
  assert.ok(w / n > .98, `wróg w kadrze przez ${(100 * w / n).toFixed(0)}% czasu`);
});
test('oko a mury: obroty w kanale, przy fabrykach, na dnie i nad portami, bez skoku ramienia i wielokrotnie rzadziej w bryle niż dawna kamera', () => {
  let ziarno = 11; const los = () => (ziarno = ziarno * 16807 % 2147483647) / 2147483647, S = R.uklad.srodekRingu, P = V.przeswit;
  const odstep = (t) => { const c = t.cam, h = c.near * Math.tan(c.fov / 2 / DEG), w = h * c.aspect, o = (X, Y, Z0) => P.oka((V.kat - Math.atan2(Y - S.y, X - S.x)) * V.r, Math.hypot(X - S.x, Y - S.y) - V.r, Z0); let m = o(c.position.x, c.position.y, c.position.z); for (const a of [-1, 1]) for (const b of [-1, 1]) m = Math.min(m, o(...['x', 'y', 'z'].map((k, i) => c.position[k] + c.przod[i] * c.near + c.prawo[i] * a * w + c.gora[i] * b * h))); return m; };
  const miejsca = [() => ({ s: 60000 + los() * 240000, bok: (los() - .5) * 2000 }), () => ({ s: 60000 + los() * 240000, bok: (los() - .5) * 600, vz: -110 }), () => { const p = V.id(['H02', 'M03', 'P04'][Math.floor(los() * 3)]); return { s: p.luk + (los() - .5) * p.dl, bok: (los() - .3) * 3500, z: 300 + los() * 1400 }; }]; const czas = { wylaczony: 0, filmowy: 0 }; let klatek = 0, skok = 0;
  for (let l = 0; l < 36; l++) {
    const q = miejsca[l % 3](), psi = los() * 6.28, k = los() > .5 ? 1 : -1; if (P.oka(q.s, q.bok, q.z ?? 0) < 200) continue;
    for (const tryb of ['wylaczony', 'filmowy']) { const t = lot({ s: q.s, bok: q.bok, z: q.z ?? 0, v: 0, psi, tryb }); t.krok(60); let om = 0, b = t.cam.odleglosc; for (let i = 0; i < 60 * 12; i++) { const cel = i < 480 ? .35 * k : 0; om += Math.max(-.6 / 60, Math.min(.6 / 60, cel - om)); t.psi += om / 60; t.wej.lewo = cel > 0; t.wej.prawo = cel < 0; t.vz = q.vz && t.z > -1500 ? q.vz : 0; t.krok(); if (tryb === 'filmowy') { skok = Math.max(skok, Math.abs(t.cam.odleglosc / b - 1)); klatek++; } b = t.cam.odleglosc; if (i % 3 === 0 && odstep(t) < 0) czas[tryb] += .05; } }
  }
  assert.ok(skok < .025, `ramię w jednej klatce o ${(100 * skok).toFixed(1)}%`); assert.ok(czas.filmowy < 1.5 && czas.filmowy < .1 * czas.wylaczony, `w bryle ${czas.filmowy.toFixed(1)} s z ${(klatek / 60).toFixed(0)} s, dawna kamera ${czas.wylaczony.toFixed(1)} s`);
});
test('dno kanału z rufą przy murze: oko idzie nad okręt, ale kadr patrzy przed dziób, a cały kadłub mieści się na ekranie', () => {
  const x = R.B.droga(9900), e = {}; for (const bok of [-300, -100, 100, 300]) {
    const t = lot({ s: x, bok, z: -2380, v: 0, psi: -Math.PI / 2 }).krok(60 * 6), c = Math.cos(t.okret.a), d = Math.sin(t.okret.a), y = (dl, sz) => (rzutNaEkran(t.cam, t.okret.x + dl * c - sz * d, t.okret.y + dl * d + sz * c, t.z, e), e.y / 1080);
    for (const sz of [-281, 281]) { assert.ok(y(-850, sz) < .97, `rufa ucięta: ${e.y} (bok ${bok})`); assert.ok(y(857, sz) > .03, 'dziób ucięty'); }
    const oko = t.cam.position, doOkretu = Math.atan2(Math.hypot(oko.x - t.okret.x, oko.y - t.okret.y), oko.z - t.z) * DEG; assert.ok(t.k.kat > doOkretu + 3.5, `kadr patrzy na pokład, nie przed dziób: ${t.k.kat.toFixed(0)}° wobec ${doOkretu.toFixed(0)}°`); assert.ok(y(2000, 0) > 0, 'dwa kilometry przed okrętem poza kadrem'); }
});
test('zwrot w kanale naprzeciw bramy G: to nie wylot z bramy, więc ramię się nie skraca, a okręt nie zasłania ekranu', () => {
  const e = {}, o = R.o; for (const [nr, od, str] of [[1, -400, -1], [6, 1585, -1], [6, 540, 1], [40, 235, -1]]) {
    const t = lot({ s: lukBramy21(o, nr) + od, v: 0, z: 7 }).krok(120); let om = 0, naj = 0; for (let i = 0; i < 60 * 9; i++) { const cel = Math.max(-.45, Math.min(.45, (3.1 * str - t.psi) * 1.2)); om += Math.max(-.6 / 60, Math.min(.6 / 60, cel - om)); t.psi += om / 60; t.wej.lewo = om > .06; t.wej.prawo = om < -.06; t.krok(); if (i % 6) continue;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const c = Math.cos(t.okret.a), d = Math.sin(t.okret.a); for (let j = 0; j < 8; j++) { const x = j & 1 ? 857 : -850, y = j & 2 ? 281 : -281; rzutNaEkran(t.cam, t.okret.x + x * c - y * d, t.okret.y + x * d + y * c, t.z + (j & 4 ? 265 : -82), e); x0 = Math.min(x0, e.x); x1 = Math.max(x1, e.x); y0 = Math.min(y0, e.y); y1 = Math.max(y1, e.y); } naj = Math.max(naj, 100 * (Math.min(1920, x1) - Math.max(0, x0)) * (Math.min(1080, y1) - Math.max(0, y0)) / (1920 * 1080)); }
    assert.ok(naj < 13, `brama ${nr}, ${od} m od osi: okręt ${naj.toFixed(0)}% kadru`); }
});
test('opadanie w kanał: ucieczka w górę zaczyna się od klawisza, więc kadr nie szarpie', () => {
  const t = lot({ s: R.B.droga(9900), bok: -318, z: 7, v: 0, psi: -Math.PI / 2 }).krok(60 * 5); t.wej.dol = true; let kat = 0, odl = 0; for (let i = 0; i < 60 * 8; i++) { const a = t.k.kat, b = t.cam.odleglosc; t.vz = Math.max(-280, t.vz - 150 / 60); t.krok(); kat = Math.max(kat, Math.abs(t.k.kat - a) * 60); odl = Math.max(odl, Math.abs(Math.log(t.cam.odleglosc / b)) * 60); }
  assert.ok(kat < 30 && odl < .5, `pochylanie ${kat.toFixed(0)}°/s, odległość ${(100 * odl).toFixed(0)}%/s`);
});
test('przejście z ujęcia w ucieczkę przed ścianą nie rusza kadrem w jednej klatce', () => {
  const t = lot({ s: R.B.droga(9900), bok: -318, z: 7, v: 0, psi: -Math.PI / 2 }).krok(60 * 5); t.wej.dol = true; let a = t.k.kat, d = 0, naj = 0, ucieka = false; for (let i = 0; i < 60 * 8; i++) { t.vz = Math.max(-280, t.vz - 150 / 60); t.krok(); const q = (t.k.kat - a) * 60; naj = Math.max(naj, Math.abs(q - d)); d = q; a = t.k.kat; ucieka ||= stanRezysera(t.D).miejsceNaKadr < .8; }
  assert.ok(ucieka, 'kadr powinien uciekać w górę'); assert.ok(naj < 6, `pochylanie zmienia się w jednej klatce o ${naj.toFixed(0)}°/s`);
});
test('spojrzenie na miejsce liczy jego prawdziwy wierzch i spód', () => {
  const t = lot({ s: R.B.droga(7000), v: 300 }).krok(60 * 5), m = V.miejsca[t.D.W.nr], p = t.D.W.p; assert.equal(stanRezysera(t.D).ujecie, 'widok'); assert.ok(Math.abs(p[3] - (m.z1 - t.z)) < 1 && Math.abs(p[4] - (m.z0 - t.z)) < 1, `${m.id}: ${p[3]}, ${p[4]}`);
});
test('interfejs: lista przy prawym rogu przesuwa oglądane miejsce bliżej środka', () => {
  const t = lot(); assert.equal(t.D.xPrawo, .15); t.strefy = [{ x0: 1372, y0: 12, x1: 1908, y1: 255 }, { x0: 698, y0: 822, x1: 1223, y1: 1080 }, { x0: 0, y0: 0, x1: 0, y1: 0 }]; t.krok(); assert.ok(t.D.xPrawo <= .15 && t.D.xLista < .22); t.strefy = [{ x0: 1100, y0: 12, x1: 1908, y1: 255 }]; t.krok(); assert.ok(t.D.xPrawo < .1); assert.equal(t.D.xLewo, .15);
});
test('poza ringiem, w trybie „przekrój” i w skoku napędu reżyser nie rusza kamery', () => {
  const para = (o, f = null) => { const a = lot({ ...o }), b = lot({ ...o, tryb: 'wylaczony' }); f?.(a); f?.(b); a.krok(900); b.krok(900); return [a, b]; };
  for (const [a, b] of [para({ z: 9000, v: 250 }), para({ bok: 60000, v: 300 }), para({ v: 300 }, (t) => { t.r.tryb = 'przekroj'; }), para({ v: 300 }, (t) => { t.k.bitwa.blokada = true; })]) { assert.equal(a.D.kadr.waga, 0); assert.deepEqual([a.k.az, a.k.kat, a.cam.zoom, a.cam.position.x, a.cam.position.y, a.cam.position.z], [b.k.az, b.k.kat, b.cam.zoom, b.cam.position.x, b.cam.position.y, b.cam.position.z]); }
});
test('wejście do ringu z kosmosu: kadr obraca się razem z zejściem za rufę, najwyżej 12° na sekundę', () => {
  const t = lot({ s: -17974, bok: 42000, psi: -Math.PI / 2, v: 500 }); assert.equal(t.D.kadr.waga, 0); let w = 0, b = null, dolem = 0; t.krok(60 * 40, () => { if (b !== null) w = Math.max(w, Math.abs(zawin(t.k.az - b)) * 60); b = t.k.az; const odKursu = Math.abs(zawin(t.k.az + 90 - t.okret.a * DEG)); if (t.k.kat > 75) dolem = Math.max(dolem, odKursu); });
  assert.ok(w > 5 && w <= 12.1, `${w.toFixed(1)}°/s`); assert.ok(dolem < 60, `nisko dopiero prawie za rufą (${dolem.toFixed(0)}°)`); assert.ok(Math.abs(zawin(t.k.az + 90 - t.okret.a * DEG)) < 1, 'przed bramą już za rufą');
});

// ── Budowa ruchu ──
test('sprężyny: ten sam ruch przy 30, 60, 144 i 240 klatkach, granica prędkości, bez przeregulowania', () => {
  const przejazd = (fps) => { const D = createRingDirectorRig(); D.goal[RD.room] = 2; D.goal[RD.tilt] = 80; snapRingDirector(D); D.goal[RD.look] = 25; D.goal[RD.tilt] = 86; D.pos[RD.turn] = 100; const w = []; let maks = 0; for (let i = 1; i <= 6 * fps; i++) { const a = D.pos[RD.look], b = D.pos[RD.turn]; stepRingDirector(D, 1 / fps, false, false); maks = Math.max(maks, (D.pos[RD.look] - a) * fps); assert.ok(D.pos[RD.look] <= 25 + 1e-9 && b - D.pos[RD.turn] < 10.6 / fps); assert.ok((b - D.pos[RD.turn] + D.pos[RD.look] - a) * fps < 12, 'oba obroty razem'); if (i % (fps / 2) === 0) w.push(D.pos[RD.look], D.pos[RD.tilt], D.pos[RD.turn]); } return [w, maks]; };
  const [a, m] = przejazd(240); assert.ok(m > .8 && m < 9.6, `${m}`); for (const fps of [30, 60, 144]) przejazd(fps)[0].forEach((v, i) => assert.ok(Math.abs(v - a[i]) < .12, `${fps}: ${v} i ${a[i]}`));
});
test('uspokojenie kursu: małe poprawki sterem nie kołyszą kadrem, a żaden skręt nie jest wzmacniany o więcej niż 16%', () => {
  let maks = 0, b = null; for (let d = -Math.PI / 2; d <= Math.PI / 2; d += .001) { const k = d - uspokojenie(d); if (b !== null) maks = Math.max(maks, (k - b) / .001); b = k; } assert.ok(maks < 1.16, `${maks}`); assert.ok(.05 - uspokojenie(.05) < .02); assert.ok(Math.abs(uspokojenie(Math.PI / 2)) < 1e-9);
});
test('klatka reżysera prawie nie zostawia śmieci, gdy okręt naprawdę leci kanałem', async () => {
  // Zostaje do kilkunastu liczb na stercie (V8 pakuje wyniki funkcji, których nie wbudował); obiektów, tablic ani domknięć w klatce nie ma.
  const mierz = async (tryb, walka = false) => { const t = lot({ v: 300, tryb }), cele = { n: 3, px: Float64Array.of(0, 900, -4000), py: Float64Array.of(0, -3400, 300), pz: Float64Array.of(0, 700, 0), pr: Float64Array.of(850, 700, 700) }; if (walka) t.k.bitwa.cele = cele; const n = 1500, f = () => { t.krok(); if (t.s > 280000 || t.s < 112000) t.v = -t.v; }; for (let j = 0; j < 12000; j++) f(); return untilSteady(() => allocatedBytes(f, n) / n, (b) => b < 40, { warm: () => { for (let j = 0; j < 3000; j++) f(); }, rounds: 10 }); };
  const bez = await mierz('wylaczony'), z = Math.max(await mierz('filmowy'), await mierz('filmowy', true)); assert.ok(z - bez < 260, `reżyser dokłada ${(z - bez).toFixed(0)} B na klatkę (cała klatka testu bez niego ${bez.toFixed(0)} B)`);
});

// ── Klej ──
test('moduł gry: przełącznik na żywo, hak narzędzi i wymuszone ujęcie', () => {
  const t = lot({ s: 1903000, v: 200 }), rej = utworzRejestr({}), ctx = { kam: { ring: { u: R.uklad } }, przelaczniki: rej, zglos: assert.fail }; rej.dodaj({ id: 'torRingu', nazwa: 't', opis: '', opcje: [{ wartosc: 'wlaczony', etykieta: 'a' }, { wartosc: 'wylaczony', etykieta: 'b' }], domyslna: 'wlaczony', tryb: 'przeladuj' });
  const stary = modulStoczni.uklad; modulStoczni.uklad = R.uklad; try { modulRezysera.start(ctx); } finally { modulStoczni.uklad = stary; }
  const D = ctx.kam.ring.rezyser, h = modulRezysera.hak(ctx); assert.equal(D.tryb, 'filmowy'); assert.equal(D.V.miejsca.length, V.miejsca.length, 'ten sam spis co w grze z torem i dworcami'); rej.ustaw(PRZELACZNIK_REZYSERA.id, 'spokojny'); assert.equal(D.tryb, 'spokojny'); assert.equal(h.nastawy().tryb, 'spokojny'); h.nastawy({ tryb: 'wylaczony' }); assert.equal(D.tryb, 'wylaczony'); assert.equal(h.stan().ujecie, 'baza'); modulRezysera.D = null;
  assert.equal(wymusUjecie(t.D, { miejsce: 'KOLO' }), 'KOLO'); t.krok(300); assert.equal(stanRezysera(t.D).ujecie, 'zdjęcie'); assert.ok(stanRezysera(t.D).wychylenie < -3); wymusUjecie(t.D, { look: 15, kat: 78 }); t.krok(480); assert.ok(Math.abs(stanRezysera(t.D).wychylenie - 15) < .5); wymusUjecie(t.D, null); t.krok(60); assert.notEqual(stanRezysera(t.D).ujecie, 'zdjęcie');
});
test('mały ring dawnej Ziemi: te same zasady, liczby skończone, oko poza murem', () => {
  const m = ukladStoczni(wejscieStoczni(zbudujUklad(), [], 'C')), widoki = utworzPunktyWidokowe(m), S = m.srodekRingu, r = widoki.r, kat = widoki.kat, R0 = { uklad: m, u: { X: S.x, Y: S.y }, naScene(s, bok, z, wy) { const a = kat - s / r; wy.x = S.x + (r + bok) * Math.cos(a); wy.y = S.y + (r + bok) * Math.sin(a); wy.z = z; wy.kurs = a - Math.PI / 2; return wy; } };
  const t = lot({ s: -20000, v: 500, R0, widoki }); let blisko = 1e9; t.krok(60 * 60, () => { const c = t.cam.position, x = c.x - S.x, y = c.y - S.y; assert.ok(Number.isFinite(c.x + c.y + c.z + t.cam.zoom)); blisko = Math.min(blisko, widoki.przeswit.oka((kat - Math.atan2(y, x)) * r, Math.hypot(x, y) - r, c.z)); }); assert.ok(blisko > 80, `${blisko} m`);
});
