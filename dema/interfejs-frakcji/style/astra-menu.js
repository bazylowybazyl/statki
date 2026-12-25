import { napis } from '../kroj.js';

export const cssMenu=`
@keyframes rozwin{from{opacity:.68;translate:0 8u}to{opacity:1;translate:0 0}}
@media (prefers-reduced-motion:no-preference){.menu{animation:rozwin .18s ease-out}}
.menu{position:absolute;background:linear-gradient(123deg,#173550f5,#0b2038f7 42%,#071525fb 78%);box-shadow:0 12u 48u #0007;
 border-top:1u solid #bae7ff85;border-bottom:1u solid #91c6ee69;isolation:isolate}
.menu:before,.menu:after{content:"";position:absolute;top:-1u;bottom:-1u;left:-9u;width:14u;pointer-events:none;
 background:linear-gradient(#fffdf6 0%,#e0ebf9 52%,#7cacc5 83%,#b5e3ff00);
 clip-path:polygon(0 0,100% 0,100% 100%,69% 86%,69% 7%,46% 6%,46% 77%,18% 72%,18% 4%,0 3%)}
.menu:after{width:3u;left:-15u;bottom:40%;clip-path:polygon(0 0,100% 0,100% 100%,0 89%);background:linear-gradient(#ffdc90,#c49c64,transparent)}
.menu .tytul{display:flex;align-items:center;gap:14u;padding:0 4u;height:64u;font-size:19u}
.menu .tytul,.menu .naglowek,.menu.kartaMapy .podpis{position:relative;isolation:isolate;color:#0a1e35}
.menu .tytul:before,.menu .naglowek:before,.menu.kartaMapy .podpis:before{
 content:"";position:absolute;inset:0 -16u 0 -29u;z-index:-1;background:linear-gradient(112deg,#fffefa 15%,#f0f8ff 78%,#b5d5e9 100%);
 clip-path:polygon(0 0,100% 0,96% 17%,100% 17%,97% 32%,100% 32%,98% 46%,98% 88%,86% 100%,0 100%)}
.menu .tytul:after,.menu .naglowek:after{content:"";position:absolute;bottom:0;left:-29u;width:59%;height:4u;
 background:#cea358;clip-path:polygon(0 0,100% 100%,0 100%)}
.skrzydla{display:block;width:39u;height:34u;flex:none;color:#b88636}
.skrzydla path:last-child{fill:#123454}
.menu .tytul button{margin-left:auto;flex:none;font-size:25u;line-height:36u;width:36u;text-align:center;color:#234c68}
.menu .tytul button:hover{color:#081c36;background:#0b294017}
.podpis{font-weight:700;font-size:13u;letter-spacing:1.55u;text-transform:uppercase;color:var(--mgla)}
.akcent{color:var(--zloty)}
.wybor{position:relative;transition:background-color .17s,color .17s}
.wybor:hover:not(:disabled),.maly:hover:not(:disabled){background-color:#a1e2ff1c;color:white}
.wybor[aria-pressed=true]{background:linear-gradient(100deg,#e1f4ff24,#9bcdf509);color:var(--zloty)}
.wybor:before{content:"";position:absolute;left:0;top:10%;width:5u;height:80%;background:var(--zloty);transform:scaleY(0);
 transform-origin:center;transition:transform .16s;clip-path:polygon(0 0,100% 15%,100% 85%,0 100%)}
.wybor[aria-pressed=true]:before{transform:scaleY(1)}
.glowny{position:relative;isolation:isolate;display:flex;align-items:center;justify-content:center;gap:16u;
 height:61u;width:100%;font-size:15u;color:#0a2335;white-space:nowrap;background:#f8f8f3;
 clip-path:polygon(0 0,94% 0,100% 50%,94% 100%,0 100%)}
.glowny:after{content:"";position:absolute;right:3%;height:100%;width:9%;background:linear-gradient(90deg,#c59a57,#ffdc90);clip-path:polygon(0 0,35% 0,100% 50%,35% 100%,0 100%,65% 50%)}
.glowny small{font-size:16u;font-weight:700}
.glowny:hover:not(:disabled){background-color:var(--lod);transform:translateX(3u)}
.glowny:disabled{opacity:.52}
.glowny .postep{position:absolute;inset:0;background:#80e4f0;transform-origin:left;transform:scaleX(0);z-index:-1}
.maly{display:inline-flex;justify-content:center;align-items:center;padding:0 12u;color:var(--lod);font-size:15u;font-weight:650;
 border:1u solid var(--linia);height:34u}
.maly:disabled{opacity:.42}
`;
export const skrzydla=`<svg class="skrzydla" viewBox="0 0 42 36" aria-hidden="true">
  <path fill="currentColor" d="M21 0l3 15-3 21-3-21zM16 20L3 15l4 6 10 3zM26 20l13-5-4 6-10 3z"/>
  <path fill="#fffdf3" d="M16 13L0 5l4 8 12 4zM26 13l16-8-4 8-12 4zM17 26l-9-3 5 5 5 1zM25 26l9-3-5 5-5 1z"/></svg>`;
export function tytul(s) {
  return `<div class="tytul">${skrzydla}${napis(s)}<button data-akcja="ekran" data-id="walka" title="Wróć do lotu" aria-label="Wróć do lotu">×</button></div>`;
}
export function glowny(akcja,s) {
  return `<button class="glowny" data-akcja="${akcja}"><span class="postep"></span><span class="etykieta">${napis(s)}</span><small>[Enter]</small></button>`;
}
