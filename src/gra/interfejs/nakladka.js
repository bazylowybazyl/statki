// ============================================================
// NOWA GRA — NAKŁADKA 2D INTERFEJSU (kanwa 2D nad obrazem 3D, pod kokpitem): skan X w świecie, kwadraty IFF, cel
// namierzony, znaczniki krawędzi, celownik. Moduły rysunku ze starej gry (`src/ui`) — wszystkie przez jeden `view`
// (`widok.js`): każdy znacznik rzutuje punkt Z WYSOKOŚCIĄ celu kamerą gry (perspektywa, stan zablokowany i wolny).
//
// KURSOR = CENTRUM INFORMACJI (decyzja użytkownika 2026-11-11): celownik `drawWeaponReticle` w PUNKCIE CELOWANIA kroku 3
// (punkt sceny z haka `walka.punktCelowania`, rzut `rzutNaEkran`; bez haka — nic) — krzyż, pierścień (wieże grupy
// w ręku z modułu walki, gdy są), pod spodem broń w ręku i cel (odległość, Δz); bez ramek.
// Cel namierzony: pierścień namiaru przy celu (`drawTargetingLockRing`) i krótki podpis; poza kadrem — grot przy krawędzi.
// Rysunek bez alokacji na klatkę (obiekty robocze modułu); kanwa w px CSS × DPR.
// ============================================================
import { createScanOverlay } from '../../ui/radar/scanOverlay.js';
import { createIffMarkers, IFF_HOSTILE, IFF_FRIENDLY, IFF_NEUTRAL, IFF_TUNE } from '../../ui/iffMarkers.js';
import { ContactMarkers } from '../../ui/contactMarkers.js';
import { drawWeaponReticle } from '../../ui/weaponReticle.js';
import { drawTargetingLockRing } from '../../ui/targetingReticles.js';
import { formatRadarDistance } from '../../ui/radar/radarConfig.js';
import { opisEncji } from './encje.js';
import { NAMIAR_CIAL, punktKrawedzi } from './namiarCial.js';
import { tekstOdleglosci } from '../naped/kule.js';

const KOLOR_CELU = '#ffb648';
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
  const _napCel = { cel: null, nazwa: '', d: '', dz: NaN, txt: '' };
  const _napKraw = { d: '', txt: '' };
  const _napTag = { bron: '', d: '', txt: '' };
  const _grot = { x: 0, y: 0, a: 0 };
  const _cialoPx = { id: '', x: 0, y: 0, r: 0, krawedz: false };
  // etykiety ciał w tej klatce (unikanie nakładania): x, y — bufory trwałe
  const _etX = new Float64Array(32), _etY = new Float64Array(32), _etS = new Float64Array(32);
  let _etN = 0;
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
    stat: { iff: 0, skan: 0, celNaEkranie: false, celPx: null, celownik: false, celownikPx: null, cialo: null, malych: 0, rysMs: 0 },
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
      ctx.save();
      przytnijDoKadru(kp, s.strefy);
      // 1. skan X: fala (koło na wysokości IMPULSU — nie jedzie w pionie za okrętem) i wyniki przy kontaktach
      const zOkretu = v.zDomyslne;
      if (Number.isFinite(s.zFali)) v.zDomyslne = s.zFali;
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
      N.stat.iff = iff.draw(ctx);
      // 2b. ciała: kropki z nazwą (małe na ekranie), ładowanie namiaru kursorem, oznaczony cel podróży (w kadrze)
      N.stat.cialo = null; N.stat.malych = 0;
      if (s.ciala) rysujCiala(s, s.ciala);
      ctx.restore();
      // cel podróży poza kadrem — grot przy krawędzi (poza przycięciem kopuły: grot leży w pasie krawędzi; panele DOM —
      // napęd, karta celu, przełączniki F2 — dalej wycięte, grot nie wchodzi pod otwarty panel)
      if (s.ciala) { ctx.save(); przytnijDoKadru(0, s.strefy); grotCiala(s, s.ciala); ctx.restore(); }
      // 3. znaczniki krawędzi: wrogowie w walce poza kadrem (cel namierzony — własny grot niżej)
      layout.bottom = s.kokpit || 0;
      layout.project = v.project;
      layout.npcs = sw.npcs;
      layout.tracks = s.tracks || null;
      celBiez = cel;
      ContactMarkers.draw(ctx, W, H, g, s.SensorSystem, s.czas, null, null, layout);
      // 4. cel namierzony
      N.stat.celNaEkranie = false; N.stat.celPx = null;
      if (cel && !cel.dead) rysujCel(s, cel, g, v);
      // 5. celownik przy kursorze
      N.stat.celownik = false;
      if (s.pokazCelownik && s.punkt && s.mysz && s.mysz.nad) N.stat.celownik = rysujCelownik(s, g, v, cel);
      N.stat.rysMs = performance.now() - t0;
    }
  };

  function rysujCel(s, cel, g, v) {
    v.project(cel.x, cel.y, _p, cel.z);
    const m = 40, mk = 72;     // grot celu wewnątrz pasa znaczników krawędzi (36 px) — nie nakłada się na nie
    const naEkranie = _p.depth > 0 && _p.x > m && _p.x < W - m && _p.y > m && _p.y < H - (s.kokpit || m);
    const d = Math.sqrt((cel.x - g.x) ** 2 + (cel.y - g.y) ** 2 + ((cel.z || 0) - (g.z || 0)) ** 2);
    if (naEkranie) {
      const k = v.skalaPrzy(cel.x, cel.y, cel.z);
      const r = Math.max(16, Math.min(0.16 * Math.min(W, H), 0.5 * (cel.dlugosc || 200) * k + 6));
      drawTargetingLockRing(ctx, _p.x, _p.y, r, KOLOR_CELU, 1);
      N.stat.celNaEkranie = true;
      _celPx.x = _p.x; _celPx.y = _p.y; _celPx.r = r; _celPx.krawedz = false; N.stat.celPx = _celPx;
      ctx.save();
      ctx.font = '600 11px Consolas, "Courier New", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.lineJoin = 'round'; ctx.lineWidth = OBRYS_TEKSTU_PX; ctx.strokeStyle = OBRYS_TEKSTU; ctx.fillStyle = KOLOR_CELU;
      const ds = formatRadarDistance(d), dz = Math.round((cel.z || 0) - (g.z || 0)), Nc = _napCel;
      if (Nc.cel !== cel || Nc.nazwa !== cel.nazwa || Nc.d !== ds || Nc.dz !== dz) {
        Nc.cel = cel; Nc.nazwa = cel.nazwa; Nc.d = ds; Nc.dz = dz;
        Nc.txt = `CEL · ${String(cel.nazwa || '').toUpperCase()} · ${ds} · Δz ${znak(dz)}`;
      }
      const txt = Nc.txt;
      ctx.strokeText(txt, _p.x, _p.y + r + 14); ctx.fillText(txt, _p.x, _p.y + r + 14);
      ctx.restore();
      return;
    }
    // poza kadrem (albo za kamerą): grot przy krawędzi w stronę celu od środka kadru
    const ds = formatRadarDistance(d);
    if (_napKraw.d !== ds) { _napKraw.d = ds; _napKraw.txt = `CEL ${ds}`; }
    const gr = grotKrawedzi(_p.x, _p.y, _p.depth, mk, s.kokpit || 0, KOLOR_CELU, _napKraw.txt);
    _celPx.x = gr.x; _celPx.y = gr.y; _celPx.r = 0; _celPx.krawedz = true; N.stat.celPx = _celPx;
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
  function grotKrawedzi(px, py, depth, mk, kp, kolor, txt) {
    punktKrawedzi(px, py, depth, W, H, mk, kp, _grot);
    const x = _grot.x, y = _grot.y, a = _grot.a;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = OBRYS_TEKSTU; ctx.stroke();
    ctx.fillStyle = kolor; ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.font = '600 11px Consolas, "Courier New", monospace';
    ctx.textAlign = Math.cos(a) > 0.3 ? 'right' : Math.cos(a) < -0.3 ? 'left' : 'center';
    ctx.textBaseline = 'middle';
    const lx = x - Math.cos(a) * 22, ly = y - Math.sin(a) * 22;
    ctx.lineJoin = 'round'; ctx.lineWidth = OBRYS_TEKSTU_PX; ctx.strokeStyle = OBRYS_TEKSTU; ctx.strokeText(txt, lx, ly);
    ctx.fillStyle = kolor; ctx.fillText(txt, lx, ly);
    ctx.restore();
    return _grot;
  }

  /** Napis ciała (trwały na rzucie): nazwa i odległość — budowany przy zmianie odległości w panelu. */
  function napisCiala(r, lot) {
    const d = r.cel ? r.cel.odleglosc : NaN;
    if (!Object.is(r._d, d) || r._lot !== lot) {
      // odległość odświeża napęd ~10 Hz — napis tylko wtedy (bez łańcuchów co klatkę)
      const ds = tekstOdleglosci(d);
      r._d = d; r._lot = lot; r._txt = `${String(r.nazwa).toUpperCase()} · ${ds}${lot ? ' · LOT' : ''}`; r._krotki = `${r.nazwa} ${ds}`; }
    return r._txt;
  }

  /** Napis z pełnym ciemnym obrysem; `alfa` przygasza tylko wypełnienie (na jasnym tle obrys trzyma kształt liter). */
  function napis(txt, x, y, kolor, alfa, wyrownanie = 'center', rozmiar = 11) {
    ctx.save();
    ctx.font = `600 ${rozmiar}px Consolas, "Courier New", monospace`;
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

  /** Pierścień wokół ciała: tło (pełne koło, słabe) i łuk `ladunek` (0…1) od góry zgodnie z zegarem. */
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

  /**
   * Etykieta w miejscu wolnym od wcześniejszych etykiet tej klatki (inaczej — bez napisu). (x, y) — środek napisu,
   * `szer` — szerokość (10 px Consolas ≈ 6 px na znak).
   */
  function etykietaWolna(x, y, szer) {
    for (let k = 0; k < _etN; k++) if (Math.abs(_etY[k] - y) < 13 && Math.abs(_etX[k] - x) < (szer + _etS[k]) / 2 + 6) return false;
    if (_etN < _etX.length) { _etX[_etN] = x; _etY[_etN] = y; _etS[_etN] = szer; _etN++; }
    return true;
  }
  /** Środek napisu z punktu zaczepienia i wyrównania. */
  const srodekNapisu = (x, wyr, szer) => (wyr === 'left' ? x + szer / 2 : wyr === 'right' ? x - szer / 2 : x);

  /** Mały grot ciała poza kadrem (przy krawędzi): kierunek, nazwa; pod kursorem — pierścień ładowania. */
  function grotMaly(r, alfa, ladunek, pod) {
    const k = r.kraw;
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
    const sz = 6 * r.nazwa.length;
    if (pod || etykietaWolna(srodekNapisu(lx, wyr, sz), ly, sz)) napis(r.nazwa, lx, ly, '#cfefff', pod ? 1 : alfa, wyr, 10);
  }

  /** Ciała: kropki z nazwą (małe w kadrze), groty poza kadrem, ładowanie pod kursorem, oznaczony cel podróży. */
  function rysujCiala(s, C) {
    const T = NAMIAR_CIAL, nc = C.nc, mx = s.mysz?.x ?? -1e9, my = s.mysz?.y ?? -1e9;
    _etN = 0;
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
      const pr = Math.max(r.rp + 8, 18);
      // małe ciało: kropka + nazwa (stała mała etykieta albo tylko przy kursorze — `NAMIAR_CIAL.etykiety`)
      if (r.rp < T.malePx && !wybrany && !pod) {
        N.stat.malych++;
        const blisko = Math.sqrt((mx - r.x) ** 2 + (my - r.y) ** 2) < T.blizejPx;
        ctx.save();
        ctx.fillStyle = OBRYS_TEKSTU;
        ctx.beginPath(); ctx.arc(r.x, r.y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = blisko ? 0.95 : 0.6;
        ctx.fillStyle = KOLOR_PODROZY;
        ctx.beginPath(); ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        const sz = 6 * r.nazwa.length;
        if ((T.etykiety === 'stale' || blisko) && etykietaWolna(r.x + 7 + sz / 2, r.y, sz)) napis(r.nazwa, r.x + 7, r.y, '#cfefff', blisko ? 0.95 : 0.6, 'left', 10);
      }
      if (wybrany) {
        pierscien(r.x, r.y, pr, 1, 1, true);
        const txt = napisCiala(r, lot);
        napis(txt, r.x, r.y - pr - 16, KOLOR_PODROZY, 1);
        if (pod && !C.podroz) napis('PPM — LEĆ', r.x, r.y + pr + 16, KOLOR_PODROZY, 0.9, 'center', 10);
        _cialoPx.id = r.id; _cialoPx.x = r.x; _cialoPx.y = r.y; _cialoPx.r = pr; _cialoPx.krawedz = false; N.stat.cialo = _cialoPx;
      } else if (pod) {
        pierscien(r.x, r.y, pr, nc.ladunek, 1, false);
        napis(r.nazwa, r.x, r.y - pr - 14, '#cfefff', 0.95);
      } else if (r.id === nc.zanik && nc.zanikLadunek > 0) {
        pierscien(r.x, r.y, pr, nc.zanikLadunek, Math.min(1, nc.zanikLadunek * 1.5), false);
      }
    }
  }

  /** Oznaczony cel podróży poza kadrem (albo za kamerą) — grot przy krawędzi. */
  function grotCiala(s, C) {
    for (let i = 0; i < C.rzuty.length; i++) {
      const r = C.rzuty[i];
      if (r.id !== C.wybrany || r.wKadrze) continue;
      napisCiala(r, r.id === C.lot);
      const gr = grotKrawedzi(r.x, r.y, r.depth, 72, s.kokpit || 0, KOLOR_PODROZY, r._krotki);
      _cialoPx.id = r.id; _cialoPx.x = gr.x; _cialoPx.y = gr.y; _cialoPx.r = 0; _cialoPx.krawedz = true; N.stat.cialo = _cialoPx;
    }
  }

  function rysujCelownik(s, g, v, cel) {
    // punkt celowania kroku 3 (scena) → px kadru; za kamerą — bez celownika
    const P = s.punkt;
    v.projectScene(P[0], P[1], P[2], _q);
    if (!(_q.depth > 0)) return false;
    const mx = _q.x, my = _q.y;
    _ro.scale = Math.max(0.8, Math.min(1.6, H / 1080));
    const dx = P[0] - g.x, dy = P[1] + g.y, dz = P[2] - (g.z || 0);
    _ro.distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    _ro.cold = !!s.bronZimna;
    // wieże grupy w ręku: moduł walki może podać `celownik = { wieze: [{ state, progress, left }] }` (krok 3 dziś nie podaje)
    const w = s.walka?.celownik;
    let n = 0;
    _ring.length = 0;
    if (w && Array.isArray(w.wieze)) { for (let i = 0; i < w.wieze.length; i++) _ring.push(w.wieze[i]); n = _ring.length; }
    const bron = s.walka?.wReku || NAZWA_BRONI[s.bron] || '';
    const ds = cel ? formatRadarDistance(Math.sqrt((cel.x - g.x) ** 2 + (cel.y - g.y) ** 2 + ((cel.z || 0) - (g.z || 0)) ** 2)) : '';
    if (_napTag.bron !== bron || _napTag.d !== ds) { _napTag.bron = bron; _napTag.d = ds; _napTag.txt = ds ? `${bron} · CEL ${ds}` : bron; }
    _ro.tag = _napTag.txt;
    _ro.tagColor = cel ? KOLOR_CELU : '';
    drawWeaponReticle(ctx, mx, my, _ring, n, _ro);
    N.stat.celownikPx = _cpx; _cpx.x = mx; _cpx.y = my;
    return true;
  }

  return N;
}

/** Hak `wolnyRzut`: px celu w obu kamerach (narzędzia i testy). */
export function rzutEncji(widok, e, out = { x: 0, y: 0, depth: 1 }) {
  return widok.project(e.x, e.y, out, e.z || 0);
}
