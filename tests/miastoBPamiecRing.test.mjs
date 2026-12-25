// Pamięć strony, część ringu: lista nieruchomych siatek, dworce i tor oddają kopie, które są na karcie. Dowód, że to, co strona liczy jeszcze w biegu
// (cień portu i dworca po zmianie Słońca, listy, przebudowa skorupy), wychodzi tak samo jak bez oddawania.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { NIERUCHOME, oddajNieruchome, utworzPamiec, wpisPamieci } from '../src/gra/pamiec.js';
import { modulDworca } from '../src/gra/dworzec/modul.js';
import { cienSlonecznyTN } from '../src/3d/ringStocznia/mapyStoczni.js';
import { blachaTN } from '../src/3d/ringStocznia/mapyStoczni.js';
import { mapaBiurTN } from '../src/3d/ringStocznia/biuraTN.js';
import { obrazkiDrzew21, wczytajDrzewa21 } from '../src/3d/tor21/drzewaToru.js';
import { obrazkiDrzew } from '../src/3d/miastoB/zestawDrzewa.js';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { wczytajDworce21 } from '../src/3d/dworzec21/dworzec21.js';
import { wczytajTor21 } from '../src/3d/tor21/tor21.js';

globalThis.self ??= globalThis;
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, SLONCE = { x: 5.9e7, y: 2.4e7 };

/** Karta na niby, jak w `miastoBPamiec.test.mjs`: pusta tablica nie może na nią trafić, a każda wysyłka zostaje policzona. */
function karta() {
  const D = new WeakMap(), get = (o) => { let d = D.get(o); if (!d) D.set(o, d = {}); return d; }, bufor = (a) => (a.isInterleavedBufferAttribute ? a.data : a);
  const R = { wyslane: 0, backend: { get }, _attributes: { update(a) { const b = bufor(a), d = get(b); if (d.buffer) return; assert.ok(b.array.length, 'na kartę poszła pusta tablica'); d.buffer = b.array.slice(); R.wyslane++; } } }; return R;
}
const siatka = (nazwa, geo) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicNodeMaterial()); m.name = nazwa; return m; };
const kostka = (egz = false) => { const b = new THREE.BoxGeometry(400, 300, 200, 6, 6, 6), g = egz ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); g.setIndex(b.index); for (const k of ['position', 'normal']) g.setAttribute(k, b.attributes[k]); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(4 * b.attributes.position.count), 4)); if (egz) { g.setAttribute('osadzenie', new THREE.InstancedBufferAttribute(new Float32Array(32), 4)); const I = new THREE.InstancedInterleavedBuffer(new Float32Array(32), 8); g.setAttribute('miejsceTN', new THREE.InterleavedBufferAttribute(I, 4, 0)); } return g; };

test('Lista nieruchomych: modele odchodzą, egzemplarze, skorupa miasta i pozycje portu zostają', () => {
  for (const n of ['Ziemia — bryły Terra Novy', 'RingStocznia:R01:kanal', 'RingStocznia:korpus', 'RingStocznia:M03:przeladunek', 'RingStocznia:21:Wieza-3', 'RingStocznia:21:TN2-0', 'RingStocznia:21:ruch:prom-tn-3', 'SunMesh']) assert.ok(wpisPamieci(n), n);
  for (const n of ['RingStocznia:21:Skorupa miasta', 'RingStocznia:21:lewa:pokład', 'DokOkretu:suwnica wózek', 'płyty (wszystkie materiały)', 'RingStocznia:B:zestaw', '', 'RingStocznia:bryly']) assert.equal(wpisPamieci(n), null, n);
  assert.ok(NIERUCHOME.every(([w, z]) => w instanceof RegExp && Array.isArray(z)));
  const r = karta(), s = new THREE.Scene(), wieza = siatka('RingStocznia:21:Wieza-3', kostka(true)), port = siatka('RingStocznia:R01:kanal', kostka()), skorupa = siatka('RingStocznia:21:Skorupa miasta', kostka()), grupa = new THREE.Group(); grupa.visible = false; grupa.add(wieza, siatka('RingStocznia:21:Wieza-3', wieza.geometry)); s.add(grupa, port, skorupa);
  assert.equal(oddajNieruchome(r, s), 0, 'nic nie jest na karcie'); const w = wieza.geometry.attributes, bajty = w.position.array.byteLength + w.normal.array.byteLength + w.color.array.byteLength + wieza.geometry.index.array.byteLength, P = port.geometry.attributes, zPortu = P.normal.array.byteLength + P.color.array.byteLength;
  assert.equal(oddajNieruchome(r, s, true), bajty + zPortu); assert.ok(w.position.array.length === 0 && w.osadzenie.array.length === 32 && w.miejsceTN.data.array.length === 32); assert.ok(P.position.array.length && port.geometry.index.array.length && !P.normal.array.length); assert.ok(skorupa.geometry.attributes.position.array.length);
  assert.equal(oddajNieruchome(r, s, true), 0); assert.equal(oddajNieruchome(r, null), 0);
});

test('Cień portu po zmianie światła Słońca liczy się z tych samych pozycji co przed oddaniem kopii', () => {
  const s = new THREE.Scene(), port = siatka('RingStocznia:R01', kostka()), kanal = siatka('RingStocznia:R01:kanal', kostka().translate(0, 1500, 300)), wzor = [port.geometry.clone(), kanal.geometry.clone()]; s.add(port, kanal);
  const a = cienSlonecznyTN([port.geometry, kanal.geometry], .47, 256), b = cienSlonecznyTN(wzor, .47, 256), L = new THREE.Vector3(.6, .2, .77).normalize(); for (const q of [a, b]) assert.ok(q.aktualizuj(L));
  oddajNieruchome(karta(), s, true); L.set(.3, -.5, .5).normalize(); for (const q of [a, b]) assert.ok(q.aktualizuj(L)); assert.deepEqual(a.tekstura.image.data, b.tekstura.image.data); assert.ok(a.tekstura.image.data.some((v) => v > 0));
});

test('Arkusze i obrazki drzew: jedna tekstura na stronę, dane oddane po wysłaniu, `dispose()` modułu jej nie zabiera', async () => {
  for (const [f, bok] of [[blachaTN, 1024], [mapaBiurTN, 1024]]) { const t = f(); assert.equal(f(), t); assert.ok(t.image.width === bok && t.image.data.length === bok * bok * 4); let zdarzen = 0; t.addEventListener('dispose', () => zdarzen++); t.dispose(); assert.equal(zdarzen, 0); t.onUpdate(t); assert.ok(t.image.data === null && t.image.width === bok); assert.equal(f(), t); }
  const O = await obrazkiDrzew21(), tor = await wczytajDrzewa21({ czesci: { a: { drzewa: [0, 1] } } }); assert.equal(await obrazkiDrzew(), O, 'miasto rozrywki bierze tę samą parę'); assert.ok(tor.barwa === O.barwa && tor.ksztalt === O.ksztalt && tor.opis === O.opis && tor.n > 0); assert.equal(O.a, undefined, 'miejsca drzew ma tylko tor'); assert.equal(await wczytajDrzewa21({ czesci: { a: {} } }), null);
  O.barwa.onUpdate(O.barwa); assert.ok(O.barwa.mipmaps.every((m) => m.data === null && m.width > 0));
});

test('Dworce: po oddaniu kopii mapa cienia innego Słońca i listy wychodzą tak samo, a gra oddaje je przez `pamiec.js`', async () => {
  const plan = planOrbity21({ x: 3e6, y: -2e6, R: 5675000 }, SLONCE, HALA), o = plan.orbita, S = plan.srodek, slonce = uniform(new THREE.Vector3(.4, .2, .89).normalize()), tarcze = [{ ...SLONCE }, { ...SLONCE }];
  const [t, wzor] = await Promise.all(tarcze.map((tarcza) => wczytajDworce21({ orbita: o, uklad: { srodekRingu: S, poczatek: { x: S.x + 9e5, y: S.y - 7e5 } }, slonce, tarcza }))), D = t.dworce.find((d) => !d.miejski), W = wzor.dworce.find((d) => !d.miejski), R = o.r;
  const oko = { x: 0, y: 0, z: 0 }, cam = { przod: [0, 0, 0], fov: 50, aspect: 16 / 9, wiersze: 1080 }, stoj = (q, czas) => { const k = o.kat - D.s / R; oko.x = S.x + R * Math.cos(k); oko.y = S.y + R * Math.sin(k); oko.z = 400; cam.przod = [Math.sin(k), -Math.cos(k), -.05]; q.pozycja(oko, czas, true, cam); };
  const licz = (q, d) => { for (let i = 0; i < 4000 && !(d.L && d.mapy); i++) stoj(q, 100 + i * .01); assert.ok(d.mapy, 'mapa cienia gotowa'); }; licz(t, D); licz(wzor, W);
  const r = karta(), ctx = { Core3D: { renderer: r, scene: new THREE.Scene() }, okr3d: { stat: { oddaneMB: 3 }, poWczytaniu() { this.stat.oddaneMB = 5; } }, zglos: (e) => { throw new Error(e); } }; modulDworca.obraz = t;
  const P = utworzPamiec(ctx); P.poWczytaniu(); const st = P.stan(); assert.ok(st.modulyMB > 20, `dworce oddały ${st.modulyMB.toFixed(1)} MB`); assert.equal(st.okretyMB, 5); const ile = r.wyslane; for (let i = 0; i < 700; i++) P.klatka(); assert.ok(r.wyslane === ile && P.stan().modulyMB === st.modulyMB); modulDworca.obraz = null;
  const czesc = t.zestaw.czesci.get('sciana-loggia'), [pelna, srednia] = czesc.poziomy; assert.ok(pelna.pos === null && pelna.nor === null && pelna.pudlo && pelna.trojkaty > 0); assert.ok(srednia.pos.length && srednia.idx.length && srednia.nor === null);
  // Słońce przesunięte: dworzec przy oku liczy cień od nowa z tego, co zostało
  const L0 = [...D.L], nowe = (q, d, tarcza) => { tarcza.x = SLONCE.x * .2; tarcza.y = SLONCE.y * 3; for (let i = 0; i < 6000 && d.L[0] === L0[0]; i++) stoj(q, 400 + i * .5); assert.notEqual(d.L[0], L0[0]); }; nowe(t, D, tarcze[0]); nowe(wzor, W, tarcze[1]); assert.deepEqual(D.L, W.L); assert.deepEqual(D.mapy, W.mapy);
  stoj(t, 9000); stoj(wzor, 9000); assert.equal(t.stan.trojkaty, wzor.stan.trojkaty); assert.ok(t.stan.rysunki === wzor.stan.rysunki && t.stan.rysunki > 5);
});

test('Tor: po oddaniu kopii siatek i pul listy, światła i pudła rozmycia bez zmian', async () => {
  const plan = planOrbity21({ x: 3e6, y: -2e6, R: 6371000 }, { x: SLONCE.x + 3e6, y: SLONCE.y + 2e6 }, HALA), trasa = utworzTrase21(plan.orbita), c = plan.srodek, slonce = uniform(new THREE.Vector3(.5, .3, .8).normalize());
  const t = await wczytajTor21({ trasa, uklad: { srodekRingu: c, poczatek: { x: c.x + 9e5, y: c.y - 7e5 } }, slonce, tarcza: { x: SLONCE.x + 3e6, y: SLONCE.y + 2e6 } }), o = plan.orbita;
  // oko jak w grze: 3235 m za okrętem i 620 m nad osią, w tunelu niżej
  const obraz = () => [170.3, 245.1, 453.5, 850.2, 915.5, 985.5].map((n) => { const s = n * o.krok, g = trasa.poza(s, 0, 0, {}), q = trasa.poza(s - 3235, 0, s > trasa.sB ? 545 : 620, {}); t.gracz(s, 1, g, true, 500); t.pojazdy(20); t.pozycja({ x: q.x + c.x, y: q.y + c.y, z: q.z }, 20, true, { przod: [Math.cos(q.kurs) * .985, Math.sin(q.kurs) * .985, -.17], fov: 50, aspect: 16 / 9, wiersze: 1080 }); const R = []; t.bryly({ bryla: (...a) => R.push(a.length) }); return [t.stan.rysunki, t.stan.instancje, t.stan.trojkaty, R.length]; });
  const przed = obraz(), r = karta(); assert.ok(przed.every((q) => q[0] > 3)); const n = t.oddajKopie(r, true); assert.ok(n > 6e7, `tor oddał ${(n / 1e6).toFixed(0)} MB`); assert.deepEqual(obraz(), przed);
  for (const m of t.siatki) for (const [k, a] of Object.entries(m.geometry.attributes)) if (!a.data?.isInstancedInterleavedBuffer && !a.isInstancedBufferAttribute && ['position', 'norm4', 'kolor'].includes(k) && /^(?!.*(ruch|lampy))/.test(m.name)) assert.ok(a.array.length === 0 || !a.count || !r.backend.get(a).buffer, m.name + ' ' + k);
  const ile = r.wyslane; assert.equal(t.oddajKopie(r, true), 0); assert.equal(r.wyslane, ile);
});
