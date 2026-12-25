// TERRA NOVA — ekran walki: wielki łuk z bronią 1–8, emaliowana tarcza radaru, okręt i lot na końcach łuku, znaki okrętów, celownik.
// Po łuku idzie tylko miejsce (cyfra, rowek ładowania, podziałka); pismo stoi zawsze poziomo, jak na tarczy zegara.
import { SYSTEMY, KADRY, naTekst, obraz } from '../dane.js';
import { B, STRONA, STRONA_P, STRONA_N, godlo, kreska, liczba, litery, lukEl, miniatura, pisz, plama, szerLiter, szerTekstu, wygladz } from './terra-nova-rysik.js';

export const SZCZYT = 204, GR = 14;                                       // wysokość łuku w walce i grubość wstęgi [u]
const PIERWSZE = 288, CO = 124, KRANIEC = 716;                            // miejsca broni [u od środka]: pierwsze przy radarze, rozstaw, najdalszy brzeg napisu
const KONIEC = 838, TARCZA_RADARU = 480, RAD = Math.PI / 180;             // środek okrętu i lotu na końcach łuku; szerokość kopuły radaru

export function walka({ korzen, S, P, L }) {
  const okret = miniatura(obraz(`${S.gracz.plik}-gora`)), ostrosc = () => Math.min(3, Math.max(1, (devicePixelRatio || 1) * P.sk));
  const kad = (KADRY[S.Z.kadr] || KADRY.tn).okrety.find((o) => o.strona === 'gracz'), miara = document.createElement('canvas').getContext('2d');
  // pola do klikania: stoją raz na zawsze, rysunek jest na kanwie
  const dom = document.createElement('div'); dom.className = 'pulpit'; dom.innerHTML = S.bronie.map((b, i) => (b ? `<button class="miejsce" data-a="bron|${b.k}" data-i="${i}" aria-label="${b.k} ${b.nazwa}"></button>` : '')).join('')
    + SYSTEMY.map(([k, n, id]) => `<button class="cichy" data-a="system|${id}" data-k="${k}" aria-label="${k} ${n}"></button>`).join('') + '<div class="radar"></div>';
  korzen.append(dom);
  const guziki = [...dom.querySelectorAll('.miejsce')], ciche = [...dom.querySelectorAll('.cichy')], polRadaru = dom.querySelector('.radar'), R = { oy: 0, cx: 0, cy: 0, a: 0, b: 0 };
  let pod = null;                                                          // co jest pod myszą: 'b1', 'sX', 'radar'
  dom.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); pod = b ? (b.dataset.k ? `s${b.dataset.k}` : `b${b.dataset.i}`) : e.target === polRadaru ? 'radar' : null; });
  dom.addEventListener('pointerout', (e) => { if (!e.relatedTarget || !dom.contains(e.relatedTarget)) pod = null; });
  polRadaru.addEventListener('wheel', (e) => { e.preventDefault(); P.radar.kolko(e.deltaY); }, { passive: false });
  polRadaru.addEventListener('click', (e) => { const p = P.punkt(e), k = P.radar.trafienie(p.x, p.y - R.oy, 18 * L.u); if (k) S.akcja('cel', k.nr); });

  const plynne = S.bronie.map((b) => ({ reka: b?.tryb === 'reka' ? 1 : 0, nad: 0 })), M = S.bronie.map(() => ({ x: 0, w: 0, linie: [''] })), rzad = [], tuz = (n) => Math.max(n * L.u, 10.5);

  function ustaw() {
    const u = L.u, kr = SZCZYT * u, s = TARCZA_RADARU * L.m * u;
    P.radar.kadr(s, L.cx); const o = P.radar.okregi().at(-1); R.oy = L.H - 7 * u - (o.y + o.b); R.cx = L.cx; R.cy = o.y + R.oy; R.a = o.a; R.b = o.b;
    Object.assign(polRadaru.style, { left: `${R.cx - R.a}px`, top: `${R.cy - R.b - 14 * u}px`, width: `${2 * R.a}px`, height: `${2 * R.b + 14 * u}px` });
    rozstaw(); rzadSystemow();
    for (const b of guziki) { const q = M[+b.dataset.i], w = Math.max(q.w + 10 * u, 96 * u); stanow(b, q.x - w / 2, L.y(q.x, kr) - 14 * u, w, (GR + 92 + (q.linie.length - 1) * 16 + 14) * u); }
    for (const b of ciche) { const q = rzad.find((r) => r.k === b.dataset.k); stanow(b, q.x - 8 * u, L.H - 34 * u, q.w + 16 * u, 34 * u); }
  }
  function stanow(b, x, y, szer, wys) { Object.assign(b.style, { width: `${szer}px`, height: `${wys}px`, transform: `translate(${x}px,${y}px)` }); }
  /** Rozstaw broni liczony z napisów: sąsiednie nazwy mają co najmniej 16 px odstępu; gdy brakuje miejsca do końca łuku, nazwa łamie się na dwa wiersze. */
  function rozstaw() {
    const u = L.u, m = L.m * u, px = tuz(14), szer = (t) => szerTekstu(miara, t, px, 650);
    for (const [zn, kolej] of [[-1, [3, 2, 1, 0]], [1, [4, 5, 6, 7]]]) for (const lam of [false, true]) {
      let x = 0, w0 = 0, brzeg = 0;
      kolej.forEach((i, n) => {
        const b = S.bronie[i], q = M[i], linie = !b ? [''] : lam ? b.nazwa.split(' ') : [b.nazwa], w = b ? Math.max(...linie.map(szer), 78 * m) : 0;
        x = n ? x + Math.max(CO * m, b && w0 ? (w0 + w) / 2 + 16 : 0) : Math.max(PIERWSZE * m, b ? R.a + w / 2 + 14 * u : 0);
        q.x = L.cx + zn * x; q.w = w; q.linie = linie; if (b) { w0 = w; brzeg = x + w / 2; }
      });
      if (brzeg <= KRANIEC * m || !kolej.some((i) => S.bronie[i]?.nazwa.includes(' '))) break;
    }
  }
  const czynnySystem = (id) => { const s = S.systemy; return id === 'tarcze' ? s.tarcze : id === 'hiper' ? s.hiper : id === 'warp' ? s.warp > 0 : id === 'skan' ? s.skan > 0 : id === 'mysliwce' ? s.mysliwce !== 'w hangarach' : false; };
  const napisSystemu = (id, nazwa, najdluzszy) => { const s = S.systemy, cz = czynnySystem(id); return id === 'mysliwce' && cz ? `Myśliwce: ${s.mysliwce}` : id === 'warp' && cz ? (s.warp < 1 ? `Warp ${najdluzszy ? 100 : Math.round(s.warp * 100)}%` : 'Warp gotowy') : nazwa; };
  /** Rząd systemów przy dolnej krawędzi: równe odstępy na zewnątrz od radaru, niezależnie od miejsc broni. */
  function rzadSystemow() {
    const u = L.u, od = 30 * u, pk = tuz(12), px = tuz(12.5); rzad.length = 0;
    const wpis = ([k, n, id]) => { const o = Math.max(20 * u, szerTekstu(miara, k, pk, 700) + 14 * u); return { k, n, id, o, x: 0, w: o + 7 * u + szerTekstu(miara, napisSystemu(id, n, true), px, 500) }; };
    const lewe = SYSTEMY.slice(0, 3).map(wpis), prawe = SYSTEMY.slice(3).map(wpis); let x = L.cx - R.a - 26 * u; for (const q of [...lewe].reverse()) { x -= q.w; q.x = x; x -= od; } x = L.cx + R.a + 26 * u; for (const q of prawe) { q.x = x; x += q.w + od; }
    rzad.push(...lewe, ...prawe);
  }

  // ---- PULPIT: wszystko, co niesie łuk
  function pulpit(g, dt) {
    const u = L.u, kr = SZCZYT * u;
    okretGracza(g, kr); L.wstega(g, kr, GR * u);
    kompas(g, kr);
    S.bronie.forEach((b, i) => miejsce(g, b, i, kr, dt));
    for (const q of rzad) system(g, q);
    rowkiOkretu(g, kr); lot(g, kr); komunikaty(g, kr); radar(g);
  }
  function kompas(g, kr) {
    const u = L.u, naSt = 6.2, k = S.kurs, wid = 186;
    for (let s = Math.ceil((k - wid / naSt) / 2) * 2; s <= k + wid / naSt; s += 2) {
      const xu = (s - k) * naSt, d = (s % 10 + 10) % 10 === 0, zan = wygladz((wid - Math.abs(xu)) / 40), x = L.cx + xu * u;
      L.na(g, x, kr, (g) => { g.globalAlpha = zan; g.fillStyle = B.tusz; g.fillRect(-.7 * u, (d ? 3 : 6) * u, 1.4 * u, (d ? 8 : 4) * u); });
      if (d) { g.save(); g.globalAlpha = zan * wygladz((Math.abs(xu) - 50) / 11); if (g.globalAlpha > .02) pisz(g, String((s + 360) % 360), x, L.y(x, kr) - 8 * u, tuz(12.5), { os: 'center', waga: 600 }); g.restore(); }
    }
    g.fillStyle = B.tusz; g.beginPath(); g.moveTo(L.cx - 5.5 * u, L.H - kr); g.lineTo(L.cx + 5.5 * u, L.H - kr); g.lineTo(L.cx, L.H - kr + 7 * u); g.closePath(); g.fill();
    plama(g, L.cx, L.H - kr - 20 * u, 70 * u, 30 * u, .5);
    const t = String(Math.round(S.kurs) % 360), w = litery(g, t, L.cx, L.H - kr - 9 * u, 21 * u, { odmiana: 'dumny', os: 'center', obw: 2.4 * u });
    lukEl(g, L.cx + w / 2 + 7 * u, L.H - kr - 27 * u, 2.9 * u, 2.9 * u, 0, 7, u, B.kosc, 1.8, 2);
  }
  function miejsce(g, b, i, kr, dt) {
    const u = L.u, { x, linie } = M[i], p = plynne[i];
    if (!b) { L.na(g, x, kr, (g) => { g.fillStyle = 'rgba(13,34,54,.4)'; g.beginPath(); g.arc(0, 7 * u, 1.8 * u, 0, 7); g.fill(); }); return; }
    const e = 1 - Math.exp(-dt * 14), got = S.gotowosc(b), krotki = b.cykl < 1.2 && b.tryb === 'auto';
    p.reka += ((b.tryb === 'reka' || (b.wybrana && b.tryb === 'celownik') ? 1 : 0) - p.reka) * e; p.nad += ((pod === `b${i}` ? 1 : 0) - p.nad) * e;
    const r = p.reka, barwa = r > .5 ? B.zloto : B.kosc, ile = krotki ? 1 : got, pol = (44 + 5 * r) * L.m * u, y = L.y(x, kr);
    plama(g, x, y + (GR + 62) * u, 92 * u, 58 * u, .62);
    L.wpust(g, x - pol, x + pol, kr, 7 * u, (4.6 + 2 * r) * u, ile, r > .5 ? B.zloto : B.tusz);
    // lufy: kreski podziałki stojące na wstędze, martwa — krótka
    L.na(g, x, kr, (g) => { const n = b.wszystkie, co = Math.min(9.5, 76 / Math.max(1, n - 1)) * u; if (n > 1) for (let k = 0; k < n; k++) { const X = (k - (n - 1) / 2) * co, zyje = k < b.zywe, h = (zyje ? 9 : 3) * u, y0 = -3.6 * u; g.lineCap = 'round'; for (const [w, c] of [[5.4, B.obw], [2.4, zyje ? B.kosc : B.alarm]]) { g.lineWidth = w * u; g.strokeStyle = c; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, y0 - h); g.stroke(); } } });
    litery(g, b.k, x, y + (GR + 49 + 2 * r) * u, (39 + 4 * r) * u, { odmiana: r > .5 ? 'dumny' : 'lekki', os: 'center', barwa, obw: 2.6 * u, napel: ile, pod: r > .5 ? 'rgba(255,184,74,.32)' : 'rgba(255,246,230,.34)' });
    const px = tuz(14), wiersz = Math.max(16 * u, px * 1.14), y1 = y + (GR + 70) * u; linie.forEach((t, n) => pisz(g, t, x, y1 + n * wiersz, px, { os: 'center', waga: 650, barwa: r > .5 ? '#ffe0ad' : '#fffaf0' }));
    const st = stan(b), licz = b.wszystkie > 1 ? `${b.zywe}/${b.wszystkie}` : '', ps = tuz(13), a = licz ? szerTekstu(g, licz, ps, 600) : 0, c = szerTekstu(g, st, ps, 700), od = licz ? 9 * u : 0, x0 = x - (a + od + c) / 2, y2 = y1 + (linie.length - 1) * wiersz + Math.max(18 * u, ps * 1.34);
    if (licz) pisz(g, licz, x0, y2, ps, { waga: 600, barwa: b.zywe < b.wszystkie ? '#ffc7b4' : B.kosc });
    pisz(g, st, x0 + a + od, y2, ps, { waga: 700, barwa: r > .5 ? B.zloto : B.kosc });
    if (p.nad > .02) { g.save(); g.globalAlpha = p.nad; kreska(g, [[x - 30 * u * p.nad, y2 + 7 * u], [x + 30 * u * p.nad, y2 + 7 * u]], u, B.kosc, 1.6, 1.6); g.restore(); }
  }
  const stan = (b) => { const t = S.napisBroni(b); return t === 'AUTO' ? 'Auto' : t === 'RĘKA' ? 'Ręka' : t === 'SALWA' ? 'Salwa' : t === 'GOTOWA' ? 'Gotowa' : t; };
  /** System: klawisz w cienkim owalu (jak Esc i Enter w panelach) i cicha nazwa. */
  function system(g, { k, n, id, x, w, o }) {
    const u = L.u, s = S.systemy, czynny = czynnySystem(id), jasny = pod === `s${k}`, y = L.H - 13 * u, h = Math.max(18 * u, tuz(12) * 1.42), ys = y - tuz(12.5) * .36, ile = id === 'warp' ? s.warp : id === 'skan' ? s.skan / 1.8 : czynny ? 1 : 0, barwa = czynny ? B.zloto : jasny ? '#fff' : '#cfc7b8';
    plama(g, x + w / 2, ys, w * .72, 21 * u, .5);
    g.beginPath(); g.roundRect(x, ys - h / 2, o, h, h / 2); g.lineWidth = 4 * u; g.strokeStyle = 'rgba(5,14,26,.7)'; g.stroke(); if (ile > 0) { g.save(); g.clip(); g.fillStyle = B.zloto; g.fillRect(x, ys - h / 2, o * Math.min(1, ile), h); g.restore(); }
    g.lineWidth = 1.3 * u; g.strokeStyle = barwa; g.stroke();
    pisz(g, k, x + o / 2, ys + tuz(12) * .355, tuz(12), { os: 'center', waga: 700, obw: ile < .5, barwa: ile >= .5 ? B.tusz : czynny ? '#fff' : barwa });
    pisz(g, napisSystemu(id, n), x + o + 7 * u, y, tuz(12.5), { waga: 500, barwa: czynny ? '#ffe0ad' : barwa });
  }

  // ---- lewy koniec łuku: własny okręt. Stan widać na samym obrazie: ubywa łuku tarczy, a kadłub dostaje wypalone rany i ciemnieje ku czerwieni.
  const RANY = [[.66, .34, .06, .02], [.27, .66, .05, .08], [.44, .52, .056, .17], [.76, .66, .05, .26], [.14, .36, .066, .34], [.52, .74, .06, .43], [.34, .26, .055, .5], [.86, .34, .046, .58], [.2, .5, .07, .66], [.62, .5, .06, .76]], ran = { k: '', c: document.createElement('canvas') };
  function zRanami(w) {
    const d = 1 - S.kadlub, sk = ostrosc(), W = Math.round(w * sk), H = Math.max(1, Math.round(W * okret.prop)), klucz = `${W}|${okret.gotowy}|${Math.round(d * 60)}`; if (ran.k === klucz) return ran.c;
    ran.k = klucz; ran.c.width = W; ran.c.height = H; const g = ran.c.getContext('2d'); okret.rys(g, W / 2, H / 2, W); g.globalCompositeOperation = 'source-atop';
    if (d > .1) { g.fillStyle = `rgba(24,20,24,${Math.min(.55, (d - .1) * .7)})`; g.fillRect(0, 0, W, H); } if (d > .55) { g.fillStyle = `rgba(255,74,40,${Math.min(.42, .16 + (d - .55) * .8)})`; g.fillRect(0, 0, W, H); }
    // rana: poszarpana smuga z kilku plam wzdłuż kadłuba, najpierw żar wszystkich, potem sadza na wierzch, więc brzeg wychodzi nierówny
    for (let faza = 0; faza < 2; faza++) RANY.forEach(([x, y, r, prog], nr) => {
      const s = Math.min(1, (d - prog) / .12); if (s <= 0) return; const kat = -.5 + (nr * 37 % 10) / 10;
      for (let k = 0; k < 6; k++) { const t = (k - 2.5) * r * .42 * s, los = ((nr * 13 + k * 29) % 17) / 17 - .5, X = (x + t * Math.cos(kat)) * W, Y = y * H + (t * Math.sin(kat) + los * r * .5) * W, rr = r * W * (.3 + .26 * Math.abs(((nr * 7 + k * 11) % 9) / 9)) * (.5 + .5 * s) * (faza ? 1 : 1.3); g.beginPath(); g.ellipse(X, Y, rr * 1.25, rr * .8, kat + los, 0, 7); g.fillStyle = faza ? 'rgba(17,14,18,.96)' : k % 2 ? 'rgba(255,150,72,.9)' : 'rgba(236,98,38,.85)'; g.fill(); }
    });
    return ran.c;
  }
  const slaba = () => S.tarcza < .25, slaby = () => S.kadlub < .4;
  function okretGracza(g, kr) {
    const u = L.u, x = L.x(-KONIEC), m = L.m;
    L.na(g, x, kr, (g) => {
      const cy = -57 * u, a = 111 * m * u, b = 47 * u, w = 190 * m * u, pol = Math.PI * S.tarcza; plama(g, 0, cy, 150 * m * u, 74 * u, .62);
      if (okret.gotowy) { const c = zRanami(w), h = w * okret.prop; g.save(); g.shadowColor = 'rgba(3,9,17,.95)'; g.shadowBlur = 7 * u; g.imageSmoothingQuality = 'high'; g.drawImage(c, -w / 2, cy - h / 2, w, h); g.restore(); }
      if (S.tarcza <= .01) { for (let i = 0; i < 11; i++) { const k = i / 11 * 6.283 + .12, r = 1.03 + .07 * ((i * 7) % 5) / 4; lukEl(g, Math.cos(k + .2) * 5 * u, cy + Math.sin(k + .2) * 5 * u, a * r, b * r, k, k + .17 + .13 * (i % 3), u, B.alarm, 2, 1.5, .02 * ((i % 3) - 1)); } return; }   // tarcza pękła: skorupa w kawałkach
      lukEl(g, 0, cy, a, b, pol, 2 * Math.PI - pol, u, 'rgba(255,246,230,.42)', 1.3, 1.5);
      lukEl(g, 0, cy, a, b, -pol, pol, u, slaba() ? B.alarm : B.tarcza, 5, 1.9); for (const s of [-1, 1]) { const X = Math.cos(s * pol) * a, Y = cy + Math.sin(s * pol) * b; g.beginPath(); g.arc(X, Y, 4.6 * u, 0, 7); g.lineWidth = 2 * u; g.strokeStyle = B.obw; g.stroke(); g.fillStyle = '#fff'; g.fill(); }
    });
  }
  function rowkiOkretu(g, kr) {
    const u = L.u, X = (v) => L.x(v), rz = 7.4 * u;
    L.wpust(g, X(-944), X(-854), kr, 7 * u, rz, S.kadlub, slaby() ? '#d3301f' : B.tusz); L.wpust(g, X(-836), X(-726), kr, 7 * u, rz, S.tarcza, slaba() ? '#d3301f' : '#2b86ab');
    const wart = (xu, nazwa, t, j, zle) => { const x = X(xu), y = L.y(X(xu + 40), kr); plama(g, x + 42 * u, y + (GR + 34) * u, 84 * u, 44 * u, .6); pisz(g, nazwa, x, y + (GR + 21) * u, tuz(13), { waga: 600, barwa: '#efe8da' }); liczba(g, t, j, x, y + (GR + 48) * u, 20 * u, { obw: 2.4 * u, barwa: zle ? B.alarm : '#fffaf0' }); };
    wart(-947, 'Kadłub', String(Math.round(S.kadlub * 100)), '%', slaby()); wart(-839, 'Tarcza', naTekst(S.tarczaHp), '', slaba());
  }
  // prawy koniec łuku: lot
  function lot(g, kr) {
    const u = L.u, x0 = L.x(728), x1 = L.x(840), y0 = L.y(x0, kr), k1 = L.y(L.x(768), kr), k2 = L.y(L.x(884), kr);
    plama(g, x0 + 74 * u, y0 - 28 * u, 120 * u, 44 * u, .5); liczba(g, String(Math.round(S.v)), 'm/s', x0, y0 - 11 * u, 38 * u, { obw: 2.6 * u, odmiana: 'lekki', px: tuz(16) });
    L.wpust(g, x0 + 3 * u, L.x(944), kr, 7 * u, 7.4 * u, S.v / S.vMax);
    plama(g, x0 + 44 * u, k1 + (GR + 44) * u, 84 * u, 54 * u, .6); pisz(g, 'Wysokość', x0, k1 + (GR + 21) * u, tuz(13), { waga: 600, barwa: '#efe8da' }); liczba(g, String(S.wys), 'm', x0, k1 + (GR + 48) * u, 20 * u, { obw: 2.4 * u, barwa: '#fffaf0', px: tuz(15) });
    if (S.pion) { const s = S.pion > 0 ? 1 : -1, y = k1 + (GR + 69) * u, h = 5 * u, q = [[x0 + 1 * u, y - 4.6 * u + h * s], [x0 + 6.5 * u, y - 4.6 * u - h * s], [x0 + 12 * u, y - 4.6 * u + h * s]]; g.beginPath(); q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 3.4 * u; g.strokeStyle = B.obw; g.stroke(); g.fillStyle = B.kosc; g.fill(); pisz(g, `${Math.abs(S.pion)} m/s`, x0 + 18 * u, y, tuz(13), { waga: 600 }); }
    const szybki = S.systemy.hiper || S.systemy.warp >= 1; plama(g, x1 + 46 * u, k2 + (GR + 34) * u, 88 * u, 44 * u, .6); pisz(g, 'Napęd', x1, k2 + (GR + 21) * u, tuz(13), { waga: 600, barwa: '#efe8da' });
    litery(g, S.systemy.hiper ? 'Hiper' : S.systemy.warp >= 1 ? 'Warp' : S.tryb, x1, k2 + (GR + 46) * u, 15 * u * Math.min(1, L.m + .06), { obw: 2.4 * u, odmiana: 'dumny', barwa: szybki ? B.zloto : '#fffaf0' });
  }
  function komunikaty(g, kr) {
    const u = L.u, x = L.x(-684), y0 = Math.min(L.y(x, kr), L.y(x + 190 * u, kr)) - 25 * u, px = tuz(13.5), co = Math.max(19 * u, px * 1.35);
    S.komunikaty.slice(0, 3).forEach(([, t, ton], i) => { const w = szerTekstu(g, t, px, i ? 550 : 650), y = y0 - i * co; g.save(); plama(g, x + w / 2, y - px * .35, w * .66, 20 * u, [.6, .5, .4][i]); g.globalAlpha = [1, .88, .74][i]; pisz(g, t, x, y, px, { waga: i ? 550 : 650, barwa: ton === 'zle' ? '#ffbfa9' : ton === 'dobre' ? '#ffe0ad' : B.kosc }); g.restore(); });
  }
  // emaliowana tarcza radaru: jasna, z tuszem i barwami stron
  function radar(g) {
    const u = L.u, { cx, cy, a, b, oy } = R; P.radar.kadr(TARCZA_RADARU * L.m * u, L.cx);
    const el = (k, dy = 0) => { g.beginPath(); g.ellipse(cx, cy + dy, a * k, b * k, 0, 0, 7); };
    g.save(); g.shadowColor = 'rgba(3,9,17,.8)'; g.shadowBlur = 14 * u; el(1.03); g.fillStyle = B.cienPapieru; g.fill(); g.restore();
    let q = g.createLinearGradient(0, cy - b, 0, cy + b); q.addColorStop(0, '#fffdf6'); q.addColorStop(1, '#c7b793'); el(1.03); g.fillStyle = q; g.fill(); g.lineWidth = u; g.strokeStyle = 'rgba(5,14,26,.7)'; g.stroke();
    q = g.createRadialGradient(cx, cy - b * .3, 0, cx, cy, a); q.addColorStop(0, '#fbf5e8'); q.addColorStop(.72, '#f0e7d4'); q.addColorStop(1, '#dccfb3'); el(.985); g.fillStyle = q; g.fill(); g.lineWidth = 1.2 * u; g.strokeStyle = 'rgba(13,34,54,.75)'; g.stroke();
    const O = P.radar.okregi(), zas = P.radar.zasieg; g.lineWidth = u;
    for (let k = 0; k < 24; k++) { const w = k * 15 * RAD, dl = k % 6 === 0 ? .08 : .035, p = P.radar.rzut(Math.cos(w) * .975, Math.sin(w) * .975), r = P.radar.rzut(Math.cos(w) * (.975 - dl), Math.sin(w) * (.975 - dl)); g.beginPath(); g.moveTo(p.x, p.y + oy); g.lineTo(r.x, r.y + oy); g.strokeStyle = 'rgba(13,34,54,.6)'; g.stroke(); }
    for (const o of O) if (!o.skraj) { g.beginPath(); g.ellipse(cx, o.y + oy, o.a, o.b, 0, 0, 7); g.strokeStyle = 'rgba(13,34,54,.34)'; g.stroke(); }
    // zasięg broni w ręce: jedyna złota nitka na radarze
    const z = S.zasieg / zas; if (z > 0 && z < .97) { const n = 72; g.beginPath(); for (let i = 0; i <= n; i++) { const w = i / n * Math.PI * 2, p = P.radar.rzut(Math.cos(w) * z, Math.sin(w) * z); i ? g.lineTo(p.x, p.y + oy) : g.moveTo(p.x, p.y + oy); } g.lineWidth = 1.9 * u; g.strokeStyle = B.zloto2; g.stroke(); }
    // podpisy okręgów z przodu tarczy, na samej linii
    for (const o of O) if (!o.skraj && o.km / zas < .9 && o.km / zas > .22) { const k = -74 * RAD, p = P.radar.rzut(Math.cos(k) * o.km / zas, Math.sin(k) * o.km / zas), t = `${o.km} km`, px = tuz(12), w = szerTekstu(g, t, px, 650); g.fillStyle = '#efe6d3'; g.beginPath(); g.roundRect(p.x - w / 2 - 4 * u, p.y + oy - px * .62, w + 8 * u, px * 1.2, px * .6); g.fill(); pisz(g, t, p.x, p.y + oy + px * .36, px, { os: 'center', obw: false, barwa: B.tusz2, waga: 650 }); }
    // własny okręt
    const w = kad?.kurs ?? 0, D = (d, s) => { const p = P.radar.rzut(Math.cos(w + d) * s, Math.sin(w + d) * s); return [p.x, p.y + oy]; }, dz = [D(0, .125), D(2.5, .092), D(Math.PI, .04), D(-2.5, .092)]; g.beginPath(); dz.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = B.tusz; g.fill(); g.lineWidth = 1.4 * u; g.strokeStyle = B.zloto2; g.stroke();
    for (const k of P.radar.punkty()) { k.py = Math.min(k.py, L.H - 10 * u - oy); const ex = (k.px - cx) / a, ey = (k.py + oy - cy) / b; kontaktRadaru(g, k, oy, u * 1.2, ex * ex + ey * ey > 1.03); }   // znak głęboko pod okrętem nie wychodzi za ekran, a poza jasną tarczą bierze barwy obrazu gry
    const px = tuz(13); plama(g, cx + a * .9, L.H - 13 * u - px * .3, 34 * u, 16 * u, .5); pisz(g, `${Math.round(zas)} km`, cx + a * .81, L.H - 13 * u, px, { waga: 650 });
  }
  /** Jeden język znaków: myśliwiec to ten sam kształt co duży okręt, tylko mały i bez nóżki — swój: kropka z łukiem przed dziobem, wróg: wąski romb. */
  function kontaktRadaru(g, k, oy, u, naCiemnym = false) {
    const c = (naCiemnym ? STRONA : STRONA_P)[k.strona] || B.tusz, y = k.py + oy, sy = k.sy + oy, r = ({ superkapitał: 6, pancernik: 5.4, niszczyciel: 4.7, fregata: 4, frachtowiec: 4.4 }[k.klasa] || 4) * u * k.s;
    if (k.rodzaj === 'mysliwiec') {
      const q = u * k.s; g.save(); g.translate(k.px, y); g.rotate(k.kat); g.fillStyle = g.strokeStyle = c;
      if (k.strona === 'swoj') { g.beginPath(); g.arc(0, 0, 2.1 * q, 0, 7); g.fill(); g.lineWidth = 1.3 * q; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 4.4 * q, -.85, .85); g.stroke(); }
      else { g.beginPath(); g.moveTo(4.8 * q, 0); g.lineTo(0, 2.4 * q); g.lineTo(-4.8 * q, 0); g.lineTo(0, -2.4 * q); g.closePath(); g.fill(); }
      g.restore(); return;
    }
    if (k.rodzaj === 'rakieta') { g.lineCap = 'round'; g.lineWidth = 1.7 * u; g.strokeStyle = c; g.beginPath(); g.moveTo(k.px, y); g.lineTo(k.px - Math.cos(k.kat) * 9 * u, y - Math.sin(k.kat) * 9 * u); g.stroke(); return; }
    if (Math.abs(y - sy) > 2 * u) { g.lineWidth = 1.3 * u; g.strokeStyle = c; g.globalAlpha = k.pod ? .5 : .85; g.beginPath(); g.moveTo(k.sx, sy); g.lineTo(k.px, y); g.stroke(); g.beginPath(); g.ellipse(k.sx, sy, 2.2 * u, 1.1 * u, 0, 0, 7); g.fillStyle = c; g.fill(); g.globalAlpha = 1; }
    if (k.rodzaj === 'stacja') { g.lineWidth = 1.7 * u; g.strokeStyle = c; g.strokeRect(k.px - 6 * u, y - 4 * u, 12 * u, 8 * u); g.beginPath(); g.moveTo(k.px - 10 * u, y); g.lineTo(k.px + 10 * u, y); g.stroke(); return; }
    godlo(g, k.strona, k.px, y, k.poza ? r * .75 : r, { u, barwa: c, pelne: k.poza || k.strona === 'wrak' ? 0 : 1, obw: naCiemnym ? 1.6 : 0, linia: k.strona === 'wrak' ? 1.8 : 1.4, tlo: naCiemnym ? 'rgba(5,14,26,.7)' : '#f0e7d4' });
    if (k.cel) { g.lineWidth = 2 * u; g.strokeStyle = B.zloto2; for (const s of [0, Math.PI]) { g.beginPath(); g.arc(k.px, y, r + 5.5 * u, s - .95, s + .95); g.stroke(); } }
  }

  // ---- ZNAKI OKRĘTÓW w kadrze
  const pkm = (() => { let px = 0, m = 0; for (const k of S.kontakty) { const d = Math.hypot(k.x - 2560, (720 - k.y) / .643); if (k.km && d) { px += d; m += k.km; } } return m ? px / m : 400; })();
  const odleglosc = (x, y) => { const X = (x - P.kx) / P.k, Y = (y - P.ky) / P.k; return Math.hypot(X - 2560, (720 - Y) / .643) / pkm; };
  const km = (v) => `${naTekst(v, 1)} km`;
  function znak(g, k, q, o = {}) {
    const u = L.u, pt = (n) => Math.max(n * u, 10.5), szer = q.x1 - q.x0, duzy = szer > 96 * u, r = (duzy ? 8.5 : 7) * u, c = STRONA[k.strona], noga = duzy ? 20 * u : 9 * u, y0 = duzy ? Math.max(q.y0 + (q.y1 - q.y0) * .16, 8 * u) : q.y0, zx = q.cx, zy = Math.max(26 * u, y0 - noga - r * 1.3);
    if (zy + r * 1.3 < y0) kreska(g, [[zx, zy + r * 1.3], [zx, y0]], u, c, 1.5, 1.5);
    if (!duzy) polowki(g, k.strona, q, u, c);
    godlo(g, k.strona, zx, zy, r, { u, pelne: k.kadlub });
    if (o.podpis) { const lewo = zx + r + 9 * u + szerTekstu(g, o.podpis, pt(13), 600) > L.W - 8 * u; pisz(g, o.podpis, lewo ? zx - r - 9 * u : zx + r + 9 * u, zy + 4.6 * u, pt(13), { waga: 600, os: lewo ? 'right' : 'left' }); }
    return { x: zx, y: zy, r };
  }
  /** Mały albo daleki okręt: dwie otwarte połówki znaku po bokach, kadłub między nimi zostaje odsłonięty. */
  function polowki(g, strona, q, u, c) {
    const a = Math.max(15 * u, (q.x1 - q.x0) / 2 + 7 * u), b = Math.max(11 * u, (q.y1 - q.y0) / 2 + 5 * u), x = q.cx, y = q.cy;
    if (strona === 'swoj') for (const s of [0, Math.PI]) lukEl(g, x, y, a, b, s - .72, s + .72, u, c, 1.8, 1.6);
    else for (const s of [-1, 1]) { const e = Math.min(b, 13 * u); kreska(g, strona === 'wrog' ? [[x + s * (a - e * .62), y - e], [x + s * a, y], [x + s * (a - e * .62), y + e]] : [[x + s * (a - 5 * u), y - e * .8], [x + s * a, y - e * .8], [x + s * a, y + e * .8], [x + s * (a - 5 * u), y + e * .8]], u, c, 1.8, 1.6); }
  }
  /** Namierzony: złote łuki wokół kadłuba i nitka do opisu. */
  function namierzony(g, k, q) {
    const u = L.u, pt = (n) => Math.max(n * u, 10.5), a = (q.x1 - q.x0) / 2 + 16 * u, b = Math.max(18 * u, (q.y1 - q.y0) / 2 + 9 * u), W = Math.max(178 * u, szerLiter(k.okret.nazwa, 13.5 * u, 'dumny') + 2 * u), H = 74 * u;
    for (const s of [0, Math.PI]) lukEl(g, q.cx, q.cy, a, b, s - .5, s + .5, u, B.zloto, 2.2, 1.9);
    const dol = L.y(L.cx, SZCZYT * u) - H - 34 * u, yB = Math.max(20 * u, Math.min(q.cy - 22 * u, dol)), xC = Math.max(14 * u, Math.min(L.W - W - 14 * u, q.cx - W / 2)), srX = Math.max(xC + 4 * u, Math.min(xC + W - 4 * u, q.cx));
    const miejsca = [{ x: q.cx + a + 32 * u, y: yB, od: (p) => [[q.cx + a, q.cy], [p.x - 10 * u, q.cy]] }, { x: q.cx - a - 32 * u - W, y: yB, od: (p) => [[q.cx - a, q.cy], [p.x + W + 8 * u, q.cy]] },
      { x: xC, y: q.cy + b + 40 * u, od: (p) => [[srX, q.cy + b * .72], [srX, p.y - 19 * u]] }, { x: xC, y: q.cy - b - H - 8 * u, od: (p) => [[srX, q.cy - b * .72], [srX, p.y + H - 14 * u]] }];
    const kara = (p, i) => { let z = i * 5; if (p.x < 10 * u || p.x + W > L.W - 10 * u || p.y < 20 * u || p.y > dol) z += 1e6; for (const o of S.kontakty) { if (o === k) continue; const r = P.pole(o); if (!r?.wKadrze) continue; const X = Math.min(p.x + W, r.x1 + 24 * u) - Math.max(p.x, r.x0 - 24 * u), Y = Math.min(p.y + H, r.y1 + 46 * u) - Math.max(p.y - 16 * u, r.y0 - 44 * u); if (X > 0 && Y > 0) z += 100 + X * Y; } return z; };
    let naj = miejsca[0], nk = 1e12; miejsca.forEach((p, i) => { const z = kara(p, i); if (z < nk) { nk = z; naj = p; } }); const { x, y } = naj, od = naj.od(naj);
    kreska(g, od, u, B.zloto, 1.6, 1.6); opisCelu(g, k, x, y, W, u, pt);
  }
  function opisCelu(g, k, x, y, W, u, pt) {
    litery(g, k.okret.nazwa, x, y, 13.5 * u, { obw: 2.2 * u, odmiana: 'dumny' });
    pisz(g, `${km(k.km)}${k.km > S.zasieg ? ' · poza zasięgiem' : ''}`, x, y + 20 * u, pt(13.5), { waga: 600 });
    const px = pt(12.5), et = Math.max(szerTekstu(g, 'Kadłub', px, 500), szerTekstu(g, 'Tarcza', px, 500)) + 10 * u, lb = szerTekstu(g, '100%', px, 600) + 6 * u;
    const pas = (dy, n, v, c) => { const x0 = x + et, w = 178 * u - et - lb, Y = y + dy * u; pisz(g, n, x, Y + 4.4 * u, pt(12.5), { waga: 500, barwa: '#efe8da' }); kreska(g, [[x0, Y], [x0 + w, Y]], u, 'rgba(255,246,230,.3)', 2.6, 1.7); if (v > .01) kreska(g, [[x0, Y], [x0 + w * v, Y]], u, c, 2.8, 0); pisz(g, `${Math.round(v * 100)}%`, x + 178 * u, Y + 4.4 * u, px, { os: 'right', waga: 600 }); };
    pas(36, 'Tarcza', k.tarcza, B.tarcza); pas(53, 'Kadłub', k.kadlub, STRONA[k.strona]);
  }
  /** Poza kadrem: godło przy krawędzi i grot w stronę okrętu. */
  function groty(g, lista, podpisy = false) {
    const u = L.u, pt = (n) => Math.max(n * u, 10.5), X = L.W / 2, Y = L.H * .46, m = 34 * u, wynik = [];
    for (const [k, q] of lista) {
      const dx = q.cx - X, dy = q.cy - Y, t = Math.min(dx ? ((dx > 0 ? L.W - m : m) - X) / dx : 1e9, dy < 0 ? (m - Y) / dy : 1e9, dy > 0 ? dolna(X + dx, Y, dy, dx) : 1e9);
      const x = X + dx * t, y = Y + dy * t; wynik.push({ k, x, y, kat: Math.atan2(dy, dx), bok: x < m + 2 || x > L.W - m - 2 });
    }
    for (let i = 0; i < 6; i++) for (const p of wynik) for (const r of wynik) if (p !== r) { const d = Math.hypot(p.x - r.x, p.y - r.y), po = 50 * u; if (d < po) { const c = (po - d) / 2, os = p.bok ? 'y' : 'x', s = p[os] === r[os] ? (p.k.nr > r.k.nr ? 1 : -1) : Math.sign(p[os] - r[os]); p[os] = Math.max(m, p[os] + s * c); } }
    for (const { k, x, y, kat } of wynik) {
      const c = STRONA[k.strona], r = 6.6 * u, cel = k.nr === S.cel, ex = Math.cos(kat), ey = Math.sin(kat), q = 21 * u, w = 5.5 * u, gr = [[x + ex * q, y + ey * q], [x + ex * (q - 8 * u) - ey * w, y + ey * (q - 8 * u) + ex * w], [x + ex * (q - 8 * u) + ey * w, y + ey * (q - 8 * u) - ex * w]];
      g.beginPath(); gr.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4.2 * u; g.strokeStyle = B.obw; g.stroke(); g.fillStyle = cel ? B.zloto : c; g.fill();
      godlo(g, k.strona, x, y, r, { u, pelne: k.kadlub }); if (cel) for (const s of [0, Math.PI]) lukEl(g, x, y, r + 7 * u, r + 7 * u, s + kat + Math.PI / 2 - .6, s + kat + Math.PI / 2 + .6, u, B.zloto, 2, 1.6);
      const t = podpisy ? `${STRONA_N[k.strona]} poza kadrem, ${km(k.km)}` : cel ? `${k.okret.nazwa} ${km(k.km)}` : km(k.km), pion = Math.abs(ey) > .8, os = pion ? 'center' : ex > 0 ? 'right' : 'left'; let tx = x - ex * 17 * u, ty = y + 4.6 * u; if (pion) { tx = x; ty = y - Math.sign(ey) * 17 * u + (ey > 0 ? 0 : 9 * u); } const sz = szerTekstu(g, t, pt(12.5), 600); if (pion) tx = Math.max(sz / 2 + 8 * u, Math.min(L.W - sz / 2 - 8 * u, tx));
      pisz(g, t, tx, ty, pt(12.5), { os, waga: 600 });
    }
    return wynik;
  }
  function dolna(kx, Y, dy, dx) { const u = L.u; let t = 1; for (let i = 0; i < 5; i++) { const x = L.W / 2 + dx * t; t = (Math.min(L.H - 34 * u, S.ekran === 'oznaczenia' ? L.H - 410 * u : L.y(Math.max(0, Math.min(L.W, x)), P.krLuku) - (S.ekran === 'wezwania' && Math.abs(x - L.cx) < 540 * u ? 112 : 46) * u) - Y) / dy; } return t; }

  function znaki(g) {
    const m = P.mysz, poza = []; let nad = null;
    for (const k of S.kontakty) { const q = P.pole(k); if (!q) continue; if (!q.wKadrze) { poza.push([k, q]); continue; } if (m.nad && m.x > q.x0 - 8 && m.x < q.x1 + 8 && m.y > q.y0 - 8 && m.y < q.y1 + 8 && (!nad || q.x1 - q.x0 < nad[1].x1 - nad[1].x0)) nad = [k, q]; }
    const op = S.ekran === 'oznaczenia'; groty(g, poza, op);
    for (const k of S.kontakty) { const q = P.pole(k); if (!q?.wKadrze || k.nr === S.cel) continue; znak(g, k, q, { podpis: op ? slowem(k, q) : nad?.[0] === k ? k.okret.nazwa : null }); }
    const c = S.celOkret, q = c && P.pole(c); if (q?.wKadrze) { namierzony(g, c, q); znak(g, c, q, { podpis: op ? `${STRONA_N[c.strona]}, namierzony` : null }); }
    nadKontaktem = nad?.[0] || null;
  }
  const slowem = (k, q) => `${STRONA_N[k.strona]}${k.kadlub < .5 ? `, uszkodzony ${Math.round(k.kadlub * 100)}%` : q.x1 - q.x0 > 96 * L.u ? ', blisko' : ', daleko'}`;
  let nadKontaktem = null;
  function skan(g) {                                                       // fala skanu: jedna cienka elipsa płynąca od okrętu
    const s = S.systemy.skan; if (!(s > 0)) return; const t = 1 - s / 1.8, p = P.naEkran(2560, 720), r = (120 + 2300 * t) * P.k; g.save(); g.globalAlpha = 1 - t * t; lukEl(g, p.x, p.y, r, r * .643, 0, 7, L.u, B.kosc, 1.8, 1.2); g.restore();
  }
  function celownik(g) {
    const m = P.mysz, u = L.u, pt = (n) => Math.max(n * u, 10.5); const jest = m.nad && !pod && m.y < L.y(m.x, SZCZYT * u) - 8 * u; korzen.style.cursor = jest ? 'none' : 'default'; if (!jest) return;
    const { x, y } = m, b = S.broniWRece, gl = b[0], r = 23 * u, got = b.length ? Math.min(...b.map((q) => S.gotowosc(q))) : 0, d = nadKontaktem ? nadKontaktem.km : odleglosc(x, y), daleko = b.length && d > S.zasieg;
    lukEl(g, x, y, r, r, 0, 7, u, b.length ? 'rgba(255,184,74,.36)' : 'rgba(255,246,230,.75)', 1.6, 1.7);
    if (b.length) lukEl(g, x, y, r, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.001, got), u, daleko ? '#e9dfcb' : B.zloto, 2.6, 0);
    for (let i = 0; i < 4; i++) { const w = i * Math.PI / 2, c = Math.cos(w), s = Math.sin(w); kreska(g, [[x + c * (r - 7 * u), y + s * (r - 7 * u)], [x + c * (r + 5 * u), y + s * (r + 5 * u)]], u, B.kosc, 1.7, 1.5); }
    g.beginPath(); g.arc(x, y, 1.9 * u, 0, 7); g.lineWidth = 2.6 * u; g.strokeStyle = B.obw; g.stroke(); g.fillStyle = B.kosc; g.fill();
    // stan gracza przy kursorze: tarcza z lewej, kadłub z prawej strony pierścienia
    const R2 = r + 11 * u, k = (od, v, c) => { lukEl(g, x, y, R2, R2, od - .8, od + .8, u, 'rgba(255,246,230,.28)', 1.6, 1.4); if (v > .01) lukEl(g, x, y, R2, R2, od + (od > 1 ? .8 - 1.6 * v : -.8), od + (od > 1 ? .8 : -.8 + 1.6 * v), u, c, 2.4, 0); };
    k(Math.PI, S.tarcza, B.tarcza);
    pisz(g, `${Math.round(S.tarcza * 100)}%`, x - R2 - 7 * u, y + 4.6 * u, pt(12.5), { os: 'right', waga: 600, barwa: B.tarcza });
    const naPrawo = x + 190 * u < L.W, X = naPrawo ? x + r + 13 * u : x - R2 - 50 * u, os = naPrawo ? 'left' : 'right';
    pisz(g, km(d), X, y - (b.length ? 2 : -5) * u, pt(15), { waga: 650, os });
    if (gl) pisz(g, daleko ? 'poza zasięgiem' : `${b.length > 1 ? b.map((q) => q.krotko).join(' + ') : gl.nazwa}${got < 1 ? ` · ${naTekst(Math.max(...b.map((q) => q.laduje)), 0)} s` : ''}`, X, y + 15 * u, pt(13), { waga: 600, barwa: daleko ? '#ffc7b4' : '#ffe0ad', os });
    const s = S.systemy, wiersz = s.warp > 0 ? (s.warp < 1 ? `Warp ${Math.round(s.warp * 100)}%` : 'Warp gotowy') : S.podroz ? `W drodze ${Math.round(S.podroz.t * 100)}%` : null; if (wiersz) pisz(g, wiersz, x, y + r + 24 * u, pt(13), { os: 'center', waga: 600, barwa: '#ffe0ad' });
  }
  // ---- OZNACZENIA: wzornik na tym samym obrazie gry — wiersz to strona, kolumna to sytuacja
  const wzory = { wrog: miniatura(obraz('pancernik-mars-gora')), swoj: miniatura(obraz('pancernik-tn-gora')), neutralny: miniatura(obraz('frachtowiec-tn-gora')) }, mysl = { wrog: miniatura(obraz('fregata-mars-gora')), swoj: miniatura(obraz('fregata-tn-gora')), neutralny: miniatura(obraz('frachtowiec-tn-gora')) };
  const KSZTALT = { wrog: 'czerwony romb', swoj: 'zielone koło', neutralny: 'niebieski kwadrat', wrak: 'szary krzyżyk' };
  function wzornik(g) {
    const u = L.u, pt = (n) => Math.max(n * u, 10.5), x0 = Math.max(P.x0, 0) + 40 * u, szer = P.x1 - P.x0 - 80 * u, lew = 178 * u, K = ['Blisko', 'Daleko', 'Namierzony', 'Uszkodzony', 'Poza kadrem', 'Myśliwce', 'Na radarze', 'Na mapie'], ks = (szer - lew) / K.length, gora = L.H - 344 * u, H = 82 * u, sk = ostrosc();
    K.forEach((t, i) => pisz(g, t, x0 + lew + ks * (i + .5), gora, pt(14), { os: 'center', waga: 650 }));
    kreska(g, [[x0, gora + 13 * u], [x0 + szer, gora + 13 * u]], u, B.kosc, 1.3, 1.1);
    ['wrog', 'swoj', 'neutralny', 'wrak'].forEach((st, w) => {
      const y = gora + 14 * u + (w < 3 ? H * (w + .5) : H * 3 + 28 * u), c = STRONA[st], kol = (i) => x0 + lew + ks * (i + .5), im = wzory[st];
      if (w) kreska(g, [[x0, y - (w < 3 ? H / 2 : 28 * u)], [x0 + szer, y - (w < 3 ? H / 2 : 28 * u)]], u, 'rgba(255,246,230,.26)', 1, 0);
      godlo(g, st, x0 + 12 * u, y, 9.5 * u, { u }); pisz(g, STRONA_N[st], x0 + 34 * u, y - 2 * u, pt(16), { waga: 700 }); pisz(g, KSZTALT[st], x0 + 34 * u, y + 16 * u, pt(12.5), { waga: 500, barwa: '#efe8da' });
      if (st === 'wrak') { for (const [i, W, r] of [[0, 92, 7.6], [1, 34, 6]]) { wzory.wrog.rys(g, kol(i), y + 9 * u, W * u, -.12, .3, sk); godlo(g, st, kol(i), y - 14 * u, r * u, { u }); } radarek(g, kol(6), y + 3 * u, 'wrak'); return; }
      const statek = (x, W, alfa = 1) => { const h = W * im.prop; g.save(); g.shadowColor = 'rgba(3,9,17,.9)'; g.shadowBlur = 5 * u; im.rys(g, x, y + 12 * u, W, 0, alfa, sk); g.restore(); return { x0: x - W / 2, x1: x + W / 2, y0: y + 12 * u - h / 2, y1: y + 12 * u + h / 2, cx: x, cy: y + 12 * u }; };
      const stoi = (q, pelne, r = 7.6) => { const zy = y - 26 * u, d = Math.max(q.y0 + (q.y1 - q.y0) * .22, zy + 13 * u); kreska(g, [[q.cx, zy + r * 1.32 * u], [q.cx, d]], u, c, 1.5, 1.5); godlo(g, st, q.cx, zy, r * u, { u, pelne }); };
      stoi(statek(kol(0), (st === 'swoj' ? 98 : 112) * u), 1);
      const d = statek(kol(1), 34 * u); polowki(g, st, d, u, c); stoi(d, 1, 6.4);
      const n = statek(kol(2), (st === 'swoj' ? 88 : 96) * u); for (const s of [0, Math.PI]) lukEl(g, n.cx, n.cy, 63 * u, 30 * u, s - .55, s + .55, u, B.zloto, 2.2, 1.9); stoi(n, 1);
      const z = statek(kol(3), (st === 'swoj' ? 88 : 96) * u, .82); stoi(z, .3); pisz(g, '30%', z.cx + 15 * u, y - 21 * u, pt(12.5), { waga: 600 });
      { const x = kol(4) - 8 * u, k = -.35, q = 21 * u, ex = Math.cos(k), ey = Math.sin(k), s = 5.5 * u; g.beginPath(); g.moveTo(x + ex * q, y + ey * q); g.lineTo(x + ex * (q - 8 * u) - ey * s, y + ey * (q - 8 * u) + ex * s); g.lineTo(x + ex * (q - 8 * u) + ey * s, y + ey * (q - 8 * u) - ex * s); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4.2 * u; g.strokeStyle = B.obw; g.stroke(); g.fillStyle = c; g.fill(); godlo(g, st, x, y, 6.6 * u, { u }); pisz(g, '4,1 km', x - 17 * u, y + 4.6 * u, pt(12.5), { os: 'right', waga: 600 }); }
      if (st !== 'neutralny') { const x = kol(5); for (const [a, b] of [[-15, 15], [3, 9], [17, 19], [-1, 23]]) mysl[st].rys(g, x + a * u, y + b * u, 15 * u, st === 'wrog' ? Math.PI : 0, 1, sk); kreska(g, [[x, y - 17 * u], [x, y + 1 * u]], u, c, 1.3, 1.3); godlo(g, st, x, y - 24 * u, 4.6 * u, { u, linia: 1.5 }); pisz(g, '×4', x + 11 * u, y - 19.5 * u, pt(12.5), { waga: 600 }); } else pisz(g, 'nie mają', kol(5), y + 4 * u, pt(12.5), { os: 'center', waga: 500, barwa: '#efe8da' });
      radarek(g, kol(6), y + 7 * u, st);
      { const x = kol(7), Y = y + 8 * u; g.save(); g.beginPath(); g.ellipse(x, y, 74 * u, 33 * u, 0, 0, 7); g.fillStyle = '#0a1727'; g.fill(); g.clip(); lukEl(g, x - 30 * u, Y - 92 * u, 200 * u, 100 * u, 0, 3.2, u, 'rgba(236,194,112,.8)', 1.3, 0); g.restore(); const X = x - 34 * u, Z = Y + 5 * u; kreska(g, [[X, Z], [X, Z - 18 * u]], u, c, 1.3, 1.2); g.beginPath(); g.ellipse(X, Z, 3 * u, 1.6 * u, 0, 0, 7); g.fillStyle = c; g.fill(); godlo(g, st, X, Z - 20 * u, 7 * u, { u, obw: 1.8 }); pisz(g, { wrog: 'Patrol, 3', swoj: 'Straż, 6', neutralny: 'Konwój, 4' }[st], X + 12 * u, Z - 15.4 * u, pt(12.5), { waga: 600 }); }
    });
  }
  function radarek(g, x, y, st) {
    const u = L.u; g.beginPath(); g.ellipse(x, y, 66 * u, 23 * u, 0, 0, 7); g.lineWidth = 3 * u; g.strokeStyle = B.obw; g.stroke(); const q = g.createLinearGradient(0, y - 23 * u, 0, y + 23 * u); q.addColorStop(0, '#fbf5e8'); q.addColorStop(1, '#dccfb3'); g.fillStyle = q; g.fill(); g.lineWidth = u; g.strokeStyle = 'rgba(13,34,54,.34)'; g.beginPath(); g.ellipse(x, y, 36 * u, 12.5 * u, 0, 0, 7); g.stroke();
    kontaktRadaru(g, { strona: st, rodzaj: st === 'wrak' ? 'wrak' : 'okret', klasa: 'pancernik', s: 1.1, px: x - 22 * u, py: y - 13 * u, sx: x - 22 * u, sy: y + 5 * u }, 0, u); if (st === 'wrak') return;
    kontaktRadaru(g, { strona: st, rodzaj: 'okret', klasa: 'fregata', s: 1.1, px: x + 26 * u, py: y + 9 * u, sx: x + 26 * u, sy: y - 4 * u, pod: true }, 0, u); if (st !== 'neutralny') for (const [a, b] of [[0, -9], [9, -5], [3, 0]]) kontaktRadaru(g, { strona: st, rodzaj: 'mysliwiec', s: 1, px: x + a * u, py: y + b * u, kat: st === 'wrog' ? Math.PI : 0 }, 0, u);
  }
  const trafiony = (x, y) => { let n = null, s = 1e9; for (const k of S.kontakty) { const q = P.pole(k); if (!q) continue; const w = q.x1 - q.x0; if (x > q.x0 - 10 && x < q.x1 + 10 && y > q.y0 - 34 * L.u && y < q.y1 + 10 && w < s) { s = w; n = k; } } return n; };
  return { dom, ustaw, pulpit, znaki, skan, celownik, trafiony, wzornik };
}
