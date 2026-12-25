// WYBRANE — wezwania w stylu Empire at War na pasku Marsa. Okręt chwyta się z paska i przeciąga na pole bitwy albo na radar: tam wyjdzie z warpa.
// Kilka naraz: klik na kartach zaznacza, a przeciągnięcie jednej zaznaczonej niesie cały klucz. Cała flota jednym guzikiem: przy graczu albo na
// linii, którą gracz narysuje po polu bitwy.
import { C } from './barwy.js';
import { OKRETY } from '../dane.js';
import { napis } from '../kroj.js';
import { B, K, granice, klocki, kroj, skalaUI, skos, tekst, wstaw } from './mars-rys.js';
import { ciecie } from './mars-wezwania.js';
import { licznikRadaru, naRadarze, rysujRadar, rysujWieze } from './mars-walka.js';
import { obrazekOkretu } from './wybor-pole.js';
import { RADAR, STRONA, swiat } from './wybor-znaki.js';

const U = (v) => `calc(${v}*var(--u))`, KW = 168, KH = 206, GH = 86, TH = 58, TW = 226, OBW = 'rgba(8,2,4,.9)';
const lustro = (h) => `clip-path:polygon(0 0,calc(100% - ${U(h * K)}) 0,100% 100%,${U(h * K)} 100%)`;

export const cssWezwanWybranych = `
.wezwania .wz-uklad{position:absolute;left:50%;bottom:0;width:0;height:0}
.wz-tyt{position:absolute;left:${U(-945 + (KH + 26) * K)};bottom:${U(KH + 20)};display:flex;align-items:baseline;gap:${U(22)};white-space:nowrap;font-size:${U(17)};font-weight:600;color:#ffe3cc;filter:drop-shadow(0 0 ${U(3)} #080204) drop-shadow(0 0 ${U(2)} #080204)}.wz-tyt .kroj{font-size:${U(25)};color:#fff0e6}
.wz-karta{position:absolute;bottom:0;width:${U(KW - 5 + KH * K)};height:${U(KH)};pointer-events:none;transition:transform .18s}
.wz-karta .m{position:absolute;inset:0;pointer-events:auto;cursor:grab;touch-action:none;background:linear-gradient(#3f0b17,#1a060b);clip-path:polygon(${U(KH * K)} 0,100% 0,calc(100% - ${U(KH * K)}) 100%,0 100%);transition:filter .16s}.wz-karta .m::after{content:"";position:absolute;left:0;right:0;top:0;height:${U(4)};background:#a02239}.wz-karta .m:hover{filter:brightness(1.4)}
.wz-karta img{position:absolute;left:${U(8)};top:${U(-14)};width:${U(212)};pointer-events:none;filter:drop-shadow(0 ${U(7)} ${U(6)} rgba(4,1,2,.85));transition:transform .18s,opacity .15s}.wz-karta .m:hover+img{transform:translateY(${U(-7)}) scale(1.05)}
.wz-karta.wyb{transform:translateY(${U(-12)})}.wz-karta.wyb .m{background:linear-gradient(#8f172d,#4a0b18)}.wz-karta.wyb .m::after{background:#ff7d1f;height:${U(7)}}
.wz-karta .n{position:absolute;left:${U((KH - 142) * K + 12)};top:${U(124)};line-height:1;white-space:nowrap}.wz-karta .k{position:absolute;left:${U((KH - 168) * K + 12)};top:${U(149)};font-size:${U(15.5)};color:#f0cabc;white-space:nowrap}.wz-karta .k b{color:#ffb55e;font-weight:600;margin-left:${U(8)}}
.wz-karta .p{position:absolute;left:${U((KH - 192) * K + 14)};top:${U(176)};display:flex;gap:${U(1)};pointer-events:auto;cursor:pointer}.wz-karta .p i{width:${U(13)};height:${U(18)};padding:0 ${U(3)};background:#fff0e6;background-clip:content-box;transform:skewX(-16.7deg)}.wz-karta .p i:hover{filter:brightness(.8)}.wz-karta .p i.z{background-color:#ff7d1f}.wz-karta .p i.b{background-color:#5d2a33}
.wz-karta.brak .m{cursor:default;filter:none}.wz-karta.brak img{filter:grayscale(1) brightness(.45)}.wz-karta.brak .n,.wz-karta.brak .k{color:#b0958d}.wz-karta.wzieta img{opacity:.18}
.wz-flota{position:absolute;bottom:0;height:${U(GH)};${lustro(GH)};transition:filter .16s;white-space:nowrap}.wz-flota:hover{filter:brightness(1.13)}.wz-flota .kroj{font-size:${U(25)};display:block;margin-bottom:${U(9)}}.wz-flota span{display:block;font-size:${U(17)};font-weight:600;line-height:1}
.wz-flota.do{left:${U(256 - GH * K)};width:${U(398)};background:linear-gradient(#ff952f,#ee5c0c);color:#160408;padding:${U(17)} 0 0 ${U(38)}}.wz-flota.do kbd{position:absolute;right:${U(44)};top:${U(17)};font:600 ${U(16)}/1 Bahnschrift;background:#160408;color:#ffb55e;padding:${U(5)} ${U(12)}}
.wz-flota.rys{left:${U(256 + 398 - 2 * GH * K + 6)};width:${U(330)};background:#c93a55;padding:0}.wz-flota.rys .w{position:absolute;inset:${U(2.4)} ${U(2.6)};background:linear-gradient(#3f0b17,#1c060b);clip-path:polygon(0 0,calc(100% - ${U((GH - 5) * K)}) 0,100% 100%,${U((GH - 5) * K)} 100%);padding:${U(15)} 0 0 ${U(38)}}.wz-flota.rys[aria-pressed=true] .w{background:linear-gradient(#ff952f,#ee5c0c);color:#160408}.wz-flota[disabled]{background:#2a0810;color:#8d6a63;cursor:default;filter:none}.wz-flota[disabled] kbd{color:#8d6a63}
.wz-skrzydlo{position:absolute;left:0;bottom:${U(GH + 6)}}.wz-naglowek{position:absolute;display:flex;align-items:center;gap:${U(18)};white-space:nowrap;font-size:${U(16)};font-weight:600;height:${U(30)}}.wz-naglowek .t{font-size:${U(18)};filter:drop-shadow(0 0 ${U(3)} #080204)}.wz-naglowek button{height:${U(28)};padding:0 ${U(18)};background:#4a0b18;${lustro(28)}}.wz-naglowek button:hover{background:#a02239}
.wezwania .rad{position:absolute;left:${U(-230)};bottom:0;width:${U(460)};height:${U(186)};cursor:pointer;clip-path:polygon(18% 0,82% 0,100% 100%,0 100%)}
.wezwania.niesie,.wezwania.niesie *{cursor:grabbing!important}.wezwania.rysuje{cursor:crosshair}
.wz-duch{position:absolute;left:0;top:0;width:${U(190)};margin:${U(-72)} 0 0 ${U(-95)};pointer-events:none;opacity:0;transition:opacity .1s;filter:drop-shadow(0 ${U(8)} ${U(8)} rgba(4,1,2,.9))}
`;

const odmien = (n) => (n === 1 ? 'okręt' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'okręty' : 'okrętów'), minuty = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const duza = (t) => t[0].toUpperCase() + t.slice(1);

export function wezwania({ korzen, S, P, pole }) {
  const Z = S.Z.rezerwa, nazwa = (t) => { const h = napis(t.toUpperCase(), { odmiana: 'ostry' }), em = +/width:([\d.]+)em/.exec(h)[1]; return `<div class="n" style="font-size:${U(Math.min(20, 142 / em).toFixed(2))}">${h}</div>`; };
  korzen.innerHTML = `<canvas></canvas><div class="wz-uklad"><div class="rad"></div><div class="wz-tyt">${napis('WEZWANIA', { odmiana: 'ostry' })}<span></span></div>
    ${Z.map((r, i) => `<div class="wz-karta" data-nr="${i}" style="left:${U(-945 + i * KW)}"><div class="m"></div><img alt="" draggable="false" src="${obrazekOkretu(r.okret, 1)}">${nazwa(OKRETY[r.okret].nazwa)}<div class="k"></div><div class="p"></div></div>`).join('')}
    <div class="wz-skrzydlo"></div><button class="wz-flota do" data-a="domnie">${napis('CAŁA FLOTA DO MNIE', { odmiana: 'ostry' })}<span></span><kbd>Enter</kbd></button><button class="wz-flota rys" data-a="rysuj"><span class="w">${napis('NARYSUJ SZYK', { odmiana: 'ostry' })}<span></span></span></button></div><img class="wz-duch" alt="">`;
  const $ = (s) => korzen.querySelector(s), c = $('canvas'), W = swiat(S, P), karty = [...korzen.querySelectorAll('.wz-karta')], duch = $('.wz-duch'); let ruch = null, rysuje = false, podglad = null, wys = 300, t = 0;
  $('.wz-flota.do .kroj').style.fontSize = U(16.3); S.zaznaczone.fill(0);

  const gotowe = () => Z.flatMap((r, i) => Array.from({ length: S.gotowe[i] }, () => r.okret)), zaznaczone = () => Z.flatMap((r, i) => Array.from({ length: S.zaznaczone[i] }, () => r.okret));
  const naProjekt = (p) => { const s = skalaUI(P); return [(p.x - P.W / 2) / s, (p.y - P.H) / s]; };
  /** Punkt kursora → miejsce na polu bitwy [m]: wprost z obrazu albo z radaru; null, gdy kursor jest nad paskiem. */
  function miejsce(p) {
    const [x, y] = naProjekt(p), h = 186; if (y > -h && Math.abs(x) < 236 - Math.max(0, -y) * .28) { P.radar.kadr(236 * 1.64, 0); const q = zRadaru(x, y + 28 + 122.2 * 1.64); return q && { X: q[0] * P.radar.zasieg * 1000, Y: q[1] * P.radar.zasieg * 1000, radar: true }; }
    if (y > -(KH + 14) && x < -250 + K * -y && x > -950) return null; if (y > -(GH + 4) && x > 230 && x < 950) return null; return pole.naSwiat(p.x, p.y);
  }
  /** Odwrotność rzutu radaru (`src/ui/radar3d/rzut.js`): punkt kopuły → miejsce na dysku w promieniach, null poza dyskiem. */
  function zRadaru(px, py) { const r = P.radar.r, d = r.F * r.h / (py - r.yh), Y = d - r.D, X = (px - r.cx) * d / r.F; return d > 0 && X * X + Y * Y < 1.04 ? [X, Y] : null; }

  const wezwij = (L) => { if (L.length) pole.wezwij(L); S.zaznaczone.fill(0); S.wersja++; };
  const doMnie = () => wezwij(pole.przyMnie(zaznaczone().length ? zaznaczone() : gotowe()));
  const rysowanie = (v) => { rysuje = v && gotowe().length > 0; korzen.classList.toggle('rysuje', rysuje); S.wersja++; };
  S.naWezwij = doMnie; S.naEsc = () => { if (ruch) { ruch = null; podglad = null; korzen.classList.remove('niesie'); duch.style.opacity = 0; for (const k of karty) k.classList.remove('wzieta'); return true; } if (rysuje) { rysowanie(false); return true; } return false; };

  korzen.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; const p = P.punkt(e), m = e.target.closest('.wz-karta .m'); if (m) { const i = +m.parentNode.dataset.nr; if (S.gotowe[i] > 0) ruch = { rodzaj: 'okret', i, x0: p.x, y0: p.y, szedl: false, obrot: 0 }; }
    else if (rysuje && !e.target.closest('button,.wz-karta')) { const q = miejsce(p); if (q) ruch = { rodzaj: 'linia', pkt: [q] }; }
    if (ruch) { try { korzen.setPointerCapture(e.pointerId); } catch { /* zdarzenie z narzędzia */ } e.preventDefault(); }
  });
  korzen.addEventListener('pointermove', (e) => {
    if (!ruch) return; const p = P.punkt(e); if (ruch.rodzaj === 'linia') { const q = miejsce(p), o = ruch.pkt.at(-1); if (q && Math.hypot(q.X - o.X, q.Y - o.Y) > 60) { ruch.pkt.push(q); podglad = pole.rozsun(pole.poLinii(gotowe(), ruch.pkt)); } return; }
    if (!ruch.szedl) { if (Math.hypot(p.x - ruch.x0, p.y - ruch.y0) < 6) return; ruch.szedl = true; const w = S.zaznaczone[ruch.i] ? zaznaczone() : [Z[ruch.i].okret]; ruch.L = w; korzen.classList.add('niesie'); duch.src = obrazekOkretu(Z[ruch.i].okret, 1); const typy = new Set(w); karty.forEach((k, i) => k.classList.toggle('wzieta', typy.has(Z[i].okret))); }
    ruch.p = p; const q = miejsce(p); podglad = q ? pole.rozsun(pole.klin(ruch.L, q.X, q.Y, pole.kursGracza + ruch.obrot)) : null; duch.style.opacity = q && !q.radar ? 0 : 1; duch.style.transform = `translate(${p.x}px,${p.y}px) scale(${q?.radar ? .4 : 1})`;
  });
  korzen.addEventListener('pointerup', (e) => {
    if (!ruch) return; const r = ruch, L = podglad; ruch = null; podglad = null; korzen.classList.remove('niesie'); duch.style.opacity = 0; for (const k of karty) k.classList.remove('wzieta');
    if (r.rodzaj === 'linia') { if (L && r.pkt.length > 1) { rysowanie(false); wezwij(L); } return; } if (!r.szedl) { S.akcja('ile', r.i, S.zaznaczone[r.i] < S.gotowe[r.i] ? 1 : -S.zaznaczone[r.i]); return; } if (L) wezwij(L);
  });
  korzen.addEventListener('pointercancel', () => S.naEsc());
  korzen.addEventListener('wheel', (e) => { const k = e.target.closest?.('.wz-karta'); if (ruch?.szedl) { ruch.obrot -= Math.sign(e.deltaY) * Math.PI / 12; const q = miejsce(ruch.p); podglad = q ? pole.rozsun(pole.klin(ruch.L, q.X, q.Y, pole.kursGracza + ruch.obrot)) : null; } else if (k) S.akcja('ile', +k.dataset.nr, e.deltaY < 0 ? 1 : -1); else if (e.target.closest?.('.rad')) P.radar.kolko(e.deltaY); else return; e.preventDefault(); }, { passive: false });
  korzen.addEventListener('pointerover', (e) => { if (ruch) return; podglad = e.target.closest?.('.wz-flota.do') ? pole.przyMnie(zaznaczone().length ? zaznaczone() : gotowe()) : null; });
  korzen.addEventListener('click', (e) => {
    const i = e.target.closest('.wz-karta .p i'); if (i) { const nr = +i.closest('.wz-karta').dataset.nr, n = [...i.parentNode.children].indexOf(i) + 1; S.akcja('ile', nr, (S.zaznaczone[nr] === n ? n - 1 : n) - S.zaznaczone[nr]); return; }
    if (e.target.closest('.rad') && !rysuje) { const q = naRadarze(P, ...naProjekt(P.punkt(e))); if (q) S.akcja('cel', q.nr); return; } const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.a === 'domnie') { podglad = null; doMnie(); } else if (d.a === 'rysuj') rysowanie(!rysuje); else if (d.a === 'odwolaj') pole.odwolaj(); else if (d.a === 'zamknij') S.akcja('ekran', 'walka'); else if (d.rozkaz) S.akcja('rozkaz', +d.nr, d.rozkaz);
  });

  return {
    odswiez() {
      const lot = pole.wDrodze, wolne = S.gotoweIle, ile = S.wybraneIle, tyle = ile || wolne, czas = Math.max(0, ...Z.map((r, i) => ((ile ? S.zaznaczone[i] : S.gotowe[i]) ? r.przylot : 0)));
      wstaw($('.wz-tyt span'), rysuje ? 'Narysuj na polu bitwy linię, na której ma stanąć flota' : wolne ? 'Przeciągnij okręt na pole bitwy albo na radar' : lot.length ? 'Wszystkie okręty są w drodze' : 'Rezerwa jest pusta');
      Z.forEach((r, i) => { const k = karty[i], z = S.zaznaczone[i], g = S.gotowe[i], l = lot.filter((q) => q.typ === r.okret); k.classList.toggle('wyb', z > 0); k.classList.toggle('brak', !g); wstaw(k.querySelector('.k'), g ? `${OKRETY[r.okret].klasa}<b>${r.przylot} s</b>` : l.length ? 'w drodze' : r.za ? `w naprawie<b>${minuty(r.za)}</b>` : 'na polu bitwy'); wstaw(k.querySelector('.p'), Array.from({ length: r.wszystkie }, (_, j) => `<i class="${j < z ? 'z' : j < g ? '' : 'b'}"></i>`).join('')); });
      const a = $('.wz-flota.do'), b = $('.wz-flota.rys'); a.disabled = b.disabled = !wolne; wstaw(a.querySelector('span'), wolne ? `${tyle} ${odmien(tyle)}${ile ? ' z zaznaczonych' : ''}, ostatni za ${czas} s` : 'Nikt nie czeka w rezerwie'); wstaw(b.querySelector('.w span'), rysuje ? 'Esc: zrezygnuj' : 'Linia na polu bitwy'); b.setAttribute('aria-pressed', String(rysuje));
      // skrzydło: ci, którzy już walczą obok gracza
      const n = {}, nr = {}; for (const s of S.skrzydlo) n[s.typ] = (n[s.typ] || 0) + 1; const rz = Math.ceil(S.skrzydlo.length / 3), x0 = (y) => 256 - y * K, dol = GH + 6;
      const kafle = S.skrzydlo.map((s, i) => { nr[s.typ] = (nr[s.typ] || 0) + 1; const y = Math.floor(i / 3) * (TH + 5); return `<div class="wrz" style="left:${U((x0(dol + y + TH) + (i % 3) * TW).toFixed(1))};bottom:${U(y)}"><span class="nz">${s.okret.nazwa}${n[s.typ] > 1 ? ` · ${nr[s.typ]}` : ''}</span><span class="pa"><i style="--v:${s.tarcza * 100}%;--c:${B.magenta}"></i><i style="--v:${s.kadlub * 100}%;--c:${s.kadlub < .5 ? B.zar : B.kosc}"></i></span><span class="ro">${['eskorta', 'atak', 'powrót'].map((r) => `<button data-nr="${i}" data-rozkaz="${r}" aria-pressed="${s.rozkaz === r}">${duza(r)}</button>`).join('')}</span></div>`; }), yN = rz * (TH + 5) + 1; wys = Math.max(dol + yN + 34, KH + 56);
      wstaw($('.wz-skrzydlo'), `${kafle.join('')}<div class="wz-naglowek" style="left:${U((x0(dol + yN + 14) + 6).toFixed(1))};bottom:${U(yN)}"><span class="t">${napis(`SKRZYDŁO ${S.skrzydlo.length}`, { odmiana: 'ostry' })}</span>${lot.length ? '<button data-a="odwolaj">Odwołaj lecące</button>' : ''}<button data-a="zamknij">G: zamknij</button></div>`);
    },
    klatka(dt) {
      t += dt; const u = P.u, su = skalaUI(P), g = P.plotno(c, P.W, P.H), hud = (wys + 10) * su; W.krok(dt); W.rysuj(g, { hud });
      if (ruch?.rodzaj === 'linia' && ruch.pkt.length) { g.lineJoin = g.lineCap = 'round'; for (const [w, k] of [[7, OBW], [3, B.zar]]) { g.lineWidth = w * u; g.strokeStyle = k; g.setLineDash(k === OBW ? [] : [14 * u, 9 * u]); g.lineDashOffset = -t * 40 * u; g.beginPath(); ruch.pkt.forEach((q, i) => { const p = pole.naPlansze(q.X, q.Y); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); }); g.stroke(); } g.setLineDash([]); }
      if (podglad) {
        for (const q of [...podglad].sort((a, b) => b.Y - a.Y)) { pole.okret(g, q, { holo: 1, alfa: .82 }); pole.znakMiejsca(g, q, { u, ile: 0 }); }
        if (ruch?.p || ruch?.pkt) { const p = ruch.p || pole.naPlansze(ruch.pkt.at(-1).X, ruch.pkt.at(-1).Y), n = podglad.length, za = Math.max(...podglad.map((q) => Z.find((r) => r.okret === q.typ).przylot)) + (n - 1) * .7, x = granice(p.x + 40 * u, 0, P.W - 260 * u); tekst(g, n === 1 ? OKRETY[podglad[0].typ].nazwa : `${n} ${odmien(n)}`, x, p.y + 46 * u, 19 * u, { waga: 600, barwa: '#fff', obw: 3 * u }); tekst(g, `za ${Math.round(za)} s${ruch.p ? ', kółko obraca' : ''}`, x, p.y + 66 * u, 16 * u, { barwa: B.plomien, waga: 600, obw: 3 * u }); }
      }
      g.save(); g.translate(P.W / 2, P.H); g.scale(su, su); rysujWieze(g); rysujRadar(g, S, P, { Z: RADAR }); licznikRadaru(g, P, RADAR);
      // zapowiedzi na radarze: niesione okręty i te, które już lecą
      const naDysku = (q, a) => { P.radar.kadr(236 * 1.64, 0); let X = q.X / 1000 / P.radar.zasieg, Y = q.Y / 1000 / P.radar.zasieg; const r = Math.hypot(X, Y); if (r > .97) { X *= .97 / r; Y *= .97 / r; } const p = P.radar.rzut(X, Y); g.save(); g.globalAlpha = a; g.translate(p.x, p.y - 28 - 122.2 * 1.64); g.setLineDash([3, 2]); g.beginPath(); g.arc(0, 0, 6.5, 0, 7); g.lineWidth = 2; g.strokeStyle = STRONA.swoj; g.stroke(); g.restore(); }; for (const q of pole.wDrodze) naDysku(q, .55 + .35 * Math.sin(t * 5)); for (const q of podglad || []) naDysku(q, 1);
      [['Tarcza', S.tarcza, B.magenta, -152], ['Kadłub', S.kadlub, B.kosc, 6]].forEach(([n, v, k, x]) => { const w = tekst(g, n, x, -219, 15, { waga: 600, obw: 2.6, cien: 6 }); klocki(g, x + w + 8, -229, 56, 9, v, 5, k, { obw: 1.8 }); tekst(g, `${Math.round(v * 100)}%`, x + w + 74, -219, 15, { waga: 600, obw: 2.6, cien: 6 }); }); g.restore();
    },
    wejscie() { rysowanie(false); }
  };
}
