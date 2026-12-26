// Klej toru szybkiego ruchu (`src/gra/tor/`): przełącznik, przerwa i trasa na obu ringach, kamera w skrajni na całym przejeździe,
// wyłączony tor niczego nie zmienia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { podejsciaOrbity, startPrzyRingu, wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { prowadzonePodejscie, utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { utworzKamere, krokKamery, przelaczTryb, kolko, rzutNaEkran } from '../src/gra/kamera.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { SKRAJNIA_TORU, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { wPrzerwie21 } from '../src/game/tor21/przerwa21.js';
import { PLATFORMA_TORU, daneToru } from '../src/okrety-szkielet/naped/tor.js';
import { readFileSync } from 'node:fs';
import { KAMERA_TORU, kadrStartuToru, utworzKadrToru } from '../src/gra/tor/kadrToru.js';
import { kadlubOkretu, wybierzPlatforme } from '../src/gra/tor/platforma.js';
import { STACJE_KOLEI, opisKolei, statkow } from '../src/gra/tor/opisKolei.js';
import { utworzZnak } from '../src/gra/tor/rozjazd.js';
import { ZAPAS_STREFY, pilnujStrefy, utworzStrefyToru } from '../src/gra/tor/strefyToru.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { NAZWY_ODCINKOW, PODEJSCIE_BRAMY, PODEJSCIE_STACJI, PODEJSCIE_TORU, START_PRZY_PORCIE, PRZELACZNIK_REPUTACJI, PRZELACZNIK_TORU, REPUTACJA_PROBY, klientKolei, PRZESLO_STARTU, nazwaOdcinka, opisJazdy, otworzPrzerwe, torWlaczony, trasaToru, zPodejsciemToru, zblizenieDoku } from '../src/gra/tor/stanToru.js';

const DEG = Math.PI / 180;
function rejestr(wybor) {
  const m = new Map(wybor ? [['hullfall.gra.przelaczniki', JSON.stringify({ [PRZELACZNIK_TORU.poleZapisu]: wybor })]] : []);
  const R = utworzRejestr({ magazyn: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } });
  R.dodaj(PRZELACZNIK_TORU);
  return R;
}
const SWIATY = {
  Ziemia: () => zbudujDuzyUklad(1, 'wyl'),
  'Planeta 21': () => { const u = zbudujUklad(1); dodajPlanete(u, 5675000, 'ring'); return u; }
};
/** Układ stoczni budowany tak jak w `modulStoczni.start`. */
function ring(swiat, wybor) {
  const mapa = SWIATY[swiat](), R = rejestr(wybor), we = wejscieStoczni(mapa, [], 'C');
  otworzPrzerwe(R, we);
  return { mapa, R, uklad: ukladStoczni(we) };
}

test('przełącznik: kolej stoi w ringu bez włączania, wyłączyć ją można, a bez wpisu w rejestrze jej nie ma', () => {
  assert.equal(PRZELACZNIK_TORU.tryb, 'przeladuj');
  assert.equal(torWlaczony(rejestr()), true);
  assert.equal(torWlaczony(rejestr('wylaczony')), false);
  const dawny = utworzRejestr({ magazyn: { getItem: () => JSON.stringify({ torRingu: 'wylaczony' }), setItem() {} } }); dawny.dodaj(PRZELACZNIK_TORU);
  assert.equal(torWlaczony(dawny), true, 'dawny zapis „wyłączony” dotyczył miejsca startu, nie ringu');
  // Start przy innej planecie nie zależy od toru. Próba ringu zmienia plan Ziemi, zachowując wybór „Lot planetarny”.
  const S = readFileSync(new URL('../src/gra/start.js', import.meta.url), 'utf8'); assert.match(S, /zbudujDuzyUklad\(seed, tryb21, wybierzRing\(przelaczniki\)\)/); assert.doesNotMatch(S, /torWlaczony/);
  const M = readFileSync(new URL('../src/gra/tor/modul.js', import.meta.url), 'utf8'); assert.match(M, /if \(startPrzyRingu\(ctx\.uklad\) && [^\n]*PODEJSCIE_TORU\)\) await this\.naStart\(\)/);
  for (const R of [null, {}, { dodaj() {} }]) assert.equal(torWlaczony(R), false);
});

for (const swiat of Object.keys(SWIATY)) {
  test(`${swiat}: wyłączony tor nie robi przerwy, lista miejsc startu i kamera zostają te same`, () => {
    const { mapa, uklad } = ring(swiat, 'wylaczony'), lista = podejsciaOrbity(mapa);
    assert.equal(uklad.droga.orbita.przerwa ?? null, null); assert.ok(!uklad.droga.orbita.tunelA);
    assert.equal(uklad.droga.korpus.przerwa, undefined);
    assert.equal(zPodejsciemToru(lista, uklad), lista, 'ten sam obiekt');
    const r = utworzKadrRingu(uklad);
    assert.deepEqual([r.tor, r.pochyl], [null, 0]);
  });

  test(`${swiat}: tor robi przerwę przed budową kadłuba, dokłada miejsca startu, a gra zaczyna tam gdzie bez niego`, () => {
    const { mapa, uklad } = ring(swiat), o = uklad.droga.orbita, T = utworzTrase21(o, { start: PRZESLO_STARTU }), S = uklad.srodekRingu;
    assert.deepEqual(o.przerwa, { od: 160, do: 858 }); assert.equal(o.tunelA, true, 'kolej w mieście A jest włączona od razu');
    assert.ok(uklad.droga.korpus.przerwa, 'kadłub zna przerwę');
    assert.ok(startPrzyRingu(mapa));
    const lista = podejsciaOrbity(mapa), nowa = zPodejsciemToru(lista, uklad);
    assert.equal(nowa.domyslna, lista.domyslna); assert.deepEqual(nowa.opcje.slice(0, 3).map((q) => q.wartosc), [PODEJSCIE_STACJI, PODEJSCIE_BRAMY, PODEJSCIE_TORU]); assert.equal(nowa.opcje.length, lista.opcje.length + 3);
    // „Stacja kolei PORT”: w kanale, tak blisko miejsca wsiadania, że U działa od razu; dawne miejsce zostaje przed stacją przy Bramie
    const siec = trasaToru(o), port = siec.siec.stacje[0], miejsca = [[PODEJSCIE_STACJI, port.dane.slot0, port.dane.slot0 - START_PRZY_PORCIE], [PODEJSCIE_BRAMY, T.sStart, 5200]];
    for (const [id, s, dl] of miejsca) {
      const st = uklad.punkty.podejscia[id], w0 = T.poza(s, 0, 0, {}); assert.ok(Math.abs(Math.hypot(st.x - S.x, st.y - S.y) - o.r) < 1e-3 && st.z === 0);
      assert.ok(Math.abs(Math.hypot(st.x - S.x - w0.x, st.y - S.y - w0.y) - dl) < 30 && Math.cos(st.kurs - Math.atan2(w0.y + S.y - st.y, w0.x + S.x - st.x)) > .9999, `${id}: przed stacją, dziobem do niej`); assert.ok(prowadzonePodejscie({ tryb: 'auto' }, id));
    }
    const wez = siec.siec.lewa.wezwanie(START_PRZY_PORCIE, 945, {}); assert.ok(wez.wolno && wez.odcinek === 'PORT', 'z miejsca startu platforma podjedzie od razu');
    assert.equal(o.tunelA && uklad.punkty.podejscia.PRZELADUNEK.z, -1450, 'nad miejscem przeładunku wisi szyna rampy portu');
    assert.equal(nowa.poleZapisu, lista.poleZapisu, 'wybrane miejsce startu zostaje');
    // Żadne miejsce startu z listy nie może wypaść na odkrytym torze: nie ma tam ani kanału, ani miasta.
    for (const q of lista.opcje) { const m = uklad.punkty.podejscia[q.wartosc]; assert.ok(m, q.wartosc); assert.ok(!wPrzerwie21(o, (o.kat - Math.atan2(m.y - S.y, m.x - S.x)) * o.r), `${q.wartosc} w przerwie`); }
    // dane rozkazu: same liczby, miejsce startu w układzie fizyki
    const u = { X: S.x + 1e6, Y: S.y - 2e6 }, d = structuredClone(daneToru(o, S, u)), p = T.poza(T.sStart, 0, 0, {});
    assert.ok(Object.values(d).every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(p.x, p.y) - o.r) < 1e-3 && p.z === 0 && T.sStart < T.sA - 2000, 'wyrzutnia w kanale miasta A');
    assert.ok(T.czasPrzejazdu() > 46 && T.czasPrzejazdu() < 52);
  });
}

test('panel stacji: treść w każdej fazie, przyciski i chowanie; klient z rodzaju okrętu i reputacji', () => {
  const q = { okret: 'Atlas', platforma: 'platforma-atlas', wojskowy: true, czasJazdy: 49.6 }, k = { faza: null, blisko: true, wStrefie: true, przede: 5, czas: 47, droga: false, wolno: true, priorytet: false, odleglosc: 2310 };
  const o = (z) => opisKolei({ ...k, ...z }, q), akcje = (w) => w.przyciski.map((p) => p.akcja), wiersz = (w, n) => w.wiersze.find((x) => x[0] === n)?.[1];
  assert.equal(opisKolei(null, q), null); assert.equal(o({ blisko: false }), null); assert.ok(o({ blisko: false, faza: 'kolejka' }));
  let w = o({}); assert.deepEqual(akcje(w), ['zamow']); assert.equal(wiersz(w, 'Cel'), STACJE_KOLEI.A.cel); { const b = o({ stacja: 'B' }); assert.deepEqual([wiersz(b, 'Cel'), b.stan], [STACJE_KOLEI.B.cel, STACJE_KOLEI.B.gdzie]); } assert.equal(wiersz(w, 'Jazda'), '0:50'); assert.equal(wiersz(w, 'Kolejka'), '5 statków, ok. 0:45'); assert.match(wiersz(w, 'Priorytet'), /reputacja/);
  assert.match(wiersz(o({ priorytet: true, przede: 0 }), 'Priorytet'), /ustępuje/); assert.equal(wiersz(opisKolei(k, { ...q, wojskowy: false }), 'Priorytet'), 'zwykły');
  w = o({ wStrefie: false }); assert.deepEqual(akcje(w), []); assert.match(w.wskazowka, /2,3 km/); assert.deepEqual(akcje(o({ wolno: false })), []);
  w = o({ faza: 'kolejka', przede: 3, czas: 28 }); assert.equal(w.kropki, 3); assert.equal(wiersz(w, 'Przed Tobą'), '3 statki, ok. 0:30'); assert.deepEqual(akcje(w), ['rezygnuj']);
  for (const f of ['naprowadza', 'opada', 'wpina']) assert.deepEqual(akcje(o({ faza: f })), ['rezygnuj'], f);
  assert.deepEqual(akcje(o({ faza: 'gotowy' })), ['rezygnuj']); assert.deepEqual(akcje(o({ faza: 'gotowy', przede: 0, droga: true })), ['jedz', 'rezygnuj']); assert.deepEqual(akcje(o({ faza: 'stoi', przede: 0, droga: true })), ['jedz', 'rezygnuj']);
  // cel jazdy: lista z czasami, a E przełącza go od zamówienia aż do ruszenia; w rezygnacji już nie
  const cele = [{ id: 'PN', nazwa: 'Palma Nova', czas: 69, wybrany: true }, { id: 'dookola', nazwa: 'Dookoła, do portu', czas: 97, wybrany: false }], z = (faza) => opisKolei({ ...k, faza, przede: 0, droga: true }, { ...q, cele });
  for (const f of ['opada', 'wpina', 'gotowy', 'stoi']) assert.equal(z(f).zmiana, 'E', f); for (const f of ['odpina', 'unosi', null]) assert.equal(z(f).zmiana, '', f); assert.deepEqual(z('gotowy').cele.map((c) => [c.nazwa, c.czas, c.wybrany]), [['Palma Nova', '1:09', true], ['Dookoła, do portu', '1:37', false]]);
  assert.match(STACJE_KOLEI.A.cel, /Palma Nova/); assert.match(o({ faza: 'kolejka', zaslania: true }).wskazowka, /Zasłaniasz tor/); assert.match(o({ faza: 'kolejka' }).wskazowka, /Zostań/);
  assert.deepEqual([1, 2, 5, 12, 22, 25].map(statkow), ['1 statek', '2 statki', '5 statków', '12 statków', '22 statki', '25 statków']);
  const K = (m, r) => klientKolei(MODELE_SZKIELETU[m].klasa, r);
  assert.deepEqual([K('atlas', 'mala'), K('jacht-tn', 'dobra'), K('custos', 'wroga')], [{ wojskowy: 1, reputacja: 0 }, { wojskowy: 0, reputacja: 25 }, { wojskowy: 1, reputacja: -60 }]);
  for (const p of PRZELACZNIK_REPUTACJI.opcje) assert.ok(p.wartosc in REPUTACJA_PROBY);
});

test('napisy: odcinek, prędkość i czas do miasta; poza platformą pusto', () => {
  const T = utworzTrase21(ring('Ziemia', 'wlaczony').uklad.droga.orbita), wy = {}, K = T.o.krok;
  assert.deepEqual([200, 300, 450, 600, 800, 900, 980, 1000].map((n) => nazwaOdcinka(T, (n + .5) * K)), NAZWY_ODCINKOW);
  assert.deepEqual({ ...opisJazdy(null, T, wy) }, { dokad: '', czas: '', gdzie: '', stan: '', klawisze: '', guziki: [] });
  assert.equal(opisJazdy({ stan: 'puszcza', trzyma: false, s: T.sKorony, v: 500 }, T, wy).stan, '');
  opisJazdy({ stan: 'czeka', trzyma: true, s: T.sStart, v: 0, zostalo: 67.4 }, T, wy);
  assert.deepEqual([wy.dokad, wy.czas, wy.gdzie], ['Do miasta', '1:08', 'Wyrzutnia']); assert.match(wy.stan, /Wyrzutnia.*1:08/); assert.match(wy.klawisze, /^W /);
  assert.match(opisJazdy({ stan: 'jedzie', trzyma: true, s: T.sStart, v: 0, uchwyt: .4, zostalo: 50 }, T, wy).stan, /Wyrzutnia.*Uchwyty zamykają się$/);
  assert.deepEqual([158, 159.99, 162, 163].map((n) => nazwaOdcinka(T, n * K)), ['Wyrzutnia', 'Brama', 'Brama', 'Przedmieście']);
  opisJazdy({ stan: 'jedzie', trzyma: true, s: 450 * K, v: 30000, zostalo: 38 }, T, wy);
  assert.match(wy.stan, /Pas fabryczny, 30,0 km\/s.*0:38/); assert.match(wy.klawisze, /^S /);
  // podpowiedź o E: przed ruszeniem, w drodze i w hamowaniu, dopóki kierunek można zmienić
  for (const st of [{ stan: 'czeka' }, { stan: 'jedzie' }, { stan: 'jedzie', hamuje: true }]) for (const mozna of [true, false]) assert.equal(/E  zmień cel/.test(opisJazdy({ trzyma: true, s: 450 * K, v: 30000, zostalo: 38, ...st }, T, wy, null, mozna).klawisze), mozna, JSON.stringify(st));
  assert.doesNotMatch(opisJazdy({ stan: 'puszcza', trzyma: true, s: T.sKorony - 100, v: 500 }, T, wy, null, true).klawisze, /E  /); assert.match(wy.gdzie, /stery wracają do Ciebie$/); assert.equal(wy.czas, '');
});

test('miejsca napisów toru: prostokąt idzie za elementem, schowany nic nie zajmuje; tablica znika z układu strony, gdy jej nie widać', () => {
  const S = utworzStrefyToru(), el = { r: { left: 600, top: 130, right: 1300, bottom: 240, width: 700, height: 110 }, getBoundingClientRect() { return this.r; } }, bylo = [globalThis.ResizeObserver, globalThis.addEventListener];
  assert.equal(S.length, 4); assert.ok(S.every((o) => o.cicha && o.x1 === 0));
  let zmiana = null; const okno = [];
  globalThis.ResizeObserver = class { constructor(f) { zmiana = f; } observe(e) { assert.equal(e, el); } }; globalThis.addEventListener = (typ, f) => okno.push([typ, f]);
  try { pilnujStrefy(S[1], el); } finally { [globalThis.ResizeObserver, globalThis.addEventListener] = bylo; }
  zmiana(); assert.deepEqual(S[1], { x0: 600 - ZAPAS_STREFY, y0: 130 - ZAPAS_STREFY, x1: 1300 + ZAPAS_STREFY, y1: 240 + ZAPAS_STREFY, cicha: true });
  assert.equal(okno[0][0], 'resize'); el.r = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; okno[0][1](); assert.deepEqual(S[1], { x0: 0, y0: 0, x1: 0, y1: 0, cicha: true });
  const czesc = () => ({ style: {}, classList: { toggle() {} }, textContent: '', querySelector: () => czesc(), appendChild() {} }), znak = utworzZnak({ createElement: czesc, body: czesc() });
  znak.pokaz({ widac: .4, zjazd: false, sekundy: 6, uwaga: 'E  zawróć do miasta' }); assert.equal(znak.el.hidden, false); znak.pokaz({ widac: 0, zjazd: false, sekundy: 0, uwaga: '' }); assert.equal(znak.el.hidden, true);
});

const OPIS = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url)));
/** Kadłuby okrętów gracza w osiach modelu, takie jak daje `daneModelu` (obrys względem środka masy). */
const OKRETY = {
  Atlas: { obrys: { x0: -699.4, x1: 1004.6, y0: -296.7, y1: 303.3, z0: -123.4 }, com: [-141.6, -.3, 6.7] },
  Mars: { obrys: { x0: -721.2, x1: 834.8, y0: -351.1, y1: 356.9, z0: -152.8 }, com: [-53.8, .4, -11.7] },
  Aquila: { obrys: { x0: -712.2, x1: 1047.8, y0: -346.2, y1: 357.8, z0: -168.1 }, com: [-200.9, -2.9, -4.1] },
  jacht: { obrys: { x0: -162.54, x1: 281.46, y0: -84.65, y1: 95.35, z0: -38.469 }, com: [-53.503, -2.753, -7.172] }
};
const PLYTY = Object.fromEntries(Object.entries(OKRETY).map(([n, d]) => [n, wybierzPlatforme(OPIS, kadlubOkretu(d))]));

test('platforma gracza: z wymiarów okrętu; duże leżą na osi toru, jacht w siodle swojej płaszczki tuż nad cewkami', () => {
  for (const n of ['Atlas', 'Mars', 'Aquila']) assert.deepEqual([PLYTY[n].id, PLYTY[n].pod, PLYTY[n].nad], ['platforma-atlas', 0, 0], n);
  const P = PLYTY.jacht, w = OPIS.statki.jacht;
  assert.equal(P.id, 'platforma-jacht');
  assert.ok(Math.abs(P.nad - P.pod - w.nad_osia) < .05, `w siodle o ${P.nad - P.pod} m, zestaw ma ${w.nad_osia}`);
  assert.equal(P.pudlo[2] + P.pod, PLYTY.Atlas.pudlo[2], 'dno obu platform na tej samej wysokości');
  // bez okrętu i dla kadłuba większego od każdej małej platformy zostaje duża; mniejszy statek dostaje najmniejszą, na której się mieści
  assert.equal(wybierzPlatforme(OPIS).id, 'platforma-atlas');
  assert.equal(wybierzPlatforme(OPIS, { dl: 620, pol: 200, dno: -90 }).id, 'platforma-atlas');
  assert.equal(wybierzPlatforme(OPIS, { dl: 150, pol: 36, dno: -20 }).id, 'platforma-fregata');
  assert.equal(kadlubOkretu(null), null);
});

/** Przejazd z kamerą gry: okręt na osi trasy, kamera `krokKamery` jak w pętli gry. `co(cam, info)` na klatkę. */
function przejazd(swiat, { fps = 60, kolo = 0, W = 1920, H = 1080, od = null, plyta = PLYTY.Atlas, doKm = 5.2 }, co) {
  const { uklad } = ring(swiat, 'wlaczony'), T = utworzTrase21(uklad.droga.orbita, { start: PRZESLO_STARTU }), o = T.o, S = uklad.srodekRingu;
  const K = uklad.kadrToru = utworzKadrToru(T, plyta), k = utworzKamere(W, H), u = { X: S.x + 6.1e6, Y: S.y + 1.3e6 }, dt = 1 / fps;
  k.ring = utworzKadrRingu(uklad);
  k.zoom = k.zoomCel = H / kadrStartuToru(plyta.dl);
  if (kolo) kolko(k, kolo);
  const st = { s: od ?? T.sStart, v: od ? T.limit(od) : 0 }, p = {}, R = new Float64Array(9), we = { u, dt, poza: [0, 0, 0], v: [0, 0], R }, w = {};
  k.ring.start = { x: S.x + T.poza(st.s, 0, 0, p).x, y: S.y + p.y };
  let koniec = false, n = 0;
  K.trzyma = true; K.uchwyt = od === null ? 0 : 1;
  for (let i = 0; i < fps * 140; i++) {
    if (K.uchwyt < 1) K.uchwyt = Math.min(1, K.uchwyt + dt / PLATFORMA_TORU.zamykanie);      // w wyrzutni najpierw zamykają się uchwyty
    else if (!koniec) koniec = T.krok(st, dt); else { st.s += 500 * dt; K.trzyma = false; if (st.s > T.sKorony + doKm * 1000) break; }
    T.poza(st.s, 0, plyta.nad, p); if (st.s >= T.sKorony) p.z = plyta.nad;
    const ck = Math.cos(p.kat), sk = Math.sin(p.kat), c = Math.cos(p.kurs), s = Math.sin(p.kurs);
    R[0] = c * ck; R[3] = s * ck; R[6] = sk; R[1] = -s; R[4] = c; R[2] = -c * sk; R[5] = -s * sk; R[8] = ck;
    we.poza[0] = p.x + S.x - u.X; we.poza[1] = p.y + S.y - u.Y; we.poza[2] = p.z; we.v[0] = st.v * c; we.v[1] = st.v * s;
    const cam = krokKamery(k, we), e = cam.position, ex = e.x - S.x, ey = e.y - S.y;
    let so = (o.kat - Math.atan2(ey, ex)) * o.r; so += o.obwod * Math.round((st.s - so) / o.obwod);
    T.os(so, w);
    co({ cam, k, T, s: st.s, v: st.v, so, nad: (e.z - w.z) * Math.cos(w.kat), bok: Math.hypot(ex, ey) - o.r, pochylOka: w.kat, okret: { x: p.x + S.x, y: p.y + S.y, z: p.z }, n: n++, trzyma: K.trzyma });
  }
  return { k, T, n };
}

for (const swiat of Object.keys(SWIATY)) for (const [opis, o] of Object.entries({ '60 kl./s': {}, jacht: { plyta: PLYTY.jacht }, 'jacht, kółko najdalej': { plyta: PLYTY.jacht, kolo: 3000 },  '240 kl./s': { fps: 240 }, 'kółko najbliżej': { kolo: -3000 }, '32:9': { W: 5120, H: 1440 } })) {
  test(`kamera, ${swiat}, ${opis}: oko w skrajni na całym przejeździe, okręt w kadrze, bez szarpnięć`, () => {
    let nadMaks = -1e9, nadMin = 1e9, wKanale = 0, skokWyjazdu = 0, bok = 0, bliska = -1e9, skokKata = 0, skokAz = 0, skokOdl = 0, kat = null, az = null, odl = null, klatki = 0, po = 0;
    const { T } = przejazd(swiat, o, (q) => {
      const { cam, k, so } = q, t = Math.tan(cam.fov * DEG / 2);
      if (!k.ring.tor.prowadzi) { po++; kat = az = odl = null; return; }     // dalej przejście do kadru kanału (osobny test)
      // w kanale miasta A nad okrętem jest niebo, a od Bramy oko jedzie już nisko: pod jej łukiem (prześwit 1600 m, nad jarzmami otwarcie)
      if (so < q.T.sA - 60) { wKanale = Math.max(wKanale, q.nad); if (kat !== null) skokWyjazdu = Math.max(skokWyjazdu, Math.abs(k.kat - kat) * (o.fps ?? 60)); kat = k.kat; az = k.az; odl = cam.odleglosc; klatki++; return; }
      nadMaks = Math.max(nadMaks, q.nad); nadMin = Math.min(nadMin, q.nad); bok = Math.max(bok, Math.abs(q.bok)); klatki++;
      // Pod stropem (od portalu do otworu rampy) także górny brzeg bliskiej płaszczyzny: inaczej strop byłby przecięty.
      if (so > q.T.sB - 400 && so < q.T.sRampy + 9000) {
        const g = cam.near * (cam.przod[2] + t * cam.gora[2]), wzdluz = cam.near * Math.hypot(cam.przod[0] + t * cam.gora[0], cam.przod[1] + t * cam.gora[1]);
        const w = q.T.os(so + wzdluz, {}); bliska = Math.max(bliska, (cam.position.z + g - w.z) * Math.cos(w.kat));
      }
      const e = rzutNaEkran(cam, q.okret.x, q.okret.y, q.okret.z);
      assert.ok(e.przed && Math.abs(e.x / cam.viewW - .5) < .02 && e.y > cam.viewH * .5 && e.y < cam.viewH * .66, `okręt w kadrze: ${(e.x / cam.viewW).toFixed(3)}, ${(e.y / cam.viewH).toFixed(3)} przy ${q.s / q.T.o.krok}`);
      if (kat !== null) { skokKata = Math.max(skokKata, Math.abs(k.kat - kat) * (o.fps ?? 60)); skokAz = Math.max(skokAz, Math.abs(k.az - az) * (o.fps ?? 60)); if (q.n > 90) skokOdl = Math.max(skokOdl, Math.abs(cam.odleglosc - odl)); }      // na początku dojeżdża kółko
      kat = k.kat; az = k.az; odl = cam.odleglosc;
    });
    assert.ok(wKanale > (o.plyta ? 250 : 700) && wKanale < 2100, `w wyrzutni oko ${wKanale.toFixed(0)} m nad osią`); assert.ok(skokWyjazdu < 32, `kadr wyrzutni schodzi ${skokWyjazdu.toFixed(1)}°/s`);
    assert.ok(nadMin > (o.plyta ? -330 : 80) && nadMaks < SKRAJNIA_TORU.gora - 30, `oko nad osią ${nadMin.toFixed(0)}…${nadMaks.toFixed(0)}`);
    assert.ok(bliska < SKRAJNIA_TORU.gora + 12, `bliska płaszczyzna ${bliska.toFixed(0)} pod stropem ${SKRAJNIA_TORU.gora}`);
    assert.ok(bok < 60, `w bok ${bok}`);
    assert.ok(skokKata < 25 && skokAz < 4, `tempo kąta ${skokKata.toFixed(1)}°/s, azymutu ${skokAz.toFixed(2)}°/s`);
    assert.ok(klatki > 60 * 44 && po > 100 && skokOdl < 60 && T);
  });
}

for (const [opis, plyta] of Object.entries({ Atlas: PLYTY.Atlas, jacht: PLYTY.jacht })) test(`kamera przy dokowaniu, ${opis}: kadr kanału przechodzi w kadr platformy bez szarpnięcia`, () => {
  const { uklad } = ring('Ziemia', 'wlaczony'), T = utworzTrase21(uklad.droga.orbita, { start: PRZESLO_STARTU }), S = uklad.srodekRingu, K = uklad.kadrToru = utworzKadrToru(T, plyta), k = utworzKamere(1920, 1080), u = { X: S.x + 6.1e6, Y: S.y + 1.3e6 }, dt = 1 / 60;
  k.ring = utworzKadrRingu(uklad); k.zoom = k.zoomCel = 1080 / kadrStartuToru(plyta.dl);
  const blisko = K.najblizej, p = {}, R = new Float64Array(9), we = { u, dt, poza: [0, 0, 0], v: [0, 0], R }, gora = plyta.nad + (plyta.nad < 0 ? 300 : 420), naj = { kat: 0, az: 0, odl: 0 }; let b = null, gdzie = {};
  for (let i = 0; i < 60 * 40; i++) {
    const t = i * dt - 14, w = Math.max(0, Math.min(1, t / 5.5)), h = w * w * w * (10 - 15 * w + 6 * w * w), s = T.sStart - (i < 480 ? 3000 * (1 - i / 480) ** 2 : 0);      // dolot na oś, postój nad miejscem, zejście
    K.trzyma = t >= 5.5; K.uchwyt = Math.max(0, Math.min(1, (t - 5.5) / 1.1)); zblizenieDoku(K, blisko, KAMERA_TORU.najblizej, dt);
    T.poza(s, 0, 0, p); const z = gora + (plyta.nad - gora) * h, c = Math.cos(p.kurs), n = Math.sin(p.kurs);
    R[0] = c; R[3] = n; R[6] = 0; R[1] = -n; R[4] = c; R[2] = R[5] = R[7] = 0; R[8] = 1; we.poza[0] = p.x + S.x - u.X; we.poza[1] = p.y + S.y - u.Y; we.poza[2] = z;
    const cam = krokKamery(k, we), q = { kat: k.kat, az: k.az, odl: Math.log(cam.odleglosc) };
    if (b && i > 420) for (const x in naj) { const v = Math.abs(q[x] - b[x]) * 60; if (v > naj[x]) { naj[x] = v; gdzie[x] = t.toFixed(1); } }
    b = q;
  }
  assert.ok(naj.kat < 25 && naj.az < 3 && naj.odl < .6, `kąt ${naj.kat.toFixed(1)}°/s, obrót ${naj.az.toFixed(1)}°/s, odległość ${(naj.odl * 100).toFixed(0)}%/s ${JSON.stringify(gdzie)}`);
});

for (const [opis, o] of Object.entries({ Atlas: {}, jacht: { plyta: PLYTY.jacht }, '144 kl./s': { fps: 144 } })) test(`kamera po puszczeniu, ${opis}: niski kadr przechodzi w kadr kanału powoli i bez skoku`, () => {
  let kat = null, odl = null, tempo = 0, odjazd = 0, koniec = null, start = null, waga = 1;
  const fps = o.fps ?? 60;
  const { T } = przejazd('Ziemia', { ...o, doKm: 22 }, (q) => {
    if (q.trzyma || q.s < q.T.sKorony + 2500) return;
    const K = q.k.ring.tor; assert.ok(K.waga <= waga); waga = K.waga; start ??= [q.k.kat, q.cam.odleglosc];
    if (kat !== null) { tempo = Math.max(tempo, Math.abs(q.k.kat - kat) * fps); odjazd = Math.max(odjazd, Math.abs(q.cam.odleglosc / odl - 1) * fps); }
    kat = q.k.kat; odl = q.cam.odleglosc; koniec = [kat, odl, q.k.ring.sila, q.k.ring.ciasno, q.s];
  });
  assert.ok(tempo < 1.3 && odjazd < .07, `kąt ${tempo.toFixed(2)}°/s, odległość ${(odjazd * 100).toFixed(1)}%/s`);
  // na końcu jest dokładnie to, co daje kanał bez toru: 68° i zwykły zakres odległości
  assert.ok(waga === 0 && koniec[2] === 1 && koniec[3] === 0 && Math.abs(koniec[0] - 68) < .1 && start[0] > 80, JSON.stringify([start, koniec]));
  assert.ok(koniec[1] >= KAMERA_TORU.najblizej / KAMERA_TORU.skala - 1 && T);
});

test('kamera: jacht zajmuje w kadrze startu tyle miejsca co Atlas, a bez toru najbliższe kółko w ringu się nie zmienia', () => {
  const udzial = {};
  for (const n of ['Atlas', 'jacht']) przejazd('Ziemia', { plyta: PLYTY[n] }, (q) => { if (q.n === 30) udzial[n] = OKRETY[n].obrys.y1 / q.cam.odleglosc; });
  assert.ok(udzial.jacht > udzial.Atlas * .8 && udzial.jacht < udzial.Atlas * 1.4, JSON.stringify(udzial));
  assert.equal(utworzKadrRingu(ring('Ziemia').uklad).najblizej, undefined);
});

test('kamera: Alt w biegu nie skacze kadrem, także na rampie; po puszczeniu prowadzi ją znowu ring', () => {
  for (const od of [null, 'rampa']) {
    let przed = null, po = null, k0 = null;
    const T0 = utworzTrase21(ring('Ziemia', 'wlaczony').uklad.droga.orbita);
    przejazd('Ziemia', { od: od ? T0.sRampy + 3000 : null }, (q) => {
      if (q.n === 200) { przed = [q.k.az, q.k.kat, q.cam.odleglosc]; przelaczTryb(q.k, 'wolna'); }
      if (q.n === 201) po = [q.k.az, q.k.kat, q.cam.odleglosc];
      if (q.n === 260) przelaczTryb(q.k, 'zablokowana');
      k0 = q.k;
    });
    assert.ok(Math.abs(po[0] - przed[0]) < .3 && Math.abs(po[1] - przed[1]) < .5 && Math.abs(po[2] / przed[2] - 1) < .01, `${przed} → ${po}`);
    assert.equal(k0.ring.tor.prowadzi, false, 'w kanale ringu tor już nie prowadzi');
    assert.ok(Math.abs(k0.ring.pochyl) < .5 && k0.ring.sila === 1);
  }
});
