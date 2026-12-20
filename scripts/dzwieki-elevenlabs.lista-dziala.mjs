// Źródła do montażu wystrzałów i trafień, także w połączeniu z wcześniejszymi próbkami uzbrojenia.
const grupa = 'Artyleria 3D';
const styl = 'Isolated high fidelity game sound, detailed midrange. No music, speech, ambience or beeps.';

export const DZIALA_3D = [
  {
    id: 'dzialaSzyny', grupa, nazwa: 'Tempest — wyrzut', s: 1.25, warianty: 2, styl,
    opis: 'Krótki trzask wyładowania i ślad rozpędzonego pocisku.',
    prompt: 'One futuristic naval railgun shot with instant attack. High voltage capacitor snap and whip crack fused into a powerful sharp magnetic punch, a fast ripping trail of ionized air sweeping away, tight clean tail. Single discharge',
  },
  {
    id: 'dzialaYamato', grupa, nazwa: 'Yamato — odrzut', s: 2.8, warianty: 2, styl,
    opis: 'Ciężki wyrzut i fala ciśnienia z jednej lufy baterii głównej.',
    prompt: 'One heavy battleship main gun firing with instant attack, close on the steel deck. Violent bass rich pressure blast with a distinctive hard crack at the front, hydraulic recoil slamming back, broad low rolling concussion fading out. Single artillery shot',
  },
  {
    id: 'dzialaRygle', grupa, nazwa: 'Kieł i Rozpruwacz — zamek', s: 1.4, warianty: 2, styl,
    opis: 'Szczęk rygli i wyrzut łuski dział piratów.',
    prompt: 'Industrial naval autocannon breech cycling once with instant attack. Very heavy steel slide rattles backwards, metal casing ejects, twin piston locks clunk into place. Greasy raw mechanical texture, close dry foley, no gunshot',
  },
  {
    id: 'dzialaWirnik', grupa, nazwa: 'CIWS — napęd luf', s: 3, warianty: 2, styl,
    opis: 'Równy terkot szybkiego działka obrony punktowej.',
    prompt: 'Sustained rapid rotary cannon burst with instant attack, dense stuttering BRRRRT with a fierce mechanical growl, interlocking feed gears and metallic rattling underneath. Consistent pace, no pauses or extra shots, no windup or whine',
  },
  {
    id: 'dzialaPlyta', grupa, nazwa: 'Pancerz — wyrwanie płyty', s: 1.6, warianty: 2, styl,
    opis: 'Pęknięcie stali i odpryski po przebiciu kadłuba.',
    prompt: 'A kinetic projectile punching through thick steel plating with instant attack, brittle violent metallic fracture, bolts shearing and a short scatter of hot jagged fragments across the hull, deep crunchy metal texture, no drum or bell sound',
  },
  {
    id: 'dzialaPlazma', grupa, nazwa: 'Plazma — detonacja', s: 2.4, warianty: 2, styl,
    opis: 'Wybuch plazmy na celu, żar i wtórne trzaski.',
    prompt: 'Single sci-fi plasma shell explosion with instant attack, wide deep pressure burst breaking into rolling fire and smaller electrical detonations, searing hot metal spatter with a short sizzling afterburn, powerful low mid body',
  },
  {
    id: 'dzialaPrzebicie', grupa, nazwa: 'Hexlance — przebicie', s: 2.1, warianty: 1, styl,
    opis: 'Pęknięcie przęseł wewnątrz okrętu.',
    prompt: 'Extreme spaceship hull breach with instant attack. Steel support beams snap in succession under pressure, visceral layered ripping and shattering, deep metallic groan and distant tumbling debris. Hard close impact',
  },
  {
    id: 'dzialaLuk', grupa, nazwa: 'Gungnir — cięcie', s: 1.6, warianty: 2, styl,
    opis: 'Wiązka przecinająca metal i wyładowania wzdłuż cięcia.',
    prompt: 'Intense high current industrial plasma cutter tearing through a thick steel girder with instant attack, dense continuous crackling electric arc, sputtering molten metal, muscular midrange, no whistle',
  },
];
