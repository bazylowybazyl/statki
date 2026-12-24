// ============================================================
// NOWA GRA — NAKŁADKA 2D INTERFEJSU (kanwa 2D nad obrazem 3D, pod kokpitem): skan X w świecie, kwadraty IFF, cel
// namierzony, znaczniki krawędzi, celownik. Moduły rysunku ze starej gry (`src/ui`) — wszystkie przez jeden `view`
// (`widok.js`): każdy znacznik rzutuje punkt Z WYSOKOŚCIĄ celu kamerą gry (perspektywa, stan zablokowany i wolny).
//
// KURSOR = CENTRUM INFORMACJI (decyzja użytkownika 2026-11-11): celownik `drawWeaponReticle` w PUNKCIE CELOWANIA kroku 3
// (punkt sceny z haka `walka.punktCelowania`, rzut `rzutNaEkran`; bez haka — nic) — krzyż, pierścień (wieże grupy
// w ręku z modułu walki, gdy są), pod spodem broń w ręku i cel (odległość, Δz); bez ramek.
// Cel namierzony: pierścień namiaru przy celu (`drawTargetingLockRing`) i krótki podpis; poza kadrem — grot przy krawędzi.
// UKŁAD NAPISÓW (zgłoszenie użytkownika 2026-12-14: podpis celownika broni i podpis celu rysowały się jeden na drugim):
// każdy napis klatki zajmuje prostokąt (`umiesc`), następny szuka wolnego miejsca przesunięciem w pionie (albo — etykiety
// ciał — jest pomijany), w kadrze w poziomie i w pionie, poza kopułą kokpitu i panelami (zajęte na starcie klatki).
// Kolejność pierwszeństwa: celownik (pole krzyża i podpis NAD celownikiem), cel (podpis POD pierścieniem namiaru albo
// grot przy krawędzi), napisy skanu X, ciała, groty ciał. Kursor na namierzonym celu (punkt celowania w pierścieniu
// namiaru; histereza: wejście przy r, wyjście przy r + 8) — JEDEN wspólny wiersz pod pierścieniem „BATERIA GŁÓWNA · CEL
// BELLATOR · 1,71 km · Δz +393” zamiast dwóch. Przesunięty napis pamięta swój wiersz z poprzedniej klatki, dopóki tam
// wolno (bez skakania na granicy). Zasięg grupy w ręku z haka walki (`grupy()[].zasieg`, gdy jest): „· POZA ZASIĘGIEM”
// i barwa ostrzegawcza, gdy pocisk nie doleci do KADŁUBA celu (odległość środek–środek − promień celu > zasięg; bez celu
// pod kursorem — odległość do punktu celowania).
// Rysunek bez alokacji na klatkę (obiekty robocze modułu); kanwa w px CSS × DPR.
// ============================================================
import { createScanOverlay } from '../../ui/radar/scanOverlay.js';
import { createIffMarkers, IFF_HOSTILE, IFF_FRIENDLY, IFF_NEUTRAL, IFF_TUNE } from '../../ui/iffMarkers.js';
import { ContactMarkers } from '../../ui/contactMarkers.js';
import { drawWeaponReticle, RETICLE_RADIUS } from '../../ui/weaponReticle.js';
import { drawTargetingLockRing } from '../../ui/targetingReticles.js';
import { formatRadarDistance } from '../../ui/radar/radarConfig.js';
import { opisEncji } from './encje.js';
import { NAMIAR_CIAL, punktKrawedzi } from './namiarCial.js';
import { tekstOdleglosci } from '../naped/kule.js';

const KOLOR_CELU = '#ffb648';
/** Barwa podpisu, gdy cel / punkt celowania leży poza zasięgiem grupy w ręku. */
const KOLOR_POZA = '#ff7a5c';
/** Cele wskazane (kierowanie ogniem: tryb namierzania Ctrl / C + LPM) — klamry z numerem kolejności, groty poza kadrem. */
const KOLOR_WSK = '#ffd166';
const NUMERY_CELOW = Object.freeze(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
/** Szerokość znaku Consolas / Courier New w em (z zapasem) — szerokość napisu bez `measureText` w klatce. */
const ZNAK_EM = 0.6;
const NAPIS_ZAPAS = 4;     // obrys po obu stronach
const MAX_NAPISOW = 96;     // napisy, pola celownika, kopuła i panele, podpisy skanu (4 prostokąty na pas)
const FONTY = [];
const font = (px) => FONTY[px] || (FONTY[px] = `600 ${px}px Consolas, "Courier New", monospace`);
/** Barwa celu podróży (ciała namierzonego kursorem / wybranego N / B) — inna niż cel broni. */
const KOLOR_PODROZY = '#7fe3ff';
const NAZWA_BRONI = Object.freeze({ lekka: 'TEMPEST', ciezka: 'YAMATO L', rakieta: 'RAKIETA' });
// CZYTELNOŚĆ NA JASNYM TLE (tarcza Słońca z blaskiem, jasna strona planety — prośba prowadzącego 2026-12-14): każdy napis
// ma pełny ciemny obrys (także napis przygaszony — gaśnie tylko wypełnienie, obrys zostaje), każda jasna kreska, grot
// i pierścień — ciemną obwódkę pod spodem. Na czarnym niebie obwódki nie widać; obrazu pod nakładką nie przygaszamy.
const OBRYS_TEKSTU = 'rgba(0,0,0,0.92)';
const OBRYS_TEKSTU_PX = 3.5;
const OBRYS_LINII = 'rgba(0,0,0,0.78)';
const OBRYS_LINII_PX = 2.6;     // o tyle obwódka szersza od jasnej kreski
/** Kwadraty IFF z mocniejszą ciemną obwódką niż w starej grze (0,45 → 0,85). */
const IFF_GRY = Object.freeze({ ...IFF_TUNE, shade: 0.85 });
const znak = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

export function utworzNakladke(kanwa) {
  const ctx = kanwa.getContext('2d');
  const scan = createScanOverlay();
  const iff = createIffMarkers(IFF_GRY);
  const _p = { x: 0, y: 0, depth: 1 }, _q = { x: 0, y: 0, depth: 1 };
  const _ring = [];
  const _cpx = { x: 0, y: 0 };
  // obiekty trwałe statystyk i pamięć napisów (napis budowany tylko, gdy zmieni się jego treść — bez alokacji co klatkę)
  const _celPx = { x: 0, y: 0, r: 0, krawedz: false };
  const _napCel = { cel: null, nazwa: '', d: '', dz: NaN, poza: false, txt: '' };
  const _napKraw = { d: '', poza: false, txt: '' };
  const _grot = { x: 0, y: 0, a: 0 }, _grotW = { x: 0, y: 0, a: 0 }, _pw = { x: 0, y: 0, depth: 1 };
  const _cialoPx = { id: '', x: 0, y: 0, r: 0, krawedz: false };
  // UKŁAD NAPISÓW tej klatki: prostokąty zajęte (bufory trwałe) i treść (referencje napisów — narzędzia)
  const _nx0 = new Float64Array(MAX_NAPISOW), _ny0 = new Float64Array(MAX_NAPISOW), _nx1 = new Float64Array(MAX_NAPISOW), _ny1 = new Float64Array(MAX_NAPISOW);
  const _ntx = new Array(MAX_NAPISOW).fill('');
  let _nN = 0;
  const _poz = { x: 0, y: 0 };
  let _cisza = null;     // strefy klatki w czasie rysowania ciał (`wCichej`)
  // pamięć wiersza (przesunięcie z poprzedniej klatki) napisów, które mogą się przesuwać
  const _pamTag = { k: 0 }, _pamCel = { k: 0 }, _pamGrotCel = { k: 0 }, _pamGrotCiala = { k: 0 };
  const _pamTryb = { k: 0 }, _pamKom = { k: 0 }, _pamNr = NUMERY_CELOW.map(() => ({ k: 0 }));
  // prostokąty układu dla nakładki skanu (`view.blockedRects` — omija je przy układaniu podpisów kontaktów); pula obiektów
  const _blok = [], _blokPula = [];
  // grot celu poza kadrem (plan przed ciałami: jego napis ma pierwszeństwo)
  const _grotCel = { jest: false, x: 0, y: 0, a: 0, napJest: false, napX: 0, napY: 0 };
  // plan celownika i celu (liczony przed rysunkiem — ich napisy mają pierwszeństwo)
  const _cw = { jest: false, x: 0, y: 0, R: 0, sc: 1, tagX: 0, tagY: 0, tagJest: false, tagKolor: '', tagFs: 11, poza: false };
  const _cl = { naEkranie: false, x: 0, y: 0, r: 0, d: 0, wspolny: false, napX: 0, napY: 0, napJest: false, napTxt: '', napKolor: '', napFs: 11, poza: false,
    celPoprz: null, wspolnyPoprz: false };
  const _napW = { bron: '', cel: null, nazwa: '', d: '', dz: NaN, poza: false, txt: '' };
  const _napT = { bron: '', poza: false, txt: '' };
  const _ro = { scale: 1, distance: NaN, tag: '', tagColor: '', cold: false, missiles: null };
  let celBiez = null, slady = null;
  const _opis = { title: '', sub: '' };
  // pola `view` czytane przez nakładkę skanu (`scanOverlay.draw`): opis, numer śladu radaru, własny podpis celu
  const opis = (e) => opisEncji(e, _opis);
  const numerSladu = (e) => (slady ? slady.get(e)?.no || 0 : 0);
  const wlasnyPodpis = (e) => e === celBiez;
  const layout = { bottom: 0, skip: (e) => e === celBiez || e.isWreck || e.strona !== 'wrog', project: null, npcs: null, tracks: null };
  let dpr = 1, W = 0, H = 0, czysta = false;
  const N = {
    kanwa, ctx, scan, iff, layout,
    stat: { iff: 0, skan: 0, celNaEkranie: false, celPx: null, celownik: false, celownikPx: null, cialo: null, malych: 0, rysMs: 0,
      wspolnyWiersz: false, pozaZasiegiem: false, napisow: 0, pominietych: 0 },
    /** Prostokąty napisów (i pola celownika) ostatniej klatki — narzędzia (kopia; nie w klatce). */
    napisy() {
      const out = [];
      for (let i = 0; i < _nN; i++) out.push({ x0: +_nx0[i].toFixed(1), y0: +_ny0[i].toFixed(1), x1: +_nx1[i].toFixed(1), y1: +_ny1[i].toFixed(1), txt: _ntx[i] });
      return out;
    },
    /** Rozmiar kanwy z okna (CSS px) i DPR. */
    rozmiar(w, h, d = 1) {
      dpr = Math.max(1, Math.min(2, d || 1)); W = w; H = h;
      const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
      if (kanwa.width !== bw || kanwa.height !== bh) { kanwa.width = bw; kanwa.height = bh; }
    },
    /**
     * Rysunek klatki. s = { widok, swiat, namiar, skaner, czas, mysz { x, y, nad }, bron, walka, kokpit (dolny margines
     * px), tracks, SensorSystem, pokazCelownik, punkt (punkt celowania — scena [3] albo null), bronZimna (napęd: ładowanie
     * skoku, skok, hipercruise — celownik „zimny”), zFali (wysokość ostatniego impulsu X), strefy (prostokąty paneli —
     * znaczniki ciał ich nie zasłaniają), ciala ({ rzuty, nc (stan ładowania), wybrany, kandydat, lot (id celu podróży),
     * klikLec (PPM na oznaczonym poleci) } albo null) }.
     */
    rysuj(s) {
      const t0 = performance.now();
      const v = s.widok, sw = s.swiat, g = sw.gracz;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (!g) { if (!czysta) { ctx.clearRect(0, 0, kanwa.width, kanwa.height); czysta = true; } return; }
      ctx.clearRect(0, 0, kanwa.width, kanwa.height);
      czysta = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      v.time = s.czas; v.ship = g; v.W = W; v.H = H;
      v.describe = opis; v.trackNo = numerSladu; v.ownLabel = wlasnyPodpis;
      const cel = s.namiar.cel;
      celBiez = cel; slady = s.tracks || null;
      // strefa kokpitu (kopuła z linią nad nią i szyną broni): skan i kwadraty IFF jej nie zasłaniają (okręty zostawione
      // za rufą — w skoku, w hipercruise'ie — wypadałyby w kadrze pod okrętem, na kopule)
      const kp = s.kokpit || 0;
      // 0. PLAN NAPISÓW: kopuła i panele zajęte, potem celownik i cel (miejsce przed skanem, ciałami i grotami)
      _nN = 0; N.stat.pominietych = 0;
      if (kp > 0) zajmij(W / 2 - 1.05 * kp, H - kp - 8, W / 2 + 1.05 * kp, H, '▭ kokpit');
      if (s.strefy) for (let i = 0; i < s.strefy.length; i++) { const r = s.strefy[i]; if (r && r.x1 > r.x0) zajmij(r.x0, r.y0, r.x1, r.y1, '▭ panel'); }
      planCelownika(s, g, v);
      planCelu(s, cel, g, v);
      ctx.save();
      przytnijDoKadru(kp, s.strefy);
      // 1. skan X: fala (koło na wysokości IMPULSU — nie jedzie w pionie za okrętem) i wyniki przy kontaktach; podpisy
      //    kontaktów omijają zajęte prostokąty (`blockedRects`) i same je zajmują (`zajmijNapis`, `wolneNapis`)
      const zOkretu = v.zDomyslne;
      if (Number.isFinite(s.zFali)) v.zDomyslne = s.zFali;
      v.blockedRects = blokiUkladu(); v.wolneNapis = wolne; v.zajmijNapis = zajmij;
      N.stat.skan = scan.draw(ctx, v);
      v.zDomyslne = zOkretu;
      // 2. kwadraty IFF (bez gracza, wraków, części i celu namierzonego — ten ma pierścień namiaru)
      iff.begin(v);
      for (let i = 0; i < sw.npcs.length; i++) {
        const e = sw.npcs[i];
        if (e.dead || e.isWreck || e === cel) continue;
        const aff = e.strona === 'wrog' ? IFF_HOSTILE : (e.strona === 'sojusznik' ? IFF_FRIENDLY : IFF_NEUTRAL);
        iff.add(e.x, e.y, 0.5 * e.dlugosc, aff, false, e.z);
      }
      // maszyny (myśliwce, `sw.maszyny`): kwadraty tylko wrogich — sojusznicze bez kwadratu (jak dawniej)
      const MS = sw.maszyny;
      if (MS) for (let i = 0; i < MS.length; i++) {
        const e = MS[i];
        if (e.dead || e.friendly || e.strona !== 'wrog') continue;
        iff.add(e.x, e.y, 0.5 * e.dlugosc, IFF_HOSTILE, false, e.z);
      }
      N.stat.iff = iff.draw(ctx);
      // 2b. ciała: kropki z nazwą (małe na ekranie), ładowanie namiaru kursorem, oznaczony cel podróży (w kadrze)
      N.stat.cialo = null; N.stat.malych = 0;
      _cisza = s.strefy || null;
      if (s.ciala) rysujCiala(s, s.ciala);
      ctx.restore();
      // cel podróży poza kadrem — grot przy krawędzi (poza przycięciem kopuły: grot leży w pasie krawędzi; panele DOM —
      // napęd, karta celu, przełączniki F2 — dalej wycięte, grot nie wchodzi pod otwarty panel)
      if (s.ciala) { ctx.save(); przytnijDoKadru(0, s.strefy); grotCiala(s, s.ciala); ctx.restore(); }
      _cisza = null;
      // 3. znaczniki krawędzi: wrogowie w walce poza kadrem (cel namierzony — własny grot niżej)
      layout.bottom = s.kokpit || 0;
      layout.project = v.project;
      layout.npcs = sw.npcs;
      layout.tracks = s.tracks || null;
      celBiez = cel;
      ContactMarkers.draw(ctx, W, H, g, s.SensorSystem, s.czas, null, null, layout);
      // 4. cel namierzony
      N.stat.celNaEkranie = false; N.stat.celPx = null;
      if (cel && !cel.dead) rysujCel();
      // 4b. cele wskazane (kierowanie ogniem): klamry z numerem kolejności, poza kadrem grot z numerem
      N.stat.wskazane = 0; N.stat.wskazaneKraw = 0;
      if (s.cele && s.cele.n) rysujWskazane(s, sw, v, cel);
      // 5. celownik przy kursorze
      N.stat.celownik = false;
      if (s.superbron?.wybor) N.stat.celownik = !!s.mysz?.nad;
      else if (_cw.jest) N.stat.celownik = rysujCelownik(s, g);
      if (s.superbron) s.superbron.rysuj(ctx, s.kameraSuperbroni, s.mysz);
      // 5b. tryb namierzania (klamry wokół kursora i podpis) i napis po salwie rakiet / przełączeniu grupy
      N.stat.namierzanie = false;
      if (s.cele && s.mysz && s.mysz.nad) rysujTrybCelow(s);
      N.stat.napisow = _nN;
      N.stat.rysMs = performance.now() - t0;
    }
  };

  /** Zasięg grupy w ręku z haka walki (j.; NaN — hak go nie podaje). */
  const zasiegWRece = (s) => { const z = s.walka?.zasieg; return Number.isFinite(z) && z > 0 ? z : NaN; };

  /**
   * Plan celownika (przed rysunkiem): punkt celowania → px, pole krzyża i pierścienia zajęte, podpis broni NAD celownikiem
   * (bez celu pod kursorem; z celem pod kursorem wiersz jest wspólny z celem — `planCelu`).
   */
  function planCelownika(s, g, v) {
    _cw.jest = false; _cw.tagJest = false; _cw.poza = false;
    if (!(s.pokazCelownik && s.punkt && s.mysz && s.mysz.nad)) return;
    const P = s.punkt;
    v.projectScene(P[0], P[1], P[2], _q);
    if (!(_q.depth > 0)) return;
    const sc = Math.max(0.8, Math.min(1.6, H / 1080)), R = RETICLE_RADIUS * sc;
    _cw.jest = true; _cw.x = _q.x; _cw.y = _q.y; _cw.R = R; _cw.sc = sc;
    const dx = P[0] - g.x, dy = P[1] + g.y, dz = P[2] - (g.z || 0);
    _ro.distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const zas = zasiegWRece(s);
    _cw.poza = !s.bronZimna && Number.isFinite(zas) && _ro.distance > zas;
    // pole celownika: krzyż i pierścień (napisy na nie nie wchodzą); odczyty wież po prawej, gdy moduł walki je poda
    zajmij(_q.x - R - 3, _q.y - R - 3, _q.x + R + 3, _q.y + R + 3, '◎ celownik');
    const w = s.walka?.celownik;
    if (w && Array.isArray(w.wieze) && w.wieze.length) zajmij(_q.x + R + 8 * sc, _q.y - 18 * sc, _q.x + R + 96 * sc, _q.y + 20 * sc, '◎ odczyt wież');
  }

  /**
   * Plan celu namierzonego (przed rysunkiem): pierścień w kadrze → podpis POD pierścieniem; punkt celowania w pierścieniu
   * (kursor na celu) → JEDEN wspólny wiersz z bronią w ręku; inaczej — podpis broni NAD celownikiem osobno.
   */
  function planCelu(s, cel, g, v) {
    _cl.naEkranie = false; _cl.wspolny = false; _cl.napJest = false; _cl.poza = false; _grotCel.jest = false; _grotCel.napJest = false;
    // grupy w ręce; obie na AUTO — „AUTO” (LPM nic nie strzela); bez modułu walki / broń testowa — nazwa broni testowej
    const bron = s.walka?.wReku || (s.walka?.autoBezReki ? 'AUTO' : NAZWA_BRONI[s.bron]) || '';
    const zas = zasiegWRece(s);
    const zywy = cel && !cel.dead;
    if (cel !== _cl.celPoprz) { _cl.celPoprz = cel; _cl.wspolnyPoprz = false; _pamCel.k = 0; _pamGrotCel.k = 0; }
    if (zywy) {
      v.project(cel.x, cel.y, _p, cel.z);
      const m = 40;     // grot celu wewnątrz pasa znaczników krawędzi (36 px) — nie nakłada się na nie
      _cl.naEkranie = _p.depth > 0 && _p.x > m && _p.x < W - m && _p.y > m && _p.y < H - (s.kokpit || m);
      _cl.d = Math.sqrt((cel.x - g.x) ** 2 + (cel.y - g.y) ** 2 + ((cel.z || 0) - (g.z || 0)) ** 2);
      // „poza zasięgiem” = pocisk nie doleci do KADŁUBA: odległość środek–środek − promień celu (połowa dłuższego wymiaru)
      _cl.poza = !s.bronZimna && Number.isFinite(zas) && _cl.d - promienCelu(cel) > zas;
    }
    if (_cl.naEkranie) {
      const k = v.skalaPrzy(cel.x, cel.y, cel.z);
      const r = Math.max(16, Math.min(0.16 * Math.min(W, H), 0.5 * (cel.dlugosc || 200) * k + 6));
      _cl.x = _p.x; _cl.y = _p.y; _cl.r = r;
      const ds = formatRadarDistance(_cl.d), dz = Math.round((cel.z || 0) - (g.z || 0));
      // histereza: wejście we wspólny wiersz przy r, wyjście przy r + 8 (kursor na brzegu pierścienia nie miga)
      _cl.wspolny = _cw.jest && Math.sqrt((_cw.x - _p.x) ** 2 + (_cw.y - _p.y) ** 2) <= (_cl.wspolnyPoprz ? r + 8 : r);
      if (_cl.wspolny !== _cl.wspolnyPoprz) _pamCel.k = 0;
      let txt;
      if (_cl.wspolny) {
        const Nw = _napW;
        if (Nw.bron !== bron || Nw.cel !== cel || Nw.nazwa !== cel.nazwa || Nw.d !== ds || Nw.dz !== dz || Nw.poza !== _cl.poza) {
          Nw.bron = bron; Nw.cel = cel; Nw.nazwa = cel.nazwa; Nw.d = ds; Nw.dz = dz; Nw.poza = _cl.poza;
          Nw.txt = `${bron ? `${bron} · ` : ''}CEL ${String(cel.nazwa || '').toUpperCase()} · ${ds} · Δz ${znak(dz)}${_cl.poza ? ' · POZA ZASIĘGIEM' : ''}`;
        }
        txt = Nw.txt;
      } else {
        const Nc = _napCel;
        if (Nc.cel !== cel || Nc.nazwa !== cel.nazwa || Nc.d !== ds || Nc.dz !== dz || Nc.poza !== _cl.poza) {
          Nc.cel = cel; Nc.nazwa = cel.nazwa; Nc.d = ds; Nc.dz = dz; Nc.poza = _cl.poza;
          Nc.txt = `CEL · ${String(cel.nazwa || '').toUpperCase()} · ${ds} · Δz ${znak(dz)}${_cl.poza ? ' · POZA ZASIĘGIEM' : ''}`;
        }
        txt = Nc.txt;
      }
      _cl.napKolor = _cl.poza ? KOLOR_POZA : KOLOR_CELU;
      // pod pierścieniem; przy kursorze na celu — także pod polem celownika
      let y = _p.y + r + 19;
      if (_cl.wspolny) y = Math.max(y, _cw.y + _cw.R + 10);
      // wspólny wiersz w skali celownika (≥ 11 px — jak sam podpis celu), sam podpis celu — 11 px
      const fs = _cl.wspolny ? Math.max(11, Math.round(11 * _cw.sc)) : 11;
      const q = umiesc(txt, _p.x, y, 'center', fs, 1, 4, _pamCel);
      if (q) { _cl.napJest = true; _cl.napX = q.x; _cl.napY = q.y; _cl.napTxt = txt; _cl.napFs = fs; }
    } else if (zywy) {
      // poza kadrem (albo za kamerą): grot przy krawędzi w stronę celu od środka kadru — miejsce na napis przed ciałami
      punktKrawedzi(_p.x, _p.y, _p.depth, W, H, 72, s.kokpit || 0, _grot);
      _grotCel.jest = true; _grotCel.x = _grot.x; _grotCel.y = _grot.y; _grotCel.a = _grot.a;
      const ds = formatRadarDistance(_cl.d);
      if (_napKraw.d !== ds || _napKraw.poza !== _cl.poza) { _napKraw.d = ds; _napKraw.poza = _cl.poza; _napKraw.txt = `CEL ${ds}${_cl.poza ? ' · POZA ZASIĘGIEM' : ''}`; }
      const q = umiescPrzyGrocie(_napKraw.txt, _grot.x, _grot.y, _grot.a, _pamGrotCel);
      if (q) { _grotCel.napJest = true; _grotCel.napX = q.x; _grotCel.napY = q.y; }
    }
    _cl.wspolnyPoprz = _cl.wspolny;
    // podpis broni nad celownikiem (bez wspólnego wiersza)
    if (_cw.jest && !_cl.wspolny && bron) {
      const T = _napT;
      if (T.bron !== bron || T.poza !== _cw.poza) { T.bron = bron; T.poza = _cw.poza; T.txt = `${bron}${_cw.poza ? ' · POZA ZASIĘGIEM' : ''}`; }
      const fs = Math.max(11, Math.round(11 * _cw.sc));
      _cw.tagFs = fs;
      const q = umiesc(T.txt, _cw.x, _cw.y - _cw.R - 7 * _cw.sc - fs / 2, 'center', fs, -1, 3, _pamTag);
      if (q) { _cw.tagJest = true; _cw.tagX = q.x; _cw.tagY = q.y; _cw.tagKolor = _cw.poza ? KOLOR_POZA : (cel ? KOLOR_CELU : '#8fa3b0'); }
    }
    N.stat.wspolnyWiersz = _cl.wspolny;
    N.stat.pozaZasiegiem = _cl.wspolny || !_cw.jest ? _cl.poza : _cw.poza;
  }

  function rysujCel() {
    if (_cl.naEkranie) {
      drawTargetingLockRing(ctx, _cl.x, _cl.y, _cl.r, _cl.poza ? KOLOR_POZA : KOLOR_CELU, 1);
      N.stat.celNaEkranie = true;
      _celPx.x = _cl.x; _celPx.y = _cl.y; _celPx.r = _cl.r; _celPx.krawedz = false; N.stat.celPx = _celPx;
      if (_cl.napJest) napis(_cl.napTxt, _cl.napX, _cl.napY, _cl.napKolor, 1, 'left', _cl.napFs);
      return;
    }
    if (!_grotCel.jest) return;
    const kolor = _cl.poza ? KOLOR_POZA : KOLOR_CELU;
    rysujGrot(_grotCel.x, _grotCel.y, _grotCel.a, kolor);
    if (_grotCel.napJest) napis(_napKraw.txt, _grotCel.napX, _grotCel.napY, kolor, 1, 'left', 11);
    _celPx.x = _grotCel.x; _celPx.y = _grotCel.y; _celPx.r = 0; _celPx.krawedz = true; N.stat.celPx = _celPx;
  }

  /**
   * Cele wskazane w kolejności listy (`s.cele` — obraz celów modułu walki: ids, n): w kadrze klamry wokół kadłuba
   * i numer, poza kadrem grot przy krawędzi z numerem. Cel namierzony (T / Tab — pierwszy na liście) ma własny pierścień
   * i grot — dostaje tylko numer.
   */
  function rysujWskazane(s, sw, v, cel) {
    const C = s.cele, kp = s.kokpit || 0, L = sw.npcs;
    for (let k = 0; k < C.n; k++) {
      const id = C.ids[k];
      let e = null;
      for (let i = 0; i < L.length; i++) { const x = L[i]; if (!x.dead && x._ok && x._ok.id === id) { e = x; break; } }
      if (!e) continue;
      v.project(e.x, e.y, _pw, e.z);
      const m = 40, nr = NUMERY_CELOW[k] || '+';
      const naEkranie = _pw.depth > 0 && _pw.x > m && _pw.x < W - m && _pw.y > m && _pw.y < H - (kp || m);
      if (naEkranie) {
        const sk = v.skalaPrzy(e.x, e.y, e.z);
        const r = Math.max(14, Math.min(0.16 * Math.min(W, H), 0.5 * (e.dlugosc || 200) * sk + 10));
        if (e !== cel) klamry(_pw.x, _pw.y, r, KOLOR_WSK);
        napisW(nr, _pw.x + r + 4, _pw.y - r - 2, KOLOR_WSK, 1, 'left', 13, -1, 2, _pamNr[k] || null);
        N.stat.wskazane++;
      } else {
        punktKrawedzi(_pw.x, _pw.y, _pw.depth, W, H, 72, kp, _grotW);
        if (e !== cel) rysujGrot(_grotW.x, _grotW.y, _grotW.a, KOLOR_WSK);
        napisW(nr, _grotW.x - Math.cos(_grotW.a) * 18, _grotW.y - Math.sin(_grotW.a) * 18, KOLOR_WSK, 1, 'center', 13, _grotW.y < H / 2 ? 1 : -1, 2, _pamNr[k] || null);
        N.stat.wskazaneKraw++;
      }
    }
  }
  /** Cztery narożne klamry kwadratu o pół boku r (jedna ścieżka, ciemny obrys pod spodem). */
  function klamry(x, y, r, kolor) {
    const d = Math.max(5, r * 0.35);
    ctx.save();
    ctx.beginPath();
    for (let q = 0; q < 4; q++) {
      const sx = q & 1 ? 1 : -1, sy = q & 2 ? 1 : -1, cx = x + sx * r, cy = y + sy * r;
      ctx.moveTo(cx - sx * d, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - sy * d);
    }
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = OBRYS_TEKSTU; ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = kolor; ctx.stroke();
    ctx.restore();
  }
  /** Tryb namierzania: klamry wokół kursora i podpis; napis modułu walki (salwa, AUTO / RĘKA) pod celownikiem. */
  function rysujTrybCelow(s) {
    const C = s.cele, x = _cw.jest ? _cw.x : s.mysz.x, y = _cw.jest ? _cw.y : s.mysz.y;
    const sc = _cw.jest ? _cw.sc : Math.max(0.8, Math.min(1.6, H / 1080)), R = (_cw.jest ? _cw.R : RETICLE_RADIUS * sc) + 8 * sc;
    let dol = y + R + 12 * sc;
    if (C.namierzanie) {
      klamry(x, y, R, KOLOR_WSK);
      napisW('NAMIERZANIE · LPM — WSKAŻ / ZDEJMIJ CEL', x, dol, KOLOR_WSK, 1, 'center', Math.max(11, Math.round(11 * sc)), 1, 3, _pamTryb);
      dol += 16 * sc;
      N.stat.namierzanie = true;
    }
    if (C.komunikat) napisW(C.komunikat, x, dol, C.komunikatKolor === 'poza' ? KOLOR_POZA : KOLOR_WSK, 1, 'center', Math.max(11, Math.round(11 * sc)), 1, 3, _pamKom);
    N.stat.komunikat = C.komunikat || '';
  }

  /** Promień celu na potrzeby zasięgu (połowa dłuższego wymiaru obrysu). */
  const promienCelu = (e) => 0.5 * Math.max(e.dlugosc || 0, e.szerokosc || 0);

  /** Prostokąty układu jako `{ x0, y0, x1, y1 }` dla nakładki skanu (pula obiektów — bez alokacji po rozgrzaniu). */
  function blokiUkladu() {
    _blok.length = 0;
    for (let i = 0; i < _nN; i++) {
      const r = _blokPula[i] || (_blokPula[i] = { x0: 0, y0: 0, x1: 0, y1: 0 });
      r.x0 = _nx0[i]; r.y0 = _ny0[i]; r.x1 = _nx1[i]; r.y1 = _ny1[i];
      _blok.push(r);
    }
    return _blok;
  }

  /** Prostokąt wolny od napisów tej klatki? */
  function wolne(x0, y0, x1, y1) {
    for (let k = 0; k < _nN; k++) if (x0 < _nx1[k] && x1 > _nx0[k] && y0 < _ny1[k] && y1 > _ny0[k]) return false;
    return true;
  }
  /**
   * Prostokąt na strefie `cicha` (tablica i napis toru)? Podpis ciała, który tam wypada, znika: przesuwany skakałby raz nad
   * tablicę, raz pod nią, a na platformie i tak nie da się nigdzie polecieć. Cel broni i skan omijają ją jak każdy panel.
   */
  function wCichej(x0, y0, x1, y1) {
    if (_cisza) for (let i = 0; i < _cisza.length; i++) { const r = _cisza[i]; if (r && r.cicha && x0 < r.x1 && x1 > r.x0 && y0 < r.y1 && y1 > r.y0) return true; }
    return false;
  }
  function zajmij(x0, y0, x1, y1, txt) {
    if (_nN >= MAX_NAPISOW) return;
    _nx0[_nN] = x0; _ny0[_nN] = y0; _nx1[_nN] = x1; _ny1[_nN] = y1; _ntx[_nN] = txt || ''; _nN++;
  }
  /**
   * Miejsce na napis `txt` (rozmiar px) zaczepiony w (x, y — środek w pionie) z wyrównaniem `wyr`, w kadrze (poziom
   * i pion). Przy zajętym miejscu przesunięcie o wiersz w kierunku `kier` (+1 w dół, −1 w górę) najwyżej `krokow` razy,
   * potem w stronę przeciwną (o 3 kroki dalej — przy krawędzi kadru napis przechodzi na drugą stronę celownika). `pam` ({ k }) — wiersz z poprzedniej klatki, sprawdzany najpierw (napis nie skacze,
   * dopóki tam wolno). Zajmuje prostokąt i zwraca `_poz` (x — lewy brzeg tekstu, y — środek) albo null (napis pominięty).
   */
  function umiesc(txt, x, y, wyr, rozmiar, kier, krokow, pam = null) {
    const w = txt.length * rozmiar * ZNAK_EM + NAPIS_ZAPAS, h = rozmiar + 4;
    let x0 = wyr === 'left' ? x - NAPIS_ZAPAS / 2 : wyr === 'right' ? x - w + NAPIS_ZAPAS / 2 : x - w / 2;
    if (x0 + w > W - 4) x0 = W - 4 - w;
    if (x0 < 4) x0 = 4;
    if (wCichej(x0, y - h / 2, x0 + w, y + h / 2)) { N.stat.pominietych++; return null; }
    const wstecz = krokow + 3, n = krokow + 1 + wstecz;
    for (let i = -1; i < n; i++) {
      // kolejność: pamiętany wiersz, 0, 1 … krokow (kierunek `kier`), −1 … −(krokow + 3)
      let k;
      if (i < 0) { if (!pam || pam.k === 0 || pam.k > krokow || pam.k < -wstecz) continue; k = pam.k; }
      else k = i <= krokow ? i : krokow - i;
      if (i >= 0 && pam && k === pam.k && pam.k !== 0) continue;
      let y0 = y + kier * k * (h + 1) - h / 2;
      if (y0 < 4) y0 = 4;
      if (y0 + h > H - 4) y0 = H - 4 - h;
      if (wolne(x0, y0, x0 + w, y0 + h)) {
        zajmij(x0, y0, x0 + w, y0 + h, txt);
        if (pam) pam.k = k;
        _poz.x = x0 + NAPIS_ZAPAS / 2; _poz.y = y0 + h / 2;
        return _poz;
      }
    }
    N.stat.pominietych++;
    return null;
  }
  /** Napis w wolnym miejscu (`umiesc`) — false, gdy miejsca nie ma (napis pominięty). */
  function napisW(txt, x, y, kolor, alfa, wyr, rozmiar, kier, krokow, pam = null) {
    const q = umiesc(txt, x, y, wyr, rozmiar, kier, krokow, pam);
    if (!q) return false;
    napis(txt, q.x, q.y, kolor, alfa, 'left', rozmiar);
    return true;
  }

  /** Przycięcie do kadru bez strefy kokpitu (kopuła, linia nad nią, szyna broni) i prostokątów paneli `strefy`. */
  function przytnijDoKadru(kp, strefy) {
    if (!(kp > 0) && !(strefy && strefy.length)) return;
    ctx.beginPath(); ctx.rect(0, 0, W, H);
    if (kp > 0) ctx.rect(W / 2 - 1.05 * kp, H - kp - 8, 2.1 * kp, kp + 8);
    if (strefy) for (let i = 0; i < strefy.length; i++) { const r = strefy[i]; if (r && r.x1 > r.x0) ctx.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); }
    ctx.clip('evenodd');
  }

  /**
   * Grot przy krawędzi kadru w stronę punktu (px, py, depth — surowy rzut; za kamerą odbity) z podpisem `txt`.
   * `mk` — margines od krawędzi, `kp` — dolny margines kokpitu. → `_grot` { x, y, a }.
   */
  function grotKrawedzi(px, py, depth, mk, kp, kolor, txt, pam = null) {
    punktKrawedzi(px, py, depth, W, H, mk, kp, _grot);
    rysujGrot(_grot.x, _grot.y, _grot.a, kolor);
    const q = umiescPrzyGrocie(txt, _grot.x, _grot.y, _grot.a, pam);
    if (q) napis(txt, q.x, q.y, kolor, 1, 'left', 11);
    return _grot;
  }
  /** Duży grot przy krawędzi (x, y, kąt a) z ciemną obwódką. */
  function rysujGrot(x, y, a, kolor) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = OBRYS_TEKSTU; ctx.stroke();
    ctx.fillStyle = kolor; ctx.fill();
    ctx.restore();
  }
  /** Miejsce na napis grota (od krawędzi do środka kadru). */
  function umiescPrzyGrocie(txt, x, y, a, pam) {
    const wyr = Math.cos(a) > 0.3 ? 'right' : Math.cos(a) < -0.3 ? 'left' : 'center';
    const lx = x - Math.cos(a) * 22, ly = y - Math.sin(a) * 22;
    return umiesc(txt, lx, ly, wyr, 11, ly < H / 2 ? 1 : -1, 3, pam);
  }

  /** Napis ciała (trwały na rzucie): nazwa i odległość — budowany przy zmianie odległości w panelu. */
  function napisCiala(r, lot) {
    const d = r.cel ? r.cel.odleglosc : NaN;
    if (!Object.is(r._d, d) || r._lot !== lot) {
      // odległość odświeża napęd ~10 Hz — napis tylko wtedy (bez łańcuchów co klatkę)
      const ds = tekstOdleglosci(d,r.id);
      r._d = d; r._lot = lot; r._txt = `${String(r.nazwa).toUpperCase()} · ${ds}${lot ? ' · LOT' : ''}`; r._krotki = `${r.nazwa} ${ds}`;
      r._zPpm = `${r._txt} · PPM — LEĆ`;
    }
    return r._txt;
  }

  /** Napis z pełnym ciemnym obrysem; `alfa` przygasza tylko wypełnienie (na jasnym tle obrys trzyma kształt liter). */
  function napis(txt, x, y, kolor, alfa, wyrownanie = 'center', rozmiar = 11) {
    ctx.save();
    ctx.font = font(rozmiar);
    ctx.textAlign = wyrownanie; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = OBRYS_TEKSTU_PX; ctx.strokeStyle = OBRYS_TEKSTU; ctx.strokeText(txt, x, y);
    ctx.globalAlpha = alfa;
    ctx.fillStyle = kolor; ctx.fillText(txt, x, y);
    ctx.restore();
  }

  /** Bieżąca ścieżka: ciemna obwódka (szersza o `OBRYS_LINII_PX`), potem jasna kreska `kolor` o grubości `px`. */
  function kreskaZObwodka(kolor, px) {
    ctx.lineWidth = px + OBRYS_LINII_PX; ctx.strokeStyle = OBRYS_LINII; ctx.stroke();
    ctx.lineWidth = px; ctx.strokeStyle = kolor; ctx.stroke();
  }

  /** Pierścień małego celu lub grota: tło i łuk `ladunek` (0…1) od góry zgodnie z zegarem. */
  function pierscien(x, y, r, ladunek, alfa, pelny) {
    ctx.save();
    ctx.globalAlpha = alfa;
    // tor: ciemna obwódka i słaby jasny pierścień
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    kreskaZObwodka('rgba(127,227,255,0.45)', 1.5);
    if (ladunek > 0) {
      ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, ladunek));
      kreskaZObwodka(KOLOR_PODROZY, pelny ? 2 : 3);
    }
    if (pelny) {
      // narożniki namiaru (oznaczony): cztery krótkie kreski na zewnątrz pierścienia (jedna ścieżka)
      ctx.beginPath();
      for (let q = 0; q < 4; q++) {
        const a = q * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), sn = Math.sin(a);
        ctx.moveTo(x + c * (r + 4), y + sn * (r + 4)); ctx.lineTo(x + c * (r + 11), y + sn * (r + 11));
      }
      kreskaZObwodka(KOLOR_PODROZY, 2);
    }
    ctx.restore();
  }

  /** Cztery krótkie łuki na skosach tarczy. Po wybraniu celu dochodzą kreski jak przy małym pierścieniu. */
  function lukiTarczy(r, odstep, wybrany, ladunek, alfa) {
    const a = r.rpDluga + odstep, b = r.rp + odstep;
    ctx.save();
    ctx.translate(r.x, r.y); ctx.rotate(r.kat);
    ctx.globalAlpha = alfa;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      // Parametr elipsy dla kierunku na ekranie. Długość łuku do 64 px także przy zbliżeniu.
      const kier = Math.PI / 4 + i * Math.PI / 2 - r.kat;
      const kat = Math.atan2(a * Math.sin(kier), b * Math.cos(kier));
      const c = Math.cos(kat), s = Math.sin(kat);
      const polLuku = Math.min(0.32, 32 / Math.sqrt(a * a * s * s + b * b * c * c));
      ctx.moveTo(a * Math.cos(kat - polLuku), b * Math.sin(kat - polLuku));
      ctx.ellipse(0, 0, a, b, 0, kat - polLuku, kat + polLuku);
      if (wybrany) {
        ctx.moveTo((a + 3) * c, (b + 3) * s);
        ctx.lineTo((a + 9) * c, (b + 9) * s);
      }
    }
    kreskaZObwodka(wybrany ? KOLOR_PODROZY : 'rgba(127,227,255,0.55)', 1.5 + 0.5 * ladunek);
    ctx.restore();
  }

  /** Przy zbliżeniu brzeg może wypaść poza ekran. Postęp i PPM trzymamy przy nazwie w widocznej części kadru. */
  function podpisTarczy(r, lot, wybrany, ppm, ladunek) {
    const nazwa = napisCiala(r, lot);
    const txt = ppm ? r._zPpm : nazwa;
    const w = txt.length * 12 * ZNAK_EM, pol = (w + NAPIS_ZAPAS) / 2;
    const cx = Math.max(pol + 16, Math.min(W - pol - 16, r.x));
    // Przy bocznym widoku wycinka planety trzymaj podpis na wysokości celu, poza narożnikami HUD-u.
    const bok = r.x < 0 || r.x > W;
    const gora = bok ? Math.max(28, Math.min(H - 28, r.y)) : r.bezObrysu ? 28 : Math.max(28, r.y - r.polWys - 26);
    const dol = r.bezObrysu ? H - 28 : Math.min(H - 28, r.y + r.polWys + 26);
    if (wCichej(cx - pol, gora - 8, cx + pol, gora + 14)) { N.stat.pominietych++; return; }
    const pod = !wolne(cx - pol, gora - 8, cx + pol, gora + 14) && wolne(cx - pol, dol - 8, cx + pol, dol + 14);
    const q = umiesc(txt, cx, pod ? dol : gora, 'center', 12, pod ? 1 : -1, 3, r._pam || (r._pam = { k: 0 }));
    if (!q) return;
    napis(txt, q.x, q.y, wybrany ? KOLOR_PODROZY : '#cfefff', 1, 'left', 12);
    if (wybrany) return;
    const x = q.x, py = q.y + 11;
    if (!wolne(x - 2, py - 3, x + w + 2, py + 3)) return;
    zajmij(x - 2, py - 3, x + w + 2, py + 3, '▭ ładowanie');
    ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + w, py);
    kreskaZObwodka('rgba(127,227,255,0.35)', 2);
    ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + w * ladunek, py);
    ctx.strokeStyle = KOLOR_PODROZY; ctx.stroke();
  }

  /** Mały grot ciała poza kadrem (przy krawędzi): kierunek, nazwa; pod kursorem — pierścień ładowania. */
  function grotMaly(r, alfa, ladunek, pod) {
    const k = r.kraw;
    if (wCichej(k.x - 12, k.y - 12, k.x + 12, k.y + 12)) return;
    ctx.save();
    ctx.translate(k.x, k.y); ctx.rotate(k.a);
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -5); ctx.lineTo(-1, 0); ctx.lineTo(-4, 5); ctx.closePath();
    // obwódka pełna (na jasnym tle grot przygaszony znikał), przygaszone tylko wypełnienie
    ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = OBRYS_TEKSTU; ctx.stroke();
    ctx.globalAlpha = alfa;
    ctx.fillStyle = KOLOR_PODROZY; ctx.fill();
    ctx.restore();
    if (pod) pierscien(k.x, k.y, 16, ladunek, 1, false);
    const c = Math.cos(k.a), lx = k.x - c * 14, ly = k.y - Math.sin(k.a) * 14;
    const wyr = c > 0.3 ? 'right' : c < -0.3 ? 'left' : 'center';
    // zajęte miejsce: grot pod kursorem szuka miejsca obok, pozostałe — bez napisu
    napisW(r.nazwa, lx, ly, '#cfefff', pod ? 1 : alfa, wyr, 10, ly < H / 2 ? 1 : -1, pod ? 3 : 0);
  }

  /** Ciała: kropki z nazwą (małe w kadrze), groty poza kadrem, ładowanie pod kursorem, oznaczony cel podróży. */
  function rysujCiala(s, C) {
    const T = NAMIAR_CIAL, nc = C.nc, mx = s.mysz?.x ?? -1e9, my = s.mysz?.y ?? -1e9;
    for (let i = 0; i < C.rzuty.length; i++) {
      const r = C.rzuty[i];
      if (!r.wKadrze) {
        // poza kadrem: oznaczony — duży grot (`grotCiala`, poza przycięciem); reszta — mały grot z nazwą (bez startu
        // przy okręcie — jest w kadrze prawie zawsze; zgubiony — też grot)
        if (r.naKrawedzi && r.id !== C.wybrany) {
          const pod = r.id === C.kandydat, gas = r.id === nc.zanik && nc.zanikLadunek > 0;
          grotMaly(r, pod ? 1 : 0.55, pod ? nc.ladunek : gas ? nc.zanikLadunek : 0, pod || gas);
        }
        continue;
      }
      const wybrany = r.id === C.wybrany, lot = r.id === C.lot;
      const pod = r.id === C.kandydat;
      const tarcza = r.rpDluga >= 32 || r.bezObrysu;
      // małe ciało: kropka + nazwa (stała mała etykieta albo tylko przy kursorze — `NAMIAR_CIAL.etykiety`)
      if (!tarcza && r.rp < T.malePx && !wybrany && !pod) {
        N.stat.malych++;
        const blisko = Math.sqrt((mx - r.x) ** 2 + (my - r.y) ** 2) < T.blizejPx;
        ctx.save();
        ctx.fillStyle = OBRYS_TEKSTU;
        ctx.beginPath(); ctx.arc(r.x, r.y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = blisko ? 0.95 : 0.6;
        ctx.fillStyle = KOLOR_PODROZY;
        ctx.beginPath(); ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        if (T.etykiety === 'stale' || blisko) napisW(r.nazwa, r.x + 7, r.y, '#cfefff', blisko ? 0.95 : 0.6, 'left', 10, 1, 0);
      }
      const gas = r.id === nc.zanik && nc.zanikLadunek > 0;
      if (!wybrany && !pod && !gas) continue;
      const ladunek = wybrany ? 1 : pod ? nc.ladunek : nc.zanikLadunek;
      const alfa = wybrany || pod ? 1 : Math.min(1, ladunek * 1.5);
      const odstep = Math.max(8, Math.min(20, r.rp * 0.04));
      const pr = r.bezObrysu ? 0 : Math.max(r.rpDluga + odstep, 18);
      if (wybrany) {
        _cialoPx.id = r.id; _cialoPx.x = r.x; _cialoPx.y = r.y; _cialoPx.r = pr; _cialoPx.krawedz = false; N.stat.cialo = _cialoPx;
      }
      if (tarcza) {
        if (!r.bezObrysu) lukiTarczy(r, odstep, wybrany, ladunek, alfa);
        if (wybrany || pod) podpisTarczy(r, lot, wybrany, wybrany && pod && !C.podroz, ladunek);
        continue;
      }
      pierscien(r.x, r.y, pr, ladunek, alfa, wybrany);
      if (wybrany) {
        const txt = napisCiala(r, lot);
        napisW(txt, r.x, r.y - pr - 16, KOLOR_PODROZY, 1, 'center', 11, -1, 3, r._pam || (r._pam = { k: 0 }));
        if (pod && !C.podroz) napisW('PPM — LEĆ', r.x, r.y + pr + 16, KOLOR_PODROZY, 0.9, 'center', 10, 1, 3);
      } else if (pod) {
        napisW(r.nazwa, r.x, r.y - pr - 14, '#cfefff', 0.95, 'center', 11, -1, 3);
      }
    }
  }

  /** Oznaczony cel podróży poza kadrem (albo za kamerą) — grot przy krawędzi. */
  function grotCiala(s, C) {
    for (let i = 0; i < C.rzuty.length; i++) {
      const r = C.rzuty[i];
      if (r.id !== C.wybrany || r.wKadrze) continue;
      napisCiala(r, r.id === C.lot);
      punktKrawedzi(r.x, r.y, r.depth, W, H, 72, s.kokpit || 0, _grot);
      if (wCichej(_grot.x - 12, _grot.y - 12, _grot.x + 12, _grot.y + 12)) continue;
      const gr = grotKrawedzi(r.x, r.y, r.depth, 72, s.kokpit || 0, KOLOR_PODROZY, r._krotki, _pamGrotCiala);
      _cialoPx.id = r.id; _cialoPx.x = gr.x; _cialoPx.y = gr.y; _cialoPx.r = 0; _cialoPx.krawedz = true; N.stat.cialo = _cialoPx;
    }
  }

  /** Celownik w punkcie celowania z planu (`planCelownika`); podpis broni — osobno (`planCelu`, układ napisów). */
  function rysujCelownik(s, g) {
    const mx = _cw.x, my = _cw.y;
    _ro.scale = _cw.sc;
    _ro.cold = !!s.bronZimna;
    // wieże grupy w ręku: moduł walki może podać `celownik = { wieze: [{ state, progress, left }] }` (krok 3 dziś nie podaje)
    const w = s.walka?.celownik;
    let n = 0;
    _ring.length = 0;
    if (w && Array.isArray(w.wieze)) { for (let i = 0; i < w.wieze.length; i++) _ring.push(w.wieze[i]); n = _ring.length; }
    _ro.tag = '';
    drawWeaponReticle(ctx, mx, my, _ring, n, _ro);
    if (_cw.tagJest) napis(_napT.txt, _cw.tagX, _cw.tagY, _cw.tagKolor, 1, 'left', _cw.tagFs);
    N.stat.celownikPx = _cpx; _cpx.x = mx; _cpx.y = my;
    return true;
  }

  return N;
}

/** Hak `wolnyRzut`: px celu w obu kamerach (narzędzia i testy). */
export function rzutEncji(widok, e, out = { x: 0, y: 0, depth: 1 }) {
  return widok.project(e.x, e.y, out, e.z || 0);
}
