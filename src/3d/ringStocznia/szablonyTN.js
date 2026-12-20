// Przygotowanie pojedynczego elementu dla wiązanych wokseli. Ten plik może
// pracować w workerze i w Node. Nie budujemy całej planety podczas startu gry.
import { szablonBudynku } from '../woksele/szablon.js';
import { BRAK_GRUNTU, KIND } from '../woksele/scena.js';
import { parametry, zbuduj } from '../woksele/budowa.js';
import { stalNaWypieku } from '../woksele/stal.js';

// Dla budynków na tarasach zachowujemy skalę i kierunek obciążenia Z
// z dema miasta. Początek wypieku leży na podeście danego budynku.
export function szablonWiezyTN(czesc, { dx = 20, g = 400 } = {}) {
  const { model, kod, opis, pozycje, indeksy, normalne } = czesc;
  if (opis.rodzaj !== 'wieza') throw new Error('Wymagany samodzielny budynek');
  if (!(g > 0) || !(dx >= 5)) throw new RangeError('Krok i obciążenie wieży');
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i=0; i<pozycje.length; i++) {
    const a = i % 3;
    lo[a] = Math.min(lo[a],pozycje[i]);
    hi[a] = Math.max(hi[a],pozycje[i]);
  }
  const baza = [(lo[0]+hi[0])/2, (lo[1]+hi[1])/2, lo[2]];
  const lokalne = pozycje.slice();
  for (let i=0; i<lokalne.length; i++) lokalne[i] -= baza[i%3];
  // Pary (nr trójkąta, 0) są przenoszone bez interpolacji przez cięcie.
  // Dzięki temu panel fasady można odtworzyć z jego barwami i materiałem.
  const xyz = new Float32Array(indeksy.length*3), n = new Float32Array(xyz.length);
  const uv = new Float32Array(indeksy.length*2);
  for (let i=0; i<indeksy.length; i++) {
    for (let j=0; j<3; j++) {
      xyz[3*i+j] = lokalne[3*indeksy[i]+j];
      n[3*i+j] = normalne[3*indeksy[i]+j];
    }
    uv[2*i] = Math.floor(i/3);
  }
  const sz = szablonBudynku({ klucz: model+'/'+kod, pozycje: xyz, normalne: n, uv, dx, g });
  sz.w = stalNaWypieku(sz.w);
  sz.baza = baza;
  return sz;
}

// Tunel jest otwartym profilem o dwóch stopach. Rzut najwyższego dachu
// na ziemię dodałby do światła bramy niewidzialny, pełny filar.
// Profil w metrach powstaje razem z łukiem w r01-tunel.py, jeszcze przed
// skręceniem na promień planety. X lokalny, środek portalu w Y=0.
export function szablonLukuTN(opis, dx = 55) {
  if (opis.rodzaj !== 'luk' || opis.profil?.length !== 7 || opis.podpory?.length !== 2)
    throw new Error('Brak profilu przęsła');
  const [x0, dl, dol, w, z0, r, grub] = opis.profil;
  if (!(dx >= 32 && dx <= Math.min(dl/2, grub/2))) throw new RangeError('Krok przęsła');
  const nx = Math.floor(dl/dx), ny = Math.ceil(2*(w+r+grub)/dx), nz = Math.ceil((z0+r+grub-dol)/dx);
  const p = [], rodzaje = [], komorki = [], stopy = [[],[]];
  for (let k=0; k<nz; k++) {
    const z = dol+(k+.5)*dx;
    for (let j=0; j<ny; j++) {
      const y = (j-(ny-1)/2)*dx;
      const rho = Math.hypot(Math.max(0, Math.abs(y)-w), Math.max(0, z-z0));
      if (rho < r || rho > r+grub) continue;
      const bok = y < 0 ? 0 : 1;
      const kotwica = k===0 && Math.abs(y-opis.podpory[bok]) <= grub/2;
      for (let i=0; i<nx; i++) {
        if (kotwica) stopy[bok].push(rodzaje.length);
        komorki.push(i,j,k);
        p.push((i-(nx-1)/2)*dx,y,z);
        rodzaje.push(kotwica ? KIND.KOTWICA : KIND.DYSK);
      }
    }
  }
  const n = rodzaje.length;
  if (!stopy[0].length || !stopy[1].length) throw new Error('Brak oparcia łuku');
  // Tryb z kotwicami przestrzennymi. Materiał ma skalę referencyjną dema,
  // w pustce po odspojeniu nie ma podłogi ani siły ściągającej do Z=0.
  const scena = { n, dx, g: 0, gRef: 400, gruntZ: BRAK_GRUNTU, kotwice: false, vel0: null,
    pos: Float32Array.from(p), ijk: Int32Array.from(komorki), kind: Uint8Array.from(rodzaje),
    grupa: new Uint8Array(n), meta: { typ: 'lukTN', dysk: { nz }, grupy: [{ nazwa: 'dysk', start: 0, n }] } };
  const wbudowany = zbuduj(scena, parametry({ dyskSprezenie: 0, obwodSlabszy: 0 }));
  if (wbudowany.info.grupy.dysk.sieroty) throw new Error('Oderwane węzły w nowym łuku');
  return { w: stalNaWypieku(wbudowany), nx, ny, nz, dx, n, stopy, baza: [x0,0,0] };
}
