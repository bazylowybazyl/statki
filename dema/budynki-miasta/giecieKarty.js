// Budynek na łuku ulicy: punkt modelu po wygięciu, wzór `wygnijPunkt` (`src/game/cityPlan/giecieBudynkow.js`) dla karty. Jeden dla
// wszystkich materiałów budynków miasta (`materialTn.js`, para, `ccg.js`, `cokoly3D.js`).
//
// AGENT: prosty budynek ma κ = 0 i nie wolno mu liczyć `sin(κ·x) / κ` z maleńkim κ. Karta liczy `sin` z błędem BEZWZGLĘDNYM (ok. 1e-7,
// norma WGSL pozwala na znacznie więcej), a dzielenie przez 1e-6 robi z niego kilka–kilkanaście centymetrów wzdłuż frontu. Ściany boczne
// falowały o tyle i szyby biły się z ramami, zawsze na bokach, nigdy na froncie. Dlatego przy małym kącie idzie szereg: x · (1 − a²/6 …).
import { abs, cos, float, select, sin } from 'three/tsl';

/** Poniżej tego kąta [rad] liczy szereg; jego błąd to ułamek mikrometra, a powyżej błąd `sin` już nic nie znaczy. */
export const MALY_KAT = 0.05;

/** (x, y) modelu → { bx, by } po wygięciu i { sa, ca } kąta w tym miejscu (obrót normalnej). `kappa` [1/m] może być zerem. */
export function wygnijKarta(x, y, kappa, yF) {
  const a = kappa.mul(x).toVar(), a2 = a.mul(a).toVar(), male = abs(a).lessThan(MALY_KAT), dz = select(male, float(1.0), a).toVar();
  const sa = sin(a).toVar(), ca = cos(a).toVar(), hs = sin(a.mul(0.5)).toVar();
  const wzdluz = select(male, float(1.0).sub(a2.mul(float(1.0).sub(a2.div(20.0))).div(6.0)), sa.div(dz));                 // sin a / a
  const wGlab = select(male, a.mul(0.5).mul(float(1.0).sub(a2.mul(float(1.0).sub(a2.div(30.0))).div(12.0))), hs.mul(hs).mul(2.0).div(dz));   // (1 − cos a) / a
  const d = y.sub(yF);
  return { bx: x.mul(wzdluz).sub(sa.mul(d)).toVar(), by: yF.add(x.mul(wGlab)).add(ca.mul(d)).toVar(), sa, ca };
}
