// ============================================================
// NOWA GRA — ŚWIAT INTERFEJSU: lustro fizyki → ENCJE INTERFEJSU (moduł czysty: bez three, DOM i okna).
//
// Kokpit, radar, skaner, znaczniki i czujniki ze `src/ui` / `src/game` czytają encje w kształcie starej gry
// (kontrakt audytu `docs/nowa-gra/AUDYT-interfejs-skaner-2026-12-13.md` § 2.1): pozycja w UKŁADZIE GRY (x w prawo,
// y w dół), WYSOKOŚĆ z (nowe — scena / fizyka, ta sama liczba), prędkość, kąt, promień, klasa, strona, stan, kadłub,
// profil czujników. Ten moduł robi je z odczytu lustra fizyki (`daneOkretu` — tylko czyta pola, które niesie migawka)
// i trzyma je TRWALE (jeden obiekt na okręt i na skupisko części — radar, skan i namiar trzymają referencje).
// TOŻSAMOŚĆ: encja należy do OKRĘTU LUSTRA (obiekt `fiz.okrety[i]`), nie do miejsca na liście — okręty dochodzą i znikają
// w biegu (krok 3: dodaj / usuń), reset buduje nowe obiekty okrętów. Okręt, którego nie ma w odczycie, → jego encja
// `dead = true` (namiar spada, ślady radaru gasną, wyniki skanu znikają) i nigdy nie wraca; nowy okręt → nowa encja.
//
// Strony okrętów z RDZENIA (krok 5: pole `strona` okrętu lustra z migawki — `stronaInterfejsu`: piraci → wróg, TN →
// sojusznik); bez niego — tabela `STRONA_MODELU`.
// Części okrętu (ciała odcięte od głównego) migawka niesie tylko jako znacznik węzła (`czescWezla`), bez numeru ciała:
// skupiska węzłów odciętych w siatce `CZESCI.komorka` → jeden wpis „części” (wrak na radarze) na skupisko. Wpisy części
// są przypięte do okrętu i do miejsca: nowe skupisko bierze wpis najbliższego skupiska z poprzedniego przeliczenia
// (ślad radaru nie skacze), klucz `<model>:czesc-<n>` jest stały dla wpisu.
// ============================================================
import { fizykaNaGre, yawZMacierzy } from '../uklad.js';
import { SHIP_SENSOR_PROFILES } from '../../data/ships.js';

/** Strona modelu — gdy lustro nie niesie strony z rdzenia. 'gracz' | 'wrog' | 'neutralny' | 'sojusznik'. */
export const STRONA_MODELU = Object.freeze({ bellator: 'wrog', 'iron-skull': 'wrog', frachtowiec: 'neutralny', hasta: 'sojusznik', custos: 'sojusznik' });
/** Strona rdzenia (krok 5: 'gracz' | 'tn' | 'piraci' | 'neutralny') → strona interfejsu; bez — strona modelu. */
const STRONA_Z_RDZENIA = Object.freeze({ gracz: 'gracz', tn: 'sojusznik', piraci: 'wrog', neutralny: 'neutralny' });
export function stronaInterfejsu(stronaRdzenia, klucz) {
  return STRONA_Z_RDZENIA[stronaRdzenia] || STRONA_MODELU[klucz] || 'neutralny';
}
/** Typ starej gry (klasa radaru, wzrok, sygnatura) z klasy rejestru modeli. */
const TYP_KLASY = Object.freeze({ 'superkapitał': 'supercapital', 'kapitał': 'supercapital', pancernik: 'battleship', niszczyciel: 'destroyer', fregata: 'frigate', frachtowiec: 'freighter-large', jacht: 'freighter-large' });
/** Profil czujników z tabeli gry (`SHIP_SENSOR_PROFILES`) — gracz (Atlas) i klasy kukieł. */
const CZUJNIKI_KLASY = Object.freeze({ 'superkapitał': 'atlas_combat', 'kapitał': 'atlas_combat', pancernik: 'battleship_combat', niszczyciel: 'destroyer_combat', fregata: 'frigate_combat', frachtowiec: 'frigate_combat', jacht: 'frigate_combat' });
/** Skupiska części okrętów: komórka siatki [j.], najwięcej skupisk na okręt, najmniej węzłów skupiska, zasięg dopasowania
 * skupiska do wpisu z poprzedniego przeliczenia [j.]. */
export const CZESCI = Object.freeze({ komorka: 220, maksNaOkret: 8, minWezlow: 3, dopasuj: 1500 });

function nowaEncja(id) {
  return {
    id, klucz: '', nazwa: '', name: '', klasa: '', type: '', shipFrame: '', strona: 'neutralny',
    // pozycja i ruch w układzie GRY (y w dół) + wysokość z (scena) i wysokość nad płaszczyzną startu (wys)
    x: 0, y: 0, z: 0, wys: 0, pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, vx: 0, vy: 0, vz: 0, angle: 0, kurs: 0,
    radius: 100, dlugosc: 200, szerokosc: 100,
    friendly: false, isPirate: false, wrogi: false, playerOwned: false, isCapitalShip: true, isWreck: false, dead: false,
    // Kadłub w procentach. Liczniki części i niezerwanych belek zostają osobno dla skanu i narzędzi.
    hp: 100, maxHp: 100, hull: { val: 100, max: 100 }, belki: 0, belkiMax: 0, plyty: 0, plytyMax: 0, czesci: 1, dzialajacy: true, wrakPowod: null,
    // wnętrzności (rdzeń `wnetrznosci/`, migawka `ok.wnStan`): rdzeń (ułamek), silniki żywe / wszystkie (−1 — brak danych)
    rdzen: 1, rdzenZniszczony: false, silnikiZywe: -1, silniki: -1, zniszczony: false,
    // tarcza (rdzeń `tarcze/`, lustro `ok.tarcza`): HP / max (max 0 — okręt bez tarczy), stan pola, pole blokuje
    tarcza: 0, tarczaMax: 0, tarczaStan: 0, tarczaBlokuje: false,
    sensors: null, czesc: false, okret: null, wysokosc3D: true,
    // stan interfejsu (pola starej gry czytane przez moduły HUD): świadomość czujników, numer śladu
    _sensorAwareness: 0, _sensorDist: Infinity
  };
}

/**
 * Odczyt jednego okrętu z lustra → `out` (obiekt trwały). `ok` — okręt lustra (`fiz.okrety[i]`), `ob` — jego obraz
 * (`okr3d.obrazy[i]`, rama w chwili obrazu; może być null — wtedy rama kroku), `gracz` — czy to okręt gracza.
 * Czyta tylko pola niesione migawką (rama, ciało główne, zerwane belki, stan płyt, części).
 */
export function daneOkretu(ok, ob, gracz, out = {}) {
  const b0 = ok.model.bodies[0], rm = ok.model.ramaM;
  const rama = ob && ob.rama && ob.okret === ok ? ob.rama : null;
  out.ok = ok;
  out.id = ok.id ?? null;
  out.klucz = ok.d.klucz;
  out.nazwa = ok.d.nazwa || ok.d.klucz;
  out.gracz = !!gracz;
  out.px = rama ? rama.pos[0] : b0.pos.x; out.py = rama ? rama.pos[1] : b0.pos.y; out.pz = rama ? rama.pos[2] : b0.pos.z;
  out.yaw = yawZMacierzy(rama ? rama.R : rm.R);
  out.vx = b0.vel.x; out.vy = b0.vel.y; out.vz = b0.vel.z;
  const ob2 = ok.d.obrys;
  out.dlugosc = ob2 ? ob2.x1 - ob2.x0 : 2 * (ok.d.promien || 100);
  out.szerokosc = ob2 ? ob2.y1 - ob2.y0 : 2 * (ok.d.promien || 100);
  out.promien = ok.d.promien || Math.max(out.dlugosc, out.szerokosc) / 2;
  out.belki = ok.sz ? ok.sz.a.length : 0;
  out.belkiZerwane = ok.zerwLicz || 0;
  const st = ok.stan;
  out.plyty = st ? st.n : 0;
  out.plytyOderwane = st && st.licz ? st.licz.oderwane || 0 : 0;
  // tarcza: HP tylko, gdy pole istnieje (przełącznik „Tarcze”, okręt nie jest wrakiem — `T.wl` z migawki) i nie jest
  // wyłączone / gaszone; inaczej 0 (rdzeń ładuje HP także bez pola — pasek nie może pokazywać pełnej tarczy, której nie ma)
  const T = ok.tarcza, jest = !!(T && T.wl !== false && T.stan !== 0 && T.stan !== 4);
  out.tarcza = jest ? T.val : 0; out.tarczaMax = T ? T.max : 0; out.tarczaStan = T ? T.stan : 0;
  out.tarczaBlokuje = !!(jest && typeof T.blokuje === 'function' && T.blokuje());
  out.czesci = ok.zdalne?.czesci ?? 1;
  out.dzialajacy = gracz ? true : ok.dzialajacy !== false;
  out.wrakPowod = ok.wrakPowod || null;
  const wn = ok.wnStan;
  out.kadlub = wn?.kadlub ?? null;
  out.rdzenZniszczony = !!wn?.rdzenZniszczony;
  out.rdzen = wn ? wn.rdzen : 1; out.silnikiZywe = wn ? wn.silnikiZywe : -1; out.silniki = wn ? wn.silniki : -1; out.zniszczony = !!ok.zniszczony;
  out.strona = ok.strona || null;       // strona z rdzenia (krok 5 — `src/okrety-szkielet/ai/strony.js`, migawka)
  out.X = ok.X || null; out.czescWezla = ok.czescWezla || null; out.n = ok.sz ? ok.sz.n : 0;
  return out;
}

/** Świat interfejsu: gracz, okręty innych (npcs dla modułów HUD), części (wraki), mapa encji. */
export function utworzSwiatInterfejsu() {
  return { gracz: null, npcs: [], maszyny: [], czesci: [], wszystkie: [], _mapa: new Map(), _okrety: [], _poprz: [], _siatka: new Map(), zPlaszczyzny: 0, numer: 0, _nast: 0 };
}

const _g = [0, 0];

function zapiszEncje(e, d, u, zPl, strona) {
  fizykaNaGre(u, d.px, d.py, _g);
  e.klucz = d.klucz; e.nazwa = e.name = d.nazwa; e.okret = d.klucz;
  e.shipPower = d.ok?.shipPower; e.engineIgn = d.ok?.engineIgn;
  e.x = e.pos.x = _g[0]; e.y = e.pos.y = _g[1]; e.z = d.pz; e.wys = d.pz - zPl;
  e.vx = e.vel.x = d.vx; e.vy = e.vel.y = -d.vy; e.vz = d.vz;
  e.angle = -d.yaw; e.kurs = d.yaw;
  e.dlugosc = d.dlugosc; e.szerokosc = d.szerokosc; e.radius = d.promien;
  e.belkiMax = d.belki; e.belki = Math.max(0, d.belki - d.belkiZerwane);
  e.plytyMax = d.plyty; e.plyty = Math.max(0, d.plyty - d.plytyOderwane);
  // Bez modułu wnętrzności zostaje odczyt płyt. Zero na pasku jest zarezerwowane dla wraku.
  const kadlub = d.kadlub ?? (e.plyty / Math.max(1, e.plytyMax));
  e.hp = e.hull.val = d.zniszczony || !d.dzialajacy ? 0 : Math.max(1, 100 * kadlub);
  e.rdzenZniszczony = d.rdzenZniszczony;
  e.tarcza = d.tarcza || 0; e.tarczaMax = d.tarczaMax || 0; e.tarczaStan = d.tarczaStan || 0; e.tarczaBlokuje = !!d.tarczaBlokuje;
  e.czesci = d.czesci; e.dzialajacy = d.dzialajacy; e.wrakPowod = d.wrakPowod;
  e.isWreck = !d.dzialajacy; e.dead = false;
  e.rdzen = d.rdzen ?? 1; e.silnikiZywe = d.silnikiZywe ?? -1; e.silniki = d.silniki ?? -1; e.zniszczony = !!d.zniszczony;
  e.strona = strona;
  e.friendly = strona === 'gracz' || strona === 'sojusznik';
  // pirat = okręt piracki (model), nie każdy wróg: wrogi Bellator ma znacznik WRÓG ze strony, nie flagę pirata
  e.isPirate = d.klucz === 'iron-skull';
  e.wrogi = strona === 'wrog';
  e.playerOwned = strona === 'gracz';
  e.isCapitalShip = true;
}

/**
 * Maszyny innych modułów (myśliwce — `ctx.encjeDodatkowe`, kształt encji maszyny) → OSOBNA lista `sw.maszyny`: radar
 * (`odswiezEnv` składa ją z okrętami) i kwadraty IFF; `sw.npcs` zostaje listą okrętów — namiar T / Tab, skan X i czujniki.
 */
export function ustawMaszyny(sw, lista) { sw.maszyny = lista || BRAK_MASZYN; return sw; }
const BRAK_MASZYN = Object.freeze([]);

/**
 * Odświeżenie świata interfejsu z odczytów okrętów (`daneOkretu`). we = { u (układ), dane: [odczyty], zPlaszczyzny,
 * klasy: { klucz → klasa rejestru }, czesci: false — bez przeliczenia skupisk części }. Bez alokacji w stanie ustalonym
 * poza przeliczeniem części (~10 Hz).
 */
export function odswiezSwiat(sw, we) {
  const { u, dane } = we;
  sw.zPlaszczyzny = we.zPlaszczyzny || 0;
  const nr = ++sw.numer;
  const zCzesciami = we.czesci !== false;
  sw.npcs.length = 0;
  sw.wszystkie.length = 0;
  sw.gracz = null;
  // lista okrętów poprzedniego odświeżenia (wymiana tablic — bez alokacji)
  const poprz = sw._okrety; sw._okrety = sw._poprz; sw._poprz = poprz;
  const akt = sw._okrety; akt.length = 0;
  for (let i = 0; i < dane.length; i++) {
    const d = dane[i];
    const klucz = d.ok || d;
    let e = sw._mapa.get(klucz);
    if (!e) {
      e = nowaEncja(`okret-${d.id != null ? d.id : `n${++sw._nast}`}`);
      e._ok = klucz; e._czesci = [];
      sw._mapa.set(klucz, e);
    }
    e._widziany = nr;
    akt.push(e);
    const strona = d.gracz ? 'gracz' : stronaInterfejsu(d.strona, d.klucz);
    zapiszEncje(e, d, u, sw.zPlaszczyzny, strona);
    const klasa = we.klasy?.[d.klucz] || '';
    e.klasa = klasa;
    e.type = e.shipFrame = TYP_KLASY[klasa] || 'battleship';
    if (!e.sensors) { const prof = SHIP_SENSOR_PROFILES[CZUJNIKI_KLASY[klasa] || 'battleship_combat']; e.sensors = { ...prof }; }
    if (d.gracz) sw.gracz = e; else sw.npcs.push(e);
    sw.wszystkie.push(e);
    if (zCzesciami) skupiskaCzesci(e, d, u, sw);
  }
  // okręty, których już nie ma (usunięte w biegu, stare obiekty po resecie): encja i jej części martwe, poza mapą
  for (let i = 0; i < poprz.length; i++) {
    const e = poprz[i];
    if (e._widziany === nr) continue;
    e.dead = true;
    for (let k = 0; k < e._czesci.length; k++) e._czesci[k].dead = true;
    sw._mapa.delete(e._ok);
  }
  poprz.length = 0;
  // pozy okrętów co klatkę obrazu, skupiska części rzadziej (`we.czesci === false` — lista części bez zmian)
  if (!zCzesciami) {
    // części okrętów usuniętych znikają od razu
    let w = 0;
    for (let i = 0; i < sw.czesci.length; i++) if (!sw.czesci[i].dead) sw.czesci[w++] = sw.czesci[i];
    sw.czesci.length = w;
    return sw;
  }
  sw.czesci.length = 0;
  for (let i = 0; i < akt.length; i++) {
    const L = akt[i]._czesci;
    for (let k = 0; k < L.length; k++) if (!L[k].dead) sw.czesci.push(L[k]);
  }
  return sw;
}

/**
 * Skupiska węzłów odciętych części okrętu `d` → wpisy wraku „części” okrętu `wl` (`wl._czesci`, trwałe). Przypisanie
 * stałe: każde nowe skupisko bierze najbliższy wolny wpis (środek z poprzedniego przeliczenia, do `CZESCI.dopasuj` j.),
 * reszta — wolne wpisy, potem nowe; wpisy bez skupiska → `dead`.
 */
function skupiskaCzesci(wl, d, u, sw) {
  const L = wl._czesci;
  for (let k = 0; k < L.length; k++) L[k]._wolny = true;
  if (!(d.czesci > 1) || !d.X || !d.czescWezla) { for (let k = 0; k < L.length; k++) L[k].dead = true; return; }
  const kom = CZESCI.komorka, siatka = sw._siatka;
  siatka.clear();
  const X = d.X, cz = d.czescWezla, N = Math.min(d.n, cz.length);
  let ix0 = NaN, iy0 = 0, iz0 = 0;
  for (let k = 0; k < N; k++) {
    if (cz[k] !== 1) continue;
    const x = X[k * 3], y = X[k * 3 + 1], z = X[k * 3 + 2], ix = Math.floor(x / kom), iy = Math.floor(y / kom), iz = Math.floor(z / kom);
    // numer komórki względem pierwszej: jednoznaczny do 4096 komórek w każdą stronę
    if (ix0 !== ix0) { ix0 = ix; iy0 = iy; iz0 = iz; }
    const key = ((ix - ix0 + 4096) * 8192 + (iy - iy0 + 4096)) * 8192 + (iz - iz0 + 4096);
    let c = siatka.get(key);
    if (!c) { c = { n: 0, x: 0, y: 0, z: 0, ix, iy, iz, grupa: -1 }; siatka.set(key, c); }
    c.n++; c.x += x; c.y += y; c.z += z;
  }
  // łączenie komórek sąsiednich (26-sąsiedztwo) w skupiska — mało komórek (rzadki szkielet), liczone ~10 Hz
  const komorki = [...siatka.values()];
  let grupy = 0;
  for (const c of komorki) {
    if (c.grupa >= 0) continue;
    c.grupa = grupy;
    const stos = [c];
    while (stos.length) {
      const a = stos.pop();
      for (const b of komorki) {
        if (b.grupa >= 0) continue;
        if (Math.abs(a.ix - b.ix) <= 1 && Math.abs(a.iy - b.iy) <= 1 && Math.abs(a.iz - b.iz) <= 1) { b.grupa = grupy; stos.push(b); }
      }
    }
    grupy++;
  }
  const sumy = [];
  for (let g = 0; g < grupy; g++) sumy.push({ n: 0, x: 0, y: 0, z: 0, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  for (const c of komorki) {
    const s = sumy[c.grupa];
    s.n += c.n; s.x += c.x; s.y += c.y; s.z += c.z;
    const cx = c.x / c.n, cy = c.y / c.n;
    if (cx < s.x0) s.x0 = cx; if (cx > s.x1) s.x1 = cx; if (cy < s.y0) s.y0 = cy; if (cy > s.y1) s.y1 = cy;
  }
  // największe skupiska (najwyżej `maksNaOkret`, każde ≥ `minWezlow`)
  sumy.sort((a, b) => b.n - a.n);
  const wybrane = [];
  for (let g = 0; g < sumy.length && wybrane.length < CZESCI.maksNaOkret; g++) if (sumy[g].n >= CZESCI.minWezlow) wybrane.push(sumy[g]);
  const d2max = CZESCI.dopasuj * CZESCI.dopasuj;
  for (const s of wybrane) {
    // środek skupiska w układzie fizyki
    const sx = s.x / s.n, sy = s.y / s.n, sz = s.z / s.n;
    let e = null, best = d2max;
    for (let k = 0; k < L.length; k++) {
      const c = L[k];
      if (!c._wolny || c.dead) continue;
      const dd = (c._fx - sx) ** 2 + (c._fy - sy) ** 2 + (c._fz - sz) ** 2;
      if (dd < best) { best = dd; e = c; }
    }
    if (!e) for (let k = 0; k < L.length && !e; k++) if (L[k]._wolny) e = L[k];
    if (!e) {
      e = nowaEncja(`${wl.id}:czesc-${L.length + 1}`);
      e.czesc = true; e.isCapitalShip = false; e.type = 'wreck'; e.sensors = null; e._nr = L.length + 1;
      L.push(e);
    }
    e._wolny = false;
    e._fx = sx; e._fy = sy; e._fz = sz;
    fizykaNaGre(u, sx, sy, _g);
    e.klucz = `${d.klucz}:czesc-${e._nr}`; e.okret = d.klucz; e.nazwa = e.name = `${d.nazwa} — część`;
    e.x = e.pos.x = _g[0]; e.y = e.pos.y = _g[1]; e.z = sz; e.wys = e.z - sw.zPlaszczyzny;
    e.vx = e.vel.x = 0; e.vy = e.vel.y = 0; e.vz = 0;
    const r = Math.max(30, 0.5 * Math.max(s.x1 - s.x0, s.y1 - s.y0) + CZESCI.komorka * 0.5);
    e.radius = r; e.dlugosc = e.szerokosc = 2 * r;
    e.isWreck = true; e.dead = false; e.strona = 'neutralny'; e.friendly = false; e.dzialajacy = false;
    e.hp = e.maxHp = 1;
  }
  // wpisy bez skupiska — martwe (wolne do ponownego użycia, gdy skupisko wróci)
  for (let k = 0; k < L.length; k++) if (L[k]._wolny) L[k].dead = true;
}

/** Wymiary kadłuba dla radaru (`env.hullMetrics`): długość i szerokość w j. świata. */
export function wymiaryKadluba(e, out = { worldW: 0, worldH: 0 }) {
  out.worldW = e?.dlugosc || 0;
  out.worldH = e?.szerokosc || 0;
  return out;
}

/** Odległość pozioma (płaszczyzna gry) i pełna 3D między encjami. */
export function odleglosc(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}
export function odleglosc3D(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - (a.z || 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Strona encji w barwach radaru (`aff`): 'hostile' | 'friendly' | 'neutral' | 'derelict'. */
export function afiliacja(e) {
  if (!e) return 'neutral';
  if (e.isWreck) return 'derelict';
  return e.strona === 'wrog' ? 'hostile' : (e.strona === 'gracz' || e.strona === 'sojusznik') ? 'friendly' : 'neutral';
}

/** Opis encji dla skanu i karty celu: { title, sub } (obiekt trwały). */
export function opisEncji(e, out = { title: '', sub: '' }) {
  out.title = e.nazwa || 'KONTAKT';
  if (e.czesc) { out.sub = 'CZĘŚĆ OKRĘTU'; return out; }
  const pk = e.belkiMax > 0 ? Math.round(100 * e.belki / e.belkiMax) : 0;
  out.sub = `${e.isWreck ? 'WRAK · ' : ''}SZKIELET ${pk}%`;
  return out;
}
