// WYBRANE — uzbrojenie. Zasada ze starej stacji: po lewej magazyn i sklep, po prawej gniazda okrętu, broń przeciąga się myszą. Między nimi stoi
// okręt w 3D z prawdziwymi wieżami, więc działo można upuścić wprost na kadłub: samo doskakuje do najbliższego pasującego gniazda.
import { C, scena3d } from './barwy.js';
import { naTekst } from '../dane.js';
import { napis } from '../kroj.js';
import { KLASY, Zbrojownia, karta, klasaGrupy } from '../zbrojownia.js';
import { B, K, granice, skalaUI, skos, tekst, wstaw } from './mars-rys.js';
import { ciecie } from './mars-wezwania.js';

const U = (v) => `calc(${v}*var(--u))`, OBW = 'rgba(8,2,4,.92)', TAU = Math.PI * 2;
export const BARWA_KLASY = Object.freeze({ main: '#ffb55e', special: '#ff5fae', missile: '#fff0e6', aux: '#8fd0dc' });
const LEWY = 432, PRAWY = 420, WB = 66;

export const cssZbrojowni = `
.uzbrojenie{--lx:max(0px,calc(var(--x0) - ${U(230)}))}
.zb-pole{position:absolute;inset:0;cursor:grab;touch-action:none}.zb-pole.lapie{cursor:grabbing}.uzbrojenie.niesie,.uzbrojenie.niesie *{cursor:grabbing!important}
.uzbrojenie canvas.znaki{z-index:1}
.zb-panel{position:absolute;top:0;bottom:0;z-index:2;background:linear-gradient(100deg,rgba(48,9,19,.95),rgba(16,5,9,.96) 70%)}
.zb-lewy{left:var(--lx);width:${U(LEWY + 30)};padding:0 ${U(22)} 0 ${U(24)};clip-path:polygon(0 0,100% 0,100% calc(100% - ${U(120)}),calc(100% - ${U(36)}) 100%,0 100%)}
.zb-prawy{right:var(--lx);width:${U(PRAWY + 44)};padding:0 ${U(24)} 0 ${U(24)};clip-path:polygon(${U(36)} 0,100% 0,100% 100%,0 100%,0 ${U(120)})}
.zb-tyt{position:absolute;top:${U(30)};left:${U(24)};right:${U(24)};display:flex;align-items:center;white-space:nowrap}
.zb-zakl{height:${U(48)};padding:0 ${U(28)} 0 ${U(26)};margin-right:${U(-8)};background:#3a0a15;color:#e6cbc0;${ciecie(48)};transition:background .16s,filter .16s}.zb-zakl .kroj{font-size:${U(20)}}.zb-zakl:hover{filter:brightness(1.4)}.zb-zakl[aria-pressed=true]{background:linear-gradient(#ff952f,#ee5c0c);color:#160408;filter:none}
.zb-kasa{margin-left:auto;font-size:${U(18)};font-weight:600;text-align:right;line-height:1.1}.zb-kasa small{display:block;font-size:${U(14)};font-weight:400;color:#e6cbc0}
.zb-filtr{position:absolute;top:${U(94)};left:${U(24)};right:${U(24)};display:flex;gap:${U(16)}}.zb-filtr button{font-size:${U(16)};font-weight:600;color:#d3b3a8;padding:${U(6)} 0;border-bottom:${U(3)} solid transparent;transition:color .15s}.zb-filtr button:hover{color:#fff}.zb-filtr button[aria-pressed=true]{color:#fff;border-color:#ff7d1f}
.zb-kol,.zb-bron{display:grid;grid-template-columns:${U(112)} 1fr ${U(58)} ${U(54)} ${U(60)};align-items:center;text-align:right}
.zb-kol{position:absolute;top:${U(138)};left:${U(24)};right:${U(30)};padding-right:${U(22)};font-size:${U(14.5)};color:#d3b3a8}.zb-kol span:first-child{grid-column:1/3;text-align:left;padding-left:${U(16)}}
.zb-lista{position:absolute;top:${U(162)};bottom:${U(52)};left:${U(24)};right:${U(16)};overflow-y:auto;scrollbar-width:thin;scrollbar-color:#a02239 transparent;padding-right:${U(12)}}
.zb-gl{display:flex;align-items:center;gap:${U(10)};margin:${U(12)} 0 ${U(6)};font-size:${U(15)};color:#e6cbc0}.zb-gl:first-child{margin-top:${U(4)}}.zb-gl .kroj{font-size:${U(15)};color:var(--c)}
.zb-bron{position:relative;height:${U(WB)};margin-bottom:${U(4)};padding-right:${U(22)};background:linear-gradient(#4a0d1a,#2b0810);${ciecie(WB)};cursor:grab;font-size:${U(18)};font-weight:600;touch-action:none;transition:filter .15s}
.zb-bron::before{content:"";position:absolute;left:0;top:0;bottom:0;width:${U(5 + WB * K)};background:var(--c);clip-path:polygon(${U(WB * K)} 0,100% 0,${U(5)} 100%,0 100%)}
.zb-bron:hover{filter:brightness(1.4)}.zb-bron.wzieta{filter:brightness(.55)}.zb-bron .ik{width:${U(112)};height:${U(63)};pointer-events:none}.zb-bron .nz{text-align:left;line-height:1.12;min-width:0;padding-left:${U(4)}}.zb-bron .nz b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis}.zb-bron .nz small{font-size:${U(15)};font-weight:400;color:#ffb55e}.zb-bron .nz i{font-style:normal;font-size:${U(13)};font-weight:700;border:${U(1.4)} solid #a86a72;padding:0 ${U(5)};margin-right:${U(6)};color:#f0cabc}
.zb-pusto{padding:${U(24)} ${U(16)};font-size:${U(17)};line-height:1.35;color:#e6cbc0}
.zb-stopka{position:absolute;left:${U(24)};right:${U(40)};bottom:${U(20)};font-size:${U(15.5)};color:#e6cbc0;white-space:nowrap}
.zb-okret{position:absolute;top:${U(34)};left:${U(40)};right:${U(24)};display:flex;align-items:baseline;justify-content:space-between;white-space:nowrap}.zb-okret .kroj{font-size:${U(25)}}.zb-okret span{font-size:${U(16)};color:#e6cbc0}
.zb-klasy{position:absolute;top:${U(80)};left:${U(24)};right:${U(24)}}
.zb-klasa{position:relative;padding:${U(6)} 0 ${U(9)} ${U(14)};transition:background .15s}.zb-klasa::before{content:"";position:absolute;left:0;top:${U(8)};bottom:${U(9)};width:${U(4)};background:var(--c)}.zb-klasa.cel{background:rgba(255,125,31,.16)}.zb-klasa.nie{opacity:.34}
.zb-klasa h3{margin:0 0 ${U(6)};display:flex;align-items:baseline;gap:${U(10)};font-weight:400;font-size:${U(15.5)};line-height:1;color:#e6cbc0;white-space:nowrap}.zb-klasa h3 .kroj{font-size:${U(18)};color:#fff}.zb-klasa h3 em{margin-left:auto;font-style:normal;font-weight:600;color:var(--c)}.zb-klasa h3 kbd{font:inherit;font-weight:700;color:#160408;background:#f0dcd2;padding:${U(2)} ${U(7)}}
.zb-kafle{display:grid;grid-template-columns:repeat(5,1fr);gap:${U(4)}}.zb-klasa.duze .zb-kafle{grid-template-columns:repeat(3,1fr)}
.zb-kafel{position:relative;height:${U(47)};background:#1b070c;box-shadow:inset 0 0 0 ${U(1.4)} #5d1a28;cursor:grab;touch-action:none;transition:box-shadow .12s,background .12s}.zb-klasa.duze .zb-kafel{height:${U(64)}}
.zb-kafel .ik{position:absolute;inset:${U(1)} 0;margin:auto;height:calc(100% - ${U(2)});max-width:100%;object-fit:contain;pointer-events:none}.zb-kafel u{position:absolute;left:${U(4)};top:${U(3)};font-size:${U(12.5)};line-height:1;text-decoration:none;color:#c9aea4;pointer-events:none}.zb-kafel s{position:absolute;right:${U(3)};bottom:${U(3)};font-size:${U(12.5)};line-height:1;text-decoration:none;color:#c9aea4;pointer-events:none}
.zb-kafel .x{display:none;position:absolute;right:0;top:0;width:${U(19)};height:${U(19)};background:#0a0305;color:#fff;font-size:${U(15)};line-height:${U(18)};text-align:center}.zb-kafel:hover .x{display:block}.zb-kafel .x:hover{background:#ff7d1f;color:#160408}
.zb-kafel:hover,.zb-kafel.nad{box-shadow:inset 0 0 0 ${U(2)} #ff7d1f;background:#3a0d17}.zb-kafel.nowa{background:#4d1d0a;box-shadow:inset 0 0 0 ${U(2)} #ffb55e}.zb-kafel.mozna{box-shadow:inset 0 0 0 ${U(1.8)} var(--c);background:#2c1016}.zb-kafel.upusc{background:#ff7d1f;box-shadow:inset 0 0 0 ${U(2)} #fff}.zb-kafel.pusty{background:repeating-linear-gradient(106.7deg,#1b070c 0 ${U(6)},#0e0407 ${U(6)} ${U(12)})}
.zb-bil{position:absolute;left:${U(24)};right:${U(24)};bottom:${U(196)};display:grid;gap:${U(5)};font-size:${U(16.5)}}.zb-bil div{display:grid;grid-template-columns:1fr auto ${U(26)} ${U(118)};align-items:baseline;white-space:nowrap}.zb-bil span{color:#e6cbc0}.zb-bil b{font-weight:600;font-size:${U(18)}}.zb-bil i{font-style:normal;text-align:center;color:#a86a72}.zb-bil .ro{font-size:${U(15)};margin-left:${U(6)}}.zb-bil .lep{color:#ffe0b8}.zb-bil .gor{color:#ff8a33}
.uzbrojenie .wielki{position:absolute;left:${U(8)};right:${U(16)};width:auto;bottom:${U(66)};height:${U(112)};clip-path:polygon(${U(112 * K)} 0,100% 0,calc(100% - ${U(112 * K)}) 100%,0 100%)}
.uzbrojenie .wielki .g1,.uzbrojenie .wielki .g2{position:absolute;display:flex;align-items:center;justify-content:space-between;white-space:nowrap}.uzbrojenie .wielki .g1{left:${U(50)};right:${U(34)};top:${U(24)}}.uzbrojenie .wielki .g2{left:${U(34)};right:${U(42)};bottom:${U(18)};font-size:${U(17)};font-weight:600}.uzbrojenie .wielki .n{font-size:${U(33)}}
.zb-dol{position:absolute;left:${U(24)};right:${U(24)};bottom:${U(22)};display:flex;justify-content:space-between;font-size:${U(16)};font-weight:600;white-space:nowrap}.zb-dol button{color:#ffd9bd}.zb-dol button:hover{color:#fff}.zb-dol button[disabled]{color:#7d5a54;cursor:default}.zb-dol .kl{color:#ffb55e;margin-right:${U(7)}}
.zb-srodek{position:absolute;z-index:2;bottom:${U(26)};left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:${U(30)};font-size:${U(16)};font-weight:600;white-space:nowrap}.zb-srodek div{display:flex;align-items:center}.zb-srodek p{margin:0 ${U(14)} 0 0;color:#e6cbc0}
.zb-duch{position:absolute;left:0;top:0;z-index:5;width:${U(176)};height:${U(99)};margin:${U(-58)} 0 0 ${U(-88)};pointer-events:none;filter:drop-shadow(0 ${U(8)} ${U(8)} rgba(4,1,2,.9));transition:opacity .1s;opacity:0}.zb-duch .ik{width:100%;height:100%}
.zb-dymek{position:absolute;left:0;top:0;z-index:6;pointer-events:none;opacity:0;transition:opacity .1s;background:rgba(12,4,7,.94);padding:${U(9)} ${U(20)} ${U(10)} ${U(16)};border-left:${U(4)} solid #ff7d1f;font-size:${U(16)};line-height:1.32;white-space:nowrap}.zb-dymek b{display:block;font-size:${U(18)};font-weight:600;color:#fff}.zb-dymek em{font-style:normal;color:#ffb55e}.zb-dymek .lep{color:#ffe0b8}.zb-dymek .gor{color:#ff8a33}
.zb-czeka{position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:center;pointer-events:none;font-size:${U(20)};color:#e6cbc0;transition:opacity .4s}
`;

const liczba = (v) => naTekst(v, v % 1 ? 1 : 0), czas = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`), gniazd = (n) => `${n} ${n === 1 ? 'gniazdo' : n > 1 && n < 5 ? 'gniazda' : 'gniazd'}`;
const roznica = (a, b, odwr) => { const d = Math.round((b - a) * 10) / 10; return d ? `<span class="ro ${(odwr ? d < 0 : d > 0) ? 'lep' : 'gor'}">${d > 0 ? '+' : '−'}${liczba(Math.abs(d))}</span>` : ''; };

/** Okręty 3D i ikony broni (osobne w barwach każdej frakcji) raz na stronę: przełączanie stylu nie wczytuje ich od nowa. */
const okrety3d = new Map(), ikony = new Map(), ikona = (b) => `${scena3d().id}/${b}`;
const okretRaz = (klucz) => { if (!okrety3d.has(klucz)) okrety3d.set(klucz, import('../okret3d.js').then(({ Okret3D }) => new Okret3D(klucz, (g) => BARWA_KLASY[klasaGrupy(g).id]).wczytaj()).catch((e) => { okrety3d.delete(klucz); throw e; })); return okrety3d.get(klucz); };

export function uzbrojenie({ korzen, S, P }) {
  const KLUCZ = S.Z.model, NARAZ = [['jedno', 'Jedno gniazdo'], ['para', 'Para burt'], ['klasa', 'Cała klasa']], WIDOKI = [['gora', 'Z góry', -Math.PI / 2, 1.45], ['skos', 'Ze skosa', -2.12, .86], ['bok', 'Z boku', -Math.PI / 2, .1], ['spod', 'Od spodu', -2.12, -.8]];
  korzen.innerHTML = `<div class="zb-pole"></div><canvas class="znaki"></canvas><div class="zb-czeka">Okręt wpływa do zbrojowni</div>
    <div class="zb-panel zb-lewy"><div class="zb-tyt">${[['magazyn', 'MAGAZYN'], ['sklep', 'SKLEP']].map(([id, n]) => `<button class="zb-zakl" data-skad="${id}">${napis(n, { odmiana: 'ostry' })}</button>`).join('')}<div class="zb-kasa"></div></div>
      <div class="zb-filtr">${[['wszystko', 'Wszystko'], ...KLASY.map((k) => [k.id, k.nazwa])].map(([id, n]) => `<button data-klasa="${id}">${n}</button>`).join('')}</div>
      <div class="zb-kol"><span>Broń</span><span>Zasięg</span><span>Siła</span><span>Moc</span></div><div class="zb-lista"></div><div class="zb-stopka"></div></div>
    <div class="zb-panel zb-prawy"><div class="zb-okret">${napis(S.gracz.nazwa.toUpperCase(), { odmiana: 'ostry' })}<span>${S.gracz.klasa}, ${naTekst(S.gracz.m)} m</span></div><div class="zb-klasy"></div><div class="zb-bil"></div><button class="wielki" data-a="montuj"></button>
      <div class="zb-dol"><button data-a="cofnij">Cofnij ruch</button><button data-a="odnowa">Jak było</button><button data-a="wroc"><span class="kl">Esc</span>Wróć</button></div></div>
    <div class="zb-srodek"><div><p>Naraz</p>${NARAZ.map(([id, n]) => `<button class="segm" data-naraz="${id}">${n}</button>`).join('')}</div><div><p>Widok</p>${WIDOKI.map(([id, n]) => `<button class="segm" data-widok="${id}">${n}</button>`).join('')}</div></div>
    <div class="zb-duch"></div><div class="zb-dymek"></div>`;
  const $ = (s) => korzen.querySelector(s), c = $('canvas.znaki'), pole = $('.zb-pole'), duch = $('.zb-duch'), dymek = $('.zb-dymek'), st = { skad: 'magazyn', klasa: 'wszystko', nad: null, blask: [] };
  let O = null, Z = null, ruch = null, blad = null, t = 0;                  // ruch — co trzyma mysz: { rodzaj: 'kamera' | 'bron', … }

  // ---- okręt 3D wczytuje się przy pierwszym wejściu na ekran; do tego czasu panele już działają
  const start = async () => {
    try {
      const o = await okretRaz(KLUCZ); O = o; o.nastroj(scena3d()); Z = S.zbrojownia ??= new Zbrojownia({ klucz: KLUCZ, uklad: o.opis.uklad, com: [0, 0, 0], pj: { obiekty: [] }, _wieze: o.F }, o.F); Z.plan.forEach((b, i) => o.ustaw(i, b, false)); st.blask = o.F.map(() => 0); uloz(); odswiez(); $('.zb-czeka').style.opacity = 0;
      const id = new Set([...KLASY.flatMap((k) => [...Z.lista('sklep', k.id), ...Z.lista('magazyn', k.id)].flatMap((g) => g.bronie.map((b) => b.id))), ...o.F.map((f) => f.bron)]);
      wstawIkony(); const swiatlo = scena3d(); for (const b of id) { const kl = `${swiatlo.id}/${b}`; if (ikony.has(kl)) continue; const k = await o.ikona(b, swiatlo.ikona); if (k) { ikony.set(kl, k.toDataURL()); wstawIkony(); } }
    } catch (e) { blad = e; console.error(e); $('.zb-czeka').textContent = `Nie udało się wczytać okrętu: ${e.message}`; }
  };
  const obrazek = (id) => `<img class="ik" alt="" draggable="false" data-ik="${id}"${ikony.has(ikona(id)) ? ` src="${ikony.get(ikona(id))}"` : ' style="visibility:hidden"'}>`;
  const wstawIkony = () => { for (const e of korzen.querySelectorAll('[data-ik]')) if (!e.src && ikony.has(ikona(e.dataset.ik))) { e.src = ikony.get(ikona(e.dataset.ik)); e.style.visibility = ''; } };
  const nr = (i) => Z.gniazda(Z.F[i].grupa).indexOf(i) + 1, nazwaGniazda = (i) => `${klasaGrupy(Z.F[i].grupa).nazwa} ${nr(i)}`;

  function uloz() { if (!O) return; const s = skalaUI(P), lx = Math.max(0, P.x0 - 230 * s), a = lx + (LEWY + 30) * s, b = P.W - lx - (PRAWY + 44) * s; O.kadr(P.W, P.H, (a + b) / 2 / P.W, .475, (b - a) / P.W); O.obraz.postaw(P.kadr, P.W, P.H, P.sk); }
  function odswiez() {
    for (const b of korzen.querySelectorAll('[data-skad].zb-zakl')) b.setAttribute('aria-pressed', String(b.dataset.skad === st.skad)); for (const b of korzen.querySelectorAll('.zb-filtr button')) b.setAttribute('aria-pressed', String(b.dataset.klasa === st.klasa)); if (!Z) return;
    for (const b of korzen.querySelectorAll('[data-naraz]')) b.setAttribute('aria-pressed', String(b.dataset.naraz === Z.naraz));
    wstaw($('.zb-kasa'), `${naTekst(Z.kredyty)} kr<small>masz</small>`); const L = Z.lista(st.skad, st.klasa);
    wstaw($('.zb-lista'), L.length ? L.map(({ klasa, bronie }) => `<div class="zb-gl" style="--c:${BARWA_KLASY[klasa.id]}">${napis(klasa.nazwa, { odmiana: 'ostry' })}<span>${klasa.opis}</span></div>${bronie.map((b) => `<div class="zb-bron" data-bron="${b.id}" style="--c:${BARWA_KLASY[klasa.id]}">${obrazek(b.id)}<div class="nz"><b>${b.nazwa}</b><small><i title="Rozmiar">${b.rozmiar}</i>${st.skad === 'sklep' ? `${naTekst(b.cena)} kr` : `×${b.ile}`}</small></div><span>${liczba(b.zasieg)} km</span><span>${naTekst(b.sila)}</span><span>${b.moc} MW</span></div>`).join('')}`).join('') : `<div class="zb-pusto">${st.skad === 'magazyn' ? 'Tu trafia broń zdjęta z okrętu. Nową kupisz w sklepie.' : 'Port nie ma tej broni.'}</div>`);
    wstaw($('.zb-stopka'), Z.uwaga || (st.skad === 'sklep' ? 'Przeciągnij na okręt. Płacisz dopiero przy montażu.' : 'Przeciągnij na okręt albo na gniazdo.'));
    wstaw($('.zb-klasy'), KLASY.filter((k) => Z.gniazda(k.grupa).length).map((k) => { const G = Z.gniazda(k.grupa), ile = new Map(); for (const i of G) if (Z.plan[i]) ile.set(Z.plan[i], (ile.get(Z.plan[i]) || 0) + 1); const opis = [...ile].sort((a, b) => b[1] - a[1]).map(([b, n]) => `${karta(b).nazwa} ×${n}`).slice(0, 2).join(', ');
      return `<div class="zb-klasa${G.length < 4 ? ' duze' : ''}" data-klasa-g="${k.grupa}" style="--c:${BARWA_KLASY[k.id]}"><h3>${napis(k.nazwa, { odmiana: 'ostry' })}${k.klawisz ? `<kbd>${k.klawisz}</kbd>` : ''}<span>${k.opis}</span><em>${opis || 'puste'}</em></h3><div class="zb-kafle">${G.map((i, n) => `<div class="zb-kafel${Z.plan[i] ? '' : ' pusty'}${Z.plan[i] !== Z.teraz[i] ? ' nowa' : ''}" data-gn="${i}">${Z.plan[i] ? obrazek(Z.plan[i]) : ''}<u>${n + 1}</u>${Z.F[i].gora < 0 ? '<s>dno</s>' : ''}${Z.plan[i] ? '<span class="x" data-zdejmij>×</span>' : ''}</div>`).join('')}</div></div>`; }).join(''));
    const a = Z.bilans(Z.teraz), b = Z.bilans(Z.plan), w = (n, x, y, j, od) => `<div><span>${n}</span><b>${liczba(x)}${j}</b><i>${x === y ? '' : '→'}</i><b>${x === y ? '' : `${liczba(y)}${j}${roznica(x, y, od)}`}</b></div>`;
    wstaw($('.zb-bil'), w('Siła ognia na sekundę', a.sila, b.sila, '') + w('Pobór mocy', a.moc, b.moc, ' MW', true) + w('Najdalszy strzał', a.zasieg, b.zasieg, ' km'));
    const n = Z.zmiany.length, brak = Z.koszt - Z.kredyty, G = $('.wielki'); G.disabled = !n || brak > 0; wstaw(G, `<span class="g1"><span class="n">${napis('ZAMONTUJ', { odmiana: 'ostry' })}</span><span class="k">Enter</span></span><span class="g2"><span>${!n ? 'Bez zmian' : brak > 0 ? `Brakuje ${naTekst(brak)} kr` : gniazd(n)}</span><span>${n ? `${Z.koszt ? `${naTekst(Z.koszt)} kr` : 'bez opłat'}, ${czas(Z.czas)}` : ''}</span></span>`);
    $('[data-a=cofnij]').disabled = !Z.dawne.length; $('[data-a=odnowa]').disabled = !n; $('[data-a=wroc]').disabled = false;
  }
  /** Okręt pokazuje plan: nowa broń opada na gniazdo od razu po upuszczeniu. */
  const naOkret = (nowe = []) => { Z.plan.forEach((b, i) => O.ustaw(i, b)); for (const i of nowe) st.blask[i] = 1; odswiez(); };
  const montuj = () => { if (!Z?.zatwierdz()) return; const k = karta(Z.teraz[Z.gniazda(1)[0]] || Z.F[0].bron); S.bronie.forEach((b) => { if (!b?.grupa || b.grupa > 3) return; const L = Z.gniazda(b.grupa).map((i) => Z.teraz[i]).filter(Boolean); b.zywe = L.length; if (L.length) { b.zasieg = Math.max(...L.map((x) => karta(x).zasieg)); b.krotko = karta(L[0]).nazwa; } }); S.wpis(`Uzbrojenie gotowe: ${k.nazwa}`, 'dobre'); st.blask.fill(.7); odswiez(); };

  // ---- przeciąganie: broń bierze się z listy albo z gniazda, a kursor szuka gniazda na okręcie i w kolumnie po prawej
  const elPod = (e) => korzen.getRootNode().elementFromPoint(e.clientX, e.clientY);
  function szukaj(p, e) {
    const el = elPod(e), kaf = el?.closest?.('[data-gn]'), kl = el?.closest?.('[data-klasa-g]'); if (kaf) { const i = +kaf.dataset.gn; return Z.pasuje(i, ruch.id) ? { i, gdzie: 'kafel' } : null; } if (kl) { const i = Z.gniazda(+kl.dataset.klasaG).find((q) => Z.pasuje(q, ruch.id)); return i === undefined ? null : { i, gdzie: 'klasa' }; }
    if (el?.closest?.('.zb-panel')) return null; let naj = null, d = 1e9; const s = skalaUI(P); Z.F.forEach((f, i) => { if (!Z.pasuje(i, ruch.id)) return; const q = O.miejsce(i); if (q.przod < -.08) return; const k = Math.hypot(q.x - p.x, q.y - p.y) - q.r; if (k < 42 * s && k < d) { d = k; naj = { i, gdzie: 'okret' }; } }); return naj;
  }
  function wez(id, skad, zGniazda, p, e) { ruch = { rodzaj: 'bron', id, skad, zGniazda, x0: p.x, y0: p.y, szedl: false, cel: null, pid: e.pointerId }; }
  function niesie(p, e) {
    if (!ruch.szedl) { if (Math.hypot(p.x - ruch.x0, p.y - ruch.y0) < 5) return; ruch.szedl = true; korzen.classList.add('niesie'); wstaw(duch, obrazek(ruch.id)); if (ruch.zGniazda === null) korzen.querySelector(`.zb-bron[data-bron="${ruch.id}"]`)?.classList.add('wzieta'); }
    const cel = szukaj(p, e); ruch.cel = cel; ruch.x = p.x; ruch.y = p.y; const obj = cel ? (ruch.zGniazda !== null ? [cel.i] : cel.gdzie === 'klasa' ? Z.gniazda(Z.F[cel.i].grupa).filter((j) => Z.pasuje(j, ruch.id)) : [cel.i, ...Z.objete(cel.i, ruch.id)]) : []; ruch.objete = new Set(obj);
    O.podglad(cel ? cel.i : null, ruch.id); duch.style.opacity = cel?.gdzie === 'okret' && Z.F[cel.i].rodzinaObrazu ? 0 : 1; duch.style.transform = `translate(${p.x}px,${p.y}px)`;
    if (cel && cel.gdzie !== 'okret' && cel.i !== ruch.obejrzane && O.miejsce(cel.i).przod < -.08) { ruch.obejrzane = cel.i; O._el = Z.F[cel.i].gora < 0 ? -.8 : .86; }   // gniazdo z drugiej strony kadłuba: okręt sam się odwraca
    for (const k of korzen.querySelectorAll('.zb-kafel')) { const i = +k.dataset.gn; k.classList.toggle('mozna', Z.pasuje(i, ruch.id)); k.classList.toggle('upusc', ruch.objete.has(i)); } for (const k of korzen.querySelectorAll('.zb-klasa')) { k.classList.toggle('nie', !Z.gniazda(+k.dataset.klasaG).some((i) => Z.pasuje(i, ruch.id))); k.classList.toggle('cel', cel?.gdzie === 'klasa' && +k.dataset.klasaG === Z.F[cel.i].grupa); }
    if (cel) { const a = Z.plan[cel.i], q = karta(ruch.id), w = a && karta(a), n = ruch.objete.size; opisz(p, `<b>${cel.gdzie === 'klasa' || Z.naraz === 'klasa' ? `${klasaGrupy(Z.F[cel.i].grupa).nazwa}, ${gniazd(n)}` : nazwaGniazda(cel.i) + (n > 1 ? ` i ${nr([...ruch.objete][1])}` : '')}</b>${w ? `${w.nazwa} → ` : ''}<em>${q.nazwa}</em>${w && a !== ruch.id ? `<br>zasięg ${liczba(q.zasieg)} km ${roznica(w.zasieg, q.zasieg)}, siła ${naTekst(q.sila)} ${roznica(w.sila, q.sila)}, moc ${q.moc} MW ${roznica(w.moc, q.moc, true)}` : ''}`); }
    else if (ruch.zGniazda !== null && elPod(e)?.closest?.('.zb-lewy')) opisz(p, '<b>Do magazynu</b>'); else dymek.style.opacity = 0;
  }
  function puszcza(e) {
    const r = ruch; ruch = null; if (r.rodzaj !== 'bron') { pole.classList.remove('lapie'); if (!r.szedl && r.nad !== null) O.doGniazda(r.nad); return; } O.podglad(null); if (!r.szedl) { if (r.zGniazda !== null) O.doGniazda(r.zGniazda); return; }
    korzen.classList.remove('niesie'); duch.style.opacity = 0; dymek.style.opacity = 0; for (const k of korzen.querySelectorAll('.mozna,.upusc,.nie,.cel,.wzieta')) k.classList.remove('mozna', 'upusc', 'nie', 'cel', 'wzieta');
    if (r.zGniazda !== null) { if (r.cel) { if (Z.przeloz(r.zGniazda, r.cel.i)) naOkret([r.zGniazda, r.cel.i]); } else if (elPod(e)?.closest?.('.zb-lewy') || !elPod(e)?.closest?.('.zb-panel')) { Z.zdejmij(r.zGniazda); naOkret(); } return; }
    if (!r.cel) return; const byl = Z.naraz; if (r.cel.gdzie === 'klasa') Z.naraz = 'klasa'; const w = Z.zaloz(r.cel.i, r.id, r.skad); Z.naraz = byl; naOkret(w);
  }
  function opisz(p, html) { wstaw(dymek, html); dymek.style.opacity = 1; const w = dymek.offsetWidth, h = dymek.offsetHeight, s = skalaUI(P); dymek.style.transform = `translate(${granice(p.x + 34 * s, 8, P.W - w - 8)}px,${granice(p.y + 30 * s, 8, P.H - h - 8)}px)`; }

  korzen.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !Z) return; const p = P.punkt(e), b = e.target.closest('.zb-bron'), k = e.target.closest('.zb-kafel'); if (e.target.closest('[data-zdejmij]') || e.target.closest('button')) return;
    if (b) wez(b.dataset.bron, st.skad, null, p, e); else if (k) { const i = +k.dataset.gn; if (Z.plan[i]) wez(Z.plan[i], 'gniazdo', i, p, e); } else if (e.target === pole) { const i = st.nad; if (i !== null && Z.plan[i]) wez(Z.plan[i], 'gniazdo', i, p, e); else { ruch = { rodzaj: 'kamera', x: p.x, y: p.y, szedl: false, nad: i }; pole.classList.add('lapie'); } }
    if (ruch) { try { korzen.setPointerCapture(e.pointerId); } catch { /* zdarzenie z narzędzia, bez wskaźnika */ } e.preventDefault(); }
  });
  korzen.addEventListener('pointermove', (e) => {
    if (!Z) return; const p = P.punkt(e); if (ruch?.rodzaj === 'bron') { niesie(p, e); return; } if (ruch) { O.obroc(p.x - ruch.x, p.y - ruch.y); if (Math.hypot(p.x - ruch.x, p.y - ruch.y) > 2) ruch.szedl = true; ruch.x = p.x; ruch.y = p.y; return; }
    const el = elPod(e), kaf = el?.closest?.('[data-gn]'); let i = kaf ? +kaf.dataset.gn : null; if (el === pole) { let d = 1e9; Z.F.forEach((f, j) => { const q = O.miejsce(j); if (q.przod < 0) return; const k = Math.hypot(q.x - p.x, q.y - p.y); if (k < q.r + 7 * P.u && k < d) { d = k; i = j; } }); }
    if (i !== st.nad) { st.nad = i; for (const k of korzen.querySelectorAll('.zb-kafel')) k.classList.toggle('nad', +k.dataset.gn === i); } if (i === null) dymek.style.opacity = 0; else { const b = Z.plan[i], q = b && karta(b); opisz(p, `<b>${nazwaGniazda(i)}${Z.F[i].gora < 0 ? ', dno' : ''}</b>${q ? `<em>${q.nazwa}</em><br>zasięg ${liczba(q.zasieg)} km, siła ${naTekst(q.sila)}, moc ${q.moc} MW` : 'puste gniazdo'}`); }
  });
  korzen.addEventListener('pointerup', (e) => { if (ruch) puszcza(e); }); korzen.addEventListener('pointercancel', () => { if (ruch) { O?.podglad(null); ruch = null; korzen.classList.remove('niesie'); duch.style.opacity = dymek.style.opacity = 0; pole.classList.remove('lapie'); odswiez(); } });
  korzen.addEventListener('dblclick', (e) => { const b = e.target.closest?.('.zb-bron'); if (!b || !Z) return; const i = Z.pierwsze(b.dataset.bron); if (i >= 0) naOkret(Z.zaloz(i, b.dataset.bron, st.skad)); });
  pole.addEventListener('wheel', (e) => { e.preventDefault(); O?.kolko(e.deltaY); }, { passive: false });
  korzen.addEventListener('click', (e) => {
    const x = e.target.closest('[data-zdejmij]'); if (x && Z) { if (Z.zdejmij(+x.parentNode.dataset.gn)) naOkret(); return; } const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.skad) { st.skad = d.skad; odswiez(); } else if (d.klasa) { st.klasa = d.klasa; odswiez(); } else if (d.naraz && Z) { Z.naraz = d.naraz; odswiez(); } else if (d.widok && O) { const w = WIDOKI.find((q) => q[0] === d.widok); O.widok(w[2], w[3]); } else if (d.a === 'montuj') montuj(); else if (d.a === 'wroc') S.akcja('ekran', 'walka'); else if (Z && d.a === 'cofnij') { if (Z.cofnij()) naOkret(); } else if (Z && d.a === 'odnowa') { if (Z.odNowa()) naOkret(); }
  });
  S.naZamien = montuj;                                                    // Enter na stronie woła `S.akcja('zamien')`

  /** Znaki gniazd: obręcze leżące na kadłubie wokół podstaw wież, w barwie klasy. Przy niesionej broni świecą tylko te, na których da się ją upuścić. */
  function znaki(g, dt) {
    const s = skalaUI(P), nies = ruch?.rodzaj === 'bron' && ruch.szedl; t += dt;
    Z.F.forEach((f, i) => {
      const q = O.miejsce(i), k = BARWA_KLASY[klasaGrupy(f.grupa).id], nowa = Z.plan[i] !== Z.teraz[i], nad = st.nad === i, pas = nies && Z.pasuje(i, ruch.id), cel = nies && ruch.objete?.has(i), tyl = q.przod < 0; const wScenie = O.obrecze[i] && !tyl; O.stanObreczy(i, nies ? 'ukryta' : nad || nowa ? 'wybrane' : 'spokoj'); st.blask[i] = Math.max(0, st.blask[i] - dt / .6); g.save(); g.globalAlpha = tyl ? (cel || nad ? .75 : .16) : 1;
      const kolo = (k2, w, b, tlo) => { const L = O.obrecz(i, k2); g.beginPath(); for (let j = 0; j < L.length; j += 2) j ? g.lineTo(L[j], L[j + 1]) : g.moveTo(L[0], L[1]); g.closePath(); if (tlo) { g.fillStyle = tlo; g.fill(); } g.lineWidth = w + 2.6 * s; g.strokeStyle = OBW; g.stroke(); g.lineWidth = w; g.strokeStyle = b; g.stroke(); };
      if (nies) { if (pas) { if (tyl) g.setLineDash([5 * s, 4 * s]); kolo(cel ? 1.62 : 1.42 + .08 * Math.sin(t * 5 + i), (cel ? 3.4 : 2.4) * s, cel ? B.zar : k, cel ? C('rgba(255,125,31,.26)') : null); } }
      else if (!wScenie && (nad || nowa)) { if (tyl) g.setLineDash([5 * s, 4 * s]); kolo(1.4, 2.4 * s, B.zar); } else if (!wScenie && !tyl) kolo(1.24, 1.7 * s, k);
      if (st.blask[i] > 0) { const e = 1 - st.blask[i]; g.globalAlpha *= st.blask[i]; g.beginPath(); g.arc(q.x, q.y, Math.max(14 * s, q.r) + 46 * s * e, 0, TAU); g.lineWidth = 3 * s; g.strokeStyle = B.plomien; g.stroke(); }
      g.restore();
    });
  }
  let ruszyl = false;
  return {
    odswiez() { if (!ruszyl) { ruszyl = true; start(); } uloz(); odswiez(); },
    klatka(dt) { if (!O) return; if (O.obraz.kanwa.parentNode !== P.kadr) uloz(); O.krok(dt); O.rysuj(); znaki(P.plotno(c, P.W, P.H), dt); },
    hak: () => ({ O, Z, ruch, st, blad })
  };
}
