// WYBRANE — mapa układu w skali 1:1. Zamiast całego układu upchanego w jednym kadrze: gracz zaczyna przy swojej planecie, która wypełnia ekran, i sam
// oddala się aż po Neptuna. Odległości i wielkości są prawdziwe, także na linijce na dole, więc widać, ile jest pustki między celami.
import { C, scena3d } from './barwy.js';
import { CELE, cialo, naTekst } from '../dane.js';
import { napis } from '../kroj.js';
import { PAS_KM, UKLAD } from '../uklad-dane.js';
import { B, K, granice, kroj, skalaUI, skos, tekst, wielokat, wstaw } from './mars-rys.js';
import { STRONA, ZLOTO } from './wybor-znaki.js';
import { godlo, kreska } from './terra-nova-rysik.js';

const U = (v) => `calc(${v}*var(--u))`, OBW = 'rgba(6,2,4,.88)', NEPTUN = Math.hypot(UKLAD.neptune.x, UKLAD.neptune.y);
export const cssMapyWybranej = `
.ekr.mapa{background:none}
.mapa .wm-pole{position:absolute;inset:0;cursor:grab;touch-action:none}.mapa .wm-pole.lapie{cursor:grabbing}.mapa .wm-pole.cel{cursor:pointer}
.wm-karta{position:absolute;right:calc(var(--mx) + ${U(40)});bottom:${U(36)};width:${U(500)};pointer-events:none}.wm-karta button{pointer-events:auto}
.wm-karta>.n{font-size:${U(50)};line-height:1;white-space:nowrap;filter:drop-shadow(0 0 ${U(5)} #060204)}.wm-karta>.o{margin:${U(16)} 0 ${U(18)};display:grid;grid-template-columns:auto 1fr;gap:${U(4)} ${U(16)};font-size:${U(18)};line-height:1.25;text-shadow:0 0 ${U(4)} #060204,0 0 ${U(2)} #060204,0 0 ${U(8)} #060204}.wm-karta>.o span{color:#e6cbc0}.wm-karta>.o b{font-weight:600}
.mapa .wm-karta .wielki{height:${U(92)};width:100%}
.wm-gorny{position:absolute;left:calc(var(--mx) + ${U(40)});bottom:${U(150)};display:flex;align-items:center;gap:${U(8)}}
.wm-kto{position:absolute;left:calc(var(--mx) + ${U(40)});top:${U(32)};font-size:${U(16)};font-weight:600;color:#e6cbc0;text-shadow:0 0 ${U(4)} #060204,0 0 ${U(2)} #060204;white-space:nowrap}.wm-kto .kl{color:#ffb55e;margin-right:${U(7)}}.wm-kto button{margin-right:${U(22)}}.wm-kto button:hover{color:#fff}
.wm-czeka{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:${U(20)};color:#e6cbc0;pointer-events:none;transition:opacity .5s}
`;

/** Odległość tekstem jak w grze: metry, kilometry, tysiące i miliony kilometrów. */
export const dystans = (km) => (km < 1 ? 'na miejscu' : km < 1000 ? `${naTekst(km)} km` : km < 1e6 ? `${naTekst(km / 1000, km < 1e4 ? 1 : 0)} tys. km` : `${naTekst(km / 1e6, 2)} mln km`);
/** Floty: strona, liczba okrętów i miejsce w układzie [km]. */
const FLOTY = [['Straż orbity', 'swoj', 6, [UKLAD.earth.x - 9500, UKLAD.earth.y + 5200, 0]], ['Konwój', 'neutralny', 4, [340000, -660000, 0]], ['Patrol', 'wrog', 3, [400000, -860000, 0]], ['Kupcy', 'neutralny', 2, [-150000, 800000, 0]], ['Rajd', 'wrog', 5, [620000, -1100000, 0]]];
const DUZE = { saturn: 8.8, uranus: 6.6, pas: 0, start: 0 };

/** Układ 3D raz na stronę: przełączanie stylu nie wczytuje planet od nowa. */
let _uklad = null;
const ukladRaz = () => (_uklad ??= import('../uklad3d.js').then(({ Uklad3D }) => new Uklad3D().wczytaj()).catch((e) => { _uklad = null; throw e; }));

export function mapa({ korzen, S, P }) {
  korzen.innerHTML = `<div class="wm-pole"></div><canvas></canvas><div class="wm-czeka">Wczytuję planety</div><div class="wm-kto"><button data-a="wroc"><span class="kl">Esc</span>Wróć</button><button data-a="b"><span class="kl">B</span>Poprzedni cel</button><button data-a="n"><span class="kl">N</span>Następny cel</button></div>
    <div class="wm-gorny"><button class="segm" data-a="ja">Mój okręt</button><button class="segm" data-a="caly">Cały układ</button></div><div class="wm-karta"><div class="n"></div><div class="o"></div><button class="wielki" data-a="lec"><span class="w"><span class="n2"></span><span class="k">Enter</span></span></button></div>`;
  const $ = (s) => korzen.querySelector(s), c = $('canvas'), pole = $('.wm-pole'); $('.wielki .n2').className = 'n';
  const Z = UKLAD.earth, M = UKLAD.mars, start = [Z.x + Z.port.x, Z.y + Z.port.y, 0]; let uk = null, ja = S.mapaJa ?? (S.id === 'mars' ? [M.x - M.R - 650, M.y, 0] : start.slice()), wybor = null, nad = null, ruch = null, trasa = null, bylT = 0, t = 0, pudla = [], linijka = [], tryb = 'cel';
  const pkt = (id) => (id === 'start' ? start : id === 'pas' ? PAS_KM.cel : [UKLAD[id].x, UKLAD[id].y, 0]), prom = (id) => (UKLAD[id]?.R || 0), odJa = (id, ja = S.podroz && trasa ? trasa.p : miejsceMoje()) => { const p = pkt(id); if (id === 'pas') { const r = Math.hypot(ja[0], ja[1]); return Math.max(0, r < PAS_KM.od ? PAS_KM.od - r : r - PAS_KM.do); } return Math.max(0, Math.hypot(p[0] - ja[0], p[1] - ja[1], p[2] - ja[2]) - prom(id)); };
  function miejsceMoje() { return ja; }
  /** Planeta, przy której stoi gracz (albo null w pustce). */
  const przy = () => { let n = null, d = 1e9; for (const [id, q] of Object.entries(UKLAD)) { const e = Math.hypot(q.x - ja[0], q.y - ja[1]) / q.R; if (e < 3 && e < d) { d = e; n = id; } } return n; };

  /** Dokąd leci kamera, żeby pokazać cel: planeta oświetlona z boku, ring wzdłuż obręczy, pas ze środka skał. */
  function widok(id, blisko = 1) {
    if (id === 'start') { const a = Math.atan2(Z.port.y, Z.port.x); return [start, 5200, a + Math.PI / 2 + .62, .2]; } if (id === 'pas') { const a = Math.atan2(PAS_KM.cel[1], PAS_KM.cel[0]); return [PAS_KM.cel, 2900, a + 2.3, .16]; }
    const q = UKLAD[id], sl = Math.atan2(-q.y, -q.x), a = [sl + 1.08 + Math.PI, sl - 1.08 + Math.PI], r = (x) => Math.abs(((x - uk.az + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return [pkt(id), q.R * (DUZE[id] || 5.4) * blisko, r(a[0]) < r(a[1]) ? a[0] : a[1], id === 'saturn' ? .13 : .16];
  }
  /** Własny okręt przy swojej planecie: z tylu stron, z których go widać, ta, gdzie w kadrze jest też cel podróży, a planeta ma ładny cień. */
  function widokMoj(id) {
    const q = UKLAD[id], odl = q.R * (DUZE[id] || 5.4) * .78, sl = Math.atan2(-q.y, -q.x), a = Math.atan2(ja[1] - q.y, ja[0] - q.x), T = pkt(S.miejsce), c2 = Math.atan2(T[1] - q.y, T[0] - q.x), roz = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y))), pol = Math.atan(Math.tan(17 * Math.PI / 180) * P.W / P.H) * .86, kula = Math.asin(q.R / odl) + .035; let naj = sl + 1.2, nk = -1e9;
    for (let i = 0; i < 180; i++) { const k = i / 180 * Math.PI * 2, wj = roz(k, a), wc = roz(k + Math.PI, c2), f = roz(k, sl), w = (wj < 1.72 ? 3 : -6 * (wj - 1.72)) + (S.miejsce === id || S.miejsce === 'start' ? 0 : wc > kula && wc < pol ? 2.6 : -Math.min(1.5, Math.abs(wc - (kula + pol) / 2))) - 1.5 * Math.abs(f - 1.15) - (f > 2.1 ? 2 : 0); if (w > nk) { nk = w; naj = k; } } return [pkt(id), odl, naj + Math.PI, .17];
  }
  const lec = (w, czas) => uk.lec(...w, czas ?? uk.czasLotu(w[0], w[1]));
  const calosc = () => { const pros = P.W / P.H, odl = Math.max(3.2e6 / (.3057 * Math.min(pros, 2.6)), 4.3e6), srodek = [0, -1.2e5, 0], s = skalaUI(P), L = Object.keys(UKLAD).filter((id) => id !== 'luna').map(pkt); let naj = uk.az, nk = -1e12;
    // obrót, przy którym planety i ich podpisy stoją najdalej od siebie, a żadna nie wpada pod kartę celu ani za skraj
    for (let i = 0; i < 120; i++) { const az = i / 120 * Math.PI * 2, R = L.map((q) => uk.rzutZ(q, srodek, odl, az, .5)); let w = -.25 * Math.abs(Math.atan2(Math.sin(az - uk.az), Math.cos(az - uk.az))); R.forEach((a, k) => { if (a.x < margines() + 50 * s || a.x > P.W - margines() - 130 * s || a.y < 90 * s || a.y > P.H - 220 * s || (a.x > P.W - margines() - 660 * s && a.y > P.H - 380 * s)) w -= 3; for (let j = 0; j < k; j++) w += Math.min(1, Math.max(Math.abs(a.x - R[j].x) / (130 * s), Math.abs(a.y - R[j].y) / (52 * s))); }); if (w > nk) { nk = w; naj = az; } }
    tryb = 'caly'; lec([srodek, odl, naj, .5]); };
  const doMnie = () => { tryb = 'ja'; const p = przy(); if (p) lec(widokMoj(p)); else lec([ja, 9e4, uk.az, .22]); };
  const min = () => { const p = Object.values(uk.ciala).find((q) => Math.hypot(q.p[0] - uk.cel[0], q.p[1] - uk.cel[1]) < q.R * 1.5); return p ? p.R * 1.55 : 700; };
  /** Okręt już jest przy wybranym celu — nie ma dokąd lecieć. */
  const naMiejscu = () => !S.podroz && odJa(S.miejsce) < Math.max(60, prom(S.miejsce) * .35);
  const jazda = S.naLec = () => { if (!naMiejscu()) S.akcja('lec'); };

  const start3d = async () => {
    try { uk = await ukladRaz(); uk.lot = null; uk._odl = null; uk.mgla(scena3d().mgla); uloz(); wybor = S.miejsce; const p = przy() || 'earth', w = widokMoj(p); uk.cel = ja.slice(); uk.odl = 900; uk.az = w[2] + .5; uk.el = .1; uk.krok(0); lec(w, 2.6); tryb = 'ja'; $('.wm-czeka').style.opacity = 0; } catch (e) { console.error(e); $('.wm-czeka').textContent = `Nie udało się wczytać mapy: ${e.message}`; }
  };
  const margines = () => Math.max(0, P.x0 * .42);
  function uloz() { korzen.style.setProperty('--mx', `${margines()}px`); if (!uk) return; uk.kadr(P.W, P.H, .47, .46); uk.obraz.postaw(P.kadr, P.W, P.H, P.sk); }
  function wybierz(id) { if (S.miejsce !== id) S.akcja('miejsce', id); else if (uk && tryb !== 'cel') { tryb = 'cel'; lec(widok(id)); } }

  // ---- mysz: przeciąganie obraca, kółko oddala, klik w planetę albo w jej nazwę wybiera
  const trafiony = (p) => { for (const q of pudla) if (p.x > q.r[0] && p.x < q.r[2] && p.y > q.r[1] && p.y < q.r[3]) return q.id; for (const q of linijka) if (Math.abs(p.x - q.x) < q.w && Math.abs(p.y - q.y) < q.h) return q.id; let n = null, d = 1e9; if (uk) for (const id of CELE) { const w = pkt(id), e = uk.rzut(...w), r = Math.max(uk.ciala[id]?.px || 0, 16 * skalaUI(P)), k = Math.hypot(e.x - p.x, e.y - p.y); if (e.przed && k < r && e.d < d) { d = e.d; n = id; } } return n; };
  pole.addEventListener('pointerdown', (e) => { if (e.button) return; const p = P.punkt(e); ruch = { x: p.x, y: p.y, szedl: 0 }; pole.classList.add('lapie'); try { pole.setPointerCapture(e.pointerId); } catch { /* zdarzenie z narzędzia */ } });
  pole.addEventListener('pointermove', (e) => { const p = P.punkt(e); if (ruch) { ruch.szedl += Math.hypot(p.x - ruch.x, p.y - ruch.y); if (uk && ruch.szedl > 4) uk.obroc(p.x - ruch.x, p.y - ruch.y); ruch.x = p.x; ruch.y = p.y; return; } nad = trafiony(p); pole.classList.toggle('cel', !!nad); });
  pole.addEventListener('pointerup', (e) => { const r = ruch; ruch = null; pole.classList.remove('lapie'); if (r && r.szedl <= 4) { const id = trafiony(P.punkt(e)); if (id) wybierz(id); } });
  pole.addEventListener('pointercancel', () => { ruch = null; pole.classList.remove('lapie'); }); pole.addEventListener('pointerleave', () => { nad = null; });
  pole.addEventListener('wheel', (e) => { e.preventDefault(); uk?.kolko(e.deltaY, min()); }, { passive: false });
  korzen.addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.a; if (a === 'lec') jazda(); else if (a === 'wroc') S.akcja('ekran', 'walka'); else if (a === 'n') S.akcja('nastepneMiejsce', 1); else if (a === 'b') S.akcja('nastepneMiejsce', -1); else if (uk && a === 'ja') doMnie(); else if (uk && a === 'caly') calosc(); });

  // ---- rysunek nad planetami: orbity, trasa, podpisy, linijka
  function linia(g, L, w, barwa, alfa = 1) { g.lineWidth = w; g.strokeStyle = barwa; g.globalAlpha = alfa; g.beginPath(); let pisze = false; for (const e of L) { if (!e.przed || e.x < -4000 || e.x > P.W + 4000 || e.y < -4000 || e.y > P.H + 4000 || uk.zaslania(e)) { pisze = false; continue; } if (pisze) g.lineTo(e.x, e.y); else g.moveTo(e.x, e.y); pisze = true; } g.stroke(); g.globalAlpha = 1; }
  /** Orbita: gęsto przy oku, rzadko po drugiej stronie układu. */
  function orbita(r) { const o = uk.oko, a0 = Math.atan2(o[1], o[0]), d = Math.max(400, Math.hypot(Math.hypot(o[0], o[1]) - r, o[2])) / r * .12, K2 = []; for (let x = d; x < Math.PI; x *= 1.16) K2.push(x); K2.push(Math.PI); const L = [...K2].reverse().map((x) => a0 - x).concat([a0], K2.map((x) => a0 + x)), w = []; for (let i = 0; i < L.length; i++) { w.push(uk.rzut(Math.cos(L[i]) * r, Math.sin(L[i]) * r, 0)); const n = L[i + 1]; if (n !== undefined && n - L[i] > .05) for (let x = L[i] + .05; x < n; x += .05) w.push(uk.rzut(Math.cos(x) * r, Math.sin(x) * r, 0)); } return w; }
  function rysuj(g, s) {
    for (const q of Object.values(uk.ciala)) { const e = uk.rzut(...q.p); q.ekran = e.przed ? e : null; } g.lineCap = 'round'; const cel = S.miejsce, w = 1.25 * s, blisko = granice(1.6 - uk.odl / 3e4, 0, 1);
    for (const [id, q] of Object.entries(UKLAD)) { if (id === 'luna') continue; const wyb = id === cel || (cel === 'start' && id === 'earth'); linia(g, orbita(Math.hypot(q.x, q.y)), wyb ? w * 1.35 : w, wyb ? B.zar : B.kosc, (wyb ? .62 : .24) * (1 - blisko * .45)); }
    // trasa od gracza do celu
    const A = S.podroz && trasa ? trasa.A0 : ja, T = pkt(S.podroz ? S.podroz.cel : cel), n = 80, L = [], dT = Math.hypot(T[0] - A[0], T[1] - A[1]), kon = Math.max(0, 1 - (uk.ciala[S.podroz ? S.podroz.cel : cel]?.rys || 0) * 1.03 / (dT || 1)); if (dT > Math.max(2000, 3 * prom(S.podroz ? S.podroz.cel : cel))) { for (let i = 0; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k) * kon; L.push(uk.rzut(A[0] + (T[0] - A[0]) * e, A[1] + (T[1] - A[1]) * e, 0)); } g.setLineDash([]); linia(g, L, 5 * s, OBW, .7); g.setLineDash([13 * s, 8 * s]); g.lineDashOffset = -t * 34 * s; linia(g, L, 2.3 * s, B.zar, 1); g.setLineDash([]); }
    podpisy(g, s); podzialka(g, s);
  }
  function podpisy(g, s) {
    const pJa = S.podroz && trasa ? trasa.p : ja, eJa = uk.rzut(...pJa); let przyMnie = ''; pudla = []; const zaj = [[P.W - margines() - 560 * s, P.H - 330 * s, P.W, P.H], [0, P.H - 190 * s, P.W - margines() - 540 * s, P.H]], L = [], cel = S.miejsce;
    for (const id of CELE) {
      const q = uk.ciala[id], e = id === 'start' || id === 'pas' ? uk.rzut(...pkt(id)) : q.ekran; if (!e?.przed || e.x < -60 || e.x > P.W + 60 || e.y < -60 || e.y > P.H + 60) continue; const px = q?.px || 0; if (id === 'start' && uk.ciala.earth.px < 40 * s) continue; const wazny = id === cel || id === nad; if (id === 'luna' && Math.hypot(e.x - uk.ciala.earth.ekran?.x, e.y - uk.ciala.earth.ekran?.y) < (wazny ? 8 : 70) * s) continue; if (id === 'pas' && !wazny && uk.odl > 7e5) continue;
      if (id !== cel && px < 14 * s && Math.hypot(e.x - eJa.x, e.y - eJa.y) < 16 * s) { przyMnie = cialo(id).nazwa; continue; }   // okręt stoi przy tej planecie: jeden podpis zamiast dwóch
      if (uk.zaslania(e, id === 'start' || id === 'pas' ? .99 : 1 - (q.rys + 1) / Math.max(q.dal, q.rys * 1.001))) continue; if (px > P.H * .3 && id !== cel && id !== nad && id !== przy()) continue; const wyb = id === cel; if (wyb && px > P.H * .2) continue; L.push({ id, x: e.x, y: e.y, px, waga: (wyb ? 0 : id === nad ? 1 : 2) + e.d * 1e-9, n: cialo(id).nazwa, d: dystans(odJa(id)), wyb });
    }
    { const p = pJa, e = eJa; if (e.przed) { const st = !uk.zaslania(e, .99); L.push({ id: null, x: e.x, y: e.y, px: 7 * s, waga: -1, n: 'Mój okręt', d: S.podroz ? `do celu ${dystans(Math.max(0, Math.hypot(pkt(S.podroz.cel)[0] - p[0], pkt(S.podroz.cel)[1] - p[1]) - prom(S.podroz.cel)))}` : przyMnie, ja: true, st }); } }
    for (const k of uk.male) if (k.widac) { const e = uk.rzut(...k.p), px = k.R * uk.f / k.dal; if (e.przed && !uk.zaslania(e)) L.push({ id: null, x: e.x, y: e.y, px, waga: 5, n: k.nazwa, d: '', maly: true }); }
    for (const [n, st, ile, p] of FLOTY) { const e = uk.rzut(...p); if (e.przed && e.x > 0 && e.x < P.W && e.y > 0 && e.y < P.H && !uk.zaslania(e)) L.push({ id: null, x: e.x, y: e.y, px: 0, waga: 4, n: `${n}, ${ile}`, d: '', flota: st }); }
    for (const q of L) { const r = Math.max(q.px, 6 * s); if (r < 80 * s) zaj.push([q.x - r, q.y - r, q.x + r, q.y + r]); }
    const nogi = [], styka = (z, r) => z[0] < r[2] && z[2] > r[0] && z[1] < r[3] && z[3] > r[1];   // podpisy razem z kreskami: kreska nie może przeciąć cudzego napisu
    for (const q of L.sort((a, b) => a.waga - b.waga)) {
      const m = q.maly || q.flota, px = (m ? 15 : q.wyb || q.id === nad ? 21 : 17.5) * s; g.font = `condensed 600 ${px}px Bahnschrift`; const a = g.measureText(q.n).width; g.font = `condensed 600 ${14.5 * s}px Bahnschrift`; const b = q.d ? g.measureText(q.d).width : 0, sz = Math.max(a, b) + 6 * s, wy = (q.d ? 35 : 18) * s, duza = q.px > 46 * s, k = duza ? .72 : 0, bx = q.x + (duza ? q.px * Math.sin(k) : 0), by = q.y - (duza ? q.px * Math.cos(k) : q.px) - 3 * s; let ok = null;
      for (const luz of m ? [false] : [false, true]) { for (const h of m ? [16, 34, 56] : [30, 56, 84, 112, 142, 176]) { for (const zn of [1, -1]) { const x = zn > 0 ? bx + 7 * s : bx - 7 * s - sz, y = by - h * s - 4 * s, r = [x - 3 * s, y - 4 * s, x + sz, y + wy]; if (r[0] < 6 || r[2] > P.W - 6 || r[1] < 60 * s || zaj.some((z) => styka(z, r))) continue; const noga = [bx - 2.5 * s, y, bx + 2.5 * s, by - 6 * s]; if (!luz && nogi.some((z) => styka(z, noga) || styka(z, r))) continue; ok = { x, y, r, h, zn, noga }; break; } if (ok) break; } if (ok) break; }
      const barwa = q.wyb ? B.zar : q.flota ? STRONA[q.flota] : q.ja ? '#fff' : q.id === nad ? '#fff' : B.kosc; if (q.flota) godlo(g, q.flota, q.x, q.y, 6.2 * s, { u: s, obw: 1.8 }); if (q.ja) { if (q.st !== false) { g.save(); g.translate(q.x, q.y); g.beginPath(); g.arc(0, 0, 10 * s, 0, 7); g.lineWidth = 5 * s; g.strokeStyle = OBW; g.stroke(); g.lineWidth = 2.2 * s; g.strokeStyle = '#fff'; g.stroke(); wielokat(g, [0, -5.5 * s, 4.6 * s, 4.4 * s, 0, 2 * s, -4.6 * s, 4.4 * s]); g.fillStyle = B.zar; g.fill(); g.restore(); } } else if (!q.flota && !q.maly && q.px < 9 * s) { g.beginPath(); g.arc(q.x, q.y, q.px + 5 * s, 0, 7); g.lineWidth = 1.4 * s; g.strokeStyle = barwa; g.globalAlpha = .8; g.stroke(); g.globalAlpha = 1; }
      if (!ok) continue; zaj.push(ok.r); nogi.push(ok.r, ok.noga); if (q.id) pudla.push({ id: q.id, r: ok.r }); kreska(g, [[bx, by - (q.ja ? 8 * s : 0)], [bx, ok.y + 2 * s]], s, barwa, 1.3, 1.3); const o = { waga: 600, obw: 2.8 * s, os: ok.zn > 0 ? 'left' : 'right' }, X = ok.zn > 0 ? ok.x : ok.x + sz; tekst(g, q.n, X, ok.y + 13 * s, px, { ...o, barwa }); if (q.d) tekst(g, q.d, X, ok.y + 30 * s, 14.5 * s, { ...o, barwa: q.wyb ? B.plomien : C('#e6cbc0') });
    }
  }
  /** Linijka: odległość od Słońca bez ściskania. Klamra pokazuje, jaki kawałek układu widać teraz na ekranie. */
  function podzialka(g, s) {
    const x0 = margines() + 44 * s, x1 = P.W - margines() - 600 * s, y = P.H - 62 * s, X = (r) => x0 + (x1 - x0) * r / (NEPTUN * 1.012), ra = (p) => Math.hypot(p[0], p[1]); linijka = [];
    const cien = g.createLinearGradient(0, P.H - 170 * s, 0, P.H); cien.addColorStop(0, C('rgba(6,2,4,0)')); cien.addColorStop(.6, C('rgba(6,2,4,.62)')); cien.addColorStop(1, C('rgba(6,2,4,.8)')); g.fillStyle = cien; g.fillRect(0, P.H - 170 * s, P.W, 170 * s);
    g.fillStyle = C('rgba(255,240,230,.4)'); g.fillRect(x0, y - .8 * s, x1 - x0, 1.6 * s); g.fillStyle = C('rgba(214,170,140,.34)'); skos(g, X(PAS_KM.od), y - 5 * s, X(PAS_KM.do) - X(PAS_KM.od), 10 * s); g.fill();
    // co widać: od–do w tej samej skali
    const pol = uk.odl * Math.tan(17 * Math.PI / 180) * Math.min(P.W / P.H, 2.4), sr = ra(uk.cel), a = granice(X(Math.max(0, sr - pol)), x0, x1), b = granice(X(sr + pol), x0, x1); { const w = Math.max(5 * s, b - a), x = (a + b) / 2 - w / 2; g.fillStyle = C('rgba(255,240,230,.13)'); g.fillRect(x, y - 15 * s, w, 30 * s); g.fillStyle = B.kosc; g.fillRect(x, y - 15 * s, 1.6 * s, 30 * s); g.fillRect(x + w - 1.6 * s, y - 15 * s, 1.6 * s, 30 * s); }
    const gdzie = S.podroz && trasa ? trasa.p : ja, T = pkt(S.podroz ? S.podroz.cel : S.miejsce), xa = X(ra(S.podroz && trasa ? trasa.A0 : ja)), xb = X(ra(T)); if (Math.abs(xa - xb) > 2) { g.fillStyle = B.zar; g.fillRect(Math.min(xa, xb), y - 2 * s, Math.abs(xb - xa), 4 * s); }
    g.beginPath(); g.arc(x0, y, 6 * s, 0, 7); g.fillStyle = '#ffd89a'; g.fill(); let gora = true; const L = CELE.filter((id) => id !== 'start' && id !== 'pas').sort((p, q) => ra(pkt(p)) - ra(pkt(q)));
    for (const id of L) { const x = X(ra(pkt(id))), wyb = id === S.miejsce || (S.miejsce === 'start' && id === 'earth'), n = cialo(id).nazwa, yy = gora ? y - 25 * s : y + 35 * s; g.save(); g.translate(x, y); g.fillStyle = OBW; skos(g, -4.4 * s, -10.5 * s, 8.8 * s, 21 * s); g.fill(); g.fillStyle = wyb ? B.zar : nad === id ? '#fff' : B.kosc; skos(g, -2.6 * s, -8.5 * s, 5.2 * s, 17 * s); g.fill(); g.restore(); tekst(g, n, x + (gora ? 5 : -5) * s, yy, 16 * s, { os: 'center', waga: 600, barwa: wyb ? B.zar : nad === id ? '#fff' : B.kosc, obw: 2.4 * s }); g.font = `condensed 600 ${16 * s}px Bahnschrift`; linijka.push({ id, x, y: gora ? y - 16 * s : y + 18 * s, w: Math.max(15 * s, g.measureText(n).width / 2 + 5 * s), h: 25 * s }); gora = !gora; }
    tekst(g, 'Pas asteroid', X((PAS_KM.od + PAS_KM.do) / 2), y + 35 * s, 16 * s, { os: 'center', waga: 600, barwa: S.miejsce === 'pas' ? B.zar : nad === 'pas' ? '#fff' : C('#d9b3a2'), obw: 2.4 * s }); linijka.push({ id: 'pas', x: X((PAS_KM.od + PAS_KM.do) / 2), y: y + 20 * s, w: 46 * s, h: 24 * s });
    { const x = X(ra(gdzie)); g.beginPath(); g.moveTo(x, y - 9 * s); g.lineTo(x - 7 * s, y - 21 * s); g.lineTo(x + 7 * s, y - 21 * s); g.closePath(); g.lineWidth = 4 * s; g.lineJoin = 'round'; g.strokeStyle = OBW; g.stroke(); g.fillStyle = '#fff'; g.fill(); }
    // podziałka odległości dla miejsca, na które patrzy kamera
    const kmNaPx = uk.odl / uk.f, chce = 210 * s * kmNaPx, rzad = 10 ** Math.floor(Math.log10(chce)), v = [5, 2, 1].find((k) => k * rzad <= chce) * rzad, w = v / kmNaPx, xs = margines() + 262 * s, ys = P.H - 158 * s; g.fillStyle = OBW; g.fillRect(xs - 2 * s, ys - 9 * s, w + 4 * s, 13 * s); g.fillStyle = B.kosc; g.fillRect(xs, ys - 1 * s, w, 2.4 * s); g.fillRect(xs, ys - 7 * s, 2.4 * s, 8 * s); g.fillRect(xs + w - 2.4 * s, ys - 7 * s, 2.4 * s, 8 * s); tekst(g, dystans(v), xs + w + 10 * s, ys + 3 * s, 16 * s, { waga: 600, obw: 2.6 * s });
  }

  return {
    odswiez() {
      if (!uk && !$('.wm-czeka').dataset.byl) { $('.wm-czeka').dataset.byl = 1; start3d(); } uloz(); const q = cialo(S.miejsce), R = prom(S.miejsce), jedzie = !!S.podroz;
      if (uk && wybor !== S.miejsce) { wybor = S.miejsce; tryb = 'cel'; if (!jedzie) lec(widok(S.miejsce)); }
      { const n = $('.wm-karta>.n'); wstaw(n, napis(q.nazwa.toUpperCase(), { odmiana: 'ostry' })); n.style.fontSize = ''; const w = n.firstElementChild?.getBoundingClientRect().width || 0, m = n.getBoundingClientRect().width; if (w > m && m) n.style.fontSize = `calc(${(50 * m / w).toFixed(2)}*var(--u))`; } const ks = (q.ksiezyce || []).slice(0, 5).join(', '); wstaw($('.wm-karta>.o'), [['Odległość', dystans(odJa(S.miejsce))], R ? ['Średnica', `${naTekst(Math.round(2 * R / 10) * 10)} km`] : null, ['Na miejscu', q.lad ? `${q.opis}, można wylądować` : q.opis], ks ? ['Księżyce', ks + (q.ksiezyce.length > 5 ? ` i ${q.ksiezyce.length - 5} inne` : '')] : null].filter(Boolean).map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join(''));
      const G = $('.wielki'), jest = naMiejscu(); G.classList.toggle('trwa', jedzie); G.disabled = jest; G.querySelector('.k').style.visibility = jest ? 'hidden' : ''; wstaw(G.querySelector('.n'), napis(jedzie ? 'PRZERWIJ' : jest ? 'NA MIEJSCU' : 'TRAVEL TO', { odmiana: 'ostry' }));
    },
    klatka(dt) {
      if (!uk) return; if (uk.obraz.kanwa.parentNode !== P.kadr) uloz(); t += dt; uk.najmniej = 7 * skalaUI(P);
      // podróż: kamera leci razem z okrętem, więc widać, jak planeta zostaje z tyłu, a cel rośnie
      const p = S.podroz; if (p && !trasa) { const w = widok(p.cel, .8); uk.cel = ja.slice(); uk.lec(...w, null); trasa = { lot: uk.lot, A0: ja.slice(), p: ja.slice() }; wybor = p.cel; } if (p && trasa) { const k = p.t * p.t * (3 - 2 * p.t); if (uk.lot === trasa.lot) uk.postep(k); const l = trasa.lot, x = k * l.N, i = Math.min(l.N - 1, Math.floor(x)), s2 = (l.S[i] + (l.S[i + 1] - l.S[i]) * (x - i)) / l.S[l.N], T = pkt(p.cel), R = prom(p.cel) * 1.25, d = Math.hypot(T[0] - trasa.A0[0], T[1] - trasa.A0[1]) || 1, e = Math.min(s2, 1 - R / d); trasa.p = trasa.A0.map((v, j) => v + ((T[j] ?? 0) - v) * e); bylT = p.t; }
      if (!p && trasa) { ja = S.mapaJa = trasa.p.slice(); const doszedl = bylT > .97; if (doszedl) S.wpis(`Na miejscu: ${cialo(S.miejsce).nazwa}`, 'dobre'); if (uk.lot === trasa.lot) uk.lot = null; trasa = null; S.wersja++; }
      uk.krok(dt); uk.rysuj(); const s = skalaUI(P); rysuj(P.plotno(c, P.W, P.H), s); if (p) { const o = $('.wm-karta>.o b'); if (o) { const d = dystans(odJa(p.cel)); if (o.textContent !== d) o.textContent = d; } }
    },
    hak: () => ({ uk, ja })
  };
}
