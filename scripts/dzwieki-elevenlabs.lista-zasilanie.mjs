// Materiał do montażu rozruchu, pracy jałowej i gaszenia Atlasa.
const grupa = 'Zasilanie Atlasa';
const styl = 'Close isolated production sound, rich tactile detail, controlled treble. No music, speech, beeps or background noise.';

export const ZASILANIE_ATLAS = [
  {
    id: 'atlasRdzen', grupa, nazwa: 'Reaktor na biegu jałowym', s: 9, warianty: 1, petla: true, styl,
    opis: 'Pole magnetyczne i cichy obieg chłodziwa przy rdzeniu.',
    prompt: 'Inside the hull of an enormous starship, steady soft low electrical thrum of a massive fusion reactor at rest, a warm undulating transformer hum with the faintest liquid cooling pump vibration, stable peaceful continuous presence, seamless loop',
  },
  {
    id: 'atlasJalowy', grupa, nazwa: 'MAIN na biegu jałowym', s: 8, warianty: 1, petla: true, styl,
    opis: 'Cichy pomruk komór i oddech dysz bez ciągu.',
    prompt: 'A mammoth spaceship engine idling quietly at very low power. Distant textured velvety rolling combustion and soft airy gas flow from huge nozzles, subtle low uneven burble, gentle fluctuations, no revving or turbine whine, steady seamless loop',
  },
  {
    id: 'atlasStycznik', grupa, nazwa: 'Stycznik główny', s: 1.7, warianty: 2, styl,
    opis: 'Mechanizm załączenia i krótki łuk elektryczny.',
    prompt: 'Heavy industrial high voltage breaker engaging once. Firm chunky double metallic contactor clack then a short satisfying crackle of electrical current surging through massive coils, deep resonant body, immediately settles',
  },
  {
    id: 'atlasJarzeniowka', grupa, nazwa: 'Starter świetlówki', s: 2.2, warianty: 2, styl,
    opis: 'Startery lamp na mostku i wzdłuż kadłuba.',
    prompt: 'Old fluorescent tube lamp switching on, intimate tiny glassy starter tick, two or three irregular delicate electric bzzzt flickers, then a soft steady warm ballast buzz. Realistic Foley recording in a silent room',
  },
  {
    id: 'atlasWygaszanie', grupa, nazwa: 'Odcięcie zasilania', s: 2.3, warianty: 1, styl,
    opis: 'Rozłączenie styku i zanik pola reaktora.',
    prompt: 'Massive generator powering down, solid mechanical disconnect snap followed by a low electric spinning hum descending in pitch, magnetic vibration rapidly decelerates and fades into silence, restrained and weighty',
  },
  {
    id: 'atlasUpust', grupa, nazwa: 'Upust ciśnienia', s: 1.6, warianty: 1, styl,
    opis: 'Zawór i obłok gazu przed zapłonem MAIN.',
    prompt: 'Short soft pneumatic valve clunk and a dense breathy burst of compressed gas venting from a large thruster nozzle, low airy steam hiss tails away smoothly, detailed natural pressure release',
  },
];
