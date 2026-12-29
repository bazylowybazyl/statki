// Jedno brzmienie łączy współbieżne lufy. Odstępy w sekundach są krótsze od
// odstępu kolejnych pocisków serii. Ciężar wpływa na pierwszeństwo przy tłoku.
const brzmienia = [];
function fx(id, odstep, ciezar, dubel = false) {
  const pliki = dubel ? [id + '1', id + '2'] : [id];
  const b = { id, pliki, odstep, ciezar, indeks: brzmienia.length };
  brzmienia.push(b);
  return b;
}

const tempest = fx('tempest', .055, 3, true), yamato = fx('yamato', .075, 4, true);
const kiel = fx('kiel', .063, 2, true), rozpruwacz = fx('rozpruwacz', .069, 3, true);
const ciws = fx('ciws', .036, 1, true), dzialko = fx('dzialko', .035, 1, true);
const automat = fx('automat', .058, 2), iskra = fx('iskra', .064, 1), helios = fx('heliosPD', .067, 2);
const plazma = fx('plazma', .085, 2), snajper = fx('snajper', .08, 3);
const flak = fx('flak', .074, 2), wiazka = fx('wiazka', .082, 2);

const iskry = fx('iskry', .051, 1, true), pancerz = fx('pancerz', .072, 2, true);
const rozerwanie = fx('rozerwanie', .085, 3, true), detonacja = fx('detonacja', .095, 4, true);
const oparzenie = fx('oparzenie', .105, 2);
export const POLE = fx('pole', .07, 2, true), PRZECIAZENIE = fx('przeciazenie', .1, 3);
export const WYGASZENIE = fx('wygaszenie', .16, 4), ROZPAD = fx('rozpad', .155, 5);

// Te wystrzały podaje stan superbroni, poza tablicą wylotów wież. Superlaser „Olimpa”: scripts/dzwieki-olimp.py.
export const SUPERDZIALA = {
  hexlance: { laduj: fx('hexLadowanie', 0, 5), strzal: fx('hexlance', .1, 5), traf: fx('przebicie', .13, 4) },
  gungnir: { laduj: fx('gungnirLadowanie', 0, 5), strzal: fx('gungnir', .1, 5), traf: fx('ciecie', 1.15, 4) },
  superlaser: { laduj: fx('superlaserLadowanie', 0, 7), strzal: fx('superlaser', .2, 7), traf: fx('superlaserTraf', .9, 6) }
};

const profil = (strzal, traf, ton, sila, laduj = null) => ({ strzal, traf, ton, sila, laduj });
const stopienie = fx('stopienie', .064, 2);
// Słabszy kaliber podnosimy, trafienie jest krótsze i cichsze. Identyfikatory
// odpowiadają kartom MASTER_WEAPONS, także dla niewyposażonych wariantów.
let deimosP;
const orbis = fx('orbis', .16, 4), orbisLadowanie = fx('orbisLadowanie', 0, 4);
export const DZIALA = Object.freeze({
  // Kula laserowa Terra Novy: jedno nagranie na całą serię impulsów, na celu to samo cięcie co Gungnir.
  tn_orbis:      profil(orbis, SUPERDZIALA.gungnir.traf, 1, .86, orbisLadowanie),
  tn_orbis_l:    profil(orbis, SUPERDZIALA.gungnir.traf, 1.1, .76, orbisLadowanie),
  tn_orbis_g:    profil(orbis, SUPERDZIALA.gungnir.traf, .74, .97, orbisLadowanie),
  tn_orbis_m:    profil(wiazka, stopienie, 1.16, .64),
  mars_phobos:   profil(fx('phobos', .074, 3, true), stopienie, 1, .77),
  mars_valkyrie: profil(fx('valkyrie', .095, 4), fx('przebicieValkyrie', .082, 4), 1, .88, fx('valkyrieLadowanie', 0, 4)),
  // Czterolufowa wieża superkapitału: ta sama salwa co Valkyrie, niżej i mocniej.
  mars_valkyrie4: profil(fx('valkyrie4', .1, 5), fx('przebicieValkyrie4', .09, 5), 1, .96, fx('valkyrie4Ladowanie', 0, 5)),
  mars_superlaser: profil(SUPERDZIALA.superlaser.strzal, SUPERDZIALA.superlaser.traf, 1, 1, SUPERDZIALA.superlaser.laduj),
  mars_flak:     profil(fx('flakMarsa', .063, 2, true), fx('odlamkiFlaku', .062, 2, true), 1, .7),
  mars_pd:       profil(fx('laserMarsa', .052, 1), stopienie, 1.12, .59),
  mars_deimos:   (deimosP = profil(fx('deimos', .105, 6, true), fx('przebicieDeimosa', .091, 5), 1, .99, fx('deimosLadowanie', 0, 6))),
  // Grot M-07 (działo osiowe niszczyciela): te same nagrania co Deimos, wyżej i ciszej.
  mars_grot:     profil(deimosP.strzal, deimosP.traf, 1.12, .9, deimosP.laduj),

  railgun_mk2:             profil(tempest, pancerz, 1, .77),
  special_yamato_cannon:   profil(yamato, detonacja, 1, .92),
  pirate_fang:             profil(kiel, pancerz, 1, .68),
  pirate_ripper:           profil(rozpruwacz, rozerwanie, 1, .79),
  ciws_mk1:                profil(ciws, iskry, 1, .59),
  ciws_mk2:                profil(ciws, iskry, .88, .63),
  laser_pd_mk1:            profil(helios, oparzenie, 1, .61),
  fighter_cannon:          profil(dzialko, iskry, 1.08, .51),
  fighter_cannon_heavy:    profil(dzialko, iskry, .81, .61),
  fighter_turret_gun:      profil(dzialko, iskry, .95, .53),
  fighter_laser:           profil(iskra, oparzenie, 1, .5),
  gunship_autocannon:      profil(automat, pancerz, 1.07, .66),

  railgun_mk1:             profil(tempest, pancerz, 1.15, .66),
  tempest_ion_s:           profil(tempest, pancerz, 1.26, .63),
  tempest_ion_l:           profil(tempest, rozerwanie, .84, .83),
  vulcan_minigun:          profil(ciws, iskry, .93, .6),
  gatling_s:               profil(ciws, iskry, 1.16, .56),
  heavy_autocannon:        profil(automat, pancerz, .9, .71),
  heavy_autocannon_l:      profil(kiel, pancerz, .82, .76),
  special_goliath_autocannon: profil(rozpruwacz, rozerwanie, 1.14, .74),
  armata_mk1:              profil(rozpruwacz, rozerwanie, .85, .83),
  helios_laser_s:          profil(plazma, oparzenie, 1.19, .62),
  helios_laser:            profil(plazma, oparzenie, 1, .7),
  helios_lance_l:          profil(plazma, detonacja, .83, .78),
  special_plasma_gatling:  profil(plazma, oparzenie, 1.31, .62),
  special_yamato_l:        profil(yamato, detonacja, 1.17, .85),
  beam_continuous:         profil(wiazka, oparzenie, .8, .39),
  beam_pulse:              profil(wiazka, oparzenie, 1, .68),
  flak_s:                  profil(flak, pancerz, 1.32, .58),
  flak_m:                  profil(flak, pancerz, 1.1, .67),
  flak_l:                  profil(flak, rozerwanie, .95, .73),
  flak_capital:            profil(flak, rozerwanie, .78, .79),
  lance_rail_m:            profil(snajper, pancerz, 1.16, .71),
  lance_rail_l:            profil(snajper, rozerwanie, .92, .78),
  special_valkyrie_s:      profil(snajper, pancerz, 1.24, .69),
  special_valkyrie_m:      profil(snajper, pancerz, 1.04, .75),
  special_valkyrie_railgun: profil(snajper, rozerwanie, .83, .83),
  siege_railgun:           profil(snajper, rozerwanie, .72, .89),
  hexlance_siege:          profil(SUPERDZIALA.hexlance.strzal, SUPERDZIALA.hexlance.traf, 1, .96),
  death_ray:               profil(SUPERDZIALA.gungnir.strzal, SUPERDZIALA.gungnir.traf, 1, .96)
});
export const BRZMIENIA = Object.freeze(brzmienia);
export const PLIKI_DZIAL = Object.freeze(brzmienia.flatMap(b => b.pliki));
