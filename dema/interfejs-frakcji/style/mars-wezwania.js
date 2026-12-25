// MARS — wezwania. Ta sama wieżyczka z radarem co w walce, a taśma po lewej zmienia nabój: zamiast broni siedzą w niej okręty z rezerwy.
// Po prawej lustrzane odbicie: rozkaz WEZWIJ i skrzydło. Wszystko niżej niż 28% wysokości, więc bitwa, radar i własny okręt zostają na widoku.
import { OKRETY, obraz } from '../dane.js';
import { napis } from '../kroj.js';
import { B, K, klocki, skalaUI, skos, tekst, wstaw } from './mars-rys.js';
import { swiat } from './mars-swiat.js';
import { licznikRadaru, naRadarze, rysujRadar, rysujWieze } from './mars-walka.js';

const U = (v) => `calc(${v}*var(--u))`;
/** Równoległobok w CSS dla elementu wysokiego na `h` u: skos taki sam jak wszędzie. `lustro` — pochylony w drugą stronę (prawa połowa ekranu). */
export const ciecie = (h) => `clip-path:polygon(${U(h * K)} 0,100% 0,calc(100% - ${U(h * K)}) 100%,0 100%)`;
const lustro = (h) => `clip-path:polygon(0 0,calc(100% - ${U(h * K)}) 0,100% 100%,${U(h * K)} 100%)`;
export const PUNKTY_PRZYLOTU = [['przy-mnie', 'Przy mnie'], ['skrzydlo', 'Na skrzydle'], ['pod-kursorem', 'Pod kursorem']];

const KH = 236, KW = 172.5, NISKA = 166;   // karta: wysokość, odstęp, wysokość po opróżnieniu rezerwy
const SK = (t, h = KH) => (h - t) * K;     // lewa krawędź karty na głębokości `t` od jej góry
const GH = 86, TH = 58, TW = 229;          // guzik WEZWIJ i kafel skrzydła

export const cssWezwania = `
.wezwania .uklad{position:absolute;left:50%;bottom:0;width:0;height:0}
.segm{height:${U(34)};padding:0 ${U(20)};margin-left:${U(-6)};background:#4a0b18;color:#fff0e6;font-size:${U(17)};font-weight:600;white-space:nowrap;${ciecie(34)};transition:background .16s,filter .16s}.segm:hover{filter:brightness(1.4)}.segm[aria-pressed=true]{background:#ff7d1f;color:#160408;filter:none}
.wezwania .gora{position:absolute;left:${U(-945 + (KH + 26) * K)};bottom:${U(KH + 24)};height:${U(34)};display:flex;align-items:center;white-space:nowrap;transition:transform .18s}
.wezwania .gora .t{font-size:${U(25)};line-height:1;margin-right:${U(26)};filter:drop-shadow(0 0 ${U(3)} #080204) drop-shadow(0 0 ${U(2)} #080204)}
.nab{position:absolute;bottom:0;width:${U(KW - 5 + KH * K)};height:${U(KH)};transition:transform .18s;pointer-events:none}
.nab .m{position:absolute;inset:0 0 ${U(-24)} 0;pointer-events:auto;cursor:pointer;background:linear-gradient(#3a0a15,#1c060b);clip-path:polygon(${U((KH + 24) * K - 24 * K)} 0,100% 0,calc(100% - ${U(KH * K)}) ${U(KH)},calc(100% - ${U((KH + 24) * K)}) 100%,${U(-24 * K)} 100%,0 ${U(KH)});transition:background .16s}
.nab .m::after{content:"";position:absolute;left:0;right:0;top:0;height:${U(4)};background:#a02239}.nab .m:hover{filter:brightness(1.25)}
.nab.wyb{transform:translateY(${U(-14)})}.nab.wyb .m{background:linear-gradient(#8f172d,#4a0b18)}.nab.wyb .m::after{background:#ff7d1f;height:${U(7)}}
.nab img{position:absolute;left:${U(48)};top:${U(1)};width:${U(178)};pointer-events:none;filter:drop-shadow(0 ${U(4)} ${U(5)} rgba(8,2,4,.8))}
.nab .zn{position:absolute;right:${U(16)};top:${U(13)};display:flex;gap:${U(3)}}.nab .zn i{width:${U(5)};height:${U(14)};background:#fff0e6;transform:skewX(-16.7deg);outline:${U(1.4)} solid rgba(8,2,4,.7)}.nab .zn i.z{background:#ff7d1f}.nab .zn i.p{background:#1c060b;box-shadow:inset 0 0 0 ${U(1.3)} #a86a72}
.nab .n{position:absolute;left:${U(SK(114) + 9)};top:${U(96)};line-height:1;white-space:nowrap}
.nab .r{position:absolute;left:${U(SK(136) + 6)};top:${U(120)};font-size:${U(14.4)};line-height:1.15;color:#f0cabc;white-space:nowrap}
.nab .c{position:absolute;left:${U(SK(178) + 8)};top:${U(143)};height:${U(34)};display:flex;align-items:center;pointer-events:auto;white-space:nowrap}
.nab .c button{width:${U(43)};height:${U(34)};background:#12040788;background:#120407;text-align:center;font-size:${U(26)};line-height:1;${ciecie(34)}}.nab button:hover{background:#ff7d1f!important;color:#160408!important}
.nab .c .ile{width:${U(27)};text-align:center;font-size:${U(26)};font-weight:600;line-height:1}.nab.wyb .c .ile{color:#ffb55e}.nab .c .z6{margin-left:${U(3)};font-size:${U(17)};color:#f0cabc}
.nab .j{position:absolute;left:${U(SK(216))};top:${U(184)};width:${U(KW - 12 + 32 * K)};height:${U(32)};pointer-events:auto;background:#120407;display:flex;align-items:center;justify-content:space-between;padding:0 ${U(20)} 0 ${U(18)};font-size:${U(16)};font-weight:600;white-space:nowrap;${ciecie(32)}}.nab .j b{color:#ffb55e;font-weight:600}.nab .j:hover b{color:#160408}
.nab .lot{position:absolute;left:${U(SK(158))};top:${U(118)};width:${U(KW - 12 + 40 * K)};height:${U(40)};background:#120407;${ciecie(40)}}.nab .lot .po{position:absolute;inset:0;background:linear-gradient(#b8203f,#74122a)}.nab .lot .cz{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 ${U(18)} 0 ${U(17)};font-size:${U(17)};font-weight:600;white-space:nowrap}.nab .lot .cz b{font-weight:400;display:flex;align-items:baseline;gap:${U(5)};font-size:${U(22)};line-height:1}.nab .lot .cz b small{font-size:${U(16)};font-weight:600;color:#ffd2b0}
.nab.dwa .lot{left:${U(SK(138))};top:${U(118)};height:${U(20)};width:${U(KW - 12 + 20 * K)};${ciecie(20)}}.nab.dwa .lot .cz{font-size:${U(15)}}.nab.dwa .lot .cz b{font-size:${U(13)}}.nab.dwa .lot .cz b small{font-size:${U(13)}}
.nab.brak .m{cursor:default;filter:none}.nab.napr .m{background:repeating-linear-gradient(106.7deg,#2a0912 0 ${U(9)},#12050a ${U(9)} ${U(18)})}.nab.napr .m::after{background:#6b4a48}.nab.napr img{filter:grayscale(1) brightness(.5)}.nab.napr .lot{background:#0c0406}.nab.napr .lot .cz{color:#c9aea4}
.pusta .nab{transform:translateY(${U(KH - NISKA)})}.pusta .gora{transform:translateY(${U(KH - NISKA)})}
.wezwania .wielki{position:absolute;left:${U(256 - GH * K)};bottom:0;width:${U(408)};height:${U(GH)};${lustro(GH)};transition:transform .18s,filter .16s}
.wezwania .wielki .w{padding:0 ${U(44)} 0 ${U(30)}}.wezwania .wielki .n{display:block;font-size:${U(33)};margin-top:${U(9)}}.wezwania .wielki .o{display:block;font-size:${U(18)};font-weight:600;margin-top:${U(9)};white-space:nowrap}.wezwania .wielki .k{clip-path:polygon(0 0,calc(100% - ${U(9.6)}) 0,100% 100%,${U(9.6)} 100%)}
.wezwania .wsz{position:absolute;left:${U(256 + 408 - 2 * GH * K + 6)};bottom:0;width:${U(302)};height:${U(GH)};${lustro(GH)};background:#c93a55;transition:transform .18s,filter .16s}.wezwania .wsz:hover{filter:brightness(1.35)}
.wezwania .wsz .w{position:absolute;inset:${U(2.4)} ${U(2.6)};background:linear-gradient(#3a0a15,#1c060b);clip-path:polygon(0 0,calc(100% - ${U((GH - 5) * K)}) 0,100% 100%,${U((GH - 5) * K)} 100%);display:flex;flex-direction:column;justify-content:center;padding-left:${U(34)};font-size:${U(21)};font-weight:600;line-height:1.2;white-space:nowrap}.wezwania .wsz small{font-size:${U(17)};font-weight:400;color:#f0cabc}
.pusta .wielki,.pusta .wsz{transform:translateY(105%)}
.skrz{position:absolute;left:0;bottom:${U(GH + 6)};transition:transform .18s}.pusta .skrz{transform:translateY(${U(GH + 6)})}
.wrz{position:absolute;width:${U(TW - 5 + TH * K)};height:${U(TH)};background:linear-gradient(#54101f,#2a0910);${lustro(TH)};font-size:${U(17)}}
.wrz .nz{position:absolute;left:${U(13)};top:${U(6)};font-weight:600;white-space:nowrap}.wrz .pa{position:absolute;right:${U(28)};top:${U(9)};width:${U(60)};display:grid;gap:${U(4)}}.wrz .pa i{display:block;height:${U(6)};background:#0c0406;transform:skewX(16.7deg);overflow:hidden}.wrz .pa i::before{content:"";display:block;height:100%;width:var(--v);background:var(--c)}
.wrz .ro{position:absolute;left:${U(18)};bottom:${U(4)};display:flex}.wrz .ro button{height:${U(25)};line-height:${U(26)};padding:0 ${U(12)};margin-right:${U(-3)};font-size:${U(15)};color:#e6cbc0;${lustro(25)}}.wrz .ro button:hover{color:#fff;background:#a02239}.wrz .ro button[aria-pressed=true]{background:#ff7d1f;color:#160408;font-weight:600}
.wezwania .nagl{position:absolute;height:${U(30)};display:flex;align-items:center;gap:${U(18)};white-space:nowrap;font-size:${U(16)};font-weight:600}.wezwania .nagl .t{font-size:${U(18)};line-height:1;filter:drop-shadow(0 0 ${U(3)} #080204) drop-shadow(0 0 ${U(2)} #080204)}
.wezwania .nagl button{height:${U(28)};padding:0 ${U(18)};background:#4a0b18;${lustro(28)}}.wezwania .nagl button:hover{background:#a02239}.wezwania .nagl .kl{background:none;clip-path:none;padding:0;margin:0 ${U(8)} 0 0;min-width:0;height:auto;line-height:inherit;color:#ffb55e}
.wezwania .rad{position:absolute;left:${U(-230)};bottom:0;width:${U(460)};height:${U(186)};cursor:pointer;clip-path:polygon(18% 0,82% 0,100% 100%,0 100%)}
`;

const minuty = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const odmien = (n) => (n === 1 ? 'okręt' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'okręty' : 'okrętów');
const duza = (t) => t[0].toUpperCase() + t.slice(1);

export function wezwania({ korzen, S, P }) {
  const Z = S.Z.rezerwa;
  /** Nazwa krojem gry wpisana w szerokość karty. */
  const nazwa = (t) => { const h = napis(t.toUpperCase(), { odmiana: 'ostry' }), em = +/width:([\d.]+)em/.exec(h)[1]; return `<div class="n" style="font-size:${U(Math.min(19, 146 / em).toFixed(2))}">${h}</div>`; };
  korzen.innerHTML = `<canvas></canvas><div class="uklad"><div class="rad"></div>
    <div class="gora"><div class="t">${napis('WEZWANIA', { odmiana: 'ostry' })}</div>${PUNKTY_PRZYLOTU.map(([id, n]) => `<button class="segm" data-a="punkt" data-v="${id}">${n}</button>`).join('')}</div>
    ${Z.map((q, i) => { const o = OKRETY[q.okret]; return `<div class="nab" style="left:${U(-945 + i * KW)}"><div class="m" data-karta="${i}"></div><img alt="" src="${obraz(`${o.plik}-${o.skos ? 'skos' : 'gora'}`)}"><div class="zn"></div>${nazwa(o.nazwa)}<div class="dol"></div></div>`; }).join('')}
    <div class="skrz"></div><button class="wielki" data-a="wezwij"><span class="w"><span><span class="n">${napis('WEZWIJ', { odmiana: 'ostry' })}</span><span class="o"></span></span><span class="k">Enter</span></span></button><button class="wsz" data-a="wezwijWszystkie"><span class="w"></span></button></div>`;
  const $ = (s) => korzen.querySelector(s), c = $('canvas'), W = swiat(S, P), nab = [...korzen.querySelectorAll('.nab')]; let lot = [], wys = 300;
  const jeden = (i) => { const z = [...S.zaznaczone]; z.forEach((n, j) => S.akcja('ile', j, (j === i ? 1 : 0) - n)); S.akcja('wezwij'); z.forEach((n, j) => S.akcja('ile', j, Math.min(n, S.gotowe[j]))); };
  $('.rad').addEventListener('wheel', (e) => { P.radar.kolko(e.deltaY); e.preventDefault(); }, { passive: false });
  korzen.addEventListener('click', (e) => {
    if (e.target.closest('.rad')) { const p = P.punkt(e), s = skalaUI(P), q = naRadarze(P, (p.x - P.W / 2) / s, (p.y - P.H) / s); if (q) S.akcja('cel', q.nr); return; }
    const k = e.target.closest('[data-karta]'); if (k) { const i = +k.dataset.karta; S.akcja('ile', i, S.zaznaczone[i] ? -S.zaznaczone[i] : 1); return; }
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.j) jeden(+b.dataset.j); else if (b.dataset.ile) S.akcja('ile', +b.dataset.nr, +b.dataset.ile); else if (b.dataset.rozkaz) S.akcja('rozkaz', +b.dataset.nr, b.dataset.rozkaz); else S.akcja(b.dataset.a, b.dataset.v);
  });
  return {
    odswiez() {
      for (const b of korzen.querySelectorAll('.gora .segm')) b.setAttribute('aria-pressed', String(b.dataset.v === S.punkt));
      const pusta = !S.gotoweIle, n = S.wybraneIle; korzen.classList.toggle('pusta', pusta);
      // w drodze: na każdy typ liczba i najbliższy przylot
      lot = []; for (const l of S.lot) { const q = lot.find((x) => x.typ === l.typ); if (q) { q.n++; if (l.za < q.l.za) q.l = l; } else lot.push({ typ: l.typ, n: 1, l }); }
      Z.forEach((r, i) => {
        const el = nab[i], o = OKRETY[r.okret], z = S.zaznaczone[i], g = S.gotowe[i], leci = lot.find((q) => q.typ === r.okret), napr = !g && !leci && r.za > 0; for (const [k, v] of [['wyb', z > 0], ['brak', !g], ['napr', napr], ['dwa', g && leci]]) el.classList.toggle(k, !!v);
        wstaw(el.querySelector('.zn'), Array.from({ length: r.wszystkie }, (_, j) => `<i class="${j < z ? 'z' : j < g ? '' : 'p'}"></i>`).join(''));
        const pas = leci ? `<div class="lot" data-lot="${r.okret}"><span class="po"></span><span class="cz"><span>${leci.n === 1 ? 'Leci' : `${leci.n} ${odmien(leci.n) === 'okręty' ? 'lecą' : 'leci'}`}</span><b></b></span></div>` : '';
        wstaw(el.querySelector('.dol'), g ? `${pas || `<div class="r">${duza(o.klasa)}, ${r.rola[0].toLowerCase() + r.rola.slice(1)}</div>`}<div class="c"><button data-nr="${i}" data-ile="-1" aria-label="Mniej">−</button><span class="ile">${z}</span><button data-nr="${i}" data-ile="1" aria-label="Więcej">+</button><span class="z6">z ${g}</span></div><button class="j" data-j="${i}">Wezwij jeden<b>${r.przylot} s</b></button>`
          : pas || (napr ? `<div class="lot"><span class="cz"><span>W naprawie</span><b>${napis(minuty(r.za), { odmiana: 'waski' })}</b></span></div>` : '<div class="lot"><span class="cz"><span>Są już przy tobie</span></span></div>'));
      });
      const g = $('.wielki'); g.disabled = !n; wstaw($('.wielki .o'), n ? `${n} ${odmien(n)}, na miejscu za ${S.przylot} s` : 'Zaznacz okręty na kartach'); $('.wielki .k').style.visibility = n ? '' : 'hidden';
      wstaw($('.wsz .w'), `Wezwij wszystkie<small>${S.gotoweIle} ${odmien(S.gotoweIle)}, ostatni za ${Math.max(0, ...Z.map((r, i) => (S.gotowe[i] ? r.przylot : 0)))} s</small>`);
      // skrzydło: kafle po trzy w rzędzie wzdłuż boku wieżyczki; okręty tego samego typu dostają numer
      const ile = {}, nr = {}; for (const s of S.skrzydlo) ile[s.typ] = (ile[s.typ] || 0) + 1; const rz = Math.ceil(S.skrzydlo.length / 3), x0 = (y) => 256 - y * K, dol = pusta ? 0 : GH + 6;
      const kafle = S.skrzydlo.map((s, i) => { nr[s.typ] = (nr[s.typ] || 0) + 1; const w = Math.floor(i / 3), y = w * (TH + 5), x = x0(dol + y + TH) + (i % 3) * TW; return `<div class="wrz" style="left:${U(x.toFixed(1))};bottom:${U(y)}"><span class="nz">${s.okret.nazwa}${ile[s.typ] > 1 ? ` · ${nr[s.typ]}` : ''}</span><span class="pa"><i style="--v:${s.tarcza * 100}%;--c:${B.magenta}"></i><i style="--v:${s.kadlub * 100}%;--c:${s.kadlub < .5 ? B.zar : B.kosc}"></i></span><span class="ro">${['eskorta', 'atak', 'powrót'].map((r) => `<button data-nr="${i}" data-rozkaz="${r}" aria-pressed="${s.rozkaz === r}">${duza(r)}</button>`).join('')}</span></div>`; });
      const yN = rz * (TH + 5) + 1; wys = Math.max(dol + yN + 34, pusta ? NISKA + 60 : KH + 60);
      wstaw($('.skrz'), `${kafle.join('')}<div class="nagl" style="left:${U((x0(dol + yN + 14) + 6).toFixed(1))};bottom:${U(yN)}"><span class="t">${napis(`SKRZYDŁO ${S.skrzydlo.length}`, { odmiana: 'ostry' })}</span>${S.lot.length ? '<button data-a="odwolaj">Odwołaj lecące</button>' : ''}<button data-a="ekran" data-v="walka"><span class="kl">G</span>Zamknij</button></div>`);
    },
    klatka(dt) {
      const u = P.u, su = skalaUI(P), g = P.plotno(c, P.W, P.H), hud = (wys + 10) * su; W.krok(dt); W.rysuj(g, { hud });
      for (const q of lot) { const el = korzen.querySelector(`[data-lot="${q.typ}"]`); if (!el) continue; const h = el.parentNode.parentNode.classList.contains('dwa') ? 20 : 40, v = Math.max(0, Math.min(1, 1 - q.l.za / q.l.razem)) * 107; el.querySelector('.po').style.clipPath = `polygon(0 0,${v}% 0,calc(${v}% - ${h * K * su}px) 100%,0 100%)`; wstaw(el.querySelector('b'), `${napis(String(Math.max(1, Math.ceil(q.l.za))), { odmiana: 'ostry' })}<small>s</small>`); }
      // miejsce przylotu na obrazie: obok obrysu okrętu, nigdy na nim
      const ja = (P.K?.okrety || []).find((o) => o.strona === 'gracz'), sw = S.kontakty.find((k) => k.strona === 'swoj' && P.pole(k)?.wKadrze), dol = P.H - hud, n = S.wybraneIle, opis = n ? `Tu ${n === 1 || odmien(n) === 'okrętów' ? 'przyleci' : 'przylecą'} ${n} ${odmien(n)}` : 'Miejsce przylotu'; let p = null;
      g.font = `condensed 600 ${17 * u}px Bahnschrift`; const szer = 72 * u + g.measureText(opis).width;
      if (S.punkt === 'pod-kursorem') p = P.mysz.nad && P.mysz.y < dol ? { x: P.mysz.x, y: P.mysz.y } : null; else if (S.punkt === 'skrzydlo' && sw) { const q = P.pole(sw); p = { x: q.x1 + 62 * u, y: Math.min(dol - 40 * u, q.y1 + 30 * u) }; } else if (ja) { const a = P.naEkran(ja.pole[0], ja.pole[1]), b = P.naEkran(ja.pole[2], ja.pole[3]); p = { x: Math.max(44 * u, a.x - szer + 10 * u), y: Math.min(dol - 40 * u, (a.y + b.y) / 2) }; }
      if (p && (n || S.lot.length)) { const t = (P.radar.t * .8) % 1; for (let i = 0; i < 3; i++) { g.globalAlpha = i === Math.floor(t * 3) ? 1 : .55; for (const [e, k] of [[3, 'rgba(8,2,4,.85)'], [0, B.zar]]) { g.fillStyle = k; skos(g, p.x - 34 * u + i * 20 * u - e * u, p.y - 13 * u - e * u, (9 + 2 * e) * u, (26 + 2 * e) * u); g.fill(); } } g.globalAlpha = 1; tekst(g, opis, p.x + 38 * u, p.y + 6 * u, 17 * u, { waga: 600, barwa: B.plomien, obw: 3 * u }); }
      // wieżyczka z radarem jak w walce, nad nią tarcza i kadłub gracza
      g.save(); g.translate(P.W / 2, P.H); g.scale(su, su); rysujWieze(g); rysujRadar(g, S, P); licznikRadaru(g, P);
      [['Tarcza', S.tarcza, B.magenta, -152], ['Kadłub', S.kadlub, B.kosc, 6]].forEach(([t, v, k, x]) => { const w = tekst(g, t, x, -219, 15, { waga: 600, obw: 2.6, cien: 6 }); klocki(g, x + w + 8, -229, 56, 9, v, 5, k, { obw: 1.8 }); tekst(g, `${Math.round(v * 100)}%`, x + w + 74, -219, 15, { waga: 600, obw: 2.6, cien: 6 }); }); g.restore();
    }
  };
}
