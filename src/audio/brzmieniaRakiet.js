import { MASTER_WEAPONS } from '../data/weapons.js';
import { parametryRakiety } from '../okrety-szkielet/walka/rakietyLot.js';

const brzmienia = [];
function fx(id, odstep, ciezar, ...pliki) {
  const b = { id, pliki: pliki.length ? pliki : [id], odstep, ciezar, indeks: brzmienia.length };
  brzmienia.push(b);
  return b;
}

const komora = fx('komora', .074, 3, 'komora1', 'komora2');
const kaseta = fx('kaseta', .047, 2, 'kaseta1', 'kaseta2');
const pilony = fx('pilony', .064, 2), prowadnica = fx('prowadnica', .072, 3), silos = fx('silos', .058, 4);
const mikroZaplon = fx('mikroZaplon', .072, 2), zaplon = fx('zaplon', .085, 3);
const zaplonCiezki = fx('zaplonCiezki', .085, 3), zaplonPlazmy = fx('zaplonPlazmy', .125, 4);
const rozprysk = fx('rozprysk', .064, 2, 'rozprysk1', 'rozprysk2');
const glowica = fx('glowica', .142, 4, 'glowica1', 'glowica2');
const kasetowa = fx('kasetowa', .105, 3), torpeda = fx('torpeda', .114, 4), supernova = fx('supernova', .33, 5);
const hydraWyrzut = fx('hydraWyrzut', .069, 3), hydraZaplon = fx('hydraZaplon', .072, 3);
const hydraRozdzial = fx('hydraRozdzial', .071, 3), hydraZaplonRoju = fx('hydraZaplonRoju', .071, 2);
// Fulmen, grot plazmy Terra Novy: trzask wyładowania, brzęczenie lotu, grom z łukami (`scripts/dzwieki-terra-nova.py`).
const fulmenWyrzut = fx('fulmenWyrzut', .06, 3), fulmenZaplon = fx('fulmenZaplon', .078, 3), fulmenTraf = fx('fulmenTraf', .095, 3, 'fulmenTraf1', 'fulmenTraf2');
const hydraNosiciel = fx('hydraNosiciel', .116, 4), hydraMikro = fx('hydraMikro', .074, 3, 'hydraMikro1', 'hydraMikro2');

export const PRZECHWYCENIE = fx('przechwycenie', .074, 2, 'przechwycenie1', 'przechwycenie2');
export const POLE_RAKIETY = fx('pole', .089, 3);
export const KONIEC_POLA = fx('wygaszenie', .16, 4, 'dziala/wygaszenie');
export const ROZPAD_OKRETU = fx('rozpad', .155, 5, 'dziala/rozpad');

// Jedna para przestrzenna na rodzinę dysz, także dla salwy z wielu komór.
export const SILNIKI_RAKIET = Object.freeze(['marszowy', 'szybki', 'mikro', 'napedTorpedy', 'korona', 'hydraLot', 'hydraRoj', 'fulmenLot']);
export const BRZMIENIA_RAKIET = Object.freeze(brzmienia);
export const PLIKI_RAKIET = Object.freeze([...SILNIKI_RAKIET, ...brzmienia.flatMap(b => b.pliki)]);

const profil = (wyrzut, ogien, silnik, wybuch, ton, sila) =>
  ({ wyrzut, ogien, silnik: SILNIKI_RAKIET.indexOf(silnik), wybuch, ton, sila });

const profile = {
  missile_rack:       profil(komora, zaplon, 'marszowy', glowica, 1, .77),
  fast_missile_rack:  profil(komora, mikroZaplon, 'szybki', rozprysk, 1.16, .69),
  roj_pod:            profil(kaseta, mikroZaplon, 'mikro', rozprysk, 1.21, .46),
  grad_launcher:      profil(kaseta, mikroZaplon, 'mikro', rozprysk, .97, .5),
  hydra_mirv:         profil(komora, zaplon, 'marszowy', kasetowa, .89, .74),
  mars_hydra:         profil(hydraWyrzut, hydraZaplon, 'hydraLot', hydraNosiciel, 1, .82),
  mars_hydra_sub:     profil(hydraRozdzial, hydraZaplonRoju, 'hydraRoj', hydraMikro, 1, .68),
  tn_fulmen:          profil(fulmenWyrzut, fulmenZaplon, 'fulmenLot', fulmenTraf, 1, .7),
  tn_fulmen_s:        profil(fulmenWyrzut, fulmenZaplon, 'fulmenLot', fulmenTraf, 1.15, .58),
  tn_fulmen_t:        profil(fulmenWyrzut, fulmenZaplon, 'fulmenLot', fulmenTraf, .7, .88),
  osa_micro_missile:  profil(kaseta, mikroZaplon, 'szybki', rozprysk, 1.26, .63),
  supernova_missile:  profil(silos, zaplonPlazmy, 'korona', supernova, .95, .88),
  fighter_missile:    profil(pilony, mikroZaplon, 'mikro', rozprysk, 1.13, .59),
  fighter_rocket:     profil(pilony, mikroZaplon, 'szybki', glowica, 1.17, .64),
  aerial_torpedo:     profil(pilony, zaplonCiezki, 'napedTorpedy', torpeda, 1.22, .71),
  siege_torpedo:      profil(prowadnica, zaplonCiezki, 'napedTorpedy', torpeda, 1, .79),
  siege_torpedo_mk2:  profil(prowadnica, zaplonCiezki, 'napedTorpedy', torpeda, .8, .86),
  mars_kerber:        profil(prowadnica, zaplonCiezki, 'napedTorpedy', torpeda, .72, .92),
  torpedo_salvo:      profil(prowadnica, zaplonCiezki, 'napedTorpedy', kasetowa, 1.12, .68)
};
for (const [id, p] of Object.entries(profile)) {
  // Walka._parMaszyny pomija wyrzut na zimno dla pilonów myśliwców.
  const lot = parametryRakiety(id);
  p.zaplon = MASTER_WEAPONS[id].mountType === 'fighter' ? 0 : lot.zaplon;
  p.predkosc = lot.v;
}
// wypuscMikrorakiete zaczyna od r.t = par.zaplon. Cały rój startuje z kasety
// w punkcie podziału, bez zimnego wyrzutu ani osobnego strzału każdej rakiety.
profile.mars_hydra.potomna = profile.mars_hydra_sub;
profile.mars_hydra_sub.zaplon = 0;
export const DZWIEKI_RAKIET = Object.freeze(profile);
