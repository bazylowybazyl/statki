// Materiał do montażu czterech faz skoku Atlasa. Dłuższy rozruch daje zapas do przycięcia na 0,8 s.
const grupa = 'Warp Atlasa';
const styl = 'Feature film sound design, detailed physical texture, isolated clean recording. No music, speech, beeps or laser zaps.';

export const WARP_ATLAS = [
  {
    id: 'atlasCewki', grupa, nazwa: 'Ładowanie — cewki', s: 1.6, warianty: 3, styl,
    opis: 'Narastający rezonans cewek i trzaski prądu przed skokiem.',
    prompt: 'Inside a colossal starship the jump coils spin up under immense strain. Low gritty electromagnetic vibration rapidly climbing in pitch and intensity, layered harmonics converging, a flurry of fine static arcs being sucked inward. A single accelerating crescendo ending abruptly at peak pressure',
  },
  {
    id: 'atlasPrzelom', grupa, nazwa: 'Strzał — przełamanie', s: 2.8, warianty: 3, styl,
    opis: 'Pęknięcie pola i fala ciśnienia w chwili skoku.',
    prompt: 'A single colossal spaceship breaking the light barrier. Instant hard lightning fracture fused with a brutally deep concussive sonic boom, then a vast ripping Doppler rush receding into a distant rolling thunder tail. Violent acceleration, dense crunchy mids, powerful tight low end. Start on impact',
  },
  {
    id: 'atlasKilwater', grupa, nazwa: 'Podróż — kilwater', s: 10, petla: true, warianty: 2, styl,
    opis: 'Ciągły przepływ pola słyszany przez kadłub.',
    prompt: 'Travelling at impossible speed inside the hull of a heavy interstellar ship. Continuous deep textured reactor growl, smooth muted layers of plasma currents streaming past at high speed, distant silky ripples of bending metal. Immersive, dark, calm, steady level, gently shifting detail, seamless loop, no high whine or rhythm',
  },
  {
    id: 'atlasPowrot', grupa, nazwa: 'Wyjście — powrót', s: 3.6, warianty: 3, styl,
    opis: 'Zapadanie się tunelu, hamowanie i gasnące drgania.',
    prompt: 'A vast interstellar ship dropping out of hyperspace, air sucked back into a vacuum. A fast rushing approach, then an abrupt heavy double pressure slam. The hull shudders as the drive winds down in a spacious descending metallic moan with fine electrical embers dying into silence. One continuous deceleration',
  },
  {
    id: 'atlasRygle', grupa, nazwa: 'Kadłub — rygle', s: 2.2, warianty: 2, styl,
    opis: 'Krótki akcent mechaniczny przy załączeniu i zwolnieniu napędu.',
    prompt: 'Close contact microphone on an immense steel bulkhead. Heavy industrial electromagnet relay engages with a rapid staggered pair of thick metallic clanks, a short coarse ratcheting scrape and a low hollow steel ring dying away. Crisp, weighty, tactile and dry',
  },
  {
    id: 'atlasSmuga', grupa, nazwa: 'Pole — smuga', s: 3, warianty: 2, styl,
    opis: 'Przelot strumienia plazmy wzdłuż burty.',
    prompt: 'A thin ribbon of charged particles streaks extremely fast past the listener in a wide arc. Luminous silky Doppler flyby, granular electric fizz and delicate glassy overtones dissolving into a wide diffuse sparkling trail, soft distant air, mid and upper frequencies only',
  },
];
