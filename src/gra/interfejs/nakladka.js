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
import { createIffMarkers, IFF_HOSTILE, IFF_FRIENDLY, IFF_NEUTRAL } from '../../ui/iffMarkers.js';
import { ContactMarkers } from '../../ui/contactMarkers.js';
import { drawWeaponReticle } from '../../ui/weaponReticle.js';
import { drawTargetingLockRing } from '../../ui/targetingReticles.js';
import { formatRadarDistance } from '../../ui/radar/radarConfig.js';
import { opisEncji } from './encje.js';

const KOLOR_CELU = '#ffb648';
const NAZWA_BRONI = Object.freeze({ lekka: 'TEMPEST', ciezka: 'YAMATO L', rakieta: 'RAKIETA' });
const znak = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

export function utworzNakladke(kanwa) {
  const ctx = kanwa.getContext('2d');
  const scan = createScanOverlay();
  const iff = createIffMarkers();
  const _p = { x: 0, y: 0, depth: 1 }, _q = { x: 0, y: 0, depth: 1 };
  const _ring = [];
  const _cpx = { x: 0, y: 0 };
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
    stat: { iff: 0, skan: 0, celNaEkranie: false, celPx: null, celownik: false, celownikPx: null, rysMs: 0 },
    /** Rozmiar kanwy z okna (CSS px) i DPR. */
    rozmiar(w, h, d = 1) {
      dpr = Math.max(1, Math.min(2, d || 1)); W = w; H = h;
      const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
      if (kanwa.width !== bw || kanwa.height !== bh) { kanwa.width = bw; kanwa.height = bh; }
    },
    /**
     * Rysunek klatki. s = { widok, swiat, namiar, skaner, czas, mysz { x, y, nad }, bron, walka, kokpit (dolny margines
     * px), tracks, SensorSystem, pokazCelownik, punkt (punkt celowania — scena [3] albo null) }.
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
      // 1. skan X: fala (koło na wysokości okrętu) i wyniki przy kontaktach
      N.stat.skan = scan.draw(ctx, v);
      // 2. kwadraty IFF (bez gracza, wraków, części i celu namierzonego — ten ma pierścień namiaru)
      iff.begin(v);
      for (let i = 0; i < sw.npcs.length; i++) {
        const e = sw.npcs[i];
        if (e.dead || e.isWreck || e === cel) continue;
        const aff = e.strona === 'wrog' ? IFF_HOSTILE : (e.strona === 'sojusznik' ? IFF_FRIENDLY : IFF_NEUTRAL);
        iff.add(e.x, e.y, 0.5 * e.dlugosc, aff, false, e.z);
      }
      N.stat.iff = iff.draw(ctx);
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
      N.stat.celNaEkranie = true; N.stat.celPx = { x: _p.x, y: _p.y, r };
      ctx.save();
      ctx.font = '600 11px Consolas, "Courier New", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.fillStyle = KOLOR_CELU;
      const txt = `CEL · ${String(cel.nazwa || '').toUpperCase()} · ${formatRadarDistance(d)} · Δz ${znak(Math.round((cel.z || 0) - (g.z || 0)))}`;
      ctx.strokeText(txt, _p.x, _p.y + r + 14); ctx.fillText(txt, _p.x, _p.y + r + 14);
      ctx.restore();
      return;
    }
    // poza kadrem (albo za kamerą): grot przy krawędzi w stronę celu od środka kadru
    let dx = _p.x - W / 2, dy = _p.y - H / 2;
    if (!(_p.depth > 0)) { dx = -dx; dy = -dy; }
    if (Math.abs(dx) + Math.abs(dy) < 1e-6) dy = -1;
    const dol = Math.max(mk, (s.kokpit || 0) + 36);
    const kx = (W / 2 - mk) / Math.max(1e-6, Math.abs(dx));
    const ky = (dy > 0 ? (H / 2 - dol) : (H / 2 - mk)) / Math.max(1e-6, Math.abs(dy));
    const k = Math.min(kx, ky);
    const x = W / 2 + dx * k, y = H / 2 + dy * k, a = Math.atan2(dy, dx);
    N.stat.celPx = { x, y, r: 0, krawedz: true };
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.stroke();
    ctx.fillStyle = KOLOR_CELU; ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.font = '600 11px Consolas, "Courier New", monospace';
    ctx.textAlign = Math.cos(a) > 0.3 ? 'right' : Math.cos(a) < -0.3 ? 'left' : 'center';
    ctx.textBaseline = 'middle';
    const lx = x - Math.cos(a) * 22, ly = y - Math.sin(a) * 22;
    const txt = `CEL ${formatRadarDistance(d)}`;
    ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(txt, lx, ly);
    ctx.fillStyle = KOLOR_CELU; ctx.fillText(txt, lx, ly);
    ctx.restore();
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
    // wieże grupy w ręku: moduł walki (krok 3) — `walka.celownik = { wieze: [{ state, progress, left }], n }`
    const w = s.walka?.celownik;
    let n = 0;
    _ring.length = 0;
    if (w && Array.isArray(w.wieze)) { for (const t of w.wieze) _ring.push(t); n = _ring.length; }
    const bron = s.walka?.wReku || NAZWA_BRONI[s.bron] || '';
    _ro.tag = cel ? `${bron} · CEL ${formatRadarDistance(Math.sqrt((cel.x - g.x) ** 2 + (cel.y - g.y) ** 2 + ((cel.z || 0) - (g.z || 0)) ** 2))}` : bron;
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
