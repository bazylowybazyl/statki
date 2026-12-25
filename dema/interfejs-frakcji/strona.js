// STRONA PROPOZYCJI: wybór stylu i ekranu, klawisze jak w grze, widok „obok siebie”.
import { EKRANY, Scena } from './scena.js';
import { Plansza } from './plansza.js';
import { zlozony } from './style/wybor.js';
import { ustawBarwy } from './style/barwy.js';
import terra from './style/terra-nova.js';
import astra from './style/astra.js';
import mars from './style/mars.js';
import zlom from './style/zlomiarze.js';

/** Złożona wersja: jeden interfejs, a frakcje różni kolor. Dalej cztery propozycje, z których powstała. */
const WYBRANE = [{ ...zlozony('mars'), id: 'wybrane', zestaw: 'mars', nazwa: 'Wybrane · Mars' }, { ...zlozony('tn'), id: 'wybrane-tn', zestaw: 'terra-nova', nazwa: 'Wybrane · Terra Nova' }], PROPOZYCJE = [terra, astra, mars, zlom];
const STYLE = [...WYBRANE, ...PROPOZYCJE], $ = (s) => document.querySelector(s), par = new URLSearchParams(location.search);
const sceny = STYLE.map((s) => new Scena(s.zestaw || s.id)), miejsce = $('#plansze');
let widok = par.get('styl') || 'wybrane', plansze = [], jasne = par.get('tlo') === 'jasne', stop = par.has('stop');

/** Widoki z kilkoma planszami: { id: [style] }. Pozostałe wartości `widok` to jeden styl na całym ekranie. */
const GRUPY = { terra: [terra, astra], razem: PROPOZYCJE };
const wWidoku = () => GRUPY[widok] || STYLE.filter((s) => s.id === widok), czynna = () => (GRUPY[widok] ? null : sceny[STYLE.findIndex((s) => s.id === widok)]);
const wSceny = (f) => { for (const s of wWidoku()) f(sceny[STYLE.indexOf(s)]); };
/** Tyle kolumn, żeby plansze 16:9 wyszły jak największe w tym oknie. */
function uloz() {
  document.documentElement.style.setProperty('--pasek', `${$('#pasek').offsetHeight || 0}px`);
  if (!GRUPY[widok]) { miejsce.style.gridTemplateColumns = ''; return; }
  const n = GRUPY[widok].length, gora = $('#pasek').offsetHeight; let naj = [0, 1];
  for (let k = 1; k <= n; k++) { const r = Math.ceil(n / k), w = Math.min((innerWidth - 10 * (k + 1)) / k, (innerHeight - gora - 10 * (r + 1)) / r * 16 / 9); if (w > naj[0]) naj = [w, k]; }
  miejsce.style.gridTemplateColumns = `repeat(${naj[1]}, ${Math.floor(naj[0])}px)`;
}
function pokaz(nowy = widok) {
  ustawBarwy('mars'); widok = nowy; miejsce.replaceChildren(); miejsce.className = GRUPY[widok] ? 'razem' : ''; plansze = []; uloz();
  STYLE.forEach((s, i) => { if (!wWidoku().includes(s)) return; const P = new Plansza(miejsce, s, sceny[i], GRUPY[widok] ? { wirtualna: [1920, 1080] } : {}); P.ustawTlo(jasne); P.mierz(); P.widok.odswiez(); plansze.push(P); });
  pasek();
}
/** Pasek wyboru schowany (sam ekran gry na całym oknie) albo z powrotem. */
function bezPaska(v) { document.body.classList.toggle('bez-paska', v); uloz(); plansze.forEach((P) => P.zmianaRozmiaru()); }
function ekran(id) { for (const S of sceny) if (S.ekran !== id) S.akcja('ekran', id); pasek(); }
function pasek() {
  for (const b of document.querySelectorAll('[data-styl-btn]')) b.setAttribute('aria-pressed', String(b.dataset.stylBtn === widok));
  for (const b of document.querySelectorAll('[data-ekran]')) b.setAttribute('aria-pressed', String(b.dataset.ekran === sceny[0].ekran)); $('#jasne').setAttribute('aria-pressed', String(jasne));
}
const guziki = (L) => L.map((s) => `<button data-styl-btn="${s.id}">${s.nazwa}</button>`).join('');
$('#style').innerHTML = guziki(WYBRANE); $('#dawne').innerHTML = `${guziki(PROPOZYCJE)}<button data-styl-btn="terra">Dwie Terra Novy</button><button data-styl-btn="razem">Wszystkie</button>`;
$('#ekrany').innerHTML = EKRANY.map(([id, n]) => `<button data-ekran="${id}">${n}</button>`).join('');
$('#pasek').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.stylBtn) pokaz(b.dataset.stylBtn); else if (b.dataset.ekran) ekran(b.dataset.ekran); else if (b.id === 'jasne') { jasne = !jasne; for (const P of plansze) { P.ustawTlo(jasne); P.zmianaRozmiaru(); } pasek(); } else if (b.id === 'schowaj') bezPaska(true); b.blur(); });
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key, S0 = sceny[0], E = S0.ekran; let zjedz = true;
  if (/^[1-8]$/.test(k)) wSceny((S) => S.akcja('bron', k)); else if (k === '9') wSceny((S) => S.akcja('system', 'warp'));
  else if (/^[xzvo]$/i.test(k)) wSceny((S) => S.akcja('system', { x: 'skan', z: 'mysliwce', v: 'tarcze', o: 'hiper' }[k.toLowerCase()]));
  else if (/^m$/i.test(k)) ekran(E === 'mapa' ? 'walka' : 'mapa'); else if (/^g$/i.test(k)) ekran(E === 'wezwania' ? 'walka' : 'wezwania'); else if (/^i$/i.test(k)) ekran(E === 'uzbrojenie' ? 'walka' : 'uzbrojenie');
  else if (k === 'Escape' && wWidoku().some((s) => E === 'wezwania' && sceny[STYLE.indexOf(s)].naEsc?.())) zjedz = true;
  else if (k === 'Escape') { if (E === 'walka') bezPaska(false); else ekran('walka'); } else if (/^h$/i.test(k)) bezPaska(!document.body.classList.contains('bez-paska'));
  else if (k === 'Tab') wSceny((S) => S.akcja('nastepnyCel')); else if (/^[nb]$/i.test(k)) wSceny((S) => S.akcja('nastepneMiejsce', /n/i.test(k) ? 1 : -1));
  else if (k === 'Enter') wSceny((S) => (E === 'uzbrojenie' && S.naZamien ? S.naZamien() : E === 'wezwania' && S.naWezwij ? S.naWezwij() : E === 'mapa' && S.naLec ? S.naLec() : S.akcja({ wezwania: 'wezwij', uzbrojenie: 'zamien' }[E] || 'lec'))); else zjedz = false;
  if (zjedz) e.preventDefault();
});
addEventListener('resize', () => { uloz(); plansze.forEach((P) => P.zmianaRozmiaru()); });
let ost = 0;
function klatka(t) { const dt = Math.min(.05, (t - ost) / 1000 || 0); ost = t; if (!stop) krok(dt); requestAnimationFrame(klatka); }
function krok(dt) { const S = new Set(plansze.map((P) => P.S)); for (const s of S) s.krok(dt); for (const P of plansze) P.krok(dt); if (sceny[0].ekran !== krok.ekran) { krok.ekran = sceny[0].ekran; } if (!GRUPY[widok]) { const E = czynna().ekran; for (const s of sceny) if (s.ekran !== E) s.akcja('ekran', E); if (E !== krok.byl) { krok.byl = E; pasek(); } } }
const poczatek = par.get('ekran'); if (poczatek) for (const S of sceny) S.akcja('ekran', poczatek);
if (par.has('bez-paska')) document.body.classList.add('bez-paska');
pokaz(widok); requestAnimationFrame(klatka);
/** Hak narzędzi zrzutów: zegar pod kontrolą i dostęp do scen. */
window.__ui = { sceny, plansze: () => plansze, krok: (dt, n = 1) => { for (let i = 0; i < n; i++) krok(dt); }, stop: (v) => { stop = v; }, pokaz, ekran, czcionki: () => document.fonts.ready };
