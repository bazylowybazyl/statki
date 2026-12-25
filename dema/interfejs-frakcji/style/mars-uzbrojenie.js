// MARS — uzbrojenie w doku. Okręt zajmuje całe wolne pole i leżą na nim tylko znaki gniazd; wszystko inne stoi w jednej kolumnie przy prawej
// krawędzi: grupy pod swoimi klawiszami, broń do wyboru, bilans i jeden wielki guzik.
import { naTekst, obraz } from '../dane.js';
import { napis } from '../kroj.js';
import { B, K, granice, kroj, skalaUI, skos, tekst, wstaw } from './mars-rys.js';
import { ciecie } from './mars-wezwania.js';

const U = (v) => `calc(${v}*var(--u))`;
/** Barwa grupy; znakiem grupy jest cyfra jej klawisza, obrona punktowa (strzela sama) ma PD. */
export const GRUPY = Object.freeze({ 1: '#fff0e6', 2: '#ffb02e', 3: '#ff6db6', 4: '#d3bdb3' });
const X0 = 64, SZ = 1320, SRODEK = 540;   // obraz okrętu [u]: lewy brzeg, długość, środek w pionie
const KOL = 440, WG = 52, WB = 54;         // kolumna: szerokość, wiersz grupy, wiersz broni

export const cssUzbrojenie = `
.uzbrojenie{background:#090305}
.uzbrojenie .plyta{position:absolute;top:0;bottom:0;transform-origin:0 100%;transform:skewX(-16.7deg);background:linear-gradient(90deg,rgba(116,16,35,.05),rgba(140,20,42,.16))}
.uzbrojenie .srod{position:absolute;left:var(--x0);top:0;bottom:0;width:${U(1920)}}
.uzbrojenie .okr{position:absolute;left:${U(X0)};width:${U(SZ)};filter:drop-shadow(0 ${U(20)} ${U(28)} rgba(4,1,2,.9)) saturate(.8)}
.uzbrojenie .gn{position:absolute;width:${U(48)};height:${U(48)};margin:${U(-24)} 0 0 ${U(-24)};cursor:pointer}
.uzbrojenie .scian{position:absolute;right:0;top:0;bottom:0;width:${U(488)};background:linear-gradient(100deg,#2c0711,#120408 62%);clip-path:polygon(${U(36)} 0,100% 0,100% 100%,0 100%,0 ${U(120)})}.uzbrojenie .scian::before{content:"";position:absolute;left:0;top:${U(120)};bottom:0;width:${U(3)};background:#a02239}
.uzbrojenie .kolumna{position:absolute;right:${U(24)};top:0;bottom:0;width:${U(KOL)}}
.uzbrojenie .tyt{position:absolute;left:${U(28)};right:0;top:${U(34)};font-size:${U(28)};line-height:1;display:flex;justify-content:space-between;align-items:center;white-space:nowrap}.uzbrojenie .tyt span{font-size:${U(17)};color:#e6cbc0}
.uzbrojenie .grupy{position:absolute;left:0;right:0;top:${U(84)}}
.grp{position:relative;display:block;width:100%;height:${U(WG)};margin-bottom:${U(4)};background:linear-gradient(#5d0f20,#3a0a15);color:#fff0e6;${ciecie(WG)};transition:filter .16s}.grp:hover{filter:brightness(1.35)}
.grp::before{content:"";position:absolute;left:${U(-2)};top:0;bottom:0;width:${U(9)};background:var(--c);transform:skewX(-16.7deg) translateX(${U(WG * K / 2)})}.grp[aria-pressed=true]{background:linear-gradient(#ff952f,#ee5c0c);color:#160408;filter:none}.grp[aria-pressed=true]::before{background:#160408}
.grp .c{position:absolute;left:${U(32)};width:${U(40)};text-align:center;top:${U(12)};font-size:${U(28)};line-height:1}.grp .c.pd{font-size:${U(20)};top:${U(16)}}.grp .i{position:absolute;left:${U(84)};top:${U(7)};font-size:${U(18)};font-weight:600;line-height:1.12;white-space:nowrap}.grp .i small{display:block;font-size:${U(15)};font-weight:400}.grp .b{position:absolute;right:${U(28)};top:${U(16)};font-size:${U(17)};font-weight:600;white-space:nowrap}
.uzbrojenie .zak{position:absolute;left:${U(18)};right:${U(26)};top:${U(326)};height:${U(24)};display:flex;align-items:center;gap:${U(16)};font-size:${U(16)};color:#e6cbc0;white-space:nowrap}.uzbrojenie .zak b{font-weight:600;color:#fff0e6;margin-right:auto}.uzbrojenie .zak button{color:#ffb55e;font-weight:600}.uzbrojenie .zak button:hover{color:#fff}
.uzbrojenie .zak i{display:inline-block;width:${U(11)};height:${U(12)};margin-right:${U(7)};border:${U(1.8)} solid #ffb55e;transform:skewX(-16.7deg);vertical-align:${U(-1)}}.uzbrojenie .zak i.d{border-style:dashed}
.kol,.poz{display:grid;grid-template-columns:1fr ${U(80)} ${U(76)} ${U(86)};padding:0 ${U(28)} 0 ${U(32)}}
.kol{position:absolute;left:0;right:0;top:${U(356)};font-size:${U(15)};color:#e6cbc0;text-align:right}
.uzbrojenie .lista{position:absolute;left:0;right:0;top:${U(380)}}
.poz{width:100%;height:${U(WB)};margin-bottom:${U(4)};align-items:center;background:linear-gradient(#430a16,#2a070d);${ciecie(WB)};font-size:${U(18)};line-height:1.1;text-align:right;transition:filter .16s}
.poz:hover{filter:brightness(1.4)}.poz b{font-weight:600;text-align:left;white-space:nowrap}.poz small{display:block;font-size:${U(14)};font-weight:400;margin-top:${U(3)};color:#e6cbc0;white-space:nowrap}.poz small.zm{color:#ffb55e;font-weight:600}
.uzbrojenie .ro{font-weight:600!important}.uzbrojenie .ro i{display:inline-block;width:${U(9)};height:${U(8)};margin-right:${U(4)};background:currentColor;clip-path:polygon(50% 0,100% 100%,0 100%)}.uzbrojenie .ro i.d{clip-path:polygon(0 0,100% 0,50% 100%)}.uzbrojenie .ro.lep{color:#fff0e6}.uzbrojenie .ro.gor{color:#ff8a33}
.poz[aria-pressed=true]{background:linear-gradient(#ff952f,#ee5c0c);color:#160408;filter:none}.poz[aria-pressed=true] small,.poz[aria-pressed=true] small.zm{color:#2c0806}.poz[aria-pressed=true] .ro.lep{color:#160408}.poz[aria-pressed=true] .ro.gor{color:#7d0016}
.uzbrojenie .bil{position:absolute;left:${U(12)};right:${U(8)};bottom:${U(212)};display:grid;gap:${U(8)}}.bil div{display:grid;grid-template-columns:${U(86)} ${U(48)} 1fr ${U(136)};align-items:center;gap:${U(10)};font-size:${U(17)}}.bil .a{color:#e6cbc0;text-align:right}.bil .p{position:relative;height:${U(13)};background:#080203;transform:skewX(-16.7deg);overflow:hidden}.bil .p i{position:absolute;left:0;top:0;bottom:0}.bil .d{font-weight:600;font-size:${U(20)};white-space:nowrap}.bil .d small{font-size:${U(15)};margin-left:${U(4)}}
.uzbrojenie .wielki{position:absolute;left:0;right:0;width:auto;bottom:${U(76)};height:${U(112)};clip-path:polygon(${U(112 * K)} 0,100% 0,calc(100% - ${U(112 * K)}) 100%,0 100%)}
.uzbrojenie .wielki .g1,.uzbrojenie .wielki .g2{position:absolute;display:flex;align-items:center;justify-content:space-between;white-space:nowrap}.uzbrojenie .wielki .g1{left:${U(48)};right:${U(34)};top:${U(24)}}.uzbrojenie .wielki .g2{left:${U(32)};right:${U(40)};bottom:${U(17)};font-size:${U(17)};font-weight:600}
.uzbrojenie .wielki .n{font-size:${U(36)}}.uzbrojenie .wielki .czas{font-size:${U(30)};line-height:1;color:#fff0e6}.uzbrojenie .wielki .pr{position:absolute;left:${U(38)};right:${U(44)};bottom:${U(44)};height:${U(13)};display:flex;gap:${U(3)};transform:skewX(-16.7deg)}.uzbrojenie .wielki .pr i{flex:1;background:#080203}.uzbrojenie .wielki .pr u{display:block;height:100%;width:0;background:#ff7d1f}
.uzbrojenie .wielki.trwa{background:linear-gradient(#4a0b18,#2a0810);color:#fff0e6;cursor:default;filter:none}.uzbrojenie .wielki.trwa .g1{top:${U(15)}}.uzbrojenie .wielki.trwa .n{font-size:${U(28)}}.uzbrojenie .wielki.trwa .g2{bottom:${U(13)}}
.uzbrojenie .stopka{position:absolute;left:${U(18)};right:${U(26)};bottom:${U(32)};display:flex;justify-content:space-between;font-size:${U(16)};font-weight:600;color:#e6cbc0;white-space:nowrap}
`;

const czas = (s) => { s = Math.round(s); return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`; };
const zegar = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const gniazd = (n) => `${n} ${n === 1 ? 'gniazdo' : n > 1 && n < 5 ? 'gniazda' : 'gniazd'}`;
const liczba = (v) => naTekst(v, v % 1 ? 1 : 0);
/** Różnica: strzałka mówi, w którą stronę idzie liczba, barwa — czy to dobrze (kość) czy źle (pomarańcz). `odwr` — mniej znaczy lepiej. */
const roznica = (a, z, odwr) => { const d = Math.round((a - z) * 10) / 10; return d ? `<small class="ro ${(odwr ? d < 0 : d > 0) ? 'lep' : 'gor'}"><i class="${d > 0 ? '' : 'd'}"></i>${d > 0 ? '+' : '−'}${liczba(Math.abs(d))}</small>` : '<small>bez zmian</small>'; };

export function uzbrojenie({ korzen, S, P }) {
  korzen.innerHTML = `<div class="srod">${[[-420, 520], [124, 640], [788, 360]].map(([l, w]) => `<div class="plyta" style="left:${U(l)};width:${U(w)}"></div>`).join('')}<img class="okr" alt="" src="${obraz(`${S.gracz.plik}-gora`)}"><canvas></canvas>
    ${S.gniazda.map((g) => `<div class="gn" data-a="gniazdo" data-v="${g.i}" style="left:${U(X0 + g.x * SZ)}"></div>`).join('')}
    <div class="scian"></div><div class="kolumna"><div class="tyt">${napis('UZBROJENIE', { odmiana: 'ostry' })}<span>${S.gracz.nazwa}, ${S.gracz.klasa}</span></div><div class="grupy"></div><div class="zak"></div><div class="kol"><span></span><span>Zasięg</span><span>Siła</span><span>Moc</span></div><div class="lista"></div><div class="bil"></div>
    <button class="wielki" data-a="zamien"></button>
    <div class="stopka"><button data-a="fabryczne">Przywróć fabryczne</button><button data-a="ekran" data-v="walka"><span class="kl">Esc</span>Wróć</button></div></div></div>`;
  const $ = (s) => korzen.querySelector(s), c = $('canvas'), gz = [...korzen.querySelectorAll('.gn')], img = $('.okr'); let naj = null, t = 0, H = SZ * 724 / 1600, Y0 = 0; const blask = {}; let bylo = S.gniazda.map((g) => g.bron), przed = null;
  const ustaw = () => { if (img.naturalWidth) H = SZ * img.naturalHeight / img.naturalWidth; Y0 = SRODEK - H / 2; img.style.top = U(Y0); gz.forEach((e, i) => { e.style.top = U(Y0 + S.gniazda[i].y * H); }); }; img.onload = ustaw; ustaw();
  korzen.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const v = b.dataset.v; S.akcja(b.dataset.a, ['grupa', 'gniazdo'].includes(b.dataset.a) ? +v : v); });
  korzen.addEventListener('pointerover', (e) => { const b = e.target.closest('.gn'); naj = b ? +b.dataset.v : null; });

  /** Znak gniazda: ciemny równoległobok z obrysem w barwie grupy, czytelny na każdym kadłubie. Dno — obrys przerywany. o.stan: 'gotowe' pełny, 'robota' wypełnia się skosem. */
  function plakietka(g, q, x, y, o) {
    const s = o.s, f = GRUPY[q.grupa], pd = q.grupa === 4, w = s * (pd ? 1.12 : .98), X = x - w / 2 - K * s / 2, Y = y - s / 2, rob = o.stan === 'robota', got = o.stan === 'gotowe'; g.save();
    g.fillStyle = 'rgba(8,2,4,.9)'; skos(g, X - 3.5 - K * 3, Y - 3, w + 7, s + 6); g.fill(); g.fillStyle = got ? B.zar : o.jasny ? '#2c0b12' : '#14060a'; skos(g, X, Y, w, s); g.fill();
    if (rob) { g.fillStyle = '#c24a0c'; skos(g, X, Y, w * o.p, s); g.fill(); g.fillStyle = '#ffd2a0'; skos(g, X + w * o.p - 1.5, Y, 3, s); g.fill(); }
    if (!got) { g.lineWidth = 2.4; g.strokeStyle = rob ? B.zar : f; if (!q.gora && !rob) g.setLineDash([s * .16, s * .11]); skos(g, X + 1.2, Y + 1.2, w - 2.4, s - 2.4); g.stroke(); g.setLineDash([]); }
    const h = s * (pd ? .42 : .52); kroj(g, pd ? 'PD' : String(q.grupa), x, y + h / 2, h, { os: 'center', odmiana: pd ? 'waski' : 'ostry', barwa: got ? '#160408' : rob || o.jasny ? '#fff' : f, obw: rob ? 2.4 : 0 });
    if (o.bl > 0) { g.globalAlpha = o.bl; g.fillStyle = '#fff'; skos(g, X, Y, w, s); g.fill(); } g.restore();
  }
  const ostrza = (g, x, y, s, barwa) => { for (const [w, k] of [[6.4, 'rgba(8,2,4,.9)'], [3, barwa]]) { g.lineWidth = w; g.strokeStyle = k; g.lineJoin = 'miter'; g.beginPath(); for (const z of [-1, 1]) { const a = x + z * s, h = s * .84; g.moveTo(a - z * 9 + K * h, y - h); g.lineTo(a + K * h, y - h); g.lineTo(a - K * h, y + h); g.lineTo(a - z * 9 - K * h, y + h); } g.stroke(); } };

  return {
    odswiez() {
      const w = S.wymiana; if (w && przed?.w !== w) przed = { w, bron: S.gniazda.map((q) => q.bron), bilans: S.bilans(), czas: S.czasWymiany }; else if (!w) przed = null;   // w trakcie wymiany porównujemy z tym, co stało przed nią
      const g = S.grupaDoku(), wg = S.gniazda.filter((q) => q.grupa === S.grupa), stara = (q) => (przed ? przed.bron[q.i] : q.bron), teraz = S.bron(stara(S.gniazdo !== null ? S.gniazda[S.gniazdo] : wg[0])), n = S.doZamiany.length;
      S.gniazda.forEach((q, i) => { if (q.bron !== bylo[i]) { blask[i] = 1; bylo[i] = q.bron; } });
      wstaw($('.grupy'), S.grupy.map((q) => { const L = S.gniazda.filter((x) => x.grupa === q.id), rozne = new Set(L.map(stara)).size > 1; return `<button class="grp" data-a="grupa" data-v="${q.id}" aria-pressed="${q.id === S.grupa}" style="--c:${GRUPY[q.id]}"><span class="c${q.id === 4 ? ' pd' : ''}">${q.id === 4 ? napis('PD', { odmiana: 'waski' }) : napis(String(q.id), { odmiana: 'ostry' })}</span><span class="i">${q.nazwa}<small>${gniazd(q.ile)}${q.id === 4 ? ', bez klawisza, strzela sama' : ''}</small></span><span class="b">${rozne ? 'Różne' : S.bron(stara(L[0])).nazwa}</span></button>`; }).join(''));
      const gora = wg.filter((q) => q.gora).length; wstaw($('.zak'), S.gniazdo !== null ? `<b>Zmieniasz jedno gniazdo</b><button data-a="gniazdo" data-v="${S.gniazdo}">Cała grupa</button>` : `<b>Zmieniasz ${gniazd(wg.length)}</b>${gora ? `<span><i></i>${gora} na pokładzie</span>` : ''}${wg.length - gora ? `<span><i class="d"></i>${wg.length - gora} na dnie</span>` : ''}`);
      wstaw($('.lista'), g.bronie.map((b) => {
        const ile = wg.filter((q) => stara(q) === b.id).length, druga = g.bronie.some((x) => x !== b && x.nazwa === b.nazwa), montaz = w && b.id === w.bron, cena = b.cena ? naTekst(b.cena) : 'bez opłaty';
        const opis = montaz ? `<small class="zm">montaż ${w.gotowe} z ${w.lista.length}</small>` : ile ? `<small class="zm">zamontowana${ile > 1 ? ` ×${ile}` : ''}</small>` : `<small>${druga ? `nowa sztuka, ${cena}` : b.cena ? `${cena} kredytów` : cena}</small>`, d = (a, z, jedn, odwr) => `<span>${liczba(a)}${jedn}${b.id === teraz?.id ? '<small>&nbsp;</small>' : roznica(a, z, odwr)}</span>`;
        return `<button class="poz" data-a="nowa" data-v="${b.id}" aria-pressed="${b.id === (w ? w.bron : S.nowa)}"><b>${b.nazwa}${opis}</b>${d(b.zasieg, teraz.zasieg, ' km')}${d(b.sila, teraz.sila, '')}${d(b.moc, teraz.moc, ' MW', true)}</button>`; }).join(''));
      const a = przed ? przed.bilans : S.bilans(), z = S.bilans(true), W = (nazwa, x, y, jedn, odwr) => { const m = Math.max(x, y) * 1.08 || 1; return `<div><span>${nazwa}</span><span class="a">${liczba(x)}</span><span class="p"><i style="width:${Math.max(x, y) / m * 100}%;background:${y > x ? B.zar : '#8a1c34'}"></i><i style="width:${Math.min(x, y) / m * 100}%;background:#fff0e6"></i></span><span class="d">${liczba(y)}${jedn}${x === y ? '' : roznica(y, x, odwr).replace('<small', ' <small style="display:inline"')}</span></div>`; };
      wstaw($('.bil'), W('Siła ognia', a.sila, z.sila, '') + W('Pobór mocy', a.moc, z.moc, ' MW', true) + W('Zasięg', a.zasieg, z.zasieg, ' km'));
      const G = $('.wielki'); G.disabled = !w && !n; G.classList.toggle('trwa', !!w);
      wstaw(G, w ? `<span class="g1"><span class="n">${napis('ZAMIENIAM', { odmiana: 'ostry' })}</span><span class="czas"></span></span><span class="pr">${w.lista.map(() => '<i><u></u></i>').join('')}</span><span class="g2"><span>${S.bron(w.bron).nazwa}: gotowe ${w.gotowe} z ${w.lista.length}</span></span>`
        : `<span class="g1"><span class="n">${napis('ZAMIEŃ', { odmiana: 'ostry' })}</span>${n ? '<span class="k">Enter</span>' : ''}</span><span class="g2"><span>${n ? `${gniazd(n)}, ${S.cena ? `${naTekst(S.cena)} kredytów` : 'bez opłaty'}, ${czas(S.czasWymiany)}` : 'Ta broń już stoi w tych gniazdach'}</span></span>`);
    },
    klatka(dt) {
      t += dt; const u = skalaUI(P), g = P.plotno(c, 1920 * u, P.H); g.scale(u, u); const w = S.wymiana, zm = new Set(w ? w.lista.slice(w.gotowe) : S.doZamiany.map((q) => q.i)), got = new Set(w ? w.lista.slice(0, w.gotowe) : []);
      const L = [...S.gniazda].sort((a, b) => (a.grupa === S.grupa) - (b.grupa === S.grupa));
      for (const q of L) {
        const x = X0 + q.x * SZ, y = Y0 + q.y * H, moja = q.grupa === S.grupa, rob = w && w.lista[w.gotowe] === q.i; blask[q.i] = Math.max(0, (blask[q.i] || 0) - dt / .4);
        if (rob) { const f = g.createRadialGradient(x, y, 10, x, y, 80); f.addColorStop(0, `rgba(255,150,60,${.42 + .14 * Math.sin(t * 5)})`); f.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = f; g.beginPath(); g.arc(x, y, 80, 0, 7); g.fill(); }
        plakietka(g, q, x, y, { s: (moja ? 39 : 29) + (naj === q.i ? 4 : 0), jasny: moja, stan: rob ? 'robota' : got.has(q.i) ? 'gotowe' : '', p: rob ? granice(w.t / w.razem * w.lista.length - w.gotowe, 0, 1) : 0, bl: blask[q.i] }); if (moja && zm.has(q.i) && !rob) ostrza(g, x, y, 28, B.zar);
      }
      // podpis pod kursorem albo przy wybranym gnieździe
      const i = naj ?? S.gniazdo; if (i !== null) { const q = S.gniazda[i], x = X0 + q.x * SZ, y = Y0 + q.y * H, n = S.bron(q.bron).nazwa, dalej = zm.has(i) ? ` → ${S.bron(w ? w.bron : S.nowa).nazwa}` : '', o = { waga: 600, obw: 4, cien: 9 }; tekst(g, n + dalej, x + 46, y - 3, 21, o); tekst(g, q.gora ? 'na pokładzie' : 'na dnie', x + 46, y + 17, 17, { ...o, barwa: '#e6cbc0' }); }
      if (w && przed) { const k = w.t / w.razem * w.lista.length; korzen.querySelectorAll('.wielki .pr u').forEach((e, j) => { e.style.width = `${granice(k - j, 0, 1) * 100}%`; }); const e = $('.wielki .czas'); if (e) wstaw(e, napis(zegar(przed.czas * (1 - w.t / w.razem)), { odmiana: 'ostry' })); }
    }
  };
}
