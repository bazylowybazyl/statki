// Źródła dźwięku bomby pod 7. Rakieta Supernova Barrage ma własny zestaw.
const grupa = 'Supernova 3D';
const styl = 'Cinematic stereo game sound design. Clean dynamic recording, no clipping, no music, no voices, no background ambience.';

export const SUPERNOVA_3D = [
  {
    id: 'snLuk', grupa, nazwa: 'Wyrzut z pierścieni magnetycznych', s: 1.55, warianty: 2, styl,
    opis: 'Kolejne zaciski puszczają, a pole wyrzuca rozjarzony rdzeń.',
    prompt: 'A gigantic spacecraft magnetic mass driver fires a contained star. Instant heavy paired clunks as the clamps snap open then a concussive electromagnetic discharge tearing forward. Metallic hull shudder and a tight short pressure tail. Single shot.'
  },
  {
    id: 'snLot', grupa, nazwa: 'Pulsująca gwiazda w locie', s: 4.8, warianty: 1, petla: true, styl,
    opis: 'Niski, drgający pomruk utrzymywanego pola.',
    prompt: 'Constant immense sci fi containment field, a caged sun in flight. Low vibrating harmonic engine growl, rotating throaty pressure beating three times per second under textured sizzling solar wind. Steady intensity, no progression, no transient hits or flyby.'
  },
  {
    id: 'snZapadanie', grupa, nazwa: 'Zapadanie gwiazdy', s: 1.7, warianty: 2, styl,
    opis: 'Materia pędzi do środka. Narastający skowyt gwałtownie się urywa.',
    prompt: 'A rapid gravitational collapse inhaling an entire star. A low warped reversed thunder sucking inwards, a pressure whine accelerates sharply into a tiny pinprick and cuts off abruptly. Very strong rising suction only, ends in dead silence. No hit or explosion.'
  },
  {
    id: 'snPrzelom', grupa, nazwa: 'Pęknięcie jądra', s: 1.9, warianty: 2, styl,
    opis: 'Ostry trzask i pierwszy cios fali.',
    prompt: 'Single gigantic colossal sonic shock like a planet splitting in half. Instant deafening lightning snap, massive hard low mid impact followed by a crushing sub bass slam and short ragged tail. Wide, dry, very fast attack.'
  },
  {
    id: 'snGwiazda', grupa, nazwa: 'Wybuch gwiazdy', s: 7.1, warianty: 2, styl,
    opis: 'Uderzenie, a za nim potężny, długo narastający ryk.',
    prompt: 'A supernova exploding on an unimaginable scale. Instant extremely sharp concussive crack and bass slam followed by an even larger delayed wall of dense roaring stellar fire. Rolling low thunder grows across a huge stereo field with violent fractures deep inside the roar. Long decaying seismic rumble. No build up.'
  },
  {
    id: 'snStrugi', grupa, nazwa: 'Wyrzut z biegunów', s: 4.4, warianty: 1, styl,
    opis: 'Przeciągłe rozdarcie i dwie strugi plazmy.',
    prompt: 'Twin jets of blazing stellar plasma tearing open with an incredibly powerful sustained ripping blast. High speed ionized screaming air, rich low mid body, bright gritty edge and a sweeping downward pitch fall into the distance. Huge wide stereo image. No booms.'
  },
  {
    id: 'snPoglos', grupa, nazwa: 'Echo po zgaśnięciu gwiazdy', s: 7, warianty: 1, styl,
    opis: 'Niski grzmot w oddali i stopniowo gasnący rezonans.',
    prompt: 'Aftermath of a cosmic cataclysm, continuous cavernous deep thunder rolls ever farther away with refracted metallic glassy resonance flickering overhead. Dark sound of a colossal space slowly falling silent. Long smooth decay, no percussion or explosion.'
  }
];
