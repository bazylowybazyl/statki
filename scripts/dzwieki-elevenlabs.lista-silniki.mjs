// Ścieżki do montażu silników Atlasa. Rozruch osobno, żeby krótkie korekty nie zapętlały zapłonu.
const grupa = 'Silniki Atlasa';
const styl = 'High fidelity isolated game sound effect, textured midrange, no music, no voice, no turbine whistle or pitched whine.';

export const SILNIKI_ATLAS = [
  {
    id: 'atlasMain', grupa, nazwa: 'MAIN — ciąg', s: 8, warianty: 2, petla: true, styl,
    opis: 'Stała praca komór silnika głównego pod obciążeniem.',
    prompt: 'A bank of enormous liquid rocket engines at steady thrust on a heavy spacecraft. Dense rolling combustion growl conducted through the steel hull, deep pressure and a vivid blanket of uneven fast crackling exhaust in the midrange. Visceral close detail, restrained treble, even intensity, seamless loop',
  },
  {
    id: 'atlasDopalacz', grupa, nazwa: 'MAIN — dopalacz', s: 6, warianty: 2, petla: true, styl,
    opis: 'Dodatkowa warstwa płomienia przy przeciążeniu napędu.',
    prompt: 'Extreme close-up of a rocket exhaust plume at full overburn, sustained tearing plasma turbulence with gritty overlapping supersonic shock diamonds, staccato micro crackles merging into a thick powerful roar. Strong coarse midrange, constant intensity, no impacts, seamless loop',
  },
  {
    id: 'atlasBurta', grupa, nazwa: 'Dysze boczne', s: 5, warianty: 2, petla: true, styl,
    opis: 'Zwarty płomień dysz manewrowych przy ruchu w bok i obrocie.',
    prompt: 'Powerful small rocket thruster firing continuously close to a steel hull. Tight, punchy churning combustion and coarse roaring flame from a short nozzle, dense granular rattling core with just a little sharp escaping gas. Compact dry midrange, constant pressure, seamless loop, no air hiss alone',
  },
  {
    id: 'atlasPion', grupa, nazwa: 'Dysze pionowe', s: 6, warianty: 2, petla: true, styl,
    opis: 'Szeroki strumień wielu dysz pod kadłubem i nad nim.',
    prompt: 'Continuous full thrust of a cluster of vertical landing rockets lifting an immense spacecraft. Wide rolling sheets of hot exhaust, turbulent fluttering bass and thick raspy flame against vibrating metal plates, gently evolving pressure. Sustained steady power, seamless loop, no helicopter rotor',
  },
  {
    id: 'atlasZaplon', grupa, nazwa: 'Zapłon komór', s: 1.8, warianty: 3, styl,
    opis: 'Chwila otwarcia komór i rozprężenia paliwa.',
    prompt: 'Instant heavy ignition of a cluster of spacecraft rocket engines. A compact mechanical knock, a quick cascade of flame catches with a deep throat clearing pressure surge and a short rolling blast. Dry powerful onset, no explosion or echo',
  },
  {
    id: 'atlasZawor', grupa, nazwa: 'Zawór manewrowy', s: 1.1, warianty: 2, styl,
    opis: 'Krótki akcent zaworu przy rozpoczęciu lub zakończeniu manewru.',
    prompt: 'One heavy fast pneumatic valve on a spacecraft thruster, instant hard metal latch followed by a short forceful chuff of pressurized gas quickly falling silent. Close dry recording with weight in the low mids, no ringing',
  },
];
