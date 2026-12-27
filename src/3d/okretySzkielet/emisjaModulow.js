import { Fn, If, positionGeometry, select, vec3, vec4 } from 'three/tsl';
import { REAKTOR, KONDENSATOR, TUNEL } from './modulyOkretu.js';

// GLB wydziela szkło wkładu, szczeliny i okna do własnych materiałów.
// Numer w trzecim wektorze PBR. Zero zostawia oświetlenie reszty statku.
export function rodzajEmisji(D, P) {
  const em = P.material.emissiveFactor;
  if (!P.obj?.length || !em || !(em[0] + em[1] + em[2] > 0)) return 0;
  const i = D.obiekt.indexOf(P.obj[0]);
  if (i < 0) return 0;
  const r = D.rodzaj[i];
  for (let j = 1; j < P.obj.length; j++) {
    if (P.obj[j] !== P.obj[j-1] && D.rodzaj[D.obiekt.indexOf(P.obj[j])] !== r) return 0;
  }
  return r + 1;
}

// Etap wierzchołków. Jedna transmisja na okręt (rdzeń, zasilanie,
// początek i zasięg zaniku w tunelu), niezależnie od liczby okien.
export function emisjaModulu(pbr, typ, stan, odciety) {
  return Fn(() => {
    const em = vec3(pbr.xyz).toVar();
    If(typ.greaterThan(0), () => {
      em.assign(vec3(0));
      If(odciety.equal(0), () => {
        If(typ.equal(REAKTOR + 1), () => {
          em.assign(vec3(0.35, 4.7, 5.2).mul(stan.x));
        }).ElseIf(typ.equal(KONDENSATOR + 1), () => {
          em.assign(vec3(1.65, 0.32, 4.9).mul(stan.y));
        }).ElseIf(typ.equal(TUNEL + 1), () => {
          const cale = positionGeometry.x.sub(stan.z).abs().greaterThan(stan.w);
          em.assign(vec3(2.6, 1.38, 0.42).mul(select(cale, stan.y, 0)));
        });
      });
    });
    return vec4(em, pbr.w);
  })();
}
