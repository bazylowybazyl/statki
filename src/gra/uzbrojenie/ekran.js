// ============================================================
// NOWA GRA — EKRAN UZBROJENIA (DOM i kanwa znaków). Po lewej magazyn doku, po prawej gniazda okrętu w klasach MAIN / SPECIAL / MISSILE /
// AUX, między nimi okręt w 3D z prawdziwymi wieżami (`scena.js`). Wzór przeciągania: ekran stacji starej gry (prośba użytkownika 2026-12-25).
//
// PRZECIĄGANIE: broń z listy albo z gniazda na kafel, na nazwę klasy (cała klasa) albo wprost na kadłub, gdzie doskakuje do najbliższego
// pasującego gniazda; „Naraz” mówi, czy bierze też bliźniacze gniazdo albo całą klasę. Dwuklik na karcie zakłada na pierwsze wolne od niej
// gniazdo. Pusta przestrzeń obraca okręt, kółko przybliża, klik w gniazdo podjeżdża do niego kamerą.
// Ekran tylko pokazuje i zmienia plan (`plan.js`), rozkazy wysyła moduł. Barwy i skala: `interfejs/arkusz.js`, kolorami Marsa.
// ============================================================
import { B, BARWA_KLASY, C, OBW } from '../interfejs/barwy.js';
import { U, ciecie, utworzSekcje } from '../interfejs/arkusz.js';
import { napis } from '../interfejs/kroj.js';
import { K, granice, naTekst, plotno, wstaw } from '../interfejs/rysik.js';
import { KLASY, klasaGrupy, nazwaBroni, sklad } from './plan.js';

const LEWY = 462, PRAWY = 464, WB = 66, TAU = Math.PI * 2, DWUKLIK_MS = 400;
const NARAZ = Object.freeze([['jedno', 'Jedno gniazdo'], ['para', 'Para burt'], ['klasa', 'Cała klasa']]);
const WIDOKI = Object.freeze([['gora', 'Z góry', -Math.PI / 2, 1.45], ['skos', 'Ze skosa', -2.12, 0.86], ['bok', 'Z boku', -Math.PI / 2, 0.1], ['spod', 'Od spodu', -2.12, -0.8]]);

const CSS = `
.uzbrojenie,.uzbrojenie *{box-sizing:border-box}.uzbrojenie{line-height:1.4}
.zb-pole{position:absolute;inset:0;cursor:grab;touch-action:none}.zb-pole.lapie{cursor:grabbing}.uzbrojenie.niesie,.uzbrojenie.niesie *{cursor:grabbing!important}
.uzbrojenie canvas.znaki{z-index:1}
.zb-czeka{position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:center;pointer-events:none;font-size:${U(20)};color:#e6cbc0;background:radial-gradient(ellipse at 50% 47%,#1d090e,#0a0406 62%);transition:opacity .4s}.zb-czeka.gotowe{opacity:0}
.zb-panel{position:absolute;top:0;bottom:0;z-index:2;background:linear-gradient(100deg,rgba(48,9,19,.95),rgba(16,5,9,.96) 70%)}
.zb-lewy{left:var(--lx);width:${U(LEWY)};clip-path:polygon(0 0,100% 0,100% calc(100% - ${U(120)}),calc(100% - ${U(36)}) 100%,0 100%)}
.zb-prawy{right:var(--lx);width:${U(PRAWY)};clip-path:polygon(${U(36)} 0,100% 0,100% 100%,0 100%,0 ${U(120)})}
.zb-tyt{position:absolute;top:${U(30)};left:${U(24)};right:${U(24)};display:flex;align-items:center;justify-content:space-between;white-space:nowrap}
.zb-zakl{display:flex;align-items:center;height:${U(48)};padding:0 ${U(28)} 0 ${U(26)};background:linear-gradient(#ff952f,#ee5c0c);color:#160408;font-size:${U(20)};${ciecie(48)}}.zb-dok{font-size:${U(18)};font-weight:600}
.zb-filtr{position:absolute;top:${U(94)};left:${U(24)};right:${U(24)};display:flex;gap:${U(16)}}.uzbrojenie .zb-filtr button{font-size:${U(16)};font-weight:600;color:#d3b3a8;padding:${U(6)} 0;border-bottom:${U(3)} solid transparent;transition:color .15s}.uzbrojenie .zb-filtr button:hover{color:#fff}.uzbrojenie .zb-filtr button[aria-pressed=true]{color:#fff;border-color:#ff7d1f}
.zb-kol,.zb-bron{display:grid;grid-template-columns:${U(112)} 1fr ${U(58)} ${U(54)} ${U(60)};align-items:center;text-align:right}
.zb-kol{position:absolute;top:${U(138)};left:${U(24)};right:${U(30)};padding-right:${U(22)};font-size:${U(14.5)};color:#d3b3a8}.zb-kol span:first-child{grid-column:1/3;text-align:left;padding-left:${U(16)}}
.zb-lista{position:absolute;top:${U(162)};bottom:${U(52)};left:${U(24)};right:${U(16)};overflow-y:auto;scrollbar-width:thin;scrollbar-color:#a02239 transparent;padding-right:${U(12)}}
.zb-gl{display:flex;align-items:center;gap:${U(10)};margin:${U(12)} 0 ${U(6)};font-size:${U(15)};color:#e6cbc0}.zb-gl:first-child{margin-top:${U(4)}}.zb-gl .kroj{color:var(--c)}
.zb-bron{position:relative;height:${U(WB)};margin-bottom:${U(4)};padding-right:${U(22)};background:linear-gradient(#4a0d1a,#2b0810);${ciecie(WB)};cursor:grab;font-size:${U(18)};font-weight:600;touch-action:none;transition:filter .15s}
.zb-bron::before{content:"";position:absolute;left:0;top:0;bottom:0;width:${U(5 + WB * K)};background:var(--c);clip-path:polygon(${U(WB * K)} 0,100% 0,${U(5)} 100%,0 100%)}
.zb-bron:hover{filter:brightness(1.4)}.zb-bron.wzieta{filter:brightness(.55)}.zb-bron .ik{width:${U(112)};height:${U(63)};pointer-events:none}.zb-bron .nz{text-align:left;line-height:1.12;min-width:0;padding-left:${U(4)}}.zb-bron .nz b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis}.zb-bron .nz small{font-size:${U(15)};font-weight:400;color:#ffb55e}.zb-bron .nz i{font-style:normal;font-size:${U(13)};font-weight:700;border:${U(1.4)} solid #a86a72;padding:0 ${U(5)};margin-right:${U(6)};color:#f0cabc}
.zb-stopka{position:absolute;left:${U(24)};right:${U(40)};bottom:${U(20)};font-size:${U(15.5)};color:#e6cbc0;white-space:nowrap}
.zb-okret{position:absolute;top:${U(34)};left:${U(40)};right:${U(24)};display:flex;align-items:baseline;justify-content:space-between;white-space:nowrap}.zb-okret .kroj{font-size:${U(25)}}.zb-okret span{font-size:${U(16)};color:#e6cbc0}
.zb-klasy{position:absolute;top:${U(80)};left:${U(24)};right:${U(24)}}
.zb-klasa{position:relative;padding:${U(6)} 0 ${U(9)} ${U(14)};transition:background .15s}.zb-klasa::before{content:"";position:absolute;left:0;top:${U(8)};bottom:${U(9)};width:${U(4)};background:var(--c)}.zb-klasa.cel{background:rgba(255,125,31,.16)}.zb-klasa.nie{opacity:.34}
.zb-klasa h3{margin:0 0 ${U(6)};display:flex;align-items:baseline;gap:${U(10)};font-weight:400;font-size:${U(15.5)};line-height:1;color:#e6cbc0;white-space:nowrap}.zb-klasa h3 .kroj{font-size:${U(18)};color:#fff}.zb-klasa h3 em{margin-left:auto;font-style:normal;font-weight:600;color:var(--c);overflow:hidden;text-overflow:ellipsis}.zb-klasa h3 kbd{font:inherit;font-weight:700;color:#160408;background:#f0dcd2;padding:${U(2)} ${U(7)}}
.zb-kafle{display:grid;grid-template-columns:repeat(5,1fr);gap:${U(4)}}.zb-klasa.duze .zb-kafle{grid-template-columns:repeat(3,1fr)}.zb-klasa.geste .zb-kafle{grid-template-columns:repeat(7,1fr)}
.zb-kafel{position:relative;height:${U(47)};background:#1b070c;box-shadow:inset 0 0 0 ${U(1.4)} #5d1a28;cursor:grab;touch-action:none;transition:box-shadow .12s,background .12s}.zb-klasa.duze .zb-kafel{height:${U(64)}}.zb-klasa.geste .zb-kafel{height:${U(38)}}
.zb-kafel .ik{position:absolute;inset:${U(1)} 0;margin:auto;height:calc(100% - ${U(2)});max-width:100%;object-fit:contain;pointer-events:none}.zb-kafel u{position:absolute;left:${U(4)};top:${U(3)};font-size:${U(12.5)};line-height:1;text-decoration:none;color:#c9aea4;pointer-events:none}.zb-kafel s{position:absolute;right:${U(3)};bottom:${U(3)};font-size:${U(12.5)};line-height:1;text-decoration:none;color:#c9aea4;pointer-events:none}
.zb-kafel .x{display:none;position:absolute;right:0;top:0;width:${U(19)};height:${U(19)};background:#0a0305;color:#fff;font-size:${U(15)};line-height:${U(18)};text-align:center;cursor:pointer}.zb-kafel:hover .x{display:block}.zb-kafel .x:hover{background:#ff7d1f;color:#160408}
.zb-kafel.zniszczone{cursor:default;background:repeating-linear-gradient(106.7deg,#1b070c 0 ${U(6)},#0e0407 ${U(6)} ${U(12)})}.zb-kafel.zniszczone .ik{filter:grayscale(1) brightness(.45)}
.zb-kafel:hover,.zb-kafel.nad{box-shadow:inset 0 0 0 ${U(2)} #ff7d1f;background:#3a0d17}.zb-kafel.nowa{background:#4d1d0a;box-shadow:inset 0 0 0 ${U(2)} #ffb55e}.zb-kafel.mozna{box-shadow:inset 0 0 0 ${U(1.8)} var(--c);background:#2c1016}.zb-kafel.upusc{background:#ff7d1f;box-shadow:inset 0 0 0 ${U(2)} #fff}
.zb-bil{position:absolute;left:${U(24)};right:${U(24)};bottom:${U(196)};display:grid;gap:${U(5)};font-size:${U(16.5)}}.zb-bil div{display:grid;grid-template-columns:1fr auto ${U(26)} ${U(118)};align-items:baseline;white-space:nowrap}.zb-bil span{color:#e6cbc0}.zb-bil b{font-weight:600;font-size:${U(18)}}.zb-bil i{font-style:normal;text-align:center;color:#a86a72}.zb-bil .ro{font-size:${U(15)};margin-left:${U(6)}}.zb-bil .lep,.zb-dymek .lep{color:#ffe0b8}.zb-bil .gor,.zb-dymek .gor{color:#ff8a33}
.uzbrojenie .wielki{position:absolute;left:${U(8)};right:${U(16)};width:auto;bottom:${U(66)};height:${U(112)};${ciecie(112)}}
.uzbrojenie .wielki .g1,.uzbrojenie .wielki .g2{position:absolute;display:flex;align-items:center;justify-content:space-between;white-space:nowrap}.uzbrojenie .wielki .g1{left:${U(50)};right:${U(34)};top:${U(24)}}.uzbrojenie .wielki .g2{left:${U(34)};right:${U(42)};bottom:${U(18)};font-size:${U(17)};font-weight:600}.uzbrojenie .wielki .n{font-size:${U(33)}}
.zb-dol{position:absolute;left:${U(24)};right:${U(24)};bottom:${U(22)};display:flex;justify-content:space-between;font-size:${U(16)};font-weight:600;white-space:nowrap}.uzbrojenie .zb-dol button{color:#ffd9bd}.uzbrojenie .zb-dol button:hover{color:#fff}.uzbrojenie .zb-dol button[disabled]{color:#7d5a54;cursor:default}.zb-dol .kl{display:inline-block;height:${U(26)};line-height:${U(27)};padding:0 ${U(9)};margin-right:${U(7)};background:#5a0d1c;color:#ffb55e;${ciecie(26)}}
.zb-srodek{position:absolute;z-index:2;bottom:${U(26)};left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:${U(30)};font-size:${U(16)};font-weight:600;white-space:nowrap}.zb-srodek div{display:flex;align-items:center}.zb-srodek p{margin:0 ${U(14)} 0 0;color:#e6cbc0;text-shadow:0 0 ${U(4)} #060204,0 0 ${U(4)} #060204,0 0 ${U(2)} #060204}
.zb-duch{position:absolute;left:0;top:0;z-index:5;width:${U(176)};height:${U(99)};margin:${U(-58)} 0 0 ${U(-88)};pointer-events:none;filter:drop-shadow(0 ${U(8)} ${U(8)} rgba(4,1,2,.9));transition:opacity .1s;opacity:0}.zb-duch .ik{width:100%;height:100%}
.zb-dymek{position:absolute;left:0;top:0;z-index:6;pointer-events:none;opacity:0;transition:opacity .1s;background:rgba(12,4,7,.94);padding:${U(9)} ${U(20)} ${U(10)} ${U(16)};border-left:${U(4)} solid #ff7d1f;font-size:${U(16)};line-height:1.32;white-space:nowrap}.zb-dymek b{display:block;font-size:${U(18)};font-weight:600;color:#fff}.zb-dymek em{font-style:normal;color:#ffb55e}
`;

/** Pobór mocy broni; działo balistyczne nie bierze nic. */
const megawaty = (v) => (v > 0 ? `${Math.max(1, Math.round(v))} MW` : '—');
const liczba = (v) => naTekst(v, v % 1 ? 1 : 0), gniazd = (n) => `${n} ${n === 1 ? 'gniazdo' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'gniazda' : 'gniazd'}`;
const czas = (t) => { const s = Math.round(t); return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`; };
const roznica = (a, b, odwr) => { const d = Math.round((b - a) * 10) / 10; return d ? `<span class="ro ${(odwr ? d < 0 : d > 0) ? 'lep' : 'gor'}">${d > 0 ? '+' : '−'}${liczba(Math.abs(d))}</span>` : ''; };
/** Napisy krojem gry powstają raz: podmiana HTML porównuje tekst, a każdy nowy napis ma własny numer. */
const NAPIS = Object.freeze(Object.fromEntries([...KLASY.map((k) => k.nazwa), 'MAGAZYN', 'ZAMONTUJ'].map((n) => [n, napis(n)])));

export class EkranUzbrojenia {
  /** haki: { montuj(), wroc() }. */
  constructor(haki) {
    this.haki = haki; this.ikony = new Map(); this.st = { klasa: 'wszystko', nad: -1, blask: new Float32Array(0) }; this.ruch = null; this.klik = { id: '', t: 0 }; this.t = 0; this.czysta = true; this.Z = this.O = null;
    const S = this.sekcja = utworzSekcje('uzbrojenie', CSS, () => this._uloz()), el = this.el = S.el; this.E = S.ekran;
    el.innerHTML = `<div class="zb-pole"></div><canvas class="znaki"></canvas><div class="zb-czeka"></div>
      <div class="zb-panel zb-lewy"><div class="zb-tyt"><div class="zb-zakl">${NAPIS.MAGAZYN}</div><div class="zb-dok"></div></div><div class="zb-filtr"></div>
        <div class="zb-kol"><span>Broń</span><span>Zasięg</span><span>Siła</span><span>Moc</span></div><div class="zb-lista"></div><div class="zb-stopka"></div></div>
      <div class="zb-panel zb-prawy"><div class="zb-okret"></div><div class="zb-klasy"></div><div class="zb-bil"></div><button class="wielki" data-a="montuj"></button>
        <div class="zb-dol"><button data-a="cofnij">Cofnij ruch</button><button data-a="odnowa">Jak było</button><button data-a="wroc"><span class="kl">Esc</span>Wróć</button></div></div>
      <div class="zb-srodek"><div><p>Naraz</p>${NARAZ.map(([id, n]) => `<button class="segm" data-naraz="${id}">${n}</button>`).join('')}</div><div><p>Widok</p>${WIDOKI.map(([id, n]) => `<button class="segm" data-widok="${id}">${n}</button>`).join('')}</div></div>
      <div class="zb-duch"></div><div class="zb-dymek"></div>`;
    for (const b of el.querySelectorAll('button')) { b.type = 'button'; b.tabIndex = -1; }
    const $ = (s) => el.querySelector(s); Object.assign(this, { pole: $('.zb-pole'), kanwa: $('canvas.znaki'), czeka: $('.zb-czeka'), duch: $('.zb-duch'), dymek: $('.zb-dymek'), lista: $('.zb-lista'), klasy: $('.zb-klasy'), guzik: $('.wielki') });
    el.addEventListener('pointerdown', (e) => this._wcisniety(e)); el.addEventListener('pointermove', (e) => this._rusza(e)); el.addEventListener('pointerup', (e) => { if (this.ruch) this._puszcza(e); }); el.addEventListener('pointercancel', () => this._porzuc());
    this.pole.addEventListener('wheel', (e) => { e.preventDefault(); if (this._3d) this.O.kolko(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false }); el.addEventListener('click', (e) => this._kliknieto(e));
  }

  /** plan — `PlanUzbrojenia`, scena — `ScenaZbrojowni` albo null (same panele), o: { nazwa, klasa, dlugosc, dok, naprawa() } okrętu i doku. */
  pokaz(plan, scena, o) {
    this.Z = plan; this.O = scena; this.o = o; this.st.nad = -1; this.st.blask = new Float32Array(plan.F.length); this.czeka.classList.remove('gotowe'); this.czeka.textContent = 'Wczytuję okręt';
    wstaw(this.el.querySelector('.zb-okret'), `${napis(o.nazwa.toUpperCase())}<span>${o.klasa}, ${naTekst(o.dlugosc)} m</span>`); this.el.querySelector('.zb-dok').textContent = o.dok;
    this.sekcja.pokaz(true); scena?.najazd(); this.odswiez();
  }
  ukryj() { this._porzuc(); this.sekcja.pokaz(false); }
  /** Okręt 3D gotowy do rysowania albo powód, dla którego go nie będzie (panele działają dalej). */
  gotowy(blad = '') { if (blad) this.czeka.textContent = blad; else this.czeka.classList.add('gotowe'); }
  get _3d() { return !!this.O?.gotowa; }

  /** Ikona broni (adres obrazka) wchodzi na miejsca, które na nią czekają. */
  ustawIkone(id, adres) { this.ikony.set(id, adres); for (const e of this.el.querySelectorAll(`[data-ik="${id}"]`)) { e.src = adres; e.style.visibility = ''; } }
  _obrazek(id) { const a = this.ikony.get(id); return `<img class="ik" alt="" draggable="false" data-ik="${id}"${a ? ` src="${a}"` : ' style="visibility:hidden"'}>`; }
  _nr(i) { return this.Z.gniazda(this.Z.F[i].grupa).indexOf(i) + 1; }
  _nazwa(i) { return `${klasaGrupy(this.Z.F[i].grupa).nazwa} ${this._nr(i)}`; }

  /** Okręt stoi w środku wolnego miejsca między panelami; na bardzo szerokim ekranie panele odsuwają się od brzegów. */
  _uloz() { const E = this.E, s = E.s, lx = Math.max(0, E.x0 - 230 * s), a = lx + LEWY * s, b = E.W - lx - PRAWY * s; this.el.style.setProperty('--lx', `${lx}px`); this.O?.kadr(E.W, E.H, (a + b) / 2 / E.W, 0.475, (b - a) / E.W); this.czysta = false; }

  /** Panele z planu: po każdej zmianie. */
  odswiez() {
    const Z = this.Z, st = this.st, el = this.el, mam = KLASY.filter((k) => Z.gniazda(k.grupa).length), n = Z.zmiany.length, zn = Z.zniszczone, naprawa = this.o.naprawa();
    wstaw(el.querySelector('.zb-filtr'), [['wszystko', 'Wszystko'], ...mam.map((k) => [k.id, k.nazwa])].map(([id, t]) => `<button type="button" tabindex="-1" data-klasa="${id}" aria-pressed="${id === st.klasa}">${t}</button>`).join(''));
    for (const b of el.querySelectorAll('[data-naraz]')) b.setAttribute('aria-pressed', String(b.dataset.naraz === Z.naraz));
    wstaw(this.lista, Z.magazyn(st.klasa).map(({ klasa: k, bronie }) => `<div class="zb-gl" style="--c:${BARWA_KLASY[k.id]}">${NAPIS[k.nazwa]}<span>${k.opis}</span></div>${bronie.map((b) => `<div class="zb-bron" data-bron="${b.id}" style="--c:${BARWA_KLASY[k.id]}">${this._obrazek(b.id)}<div class="nz"><b>${b.nazwa}</b><small><i title="Rozmiar">${b.rozmiar}</i>${naTekst(b.cena)} kr</small></div><span>${liczba(b.zasieg)} km</span><span>${naTekst(b.sila)}</span><span>${megawaty(b.moc)}</span></div>`).join('')}`).join(''));
    el.querySelector('.zb-stopka').textContent = zn ? `${gniazd(zn)} do naprawy, bez wymiany broni.` : 'Przeciągnij na okręt albo na gniazdo.';
    wstaw(this.klasy, mam.map((k) => {
      const G = Z.gniazda(k.grupa);
      return `<div class="zb-klasa${G.length < 4 ? ' duze' : G.length > 10 ? ' geste' : ''}" data-klasa-g="${k.grupa}" style="--c:${BARWA_KLASY[k.id]}"><h3>${NAPIS[k.nazwa]}${k.klawisz ? `<kbd>${k.klawisz}</kbd>` : ''}<span>${k.opis}</span><em>${sklad(G.map((i) => Z.plan[i]), 2)}</em></h3><div class="zb-kafle">${G.map((i, m) => { const nowa = Z.plan[i] !== Z.teraz[i]; return `<div class="zb-kafel${nowa ? ' nowa' : ''}${Z.zywe(i) ? '' : ' zniszczone'}" data-gn="${i}">${this._obrazek(Z.plan[i])}<u>${m + 1}</u>${Z.F[i].gora < 0 ? '<s>dno</s>' : ''}${nowa ? '<span class="x" data-zdejmij title="Cofnij zmianę">×</span>' : ''}</div>`; }).join('')}</div></div>`;
    }).join(''));
    // `sufit` — więcej nie udźwignie reaktor: broń strzela wtedy z zapasu akumulatora, a potem czeka
    const a = Z.bilans(Z.teraz), b = Z.bilans(Z.plan), R = Math.round(Z.reaktor), kl = (v, sufit) => (v > sufit ? ' class="gor"' : '');
    const w = (t, x, y, j, od, sufit = Infinity) => `<div><span>${t}</span><b${kl(x, sufit)}>${liczba(x)}${j}</b><i>${x === y ? '' : '→'}</i><b${kl(y, sufit)}>${x === y ? '' : `${liczba(y)}${j}${roznica(x, y, od)}`}</b></div>`;
    wstaw(el.querySelector('.zb-bil'), w('Siła ognia na sekundę', a.sila, b.sila, '') + w(`Pobór mocy, reaktor ${R} MW`, Math.round(a.moc), Math.round(b.moc), ' MW', true, R) + w('Najdalszy strzał', a.zasieg, b.zasieg, ' km'));
    this.guzik.disabled = !n || naprawa; wstaw(this.guzik, `<span class="g1"><span class="n">${NAPIS.ZAMONTUJ}</span><span class="k">Enter</span></span><span class="g2"><span>${!n ? 'Bez zmian' : naprawa ? 'Po naprawie' : gniazd(n)}</span><span>${n ? `${naTekst(Z.koszt)} kr, ${czas(Z.czas)}` : ''}</span></span>`);
    el.querySelector('[data-a=cofnij]').disabled = !Z.dawne.length; el.querySelector('[data-a=odnowa]').disabled = !n;
  }
  /** Okręt pokazuje plan: nowa broń opada na gniazdo zaraz po upuszczeniu, a gniazda `nowe` błyskają. */
  naOkret(nowe = []) { this.O?.F && this.Z.plan.forEach((b, i) => this.O.ustaw(i, b)); for (const i of nowe) this.st.blask[i] = 1; this.odswiez(); }

  // ------------------------------------------------------------------------------------------- mysz
  /** Gniazdo pod kursorem dla niesionej broni: { i, gdzie: 'kafel' | 'klasa' | 'okret' } albo null. */
  _szukaj(e) {
    const Z = this.Z, id = this.ruch.id, el = document.elementFromPoint(e.clientX, e.clientY), kaf = el?.closest('[data-gn]'), kl = el?.closest('[data-klasa-g]');
    if (kaf) { const i = +kaf.dataset.gn; return Z.pasuje(i, id) ? { i, gdzie: 'kafel' } : null; } if (kl) { const i = Z.gniazda(+kl.dataset.klasaG).find((q) => Z.pasuje(q, id)); return i === undefined ? null : { i, gdzie: 'klasa' }; }
    if (el?.closest('.zb-panel') || !this._3d) return null;
    const R = this.O.rzuty, s = this.E.s; let naj = -1, d = 42 * s; Z.F.forEach((f, i) => { if (R.przod[i] < -0.08 || !Z.pasuje(i, id)) return; const x = R.x[i] - e.clientX, y = R.y[i] - e.clientY, k = Math.sqrt(x * x + y * y) - R.r[i]; if (k < d) { d = k; naj = i; } }); return naj < 0 ? null : { i: naj, gdzie: 'okret' };
  }
  /** Gniazdo na okręcie pod kursorem albo −1. */
  _podKursorem(e) { const R = this.O.rzuty, zapas = 7 * this.E.u; let naj = -1, d = 1e9; for (let i = 0; i < R.x.length; i++) { if (R.przod[i] < 0) continue; const x = R.x[i] - e.clientX, y = R.y[i] - e.clientY, k = Math.sqrt(x * x + y * y); if (k < R.r[i] + zapas && k < d) { d = k; naj = i; } } return naj; }

  _wcisniety(e) {
    const Z = this.Z, b = e.target.closest('.zb-bron'), k = e.target.closest('.zb-kafel'), prawy = e.button === 2; if (this.ruch || (e.button !== 0 && !prawy) || e.target.closest('[data-zdejmij],button')) return;
    const bron = (id, zGniazda) => ({ rodzaj: 'bron', id, zGniazda, x: e.clientX, y: e.clientY, szedl: false, cel: null, objete: new Set() }), naKadlubie = e.target === this.pole && this._3d;
    const nad = naKadlubie ? this._podKursorem(e) : -1;      // z miejsca kliknięcia: kamera mogła odjechać spod nieruchomej myszy
    if (b && !prawy) this.ruch = bron(b.dataset.bron, -1); else if (k && !prawy) { const i = +k.dataset.gn; if (Z.zywe(i)) this.ruch = bron(Z.plan[i], i); } else if (naKadlubie) { if (!prawy && nad >= 0 && Z.zywe(nad)) this.ruch = bron(Z.plan[nad], nad); else { this.ruch = { rodzaj: 'kamera', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, szedl: false, nad }; this.pole.classList.add('lapie'); } }
    if (this.ruch) { try { this.el.setPointerCapture(e.pointerId); } catch { /* zdarzenie z narzędzia, bez wskaźnika */ } e.preventDefault(); }
  }
  _rusza(e) {
    const Z = this.Z, r = this.ruch; if (!Z) return; if (r?.rodzaj === 'bron') { this._niesie(e); return; }
    if (r) { const dx = e.clientX - r.x, dy = e.clientY - r.y; this.O.obroc(dx, dy); if ((e.clientX - r.x0) ** 2 + (e.clientY - r.y0) ** 2 > 9) r.szedl = true; r.x = e.clientX; r.y = e.clientY; return; }
    const kaf = e.target.closest('[data-gn]'), i = kaf ? +kaf.dataset.gn : e.target === this.pole && this._3d ? this._podKursorem(e) : -1;
    if (i !== this.st.nad) { this.st.nad = i; for (const k of this.klasy.querySelectorAll('.zb-kafel')) k.classList.toggle('nad', +k.dataset.gn === i); }
    if (i < 0) { this.dymek.style.opacity = 0; return; } const q = Z.karta(Z.plan[i]); this._opisz(e, `<b>${this._nazwa(i)}${Z.F[i].gora < 0 ? ', dno' : ''}</b><em>${q.nazwa}</em><br>${Z.zywe(i) ? `zasięg ${liczba(q.zasieg)} km, siła ${naTekst(q.sila)}${q.moc ? `, pobór ${megawaty(q.moc)}` : ''}` : 'gniazdo zniszczone, najpierw naprawa'}`);
  }
  _niesie(e) {
    const Z = this.Z, O = this._3d ? this.O : null, r = this.ruch, zG = r.zGniazda >= 0; if (!r.szedl) { if ((e.clientX - r.x) ** 2 + (e.clientY - r.y) ** 2 < 25) return; r.szedl = true; this.el.classList.add('niesie'); wstaw(this.duch, this._obrazek(r.id)); if (!zG) this.lista.querySelector(`[data-bron="${r.id}"]`)?.classList.add('wzieta'); }
    const cel = r.cel = this._szukaj(e), g = cel && Z.F[cel.i].grupa; r.objete = new Set(!cel ? [] : zG ? [cel.i] : cel.gdzie === 'klasa' ? Z.gniazda(g).filter((j) => Z.pasuje(j, r.id)) : [cel.i, ...Z.objete(cel.i, r.id)]);
    O?.podglad(cel ? cel.i : -1, r.id); this.duch.style.opacity = cel?.gdzie === 'okret' && Z.F[cel.i].rodzinaObrazu ? 0 : 1; this.duch.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    if (O && cel && cel.gdzie !== 'okret' && cel.i !== r.obejrzane && O.rzuty.przod[cel.i] < -0.08) { r.obejrzane = cel.i; O.odwroc(Z.F[cel.i].gora < 0); }   // gniazdo z drugiej strony kadłuba: okręt sam się odwraca
    for (const k of this.klasy.querySelectorAll('.zb-kafel')) { const i = +k.dataset.gn; k.classList.toggle('mozna', Z.pasuje(i, r.id)); k.classList.toggle('upusc', r.objete.has(i)); } for (const k of this.klasy.children) { const q = +k.dataset.klasaG; k.classList.toggle('nie', !Z.gniazda(q).some((i) => Z.pasuje(i, r.id))); k.classList.toggle('cel', cel?.gdzie === 'klasa' && q === g); }
    if (cel) {
      const a = Z.plan[cel.i], w = Z.karta(a), q = Z.karta(r.id), n = r.objete.size, cala = !zG && (cel.gdzie === 'klasa' || Z.naraz === 'klasa');
      this._opisz(e, `<b>${cala ? `${klasaGrupy(g).nazwa}, ${gniazd(n)}` : this._nazwa(cel.i) + (n > 1 ? ` i ${this._nr([...r.objete][1])}` : '')}</b>${a === r.id ? '' : `${w.nazwa} → `}<em>${q.nazwa}</em>${a === r.id ? '' : `<br>zasięg ${liczba(q.zasieg)} km ${roznica(w.zasieg, q.zasieg)}, siła ${naTekst(q.sila)} ${roznica(w.sila, q.sila)}${q.moc || w.moc ? `, pobór ${megawaty(q.moc)} ${roznica(Math.round(w.moc), Math.round(q.moc), true)}` : ''}`}`);
    } else if (zG && document.elementFromPoint(e.clientX, e.clientY)?.closest('.zb-lewy')) this._opisz(e, Z.plan[r.zGniazda] === Z.teraz[r.zGniazda] ? '<b>Gniazdo nie może zostać puste</b>przeciągnij na nie inną broń' : `<b>Cofnij zmianę</b>wraca <em>${nazwaBroni(Z.teraz[r.zGniazda])}</em>`); else this.dymek.style.opacity = 0;
  }
  _puszcza(e) {
    const Z = this.Z, r = this.ruch; this._porzuc(); if (r.rodzaj === 'kamera') { if (!r.szedl && r.nad >= 0) this.O.doGniazda(r.nad); return; }
    if (!r.szedl) {
      if (r.zGniazda >= 0) { if (this._3d) this.O.doGniazda(r.zGniazda); return; }
      if (this.klik.id === r.id && e.timeStamp - this.klik.t < DWUKLIK_MS) { this.klik.id = ''; const i = Z.pierwsze(r.id); if (i >= 0) this.naOkret(Z.zaloz(i, r.id)); } else { this.klik.id = r.id; this.klik.t = e.timeStamp; }
      return;
    }
    if (r.zGniazda < 0) { if (r.cel) this.naOkret(Z.zaloz(r.cel.i, r.id, r.cel.gdzie === 'klasa' ? 'klasa' : Z.naraz)); return; }
    if (r.cel) { if (Z.przeloz(r.zGniazda, r.cel.i)) this.naOkret([r.zGniazda, r.cel.i]); } else if (!document.elementFromPoint(e.clientX, e.clientY)?.closest('.zb-prawy') && Z.zdejmij(r.zGniazda)) this.naOkret();
  }
  /** Koniec ruchu myszy: podgląd, duch i podświetlenia znikają. */
  _porzuc() {
    if (!this.ruch) return; this.ruch = null; if (this.O?.pod) this.O.podglad(-1); this.el.classList.remove('niesie'); this.pole.classList.remove('lapie'); this.duch.style.opacity = this.dymek.style.opacity = 0;
    for (const k of this.el.querySelectorAll('.mozna,.upusc,.nie,.cel,.wzieta')) k.classList.remove('mozna', 'upusc', 'nie', 'cel', 'wzieta');
  }
  _opisz(e, html) { const D = this.dymek, E = this.E, s = E.s; wstaw(D, html); D.style.opacity = 1; D.style.transform = `translate(${granice(e.clientX + 34 * s, 8, E.W - D.offsetWidth - 8)}px,${granice(e.clientY + 30 * s, 8, E.H - D.offsetHeight - 8)}px)`; }
  _kliknieto(e) {
    const Z = this.Z, x = e.target.closest('[data-zdejmij]'); if (x) { if (Z.zdejmij(+x.parentNode.dataset.gn)) this.naOkret(); return; } const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.klasa) { this.st.klasa = d.klasa; this.odswiez(); this.lista.scrollTop = 0; } else if (d.naraz) { Z.naraz = d.naraz; this.odswiez(); } else if (d.widok) { if (this._3d) { const w = WIDOKI.find((q) => q[0] === d.widok); this.O.widok(w[2], w[3]); } }
    else if (d.a === 'montuj') this.haki.montuj(); else if (d.a === 'wroc') this.haki.wroc(); else if (d.a === 'cofnij' ? Z.cofnij() : Z.odNowa()) this.naOkret();
  }

  // ------------------------------------------------------------------------------------------- klatka
  /** Po rysunku sceny: obręcze i znaki gniazd w rzucie tej samej klatki. */
  klatka(dt) {
    if (!this._3d) return; const Z = this.Z, O = this.O, st = this.st, r = this.ruch, nies = r?.rodzaj === 'bron' && r.szedl; this.g = null; this.t += dt;
    for (let i = 0; i < Z.F.length; i++) {
      const nowa = Z.plan[i] !== Z.teraz[i], nad = st.nad === i, zywe = Z.zywe(i), tyl = O.rzuty.przod[i] < 0; O.stanObreczy(i, nies ? 'ukryta' : nad || nowa ? 'wybrane' : 'spokoj');
      if (st.blask[i] > 0) { st.blask[i] = Math.max(0, st.blask[i] - dt / 0.6); this._blask(this._plotno(), i); }
      // przy niesionej broni świecą tylko gniazda, na których da się ją upuścić; te po drugiej stronie kadłuba kreską przerywaną
      if (nies ? Z.pasuje(i, r.id) : (tyl || !zywe) && (nad || nowa)) this._kolo(this._plotno(), i, nies, nies && r.objete.has(i), tyl || !zywe, nad);
    }
    if (this.g) this.czysta = false; else if (!this.czysta) { this._plotno(); this.czysta = true; }
  }
  /** Kanwa znaków, czyszczona raz na klatkę przy pierwszym rysunku; pustej nikt nie rusza. */
  _plotno() { return this.g ??= plotno(this.kanwa, this.E.W, this.E.H, this.E.dpr); }
  _kolo(g, i, nies, cel, przerywana, nad) {
    const s = this.E.s, L = this.O.obrecz(i, !nies ? 1.4 : cel ? 1.62 : 1.42 + 0.08 * Math.sin(this.t * 5 + i)), w = (cel ? 3.4 : 2.4) * s; g.globalAlpha = przerywana ? (cel || nad ? 0.75 : 0.16) : 1; if (przerywana) g.setLineDash([5 * s, 4 * s]);
    g.beginPath(); for (let j = 0; j < L.length; j += 2) if (j) g.lineTo(L[j], L[j + 1]); else g.moveTo(L[0], L[1]); g.closePath(); if (cel) { g.fillStyle = C('rgba(255,125,31,.26)'); g.fill(); }
    g.lineWidth = w + 2.6 * s; g.strokeStyle = OBW; g.stroke(); g.lineWidth = w; g.strokeStyle = nies && !cel ? BARWA_KLASY[klasaGrupy(this.Z.F[i].grupa).id] : B.zar; g.stroke(); if (przerywana) g.setLineDash([]); g.globalAlpha = 1;
  }
  _blask(g, i) { const s = this.E.s, R = this.O.rzuty, b = this.st.blask[i]; g.globalAlpha = b; g.beginPath(); g.arc(R.x[i], R.y[i], Math.max(14 * s, R.r[i]) + 46 * s * (1 - b), 0, TAU); g.lineWidth = 3 * s; g.strokeStyle = B.plomien; g.stroke(); g.globalAlpha = 1; }
}
