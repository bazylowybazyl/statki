exec(open('.tmp/proby/zmiany.py',encoding='utf8').read().split("p='dema/budowa-miasta/materialTn.js'")[0])
p='dema/budowa-miasta/materialTn.js'; s=wez(p)
s=zam(s,"  m.outputNode = sufitWyjsciaTn(swiatlaTn);\n","""  m.outputNode = sufitWyjsciaTn(swiatlaTn);
  if (globalThis.__debugTn) { const D = globalThis.__debugTn, L = [vec3(fract(dane.x).mul(2), dane.x.div(64), dane.y.div(200)), vec3(inst.x, inst.y.mul(.2), fract(inst.w.div(4))), normalWorld.mul(.5).add(.5), par.div(8), vec3(t1, 0), fract(pL.div(10)), powierzchnia.rgb, vec3(powierzchnia.a, metal, 0), emisja, normalView.mul(.5).add(.5)]; let k = vec3(0); L.forEach((q, i) => { k = select(D.equal(i), q, k); }); m.outputNode = vec4(k.mul(.8), 1); }      // DEBUG do usunięcia
""")
zapisz(p,s)
