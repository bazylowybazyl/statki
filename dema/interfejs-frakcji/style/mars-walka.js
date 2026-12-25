// MARS — ekran walki. Pas na dole: z lewej TAŚMA (broń 1–8, zwarty rząd równoległoboków wchodzący w bok wieżyczki), w środku ścięta wieżyczka
// z radarem, z prawej lot, okręt w powłoce tarczy i pozostałe klawisze. Jednostki projektu: środek ekranu x = 0, dolna krawędź y = 0.
import { C } from './barwy.js';
import { SYSTEMY, cialo, naTekst, obraz } from '../dane.js';
import { B, BARWA, K, klin, klocki, kroj, namiar, skalaUI, skos, szrafura, tekst, wczytaj, wielokat, wRece, zasiegReki, znak } from './mars-rys.js';
import { celownik, swiat } from './mars-swiat.js';

export const HUD_WYS = 214;
const WIEZA = { zew: [-250, 0, -205, -150, -160, -208, 160, -208, 205, -150, 250, 0], wew: [-236, 0, -194, -143, -151, -186, 151, -186, 194, -143, 236, 0], u: 1.64 };
const DYSK_Y = -28 - 122.2 * WIEZA.u;   // bliższy skraj dysku leży 122,2 jednostki kopuły pod jej górą: cały okrąg stoi 28 u nad krawędzią ekranu, pod nim jest miejsce na nóżki w dół
const TASMA = 108, WYSUW = 16;          // wysokość kafla i o ile wysuwa się broń w ręce

/** Kontakt radaru pod punktem projektu (x, y) — środek ekranu, dolna krawędź. */
export const naRadarze = (P, x, y) => { P.radar.kadr(236 * WIEZA.u, 0); return P.radar.trafienie(x, y - DYSK_Y, 18); };

/** Radar w wieżyczce: dysk, okręgi z km, nóżki wysokości, znaki stron. Dysk jest prawie czarny, okręgi w bieli kości: czysta czerwień należy do wroga. */
/** Znaki Marsa na radarze; inny styl może podać własne (`znak`, `cel` — wyróżnienie namierzonego). */
const ZNAKI = { znak, cel: (g, q, r) => namiar(g, q.strona, { x0: q.px - r, x1: q.px + r, y0: q.py - r * 1.38, y1: q.py + r * 1.38 }, .42) };
export function rysujRadar(g, S, P, { podpis = true, Z = ZNAKI } = {}) {
  const R = P.radar, k = WIEZA.u; R.kadr(236 * k, 0); g.save(); g.translate(0, DYSK_Y);
  const sk = R.rzut(0, 0), okr = R.okregi(), brzeg = okr[okr.length - 1];
  const el = (o) => { g.beginPath(); g.ellipse(0, o.y, o.a, o.b, 0, 0, Math.PI * 2); };
  const f = g.createRadialGradient(0, sk.y, 8, 0, sk.y, brzeg.a); f.addColorStop(0, C('#1d1013')); f.addColorStop(.7, C('#0f0709')); f.addColorStop(1, C('#0a0406')); el(brzeg); g.fillStyle = f; g.fill();
  g.lineWidth = 1; g.strokeStyle = C('rgba(255,240,230,.13)'); g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4 + Math.PI / 8, p = R.rzut(Math.cos(a), Math.sin(a)), q = R.rzut(-Math.cos(a), -Math.sin(a)); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); } g.stroke();
  for (const o of okr) { el(o); g.lineWidth = o.skraj ? 1.8 : 1.1; g.strokeStyle = o.skraj ? C('rgba(255,240,230,.5)') : C('rgba(255,240,230,.3)'); g.stroke(); }
  // kilometry na prawym ramieniu okręgów, ku dołowi
  for (const o of okr) { if (!o.skraj && o.a > brzeg.a - 16) continue; const x = o.a * .8, y = o.y + o.b * .6; if (o.skraj) tekst(g, `${naTekst(o.km)} km`, x + 8, y + 8, 14, { barwa: B.popiol, waga: 600 }); else { g.fillStyle = C('#0d0507'); g.fillRect(x - 9, y - 6.5, 18, 13); tekst(g, naTekst(o.km), x, y + 5, 14, { barwa: B.popiol, waga: 600, os: 'center' }); } }
  // granica zasięgu broni w ręce, gdy mieści się na dysku
  const zas = zasiegReki(S); if (zas && zas < R.zasieg * .96) { const n = 48; g.lineWidth = 1.6; g.strokeStyle = B.zar; g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + .5) / n * Math.PI * 2, r = zas / R.zasieg, p = R.rzut(Math.cos(a) * r, Math.sin(a) * r), q = R.rzut(Math.cos(b) * r, Math.sin(b) * r); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); } g.stroke(); }
  const kurs = (P.K?.okrety || []).find((o) => o.strona === 'gracz')?.kurs ?? 0, pt = R.punkty(); let srodek = false, metka = null;
  const gracz = () => { const p = R.rzut(Math.cos(kurs) * .2, -Math.sin(kurs) * .2); klin(g, sk.x, sk.y, 7.5, Math.atan2(p.y - sk.y, p.x - sk.x)); };
  for (const q of pt) {
    q.py = Math.min(q.py, -DYSK_Y - 9); if (!srodek && q.g < 0) { srodek = true; gracz(); }
    const c = BARWA[q.strona], wys = Math.abs(q.py - q.sy), m = q.rodzaj === 'mysliwiec', r = (m ? 3.4 : q.rodzaj === 'rakieta' ? 2.2 : q.rodzaj === 'stacja' ? 7.5 : q.rodzaj === 'wrak' ? 5 : q.klasa === 'fregata' || q.klasa === 'niszczyciel' ? 6 : 7.2) * q.s * (q.strona === 'wrog' ? 1.12 : 1);
    g.globalAlpha = q.poza ? .8 : 1;
    if (wys > r) { g.lineWidth = 1.3; g.strokeStyle = c; g.globalAlpha *= q.pod ? .45 : .75; g.beginPath(); g.moveTo(q.sx, q.sy); g.lineTo(q.px, q.py); g.stroke(); g.lineWidth = 1.4; g.beginPath(); g.moveTo(q.sx - 4, q.sy); g.lineTo(q.sx + 4, q.sy); g.stroke(); g.globalAlpha = q.poza ? .8 : 1; }
    if (q.cel) { metka = q; metka.r = r; Z.cel(g, q, r); }   // namierzony cel ma te same ostrza co w kadrze
    if (q.rodzaj === 'rakieta') { g.lineWidth = 2; g.strokeStyle = B.wrog; g.beginPath(); g.moveTo(q.px + 6, q.py - 1); g.lineTo(q.px, q.py); g.stroke(); g.fillStyle = '#fff'; g.fillRect(q.px - 1.3, q.py - 1.3, 2.6, 2.6); } else Z.znak(g, q.strona, q.px, q.py, r, { rodzaj: q.rodzaj, kat: m ? q.kat : 0 });
    g.globalAlpha = 1;
  }
  if (!srodek) gracz();
  if (metka && podpis) { const l = metka.px > 70, d = metka.r + 11; tekst(g, metka.nazwa, metka.px + (l ? -d : d), metka.py + 5, 14, { waga: 600, barwa: '#fff', obw: 2.4, os: l ? 'right' : 'left' }); }
  g.restore();
}

/** Bryła wieżyczki: karmazynowy pancerz ze ściętymi bokami i czarna szyba. */
export function rysujWieze(g) {
  const { zew, wew } = WIEZA; g.save(); wielokat(g, zew); let f = g.createLinearGradient(0, -208, 0, 0); f.addColorStop(0, C('#7a1226')); f.addColorStop(.35, C('#4e0b18')); f.addColorStop(1, C('#25060c')); g.fillStyle = f; g.fill(); g.lineWidth = 3; g.strokeStyle = C('rgba(8,2,4,.85)'); g.stroke();
  g.save(); g.clip(); g.fillStyle = C('rgba(8,2,4,.6)'); for (const s of [-1, 1]) for (const y of [-34, -70, -106]) { g.beginPath(); g.moveTo(s * 262, y); g.lineTo(s * 180, y - 22); g.lineTo(s * 180, y - 27); g.lineTo(s * 262, y - 5); g.fill(); } g.restore();
  wielokat(g, wew); f = g.createLinearGradient(0, -186, 0, 0); f.addColorStop(0, C('rgba(10,4,6,.96)')); f.addColorStop(1, C('rgba(12,5,7,.94)')); g.fillStyle = f; g.fill();
  g.lineWidth = 1.5; g.strokeStyle = C('#c2324c'); g.beginPath(); g.moveTo(-205, -150); g.lineTo(-160, -208); g.lineTo(160, -208); g.lineTo(205, -150); g.stroke(); g.restore();
}

/** Górna listwa wieżyczki: ilu ich jest i jaki zasięg pokazuje dysk. */
export function licznikRadaru(g, P, Z = ZNAKI) {
  const n = { wrog: 0, swoj: 0, neutralny: 0 }; for (const k of P.radar.lista) if (k.rodzaj === 'okret') n[k.strona]++;
  let x = -138; for (const s of ['wrog', 'swoj', 'neutralny']) { Z.znak(g, s, x, -197, 5.2); x += 11; x += tekst(g, String(n[s]), x, -192, 15, { waga: 600 }) + 15; }
  tekst(g, `zasięg ${Math.round(P.radar._zasieg)} km`, 140, -192, 15, { os: 'right', barwa: C('#f6d8cc'), waga: 600 });
}
/** Klin przyciemnienia bez krawędzi pod drobne pismo: gradient po skosie, wygaszony z obu boków. Wypiekany raz do małej kanwy. */
function klinCienia(dok, k, moc, bok) {
  const c = dok.createElement('canvas'), W = c.width = 230, H = c.height = 66, g = c.getContext('2d'), d = k * H, f = g.createLinearGradient(W / 2, 0, W / 2 + d * .96, H);
  f.addColorStop(0, C('rgba(8,2,4,0)')); f.addColorStop(.3, C(`rgba(8,2,4,${moc * .45})`)); f.addColorStop(.62, C(`rgba(8,2,4,${moc})`)); f.addColorStop(1, C(`rgba(8,2,4,${moc})`)); g.fillStyle = f; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in'; const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, bok[0] ? '#0000' : '#000'); q.addColorStop(bok[0] || .001, '#000'); q.addColorStop(1 - bok[1], '#000'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  const v = g.createLinearGradient(0, 0, 0, H * .4); v.addColorStop(0, '#0000'); v.addColorStop(1, '#000'); g.fillStyle = v; g.fillRect(0, 0, W, H); return c;
}

/** Okręt gracza w powłoce tarczy: powłoka = obrys sylwetki odsunięty na zewnątrz. Oba stany zjada ten sam skos od rufy. */
function obrazOkretu(plik, gotowe) {
  const w = 560, img = wczytaj(obraz(`${plik}-gora`)), w2 = { gotowy: false }, k0 = { kadlub: C('#ffd9c4'), strata: C('#8a1428'), obw: C('#080204'), tarcza: B.magenta, brak: C('#6b1638') };
  img.onload = () => {
    const h = Math.round(w * img.height / img.width), m = 34, nowa = () => { const c = img.ownerDocument.createElement('canvas'); c.width = w + 2 * m; c.height = h + 2 * m; return [c, c.getContext('2d')]; };
    const kolor = (c) => { const [k, g] = nowa(); g.drawImage(img, m, m, w, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = c; g.fillRect(0, 0, k.width, k.height); return k; };
    const barwny = (c) => { const [k, g] = nowa(); g.drawImage(img, m, m, w, h); g.globalCompositeOperation = 'multiply'; g.fillStyle = c; g.fillRect(0, 0, k.width, k.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(img, m, m, w, h); return k; };
    // obrys bez anten i drobiazgu: sylwetka zwężona o `z`, potem poszerzona
    const zwarta = (c) => { const s = kolor(c), [k, g] = nowa(), z = 6; g.drawImage(s, 0, 0); g.globalCompositeOperation = 'destination-in'; for (let i = 0; i < 12; i++) g.drawImage(s, Math.cos(i / 12 * 6.2832) * z, Math.sin(i / 12 * 6.2832) * z); return k; };
    const pierscien = (c, a, b) => { a += a ? 6 : 0; b += 6; const s = zwarta(c), [k, g] = nowa(), kolo = (r) => { for (let i = 0; i < 40; i++) g.drawImage(s, Math.cos(i / 40 * 6.2832) * r, Math.sin(i / 40 * 6.2832) * r); }; kolo(b); if (a) { g.globalCompositeOperation = 'destination-out'; kolo(a); } return k; };
    Object.assign(w2, { gotowy: true, w, h, m, kadlub: barwny(k0.kadlub), strata: barwny(k0.strata), obw: pierscien(k0.obw, 0, 30), tarcza: pierscien(k0.tarcza, 15, 20), brak: pierscien(k0.brak, 15, 18.5) }); gotowe?.();
  };
  return w2;
}

/** `Z` — znaki na radarze, `swiat` — znaki w kadrze (domyślnie Marsa). */
export function walka({ korzen, S, P, Z, swiat: znakiSwiata = swiat }) {
  korzen.innerHTML = '<canvas class="swiat"></canvas><canvas class="pas"></canvas><div class="guziki"></div>';
  const cs = korzen.querySelector('.swiat'), cp = korzen.querySelector('.pas'), gz = korzen.querySelector('.guziki'), W = znakiSwiata(S, P), cel = celownik(S, P), okret = obrazOkretu(S.gracz.plik);
  const st = { naj: null, blask: {}, byl: {}, wys: {}, nad: false, t: 0 }, cienP = klinCienia(korzen.ownerDocument, -K, .74, [.1, .17]), cienL = klinCienia(korzen.ownerDocument, K, .6, [.3, .45]);

  // taśma: miejsca od prawej (przy wieżyczce) do lewej; puste miejsce to samo wąskie ogniwo
  const miejsca = (() => { const w = []; let x = -256; for (let i = S.bronie.length - 1; i >= 0; i--) { const b = S.bronie[i], sz = b ? 95.4 : 17; x -= sz; w.unshift({ i, b, x, w: sz - 5 }); } return w; })();
  const syst = (() => { const g = cp.getContext('2d'); g.font = 'condensed 600 15px Bahnschrift'; const L = SYSTEMY.map(([k, nazwa, id]) => ({ k, nazwa, id, w: 27 + g.measureText(id === 'mysliwce' ? 'Myśliwce' : nazwa).width })), odst = (680 - L.reduce((a, q) => a + q.w, 0)) / (L.length - 1); let x = 261; for (const q of L) { q.x = x; x += q.w + odst; } return L; })();
  gz.innerHTML = miejsca.filter((m) => m.b).map((m) => `<button data-a="bron" data-v="${m.b.k}" aria-label="${m.b.k} ${m.b.nazwa}"></button>`).join('') + syst.map((s) => `<button data-a="system" data-v="${s.id}" aria-label="${s.k} ${s.nazwa}"></button>`).join('') + '<div data-a="radar"></div>';
  const skala = () => skalaUI(P);
  const naProjekt = (x, y) => { const s = skala(); return [(x - P.W / 2) / s, (y - P.H) / s]; };
  function uloz() {
    const s = skala(), poz = (el, x, y, w, h, k) => { const d = k * h, l = Math.min(0, d), sz = w + Math.abs(d); Object.assign(el.style, { left: `${P.W / 2 + (x + l) * s}px`, top: `${P.H + y * s}px`, width: `${sz * s}px`, height: `${h * s}px` }); const p = (a) => `${(a - l) / sz * 100}%`; el.style.clipPath = `polygon(${p(d)} 0,${p(d + w)} 0,${p(w)} 100%,${p(0)} 100%)`; };
    const L = [...gz.children]; let n = 0; for (const m of miejsca) if (m.b) poz(L[n++], m.x, -(TASMA + WYSUW), m.w + 4, TASMA + WYSUW, K); for (const q of syst) poz(L[n++], q.x, -36, q.w + 9, 36, -K); const r = L[n]; Object.assign(r.style, { left: `${P.W / 2 - 230 * s}px`, top: `${P.H - 186 * s}px`, width: `${460 * s}px`, height: `${186 * s}px`, clipPath: 'polygon(18% 0,82% 0,100% 100%,0 100%)' });
  }
  gz.addEventListener('pointerover', (e) => { const t = e.target.closest('[data-a]'); st.naj = t ? `${t.dataset.a}:${t.dataset.v}` : null; });
  gz.addEventListener('pointerout', () => { st.naj = null; });
  gz.addEventListener('wheel', (e) => { if (e.target.dataset.a === 'radar') { P.radar.kolko(e.deltaY); e.preventDefault(); } }, { passive: false });
  korzen.addEventListener('click', (e) => {
    const t = e.target.closest?.('[data-a]'), p = P.punkt(e);
    if (t?.dataset.a === 'radar') { const q = naRadarze(P, ...naProjekt(p.x, p.y)); if (q) S.akcja('cel', q.nr); } else if (t) S.akcja(t.dataset.a, t.dataset.v); else { const o = W.trafienie(p.x, p.y); if (o && o.nr !== S.cel) S.akcja('cel', o.nr); else S.akcja('strzal'); }
  });

  /** Cztery stany bryły: RĘKA — pełny pomarańcz, wysunięty; AUTO — karmazyn z biegnącą taśmą naboi; czeka — ciemny kafel z obrysem; ładuje — zgaszony, karmazyn wjeżdża skosem. */
  function tasma(g, dt) {
    const wReku = wRece(S); st.t += dt;
    for (const m of miejsca) {
      const b = m.b;
      if (!b) { g.lineWidth = 1.4; g.fillStyle = C('rgba(10,3,5,.88)'); g.strokeStyle = C('rgba(150,40,62,.5)'); skos(g, m.x, -TASMA, m.w, TASMA); g.fill(); g.stroke(); continue; }
      const reka = wReku.includes(b), auto = b.tryb === 'auto', p = S.gotowosc(b), laduje = p < 1 && !auto && !reka, naj = st.naj === `bron:${b.k}`, bl = st.blask; if (st.byl[b.k] < 1 && p >= 1 && b.cykl > 2) bl[b.k] = 1; st.byl[b.k] = p; bl[b.k] = Math.max(0, (bl[b.k] || 0) - dt / .3);
      const cel0 = reka ? 1 : 0; st.wys[b.k] = (st.wys[b.k] ?? cel0) + (cel0 - (st.wys[b.k] ?? cel0)) * (1 - Math.exp(-dt * 16)); const v = st.wys[b.k], h = TASMA + WYSUW * v, x = m.x, w = m.w;
      const pion = (a, c) => { const f = g.createLinearGradient(0, -h, 0, 0); f.addColorStop(0, a); f.addColorStop(1, c); return f; }, front = (barwa, gr) => { g.fillStyle = barwa; skos(g, x + w * p - gr / 2, -h, gr, h); g.fill(); };
      g.fillStyle = C('rgba(8,2,4,.92)'); skos(g, x - 2.5 - K * 2, -h - 2.5, w + 5, h + 6); g.fill();
      if (auto) {
        g.fillStyle = C('#3a0812'); skos(g, x, -h, w, h); g.fill(); g.fillStyle = naj ? pion(C('#b8203f'), C('#83142c')) : pion(C('#961830'), C('#640d1e')); skos(g, x, -h, w * p, h); g.fill();
        g.save(); skos(g, x + K * (h - 9), -h, w, 9); g.clip(); g.fillStyle = C('#2a0610'); g.fillRect(x, -h, w + 60, 9); szrafura(g, x, -h, w + 40, 9, 13, 7.4, B.zar, st.t * .7); g.restore();
      } else {
        g.fillStyle = laduje ? C('#0d0406') : naj ? pion(C('#4a1220'), C('#2a0a12')) : pion(C('#2c0b14'), C('#16070b')); skos(g, x, -h, w, h); g.fill();
        if (laduje) { g.fillStyle = pion(C('#7c1328'), C('#560a18')); skos(g, x, -h, w * p, h); g.fill(); g.fillStyle = C('rgba(255,125,31,.28)'); skos(g, x + Math.max(0, w * p - 12), -h, Math.min(12, w * p), h); g.fill(); front(B.zar, 4); }
        g.lineWidth = laduje ? 1.4 : 2.2; g.strokeStyle = laduje ? C('#7a1c30') : naj ? B.zar : C('#c93a55'); skos(g, x + 1.1, -h + 1.1, w - 2.2, h + 3); g.stroke();
      }
      if (v > .01) { g.save(); g.globalAlpha = v; if (p < 1) { g.fillStyle = C('#1c070b'); skos(g, x, -h, w, h); g.fill(); } g.fillStyle = pion(naj ? C('#ffa04a') : C('#ff8f2c'), C('#ef5f0e')); skos(g, x, -h, w * p, h); g.fill(); if (p < 1) { front(C('#fff0e6'), 3); g.lineWidth = 2.2; g.strokeStyle = B.zar; skos(g, x + 1.1, -h + 1.1, w - 2.2, h + 3); g.stroke(); } g.restore(); }
      if (bl[b.k] > 0) { g.fillStyle = C(`rgba(255,240,230,${.55 * bl[b.k]})`); skos(g, x, -h, w, h); g.fill(); }
      // treść dwa razy, gdy cięcie ładowania broni w ręce przechodzi przez napis: na masie ciemna, na pustym łożysku jasna
      const tresc = (c1, c2) => {
        const px = 38 + 6 * v, ty = -h + 14, dx = x + K * (h - 14) + 6, a0 = g.globalAlpha; if (laduje) g.globalAlpha = a0 * .45; const dw = kroj(g, b.k, dx, ty + px, px, { barwa: c1 });
        if (b.tryb !== 'punkt') { const n = Math.min(b.wszystkie, 5), rz = Math.ceil(b.wszystkie / 5), px0 = dx + dw + 11, sw = 7.4, hh = rz > 1 ? 9 : 17; for (let i = 0; i < b.wszystkie; i++) { const a = px0 + (i % n) * sw, c = ty + 1 + Math.floor(i / n) * 11; skos(g, a - K * (c - ty), c, 4.6, hh); if (i < b.zywe) { g.fillStyle = c1; g.fill(); } else { g.lineWidth = 1; g.strokeStyle = c2; g.stroke(); } } tekst(g, `${b.zywe}/${b.wszystkie}`, px0 - 5, ty + px - 1, 15, { barwa: c2, waga: 600 }); }
        g.globalAlpha = a0; let q = 14.5; const yn = -h + 14 + px + 19, xn = x + K * -yn + 6, miejsce = w - 9; g.font = `condensed 600 ${q}px Bahnschrift`; const sz = g.measureText(b.nazwa).width; if (sz > miejsce) q *= miejsce / sz; tekst(g, b.nazwa, xn, yn, q, { barwa: laduje ? C('#d9b3a7') : c1, waga: 600 });
        const dlugo = b.laduje > 1.5 || laduje, xs = x + K * (dlugo ? 29 : 24) + 6.5; if (dlugo) { const s = kroj(g, String(Math.ceil(b.laduje)), xs, -9, 20, { barwa: laduje ? '#fff' : c1 }); tekst(g, 's', xs + s + 5, -9, 18, { barwa: laduje ? B.plomien : c2, waga: 600 }); } else kroj(g, S.napisBroni(b), xs, -10, 14, { barwa: c2, odmiana: 'waski' });
      };
      const jasne = v > .5 ? [C('#160408'), C('#2c0806')] : [B.kosc, auto ? C('#ffd2c2') : B.plomien], puste = [B.kosc, B.plomien];
      if (p >= 1 || !reka) tresc(...jasne); else { g.save(); skos(g, x, -h, w * p, h); g.clip(); tresc(...jasne); g.restore(); g.save(); skos(g, x + w * p, -h, w * (1 - p) + 4, h); g.clip(); tresc(...puste); g.restore(); }
    }
  }

  function lot(g) {
    const o = { obw: 2.6, cien: 7, waga: 600 }, wiersz = (y) => 250 + K * y + 22;   // wiersze biegną wzdłuż ściętego boku wieżyczki
    const wt = tekst(g, S.tryb[0].toUpperCase() + S.tryb.slice(1), wiersz(-172), -172, 17, { ...o, barwa: B.plomien }); tekst(g, S.Z.miejsce, wiersz(-172) + wt + 10, -172, 17, o);
    const w = kroj(g, String(Math.round(S.v)), wiersz(-116), -116, 42, { odmiana: 'waski', obw: 3.4 }); tekst(g, 'm/s', wiersz(-116) + w + 9, -116, 20, o);
    klocki(g, wiersz(-94) + 2, -106, 176, 10, S.v / S.vMax, 14, B.zar, { k: -K, obw: 2 });
    const pole = (x, n, v, d = '') => { tekst(g, n, x + wiersz(-72), -72, 15, { ...o, barwa: C('#e6cbc0') }); const a = tekst(g, v, x + wiersz(-52), -51, 21, o); if (d) tekst(g, d, x + wiersz(-52) + a + 6, -51, 16, { ...o, barwa: C('#e6cbc0') }); };
    pole(0, 'Wysokość', `${naTekst(S.wys)} m`, `${S.pion >= 0 ? '+' : '−'}${Math.abs(S.pion)} m/s`); pole(136, 'Kurs', `${Math.round(S.kurs)}°`);
  }
  function statek(g) {
    const X = 492, Y = -178, sz = 262, o = { obw: 2.6, cien: 7, waga: 600 };
    if (okret.gotowy) {
      const q = okret, s = sz / q.w, W2 = (q.w + 2 * q.m) * s, H2 = (q.h + 2 * q.m) * s, x = X - q.m * s, y = Y - q.m * s, rys = (c) => g.drawImage(c, x, y, W2, H2);
      const czesc = (v, a, b) => { const e = K * H2, xx = x - e + (W2 + e) * v; if (a) { g.save(); skos(g, x - e - 50, y, xx - x + e + 50, H2); g.clip(); rys(a); g.restore(); } g.save(); skos(g, xx, y, W2 + 2 * e, H2); g.clip(); rys(b); g.restore(); };
      rys(q.obw); czesc(S.kadlub, q.kadlub, q.strata); czesc(S.tarcza, q.tarcza, q.brak);
    }
    tekst(g, 'Tarcza', 776, -167, 16, { ...o, barwa: C('#ff7fc0') }); let w = kroj(g, `${Math.round(S.tarcza * 100)}%`, 776, -128, 32, { odmiana: 'waski', obw: 3.2 }); tekst(g, naTekst(S.tarczaHp), 776 + w + 12, -128, 18, o);
    tekst(g, 'Kadłub', 776, -101, 16, { ...o, barwa: B.plomien }); w = kroj(g, `${Math.round(S.kadlub * 100)}%`, 776, -62, 32, { odmiana: 'waski', obw: 3.2 }); const [a, b] = S.Z.pd; if (b) { tekst(g, 'Obrona pkt.', 776 + w + 12, -81, 15, { ...o, barwa: C('#e6cbc0') }); tekst(g, `${a}/${b}`, 776 + w + 12, -62, 18, { ...o, barwa: a < b ? B.plomien : B.kosc }); }
  }
  function systemy(g) {
    const s = S.systemy, stan = { skan: s.skan > 0, mysliwce: s.mysliwce !== 'w hangarach', tarcze: s.tarcze, hiper: s.hiper, warp: s.warp > 0 };
    for (const q of syst) {
      const wl = stan[q.id], naj = st.naj === `system:${q.id}`, h = 30, w = 24, x = q.x; g.fillStyle = C('rgba(8,2,4,.85)'); skos(g, x - 2 + K * 2, -h - 2, w + 4, h + 4, -K); g.fill(); g.fillStyle = wl ? B.zar : naj ? C('#5a0d1c') : C('#14060a'); skos(g, x, -h, w, h, -K); g.fill(); if (!wl) { g.lineWidth = 1.4; g.strokeStyle = naj ? B.zar : C('#a83249'); skos(g, x + .7, -h + .7, w - 1.4, h - 1.4, -K); g.stroke(); }
      const p = q.id === 'warp' && s.warp > 0 && s.warp < 1 ? s.warp : q.id === 'skan' && s.skan > 0 ? s.skan / 1.8 : 1; if (wl && p < 1) { g.fillStyle = C('#14060a'); skos(g, x + w * p, -h, w * (1 - p), h, -K); g.fill(); }
      kroj(g, q.k, x + w / 2 - K * h / 2, -8.5, 13.5, { os: 'center', barwa: wl && p >= 1 ? C('#160408') : B.kosc, obw: wl && p < 1 ? 2 : 0 }); const t = q.id === 'mysliwce' && wl ? S.systemy.mysliwce : q.nazwa; tekst(g, t[0].toUpperCase() + t.slice(1), x + w + 3, -9, 15, { barwa: wl ? B.plomien : naj ? '#fff' : C('#f0dcd2'), waga: 600, obw: 2.4, cien: 6 });
    }
  }
  function komunikaty(g) { S.komunikaty.slice(0, 3).forEach(([, t, ton], i) => { g.globalAlpha = [1, .86, .72][i]; const y = -142 - i * 21, x = -940 + K * 122 + K * (i * 21) + 4; g.fillStyle = ton === 'zle' ? B.zar : ton === 'dobre' ? B.kosc : B.cien; g.lineWidth = 3; g.strokeStyle = C('rgba(8,2,4,.85)'); skos(g, x, y - 11, 4, 13); g.stroke(); g.fill(); tekst(g, t, x + 14, y, 16, { barwa: ton === 'zle' ? B.plomien : B.kosc, waga: 600, obw: 2.6, cien: 7 }); }); g.globalAlpha = 1; }
  function podroz(g) { const t = S.podroz; if (!t) return; tekst(g, `${cialo(t.cel).nazwa} ${Math.round(t.t * 100)}%`, 0, -222, 16, { os: 'center', waga: 600, barwa: B.plomien, obw: 3 }); klocki(g, -158, -215, 316, 5, t.t, 24, B.zar, { obw: 1.6 }); }

  return {
    swiat: W,
    odswiez() { uloz(); },
    klatka(dt) {
      W.krok(dt); const s = skala(), g = P.plotno(cs, P.W, P.H), [mx, my] = naProjekt(P.mysz.x, P.mysz.y), nadPasem = st.naj || (my > -HUD_WYS && Math.abs(mx) < 250) || (my > -124 && mx > -944 && mx < 946);
      st.nad = P.mysz.nad && !nadPasem; korzen.style.cursor = st.nad ? 'none' : 'default'; W.rysuj(g, { hud: (HUD_WYS + 12 + (S.podroz ? 28 : 0)) * s, tasma: 130 * s, mysz: st.nad ? P.mysz : null, lewo: cel.lewo }); if (st.nad) cel(g, dt);
      const wys = 330 * s, sz = Math.min(P.W, 2300 * s), h = P.plotno(cp, sz, wys); cp.style.left = `${(P.W - sz) / 2}px`; cp.style.top = `${P.H - wys}px`; h.translate(sz / 2, wys); h.scale(s, s);
      h.drawImage(cienP, 170, -262, 960, 262); h.drawImage(cienL, -1130, -262, 900, 262);
      const rys = () => { rysujWieze(h); rysujRadar(h, S, P, { Z }); licznikRadaru(h, P, Z); podroz(h); tasma(h, dt); lot(h); statek(h); systemy(h); komunikaty(h); };
      rys(); if (W.st.wstrzas > .05) { const z = W.st.wstrzas; h.save(); h.globalAlpha = .55 * z; h.translate((Math.floor(z * 7) % 2 ? 9 : -7) * z, 0); h.beginPath(); h.rect(480, -200, 460, 160); h.clip(); statek(h); h.restore(); }
    }
  };
}
