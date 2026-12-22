// Demo propagandy Terra Novy na prawdziwym ringu Planety 21: ta sama gra, kamera, Słońce, miasto i Atlas co w `gra.html`.
import { zgiecie21, rozwiniecie21, wPorcie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { najblizszaBrama21, lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';

const q = new URLSearchParams(location.search);
const TAU = Math.PI * 2;

/** Powłoka gry: elementy i style z gra.html, parametry startu nad Planetą 21, potem start gry. */
async function uruchomGre() {
  for (const [k, v] of [['planeta21', 'ring'], ['podejscieC', 'MAGISTRALA'], ['kadrRingu', 'auto']]) if (!q.has(k)) q.set(k, v);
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
  for (let i = 0; i < 900; i++) {
    const s = cel + (i & 1 ? -1 : 1) * ((i + 1) >> 1) * orbita.krok * 4;
    const g = lukBramy21(orbita, najblizszaBrama21(orbita, s + 9000));
    const wolne = [-6000, 0, 6000, 12000, 18000, 24000].every((d) => !wPorcie21(orbita, s + d, 0) && zgiecie21(u, s + d) < .02);
    if (wolne && Math.abs(g - s - 9000) > 16000) return s;
  }
  return cel;
}

/** Rozstawienie wzdłuż odcinka: [rodzaj, metry od początku, w bok od osi kanału (minus = miasto), obrót od kierunku lotu °, kanał]. */
const USTAWIENIE = [
  ['wieza', 2500, -2900, 60, 0], ['projektor', 5600, -2950, 0, 0], ['wieza', 9600, -2900, 60, 1], ['wieza', 17400, -2900, 60, 2]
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
const WIDOKI = { kanal: 'Kamera gry', wieza: 'Wieża z bliska', tyl: 'Wieża od tyłu', hologram: 'Hologram', plac: 'Projektor na placu' };

async function start() {
  const g = await uruchomGre(), st = g.stocznia.stan(), o = st.orbita, { F, u, kam, Core3D } = g.wnetrze;
  const [{ przelaczTryb, KAMERA_GRY }, { modulStoczni }, { Propaganda3D }, { utworzFilmy }, { SPOTY, FRAKCJE_PROPAGANDY }, { wczytajDzielnice21 }] = await Promise.all([
    import('/src/gra/kamera.js'), import('/src/gra/stocznia/modul.js'), import('/src/3d/propaganda/propaganda3D.js'), import('/src/gra/propaganda/filmy.js'), import('/src/data/propaganda.js'), import('/src/3d/ringStocznia/daneDzielnic21.js')]);
  const montaz = modulStoczni.uklad.droga.montaz, plan = rozwiniecie21(o), { domy, mapa } = await wczytajDzielnice21(); mapa.dispose(); let zajete = [];
  const odcinki = { dzien: odcinekKanalu(o, -.62), noc: odcinekKanalu(o, Math.PI) };
  const wybor = { frakcja: 'terra_nova', spot: q.get('spot') || 'ramowka', widok: q.get('widok') || 'kanal', pora: q.get('pora') === 'noc' ? 'noc' : 'dzien' };
  const punkt = (s, bok = 0, z = 0) => punktOrbity21(st.srodekRingu, o, s, bok, z);
  const kanaly = () => [{ frakcja: wybor.frakcja }, { frakcja: wybor.frakcja, przesuniecie: 10 }, { frakcja: wybor.frakcja, przesuniecie: 23.2 }];
  const filmy = utworzFilmy('/'), prop = await new Propaganda3D({ core: Core3D, slonce: modulStoczni.obraz.U.slonce, filmy, kanaly: kanaly() }).wczytaj('/assets/propaganda/');
  const rozmiar = () => { prop.wysokoscOkna = innerHeight; }; rozmiar(); addEventListener('resize', rozmiar);
  const miejsce = ([, s, bok, obrot]) => { const p = punkt(odcinki[wybor.pora] + s, bok, GRUNT); return { x: p.x, y: p.y, z: p.z, kurs: p.kurs + obrot * Math.PI / 180 }; };
  const nosniki = USTAWIENIE.map((w) => prop.dodajNosnik({ rodzaj: w[0], kanal: w[4], hologram: w[0] === 'projektor' ? 'flagowiec' : null, ...miejsce(w) }));
  function zwolnijMiejsca() {
    for (const id of zajete) montaz.ustaw(id, true); zajete = [];
    for (const [rodzaj, s, bok] of USTAWIENIE) zajete.push(...dzialkiPodNosnikiem(domy, plan, montaz, odcinki[wybor.pora] + s, bok, rodzaj === 'wieza' ? 390 : 330, rodzaj === 'wieza' ? 560 : 700));
    zajete = [...new Set(zajete)]; for (const id of zajete) montaz.ustaw(id, false);
  }
  zwolnijMiejsca(); await prop.start(); filmy.gotowe('flota-tn');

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
  async function widok(w = wybor.widok) {
    wybor.widok = w; const s0 = odcinki[wybor.pora];
    if (w === 'kanal') return lec(s0 + (+q.get('s') || 0));
    await lec(s0 + (w === 'wieza' || w === 'tyl' ? 900 : 3900));
    if (w === 'wieza') patrzNa(nosniki[0], 600, 1300, 16, 86); else if (w === 'tyl') patrzNa(nosniki[0], 520, 1500, 152, 78);
    else if (w === 'hologram') patrzNa(nosniki[1], 500, 1500, 58, 84); else patrzNa(nosniki[1], 90, 520, 60, 68);
  }
  function pora(p) { wybor.pora = p; nosniki.forEach((n, i) => prop.przestaw(n, miejsce(USTAWIENIE[i]))); zwolnijMiejsca(); prop.odslonHologram(); return widok(); }
  function frakcja(f) { wybor.frakcja = f; kanaly().forEach((k, i) => prop.ustawKanal(i, f)); prop.ustawFrakcjeHologramu(f); wybor.spot = 'ramowka'; rysujPanel(); }
  function spot(id) {
    wybor.spot = id; const r = { alarm: 'alarm', zwyciestwo: 'zwyciestwo', powitanie: 'powitanie' }[id];
    prop.reakcja(null); if (r) return prop.reakcja({ typ: r, czas: 0, okret: 'ATLAS' });
    kanaly().forEach((k, i) => prop.ustawKanal(i, wybor.frakcja, id === 'ramowka' ? null : [id]));
  }

  // PANEL dema (na własnym elemencie, poza panelem gry F2)
  const styl = document.createElement('style'); styl.textContent = `#prop-panel{position:fixed;right:14px;top:14px;z-index:60;width:236px;padding:12px 14px 13px;background:#0b1018e6;border:1px solid #b0c8d826;border-radius:7px;font:13px/1.35 "Segoe UI",system-ui,sans-serif;color:#dde4ea}
    #prop-panel h1{margin:0 0 8px;font-size:14px;font-weight:600}#prop-panel label{display:block;margin:9px 0 4px;color:#8b9aa5;font-size:12px}#prop-panel div{display:flex;flex-wrap:wrap;gap:5px}
    #prop-panel button{flex:1 1 auto;padding:5px 9px;background:#ffffff0a;border:1px solid #b0c8d826;border-radius:5px;color:#c7d2db;font:inherit;font-size:12px;cursor:pointer}#prop-panel button:hover{border-color:#b0c8d870}#prop-panel button.w{border-color:#ffb070;color:#fff}
    #prop-panel p{margin:10px 0 0;color:#8b9aa5;font-size:12px}`; document.head.append(styl);
  const panel = document.createElement('section'); panel.id = 'prop-panel'; document.body.append(panel);
  const NAZWY = { ramowka: 'Ramówka', straz: 'Strzeże', dom: 'Dom nad planetą', flota: 'Film: flota', alarm: 'Alarm', zwyciestwo: 'Zwycięstwo', powitanie: 'Powitanie Atlasa', 'mars-kleka': 'Nie klęka' };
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
  const demo = window.__propaganda = { g, st, odcinki, prop, nosniki, wybor, punkt, lec, patrzNa, widok, pora, frakcja, spot, gotowe: false, SPOTY,
    get modul() { return { stan: { ...prop.stan, spoty: prop.nadawca.kanaly.map((k) => `${k.spot} ${k.czas.toFixed(1)}`) } }; },
    /** Narzędzia: zatrzymuje kanał 0 na wybranym spocie i sekundzie. */
    kadr(id, t) { spot(id); prop.nadawca.kanaly[0].start = prop.teraz - t; } };
  rysujPanel(); await widok(); if (wybor.spot !== 'ramowka') spot(wybor.spot);
  demo.gotowe = true;
}
start().catch((e) => { console.error(e); (window.__propaganda ??= {}).blad = String(e?.stack || e); });
