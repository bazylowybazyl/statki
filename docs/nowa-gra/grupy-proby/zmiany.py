import os,time
def zapisz(p,s):
    s=s.replace('\r\n','\n')
    if NL.get(p)=='\r\n': s=s.replace('\n','\r\n')
    for i in range(20):
        try:
            with open(p+'.nowy','w',encoding='utf8',newline='') as f: f.write(s)
            os.replace(p+'.nowy',p); return
        except OSError as e: print('czekam',p,e); time.sleep(.3)
    raise SystemExit('nie zapisano '+p)
NL={}
def wez(p):
    s=open(p,encoding='utf8',newline='').read(); moje=any(x in p for x in ('odsiew/grupy','drabina','plikGrup','grupyModeli','grupyTn','scripts/grupy','miasto-probne','miasto-grupy','.tmp')); NL[p]='\r\n' if s.count('\r\n')*2>s.count('\n') and not moje else '\n'; return s.replace('\r\n','\n')
def zam(s,a,b):
    assert s.count(a)>=1,('brak',a[:80]); return s.replace(a,b,1)
p='dema/budowa-miasta/materialTn.js'; s=wez(p); nl='\r\n' if '\r\n' in s else '\n'
i=s.index("    // czyje to światło: okno i loggia są lokalu")
s=s[:i]+nl.join(["    // BRYŁA DALEKA z puli grup (`grupyTn.js`): ściana razem z oknami w jednej średniej barwie, `par.x` = −1 − udział okien w tej ścianie.",
"    // Nocą świeci tyle, ile średnio świeciłyby okna; dopóki komórka okna ma parę pikseli, zapala się osobno.",
"    const fOk = zrodlo ? mOkl.mul(max(par.x.negate().sub(1.0), 0.0)).toVar() : null;",
"    if (fOk) {",
"      const fwL = max(length(dFdx(pL)), length(dFdy(pL))), kom = floor(pL.div(vec3(3.4, 3.4, 3.2)));",
"      const pal = mix(step(hasz31(kom.add(vec3(ziarno.mul(61.0), 2.2, 7.1))), udzial), udzial, smoothstep(1.4, 4.0, fwL));",
"      em.addAssign(vec3(1.0, 0.71, 0.43).mul(DALEKA_TN.okna).mul(pal).mul(fOk));",
"    }",""])+s[i:]
s=zam(s,"return { alb, sz, met, gl: clamp(gl, 0.0, 1.0), em,","return { alb, sz: fOk ? mix(sz, 0.2, fOk.mul(DALEKA_TN.szklo)) : sz, met, gl: clamp(fOk ? gl.add(fOk.mul(DALEKA_TN.szklo)) : gl, 0.0, 1.0), em,")
s=zam(s,"const _cache = new Map();","/** Bryła daleka: ile światła daje średnie okno nocą i jaka część szyby odbija niebo jak tafla. */"+nl+"export const DALEKA_TN = Object.freeze({ okna: 0.5, szklo: 0.6 });"+nl+nl+"const _cache = new Map();")
zapisz(p,s)

p='scripts/grupy/tn.mjs'; s=wez(p)
s=zam(s,"export function modele(repo) {","""/**
 * Czym jest powierzchnia z bardzo daleka: [r, g, b, zacienienie, udział okien]. Tafla to średnia z tego, co rysuje na niej materiał (`materialTn: albOkna` po zasłonach,
 * roletach i ramie), reszta to barwa wierzchołka. Zmiana wyglądu szyb w materiale = nowe liczby tutaj i zrzut obu poziomów obok siebie.
 */
const SZKLO = [0.092, 0.150, 0.155], OKNA = { 4: 1, 5: 0.6, 23: 1, 22: 0.7, 28: 0.7, 14: 0.5, 12: 0.4, 31: 0.6, 13: 0.4 };
export const SREDNICH = 5;
const srednieTn = (n, rola, barwa) => { const s = new Float32Array(n * SREDNICH); for (let i = 0; i < n; i++) { const r = Math.floor(rola(i) + 0.01) % 32, f = OKNA[r], b = barwa(i); s.set(f ? [...SZKLO, b[3], f] : [2 * b[0], 2 * b[1], 2 * b[2], b[3], 0], i * SREDNICH); } return s; };

export function modele(repo) {""")
s=zam(s,"const zrodlo = (nazwa, pol, nor, indeks, rola, od, do_) =>","const zrodlo = (nazwa, pol, nor, indeks, rola, od, do_, barwa = null) =>")
s=zam(s,"stale, ruchome, od, do_ }; };","stale, ruchome, od, do_, srednia: barwa && srednieTn(n, rola, barwa), srednich: SREDNICH }; };")
s=zam(s,"(i) => r.getX(i), od, do_));","(i) => r.getX(i), od, do_, n === 'lod1' ? (i) => [k.getX(i), k.getY(i), k.getZ(i), k.getW(i)] : null));")
s=zam(s,"r = geo.getAttribute('_rola'), ile","r = geo.getAttribute('_rola'), k = geo.getAttribute('color'), ile")
zapisz(p,s)

p='scripts/grupy-modeli.mjs'; s=wez(p)
s=zam(s,"narzedzie = statSync(join(repo, 'src/3d/odsiew/drabinaModelu.js')).mtimeMs","narzedzie = Math.max(...['src/3d/odsiew/drabinaModelu.js', 'src/3d/odsiew/plikGrup.js', `scripts/grupy/${profil}.mjs`].map((p) => statSync(join(repo, p)).mtimeMs))")
zapisz(p,s)

p='dema/budowa-miasta/grupyTn.js'; s=wez(p)
s=zam(s,"/** Atrybuty `materialTn` z puli.","""/** Wierzchołki bryły dalekiej: rola ściany, `par.x` = −1 − udział okien (`materialTn`, „BRYŁA DALEKA”), uv w metrach wzdłuż ściany. */
function slowaDalekiej({ ile, pol, nor, sr, srednich }) {
  const b8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  return (cel, od) => {
    const f = new Float32Array(cel.buffer);
    for (let i = 0, o = od; i < ile; i++, o += 16) {
      const x = pol[3 * i], y = pol[3 * i + 1], z = pol[3 * i + 2], nx = nor[3 * i], ny = nor[3 * i + 1], nz = nor[3 * i + 2], s = i * srednich, plaski = Math.abs(nz) > 0.7;
      f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = 0; f[o + 4] = nx; f[o + 5] = ny; f[o + 6] = nz; f[o + 7] = 0; f[o + 8] = plaski ? x : x * -ny + y * nx; f[o + 9] = plaski ? y : z;
      cel[o + 10] = 0; cel[o + 11] = b8(sr[s] / 2) | b8(sr[s + 1] / 2) << 8 | b8(sr[s + 2] / 2) << 16 | b8(sr[s + 3]) << 24; f[o + 12] = -1 - sr[s + 4]; f[o + 13] = 0; f[o + 14] = 0;
    }
  };
}

/** Atrybuty `materialTn` z puli.""")
s=zam(s,"zrodla.push({ klucz, ...z, slowa: slowaTn(geo) });","const w = slowaTn(geo), dal = z.dodatki && slowaDalekiej(z.dodatki), n = z.wierzcholki; zrodla.push({ klucz, ...z, slowa: (cel, od) => { w(cel, od); dal?.(cel, od + 16 * n); } });")
zapisz(p,s)
