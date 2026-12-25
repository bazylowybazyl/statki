// ============================================================
// NOWA GRA — EKRAN MAPY UKŁADU (DOM i kanwa 2D nad sceną 3D): podpisy, orbity, trasa, linijka odległości, karta celu, mysz.
//
// Obraz planet rysuje karta (`scena.js`), tu jest wszystko, co się czyta. Rzut jest wspólny (`kamera.js`), więc podpis leży na ciele.
// LINIJKA na dole pokazuje odległości od Słońca bez ściskania, a klamra na niej kawałek układu, który widać teraz na ekranie.
// Podpisy razem z kreskami nie nachodzą na siebie: ważniejszy (okręt, cel, ciało pod kursorem) zajmuje miejsce pierwszy.
// Sama mapa niczego nie rozstrzyga: `haki` { wybierz(id), lec(), przerwij(), obok(±1), ja(), caly(), kolko(d), obroc(dx, dy), zamknij() }.
// ============================================================
import { C, B, OBW, STRONA } from '../interfejs/barwy.js';
import { U, ciecie, utworzSekcje } from '../interfejs/arkusz.js';
import { napis } from '../interfejs/kroj.js';
import { naTekst } from '../interfejs/liczby.js';
import { godlo, granice, odcinek, plotno, skos, szerTekstu, tekst, wielokat, wstaw } from '../interfejs/rysik.js';
import { ksiezyceTekst, nazwaGrupy } from './dane.js';
import { nowyRzut } from './kamera.js';
import { zasiegKadru } from './widoki.js';

const CIEN = `text-shadow:0 0 ${U(4)} #060204,0 0 ${U(2)} #060204,0 0 ${U(8)} #060204`;
const css = `
.mapa *{box-sizing:border-box}.mapa .pole{position:absolute;inset:0;cursor:grab;touch-action:none}.mapa .pole.lapie{cursor:grabbing}.mapa .pole.cel{cursor:pointer}
.mapa .karta{position:absolute;right:calc(var(--mx) + ${U(40)});bottom:${U(36)};width:${U(500)};pointer-events:none}.mapa .karta button{pointer-events:auto}
.mapa .karta>.n{font-size:${U(50)};line-height:1;white-space:nowrap;filter:drop-shadow(0 0 ${U(5)} #060204)}
.mapa .karta>.o{margin:${U(16)} 0 ${U(18)};display:grid;grid-template-columns:auto 1fr;gap:${U(4)} ${U(16)};font-size:${U(18)};line-height:1.25;${CIEN}}.mapa .karta>.o span{color:#e6cbc0}.mapa .karta>.o b{font-weight:600}
.mapa .karta>.u{position:absolute;left:0;bottom:100%;margin-bottom:${U(14)};font-size:${U(19)};font-weight:600;color:#ffb55e;${CIEN}}
.mapa .wielki{height:${U(92)}}.mapa .wielki .n.maly{font-size:${U(22)};color:#e6cbc0}
.mapa .gorny{position:absolute;left:calc(var(--mx) + ${U(40)});bottom:${U(150)};display:flex;align-items:center;gap:${U(8)}}
.mapa .kto{position:absolute;left:calc(var(--mx) + ${U(40)});top:${U(32)};font-weight:600;color:#e6cbc0;white-space:nowrap;${CIEN}}.mapa .kto::before{content:'';position:absolute;inset:${U(-46)} ${U(-70)} ${U(-46)} ${U(-90)};background:radial-gradient(closest-side,rgba(6,2,4,.82),rgba(6,2,4,.6) 55%,rgba(6,2,4,0));pointer-events:none}
.mapa .kto button{position:relative;margin-right:${U(22)}}.mapa .kto button:hover{color:#fff}
.mapa .kl{display:inline-block;min-width:${U(26)};height:${U(26)};line-height:${U(27)};text-align:center;padding:0 ${U(9)};margin-right:${U(7)};background:#5a0d1c;color:#ffb55e;text-shadow:none;${ciecie(26)}}.mapa .kto button:hover .kl{background:#a02239}
`;
const HTML = `<div class="pole"></div><canvas></canvas><div class="kto"><button data-a="wroc"><span class="kl">Esc</span>Wróć</button><button data-a="b"><span class="kl">B</span>Poprzedni cel</button><button data-a="n"><span class="kl">N</span>Następny cel</button></div>
<div class="gorny"><button class="segm" data-a="ja">Mój okręt</button><button class="segm" data-a="caly">Cały układ</button></div>
<div class="karta"><div class="u"></div><div class="n"></div><div class="o"></div><button class="wielki" data-a="lec"><span class="w"><span class="n"></span><span class="k">Enter</span></span></button></div>`;

/** Prostokąty bez alokacji: zajęte miejsca i kreski podpisów. */
class Prostokaty {
  constructor() { this.t = new Float64Array(4 * 160); this.n = 0; }
  dodaj(a, b, c, d) { if (this.n < this.t.length) { this.t[this.n++] = a; this.t[this.n++] = b; this.t[this.n++] = c; this.t[this.n++] = d; } }
  styka(a, b, c, d) { const t = this.t; for (let i = 0; i < this.n; i += 4) if (t[i] < c && t[i + 2] > a && t[i + 1] < d && t[i + 3] > b) return true; return false; }
}
const WYS_MALE = [16, 34, 56], WYS = [30, 56, 84, 112, 142, 176];
/** Podpis dużej tarczy zaczyna się na jej skraju, 41° w prawo od góry. */
const SKOS_X = Math.sin(0.72), SKOS_Y = Math.cos(0.72), przy = (q, e, r) => { const a = e.x - q.x, b = e.y - q.y; return a * a + b * b < r * r; };
const zaokraglij = (km) => (km < 1000 ? `${naTekst(km, km < 1 ? 1 : 0)} km` : km < 1e6 ? `${naTekst(km / 1000)} tys. km` : `${naTekst(km / 1e6)} mln km`);

export class EkranMapy {
  /** Stan mapy `S` (`modul.js`): M, K — kamera, R — rozstaw, cele, ja [km], cel — id wybranego, podroz, slad, postep, grupy, uwaga, nisko. */
  constructor(S, haki) {
    this.S = S; this.nad = null; this.t = 0; this.linijka = []; this.pudla = []; this.e = nowyRzut(); this.zaj = new Prostokaty(); this.nogi = new Prostokaty(); this.pula = []; this.ile = 0; this._pisze = false; this._guzik = '';
    const O = this.sekcja = utworzSekcje('mapa', css), el = O.el; el.innerHTML = HTML; this.E = O.ekran; this.haki = haki;
    const $ = (q) => el.querySelector(q); this.pole = $('.pole'); this.kanwa = $('canvas'); this.nazwa = $('.karta>.n'); this.opis = $('.karta>.o'); this.uwaga = $('.karta>.u'); this.guzik = $('.wielki'); this.napisGuzika = $('.wielki .n');
    this._mysz(this.pole, haki);
    el.addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.a; if (a === 'lec') { if (S.podroz) haki.przerwij(); else haki.lec(); } else if (a === 'wroc') haki.zamknij(); else if (a === 'n' || a === 'b') haki.obok(a === 'n' ? 1 : -1); else if (a) haki[a](); });
  }
  get margines() { return Math.max(0, this.E.x0 * 0.42); }
  pokaz(wl) { this.sekcja.pokaz(wl); this.nad = null; this.nazwa._h = null; this._guzik = ''; }

  // ---- mysz: przeciąganie obraca, kółko oddala, klik w ciało, w jego nazwę albo w linijkę wybiera cel
  _mysz(pole, haki) {
    let ruch = null;
    pole.addEventListener('pointerdown', (e) => { if (e.button) return; ruch = { x: e.clientX, y: e.clientY, szedl: 0 }; pole.classList.add('lapie'); try { pole.setPointerCapture(e.pointerId); } catch { /* zdarzenie z narzędzia */ } });
    pole.addEventListener('pointermove', (e) => {
      const x = e.clientX, y = e.clientY;
      if (ruch) { const dx = x - ruch.x, dy = y - ruch.y; ruch.szedl += Math.sqrt(dx * dx + dy * dy); if (ruch.szedl > 4) haki.obroc(dx, dy); ruch.x = x; ruch.y = y; return; }
      this.nad = this.trafiony(x, y); pole.classList.toggle('cel', !!this.nad);
    });
    pole.addEventListener('pointerup', (e) => { const r = ruch; ruch = null; pole.classList.remove('lapie'); if (r && r.szedl <= 4) { const id = this.trafiony(e.clientX, e.clientY); if (id) haki.wybierz(id); } });
    pole.addEventListener('pointercancel', () => { ruch = null; pole.classList.remove('lapie'); }); pole.addEventListener('pointerleave', () => { this.nad = null; });
    pole.addEventListener('wheel', (e) => { e.preventDefault(); haki.kolko(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false });
  }
  /** Id celu pod punktem ekranu albo null. */
  trafiony(x, y) {
    for (const q of this.pudla) if (x > q.a && x < q.c && y > q.b && y < q.d) return q.id;
    for (const q of this.linijka) if (Math.abs(x - q.x) < q.w && Math.abs(y - q.y) < q.h) return q.id;
    const { S, e } = this; let n = null, d = Infinity;
    for (const c of S.cele.lista) { S.K.rzut(c.p[0], c.p[1], c.p[2], e); const r = Math.max(S.M.poId[c.id]?.px || 0, 16 * this.E.s), a = e.x - x, b = e.y - y; if (e.przed && a * a + b * b < r * r && e.d < d) { d = e.d; n = c.id; } }
    return n;
  }

  // ---- karta celu
  karta() {
    const { S } = this, c = S.cele.poId[S.cel]; if (!c) return;
    const b = S.M.poId[c.id], n = this.nazwa, nazwa = napisz(c.nazwa);
    if (n._id !== c.id || n._h === null) { n._id = c.id; n._h = null; wstaw(n, nazwa); n.style.fontSize = ''; const w = n.firstElementChild?.getBoundingClientRect().width || 0, m = n.getBoundingClientRect().width; if (w > m && m) n.style.fontSize = U((50 * m / w).toFixed(2)); }
    wstaw(this.opis, wiersz('Odległość', c.tekst) + (c.R ? wiersz('Średnica', `${naTekst(c.R < 100 ? 2 * c.R : Math.round(c.R / 5) * 10)} km`) : '') + wiersz('Na miejscu', c.opis) + (b?.ksiezyce.length ? wiersz('Księżyce', ksiezyceTekst(b.ksiezyce)) : ''));
    wstaw(this.uwaga, S.uwaga);
    const jest = !S.podroz && S.cele.naMiejscu(c), t = S.podroz ? 'PRZERWIJ' : jest ? 'NA MIEJSCU' : S.nisko ? `WZNIEŚ SIĘ NA ${S.nisko} KM` : 'TRAVEL TO';
    if (t === this._guzik) return; this._guzik = t;
    const G = this.guzik, stoi = !S.podroz && (jest || S.nisko > 0); G.classList.toggle('trwa', !!S.podroz); G.disabled = stoi; G.querySelector('.k').style.visibility = stoi ? 'hidden' : ''; this.napisGuzika.classList.toggle('maly', t.length > 12); wstaw(this.napisGuzika, napisz(t));
  }

  // ---- rysunek nad planetami
  rysuj(dt) {
    const { S, E, e } = this, { M, K, R } = S, s = E.s, g = plotno(this.kanwa, E.W, E.H, E.dpr); this.t += dt; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const c of M.ciala) { K.rzut(c.p[0], c.p[1], c.p[2], c.e ??= nowyRzut()); }
    const cel = S.cele.poId[S.podroz ? S.podroz.cel.id : S.cel], wybrany = S.cele.poId[S.cel], dom = wybrany?.dom?.id, blisko = granice(1.6 - K.odl / (3e4 * M.skala.ciala), 0, 1);
    for (const c of M.ciala) if (!c.matka) { const wyb = c.id === S.cel || c.id === dom; g.lineWidth = (wyb ? 1.7 : 1.25) * s; g.strokeStyle = wyb ? B.zar : B.kosc; g.globalAlpha = (wyb ? 0.62 : 0.24) * (1 - blisko * 0.45); this._orbita(g, c.r); }
    g.globalAlpha = 1; if (cel) this._trasa(g, s, cel);
    this._podpisy(g, s, e, R); this._podzialka(g, s, cel);
  }
  /** Łamana przerywa się za okiem, daleko poza oknem i za tarczą ciała. */
  _punkt(g, x, y, z) {
    const { e, E } = this; this.S.K.rzut(x, y, z, e); const ok = e.przed && e.x > -4000 && e.x < E.W + 4000 && e.y > -4000 && e.y < E.H + 4000 && !this.S.R.zaslania(e);
    if (ok) { if (this._pisze) g.lineTo(e.x, e.y); else g.moveTo(e.x, e.y); } this._pisze = ok;
  }
  /** Orbita: gęsto przy oku, rzadko po drugiej stronie układu. */
  _orbita(g, r) {
    const o = this.S.K.oko, a = Math.atan2(o[1], o[0]), h = Math.sqrt(o[0] * o[0] + o[1] * o[1]) - r, d = Math.min(0.05, Math.max(400 * this.S.M.skala.orbity, Math.sqrt(h * h + o[2] * o[2])) / r * 0.12);
    if (!(d > 0)) return;      // bez liczby pętla niżej nie miałaby końca
    g.beginPath();
    for (const zn of ZNAKI) { this._pisze = false; this._punkt(g, Math.cos(a) * r, Math.sin(a) * r, 0); for (let x = d, dalej = true; dalej; x = Math.min(x * 1.08, x + 0.035)) { if (x >= Math.PI) { x = Math.PI; dalej = false; } this._punkt(g, Math.cos(a + zn * x) * r, Math.sin(a + zn * x) * r, 0); } }
    g.stroke();
  }
  /** Droga do celu: w podróży prawdziwa trasa (za okrętem ciągła, przed nim płynące kreski), poza nią prosta z miejsca okrętu. */
  _trasa(g, s, cel) {
    const { S } = this, { ja, M } = S, P = S.podroz, b = M.poId[cel.id];
    if (P) {
      if (!S.trasa.length) return; const L = S.slad.punkty;
      const za = () => { g.beginPath(); this._pisze = false; for (let i = 0; i < L.length; i++) this._odcinek(g, L[i], L[i + 1] ?? ja); }, przed = () => { g.beginPath(); this._pisze = false; let o = ja; for (let i = Math.max(0, P.i | 0); i < S.trasa.length; i++) { this._odcinek(g, o, S.trasa[i]); o = S.trasa[i]; } };
      za(); this._obwodka(g, s); g.lineWidth = 2.3 * s; g.strokeStyle = B.zar; g.globalAlpha = 0.55; g.stroke(); g.globalAlpha = 1; przed(); this._kreski(g, s); return;
    }
    const x = cel.p[0] - ja[0], y = cel.p[1] - ja[1], z = cel.p[2] - ja[2], d = Math.sqrt(x * x + y * y + z * z); if (d < Math.max(2000 * M.skala.ciala, 3 * cel.R)) return;
    const k = Math.max(0, 1 - (b?.rys || 0) * 1.03 / d); _k[0] = ja[0] + x * k; _k[1] = ja[1] + y * k; _k[2] = ja[2] + z * k; g.beginPath(); this._pisze = false; this._odcinek(g, ja, _k); this._kreski(g, s);
  }
  _odcinek(g, a, b) { for (let i = 0; i <= 80; i++) { const k = i / 80, e = k * k * (3 - 2 * k); this._punkt(g, a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e); } }
  _obwodka(g, s) { g.setLineDash(BEZ_KRESEK); g.lineWidth = 5 * s; g.strokeStyle = OBW; g.globalAlpha = 0.7; g.stroke(); g.globalAlpha = 1; }
  _kreski(g, s) { this._obwodka(g, s); _kreski[0] = 13 * s; _kreski[1] = 8 * s; g.setLineDash(_kreski); g.lineDashOffset = -this.t * 34 * s; g.lineWidth = 2.3 * s; g.strokeStyle = B.zar; g.stroke(); g.setLineDash(BEZ_KRESEK); }

  _podpis(id, x, y, px, waga, n, d) { const q = this.pula[this.ile] ??= { licz: new Int32Array(3) }; this.ile++; q.licz.fill(0); q.id = id; q.x = x; q.y = y; q.px = px; q.waga = waga; q.n = n; q.d = d; q.wyb = q.ja = q.maly = false; q.widac = true; q.strona = ''; q.grup = 0; return q; }
  _zbierz(s, e, R) {
    const { S, E } = this, { M, K, ja, cele } = S; this.ile = 0; K.rzut(ja[0], ja[1], ja[2], e); const jx = e.x, jy = e.y, jp = e.przed; let przyMnie = '';
    const mojeWidac = jp && !R.zaslania(e, 0.99), dom = S.dom?.id;
    for (const c of cele.lista) {
      const b = M.poId[c.id], wyb = c.id === S.cel, nad = c.id === this.nad, z = c.dom; K.rzut(c.p[0], c.p[1], c.p[2], e); if (!e.przed || e.x < -60 || e.x > E.W + 60 || e.y < -60 || e.y > E.H + 60) continue;
      const px = b?.px || 0, matka = M.poId[b?.matka]; if (z && z.px < 40 * s) continue;
      if (matka) { const a = e.x - matka.e.x, h = e.y - matka.e.y, w = (wyb || nad ? 8 : 70) * s; if (a * a + h * h < w * w) continue; }
      if (c.id === 'pas' && !wyb && !nad && K.odl > 7e5 * M.skala.orbity) continue;
      const a = e.x - jx, h = e.y - jy; if (!wyb && px < 14 * s && a * a + h * h < 256 * s * s) { przyMnie = c.nazwa; continue; }     // okręt stoi przy tym ciele: jeden podpis zamiast dwóch
      if (R.zaslania(e, b ? 1 - (b.rys + 1) / Math.max(b.dal, b.rys * 1.001) : 0.99) || (px > E.H * 0.3 && !wyb && !nad && c.id !== dom) || (wyb && px > E.H * 0.2)) continue;
      this._podpis(c.id, e.x, e.y, px, (wyb ? 0 : nad ? 1 : 2) + e.d * 1e-9, c.nazwa, c.tekst).wyb = wyb;
    }
    const q = this._podpis(null, jx, jy, 7 * s, -1, 'Mój okręt', S.podroz ? S.doCelu : przyMnie); q.ja = true; q.widac = mojeWidac; if (!jp) this.ile--;
    for (const c of M.ciala) for (const k of c.ksiezyce) if (k.widac) { K.rzut(k.p[0], k.p[1], k.p[2], e); if (e.przed && !R.zaslania(e)) this._podpis(null, e.x, e.y, k.px, 5, k.nazwa, '').maly = true; }
    // okręty świata: przy graczu i przy małym ciele idą do jego podpisu, dalej mają własny; grupy w jednym miejscu dzielą jeden podpis
    const odDalszych = this.ile;
    for (let i = 0; i < S.ileGrup; i++) {
      const G = S.grupy[i]; K.rzut(G.p[0], G.p[1], G.p[2], e); if (!e.przed) continue; let w = jp && przy(q, e, 22 * s) ? q : null;
      for (let j = 0; j < this.ile && !w; j++) { const o = this.pula[j]; if (!o.ja && !o.maly && o.px < 40 * s && przy(o, e, o.px + (o.id ? 14 : 22) * s)) w = o; }
      if (!w && e.x > 0 && e.x < E.W && e.y > 0 && e.y < E.H && !R.zaslania(e)) { w = this._podpis(null, e.x, e.y, 0, 4, G.nazwa, ''); w.strona = G.strona; }
      if (w) { const k = KTO.indexOf(G.strona); if (!w.licz[k]) w.grup++; w.licz[k] += G.ile; }
    }
    for (let j = odDalszych; j < this.ile; j++) {
      const w = this.pula[j]; if (w.grup > 1) { w.n = 'Okręty'; if (w.licz[0]) w.strona = 'wrog'; continue; }
      const n = w.licz[KTO.indexOf(w.strona)]; w.grup = 0; if (n > 1) w.n = nazwaGrupy(w.strona, n);
    }
  }

  _podpisy(g, s, e, R) {
    this._zbierz(s, e, R); const { S, E, zaj, nogi } = this, mx = this.margines, L = this.pula, n = this.ile; zaj.n = nogi.n = 0; this.pudla.length = 0;
    zaj.dodaj(E.W - mx - 560 * s, E.H - 330 * s, E.W, E.H); zaj.dodaj(0, E.H - 190 * s, E.W - mx - 540 * s, E.H);
    for (let i = 0; i < n; i++) { const q = L[i], r = Math.max(q.px, 6 * s), duza = q.px > 46 * s; q.bx = q.x + (duza ? q.px * SKOS_X : 0); q.by = q.y - q.px * (duza ? SKOS_Y : 1) - 3 * s; if (r < 80 * s) zaj.dodaj(q.x - r, q.y - r, q.x + r, q.y + r); }
    for (let i = 1; i < n; i++) { const q = L[i]; let j = i - 1; while (j >= 0 && L[j].waga > q.waga) { L[j + 1] = L[j]; j--; } L[j + 1] = q; }
    for (let i = 0; i < n; i++) {
      const q = L[i], m = q.maly || q.strona !== '', nad = q.id !== null && q.id === this.nad, px = (m ? 15 : q.wyb || nad ? 21 : 17.5) * s, sz = Math.max(szerTekstu(g, q.n, px), q.d ? szerTekstu(g, q.d, 14.5 * s) : 0, q.grup * 34 * s) + 6 * s, wy = ((q.d ? 35 : 18) + (q.grup ? 20 : 0)) * s;
      const { bx, by } = q; let x = 0, y = 0, strona = 0;
      // najpierw miejsce, którego nie przetnie żadna kreska (także podpisów, które dopiero staną), potem coraz luźniej
      szukaj: for (let luz = 0; luz < (m ? 2 : 3); luz++) for (const h of m ? WYS_MALE : WYS) for (const zn of ZNAKI) {
        x = zn > 0 ? bx + 7 * s : bx - 7 * s - sz; y = by - (h + (q.grup ? 20 : 0)) * s - 4 * s; const a = x - 3 * s, b = y - 4 * s, c = x + sz, d = y + wy;
        if (a < 6 || c > E.W - 6 || b < 60 * s || zaj.styka(a, b, c, d) || (luz < 2 && (nogi.styka(bx - 2.5 * s, y, bx + 2.5 * s, by - 6 * s) || nogi.styka(a, b, c, d)))) continue;
        if (luz < 1) { let j = i + 1; while (j < n && !(!L[j].maly && L[j].bx > a && L[j].bx < c && L[j].by > b)) j++; if (j < n) continue; }
        strona = zn; break szukaj;
      }
      const barwa = q.wyb ? B.zar : q.strona ? STRONA[q.strona] : q.ja || nad ? '#fff' : B.kosc;
      if (q.strona) godlo(g, q.strona, q.x, q.y, 6.2 * s, s, 1, 1.8); else if (q.ja) { if (q.widac) this._okret(g, q.x, q.y, s); } else if (!m && q.px < 9 * s) { g.beginPath(); g.arc(q.x, q.y, q.px + 5 * s, 0, 7); g.lineWidth = 1.4 * s; g.strokeStyle = barwa; g.globalAlpha = 0.8; g.stroke(); g.globalAlpha = 1; }
      if (!strona) continue;
      zaj.dodaj(x - 3 * s, y - 4 * s, x + sz, y + wy); nogi.dodaj(x - 3 * s, y - 4 * s, x + sz, y + wy); nogi.dodaj(bx - 2.5 * s, y, bx + 2.5 * s, by - 6 * s); if (q.id) this.pudla.push({ id: q.id, a: x - 3 * s, b: y - 4 * s, c: x + sz, d: y + wy });
      odcinek(g, bx, by - (q.ja ? 8 * s : 0), bx, y + 2 * s, s, barwa, 1.3, 1.3); const os = strona > 0 ? 'left' : 'right', X = strona > 0 ? x : x + sz;
      tekst(g, q.n, X, y + 13 * s, px, barwa, 600, os, 2.8 * s); if (q.d) tekst(g, q.d, X, y + 30 * s, 14.5 * s, q.wyb ? B.plomien : B.drugi, 600, os, 2.8 * s);
      if (q.grup) { let cx = x + 8 * s; const cy = y + (q.d ? 45 : 28) * s; for (let k = 0; k < 3; k++) if (q.licz[k]) { godlo(g, KTO[k], cx, cy, 5 * s, s, 1, 1.6); tekst(g, `${q.licz[k]}`, cx + 9 * s, cy + 5 * s, 14.5 * s, STRONA[KTO[k]], 600, 'left', 2.6 * s); cx += 34 * s; } }
    }
  }
  /** Własny okręt: biały krąg z klinem. */
  _okret(g, x, y, s) {
    g.beginPath(); g.arc(x, y, 10 * s, 0, 7); g.lineWidth = 5 * s; g.strokeStyle = OBW; g.stroke(); g.lineWidth = 2.2 * s; g.strokeStyle = '#fff'; g.stroke();
    for (let i = 0; i < 8; i += 2) { _klin[i] = x + KLIN[i] * s; _klin[i + 1] = y + KLIN[i + 1] * s; } wielokat(g, _klin); g.fillStyle = B.zar; g.fill();
  }

  /** Linijka odległości od Słońca i podziałka kilometrów dla miejsca, na które patrzy kamera. */
  _podzialka(g, s, cel) {
    const { S, E } = this, { M, K, ja } = S, mx = this.margines, x0 = mx + 44 * s, x1 = E.W - mx - 600 * s, y = E.H - 62 * s, X = (r) => x0 + (x1 - x0) * Math.min(1, r / (M.zasieg * 1.012)), ra = (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1]), wyb = S.cele.poId[S.cel]; this.linijka.length = 0;
    const cien = g.createLinearGradient(0, E.H - 170 * s, 0, E.H); cien.addColorStop(0, C('rgba(6,2,4,0)')); cien.addColorStop(0.6, C('rgba(6,2,4,.62)')); cien.addColorStop(1, C('rgba(6,2,4,.8)')); g.fillStyle = cien; g.fillRect(0, E.H - 170 * s, E.W, 170 * s);
    g.fillStyle = C('rgba(255,240,230,.4)'); g.fillRect(x0, y - 0.8 * s, x1 - x0, 1.6 * s); g.fillStyle = C('rgba(214,170,140,.34)'); skos(g, X(M.pas.od), y - 5 * s, X(M.pas.dokad) - X(M.pas.od), 10 * s); g.fill();
    { const z = zasiegKadru(K), sr = ra(K.cel), a = X(Math.max(0, sr - z)), b = X(sr + z), w = Math.max(5 * s, b - a), x = (a + b) / 2 - w / 2; g.fillStyle = C('rgba(255,240,230,.13)'); g.fillRect(x, y - 15 * s, w, 30 * s); g.fillStyle = B.kosc; g.fillRect(x, y - 15 * s, 1.6 * s, 30 * s); g.fillRect(x + w - 1.6 * s, y - 15 * s, 1.6 * s, 30 * s); }
    if (cel) { const a = X(ra(S.podroz ? S.slad.punkty[0] ?? ja : ja)), b = X(ra(cel.p)); if (Math.abs(a - b) > 2) { g.fillStyle = B.zar; g.fillRect(Math.min(a, b), y - 2 * s, Math.abs(b - a), 4 * s); } }
    g.beginPath(); g.arc(x0, y, 6 * s, 0, 7); g.fillStyle = '#ffd89a'; g.fill(); let gora = true;
    for (const c of M.poKolei) {
      const x = X(c.r), jasna = c.id === S.cel || wyb?.dom === c, barwa = jasna ? B.zar : this.nad === c.id ? '#fff' : B.kosc; g.fillStyle = OBW; skos(g, x - 4.4 * s, y - 10.5 * s, 8.8 * s, 21 * s); g.fill(); g.fillStyle = barwa; skos(g, x - 2.6 * s, y - 8.5 * s, 5.2 * s, 17 * s); g.fill();
      this._naLinijce(g, s, c.id, c.nazwa, x, gora, y, barwa); gora = !gora;
    }
    this._naLinijce(g, s, 'pas', 'Pas asteroid', X((M.pas.od + M.pas.dokad) / 2), false, y, S.cel === 'pas' ? B.zar : this.nad === 'pas' ? '#fff' : C('#d9b3a2'));
    { const x = X(ra(ja)); g.beginPath(); g.moveTo(x, y - 9 * s); g.lineTo(x - 7 * s, y - 21 * s); g.lineTo(x + 7 * s, y - 21 * s); g.closePath(); g.lineWidth = 4 * s; g.strokeStyle = OBW; g.stroke(); g.fillStyle = '#fff'; g.fill(); }
    const kmNaPx = K.dal / K.f, chce = 210 * s * kmNaPx, rzad = 10 ** Math.floor(Math.log10(chce)), v = (5 * rzad <= chce ? 5 : 2 * rzad <= chce ? 2 : 1) * rzad, w = v / kmNaPx, xs = mx + 262 * s, ys = E.H - 158 * s;
    g.fillStyle = OBW; g.fillRect(xs - 2 * s, ys - 9 * s, w + 4 * s, 13 * s); g.fillStyle = B.kosc; g.fillRect(xs, ys - s, w, 2.4 * s); g.fillRect(xs, ys - 7 * s, 2.4 * s, 8 * s); g.fillRect(xs + w - 2.4 * s, ys - 7 * s, 2.4 * s, 8 * s); tekst(g, zaokraglij(v), xs + w + 10 * s, ys + 3 * s, 16 * s, B.kosc, 600, 'left', 2.6 * s);
  }
  _naLinijce(g, s, id, n, x, gora, y, barwa) { const w = tekst(g, n, x + (id === 'pas' ? 0 : gora ? 5 : -5) * s, y + (gora ? -25 : 35) * s, 16 * s, barwa, 600, 'center', 2.4 * s); this.linijka.push({ id, x, y: y + (gora ? -16 : 18) * s, w: Math.max(15 * s, w / 2 + 5 * s), h: 25 * s }); }
}
const napisz = (t) => napis(t.toLocaleUpperCase('pl'), 'ostry'), wiersz = (a, b) => `<span>${a}</span><b>${b}</b>`;
/** Kolejność znaków okrętów w podpisie. */
const KTO = ['wrog', 'neutralny', 'swoj'], ZNAKI = [1, -1], BEZ_KRESEK = [], KLIN = [0, -5.5, 4.6, 4.4, 0, 2, -4.6, 4.4], _klin = new Float64Array(8), _kreski = [0, 0], _k = [0, 0, 0];
