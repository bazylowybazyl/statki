import { CIALA_LOTU, ORBITA, LOT_LOKALNY, bezGruntu, gestoscPowietrza } from '../../game/planeta21/uklad.js';
import { WYSOKOSC_OBSERWACJI } from './widokZGruntu.js';
import { EKRAN, utworzPrzyrzady } from './przyrzady.js';

const DEG = 180 / Math.PI;
const POWOD = { opadanie:'OPADANIE', poslizg:'POŚLIZG', pochylenie:'KĄT DZIOBU', przechyl:'PRZECHYŁ',
  stok:'STOK', kadlub:'STĘPKA' };
const liczba = x => Math.abs(x) < 0.05 ? '0' : x.toFixed(1).replace('.', ',');
const metry = h => h < 1500 ? liczba(Math.max(h,0)) + ' m' : liczba(h/1000) + ' km';
const kat = k => (k*DEG >= 0.05 ? '+' : '') + liczba(k*DEG) + '°';
/** Ciśnienie [Pa] w barach: dwie cyfry po przecinku przy ułamkach bara, jedna wyżej. */
export const bary = p => (p < 99500 ? p < 1000 ? '<0,01' : (p / 1e5).toFixed(2) : (p / 1e5).toFixed(1)).replace('.', ',') + ' bar';
export const stopnie = T => Math.round(T - 273.15).toString().replace('-', '−') + '°C';
const podpis = (e, t) => { if (e.textContent !== t) e.textContent = t; };

export function stanPodejscia(s) {
  if (s.rozbity) return s.powod ? 'Katastrofa' : 'Okręt spada';       // powód wpisuje dopiero zetknięcie z powierzchnią
  if (s.przylot) return 'Dziób na planetę';
  if (s.wbity) return s.predkosc > 6 ? (s.woda ? 'Ślizg po wodzie' : 'Ryje ziemię') : s.woda ? 'Na wodzie' : 'Zaryty w ziemi';
  if (s.naGruncie) return s.twardo ? 'Twarde lądowanie' : s.woda ? 'Wodowanie' : 'Na gruncie';
  if (s.hamuj) return 'Hamuj teraz';
  if (s.wyrownanie) return 'Wyrównywanie';
  if (s.zapas < 650) {
    if (Math.max(Math.abs(s.kat),Math.abs(s.przechyl))*DEG > 6) return 'Wyrównaj';
    if (s.v > (s.woda ? 24 : 12)) return 'Zwolnij';
    if (s.stok*DEG >= 7 || (!s.miejsce && s.podwozie > 0.95)) return 'Nierówny grunt';
  }
  if (s.przeciagniecie) return 'Przeciągnięcie';
  if (s.zapas < 150) return s.woda ? 'Nad wodą' : 'Podejście';
  if (s.h > ORBITA && (!s.reczny || s.vz >= -65)) return 'Orbita';
  if (s.zar > 0.3) return 'Wejście w atmosferę';
  if (s.mach >= 1) return 'Lot naddźwiękowy';
  if (s.reczny && s.vz < -65) return 'Nurkowanie';
  if (s.reczny) return 'Lot swobodny';
  if (s.v < 3 && Math.abs(s.vz) < 2) return 'Zawis';
  return s.v >= Math.abs(s.vz) ? 'Lot poziomy' : s.vz < 0 ? 'Opadanie' : 'Wznoszenie';
}

export function wskaznikiLotu(k) {
  const { nazwa } = k, powietrze = gestoscPowietrza(k) > 0, poziom = CIALA_LOTU[k.id]?.poziom ?? 0, gaz = bezGruntu(k);
  const panel = document.createElement('section');
  panel.id = 'lot-planetarny';
  panel.setAttribute('aria-label', 'Lot planetarny · ' + nazwa);
  panel.hidden = true;
  panel.innerHTML = `<header><span></span><strong></strong><em></em></header>
    <canvas></canvas>
    <div><span${powietrze ? '' : ' hidden'}><small>KLAPY</small><i><u></u></i><b></b></span>
    <span><small>SILNIKI</small><i><u></u></i><b></b></span></div>
    <aside hidden><span></span><span></span><span></span><span></span></aside>
    <footer></footer>`;
  panel.querySelector('header span').textContent = nazwa.toUpperCase();
  document.body.appendChild(panel);
  const faza = panel.querySelector('strong'), tryb = panel.querySelector('em');
  const tekst = panel.querySelector('footer'), dane = panel.querySelectorAll('b'), paski = panel.querySelectorAll('u');
  const kanwa = panel.querySelector('canvas'), g = kanwa.getContext('2d'), przyrzady = utworzPrzyrzady();
  let gestosc = 0, alarm = false;
  /** Przyrządy co klatkę obrazu: horyzont odświeżany 10 razy na sekundę jak napisy skakałby w beczce. */
  function klatka(s, czas) {
    if (!s || panel.hidden) return;
    const d = Math.max(1, window.devicePixelRatio || 1);
    if (d !== gestosc) { gestosc = d; kanwa.width = Math.round(EKRAN.w * d); kanwa.height = Math.round(EKRAN.h * d); }
    g.setTransform(d, 0, 0, d, 0, 0);
    przyrzady.rysuj(g, s, czas, { poziom, alarm });
  }
  const teren=panel.querySelector('aside'), pola=teren.children;
  function ustaw(s, zZiemi = false) {
    panel.hidden = !s;
    if (!s) return;
    const stan = stanPodejscia(s), nisko = s.nad < 4500;
    panel.classList.toggle('alarm', alarm = s.rozbity || s.twardo || s.hamuj || stan === 'Wyrównaj' || stan === 'Przeciągnięcie' || stan === 'Zwolnij' || stan === 'Nierówny grunt');
    panel.classList.toggle('grunt', s.naGruncie);
    panel.classList.toggle('lokalnie', s.h < ORBITA);
    podpis(faza, stan);
    teren.hidden = s.rozbity || (gaz ? !(s.cis > 100) : s.zapas > 1100);
    podpis(tryb, s.przylot ? 'GOTOWY' : s.rozbity || s.twardo ? POWOD[s.powod] || (s.rozbity ? 'WRAK' : '') :
      s.naGruncie ? (s.v > 1 ? 'DOBIEG' : 'POSTÓJ') : gaz || teren.hidden ? 'Przechył ' + kat(s.przechyl) : 'PODEJŚCIE');
    podpis(dane[0], s.klapyWl && s.klapy < 0.01 ? 'CZEKAJĄ' : s.klapy < 0.01 ? 'ZAMKNIĘTE' : Math.round(s.klapy * 100) + '%');
    podpis(dane[1], s.rewers > 0.99 ? 'WSTECZ' : s.rewers > 0.01 ? 'ZAMYKANIE' : 'OTWARTE');
    paski[0].style.width = Math.round(s.klapy * 100) + '%'; paski[1].style.width = Math.round((s.rewers || 0) * 100) + '%';
    // Bez gruntu miejsce danych podejścia zajmuje stan gazu za burtą.
    if (!teren.hidden && gaz) {
      podpis(pola[0], 'Ciśnienie ' + bary(s.cis));
      podpis(pola[1], 'Temperatura ' + stopnie(s.temp));
      podpis(pola[2], 'Gęstość ' + s.rho.toFixed(2).replace('.', ',') + ' kg/m³');
      podpis(pola[3], 'Dźwięk ' + Math.round(s.dzwiek) + ' m/s');
    } else if (!teren.hidden) {
      podpis(pola[0], 'Poziomo '+liczba(s.v)+' m/s');
      podpis(pola[1], s.zanurzenie > 0 ? 'Zanurzenie '+metry(s.zanurzenie) : 'Prześwit '+metry(s.zapas));
      podpis(pola[2], s.woda ? 'Pod stępką '+metry(s.podStepka) : 'Stok '+liczba(s.stok*DEG)+'°');
      podpis(pola[3], s.woda ? 'Woda' : 'Podpory '+Math.round(s.podwozie*100)+'%');
    }
    const kontakt = 'Kontakt ' + liczba(s.uderzenie) + ' m/s  ·  Poślizg ' + liczba(s.poslizg) + ' m/s';
    const niebo = s.nad <= WYSOKOSC_OBSERWACJI ? '  ·  Y z ziemi' : '';
    podpis(tekst, zZiemi ? 'Z ziemi  ·  PPM rozglądaj  ·  Kółko zoom  ·  Y wróć' :
      s.rozbity ? (s.powod ? kontakt + '  ·  ' : '') + 'F9 od nowa' + niebo :
      s.wbity ? kontakt + '  ·  R start' + niebo :
      s.naGruncie ? (s.v>1 ? 'S dohamuj  ·  R start' : kontakt + '  ·  R start') + niebo :
      s.przylot ? 'W nurkuj  ·  Spacja wyrównaj  ·  F zniżaj pionowo  ·  Alt kamera' :
      s.h > LOT_LOKALNY ? 'R/F pion  ·  ↓↑ dziób  ·  ←→ beczka  ·  Spacja wyrównaj' :
      (nisko ? 'R wznoś  ·  F ląduj' : 'R/F pion') +
      '  ·  ↓↑ dziób  ·  ←→ beczka  ·  Spacja poziom' + (powietrze ? '  ·  K klapy' : '') + '  ·  S hamuj' + niebo);
  }
  return { ustaw, klatka };
}
