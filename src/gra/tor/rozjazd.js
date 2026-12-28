// ROZJAZDY TORU W GRZE: wybór kierunku na zwrotnicy, znak przed nią i ruch iglicy. Stan jazdy to migawka `fiz.torStan`, tu jest tylko to, co widzi
// i naciska gracz. Logika (`krokRozjazdu`, `opisRozjazdu`) jest czysta, DOM ma `utworzZnak`.
//
// Bez wyboru platforma z miasta A jedzie do Palma Nova ('zjazd'). E przełącza na pętlę powrotną ('prosto', obwód) i z powrotem, od startu aż do chwili,
// w której iglica musi już stać.
//
// SIEĆ KOLEI (`trasa.siec`): zwrotnice i ich wyjścia podaje `siec21.js`, a kierunek na początek jazdy wynika z celu wybranego na stacji. Są dwie: `rozjazd` przed Palma Nova i `port` na pasie
// powrotnym. Znak pokazuje tylko wyjścia jawne. Trzy ruchome części miasta A liczą się tu dla obrazu: iglice mostu do portu, iglica zejścia spod Bramy i klapa jej kolejki.
import { MOST_POWROTU, S_OBWODU, S_POWROTU, naObwodzie, naPowrocie, nrDrogi } from '../../game/tor21/trasa21.js';
import { nastepnaZwrotnica, odlegloscZwrotnicy } from '../../game/tor21/siec21.js';
import { LUKI } from '../../game/tor21/obwod21.js';
import { pilnujStrefy } from './strefyToru.js';
import { KLAWISZ, OBWODKA, PISMO, SKALA, U, arkuszBarw, ciecie } from './wyglad.js';

export const PRZELACZNIK_ROZJAZDOW = Object.freeze({
  id: 'torRozjazdy', nazwa: 'Rozjazdy i dodatkowe pasy toru', krotko: 'rozjazdy', tryb: 'przeladuj', domyslna: 'wlaczone',
  opis: 'Tor szybkiego ruchu: pasy od strony planety z wielkim pasem z naprzeciwka, zwrotnica przed Palma Nova z obwodem na burcie, a w mieście mieszkalnym kolej na lewym pokładzie, tunel pod miastem i powrót do portu. Wyłączone: zostaje sam tor od Bramy do Palma Nova.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wlaczone', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wylaczone', etykieta: 'wyłączone' })])
});

export const ROZJAZD = Object.freeze({
  znak: 11,            // [s] przed zwrotnicą pojawia się znak
  blokada: 2.9,        // [s] tyle przed zwrotnicą kierunek jest już ustalony: iglica musi zdążyć
  blokadaDroga: 9000,  // [m] to samo przy małej prędkości
  ruch: 2.3,           // [s] podnoszenie i opuszczanie iglicy
  napor: 14000,        // [m/s²] najmocniejszy napęd przed zwrotnicą: z postoju platforma dojeżdża szybciej, niż wynika z prędkości
  poRozjezdzie: 1.6,   // [s] znak zostaje jeszcze chwilę
  ruchA: 3, za: 6000   // [s] ruch iglicy zejścia i klapy przy Bramie; [m] tyle za iglicą musi być platforma, zanim ta się ruszy
});

export function utworzStanRozjazdu() {
  return { iglica: 0, ruch: 0, most: 0, ruchMostu: 0, wybor: 'zjazd', klawisz: false, zlecony: null, doZnaku: Infinity, zostalo: Infinity, widac: 0, po: 0, zablokowany: false, czekaj: false,
    pole: 'wybor', id: 'rozjazd', mostPortu: 0, zejscie: 1, klapa: 1, _mostPortu: 0, _zejscie: 1, _klapa: 1, _droga: 0, _v: 0 };
}
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), dojdz = (x, cel, krok) => x + Math.max(-krok, Math.min(krok, cel - x));

/** Wyjścia zwrotnicy `id` na znaku: lewa płyta to jazda prosto, prawa to skręt. `wybor` — kierunek dla rdzenia, `jedz` i `juz` — podpis, gdy można jeszcze zmienić i gdy już nie. */
export const PLYTY = Object.freeze({
  odnoga: Object.freeze([Object.freeze({ wybor: 'glowny', nazwa: 'Tor główny', opis: 'wyjazd z ronda', jedz: 'E  wróć na tor główny', juz: 'wracasz na tor główny' }), Object.freeze({ wybor: 'odnoga', nazwa: 'Przez plecy', opis: 'przełęcz i przewrót', jedz: 'E  jedź przez plecy', juz: 'jedziesz przez przełęcz' })]),
  rondo: Object.freeze([Object.freeze({ wybor: 'glowny', nazwa: 'Tor główny', opis: 'dookoła Ziemi, 90 km/s', jedz: 'E  zostań na torze głównym', juz: 'jedziesz torem głównym' }), Object.freeze({ wybor: 'rondo', nazwa: 'Rondo', opis: 'zjazd na niższy poziom', jedz: 'E  zjedź na rondo', juz: 'zjeżdżasz na rondo' })]),
  lad: Object.freeze([Object.freeze({ wybor: 'zjazd', nazwa: 'Miasta', opis: 'Palma Nova i powrót', jedz: 'E  zostań na trasie do miast', juz: 'jedziesz do miast' }), Object.freeze({ wybor: 'lad', nazwa: 'Na ląd', opis: 'tor główny wokół Ziemi', jedz: 'E  zjedź na ląd', juz: 'zjeżdżasz na ląd' })]),
  rozjazd: Object.freeze([Object.freeze({ wybor: 'zjazd', nazwa: 'Palma Nova', opis: 'jedziesz dalej, prosto', jedz: 'E  jedź do Palma Nova', juz: 'jedziesz do Palma Nova' }), Object.freeze({ wybor: 'prosto', nazwa: 'Powrót', opis: 'do miasta, z którego jedziesz', jedz: 'E  zawróć do miasta', juz: 'wracasz do miasta' })]),
  port: Object.freeze([Object.freeze({ wybor: 'prosto', nazwa: 'Brama', opis: 'dalej pasem, przed miasto', jedz: 'E  dalej, przed Bramę', juz: 'jedziesz przed Bramę' }), Object.freeze({ wybor: 'port', nazwa: 'Port', opis: 'pod miasto, do kanału', jedz: 'E  zjazd do portu', juz: 'zjeżdżasz do portu' })])
});

/** Części toru, które ustępują graczowi jadącemu pod miastem A, i iglice mostu do portu: Q.mostPortu, Q.zejscie, Q.klapa (0…1). Podniesiona iglica zejścia prowadzi ze stacji przy Bramie. */
function ruchPodMiastem(Q, st, trasa, dt) {
  const T = trasa, S = T.siec, nr = st?.trzyma && !T.odcinek(st.s).lad ? nrDrogi(st.s) : -1, jedzie = nr >= 0 && st.v > 0, krok = dt / ROZJAZD.ruchA; if (!S) return;
  const s = nr >= 0 ? T.sRingu(st.s) : 0, K = T.o.krok, u = nr === S.powrot.nr ? st.s - S.powrot.s0 : 0, zPokladu = nr >= 10 || nr === S.glowny.nr;
  const most = (nr === 1 || nr === 2) && st.wyjscie !== 'prosto' || nr === S.powrot.nr && u < MOST_POWROTU.koniec + ROZJAZD.za;
  // zejście spod Bramy zajmuje przęsła 180…191: opuszczone, dopóki platforma z tunelu nie minie go w swoją stronę
  const wTunelu = zPokladu && jedzie || nr === 0 && Q._zejscie < 1 && s < 192 * K + ROZJAZD.za || nr === S.powrot.nr && s > 180 * K - ROZJAZD.za || nr === 1 && most && st.s - S_OBWODU > S.port.u - 4e5;
  Q._mostPortu = dojdz(Q._mostPortu, most ? 1 : 0, dt / ROZJAZD.ruch); Q._zejscie = dojdz(Q._zejscie, wTunelu ? 0 : 1, krok); Q._klapa = dojdz(Q._klapa, nr >= 3 && jedzie || nr === 1 && wTunelu ? 0 : 1, krok);
  Q.mostPortu = gladko(Q._mostPortu); Q.zejscie = gladko(Q._zejscie); Q.klapa = gladko(Q._klapa);
}
/** Zwrotnica sieci przed platformą → Q._droga [m], Q._v — prędkość na niej, Q.id. Bez alokacji. */
function zwrotnicaSieci(Q, st, T) {
  const z = nastepnaZwrotnica(T, st.s);
  if (!z || !PLYTY[z.id]) return false;
  if (Q.id !== z.id) { Q.id = z.id; Q.pole = z.pole; Q.zlecony = null; }
  Q._droga = odlegloscZwrotnicy(T, st.s, z);
  Q._v = z.nr === 1 ? T.siec.port.v : T.limit(z.s - 1);
  return true;
}

/**
 * Krok raz na klatkę: `st` — migawka toru, `klawisz` — czy gracz trzyma klawisz zmiany kierunku. Zwraca kierunek do zlecenia rdzeniowi ('zjazd' | 'prosto')
 * albo null. Zmiana kierunku działa od pierwszej chwili na platformie; po blokadzie klawisz już nic nie robi.
 */
export function krokRozjazdu(Q, st, trasa, dt, klawisz) {
  const wcisniety = klawisz && !Q.klawisz; Q.klawisz = klawisz;
  if (!trasa.obwod) return null;
  ruchPodMiastem(Q, st, trasa, dt);
  // most powrotu podnosi się, gdy platforma rusza z miasta B, 280 km przed nim, a chowa się dopiero za nią
  { const k = dt / ROZJAZD.ruch, cel = st?.trzyma && naPowrocie(st.s) ? 1 : 0; Q.ruchMostu += Math.max(-k, Math.min(k, cel - Q.ruchMostu)); Q.most = gladko(Q.ruchMostu); }
  if (!st?.trzyma) { Q.czekaj = false; Q.zostalo = Infinity; Q.zlecony = null; Q.wybor = 'zjazd'; Q.zablokowany = false; Q.widac = Math.max(0, Q.widac - dt * 4); return krokIglicy(Q, 0, dt); }
  // znak zostaje przez chwilę za zwrotnicą, więc jej numer zmienia się dopiero, gdy zniknie
  const S = trasa.siec, przed = S ? (Q.po > 0 && Q.widac > 0 && Q.po < ROZJAZD.poRozjezdzie ? false : zwrotnicaSieci(Q, st, trasa)) : !naObwodzie(st.s) && st.s < trasa.sRozjazdu, port = Q.id === 'port';
  const droga = S ? (przed ? Q._droga : 0) : trasa.sRozjazdu - st.s;
  const P = PLYTY[Q.id];
  // Do pierwszej zwrotnicy „Dookoła” i „Palma Nova” mają wspólną szynę.
  // Za zwrotnicą rdzeń przywraca domyślną drogę. Znikająca tablica wciąż pokazuje faktyczny wybór gracza.
  if (przed) {
    Q.wybor = Q.id === 'lad' && st.wybor === 'prosto' ? 'zjazd' : st[Q.pole] ?? 'prosto';
    if (Q.wybor !== P[0].wybor && Q.wybor !== P[1].wybor) Q.wybor = P[0].wybor;
  }
  if (Q.zlecony === Q.wybor) Q.zlecony = null;
  // czas z prędkości, z jaką platforma tam dojedzie: przed zwrotnicą hamuje, więc zwykłe dzielenie zaniżałoby go o jedną trzecią
  Q.zostalo = przed ? droga / Math.max(400, (st.v + Math.min(st.v, S ? Q._v : trasa.limit(trasa.sRozjazdu - 1))) / 2) : Infinity;
  // najwcześniejszy możliwy dojazd: pełny napęd od tej prędkości, ale nie szybciej, niż wolno
  const a = ROZJAZD.napor, dojazd = przed ? Math.max(droga / Math.max(1000, trasa.limit(st.s)), (Math.sqrt(st.v * st.v + 2 * a * droga) - st.v) / a) : 0;
  Q.zablokowany = !przed || st.v > 0 && (Math.min(Q.zostalo, dojazd) < ROZJAZD.blokada || droga < ROZJAZD.blokadaDroga);      // na postoju wolno wybierać: platforma ruszy dopiero, gdy iglica stanie (`czekaj`)
  if (S && przed && port && st.v > 1.02 * trasa.limit(st.s, Q.wybor === 'prosto' ? 'port' : 'prosto')) Q.zablokowany = true;      // za szybko, żeby wyhamować przed drugim wyjściem
  let rozkaz = null; if (wcisniety && przed && !Q.zablokowany) rozkaz = Q.zlecony = (Q.zlecony ?? Q.wybor) === P[0].wybor ? P[1].wybor : P[0].wybor;
  Q.po = przed ? 0 : Q.po + dt; const pokaz = przed ? Q.zostalo < ROZJAZD.znak && st.v > 1000 : Q.po < ROZJAZD.poRozjezdzie && Q.widac > 0;
  Q.widac = Math.min(1, Math.max(0, Q.widac + (pokaz ? dt * 3 : -dt * 2.5)));
  // za zwrotnicą nie rusza się pod platformą: na obwodzie stoi podniesiona, w drodze do miasta leży
  const cel = naObwodzie(st.s) || przed && (Q.id === 'rozjazd' || Q.id === 'lad') && (Q.zlecony ?? st.wybor) === 'prosto' ? 1 : 0;
  krokIglicy(Q, cel, dt); Q.czekaj = przed && Q.id === 'rozjazd' && st.v === 0 && droga < 60000 && Q.ruch !== cel;
  return rozkaz;
}
function krokIglicy(Q, cel, dt) { const k = dt / ROZJAZD.ruch; Q.ruch += Math.max(-k, Math.min(k, cel - Q.ruch)); Q.iglica = gladko(Q.ruch); return null; }

/** Nazwa miejsca na obwodzie do napisu przejazdu. */
export function nazwaObwodu(trasa, s) {
  const O = trasa.obwod, u = s - S_OBWODU;
  return u < LUKI.wejscie / 2 ? 'Rozjazd' : u < O.uProstuje + LUKI.przejscie / 2 ? 'Wiraż nad planetą' : u < O.uPowrotu ? 'Powrót na ring' : u < O.uZjazdu ? 'Pas powrotny' : 'Zjazd przed Bramę';
}

/** Nazwa miejsca na drodze z miasta B; za mostem ta sama co na obwodzie. */
export function nazwaPowrotu(trasa, s) {
  const w = s - S_POWROTU, P = trasa.powrot;
  return w < 600 ? 'Stacja Palma Nova' : w < trasa.sKorony - trasa.sRampy ? 'Zjazd pod miasto' : w < trasa.sKorony - trasa.sB ? 'Tunel' : w < P.wPasa ? 'Most na pas powrotny' : 'Pas powrotny';
}

/** Treść znaku: { widac, id (zwrotnica), zjazd — czy świeci lewa płyta, sekundy, uwaga }. */
export function opisRozjazdu(Q, wy) {
  const P = PLYTY[Q.id], wybor = Q.zlecony ?? Q.wybor, lewa = wybor === P[0].wybor, W = P[lewa ? 0 : 1], druga = P[lewa ? 1 : 0];
  wy.widac = Q.widac; wy.id = Q.id; wy.zjazd = lewa; wy.sekundy = Number.isFinite(Q.zostalo) ? Math.max(0, Math.ceil(Q.zostalo)) : 0;
  wy.uwaga = Q.zablokowany ? W.juz : druga.jedz;
  return wy;
}

const STYL_ZNAKU = `
#tor-rozjazd{${SKALA};position:fixed;left:50%;top:max(142px,${U(156)});transform:translateX(-50%);z-index:20;pointer-events:none;opacity:0;color:#fff4ec;font:600 ${U(18)}/1.2 ${PISMO};font-stretch:75%;text-align:center}
#tor-rozjazd[hidden],body.bez-hud #tor-rozjazd{display:none}
#tor-rozjazd .plyty{display:flex}
#tor-rozjazd .plyta{display:flex;align-items:center;gap:${U(16)};box-sizing:border-box;min-width:${U(310)};height:${U(84)};margin-left:${U(-14)};padding:0 ${U(40)} 0 ${U(38)};background:#4a0b18;color:#d9b3a7;text-align:left;white-space:nowrap;${ciecie(84)}}
#tor-rozjazd .plyta svg{width:${U(42)};height:${U(42)};flex:none}
#tor-rozjazd .plyta b{font-weight:600;font-size:${U(30)};line-height:1}#tor-rozjazd .plyta small{display:block;margin-top:${U(3)};font-size:${U(17)}}
#tor-rozjazd .plyta.wybrana{background:linear-gradient(#ff952f,#ee5c0c);color:#160408}
#tor-rozjazd .pod{display:flex;justify-content:center;align-items:center;gap:${U(20)};margin-top:${U(9)};font-size:${U(20)};${OBWODKA}}
#tor-rozjazd .pod b{font-weight:600;font-variant-numeric:tabular-nums;color:#ff9a3c}#tor-rozjazd .pod b:empty{display:none}
#tor-rozjazd kbd{${KLAWISZ(26)}}#tor-rozjazd kbd[hidden]{display:none}`;

/** Znak jak tablica nad autostradą: dwie płyty, wybrana świeci, pod nimi czas do zwrotnicy i klawisz, dopóki coś zmienia. */
export function utworzZnak(doc) {
  const el = doc.createElement('div'); el.id = 'tor-rozjazd';
  const strzalka = (d) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="6.5"/></svg>`, plyta = (k, d, P) => `<div class="plyta" data-k="${k}">${strzalka(d)}<span><b class="nazwa">${P.nazwa}</b><small>${P.opis}</small></span></div>`;
  el.innerHTML = `<style></style><div class="plyty">${plyta('zjazd', 'M24 44V9M11 21 24 8l13 13', PLYTY.rozjazd[0])}${plyta('prosto', 'M12 44V27l13-13h14M28 3l11 11-11 11', PLYTY.rozjazd[1])}</div><div class="pod"><b></b><span><kbd hidden>E</kbd><span class="uwaga"></span></span></div>`;
  doc.body.appendChild(el); arkuszBarw(el.querySelector('style'), STYL_ZNAKU)();
  const zjazd = el.querySelector('[data-k=zjazd]'), prosto = el.querySelector('[data-k=prosto]'), czas = el.querySelector('.pod b'), klawisz = el.querySelector('kbd'), uwaga = el.querySelector('.uwaga'), napisy = [zjazd, prosto].map((p) => [p.querySelector('.nazwa'), p.querySelector('small')]); let bylo = '', id = 'rozjazd';
  return { el, pokaz(w) {
    if (w.id && w.id !== id) { id = w.id; PLYTY[id].forEach((p, i) => { napisy[i][0].textContent = p.nazwa; napisy[i][1].textContent = p.opis; }); }
    const klucz = `${Math.round(w.widac * 20)}|${w.zjazd}|${w.sekundy}|${w.uwaga}`; if (klucz === bylo) return; bylo = klucz; const e = w.uwaga.startsWith('E  ');
    el.hidden = !(w.widac > 0); el.style.opacity = w.widac.toFixed(2); zjazd.classList.toggle('wybrana', w.zjazd); prosto.classList.toggle('wybrana', !w.zjazd); czas.textContent = w.sekundy ? `${w.sekundy} s` : ''; klawisz.hidden = !e; uwaga.textContent = e ? w.uwaga.slice(3) : w.uwaga;
  } };
}

/** Klej dla `modul.js`: rejestruje przełączniki i oddaje obiekt z krokiem i klatką. `rozkaz(kierunek)` wysyła wybór do rdzenia, `strefa` to miejsce znaku na ekranie. */
export function rozjazdyWlaczone(R) {
  if (R?.dodaj && !R.ma?.(PRZELACZNIK_ROZJAZDOW.id)) R.dodaj({ ...PRZELACZNIK_ROZJAZDOW });
  return !R?.ma?.(PRZELACZNIK_ROZJAZDOW.id) || R.wartosc(PRZELACZNIK_ROZJAZDOW.id) !== 'wylaczone';
}
export function utworzRozjazd(trasa, rozkaz, strefa = null) {
  const Q = utworzStanRozjazdu(), wy = { widac: 0, id: 'rozjazd', zjazd: false, sekundy: 0, uwaga: '' }; let znak = null;
  return { stan: Q,
    /** Pierwszeństwo na torze z zamówionej platformy: ma je każdy okręt wojskowy (`prawoPrzejazdu`). */
    priorytet: (st) => st?.priorytet ?? true,
    /** Czy E zmieni jeszcze kierunek (pyta się o to z okrętem na platformie). */
    zmienny: () => !!trasa.obwod && !Q.zablokowany,
    krok(st, dt, klawisz) { const w = krokRozjazdu(Q, st, trasa, dt, klawisz); if (w) rozkaz(w); },
    klatka(obraz) {
      if (!trasa.obwod) return; obraz.iglica(Q.iglica); obraz.iglicaMostu(Q.most);
      if (trasa.siec) { obraz.iglicaPortu?.(Q.mostPortu); obraz.iglicaZejscia?.(Q.zejscie); obraz.klapaKolejki?.(Q.klapa); }      // 1 — podniesiona / otwarta
      if (typeof document === 'undefined') return; if (Q.widac > 0 && !znak) { znak = utworzZnak(document); if (strefa) pilnujStrefy(strefa, znak.el); } znak?.pokaz(opisRozjazdu(Q, wy)); } };
}
