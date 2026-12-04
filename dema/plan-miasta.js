// Plan miasta — PŁASKA MAPA KONTROLNA (Canvas 2D): całe miasto od razu po wejściu — strefy barwą, drogi wg klas,
// kolej magnetyczna, korytarze powietrzne, działki, cele oblężenia, legenda. Plan liczy `src/game/cityPlan/`.
// Adres: ?ziarno=417.3 &styl=neon|ziemski|monument &r=9 (promień zabudowy [km]) &morze=1|0 &kat=-37 (kierunek ku
// morzu [°], od wschodu) &rot=0.35 (kąt siatki [rad]) &stolica=1|0 &rzeka=1|0 &zoom=1 &x=0 &y=0 (kadr startowy:
// mnożnik skali, środek [m]). Mysz: przeciągnij — przesuń, kółko — przybliż, dwuklik — kadr startowy.
import { planMiasta, STREFY } from '../src/game/cityPlan/planMiasta.js';
import { srodekOczkaW } from '../src/game/cityPlan/zapytaniaPlanu.js';
import { naWielokaty, ramkaKsztaltu } from '../src/game/cityPlan/ksztalty.js';

const P = new URLSearchParams(location.search);
const liczba = (k, d) => (P.has(k) && Number.isFinite(Number(P.get(k))) ? Number(P.get(k)) : d);
const styl = ['neon', 'ziemski', 'monument'].includes(P.get('styl')) ? P.get('styl') : 'neon';
const morze = P.get('morze') !== '0';
const kat = liczba('kat', -36.87) * Math.PI / 180;
const stolica = P.get('stolica') !== '0';
const rekord = {
  dir: [0, 0, 1], radiusKm: Math.max(2, Math.min(30, liczba('r', stolica ? 9 : 6))),
  sea: morze ? [Math.cos(kat), Math.sin(kat)] : null, rot: liczba('rot', 0.35), seed: liczba('ziarno', 417.3),
  style: styl, capital: stolica, kind: morze && P.get('rzeka') !== '0' ? 'ujscie' : 'wybrzeze'
};
// cele: `cityTargets` potrzebuje kierunku ku morzu także w mieście bez morza (obrót układu celów). Moduł celów
// (src/3d/planetGen/planetGenSiege.js) ładuje się dynamicznie z adresu w zmiennej — Vite go nie analizuje, więc brak
// pliku nie daje nakładki błędu; bez modułu mapa rysuje plan bez celów.
let cele = [];
try {
  const adresCelow = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url).href;
  const { cityTargets } = await import(/* @vite-ignore */ adresCelow);
  cele = cityTargets([{ ...rekord, sea: rekord.sea || [Math.cos(kat), Math.sin(kat)] }], 6000);
} catch (e) {
  console.warn('plan miasta: brak modułu celów — plan bez celów', e);
}
const plan = planMiasta(rekord, cele, { rzeka: P.has('rzeka') ? P.get('rzeka') === '1' : undefined });
window.__planMiasta = plan;

// ── barwy ──
const BARWA_STREFY = {
  poza: '#1a211d', centrum: '#e8d9a8', srodmiescie: '#c98a5e', osiedla: '#8fa37a', przemysl: '#8a7fa6',
  energetyka: '#e0c43c', kosmodrom: '#5fa7c9', port: '#4f8f9a', obrzeza: '#56704f'
};
const NAZWA_STREFY = {
  centrum: 'centrum (kapitol, plac)', srodmiescie: 'śródmieście', osiedla: 'osiedla', przemysl: 'dzielnica fabryczna',
  energetyka: 'energetyka', kosmodrom: 'kosmodrom', port: 'port', obrzeza: 'obrzeża'
};
const DROGI = [
  ['ulica', '#6c7178', 0.8, 'ulica (krata bloków)'],
  ['dojazd', '#9aa0a6', 0.8, 'dojazd'],
  ['aleja', '#d8d0bc', 1.6, 'aleja (granice dzielnic, plac, nabrzeże)'],
  ['arteria', '#f0a63c', 2.4, 'arteria promienista'],
  ['autostrada', '#ffe36e', 3.2, 'autostrada (obwodnica, wyloty)']
];
const BARWA_DROGI = Object.fromEntries(DROGI.map(([k, c, w]) => [k, { c, w }]));
const KOLEJ = '#ff4fd8';
const POWIETRZE = ['', '#7fe9ff', '#45c8ff', '#b7f4ff'];
const LITERA_DZIALKI = {
  kosmodrom: 'K', elektrownia: 'E', podstacja: 'p', hala: 'H', magazyny: 'M', zbiorniki: 'Z', zaklad: 'C', terminal: 'T',
  szklarnie: 'F', woda: 'W', odsalanie: 'W', recykling: 'R', stacja: 's', zajezdnia: 'J'
};
const BARWA_DZIALKI = {
  kosmodrom: '#a9dcf5', elektrownia: '#ffe55c', podstacja: '#ffe55c', hala: '#b9adda', magazyny: '#b9adda', zbiorniki: '#b9adda',
  zaklad: '#b9adda', terminal: '#8fd2dc', szklarnie: '#b6e39a', woda: '#8cc7ff', odsalanie: '#8cc7ff', recykling: '#c8b48a',
  stacja: KOLEJ, zajezdnia: KOLEJ
};
const CEL = { bateria: ['B', '#ff5a4f'], oslona: ['O', '#56e0ff'], baza: ['Bz', '#ff9a3c'], kapitol: ['K', '#ffd76a'] };

// ── widok ──
const kanwa = document.getElementById('mapa');
const g = kanwa.getContext('2d');
let dpr = 1, Wp = 1, Hp = 1;
const widok = { x: 0, y: 0, s: 1 };   // środek [m], skala px/m
function dopasuj() {
  // miasto obok legendy (lewy pas 390 px), gdy kadr jest dość szeroki
  const zasieg = plan.R * 1.22;
  const lewy = Wp - 390 >= Hp * 0.9 ? 390 : 0;
  widok.s = Math.min(Wp - lewy, Hp) / (2 * zasieg);
  widok.x = (Wp / 2 - (lewy + (Wp - lewy) / 2)) / widok.s; widok.y = 0;
}
function rozmiar() {
  dpr = window.devicePixelRatio || 1;
  Wp = window.innerWidth; Hp = window.innerHeight;
  kanwa.width = Math.round(Wp * dpr); kanwa.height = Math.round(Hp * dpr);
}
const ex = (x) => Wp / 2 + (x - widok.x) * widok.s;
const ey = (y) => Hp / 2 - (y - widok.y) * widok.s;

function lamana(pts, zamknieta = false) {
  g.beginPath();
  pts.forEach(([x, y], k) => (k ? g.lineTo(ex(x), ey(y)) : g.moveTo(ex(x), ey(y))));
  if (zamknieta) g.closePath();
}

function rysuj() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#121915';
  g.fillRect(0, 0, Wp, Hp);
  const { u, v, oczko, kwartal } = plan.siatka;
  const s = widok.s;

  // morze
  if (plan.brzeg.morze) {
    const [sx, sy] = plan.brzeg.s, d = plan.brzeg.d, tx = -sy, ty = sx, L = plan.R * 6;
    g.fillStyle = '#0f2a40';
    lamana([[sx * d + tx * L, sy * d + ty * L], [sx * d - tx * L, sy * d - ty * L], [sx * (d + L) - tx * L, sy * (d + L) - ty * L], [sx * (d + L) + tx * L, sy * (d + L) + ty * L]], true);
    g.fill();
  }
  // obrys
  g.strokeStyle = 'rgba(230,240,220,0.25)';
  g.lineWidth = 1;
  lamana(plan.obrys.map((r, k) => [Math.cos(k / 64 * Math.PI * 2) * r, Math.sin(k / 64 * Math.PI * 2) * r]), true);
  g.stroke();

  // oczka: kwartały w barwie strefy (zabudowa jaśniej, działka pełniej, droga ciemno)
  const { N, W, uzycie, strefa } = plan.oczka;
  const hu = kwartal[0] / 2, hv = kwartal[1] / 2;
  const sciezki = new Map();
  const sciezka = (kolor) => { if (!sciezki.has(kolor)) sciezki.set(kolor, new Path2D()); return sciezki.get(kolor); };
  for (let i = -N; i <= N; i++) {
    for (let j = -N; j <= N; j++) {
      const k = (i + N) * W + (j + N);
      const uz = uzycie[k];
      if (uz === 0 || uz === 7 || uz === 2) continue;
      // siatka gęsta planu: środek oczka z szerokości linii między blokami
      const [cx, cy] = srodekOczkaW(plan, i, j);
      if (Math.abs(ex(cx) - Wp / 2) > Wp / 2 + 400 * s || Math.abs(ey(cy) - Hp / 2) > Hp / 2 + 400 * s) continue;
      let kolor;
      if (uz === 1) kolor = BARWA_STREFY[STREFY[strefa[k]]] + 'a0';
      else if (uz === 4) kolor = BARWA_STREFY[STREFY[strefa[k]]] + 'e0';
      else if (uz === 3) kolor = '#262b2e';
      else if (uz === 5) kolor = '#d9cfb2';
      else if (uz === 6) kolor = '#1d4f7a';
      const p = sciezka(kolor);
      const r = [[hu, hv], [-hu, hv], [-hu, -hv], [hu, -hv]];
      r.forEach(([a, b], m) => {
        const x = cx + a * u[0] + b * v[0], y = cy + a * u[1] + b * v[1];
        m ? p.lineTo(ex(x), ey(y)) : p.moveTo(ex(x), ey(y));
      });
      p.closePath();
    }
  }
  // strefy nieregularne (`plan.strefyZabudowy`, reszta strefy poza kwartałami oczek: kliny przy przekątnych, łuki
  // rond, pola celów, rzeka) — obrys kształtu w barwie strefy miasta (otwory: przeciwny obieg, wypełnienie nonzero)
  for (const z of plan.strefyZabudowy || []) {
    if (!z.reszta) continue;
    const r = ramkaKsztaltu(z.reszta);
    if (ex(r.x1) < -50 || ex(r.x0) > Wp + 50 || Math.max(ey(r.y0), ey(r.y1)) < -50 || Math.min(ey(r.y0), ey(r.y1)) > Hp + 50) continue;
    const p = sciezka((BARWA_STREFY[STREFY[z.strefa]] || '#888888') + 'a0');
    for (const pr of naWielokaty(z.reszta, { tol: 0.5 })) {
      pr.p.forEach(([x, y], m) => (m ? p.lineTo(ex(x), ey(y)) : p.moveTo(ex(x), ey(y))));
      p.closePath();
    }
  }
  for (const [kolor, p] of sciezki) { g.fillStyle = kolor; g.fill(p); }

  // rzeka
  if (plan.rzeka) {
    g.strokeStyle = '#2a6ea8';
    g.lineWidth = Math.max(2, plan.rzeka.szer * s);
    g.lineJoin = 'round'; g.lineCap = 'round';
    lamana(plan.rzeka.punkty); g.stroke();
  }

  // działki szczególne: obrys + litera
  g.lineWidth = 1.2;
  for (const d of plan.dzialki) {
    if (d.rodzaj === 'wezel') continue;
    const cu = d.x * u[0] + d.y * u[1], cv = d.x * v[0] + d.y * v[1];
    const hU = d.dl / 2, hV = d.gl / 2;
    g.strokeStyle = BARWA_DZIALKI[d.rodzaj] || '#fff';
    g.beginPath();
    [[hU, hV], [-hU, hV], [-hU, -hV], [hU, -hV]].forEach(([a, b], m) => {
      const x = (cu + a) * u[0] + (cv + b) * v[0], y = (cu + a) * u[1] + (cv + b) * v[1];
      m ? g.lineTo(ex(x), ey(y)) : g.moveTo(ex(x), ey(y));
    });
    g.closePath(); g.stroke();
    if (d.rodzaj === 'kosmodrom') {
      g.fillStyle = 'rgba(169,220,245,0.85)';
      for (const [x, y] of d.pady) { g.beginPath(); g.arc(ex(x), ey(y), Math.max(2, 90 * s), 0, Math.PI * 2); g.fill(); }
    }
    const lit = LITERA_DZIALKI[d.rodzaj];
    if (lit && d.dl * s > 16) {
      g.fillStyle = '#10140f';
      g.font = `bold ${Math.max(9, Math.min(22, d.gl * s * 0.45))}px system-ui`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(lit, ex(d.x), ey(d.y));
    }
  }

  // drogi wg klas (od najniższej)
  const { wezly, krawedzie } = plan.drogi;
  g.lineCap = 'round';
  for (const [klasa] of DROGI) {
    const B = BARWA_DROGI[klasa];
    const grupy = new Map();                     // szerokość → ścieżka (każda droga swoją szerokością)
    for (const e of krawedzie) {
      if (e.klasa !== klasa) continue;
      if (!grupy.has(e.szer)) grupy.set(e.szer, new Path2D());
      const A = wezly[e.a], Bw = wezly[e.b];
      const p = grupy.get(e.szer);
      p.moveTo(ex(A.x), ey(A.y)); p.lineTo(ex(Bw.x), ey(Bw.y));
    }
    for (const [szer, p] of grupy) {
      const w = Math.max(B.w, szer * s);
      if (klasa === 'autostrada') { g.strokeStyle = '#1a1406'; g.lineWidth = w + 2; g.stroke(p); }
      if (klasa === 'dojazd') g.setLineDash([3, 3]);
      g.strokeStyle = B.c; g.lineWidth = w; g.stroke(p);
      g.setLineDash([]);
    }
  }
  // mosty (poprzeczka) i węzły wielopoziomowe (koło rzutu)
  g.strokeStyle = '#f4f4f4'; g.lineWidth = 1.5;
  for (const m of plan.mosty) {
    if (m.typ !== 'most') continue;
    g.beginPath(); g.arc(ex(m.x), ey(m.y), 2.5, 0, Math.PI * 2); g.stroke();
  }
  for (const w of plan.wezly) {
    g.strokeStyle = 'rgba(255,227,110,0.9)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(ex(w.x), ey(w.y), Math.max(4, w.r * s), 0, Math.PI * 2); g.stroke();
  }
  // wyloty w teren
  g.fillStyle = '#ffe36e';
  for (const w of plan.wyloty) {
    const a = -w.kierunek, x = ex(w.x), y = ey(w.y), r = 9;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.lineTo(x + Math.cos(a + 2.5) * r, y + Math.sin(a + 2.5) * r);
    g.lineTo(x + Math.cos(a - 2.5) * r, y + Math.sin(a - 2.5) * r);
    g.closePath(); g.fill();
  }

  // kolej magnetyczna
  for (const l of plan.kolej.linie) {
    g.strokeStyle = l.rodzaj === 'towarowa' ? '#b06aa0' : KOLEJ;
    g.lineWidth = 3; g.lineJoin = 'round';
    lamana(l.punkty, l.zamknieta); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1; g.setLineDash([6, 6]);
    lamana(l.punkty, l.zamknieta); g.stroke(); g.setLineDash([]);
  }
  for (const st of plan.kolej.stacje) {
    const r = st.typ === 'zwykla' ? 3.2 : 5;
    g.fillStyle = '#fff'; g.strokeStyle = KOLEJ; g.lineWidth = 2;
    g.beginPath(); g.arc(ex(st.x), ey(st.y), r, 0, Math.PI * 2); g.fill(); g.stroke();
  }

  // korytarze powietrzne i lądowiska
  for (const k of plan.powietrze.korytarze) {
    g.strokeStyle = POWIETRZE[k.poziom];
    if (k.poziom === 3) { g.globalAlpha = 0.35; g.lineWidth = Math.max(4, k.szer * s); g.setLineDash([]); }
    else if (k.poziom === 2) { g.globalAlpha = 0.9; g.lineWidth = 1.6; g.setLineDash([10, 5]); }
    else { g.globalAlpha = 0.9; g.lineWidth = 1.1; g.setLineDash([2, 4]); }
    lamana(k.punkty, k.zamknieta); g.stroke();
  }
  g.globalAlpha = 1; g.setLineDash([]);
  g.strokeStyle = '#7fe9ff'; g.lineWidth = 1.2;
  for (const l of plan.powietrze.ladowiska) {
    if (l.typ === 'kosmodrom') continue;
    const x = ex(l.x), y = ey(l.y), r = l.typ === 'hub' ? 6 : 3;
    g.strokeRect(x - r, y - r, 2 * r, 2 * r);
  }
  // strefy zakazane lotów
  g.strokeStyle = 'rgba(255,80,70,0.55)'; g.lineWidth = 1; g.setLineDash([4, 4]);
  for (const z of plan.powietrze.zakazane) { g.beginPath(); g.arc(ex(z.x), ey(z.y), z.r * s, 0, Math.PI * 2); g.stroke(); }
  g.setLineDash([]);

  // cele oblężenia
  for (const c of plan.cele) {
    const [lit, kol] = CEL[c.kind] || ['?', '#fff'];
    if (c.shield > 0) {
      g.strokeStyle = 'rgba(86,224,255,0.45)'; g.lineWidth = 1.5; g.setLineDash([8, 6]);
      g.beginPath(); g.arc(ex(c.x), ey(c.y), c.shield * s, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    g.fillStyle = 'rgba(30,10,10,0.85)'; g.strokeStyle = kol; g.lineWidth = 2;
    g.beginPath(); g.arc(ex(c.x), ey(c.y), Math.max(7, c.r * s), 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = kol; g.font = 'bold 12px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(lit, ex(c.x), ey(c.y));
  }

  legenda();
}

function legenda() {
  const wiersze = [];
  const strefy = new Set(plan.strefy.map((z) => z.nazwa));
  for (const n of Object.keys(NAZWA_STREFY)) if (strefy.has(n)) wiersze.push(['pole', BARWA_STREFY[n], NAZWA_STREFY[n]]);
  wiersze.push(['pole', '#262b2e', 'pas szerokiej drogi']);
  for (const [k, c, w, opis] of DROGI) wiersze.push(['linia', c, opis, Math.max(w, 2)]);
  wiersze.push(['kolej', KOLEJ, `kolej magnetyczna (estakada ${plan.kolej.h} m), stacje`]);
  for (const p of plan.powietrze.poziomy) wiersze.push(['pow', POWIETRZE[p.n], `korytarz powietrzny ${p.n}: ${p.h} m (${p.nazwa})`, p.n]);
  wiersze.push(['zakaz', '#ff5046', 'strefa zakazana lotów (cele)']);
  wiersze.push(['cel', '#ff5a4f', 'cele: B bateria, O osłona, Bz baza, K kapitol']);
  wiersze.push(['txt', '#ccd', 'działki: K kosmodrom, E elektrownia, H/M/Z/C przemysł, T terminal, F farmy, W woda, R recykling, s stacja, J zajezdnia']);
  const lh = 17, pad = 10, w = 360;
  const h = pad * 2 + 22 + wiersze.length * lh + 14;
  const x0 = 12, y0 = Hp - h - 12;
  g.fillStyle = 'rgba(8,12,10,0.82)'; g.fillRect(x0, y0, w, h);
  g.fillStyle = '#eef'; g.font = 'bold 13px system-ui'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const tytul = `Plan miasta · ${plan.styl}${plan.stolica ? ' · stolica' : ''} · R ${(plan.R / 1000).toFixed(1)} km · ziarno ${rekord.seed}${plan.brzeg.morze ? '' : ' · bez morza'}`;
  g.fillText(tytul, x0 + pad, y0 + pad + 12);
  g.font = '11.5px system-ui';
  wiersze.forEach(([typ, kol, opis, extra], k) => {
    const y = y0 + pad + 30 + k * lh;
    const xs = x0 + pad;
    if (typ === 'pole') { g.fillStyle = kol; g.fillRect(xs, y - 9, 22, 11); }
    else if (typ === 'linia') { g.strokeStyle = kol; g.lineWidth = extra; g.beginPath(); g.moveTo(xs, y - 4); g.lineTo(xs + 22, y - 4); g.stroke(); }
    else if (typ === 'kolej') { g.strokeStyle = kol; g.lineWidth = 3; g.beginPath(); g.moveTo(xs, y - 4); g.lineTo(xs + 22, y - 4); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(xs + 11, y - 4, 3, 0, 7); g.fill(); }
    else if (typ === 'pow') {
      g.strokeStyle = kol;
      if (extra === 3) { g.globalAlpha = 0.45; g.lineWidth = 6; } else { g.lineWidth = extra === 2 ? 1.6 : 1.1; g.setLineDash(extra === 2 ? [6, 3] : [2, 3]); }
      g.beginPath(); g.moveTo(xs, y - 4); g.lineTo(xs + 22, y - 4); g.stroke(); g.globalAlpha = 1; g.setLineDash([]);
    } else if (typ === 'zakaz') { g.strokeStyle = kol; g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.arc(xs + 11, y - 4, 6, 0, 7); g.stroke(); g.setLineDash([]); }
    else if (typ === 'cel') { g.strokeStyle = kol; g.lineWidth = 2; g.beginPath(); g.arc(xs + 11, y - 4, 5, 0, 7); g.stroke(); }
    g.fillStyle = typ === 'txt' ? '#aab' : '#dde';
    if (typ === 'txt') { g.font = '10.5px system-ui'; g.fillText(opis, xs, y); g.font = '11.5px system-ui'; }
    else g.fillText(opis, xs + 30, y);
  });
  g.fillStyle = '#889'; g.font = '10.5px system-ui';
  g.fillText('przeciągnij — przesuń, kółko — przybliż, dwuklik — całe miasto', x0 + pad, y0 + h - 8);
}

// ── sterowanie ──
let ciag = null;
kanwa.addEventListener('pointerdown', (e) => { ciag = { x: e.clientX, y: e.clientY }; kanwa.classList.add('ciagnie'); kanwa.setPointerCapture(e.pointerId); });
kanwa.addEventListener('pointermove', (e) => {
  if (!ciag) return;
  widok.x -= (e.clientX - ciag.x) / widok.s; widok.y += (e.clientY - ciag.y) / widok.s;
  ciag = { x: e.clientX, y: e.clientY };
  rysuj();
});
kanwa.addEventListener('pointerup', () => { ciag = null; kanwa.classList.remove('ciagnie'); });
kanwa.addEventListener('wheel', (e) => {
  e.preventDefault();
  const mx = widok.x + (e.clientX - Wp / 2) / widok.s, my = widok.y - (e.clientY - Hp / 2) / widok.s;
  const f = Math.exp(-e.deltaY * 0.0015);
  widok.s = Math.min(2, Math.max(0.002, widok.s * f));
  widok.x = mx - (e.clientX - Wp / 2) / widok.s; widok.y = my + (e.clientY - Hp / 2) / widok.s;
  rysuj();
}, { passive: false });
kanwa.addEventListener('dblclick', () => { ruszony = false; startowy(); rysuj(); });
// widok startowy: całe miasto; z adresu ?zoom= (mnożnik), ?x= ?y= (środek kadru [m])
let ruszony = false;
function startowy() {
  dopasuj();
  if (P.has('zoom')) widok.s *= liczba('zoom', 1);
  if (P.has('x')) widok.x = liczba('x', 0);
  if (P.has('y')) widok.y = liczba('y', 0);
}
kanwa.addEventListener('pointerdown', () => { ruszony = true; });
kanwa.addEventListener('wheel', () => { ruszony = true; }, { passive: true });
window.addEventListener('resize', () => { rozmiar(); if (!ruszony) startowy(); rysuj(); });

rozmiar();
startowy();
rysuj();
