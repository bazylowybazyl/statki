exec(open('.tmp/proby/zmiany.py',encoding='utf8').read().split("p='dema/budowa-miasta/materialTn.js'")[0])
p='dema/budowa-miasta/grupyTn.js'; s=wez(p)
s=zam(s,"import { wygnijKarta }","import { niezmiennaPozycja } from '../../src/3d/okretySzkielet/glebiaKadluba.js';\nimport { wygnijKarta }")
s=zam(s,"  // Do mapy cienia ta sama pula oczami Słońca.","""  // SAMA GŁĘBIA najpierw: ściany leżą na liście w dowolnej kolejności, a cieniowanie domu jest drogie. Wierzchołków po odsiewie jest mało, więc drugi raz kosztują mniej, niż
  // oszczędza cieniowanie tylko tego, co widać. Ta sama lista, ta sama pozycja co do bitu (`niezmiennaPozycja`).
  niezmiennaPozycja(material); const mG = niezmiennaPozycja(new THREE.MeshBasicNodeMaterial()); mG.name = 'budowle tn-1: sama głębia'; mG.colorWrite = false; mG.side = material.side; mG.positionNode = material.positionNode;
  const glebia = new THREE.Mesh(oko.geometria, mG); glebia.name = 'budowa: domy z puli grup, głębia'; glebia.frustumCulled = false; glebia.castShadow = false; glebia.receiveShadow = false; glebia.renderOrder = -1000; glebia.visible = false; budynki.grupa.add(glebia);
  // Do mapy cienia ta sama pula oczami Słońca.""")
s=zam(s,"g, oko, cien, mesh, mCien, material, stan,","g, oko, cien, mesh, mCien, glebia, material, stan,\n    /** Tylko pomiar: przebieg samej głębi. */\n    zGlebia(tak) { bezGlebi = !tak; glebia.visible = wlaczone && !bezGlebi; },")
s=zam(s,"mesh.visible = mCien.visible = wlaczone;","mesh.visible = mCien.visible = wlaczone; glebia.visible = wlaczone && !bezGlebi;")
s=zam(s,"let wlaczone = false; const stan","let wlaczone = false, bezGlebi = false; const stan")
zapisz(p,s)
p='dema/budowa-miasta.js'; s=wez(p)
s=zam(s,"S.grupy.mCien.removeFromParent();","S.grupy.mCien.removeFromParent(); S.grupy.glebia.removeFromParent();")
s=zam(s,"nowa.mesh.visible = true;","nowa.mesh.visible = nowa.glebia.visible = true;").replace("nowa.mesh.visible = false; }","nowa.mesh.visible = nowa.glebia.visible = false; }")
s=zam(s,"  hak.odczytGrup = async","  hak.glebiaGrup = (tak) => S.grupy?.zGlebia(tak);\n  hak.odczytGrup = async")
s=zam(s,"stara.material.dispose();","stara.material.dispose(); stara.glebia.material.dispose();")
zapisz(p,s)
p='scripts/webgpu/miasto-grupy.mjs'; s=wez(p)
s=zam(s,"if (window.__maGrupy) await b.grupy(v.includes('grupy'));","if (window.__maGrupy) { await b.grupy(v.includes('grupy')); b.glebiaGrup(!v.includes('bezgl')); }")
s=zam(s,"'pelny,grupy,wierz,grupy wierz,bez,pelny cień,grupy cień'","'pelny,grupy,grupy bezgl,wierz,grupy wierz,bez,pelny cień,grupy cień'")
zapisz(p,s)
