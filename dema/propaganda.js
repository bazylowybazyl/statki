// Demo propagandy Terra Novy na prawdziwym ringu Planety 21: ta sama gra, kamera, Słońce, miasto i Atlas co w `gra.html`.
import { zgiecie21, rozwiniecie21, wPorcie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { najblizszaBrama21, lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { UkladCiagow, wGrupie } from '../src/game/propaganda/ukladCiagow.js';

const q = new URLSearchParams(location.search);
const TAU = Math.PI * 2;

/** Powłoka gry: elementy i style z gra.html, parametry startu nad Planetą 21, potem start gry. */
async function uruchomGre() {
  for (const [k, v] of [['planeta21', 'ring'], ['podejscieC', 'MAGISTRALA'], ['kadrRingu', 'auto']]) if (!q.has(k)) q.set(k, v);
  q.set('ekranyRingu', 'wyl');   // ekrany stawia demo (z wieżami i hologramami), moduł gry narysowałby je drugi raz
  history.replaceState(null, '', `${location.pathname}?${q}`);
  const d = new DOMParser().parseFromString(await (await fetch('/gra.html')).text(), 'text/html');
  for (const s of d.head.querySelectorAll('style, link[rel=stylesheet]')) document.head.append(document.importNode(s, true));
  for (const e of d.body.children) if (e.tagName !== 'SCRIPT') document.body.append(document.importNode(e, true));
  document.body.classList.add('bez-hud');
  await import('/src/gra/start.js');
  const g = window.__gra;
  while (!g.ready) { if (g.error) throw new Error(g.error); await new Promise((ok) => setTimeout(ok, 100)); }
  return g;
}

/** Wolny odcinek kanału (bez portów i bram, miasto otwarte na planetę) najbliżej kąta od kierunku Słońca [rad]. */
export function odcinekKanalu(orbita, odSlonca) {
  const u = rozwiniecie21(orbita), cel = ((-.92 - odSlonca) % TAU) * orbita.r;
  for (let i = 0; i < 3000; i++) {
    const s = cel + (i & 1 ? -1 : 1) * ((i + 1) >> 1) * orbita.krok;
    const g = lukBramy21(orbita, najblizszaBrama21(orbita, s + 9000));
    const wolne = [-6000, 0, 6000, 12000, 18000, 24000].every((d) => !wPorcie21(orbita, s + d, 0) && zgiecie21(u, s + d) < .02);
    // odcinek zaczyna się tuż przed grupą okien między pylonami (co 20 przęseł, src/data/propagandaCiagi.js)
    const nr = Math.floor(s / orbita.krok), okna = wGrupie(orbita, nr + 2, [20, 6]) && !wGrupie(orbita, nr + 1, [20, 6]); if (wolne && okna && Math.abs(g - s - 9000) > 16000) return s;
  }
  return cel;
}

/** Środek najbliższej wysokiej dzielnicy (miasto zawinięte nad kanał, nawis z Koroną) — jak `odcinekKanalu`, kąt od Słońca [rad]. */
export function wysokieMiasto(orbita, odSlonca) {
  const u = rozwiniecie21(orbita), cel = ((-.92 - odSlonca) % TAU) * orbita.r, n0 = Math.round(cel / u.zespol);
  for (let i = 0; i < 60; i++) {
    const s = (n0 + (i & 1 ? -1 : 1) * ((i + 1) >> 1)) * u.zespol, g = lukBramy21(orbita, najblizszaBrama21(orbita, s));
    if (zgiecie21(u, s) === 1 && Math.abs(g - s) > 9000 && [-9000, 0, 9000].every((d) => !wPorcie21(orbita, s + d, 0))) return s;
  }
  return cel;
}

/** Rozstawienie wzdłuż odcinka: [rodzaj, metry od początku, w bok od osi kanału (minus = miasto), obrót od kierunku lotu °, kanał albo hologram]. */
const USTAWIENIE = [
  ['wieza', 2500, -2900, 60, 0], ['projektor', 6400, -2950, 0, 'strazniczka'], ['projektor', 11400, -2950, 0, 'planeta'], ['wieza', 16400, -2900, 60, 1], ['projektor', 21000, -2950, 0, 'flagowiec'], ['projektor', 26000, -2950, 0, 'godlo']
];
/** Miejsce pod nośnik: działki miasta w promieniu cokołu i wieżowce, które zasłaniałyby obraz (numery z manifestu montażu ringu). */
function dzialkiPodNosnikiem(domy, u, montaz, s, bok, r, rWiez) {
  const t = -2160 - bok, k0 = Math.floor(s / u.okres), wynik = [];
  for (let k = k0 - 1; k <= k0 + 1; k++) for (let j = 0; j < domy.length; j += 8) {
    const ds = k * u.okres + domy[j] * u.skala - s, dt = domy[j + 1] - t, d = ds * ds + dt * dt;
    if (d < r * r || (domy[j + 3] >= 256 && d < rWiez * rWiez)) wynik.push(montaz.dzialka(k, j / 8));
  }
  return wynik;
}
const GRUNT = -419;
const WIDOKI = { kanal: 'Kamera gry', sciana: 'Ściana kanału', okna: 'Okna między pylonami', palac: 'Pałac', korona: 'Nawis miasta', niebo: 'Niebo pod nawisem', brama: 'Brama od strony kosmosu', wieza: 'Wieża z bliska', hologram: 'Strażniczka', plac: 'Projektor na placu' };

async function start() {
  const g = await uruchomGre(), st = g.stocznia.stan(), o = st.orbita, { F, u, kam, Core3D } = g.wnetrze;
  const [{ przelaczTryb, KAMERA_GRY }, { modulStoczni }, { Propaganda3D }, { utworzFilmy }, { SPOTY, FRAKCJE_PROPAGANDY }, { wczytajDzielnice21 }] = await Promise.all([
    import('/src/gra/kamera.js'), import('/src/gra/stocznia/modul.js'), import('/src/3d/propaganda/propaganda3D.js'), import('/src/gra/propaganda/filmy.js'), import('/src/data/propaganda.js'), import('/src/3d/ringStocznia/daneDzielnic21.js')]);
  const montaz = modulStoczni.uklad.droga.montaz, plan = rozwiniecie21(o), { domy, mapa } = await wczytajDzielnice21(); mapa.dispose(); let zajete = [];
  const odcinki = { dzien: odcinekKanalu(o, -.62), noc: odcinekKanalu(o, Math.PI), wysokie: wysokieMiasto(o, -.62), wysokieNoc: wysokieMiasto(o, Math.PI) };
  const wybor = { frakcja: 'terra_nova', spot: q.get('spot') || 'ramowka', widok: q.get('widok') || 'kanal', pora: q.get('pora') === 'noc' ? 'noc' : 'dzien' };
  const punkt = (s, bok = 0, z = 0) => punktOrbity21(st.srodekRingu, o, s, bok, z);
  const kanaly = () => [{ frakcja: wybor.frakcja }, { frakcja: wybor.frakcja, przesuniecie: 10 }, { frakcja: wybor.frakcja, przesuniecie: 23.2 }];
  const filmy = utworzFilmy('/'), prop = await new Propaganda3D({ core: Core3D, slonce: modulStoczni.obraz.U.slonce, filmy, kanaly: kanaly() }).dodajCiagi({ srodek: st.srodekRingu, orbita: o, dach: () => modulStoczni.obraz.tunel?.visible !== false, uklad: new UkladCiagow({ orbita: o, plan, montaz, domy }) }).wczytaj('/assets/propaganda/');
  const rozmiar = () => { prop.wysokoscOkna = innerHeight; }; rozmiar(); addEventListener('resize', rozmiar);
  // wieże i projektory stają między pałacami: najbliższe miejsce co najmniej 1700 m od środka każdego z nich
  const palace = []; for (let j = 0; j < domy.length; j += 8) if (domy[j + 3] >= 270 && domy[j + 3] < 273) palace.push(domy[j] * plan.skala);
  const wolne = (s) => { const daleko = (x) => palace.every((q) => { const d = x - q, r = d - plan.okres * Math.round(d / plan.okres); return Math.abs(r) > 1700; }); for (let i = 0; i < 40; i++) { const x = s + (i & 1 ? -1 : 1) * ((i + 1) >> 1) * 200; if (daleko(x)) return x; } return s; };
  const miejsceS = (s) => wolne(odcinki[wybor.pora] + s) - odcinki[wybor.pora];
  const miejsce = ([, s, bok, obrot]) => { const p = punkt(odcinki[wybor.pora] + miejsceS(s), bok, GRUNT); return { x: p.x, y: p.y, z: p.z, kurs: p.kurs + obrot * Math.PI / 180 }; };
  const nosniki = USTAWIENIE.map((w) => prop.dodajNosnik({ rodzaj: w[0], kanal: w[0] === 'wieza' ? w[4] : 0, hologram: w[0] === 'projektor' ? w[4] : null, ...miejsce(w) }));
  function zwolnijMiejsca() {
    for (const id of zajete) montaz.ustaw(id, true); zajete = [];
    for (const [rodzaj, s, bok] of USTAWIENIE) zajete.push(...dzialkiPodNosnikiem(domy, plan, montaz, odcinki[wybor.pora] + miejsceS(s), bok, rodzaj === 'wieza' ? 390 : 330, rodzaj === 'wieza' ? 560 : 700));
    zajete = [...new Set(zajete)]; for (const id of zajete) montaz.ustaw(id, false);
  }
  zwolnijMiejsca(); await prop.start().gotowe; filmy.gotowe('flota-tn');

  async function lec(s, bok = 0, z = 0) {
    const p = punkt(s, bok, z);
    przelaczTryb(kam, 'zablokowana'); kam.powrotT = -1; kam.zoom = kam.zoomCel = kam.viewH / KAMERA_GRY.kadrStartu;
    if (kam.ring) { kam.ring.podglad = false; kam.ring.start = p; }
    await F.ustawGracza(p.x - u.X, p.y - u.Y, p.z, p.kurs); demo.pozycja = p; return p;
  }
  /** Kamera na nośnik: `wys` — wysokość kadru [m], `od` — kąt patrzenia względem przodu nośnika [°], `kat` — od pionu. */
  function patrzNa(n, z, wys, od, kat) {
    const p = demo.pozycja, k = n.kurs + Math.PI / 2 + od * Math.PI / 180, fx = -Math.cos(k), fy = -Math.sin(k);
    przelaczTryb(kam, 'wolna'); if (kam.ring) kam.ring.podglad = true;
    kam.az = kam.azCel = Math.atan2(-fx, fy) * 180 / Math.PI; kam.kat = kam.katCel = kat; kam.zoom = kam.zoomCel = kam.viewH / wys;
    for (const v of [kam.przes, kam.przesCel, kam.ofs]) if (v) { v[0] = n.x - p.x; v[1] = n.y - p.y; v[2] = n.z + z - p.z; }
  }
  /** Kamera z dowolnego punktu: [metry od początku odcinka, w bok od osi, wysokość] oka i celu; okręt staje w `s` oka. */
  async function oko(pora, [s, bok, z], [s1, bok1, z1], okret = null) {
    const s0 = odcinki[pora]; await lec(s0 + (okret ?? s), 0, 0);
    const a = punkt(s0 + s, bok, z), b = punkt(s0 + s1, bok1, z1), p = demo.pozycja, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, h = Math.hypot(dx, dy), d = Math.hypot(h, dz);
    przelaczTryb(kam, 'wolna'); if (kam.ring) kam.ring.podglad = true;
    kam.az = kam.azCel = Math.atan2(-dx, dy) * 180 / Math.PI; kam.kat = kam.katCel = Math.atan2(h, -dz) * 180 / Math.PI; kam.zoom = kam.zoomCel = kam.viewH / (2 * d * Math.tan(25 * Math.PI / 180));
    for (const v of [kam.przes, kam.przesCel, kam.ofs]) if (v) { v[0] = b.x - p.x; v[1] = b.y - p.y; v[2] = b.z - p.z; }
  }
  async function widok(w = wybor.widok) {
    wybor.widok = w; const p = wybor.pora, s0 = odcinki[p];
    if (w === 'kanal') return lec(s0 + (+q.get('s') || 0));
    if (w === 'sciana') return oko(p, [900, 350, -250], [3100, -1300, -800], 5200); if (w === 'okna') { let nr = Math.floor(s0 / o.krok); while (!wGrupie(o, nr, [20, 6]) || wGrupie(o, nr - 1, [20, 6])) nr++; const i = nr * o.krok - s0; return oko(p, [i + 900, 700, -760], [i + 3000, -1260, -1230], i - 3500); }
    if (w === 'palac') { const x = najblizszyPalac(s0 + 12000) - s0; return oko(p, [x - 1500, -900, 620], [x + 150, -2750, -260], x - 6500); }
    if (w === 'korona') return oko(p === 'noc' ? 'wysokieNoc' : 'wysokie', [-2500, -3800, 4600], [1300, -10300, 8450], -9000);
    if (w === 'niebo') return oko(p === 'noc' ? 'wysokieNoc' : 'wysokie', [-2600, -8200, 5700], [900, -11700, 8250], -9000);
    if (w === 'brama') { const g = lukBramy21(o, najblizszaBrama21(o, s0)) - s0; return oko(p, [g - 1500, 20500, 1300], [g, 12900, 760], g - 9000); }
    await lec(s0 + miejsceS(w === 'wieza' || w === 'tyl' ? 2500 : 6400) - 1700);
    if (w === 'wieza') patrzNa(nosniki[0], 655, 1480, 16, 86); else if (w === 'tyl') patrzNa(nosniki[0], 520, 1500, 152, 78);
    else if (w === 'hologram') patrzNa(nosniki[1], 640, 1300, 40, 86); else patrzNa(nosniki[1], 90, 520, 60, 68);
  }
  /** Pałac Arkadii najbliżej miejsca `s` [m wzdłuż ringu]. */
  function najblizszyPalac(s) { let naj = s, d0 = 1e9; for (let k = Math.round(s / plan.okres) - 1; k <= Math.round(s / plan.okres) + 1; k++) for (let j = 0; j < domy.length; j += 8) if (domy[j + 3] === (+q.get('palac') || 270)) { const x = k * plan.okres + domy[j] * plan.skala; if (Math.abs(x - s) < d0) { d0 = Math.abs(x - s); naj = x; } } return naj; }
  function pora(p) { wybor.pora = p; nosniki.forEach((n, i) => prop.przestaw(n, miejsce(USTAWIENIE[i]))); zwolnijMiejsca(); prop.odslonHologram(); return widok(); }
  function frakcja(f) { wybor.frakcja = f; kanaly().forEach((k, i) => prop.ustawKanal(i, f)); prop.ustawFrakcjeHologramu(f); prop.ustawFrakcjeCiagow(f); wybor.spot = 'ramowka'; rysujPanel(); }
  function spot(id) {
    wybor.spot = id; const r = { alarm: 'alarm', zwyciestwo: 'zwyciestwo', powitanie: 'powitanie' }[id];
    prop.reakcja(null); if (r) return prop.reakcja({ typ: r, czas: 0, okret: 'ATLAS' });
    kanaly().forEach((k, i) => prop.ustawKanal(i, wybor.frakcja, id === 'ramowka' ? null : [id]));
  }

  // PANEL dema (na własnym elemencie, poza panelem gry F2)
  const styl = document.createElement('style'); styl.textContent = `#prop-panel{position:fixed;left:14px;top:14px;z-index:60;width:236px;padding:12px 14px 13px;background:#0b1018e6;border:1px solid #b0c8d826;border-radius:7px;font:13px/1.35 "Segoe UI",system-ui,sans-serif;color:#dde4ea}
    #prop-panel h1{margin:0 0 8px;font-size:14px;font-weight:600}#prop-panel label{display:block;margin:9px 0 4px;color:#8b9aa5;font-size:12px}#prop-panel div{display:flex;flex-wrap:wrap;gap:5px}
    #prop-panel button{flex:1 1 auto;padding:5px 9px;background:#ffffff0a;border:1px solid #b0c8d826;border-radius:5px;color:#c7d2db;font:inherit;font-size:12px;cursor:pointer}#prop-panel button:hover{border-color:#b0c8d870}#prop-panel button.w{border-color:#ffb070;color:#fff}
    #prop-panel p{margin:10px 0 0;color:#8b9aa5;font-size:12px}`; document.head.append(styl);
  const panel = document.createElement('section'); panel.id = 'prop-panel'; document.body.append(panel);
  const NAZWY = { ramowka: 'Ramówka', straz: 'Strzeże', razem: 'Ponad chmurami', pamiec: 'Pamiętamy Ziemię', praca: 'Twoja praca', stella: 'Stella Nova', 'mars-stal': 'Stal nie czeka', dom: 'Dom nad planetą', flota: 'Film: flota', alarm: 'Alarm', zwyciestwo: 'Zwycięstwo', powitanie: 'Powitanie Atlasa', 'mars-kleka': 'Nie klęka' };
  function rysujPanel() {
    panel.innerHTML = '<h1>Propaganda na ringu</h1>'; const grupa = (tytul, opcje, stan, klik) => {
      const l = document.createElement('label'), d = document.createElement('div'); l.textContent = tytul;
      for (const [id, n] of opcje) { const b = document.createElement('button'); b.textContent = n; b.tabIndex = -1; b.className = id === stan ? 'w' : ''; b.onclick = async () => { await klik(id); rysujPanel(); }; d.append(b); } panel.append(l, d);
    };
    const f = FRAKCJE_PROPAGANDY[wybor.frakcja];
    grupa('Frakcja', Object.entries(FRAKCJE_PROPAGANDY).map(([id, x]) => [id, x.nazwa]), wybor.frakcja, frakcja);
    grupa('Co leci', ['ramowka', ...f.ramowka, ...new Set(Object.keys(f.reakcje))].map((id) => [id, NAZWY[id] || id]), wybor.spot, spot);
    grupa('Widok', Object.entries(WIDOKI), wybor.widok, widok); grupa('Pora', [['dzien', 'Dzień'], ['noc', 'Noc']], wybor.pora, pora);
    const p = document.createElement('p'); p.textContent = 'W leci naprzód, Alt uwalnia kamerę, H pokazuje kokpit.'; panel.append(p);
  }
  if (q.get('panel') === '0') panel.style.display = 'none';
  const demo = window.__propaganda = { g, st, odcinki, prop, nosniki, wybor, punkt, lec, patrzNa, oko, widok, pora, frakcja, spot, gotowe: false, SPOTY,
    get modul() { return { stan: { ...prop.stan, spoty: prop.nadawca.kanaly.map((k) => `${k.spot} ${k.czas.toFixed(1)}`) } }; },
    /** Narzędzia: zatrzymuje kanał 0 na wybranym spocie i sekundzie. */
    kadr(id, t) { spot(id); prop.nadawca.kanaly[0].start = prop.teraz - t; } };
  rysujPanel(); await widok(); if (wybor.spot !== 'ramowka') spot(wybor.spot);
  demo.gotowe = true;
}
start().catch((e) => { console.error(e); (window.__propaganda ??= {}).blad = String(e?.stack || e); });
