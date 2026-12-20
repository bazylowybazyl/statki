// Źródła montażu bomb atomowej i plazmowej w grze 3D.
const grupa = 'Bomby 3D';
const styl = 'Cinematic stereo game sound design, clear and dynamic, no clipping, no voices, no music or ambience.';

export const BOMBY_3D = [
  {
    id: 'bmbLuk', grupa, nazwa: 'Rygiel luku bombowego', s: 1.4, warianty: 2, styl,
    opis: 'Zwolnienie ciężkich uchwytów pod kadłubem.',
    prompt: 'A gigantic spacecraft bomb bay catapult releases a heavy payload. One weighty CLANK-THOOM of locking steel jaws, pneumatic rush, a descending metallic shudder. Close mechanical details. Immediate attack.'
  },
  {
    id: 'bmbCiag', grupa, nazwa: 'Lot bomby atomowej', s: 4, warianty: 1, petla: true, styl,
    opis: 'Gruby strumień spalin i niski świst.',
    prompt: 'Sustained low engine roar of a very heavy space ordnance booster, pressurized turbulent exhaust, fine flutter over a deep raspy machinery howl. Very steady, constant pitch and intensity. No flyby, start or stop.'
  },
  {
    id: 'bmbJon', grupa, nazwa: 'Lot bomby plazmowej', s: 4.1, warianty: 1, petla: true, styl,
    opis: 'Rozgrzany napęd i pulsujące pole.',
    prompt: 'Sustained science fiction plasma turbine under extreme magnetic confinement. A hot hissing jet wrapped around a menacing vibrating hollow energy howl with a beating electrical texture. Continuous steady thrust, no pass by, no impacts.'
  },
  {
    id: 'bmbAtom', grupa, nazwa: 'Atomowa · detonacja', s: 6.6, warianty: 2, styl,
    opis: 'Uderzenie, ściana ognia i fala ciśnienia.',
    prompt: 'Monumental nuclear detonation sound for a space opera. Start instantly with a brutal lightning-crack transient slamming straight into a colossal chest-punching bass boom, then a deafening wide wall of rolling incandescent fire tearing through the sky, decaying to distant low thunder. One single explosion, vast scale. No alarm, no countdown.'
  },
  {
    id: 'bmbGrzmot', grupa, nazwa: 'Atomowa · pomruk fali', s: 6.5, warianty: 1, styl,
    opis: 'Długi ogon eksplozji z niskim grzmotem.',
    prompt: 'Only the aftermath of a cataclysmic blast. Rolling low thunder like mountains grinding to dust under a gigantic receding pressure wave. Dense textured shifting rumble with distant irregular thunderclaps across the stereo field and a gradual decay to silence. No wind, no rain, no initial explosion.'
  },
  {
    id: 'bmbNacisk', grupa, nazwa: 'Uderzenie fali', s: 1.85, warianty: 2, styl,
    opis: 'Krótki basowy cios i trzask powietrza.',
    prompt: 'A wall of pressure hits the listener. Single brutally punchy sonic boom with a sharp double thunderclap and chest shaking low punch, followed by a short ripping rush. Dry immediate transient, no music.'
  },
  {
    id: 'bmbPlazma', grupa, nazwa: 'Plazmowa · rozerwanie pola', s: 4.6, warianty: 2, styl,
    opis: 'Rozdarcie elektryczne, huk i rozbiegające się łuki.',
    prompt: 'Gigantic sci-fi plasma bomb blast. An enormous electric arc rips open with a violent subsonic boom and a savage tearing sheet of white hot electrical plasma. Sizzling high voltage lightning fans out, a vast hollow bass echo dies away. Start directly on the hit. No laser blips.'
  },
  {
    id: 'bmbWciag', grupa, nazwa: 'Plazmowa · implozja', s: 2.2, warianty: 2, styl,
    opis: 'Sprężenie i gwałtowne zamknięcie kuli.',
    prompt: 'Extreme sci-fi magnetic implosion. Fast rising reverse suction, a deep concave vacuum slam as an energy sphere snaps shut with an intense bass drop. Thin glassy shock ring fades behind it. Single event, not musical.'
  },
  {
    id: 'bmbWyladowania', grupa, nazwa: 'Plazmowa · łuki', s: 3.1, warianty: 1, styl,
    opis: 'Trzaski i skwierczenie wyładowań.',
    prompt: 'Thick branching bolts of electricity jumping across a gigantic high voltage transformer, irregular whip cracks and searing dense electric sizzle, fading out. Close and crisp. No background buzz.'
  }
];
