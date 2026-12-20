// Materiał źródłowy do wyrzutu, pracy dyszy i detonacji w grze 3D.
const grupa = 'Rakiety 3D';
const styl = 'Close isolated cinematic game sound effect. Detailed and clean. No music, voices, beeps or background ambience.';

export const RAKIETY_3D = [
  {
    id: 'rakKomora', grupa, nazwa: 'Wyrzut z pionowej komory', s: 1.15, warianty: 2, styl,
    opis: 'Rygiel i krótki pneumatyczny wyrzut ciężkiego pocisku.',
    prompt: 'A single cold missile launch from a vertical naval launch cell. Instant hard metallic release clack with a hefty compressed gas thump, sharp short hiss of venting pressure, a heavy tube resonating briefly. Just the mechanical ejection, no rocket motor or explosion'
  },
  {
    id: 'rakKaseta', grupa, nazwa: 'Kaseta mikrorakiet', s: .75, warianty: 2, styl,
    opis: 'Jeden strzał z małej kasety. Rytm salwy nadaje gra.',
    prompt: 'One compact sci fi micro missile pod ejector, tight metallic spring snap and quick pressurized air punch out of a small launch tube. Immediate attack and very short dry release, one shot only'
  },
  {
    id: 'rakZaplon', grupa, nazwa: 'Zapłon dyszy po wyrzucie', s: 1.6, warianty: 2, styl,
    opis: 'Rozwinięcie ciągu po wyjściu z komory.',
    prompt: 'Sudden ignition of a solid rocket booster in mid air, instant ripping flame whoomph blooming into a powerful gritty rushing exhaust, short bright flare that settles into a continuous thrust, no metal, no impact, no doppler'
  },
  {
    id: 'rakLotCruise', grupa, nazwa: 'Cruise w locie', s: 5, petla: true, warianty: 1, styl,
    opis: 'Stały ciąg rakiety manewrującej.',
    prompt: 'Continuous cruise missile rocket motor at steady full thrust. Close sustained focused rushing roar, fast turbulent dry burning texture, firm midrange rasp over a warm powerful core. Even level, seamless loop, fixed perspective, no start or ending, no pass by'
  },
  {
    id: 'rakLotMale', grupa, nazwa: 'Lekkie silniki rakietowe', s: 4, petla: true, warianty: 1, styl,
    opis: 'Szybki, wysoki szum małych dysz.',
    prompt: 'Small fast rocket motor running continuously, narrow hot stream of thrust with fine grainy sizzling combustion, airy high pressure jet whizz with a faint mechanical whine. Smooth sustained seamless loop in place, no pitch change, no explosion'
  },
  {
    id: 'rakLotCiezkie', grupa, nazwa: 'Ciężki napęd torpedy', s: 5.5, petla: true, warianty: 1, styl,
    opis: 'Niski, pulsujący napęd torpedy oblężniczej.',
    prompt: 'Steady engine of an enormous science fiction space torpedo in flight. Low throbbing plasma exhaust churn with deep ripping rocket flame and a distinct fast rhythmic flutter. Seamless continuous loop, constant thrust, fixed distance, no water or sonar'
  },
  {
    id: 'rakLotPlazma', grupa, nazwa: 'Napęd Supernovy', s: 4.5, petla: true, warianty: 1, styl,
    opis: 'Gęsty strumień plazmy z wyładowaniami.',
    prompt: 'Sustained exotic high energy plasma rocket thruster. Dense broadband hot turbulent pressurized roar layered with subtle crackling arcs, resonant magnetic growl shifting slowly. Continuous stable loop, no ignition, no flyby, no impact'
  },
  {
    id: 'rakOdlamki', grupa, nazwa: 'Przechwycenie w locie', s: 1.1, warianty: 2, styl,
    opis: 'Krótki rozbłysk i odłamki rozbitej rakiety.',
    prompt: 'One small rocket intercepted in midair, sharp dry short pop of bursting fuel and a tiny shower of high velocity metal fragments zipping apart in stereo. Very short tail, crisp transient, no big boom'
  },
  {
    id: 'rakGlowica', grupa, nazwa: 'Detonacja głowicy', s: 2.85, warianty: 2, styl,
    opis: 'Ciężka eksplozja z sykiem odłamków i wtórnymi trzaskami.',
    prompt: 'A single large missile warhead exploding against armored steel. Hard immediate blast, thick chest hitting pressure wave, debris tearing into shrapnel with a gritty crackling tail and falling low rumble. High impact without distortion'
  }
];
