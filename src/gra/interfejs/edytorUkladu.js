// ============================================================
// NOWA GRA — MAKIETA UKŁADU INTERFEJSU (Pauza → Opcje → „Układ interfejsu”). Prośba użytkownika 2026-12-27: „zrób możliwość resizowania ui
// w opcjach. Wyświetl po kliknięciu makietę i pozwól graczowi przenosić poszczególne elementy oraz zmieniać ich rozmiar”.
//
// Makieta ma skalę 1:1: pod ramkami leży prawdziwy pas walki tego okrętu, a rzeczy, których teraz nie ma na ekranie (namierzony okręt, szybka kolej,
// przyrządy przy planecie, znaki w świecie), stoją narysowane. Każda zmiana działa od razu, „Zapisz” ją zachowuje, a Esc i „Anuluj” cofają wszystko.
// MYSZ: przeciągnięcie przenosi, róg ramki i kółko zmieniają rozmiar. Brzegi przyciągają się do krawędzi i środka ekranu, do sąsiadów
// i do miejsca z projektu. Panel kolei widać tylko w ringu, a przyrządy przy planecie, i oba stoją w tym samym rogu, więc makieta pokazuje je
// osobno (`WIDOKI`). Liczby i zapis: `ukladGracza.js` (czysty).
// ============================================================
import { adresSylwetki } from '../wezwania/sylwetki.js';
import { U as J, utworzSekcje } from './arkusz.js';
import { B, C } from './barwy.js';
import { BARWA_KOLA, kursorPelny } from './celownik.js';
import { otworzEkran, zamknijEkran } from './ekran.js';
import { napis } from './kroj.js';
import { godlo, kroj, luk, odcinek, plotno, skos, tekst } from './rysik.js';
import { CALOSC, ELEMENTY, IDY, ROZMIAR, ZNAKI, przyciagnij } from './ukladGracza.js';

/** Nazwa ekranu makiety (`ekran.js`). */
export const MAKIETA = 'uklad';
/** Co makieta pokazuje poza pasem walki: [id, nazwa na guziku, panel, który jest tylko tam]. */
const WIDOKI = Object.freeze([['walka', 'Walka', ''], ['ring', 'W ringu', 'kolej'], ['planeta', 'Przy planecie', 'przyrzady']]);
/** [px] z tej odległości brzeg doskakuje do linii; [ułamek] tak blisko pełnego rozmiaru róg zatrzymuje się na 100%. */
const DOSKOK = 9, PELNY = 0.03;
const PCT = (v) => `${Math.round(v * 100)}%`;

const css = `
.ekr.uklad{z-index:36;cursor:default;font-size:${J(17)}}
.uklad .ram{position:absolute;box-sizing:border-box;cursor:move;touch-action:none;outline:1px solid rgba(255,240,230,.42);outline-offset:-1px}
.uklad .ram:hover{outline:2px solid #ffb55e;outline-offset:-2px;background:rgba(255,125,31,.07)}
.uklad .ram.wybrana{outline:2px solid #ff7d1f;outline-offset:-2px;background:rgba(255,125,31,.1)}
.uklad .ram[hidden]{display:none}
.uklad .ram b{position:absolute;display:none;left:0;bottom:100%;font-size:${J(16)};line-height:${J(22)};padding:0 ${J(8)};font-weight:600;white-space:nowrap;background:rgba(10,3,5,.86);color:#fff0e6;pointer-events:none}
.uklad .ram.ugory b{bottom:auto;top:0}
.uklad .ram[data-id=cel] b,.uklad .ram[data-id=kolej] b,.uklad .ram[data-id=przyrzady] b{display:block}
.uklad .ram:hover b,.uklad .ram.wybrana b{display:block;background:#ff7d1f;color:#160408}
.uklad .ram i{position:absolute;width:${J(22)};height:${J(22)};touch-action:none}
.uklad .ram i::before{content:"";position:absolute;width:${J(7)};height:${J(7)};background:#fff0e6;box-shadow:0 0 0 ${J(1.5)} rgba(10,3,5,.9)}
.uklad .ram:hover i::before,.uklad .ram.wybrana i::before{width:${J(13)};height:${J(13)};background:#ff7d1f}
.uklad i[data-rog="1"]::before,.uklad i[data-rog="3"]::before{right:0}.uklad i[data-rog="2"]::before,.uklad i[data-rog="3"]::before{bottom:0}
.uklad i[data-rog="0"]{left:0;top:0;cursor:nwse-resize}.uklad i[data-rog="1"]{right:0;top:0;cursor:nesw-resize}.uklad i[data-rog="2"]{left:0;bottom:0;cursor:nesw-resize}.uklad i[data-rog="3"]{right:0;bottom:0;cursor:nwse-resize}
.uklad .linia{position:absolute;background:#ff7d1f;pointer-events:none}.uklad .linia.pion{top:0;bottom:0;width:1px}.uklad .linia.poziom{left:0;right:0;height:1px}
.uklad .panel{position:absolute;left:50%;top:44%;width:${J(500)};transform:translate(-50%,-50%);z-index:999;box-sizing:border-box;padding:${J(22)} ${J(28)} ${J(26)};background:rgba(16,5,9,.95);cursor:move;touch-action:none}
.uklad .panel h2{margin:0 0 ${J(10)};font-size:${J(27)};line-height:1}
.uklad .panel p{margin:0 0 ${J(16)};line-height:1.35;color:#e6cbc0}
.uklad .widoki{display:flex;margin:0 0 ${J(14)} ${J(6)};cursor:default}
.uklad .miara{display:grid;grid-template-columns:${J(152)} 1fr ${J(54)};align-items:center;gap:0 ${J(12)};height:${J(36)};cursor:default}
.uklad .miara span:last-child{text-align:right;font-variant-numeric:tabular-nums}
.uklad .jeden{margin-top:${J(12)};padding-top:${J(12)};border-top:1px solid rgba(255,240,230,.2);min-height:${J(82)}}
.uklad .jeden .miara span:first-child{color:#ffb55e;font-weight:600}
.uklad .jeden .pusto{color:#c9aea4;line-height:${J(36)}}
.uklad input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:${J(26)};margin:0;background:none;cursor:pointer}
.uklad input[type=range]::-webkit-slider-runnable-track{height:${J(6)};background:#5a0f20}
.uklad input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:${J(14)};height:${J(26)};margin-top:${J(-10)};background:#ff7d1f}
.uklad .panel .cofnij{color:#ffb55e;height:${J(32)}}.uklad .panel .cofnij:hover{color:#fff0e6}.uklad .panel .cofnij[disabled]{visibility:hidden}
.uklad .dol{display:flex;justify-content:flex-end;align-items:center;margin-top:${J(18)};cursor:default}
.ekr.uklad .dol .segm{height:${J(42)};padding:0 ${J(28)}}.uklad .dol .segm:first-child{margin-right:auto;margin-left:0}
`;
const miara = (id, nazwa, min, max) => `<label class="miara"><span>${nazwa}</span><input type="range" tabindex="-1" data-miara="${id}" min="${min * 100}" max="${max * 100}" step="5"><span></span></label>`;

export class EdytorUkladu {
  /** kokpit — pas walki z układem (`Kokpit.uklad`), poZmianie() — reszta interfejsu bierze nowe miejsca. */
  constructor(kokpit, poZmianie) { this.kokpit = kokpit; this.U = kokpit.uklad; this.poZmianie = poZmianie; this.sekcja = null; this.wybrany = ''; this.widok = 'walka'; this.przed = null; this.ruch = null; }

  otworz() {
    if (!this.sekcja) this._zbuduj();
    this.przed = this.U.kopia(); this.wybrany = '';
    otworzEkran(MAKIETA, () => this._schowaj());
    this.tlo.hidden = false; this.panel.style.left = this.panel.style.top = ''; this.sekcja.pokaz(true);
  }
  zapisz() { this.U.zapisz(); this.przed = null; zamknijEkran(MAKIETA); }
  anuluj() { zamknijEkran(MAKIETA); }
  /** Każde zamknięcie bez „Zapisz” (Esc, inny ekran) cofa zmiany. */
  _schowaj() {
    this.ruch = null; this.kokpit.ciagnie = false; this.sekcja.pokaz(false); this.tlo.hidden = true;
    if (this.przed) { this.U.wczytaj(this.przed); this.przed = null; this.poZmianie(); }
  }

  _zbuduj() {
    const d = document, S = this.sekcja = utworzSekcje('uklad', css, () => this._odswiez()), { el } = S;
    this.tlo = d.createElement('div'); this.tlo.hidden = true; d.body.appendChild(this.tlo);
    this.tlo.style.cssText = 'position:fixed;inset:0;z-index:29;pointer-events:none;background:rgba(4,2,4,.6)';
    el.innerHTML = `<canvas></canvas>${IDY.map((id) => `<div class="ram" data-id="${id}"><b></b>${[0, 1, 2, 3].map((i) => `<i data-rog="${i}"></i>`).join('')}</div>`).join('')}<div class="linia pion" hidden></div><div class="linia poziom" hidden></div>
<div class="panel"><h2>${napis('Układ interfejsu')}</h2><p>Przeciągnij element, żeby go przenieść. Róg ramki albo kółko myszy zmienia rozmiar.</p>
<div class="widoki">${WIDOKI.map(([id, n]) => `<button type="button" class="segm" tabindex="-1" data-widok="${id}">${n}</button>`).join('')}</div>
${miara('calosc', 'Cały pas i panele', CALOSC.min, CALOSC.max)}${miara('znaki', 'Znaki i kursor', ZNAKI.min, ZNAKI.max)}
<div class="jeden"><div class="pusto">Żaden element nie jest wybrany</div>${miara('el', '', ROZMIAR.min, ROZMIAR.max)}<button type="button" class="cofnij" tabindex="-1" data-co="cofnij">Przywróć ten element</button></div>
<div class="dol"><button type="button" class="segm" tabindex="-1" data-co="wszystko">Przywróć wszystko</button><button type="button" class="segm" tabindex="-1" data-co="anuluj">Anuluj</button><button type="button" class="segm" tabindex="-1" aria-pressed="true" data-co="zapisz">Zapisz</button></div></div>`;
    const q = (s) => el.querySelector(s);
    this.kanwa = q('canvas'); this.panel = q('.panel'); this.pion = q('.linia.pion'); this.poziom = q('.linia.poziom'); this.pusto = q('.pusto'); this.cofnij = q('.cofnij');
    this.widoki = [...el.querySelectorAll('[data-widok]')];
    this.ramy = Object.fromEntries([...el.querySelectorAll('.ram')].map((r) => [r.dataset.id, r]));
    this.miary = Object.fromEntries([...el.querySelectorAll('input')].map((i) => [i.dataset.miara, { i, nazwa: i.previousElementSibling, ile: i.nextElementSibling, el: i.parentElement }]));
    this.obraz = new Image(); this.obraz.onload = () => { if (!el.hidden) this._odswiez(); }; this.obraz.src = adresSylwetki('bellator', 1);
    el.addEventListener('pointerdown', (e) => this._wez(e)); el.addEventListener('pointermove', (e) => this._ciagnij(e));
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => this._pusc());
    el.addEventListener('wheel', (e) => { e.preventDefault(); const id = e.target.closest('.ram')?.dataset.id; if (id && !this.ruch) { this.wybrany = id; this.U.rozmiar(id, this._k(id) * (e.deltaY < 0 ? 1.05 : 1 / 1.05)); this._zmiana(); } }, { passive: false });
    el.addEventListener('input', (e) => this._miara(e.target.dataset.miara, e.target.value / 100));
    el.addEventListener('change', (e) => e.target.blur());
    el.addEventListener('click', (e) => {
      const co = e.target.closest('[data-co]')?.dataset.co, widok = e.target.closest('[data-widok]')?.dataset.widok;
      if (widok) { this.widok = widok; if (this._ukryty(this.wybrany)) this.wybrany = ''; this._odswiez(); return; }
      if (co === 'zapisz') this.zapisz(); else if (co === 'anuluj') this.anuluj(); else if (co) { this.U.przywroc(co === 'cofnij' ? this.wybrany : ''); this._zmiana(); }
    });
  }

  /** Panel, którego w wybranym widoku nie ma na ekranie. */
  _ukryty(id) { return WIDOKI.some(([w, , panel]) => panel === id && id && w !== this.widok); }
  _k(id) { return this.U.el[id]?.k ?? 1; }
  _miara(co, v) {
    const { U } = this;
    if (co === 'el') { if (this.wybrany) U.rozmiar(this.wybrany, v); } else { U[co] = v; U.przelicz(); }
    this._zmiana();
  }
  _zmiana() { this.poZmianie(); this._odswiez(); }

  // ------------------------------------------------------------------------------------------------------ mysz
  _wez(e) {
    if (e.button !== 0 || this.ruch) return;
    const ram = e.target.closest('.ram'), { clientX: x, clientY: y } = e;
    if (e.target.closest('.panel')) { if (e.target.closest('label,button')) return; const r = this.panel.getBoundingClientRect(); this.ruch = { co: 'panel', dx: x - r.left - r.width / 2, dy: y - r.top - r.height / 2 }; } else if (!ram) { this.wybrany = ''; this._odswiez(); return; } else {
      const id = this.wybrany = ram.dataset.id, M = this.U.miejsca[id], rog = e.target.dataset.rog;
      if (rog === undefined) this.ruch = { co: 'przenies', id, dx: x - M.x0, dy: y - M.y0, linie: this._linie(id) };
      else { const P = this.U.projekt(id), lewy = !(rog & 1), gorny = !(rog & 2); this.ruch = { co: 'rozmiar', id, lewy, gorny, px: lewy ? M.x1 : M.x0, py: gorny ? M.y1 : M.y0, w: P[2] - P[0], h: P[3] - P[1] }; this.kokpit.ciagnie = true; }
    }
    try { this.sekcja.el.setPointerCapture(e.pointerId); } catch { /* zdarzenie z narzędzia, bez wskaźnika */ } this._odswiez();
  }
  _ciagnij(e) {
    const R = this.ruch, { U } = this, { W, H } = U.E, { clientX: x, clientY: y } = e; if (!R) return;
    if (R.co === 'panel') { const p = (v, m) => `${Math.max(40, Math.min(m - 40, v))}px`; this.panel.style.left = p(x - R.dx, W); this.panel.style.top = p(y - R.dy, H); return; }
    const M = U.miejsca[R.id];
    if (R.co === 'przenies') {
      const w = M.x1 - M.x0, h = M.y1 - M.y0, a = Math.max(0, Math.min(W - w, x - R.dx)), b = Math.max(0, Math.min(H - h, y - R.dy)), D = przyciagnij([a, b, a + w, b + h], R.linie, DOSKOK);
      U.ustaw(R.id, a + D.dx, b + D.dy); this._prowadnice(D.lx, D.ly);
    } else {
      // przeciwny róg stoi, a element rośnie najwyżej do krawędzi ekranu
      const maks = Math.min((R.lewy ? R.px : W - R.px) / R.w, (R.gorny ? R.py : H - R.py) / R.h);
      let k = Math.max((R.lewy ? R.px - x : x - R.px) / R.w, (R.gorny ? R.py - y : y - R.py) / R.h);
      if (Math.abs(k - 1) < PELNY) k = 1;
      k = Math.max(ROZMIAR.min, Math.min(ROZMIAR.max, maks, k));
      U.ustaw(R.id, R.lewy ? R.px - R.w * k : R.px, R.gorny ? R.py - R.h * k : R.py, k);
    }
    this._zmiana();
  }
  _pusc() { if (!this.ruch) return; this.ruch = null; this.kokpit.ciagnie = false; this._prowadnice(null, null); this._zmiana(); }
  /** Linie, do których doskakuje przenoszony element: krawędzie i środek ekranu, brzegi pozostałych, miejsce z projektu. */
  _linie(id) {
    const { U } = this, { W, H } = U.E, P = U.projekt(id), L = { x: [0, W, P[0], P[2]], y: [0, H, P[1], P[3]], sx: [W / 2], sy: [H / 2] };
    for (const i of IDY) if (i !== id && !this._ukryty(i)) { const M = U.miejsca[i]; L.x.push(M.x0, M.x1); L.y.push(M.y0, M.y1); }
    return L;
  }
  _prowadnice(x, y) { this.pion.hidden = x === null; this.poziom.hidden = y === null; if (x !== null) this.pion.style.left = `${Math.min(x, innerWidth - 1)}px`; if (y !== null) this.poziom.style.top = `${Math.min(y, innerHeight - 1)}px`; }

  // ------------------------------------------------------------------------------------------------------ obraz
  _odswiez() {
    const { U, ramy, miary } = this, wyb = this.wybrany;
    // mniejszy element leży na większym, więc zawsze da się go złapać
    const kolej = IDY.map((id) => { const M = U.miejsca[id]; return [id, (M.x1 - M.x0) * (M.y1 - M.y0)]; }).sort((a, b) => b[1] - a[1]);
    kolej.forEach(([id], i) => {
      const M = U.miejsca[id], r = ramy[id]; r.hidden = this._ukryty(id); r.classList.toggle('wybrana', id === wyb); r.classList.toggle('ugory', M.y0 < 26 * U.E.s);
      Object.assign(r.style, { left: `${M.x0}px`, top: `${M.y0}px`, width: `${M.x1 - M.x0}px`, height: `${M.y1 - M.y0}px`, zIndex: i + 1 });
      r.firstChild.textContent = `${ELEMENTY[id].nazwa} ${PCT(this._k(id))}`;
    });
    for (const b of this.widoki) b.setAttribute('aria-pressed', b.dataset.widok === this.widok);
    const ustaw = (m, v, maks) => { if (maks) m.i.max = maks * 100; m.i.value = v * 100; m.ile.textContent = PCT(v); };
    ustaw(miary.calosc, Math.min(U.calosc, U.maksCalosc), U.maksCalosc); ustaw(miary.znaki, U.znaki);
    this.pusto.hidden = !!wyb; miary.el.el.style.display = this.cofnij.style.display = wyb ? '' : 'none'; this.cofnij.disabled = !U.el[wyb];
    if (wyb) { miary.el.nazwa.textContent = ELEMENTY[wyb].nazwa; ustaw(miary.el, this._k(wyb)); }
    // hologram okrętu rysuje się w obrazie gry, pod przyciemnieniem: w tym miejscu jest w nim miękki otwór
    const O = U.miejsca.okret, x = O.x + 623 * O.s, y = O.y - 121 * O.s;
    this.tlo.style.maskImage = `radial-gradient(${150 * O.s}px ${84 * O.s}px at ${x}px ${y}px,rgba(0,0,0,.25) 60%,#000)`;
    this._rysuj();
  }
  _rysuj() {
    const { U } = this, { W, H, dpr, u } = U.E, g = plotno(this.kanwa, W, H, dpr), M = U.miejsca; g._skala = dpr;
    g.save(); g.translate(M.cel.x, M.cel.y); g.scale(M.cel.s, M.cel.s); rysujCel(g, this.obraz); g.restore();
    for (const [id, szer, f] of [['kolej', 460, rysujKolej], ['przyrzady', 430, rysujPrzyrzady]]) { if (this._ukryty(id)) continue; const m = M[id], k = (m.x1 - m.x0) / szer; g.save(); g.translate(m.x0, m.y0); g.scale(k, k); f(g); g.restore(); }
    const z = u * U.znaki, x = W / 2, y = 0.71 * H; g._skala = dpr;
    godlo(g, 'wrog', x - 74 * z, y, 9 * z, z, 0.7);
    tekst(g, 'Iron Skull, 4,2 km', x - 74 * z, y + 34 * z, 16 * z, B.kosc, 600, 'center', 2.4 * z, 5 * z);
    kursorPelny(g, x + 74 * z, y, z, BARWA_KOLA.laduje, 0.66);
  }

  /** Stan dla narzędzi. */
  stan() { return { otwarta: !!this.sekcja && !this.sekcja.el.hidden, wybrany: this.wybrany, widok: this.widok, uklad: this.U.kopia(), zmieniony: this.U.zmieniony, miejsca: Object.fromEntries(IDY.map((id) => { const M = this.U.miejsca[id]; return [id, [M.x0, M.y0, M.x1, M.y1].map((v) => +v.toFixed(1))]; })) }; }
}

/** Namierzony okręt: menu części, sylwetka i nazwa (`hologramCelu.js`). */
function rysujCel(g, obraz) {
  ['Działa', 'Rakiety', 'Obrona', 'Napęd'].forEach((n, i) => { const x = 402 + i * 84, y = -608; g.fillStyle = i ? C('rgba(20,6,10,.85)') : B.zar; skos(g, x, y, 78, 26); g.fill(); tekst(g, n, x + 43, y + 18, 15, i ? B.kosc : B.naZarze, 600, 'center'); });
  ['Yamato', 'Działa 203 mm', 'Baterie burtowe'].forEach((n, i) => { const x = 402 + i * 178, y = -576; g.fillStyle = C('rgba(20,6,10,.85)'); skos(g, x, y, 170, 38); g.fill(); tekst(g, n, x + 20, y + 17, 14, B.kosc); for (let k = 0; k < 6; k++) { g.fillStyle = B.plomien; skos(g, x + 14 + k * 12, y + 24, 9, 6); g.fill(); } });
  if (obraz.complete && obraz.naturalWidth) { const h = 262, w = h * obraz.naturalWidth / obraz.naturalHeight; g.save(); g.globalAlpha = 0.8; g.drawImage(obraz, 670 - w * 0.72, -505, w * 1.44, h * 1.1); g.restore(); }
  luk(g, 670, -368, 246, 108, 0, 7, 1, 'rgba(85,191,255,.8)', 2.2, 1.4);
  tekst(g, 'Bellator', 670, -238, 17, B.kosc, 600, 'center', 2.6, 6);
}
/** Szybka kolej (`tor/panelKolei.js`). */
function rysujKolej(g) {
  const o = 2.4, c = 5, wiersz = (y, a, b, barwa = B.drugi, px = 21) => { tekst(g, a, 42, y, px, barwa, 600, 'left', o, c); tekst(g, b, 352, y, px, barwa, 600, 'right', o, c); };
  kroj(g, 'SZYBKA KOLEJ', 22, 26, 18, B.kosc, 'ostry', 'left', 2); tekst(g, 'jest miejsce', 216, 25, 20, B.zar, 600, 'left', o, c);
  g.fillStyle = B.zar; g.beginPath(); g.moveTo(22, 51); g.lineTo(33, 58); g.lineTo(22, 65); g.fill();
  wiersz(65, 'Palma Nova', '4 min', B.kosc); wiersz(93, 'Port R04', '7 min'); wiersz(121, 'Dworzec zachodni', '11 min');
  tekst(g, 'Do platformy', 22, 164, 18, B.drugi, 600, 'left', o, c); tekst(g, '1,2 km', 140, 164, 18, B.kosc, 600, 'left', o, c);
  g.fillStyle = B.zar; skos(g, 22, 200, 40, 34); g.fill(); tekst(g, 'J', 47, 224, 21, B.naZarze, 600, 'center'); tekst(g, 'Zamów przejazd', 76, 226, 25, B.kosc, 600, 'left', o, c);
}
/** Przyrządy przy planecie (`planeta21/wskazniki.js`). */
function rysujPrzyrzady(g) {
  g.fillStyle = '#07111dde'; g.strokeStyle = '#879eb488'; g.lineWidth = 1; g.beginPath(); g.roundRect(0.5, 0.5, 429, 261, 7); g.fill(); g.stroke();
  tekst(g, 'MARS', 14, 21, 12, '#b3c2d4'); tekst(g, 'Podejście', 215, 21, 15, '#ffb36b', 600, 'center'); tekst(g, 'PODEJŚCIE', 416, 21, 12, '#ffb36b', 600, 'right');
  g.save(); g.beginPath(); g.rect(8, 32, 414, 156); g.clip(); g.fillStyle = '#28506e'; g.fillRect(8, 32, 414, 156); g.fillStyle = '#5b3a28'; g.beginPath(); g.moveTo(8, 126); g.lineTo(422, 104); g.lineTo(422, 188); g.lineTo(8, 188); g.fill(); g.restore();
  odcinek(g, 8, 126, 422, 104, 1, '#f1f5fe', 1.4, 0); for (const y of [70, 92, 138, 160]) odcinek(g, 190, y + 3, 240, y, 1, 'rgba(241,245,254,.7)', 1, 0);
  odcinek(g, 160, 112, 196, 112, 1, '#ffb36b', 2.6, 1); odcinek(g, 234, 112, 270, 112, 1, '#ffb36b', 2.6, 1);
  tekst(g, '420', 24, 116, 20, '#f1f5fe'); tekst(g, '2 400 m', 408, 116, 20, '#f1f5fe', 600, 'right');
  tekst(g, 'Klapy', 14, 212, 12, '#b3c2d4'); tekst(g, 'Silniki', 226, 212, 12, '#b3c2d4'); g.fillStyle = '#22344b'; g.fillRect(56, 206, 130, 4); g.fillRect(272, 206, 130, 4); g.fillStyle = '#ffb36b'; g.fillRect(56, 206, 78, 4); g.fillRect(272, 206, 130, 4);
  tekst(g, 'R wznoś, F ląduj, K klapy, S hamuj', 215, 246, 13, '#b3c2d4', 600, 'center');
}
