(()=>{const q=new URLSearchParams(location.search).get("festive"),n=new Date(),md=(n.getMonth()+1)*100+n.getDate();
const mode=q||(md>=1215&&md<=1226?"xmas":md>=1227||md<=102?"newyear":"");if(mode!=="xmas"&&mode!=="newyear")return;
const x=mode==="xmas",year=n.getMonth()===11?n.getFullYear()+1:n.getFullYear();
const css=`.gdfx{position:absolute;left:0;right:0;top:0;height:104px;pointer-events:none;overflow:hidden;z-index:9998}
.gdfx i{position:absolute;display:block}
.wire{top:-12px;width:60px;height:19px;border-bottom:1.5px solid #3a4a3f;border-radius:0 0 50% 50%}
.bulb{top:6px;width:7px;height:10px;border-radius:50%;animation:chase 1.2s linear infinite}
@keyframes chase{0%,30%{opacity:1}50%,90%{opacity:.3;box-shadow:none}}
.walker{top:56px;left:0;width:150px;height:44px;animation:walk 10s linear infinite}
@keyframes walk{from{transform:translateX(-160px)}to{transform:translateX(100vw)}}
.walker svg{position:absolute;right:0;bottom:0;animation:bob .5s ease-in-out infinite alternate}
@keyframes bob{to{transform:translateY(-2px)}}
.tag{right:40px;top:14px;white-space:nowrap;font:italic 700 13px Georgia,serif;color:#f3d99b}
.l1,.l2{transform-box:fill-box;transform-origin:top;animation:step .5s ease-in-out infinite alternate}.l2{animation-delay:-.5s}
@keyframes step{from{transform:rotate(-24deg)}to{transform:rotate(24deg)}}
@media(prefers-reduced-motion:reduce){.bulb,.walker svg,.l1,.l2{animation:none}.walker{animation:none;transform:none;left:auto;right:8px}}`;
const santa=`<svg width="34" height="44" viewBox="0 0 34 44"><rect class="l1" x="10" y="33" width="6" height="10" rx="2" fill="#222"/><rect class="l2" x="18" y="33" width="6" height="10" rx="2" fill="#222"/><circle cx="6" cy="21" r="7" fill="#7a5a33"/><ellipse cx="18" cy="27" rx="10" ry="10" fill="#c62f33"/><rect x="8" y="28" width="20" height="3.5" fill="#222"/><rect x="21" y="27.5" width="4" height="4.5" fill="#f3d99b"/><circle cx="20" cy="13" r="7" fill="#e8b48f"/><path d="M13 14q0 12 8 11t7-11q-3 3-7 2t-8-2z" fill="#fff"/><path d="M13 10Q17-2 27 4l-1 6z" fill="#c62f33"/><rect x="12" y="7.5" width="16" height="3.5" rx="1.7" fill="#fff"/><circle cx="28" cy="5" r="3" fill="#fff"/><circle cx="23" cy="12" r="1.1" fill="#222"/></svg>`;
const el=(t,c,s,p)=>{const e=document.createElement(t);e.className=c;e.style.cssText=s||"";p.appendChild(e);return e};
el("style","","",document.head).textContent=css;
const f=el("div","gdfx","",document.body);f.setAttribute("aria-hidden","true");
const col=x?["#ff4b4b","#ffd25a","#48d17a","#5aa9ff"]:["#ffd98a","#fff2cc"];
for(let i=0;i<Math.ceil(innerWidth/60);i++){el("i","wire",`left:${i*60}px`,f);const c=col[i%col.length];el("i","bulb",`left:${i*60+27}px;background:${c};box-shadow:0 0 9px 2px ${c};animation-delay:-${(i%4)*.3}s`,f)}
const w=el("i","walker","",f);el("i","tag","",w).textContent=x?"Merry Christmas!":`Happy New Year ${year}!`;
if(x)w.insertAdjacentHTML("beforeend",santa);
})();
