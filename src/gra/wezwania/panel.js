// ============================================================
// NOWA GRA — PANEL WEZWAŃ (DOM): karty rezerwy po lewej stronie wieżyczki radaru, po prawej cała flota jednym guzikiem, szyk rysowany linią i skrzydło,
// czyli okręty, które już przyleciały. Wygląd wybrał użytkownik 2026-12-25.
//
// MYSZ: warstwa przepuszcza kursor do gry wszędzie poza kartami i guzikami; na czas niesienia okrętów i rysowania linii przejmuje całe okno, więc nic wtedy
// nie strzela, a kółko obraca niesiony szyk. Klik karty zaznacza okręty, przeciągnięcie zaznaczonej karty niesie wszystkie zaznaczone.
// Panel nie zna świata gry: miejsca podają mu haki, rozkazy przyjmuje `Wezwania` (`src/okrety-szkielet/wezwania/`).
// ============================================================
import { klin, poLinii } from '../../okrety-szkielet/wezwania/szyk.js';
import { U, lustro, utworzSekcje } from '../interfejs/arkusz.js';
import { B } from '../interfejs/barwy.js';
import { napis } from '../interfejs/kroj.js';
import { K, klocki, plotno, tekst, wstaw } from '../interfejs/rysik.js';
import { OPIS, adresSylwetki } from './sylwetki.js';

/** Jednostki projektu: karta (szerokość, wysokość), guziki floty, kafel skrzydła; PRAWA — brzeg kart przy wieżyczce, RADAR — kanwa nad nią. */
const KW = 168, KH = 206, GH = 86, TH = 58, TW = 226, PRAWA = -273, RADAR = { szer: 490, wys: 250 };
/** Brzegi panelu dla napisów świata: góra tytułu, koniec najdłuższego podpisu przy nim, prawy brzeg guzików. */
const TYTUL = 266, PODPIS = -150, KONIEC = 940;
const CO_RADAR = 33, CO_TEKST = 100, CO_PRZY = 250, PUNKT_LINII = 12, PUNKTOW = 400;

const CSS = `
.ekr.wezwania{pointer-events:none}body.bez-hud .ekr.wezwania,body.w-doku .ekr.wezwania{display:none}
.ekr.wezwania>canvas{left:calc(50% - ${U(RADAR.szer / 2)});top:auto;bottom:0}
.wz-uklad{position:absolute;left:50%;bottom:0;width:0;height:0}.wz-uklad button{pointer-events:auto}
.wz-tyt{position:absolute;bottom:${U(KH + 20)};display:flex;align-items:baseline;gap:${U(22)};white-space:nowrap;font-size:${U(17)};font-weight:600;color:#ffe3cc;filter:drop-shadow(0 0 ${U(3)} #080204) drop-shadow(0 0 ${U(2)} #080204)}.wz-tyt .kroj{font-size:${U(25)};color:#fff0e6}
.wz-karta{position:absolute;bottom:0;width:${U(KW - 5 + KH * K)};height:${U(KH)};transition:transform .18s}
.wz-karta .m{position:absolute;inset:0;pointer-events:auto;cursor:grab;touch-action:none;background:linear-gradient(#3f0b17,#1a060b);clip-path:polygon(${U(KH * K)} 0,100% 0,calc(100% - ${U(KH * K)}) 100%,0 100%);transition:filter .16s}.wz-karta .m::after{content:"";position:absolute;left:0;right:0;top:0;height:${U(4)};background:#a02239}.wz-karta .m:hover{filter:brightness(1.4)}
.wz-karta img{position:absolute;left:${U(8)};top:${U(-14)};width:${U(212)};filter:drop-shadow(0 ${U(7)} ${U(6)} rgba(4,1,2,.85));transition:transform .18s,opacity .15s}.wz-karta .m:hover+img{transform:translateY(${U(-7)}) scale(1.05)}
.wz-karta.wyb{transform:translateY(${U(-12)})}.wz-karta.wyb .m{background:linear-gradient(#8f172d,#4a0b18)}.wz-karta.wyb .m::after{background:#ff7d1f;height:${U(7)}}
.wz-karta .n{position:absolute;left:${U((KH - 142) * K + 12)};top:${U(124)};line-height:1;white-space:nowrap}.wz-karta .k{position:absolute;left:${U((KH - 168) * K + 12)};top:${U(149)};font-size:${U(15.5)};color:#f0cabc;white-space:nowrap}.wz-karta .k b{color:#ffb55e;font-weight:600;margin-left:${U(8)}}
.wz-karta .p{position:absolute;left:${U((KH - 192) * K + 14)};top:${U(176)};display:flex;gap:${U(1)};pointer-events:auto;cursor:pointer}.wz-karta .p i{width:${U(13)};height:${U(18)};padding:0 ${U(3)};background:#fff0e6;background-clip:content-box;transform:skewX(-16.7deg)}.wz-karta .p i:hover{filter:brightness(.8)}.wz-karta .p i.z{background-color:#ff7d1f}.wz-karta .p i.b{background-color:#5d2a33}.wz-karta .p i.s{background-color:#2a0810}
.wz-karta.brak .m{cursor:default;filter:none}.wz-karta.brak img{filter:grayscale(1) brightness(.45)}.wz-karta.brak .n,.wz-karta.brak .k{color:#b0958d}.wz-karta.wzieta img{opacity:.18}
.wz-flota{position:absolute;bottom:0;height:${U(GH)};${lustro(GH)};transition:filter .16s;white-space:nowrap;text-align:left}.wz-flota:hover{filter:brightness(1.13)}.wz-flota .kroj{font-size:${U(25)};display:block;margin-bottom:${U(9)}}.wz-flota span{display:block;font-size:${U(17)};font-weight:600;line-height:1}
.ekr .wz-flota.do{left:${U(256 - GH * K)};width:${U(398)};background:linear-gradient(#ff952f,#ee5c0c);color:#160408;padding:${U(17)} 0 0 ${U(38)}}
.ekr .wz-flota.rys{left:${U(256 + 398 - 2 * GH * K + 6)};width:${U(330)};background:#c93a55}.wz-flota.rys .w{position:absolute;inset:${U(2.4)} ${U(2.6)};background:linear-gradient(#3f0b17,#1c060b);clip-path:polygon(0 0,calc(100% - ${U((GH - 5) * K)}) 0,100% 100%,${U((GH - 5) * K)} 100%);padding:${U(15)} 0 0 ${U(38)}}.wz-flota.rys[aria-pressed=true] .w{background:linear-gradient(#ff952f,#ee5c0c);color:#160408}.ekr .wz-flota[disabled]{background:#2a0810;color:#8d6a63;cursor:default;filter:none}
.wz-skrzydlo{position:absolute;left:0;bottom:${U(GH + 6)}}.wz-naglowek{position:absolute;display:flex;align-items:center;gap:${U(18)};white-space:nowrap;font-size:${U(16)};font-weight:600;height:${U(30)}}.wz-naglowek .t{font-size:${U(18)};filter:drop-shadow(0 0 ${U(3)} #080204)}.ekr .wz-naglowek button{height:${U(28)};padding:0 ${U(18)};background:#4a0b18;${lustro(28)}}.ekr .wz-naglowek button:hover{background:#a02239}
.wrz{position:absolute;pointer-events:auto;width:${U(TW - 5 + TH * K)};height:${U(TH)};background:linear-gradient(#54101f,#2a0910);${lustro(TH)};font-size:${U(17)}}
.wrz .nz{position:absolute;left:${U(13)};top:${U(6)};font-weight:600;white-space:nowrap}.wrz .pa{position:absolute;right:${U(28)};top:${U(9)};width:${U(60)};display:grid;gap:${U(4)}}.wrz .pa i{display:block;height:${U(6)};background:#0c0406;transform:skewX(16.7deg);overflow:hidden}.wrz .pa i::before{content:"";display:block;height:100%;width:var(--v);background:var(--c)}
.wrz .ro{position:absolute;left:${U(18)};bottom:${U(4)};display:flex}.ekr .wrz .ro button{height:${U(25)};line-height:${U(26)};padding:0 ${U(12)};margin-right:${U(-3)};font-size:${U(15)};color:#e6cbc0;white-space:nowrap;${lustro(25)}}.ekr .wrz .ro button:hover{color:#fff;background:#a02239}.ekr .wrz .ro button[aria-pressed=true]{background:#ff7d1f;color:#160408;font-weight:600}.ekr .wrz .ro button[disabled]{background:none;color:#8d6a63;cursor:default;font-weight:400}
.ekr.wezwania.niesie,.ekr.wezwania.rysuje{pointer-events:auto;touch-action:none}.wezwania.niesie,.wezwania.niesie *{cursor:grabbing!important}.wezwania.rysuje{cursor:crosshair}
.wz-duch{position:absolute;left:0;top:0;width:${U(190)};margin:${U(-72)} 0 0 ${U(-95)};pointer-events:none;opacity:0;transition:opacity .1s;filter:drop-shadow(0 ${U(8)} ${U(8)} rgba(4,1,2,.9))}
`;

/** Dlaczego nikt teraz nie doleci (`Wezwania.blokada`). */
export const BLOKADA = Object.freeze({ zniszczony: 'Okręt zniszczony', skok: 'W skoku nikt nie doleci', hiper: 'W hipercruisie nikt nie doleci', kolej: 'Na torze nikt nie doleci', dok: 'W doku nikt nie doleci', grunt: 'Nisko nad planetą nikt nie doleci' });
export const okretow = (n) => `${n} ${n === 1 ? 'okręt' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'okręty' : 'okrętów'}`;
const ROZKAZY = Object.freeze([['przy', 'Przy mnie'], ['zostan', 'Zostań'], ['odeslij', 'Odeślij']]), OSTRY = 'ostry';
const suma = (L) => { let n = 0; for (const v of L) n += v; return n; };

export class PanelWezwan {
  /**
   * W — `Wezwania`; haki: { pole(px, py) i radar(px, py) → { x, y } w układzie fizyki albo null, cel() → namierzony { x, y } albo null, encja(id) → okręt interfejsu
   * (tarcza, kadłub) albo null, gracz() → to samo dla gracza, podroz() → pas pokazuje podróż nad wieżyczką, wejscieRadaru(), pole2d (`PoleWezwan`),
   * komunikat(txt, ton), zamknij(), kanwa — kanwa gry }.
   */
  constructor(W, haki) {
    this.W = W; this.H = haki; this.zaz = W.typy.map(() => 0); this.ruch = this._nr = null; this.rysuje = this.nad = false; this.wys = 0; this.t0 = this.r0 = -1e9; this.otwarty = false;
    /** Zapowiedź dla `PoleWezwan` (obiekt trwały). */
    this.P = { lista: null, przy: false, linia: null, kursor: null, napisy: null };
    this.x0 = PRAWA - KW * W.typy.length; const S = this.S = utworzSekcje('wezwania', CSS), el = this.el = S.el;
    const nazwa = this.nazwaKarty = (t) => { const h = napis(t.toUpperCase(), OSTRY), em = +/width:([\d.]+)em/.exec(h)[1]; return `<div class="n" style="font-size:${U(Math.min(20, 142 / em).toFixed(2))}">${h}</div>`; };
    el.innerHTML = `<canvas></canvas><div class="wz-uklad"><div class="wz-tyt" style="left:${U(this.x0 + (KH + 26) * K)}">${napis('WEZWANIA', OSTRY)}<span></span></div>
      ${W.typy.map((t, i) => `<div class="wz-karta" data-nr="${i}" style="left:${U(this.x0 + i * KW)}"><div class="m"></div><img alt="" draggable="false" src="${adresSylwetki(t.klucz)}">${nazwa(OPIS[t.klucz].nazwa)}<div class="k"></div><div class="p"></div></div>`).join('')}
      <div class="wz-skrzydlo"><div class="wz-naglowek"></div></div><button class="wz-flota do" data-a="domnie">${napis('CAŁA FLOTA DO MNIE', OSTRY)}<span></span></button><button class="wz-flota rys" data-a="rysuj"><span class="w">${napis('NARYSUJ SZYK', OSTRY)}<span></span></span></button></div><img class="wz-duch" alt="">`;
    const $ = (s) => el.querySelector(s); this.kanwa = $('canvas'); this.karty = [...el.querySelectorAll('.wz-karta')].map((k) => ({ el: k, k: k.querySelector('.k'), p: k.querySelector('.p') })); this.duch = $('.wz-duch');
    this.tyt = $('.wz-tyt span'); this.do = $('.wz-flota.do'); this.rys = $('.wz-flota.rys'); this.do.querySelector('.kroj').style.fontSize = U(16.3); this.naglowek = $('.wz-naglowek'); this.skrzydlo = $('.wz-skrzydlo'); this.kafle = [];
    for (const b of el.querySelectorAll('button')) b.tabIndex = -1;
    el.addEventListener('pointerdown', (e) => this._wcisniety(e)); el.addEventListener('pointermove', (e) => this._ruch(e)); el.addEventListener('pointerup', (e) => this._puszczony(e));
    el.addEventListener('pointercancel', () => this.przerwij()); el.addEventListener('wheel', (e) => this._kolko(e), { passive: false }); el.addEventListener('click', (e) => this._klik(e));
    el.addEventListener('pointerover', (e) => { this.nad = !this.ruch && !!e.target.closest('.wz-flota.do'); }); el.addEventListener('pointerout', () => { this.nad = false; });
  }

  pokaz(wl) { if (!wl) { this._pusc(); this._rysowanie(false); this.nad = false; this.P.lista = null; } this.zaz.fill(0); this.otwarty = wl; this.S.pokaz(wl); if (wl) { this.t0 = this.r0 = -1e9; } }
  /** Okręty świata od nowa (F9): gest i zaznaczenie z poprzedniego świata przepadają. */
  odswiezKarty() {
    this.W.typy.forEach((t, i) => {
      const el = this.karty[i].el;
      el.querySelector('img').src = adresSylwetki(t.klucz);
      el.querySelector('.n').outerHTML = this.nazwaKarty(OPIS[t.klucz].nazwa);
    });
  }
  odNowa() { this._pusc(); this._rysowanie(false); this.zaz.fill(0); }
  /** Esc: najpierw niesione okręty, potem rysowanie. → true, gdy było co przerwać */
  przerwij() { if (this.ruch) { this._pusc(); return true; } if (this.rysuje) { this._rysowanie(false); return true; } return false; }

  /** Prostokąty panelu [px CSS] dla napisów świata, w podanych obiektach { x0, y0, x1, y1 }: karty z nagłówkiem i cała prawa część ze skrzydłem. Zamknięta warstwa — zera. */
  strefy(lewa, prawa) {
    const E = this.S.ekran, s = this.otwarty ? E.s : 0, x = this.otwarty ? E.W / 2 : 0, y = this.otwarty ? E.H : 0;
    lewa.x0 = x + (this.x0 - 5) * s; lewa.x1 = x + PODPIS * s; lewa.y0 = y - TYTUL * s; lewa.y1 = y;
    prawa.x0 = x + (256 - this.wys * K) * s; prawa.x1 = x + KONIEC * s; prawa.y0 = y - this.wys * s; prawa.y1 = y;
  }

  _gotowe(i) { return this.W.ile(this.W.typy[i], 'gotowy'); }
  get _wszystkie() { return this.W.typy.map((_, i) => this._gotowe(i)); }
  /** Kogo dotyczy guzik: zaznaczonych, a gdy nikogo nie zaznaczono — wszystkich gotowych. */
  _wybrani() { return this.W.lista(suma(this.zaz) ? this.zaz : this._wszystkie); }
  _rysowanie(wl) { this.rysuje = wl && suma(this._wszystkie) > 0; this.el.classList.toggle('rysuje', this.rysuje); this.t0 = -1e9; }
  _pusc() { this.ruch = null; this.P.linia = this.P.kursor = null; this.el.classList.remove('niesie'); this.duch.style.opacity = 0; for (const k of this.karty) k.el.classList.remove('wzieta'); }
  _zaznacz(i, n) { this.zaz[i] = Math.max(0, Math.min(this._gotowe(i), n)); this.t0 = -1e9; }

  /** Miejsce na polu pod kursorem: z obrazu albo z radaru; null nad kartami, guzikami i kaflami. */
  _miejsce(px, py) {
    const E = this.S.ekran, x = (px - E.W / 2) / E.s, h = (E.H - py) / E.s, bok = K * h;
    if (h < 186 && Math.abs(x) < 236 - h * 0.28) { const q = this.H.radar(px, py); return q && { x: q.x, y: q.y, radar: true }; }
    if ((h < KH + 14 && x < -250 + bok && x > this.x0 - 5) || (h < this.wys && x > 230 - bok && x < 950)) return null;
    const q = this.H.pole(px, py); return q && { x: q.x, y: q.y, radar: false };
  }

  // ---- mysz
  _wcisniety(e) {
    // kafel mógł w trakcie kliknięcia dostać następny okręt (poprzedni zginął): rozkaz idzie tylko do tego, na którym palec wcisnął
    this._nr = e.target.closest('button[data-a="rozkaz"]')?.dataset.nr ?? null; if (e.button !== 0) return; const m = e.target.closest('.wz-karta .m'), x = e.clientX, y = e.clientY, blok = this.W.blokada();
    if (m) { const i = +m.parentNode.dataset.nr; if (blok) this.H.komunikat(BLOKADA[blok], 'warn'); else if (this._gotowe(i) > 0) this.ruch = { i, x0: x, y0: y, x, y, szedl: false, obrot: 0, ile: null, linia: null }; }
    else if (this.rysuje && !e.target.closest('button,.wz-karta,.wrz')) { const q = this._miejsce(x, y); if (q) { this.ruch = { i: -1, x0: x, y0: y, x, y, linia: [q] }; this.P.linia = this.ruch.linia; } }
    if (this.ruch) { this.nad = false; try { this.el.setPointerCapture(e.pointerId); } catch { /* zdarzenie z narzędzia */ } e.preventDefault(); }
  }
  _ruch(e) {
    const r = this.ruch; if (!r) return; r.x = e.clientX; r.y = e.clientY; const d2 = (r.x - r.x0) ** 2 + (r.y - r.y0) ** 2;
    if (r.linia) { if (d2 < PUNKT_LINII ** 2 || r.linia.length >= PUNKTOW) return; const q = this._miejsce(r.x, r.y); if (q) { r.linia.push(q); r.x0 = r.x; r.y0 = r.y; } return; }
    if (r.szedl) return; if (d2 < 36) return;
    r.szedl = true; r.ile = this.zaz[r.i] ? this.zaz.slice() : this.zaz.map((_, i) => (i === r.i ? 1 : 0));
    this.el.classList.add('niesie'); this.duch.src = adresSylwetki(this.W.typy[r.i].klucz); this.karty.forEach((k, i) => k.el.classList.toggle('wzieta', r.ile[i] > 0));
  }
  _puszczony() {
    const r = this.ruch; if (!r) return; const L = r.linia || r.szedl ? this._zapowiedz() : null; this._pusc();
    if (r.linia) { if (r.linia.length > 1) { this._rysowanie(false); this._wezwij(L, 'punkt'); } return; }
    if (r.szedl) this._wezwij(L, 'punkt'); else this._zaznacz(r.i, this.zaz[r.i] < this._gotowe(r.i) ? this.zaz[r.i] + 1 : 0);
  }
  _kolko(e) {
    const r = this.ruch, k = e.target.closest('.wz-karta');
    if (r?.szedl) r.obrot -= Math.sign(e.deltaY) * Math.PI / 12; else if (k) this._zaznacz(+k.dataset.nr, this.zaz[+k.dataset.nr] + (e.deltaY < 0 ? 1 : -1));
    else if (this.rysuje) this.H.kanwa.dispatchEvent(new WheelEvent('wheel', e)); else return;       // przy rysowaniu kółko dalej zbliża obraz gry
    e.preventDefault();
  }
  _klik(e) {
    const i = e.target.closest('.wz-karta .p i'); if (i) { const nr = +i.closest('.wz-karta').dataset.nr, n = [...i.parentNode.children].indexOf(i) + 1; this._zaznacz(nr, this.zaz[nr] === n ? n - 1 : n); return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return; const a = b.dataset.a; this.t0 = -1e9;
    if (a === 'domnie') { const L = this.W.przyMnie(this._wybrani()); this.nad = false; this._rysowanie(false); this._wezwij(L, 'przy'); } else if (a === 'rysuj') this._rysowanie(!this.rysuje); else if (a === 'odwolaj') this.W.odwolaj(); else if (a === 'zamknij') this.H.zamknij();
    else if (a === 'rozkaz') { const nr = this._nr; this._nr = null; if (nr !== null && nr !== b.dataset.nr) return; const q = this.W.okrety[+b.dataset.nr]; if (b.dataset.rozkaz === 'odeslij') this.W.odeslij(q); else this.W.rozkaz(q, b.dataset.rozkaz); }
  }
  _wezwij(L, tryb) {
    if (!L?.length) return; const mowi = this.H.komunikat, blok = this.W.blokada(); if (blok) { mowi(BLOKADA[blok], 'warn'); return; } const w = this.W.wezwij(L, tryb); this.zaz.fill(0); this.t0 = -1e9;
    if (w.ile) mowi(w.ile === 1 && L.length === 1 ? `${OPIS[L[0].klucz].dolaczyl === 'dołączyła' ? 'Wezwana' : 'Wezwany'}: ${OPIS[L[0].klucz].nazwa}` : `Wezwane okręty: ${w.ile}`, 'info');
    for (const co in w.brak) mowi(`${co === 'limit' ? 'Więcej okrętów naraz nie wejdzie do walki' : `Brak miejsca na przylot: ${co}`}${w.brak[co] > 1 ? ` (${okretow(w.brak[co])})` : ''}`, 'warn');
  }

  /** Wezwanie bez myszy (narzędzia): sztuki na typ, przy graczu albo klinem wokół punktu fizyki. */
  wezwij(ile, punkt = null) { const W = this.W, g = W.gracz(), L = W.lista(ile); if (!g) return null; const M = punkt ? W.rozstaw(klin(L, punkt.x, punkt.y, punkt.kurs ?? g.kurs)) : W.przyMnie(L); this._wezwij(M, punkt ? 'punkt' : 'przy'); return M; }

  // ---- zapowiedź
  /** Miejsca, które zajmą okręty, gdyby puścić przycisk teraz → lista albo null. */
  _zapowiedz(teraz) {
    const W = this.W, r = this.ruch, g = W.gracz(); this.P.przy = false; if (!g) return null;
    if (r?.linia) return r.linia.length > 1 ? W.rozstaw(poLinii(this._wybrani(), r.linia, g, this.H.cel())) : null;
    if (r?.szedl) { const q = this._miejsce(r.x, r.y); r.nad = q; return q ? W.rozstaw(klin(W.lista(r.ile), q.x, q.y, g.kurs + r.obrot)) : null; }
    if (!this.nad || this.do.disabled) return null;
    // przy graczu: w ramie jego kursu, żeby zapowiedź jechała z obrazem okrętu; samo szukanie miejsc między ścianami ringu idzie co ćwierć sekundy
    const co = `${this.zaz} ${W.wersja}`; this.P.przy = true; if (co === this._co && teraz - this.p0 < CO_PRZY) return this._przy;
    const L = this._przy = W.przyMnie(this._wybrani()), c = Math.cos(g.kurs), s = Math.sin(g.kurs); this._co = co; this.p0 = teraz;
    for (const q of L) { const x = q.x - g.x, y = q.y - g.y; q.szyk = { x: c * x + s * y, y: c * y - s * x, kurs: q.kurs - g.kurs }; }
    return L;
  }
  /** Co klatkę: zapowiedź pod kursorem, podpisy, radar. teraz [ms]. */
  klatka(teraz) {
    if (!this.otwarty) return; const r = this.ruch, P = this.P; if ((r || this.rysuje) && this.W.blokada()) { this._pusc(); this._rysowanie(false); }
    const L = P.lista = this._zapowiedz(teraz);
    if (this.ruch?.szedl) { const q = r.nad, d = this.duch.style; d.opacity = q && !q.radar ? 0 : 1; d.transform = `translate(${r.x}px,${r.y}px) scale(${q?.radar ? 0.4 : 1})`; }
    P.kursor = L && this.ruch ? this.ruch : null;
    if (P.kursor) {
      const wolne = L.filter((q) => !q.blad), zle = L.find((q) => q.blad); P.napisy ??= ['', '', '']; P.napisy[0] = L.length === 1 ? OPIS[L[0].klucz].nazwa : okretow(L.length);
      P.napisy[1] = wolne.length ? `za ${Math.round(this.W.zaIle(wolne))} s${r.linia ? '' : ', kółko obraca'}` : ''; P.napisy[2] = zle ? `Brak miejsca: ${zle.blad}` : ''; if (!P.napisy[1]) { P.napisy[1] = P.napisy[2]; P.napisy[2] = ''; }
    }
    if (teraz - this.t0 >= CO_TEKST) { this.t0 = teraz; this._odswiez(); }
    if (teraz - this.r0 >= CO_RADAR) { this.r0 = teraz; this._radar(); }
  }
  /** Kanwa nad wieżyczką: miejsca na radarze i stan własnego okrętu, bo prawa część pasa jest zasłonięta. */
  _radar() {
    const E = this.S.ekran, g = plotno(this.kanwa, RADAR.szer * E.s, RADAR.wys * E.s, E.dpr), G = this.H.gracz(); g.translate(RADAR.szer / 2 * E.s, RADAR.wys * E.s); g.scale(E.s, E.s);
    this.H.pole2d.radar(g, this.H.wejscieRadaru(), this.W.okrety, this.P); if (!G || this.H.podroz()) return;
    const stan = (n, v, k, x) => { const w = tekst(g, n, x, -219, 15, B.kosc, 600, 'left', 2.6, 6); klocki(g, x + w + 8, -229, 56, 9, v, 5, k, K, 1.8); tekst(g, `${Math.round(v * 100)}%`, x + w + 74, -219, 15, B.kosc, 600, 'left', 2.6, 6); };
    if (G.tarczaMax > 0) stan('Tarcza', G.tarcza / G.tarczaMax, B.tarcza, -152); stan('Kadłub', G.zniszczony ? 0 : G.hp / G.maxHp, B.kosc, 6);
  }

  // ---- podpisy
  _odswiez() {
    const W = this.W, gotowe = this._wszystkie; gotowe.forEach((n, i) => { if (this.zaz[i] > n) this.zaz[i] = n; });
    const wolne = suma(gotowe), ile = suma(this.zaz), blok = W.blokada(), leca = W.wDrodze.length, moze = wolne > 0 && !blok; if (this.rysuje && !moze) this._rysowanie(false);
    wstaw(this.tyt, blok ? BLOKADA[blok] : this.rysuje ? 'Narysuj na polu bitwy linię, na której ma stanąć flota' : wolne ? 'Przeciągnij okręt na pole bitwy albo na radar' : leca ? 'Wszystkie okręty są w drodze' : 'Rezerwa jest pusta');
    W.typy.forEach((t, i) => {
      const { el, k, p } = this.karty[i], z = this.zaz[i], g = gotowe[i], stracone = W.ile(t, 'stracony'); el.classList.toggle('wyb', z > 0); el.classList.toggle('brak', !g || !!blok);
      wstaw(k, g ? `${OPIS[t.klucz].klasa}<b>${t.przylot} s</b>` : W.ile(t, 'leci') ? 'w drodze' : stracone === t.ile ? 'stracone' : 'na polu bitwy');
      let h = ''; for (let n = 0; n < t.ile; n++) h += `<i class="${n < z ? 'z' : n < g ? '' : n < t.ile - stracone ? 'b' : 's'}"></i>`; wstaw(p, h);
    });
    this.do.disabled = this.rys.disabled = !moze; const L = moze ? this._wybrani() : null;
    wstaw(this.do.querySelector('span'), L ? `${okretow(L.length)}${ile ? ' z zaznaczonych' : ''}, ostatni za ${Math.round(W.zaIle(L))} s` : blok ? BLOKADA[blok] : 'Nikt nie czeka w rezerwie');
    wstaw(this.rys.querySelector('.w span'), this.rysuje ? 'Esc: zrezygnuj' : 'Linia na polu bitwy'); this.rys.setAttribute('aria-pressed', String(this.rysuje));
    this._kafle(leca);
  }
  /** Skrzydło: jeden trwały kafel na okręt, bo podmieniony w trakcie kliknięcia gubiłby je. */
  _kafle(leca) {
    const L = this.W.skrzydlo, bok = (y) => 256 - y * K, dol = GH + 6;
    for (let i = this.kafle.length; i < L.length; i++) {
      const el = document.createElement('div'), y = Math.floor(i / 3) * (TH + 5); el.className = 'wrz'; el.style.cssText = `left:${U((bok(dol + y + TH) + (i % 3) * TW).toFixed(1))};bottom:${U(y)}`;
      el.innerHTML = `<span class="nz"></span><span class="pa"><i></i><i></i></span><span class="ro">${ROZKAZY.map(([r, n]) => `<button tabindex="-1" data-a="rozkaz" data-rozkaz="${r}">${n}</button>`).join('')}</span>`;
      const [t, k] = el.querySelectorAll('.pa i'); this.skrzydlo.appendChild(el); this.kafle.push({ el, nz: el.querySelector('.nz'), t, k, guziki: [...el.querySelectorAll('button')] });
    }
    this.kafle.forEach((F, i) => {
      const q = L[i]; F.el.hidden = !q; if (!q) return; const e = q.id === null ? null : this.H.encja(q.id), kad = e ? e.hp / e.maxHp : 1;
      wstaw(F.nz, `${OPIS[q.klucz].nazwa} ${q.numer}`); F.t.style.cssText = `--v:${e?.tarczaMax > 0 ? Math.round(100 * e.tarcza / e.tarczaMax) : 0}%;--c:${B.tarcza}`; F.k.style.cssText = `--v:${Math.round(100 * kad)}%;--c:${kad < 0.5 ? B.zar : B.kosc}`;
      for (const b of F.guziki) { b.dataset.nr = q.nr; b.disabled = q.stan !== 'stoi'; b.setAttribute('aria-pressed', String(q.stan === 'stoi' && b.dataset.rozkaz === q.rozkaz)); }
    });
    const yN = Math.ceil(L.length / 3) * (TH + 5) + 1; this.wys = dol + yN + 32; this.naglowek.style.cssText = `left:${U((bok(dol + yN + 14) + 6).toFixed(1))};bottom:${U(yN)}`;
    wstaw(this.naglowek, `${L.length ? `<span class="t">${napis(`SKRZYDŁO ${L.length}`, OSTRY)}</span>` : ''}${leca ? '<button tabindex="-1" data-a="odwolaj">Odwołaj lecące</button>' : ''}<button tabindex="-1" data-a="zamknij">G: zamknij</button>`);
  }
}
