// src/3d/tsl/uuidWezlow.js
//
// Strażnik kolizji uuid TEKSTUR w budowie programu TSL (pułapka 38, 2026-10-09).
//
// Od r188 three rozpoznaje węzły po numerze (`Node.getHash` = `id`), więc dwa węzły się nie skleją. Tekstury dalej skleja po uuid
// (`TextureNode.getUniformHash`), a uuid to 4 × Math.random. W przeglądarce się nie powtarza; powtarza się w harnessie, gdy `reseed`
// wraca do ziarna użytego wcześniej. Druga tekstura dostawała wtedy w shaderze wiązanie pierwszej, bez błędu.
// Strażnik: licznik, raz `console.error` (harness łapie go jako błąd) i osobne wiązanie.
// `globalThis.__TSL_UUID_NAPRAWA = false` przed wczytaniem strony — tylko liczy. Stan: `tslUuidStan` (Core3D.tslUuid, window.__tslUuid).

import { TextureNode } from 'three/webgpu';
import { RenderWorld } from '../../render/renderWorld.js';

const NAPRAWA = RenderWorld.config.tslUuidFix !== false;

export const tslUuidStan = {
  naprawa: NAPRAWA,
  kolizje: 0,
  tekstury: 0,
  // pierwsze kolizje: { rodzaj, wezel, zastapiony, uuid, budowa }
  pierwsze: []
};

const PIERWSZE_MAX = 16;

function opisBudowy(builder) {
  const m = builder.material, o = builder.object, k = builder.compute;
  if (m) return `${m.type}${m.name ? ' „' + m.name + '”' : ''}${o?.name ? ' @ ' + o.name : ''}`;
  if (k?.isComputeNode) return `compute${k.name ? ' „' + k.name + '”' : ''} (${k.count})`;
  return o ? (o.name || o.type || o.constructor?.name || '?') : '?';
}

function zglos(wezel, zastapiony, uuid, builder) {
  const s = tslUuidStan;
  s.kolizje++;
  s.tekstury++;
  if (s.pierwsze.length >= PIERWSZE_MAX) return;
  const wpis = { rodzaj: 'tekstury', wezel: wezel.type || wezel.constructor?.name, zastapiony: zastapiony.type || zastapiony.constructor?.name, uuid, budowa: opisBudowy(builder) };
  s.pierwsze.push(wpis);
  if (s.pierwsze.length <= 3) {
    console.error(`[Core3D] kolizja uuid tekstur w budowie TSL: ${wpis.wezel} trafił na ${wpis.zastapiony} ${uuid} — ${wpis.budowa}`
      + (s.naprawa ? ' (wiązanie osobne)' : ' (BEZ NAPRAWY — shader czyta cudzą teksturę)'));
  }
}

const proto = TextureNode.prototype;
if (!proto.getUniformHash.straznikUuid) {
  const getUniformHash = proto.getUniformHash;   // podklasy gry (HullObjectTextureNode, teksturaObiektu…) dziedziczą
  proto.getUniformHash = function (builder) {
    const hash = getUniformHash.call(this, builder), tex = this.value;
    if (!tex || hash !== tex.uuid) return hash;
    const wspolny = builder.getNodeFromHash(hash);
    // węzeł TEJ SAMEJ tekstury — wspólny uniform z założenia
    if (wspolny === undefined || wspolny === this || (wspolny.isTextureNode === true && wspolny.value === tex)) return hash;
    zglos(this, wspolny, hash, builder);
    return NAPRAWA ? `${hash}#t${tex.id}` : hash;
  };
  proto.getUniformHash.straznikUuid = true;
}
if (typeof window !== 'undefined') window.__tslUuid = tslUuidStan;
