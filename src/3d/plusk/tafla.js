// PLUSK — ślad w tafli: lej, garb po jego zapadnięciu, rozchodzące się pierścienie fal, piana i cień słupa. Liczy to materiał
// terenu planety (hak `ladowisko` sceny `planeta-seamless`), więc fale pluska dodają się do fal morza w tej samej normalnej,
// bez osobnej łaty wody i bez szwu. Fale głębokiej wody rozchodzą się same z leja: faza g·t²/(4d) (Cauchy, Poisson) — długie
// uciekają przodem, krótkie zostają w środku. Bez czynnych miejsc cały kod omija jeden warunek.
import { Vector4 } from 'three/webgpu';
import { Fn, If, Loop, abs, atan, clamp, cos, dot, exp, float, floor, fract, int, length, max, min, mix, sin, smoothstep, sqrt, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';

export const MAKS_SLADOW = 16;
const PO = 3;                       // vec4 na ślad: [x, y, promień leja, czas] [wydłużenie xy, siła, wysokość słupa] [ziarno, g, piana, —]
const odw = x => float(1).sub(x);

const los = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
/** Szum wartości w metrach od miejsca (małe liczby — bez utraty dokładności). */
const szum = Fn(([p]) => {
  const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(f.mul(-2).add(3)).toVar();
  return mix(mix(los(i), los(i.add(vec2(1, 0))), u.x), mix(los(i.add(vec2(0, 1))), los(i.add(vec2(1, 1))), u.x), u.y);
});

/** Głębokość leja [m] w chwili t: otwiera się szybko, zamyka ciążeniem, potem chwilę stoi garb (ujemna). Ta sama dla tafli i słupa. */
export function glebiaLeja(t, r, g, sila) {
  const u = t.div(sqrt(r.div(g)).mul(2.1)).toVar();
  return smoothstep(0, 0.16, u).mul(odw(smoothstep(0.45, 1.05, u))).mul(0.62)
    .sub(smoothstep(0.9, 1.35, u).mul(exp(u.sub(1.35).max(0).mul(-1.7))).mul(0.2)).mul(r).mul(sila);
}

/** Nierówny obrys: te same fale kąta co podstawa korony w `bryly.js` (`nierowno`), żeby wał szedł pod nią. */
export function nierownyObrys(th, zi) {
  return sin(th.mul(2).add(zi.mul(1.7))).mul(0.13).add(sin(th.mul(3).add(zi.mul(4.2))).mul(0.10)).add(sin(th.mul(5).sub(zi.mul(1.7)).add(1.3)).mul(0.05)).add(1);
}

export function taflaPlusku() {
  const dane = uniformArray(Array.from({ length: MAKS_SLADOW * PO }, () => new Vector4(0, 0, 1, 0)), 'vec4');
  const ile = uniform(0, 'int');
  // Koło obejmujące wszystkie ślady — piksel poza nim nie wchodzi do pętli.
  const zakres = uniform(new Vector4(0, 0, 0, 0));
  // Oko nad taflą i rozmiar piksela na metr odległości: ziarno piany drobniejsze od piksela gaśnie, zamiast układać się w morę.
  const oko = uniform(new Vector4(0, 0, 0, 0.001));
  const wZakresie = p => ile.greaterThan(0).and(dot(p.xy.sub(zakres.xy), p.xy.sub(zakres.xy)).lessThan(zakres.z));

  /** Położenie względem śladu i odległość; ślad burty jest odcinkiem, nie punktem. */
  function miejsce(i, p) {
    const a = dane.element(i.mul(PO)).toVar(), b = dane.element(i.mul(PO).add(1)).toVar();
    const q = p.xy.sub(a.xy).toVar(), s = q.toVar(), dl2 = dot(b.xy, b.xy).toVar();
    q.subAssign(b.xy.mul(clamp(dot(q, b.xy).div(max(dl2, 1e-3)), -1, 1)));
    return { a, b, c: dane.element(i.mul(PO).add(2)).toVar(), q, s, d: length(q).toVar() };
  }

  /**
   * Lej (xy: wysokość, pochodna po odległości) i fale (zw). `krok` — odstęp próbek: krótszych fal siatka ani piksel nie unosi.
   * AGENT: lejów NIE sumuj. Salwa zostawia kilka w tym samym miejscu; zsumowane wały stawały ścianą 60 m, która ucinała słup
   * równą poziomą kreską. Z lejów zostaje najgłębszy dół i najwyższy wał (`lej`), fale się dodają.
   */
  function profil(d, a, b, c, krok, q) {
    const r = a.z, t = a.w, g = c.y, w = vec4(0).toVar(), glebia = glebiaLeja(t, r, g, b.z).toVar();
    // Wał jest poszarpany w obrysie i wysokości: równy pierścień z boku wygląda jak pozioma linia.
    const th = atan(q.y, q.x.add(1e-4)).toVar(), zi = c.x, grzbiet = float(0.62).add(sin(th.mul(7).add(zi.mul(3.1))).mul(0.26)).add(sin(th.mul(12).sub(zi.mul(2.3))).mul(0.20))
      .add(sin(th.mul(19).add(zi.mul(5.7))).mul(0.14)).max(0).toVar();
    const x = d.div(r.mul(nierownyObrys(th, zi))).toVar(), x2 = x.mul(x).toVar(), misa = exp(x2.mul(-1.5)).toVar();
    const wal = exp(x.sub(1.15).mul(x.sub(1.15)).mul(-9)).toVar();
    const zostaje = odw(smoothstep(r.mul(0.35), r.mul(0.9), krok)).toVar();
    w.x.addAssign(misa.negate().add(wal.mul(0.3).mul(grzbiet)).mul(glebia).mul(zostaje));
    w.y.addAssign(misa.mul(x).mul(3).sub(wal.mul(x.sub(1.15)).mul(5.4).mul(grzbiet)).mul(glebia).div(r).mul(zostaje));
    // Dwie paczki fal: od całego leja i od jego wargi. Czas trochę szybszy niż w morzu — fala odchodzi, zanim zgaśnie piana.
    for (const [skala, amp, tempo] of [[1, 0.26, 2.4], [0.42, 0.13, 3.2]]) {
      const rs = r.mul(skala), tt = t.mul(tempo).toVar(), D = max(d, rs.mul(0.45)).toVar();
      const faza = g.mul(tt).mul(tt).div(D.mul(4)).toVar(), k = faza.div(D).toVar(), kr = k.mul(rs).toVar();
      const widac = odw(smoothstep(0.9, 2.2, k.mul(krok)));
      const pas = kr.mul(exp(kr.mul(kr).mul(-0.55).add(0.55))).mul(odw(exp(tt.mul(tt).mul(g).div(rs).mul(-0.35))));
      const A = pas.mul(widac).mul(rs).mul(amp).mul(b.z).div(sqrt(D.div(rs).add(0.4))).toVar();
      w.z.addAssign(A.mul(cos(faza)));
      w.w.addAssign(A.mul(sin(faza)).mul(k));
    }
    w.mulAssign(c.w);
    return w;
  }

  const kod = {
    /** Wierzchołek terenu (i jego głębia): `lok` w osiach miejsca, z w górę. */
    grunt(lok, v) {
      const p = lok.toVar(), war = v.warunki;
      const woda = max(smoothstep(0, 1.8, war.x.negate()), smoothstep(0, 0.0007, war.w.negate())).toVar();
      If(wZakresie(p).and(woda.greaterThan(0)), () => {
        const z = float(0).toVar(), dol = float(0).toVar(), wal = float(0).toVar(), krok = length(p.xy).mul(0.0092).add(1).toVar();   // odstęp siatki terenu rośnie z drogą od oka
        Loop(ile, ({ i }) => {
          const { a, b, c, q, d } = miejsce(int(i), p);
          If(d.lessThan(a.z.mul(9)), () => {
            const w = profil(d, a, b, c, krok.mul(1.6), q).toVar();
            z.addAssign(w.z); dol.assign(min(dol, w.x)); wal.assign(max(wal, w.x));
          });
        });
        z.addAssign(dol.add(wal));
        // Lej nie odsłania dna ani nie podnosi wody nad brzeg.
        const dno = min(war.x.add(0.3), smoothstep(0, 0.003, war.w.negate()).mul(-4)).min(0);
        p.z.addAssign(clamp(z.mul(woda), dno, 60));
      });
      return p;
    },
    /** Nachylenie tafli w osiach planety, w pikselu — dokładne niezależnie od siatki terenu. */
    fale(lok, piksel, u) {
      const s = vec2(0).toVar(), dol = vec3(0).toVar(), wal = vec3(0).toVar();     // wysokość, nachylenie xy
      If(wZakresie(lok), () => {
        Loop(ile, ({ i }) => {
          const { a, b, c, q, d } = miejsce(int(i), lok);
          If(d.lessThan(a.z.mul(9)), () => {
            const w = profil(d, a, b, c, piksel, q).toVar(), os = q.div(max(d, 0.01)).toVar();
            s.addAssign(os.mul(w.w));
            If(w.x.lessThan(dol.x), () => { dol.assign(vec3(w.x, os.mul(w.y))); });
            If(w.x.greaterThan(wal.x), () => { wal.assign(vec3(w.x, os.mul(w.y))); });
          });
        });
        s.addAssign(dol.yz.add(wal.yz));
        s.divAssign(max(1, length(s).mul(1.6)));
      });
      return u.E.mul(s.x).add(u.N.mul(s.y));
    },
    /** Piana i cień słupa na gotowej barwie wody. */
    barwa(lok, barwa, slonce, woda, mikro, cienChmur) {
      const wynik = barwa.toVar();
      If(wZakresie(lok).and(woda.greaterThan(0)), () => {
        const piana = float(0).toVar(), cien = float(0).toVar(), jasna = float(0).toVar();
        const piksel = length(lok.sub(oko.xyz)).mul(oko.w).toVar(), nisko = max(0.12, slonce.z), odSlonca = slonce.xy.div(max(1e-3, length(slonce.xy))).negate().toVar();
        Loop(ile, ({ i }) => {
          const { a, b, c, q, s, d } = miejsce(int(i), lok);
          const r = a.z, t = a.w;
          If(d.lessThan(max(r.mul(9), b.w.div(nisko))), () => {
            const x = d.div(r).toVar(), m = s.div(r).toVar(), Tl = sqrt(r.div(c.y)).mul(2.1), wiek = t.div(Tl).toVar();
            // Koronka piany: grzbiety szumu, z czasem coraz rzadsze i rozciągnięte.
            const wir = vec2(szum(m.mul(1.7).add(c.x)), szum(m.mul(1.7).sub(c.x).add(7.7))).sub(0.5).mul(0.9).toVar();
            const ziarno = (n, okres) => mix(n, float(0.5), smoothstep(0.35, 0.95, piksel.div(okres)));
            const n1 = szum(m.mul(3.1).add(wir).add(c.x)), n2 = ziarno(szum(m.mul(8.3).add(wir.mul(2.6)).sub(c.x)), r.div(8.3));
            const n3 = ziarno(szum(m.mul(21).add(wir.mul(5))), r.div(21)), n4 = ziarno(szum(s.mul(0.9).add(c.x.mul(9))), float(1.1));
            const siatka = odw(abs(n1.mul(0.40).add(n2.mul(0.34)).add(n3.mul(0.26)).mul(2).sub(1)).mul(2.1)).add(mikro.mul(0.5)).toVar();
            // Płat rośnie, bo spada na niego woda z korony i słupa; gaśnie od brzegu.
            const plat = r.mul(mix(1, 2.35, odw(exp(wiek.mul(-0.8))))).toVar();
            const brzeg = odw(smoothstep(0.30, 1.10, d.div(plat).add(n1.sub(0.5).mul(0.42)).add(n2.sub(0.5).mul(0.42)).add(n3.sub(0.5).mul(0.24)))).toVar();
            const trwa = c.z.mul(smoothstep(0, 0.12, wiek)).toVar();
            const prog = mix(float(-0.30), float(0.90), odw(trwa)).toVar();
            const plama = brzeg.mul(smoothstep(prog, prog.add(0.95), siatka.add(n4.sub(0.5).mul(0.7)).add(brzeg.mul(0.35)).sub(0.2))).mul(smoothstep(0, 0.16, trwa)).mul(n4.mul(0.42).add(0.52));
            // Spiętrzona, biała warga leja i grzebień pierwszego pierścienia.
            const warga = exp(x.sub(1.12).mul(x.sub(1.12)).mul(-11)).mul(odw(smoothstep(0.6, 1.3, wiek))).mul(smoothstep(0.24, 0.72, n2.mul(0.34).add(n3.mul(0.40)).add(n4.mul(0.26)))).mul(0.95);
            const front = t.mul(2.4 * 0.5).mul(sqrt(c.y.mul(r))).div(r).toVar();
            const pas = exp(x.sub(front.add(0.55)).mul(x.sub(front.add(0.55))).mul(-5)).mul(odw(smoothstep(1.2, 4.4, x))).mul(smoothstep(0.46, 0.86, n2.mul(0.36).add(n1.mul(0.24)).add(n3.mul(0.42))));
            piana.assign(max(piana, max(plama, max(warga, pas.mul(0.7))).mul(b.z.min(1)).mul(c.w)));
            // W leju woda jest napowietrzona: jaśniejsza i bardziej zielona, bez bieli.
            jasna.addAssign(odw(smoothstep(0.2, 1.3, x)).mul(odw(smoothstep(0.4, 3.2, wiek))).mul(b.z).mul(c.w));
            const wzdluz = dot(q, odSlonca).toVar(), poprzek = abs(q.x.mul(odSlonca.y).sub(q.y.mul(odSlonca.x)));
            const dl = b.w.div(nisko).toVar();
            cien.assign(max(cien, smoothstep(0, r.mul(0.4), wzdluz).mul(odw(smoothstep(dl.mul(0.35), dl.max(1), wzdluz)))
              .mul(odw(smoothstep(r.mul(0.25), r.mul(1.0).add(wzdluz.mul(0.1)), poprzek)))));
          });
        });
        const dzien = smoothstep(-0.15, 0.42, slonce.z).toVar(), swiatlo = dzien.mul(cienChmur.mul(0.66).add(0.34)).toVar();
        wynik.mulAssign(odw(cien.mul(0.42).mul(woda).mul(cienChmur)));
        wynik.addAssign(vec3(0.030, 0.145, 0.150).mul(jasna.min(1)).mul(swiatlo).mul(woda));
        const biel = vec3(0.80, 0.96, 1.05).mul(swiatlo).mul(odw(cien.mul(0.35)));
        wynik.assign(mix(wynik, biel, piana.min(1).mul(0.94).mul(woda)));
      });
      return wynik;
    }
  };
  return { kod, dane, ile, zakres, oko, PO };
}

/** Hak terenu (`ladowisko` sceny planety) z pluskiem dołożonym po dotychczasowym: strugi dysz, wrak i ślad burt zostają. */
export function zPluskiem(baza, kod, zmarszczki = null) {
  return { ...baza,
    grunt(lok, v) {
      const p = kod.grunt(baza.grunt(lok, v), v);
      return zmarszczki ? zmarszczki.grunt(p, v) : p;
    },
    fale(lok, piksel, u) {
      let s = kod.fale(lok, piksel, u);
      if (baza.fale) s = s.add(baza.fale(lok, piksel, u));
      return zmarszczki ? s.add(zmarszczki.fale(lok, piksel, u)) : s;
    },
    barwa(lok, barwa, slonce, woda, mikro, cien) {
      const w = zmarszczki ? zmarszczki.barwa(lok, barwa, slonce, woda, mikro, cien) : barwa;
      return kod.barwa(lok, baza.barwa(lok, w, slonce, woda, mikro, cien), slonce, woda, mikro, cien);
    } };
}
