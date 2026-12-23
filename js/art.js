/* איור העיר, הפנסים ופונקציות תצוגה משותפות */
const PALETTE = [
  {color:"#ef5b45", b:"#f6ead6", ink:"#ffffff"}, {color:"#f8bcc6", b:"#e5503c", ink:"#171a55"},
  {color:"#f6ead6", b:"#2a9d97", ink:"#171a55"}, {color:"#f6c453", b:"#e5503c", ink:"#171a55"},
  {color:"#63cdc4", b:"#171a55", ink:"#171a55"}, {color:"#ffffff", b:"#ef8fa0", ink:"#171a55"}
];
const pal = q => PALETTE[(q.id * 5) % PALETTE.length];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const votesTxt = n => n === 1 ? "קול אחד" : n + " קולות";
const isAsk = q => /\?\s*$/.test(q.text);
const byline = q => [q.who, q.role].filter(Boolean).join(", ");
const ranked = items => items.filter(q => q.approved && !q.answered).sort((a,b) => b.votes - a.votes || a.id - b.id);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
function qrSVG(text){
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c+4} ${r+4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n+8} ${n+8}" role="img" aria-label="קוד QR להצטרפות" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#0a0c2e"/></svg>`;
}

const LANTERN_DEFS = `<svg class="defs" aria-hidden="true"><defs>
  <radialGradient id="lHalo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffdf94" stop-opacity=".95"/><stop offset=".22" stop-color="#ffc861" stop-opacity=".55"/><stop offset=".5" stop-color="#ffb347" stop-opacity=".18"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
  <radialGradient id="lInner" cx=".44" cy=".46" r=".5"><stop offset="0" stop-color="#fffdf2" stop-opacity=".9"/><stop offset=".45" stop-color="#ffe9a8" stop-opacity=".34"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
  <radialGradient id="lRim" cx=".42" cy=".4" r=".72"><stop offset=".38" stop-color="#3a1206" stop-opacity="0"/><stop offset=".78" stop-color="#3a1206" stop-opacity=".38"/><stop offset="1" stop-color="#2a0c04" stop-opacity=".78"/></radialGradient>
  <linearGradient id="lBase" x1="0" x2="0" y1="0" y2="1"><stop offset=".6" stop-color="#2a0c04" stop-opacity="0"/><stop offset="1" stop-color="#2a0c04" stop-opacity=".45"/></linearGradient>
  <radialGradient id="lSpec" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs></svg>`;
document.body.insertAdjacentHTML("afterbegin", LANTERN_DEFS);

function lanternSVG(q, big){
  const t = pal(q), id = "e" + q.id + (big ? "b" : ""), kind = q.id % 3, NV = "#171a55";
  let shape, deco, extra;
  if (kind === 0){
    shape = "M10 8 Q30 -2 50 8 L45 60 Q30 66 15 60Z";
    deco = `<path d="M8 22 H52 V30 H8Z M9 44 H51 V50 H9Z" fill="${t.b}"/>`;
    extra = `<path d="M15 60 Q30 66 45 60 L44 66 Q30 71 16 66Z" fill="${NV}"/><path d="M30 60 q-5 7 0 12 q5 -5 0 -12Z" fill="#ffd45e"/>`;
  } else if (kind === 1){
    shape = "M30 6 C 52 6 58 22 58 36 C 58 50 52 66 30 66 C 8 66 2 50 2 36 C 2 22 8 6 30 6Z";
    deco = `<path d="M30 6 C 18 6 14 22 14 36 C 14 50 18 66 30 66 M30 6 C 42 6 46 22 46 36 C 46 50 42 66 30 66 M30 6 V66" fill="none" stroke="${t.b}" stroke-width="2.2"/><path d="M2 36 H58" stroke="${t.b}" stroke-width="2.2"/>`;
    extra = `<rect x="21" y="1" width="18" height="7" rx="1.5" fill="${NV}"/><rect x="21" y="64" width="18" height="6" rx="1.5" fill="${NV}"/><path d="M30 70 V80" stroke="${NV}" stroke-width="1.6"/><path d="M30 78 l4 5 l-4 7 l-4 -7Z" fill="${t.b}"/>`;
  } else {
    shape = "M30 4 L54 20 V52 L30 68 L6 52 V20Z";
    deco = `<path d="M6 26 L30 12 L54 26 V34 L30 20 L6 34Z M6 46 L30 32 L54 46 V54 L30 40 L6 54Z" fill="${t.b}"/>`;
    extra = `<rect x="24" y="-1" width="12" height="6" fill="${NV}"/><rect x="24" y="67" width="12" height="6" fill="${NV}"/><path d="M30 73 V82" stroke="${NV}" stroke-width="1.6"/><circle cx="30" cy="85" r="3.4" fill="${t.b}"/>`;
  }
  const full = 'x="0" y="-4" width="60" height="78"';
  return `<svg viewBox="-4 -4 68 114" aria-hidden="true"><g class="sway" style="animation-delay:-${((q.id*1.9)%7).toFixed(1)}s">
    <circle cx="30" cy="36" r="78" fill="url(#lHalo)"/><circle class="ring" cx="30" cy="36" r="43" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="5 5"/>
    <clipPath id="${id}"><path d="${shape}"/></clipPath>
    <g clip-path="url(#${id})"><rect ${full} fill="${t.color}"/>${deco}<rect ${full} fill="url(#lRim)"/><rect ${full} fill="url(#lBase)"/><rect ${full} fill="url(#lInner)"/><ellipse cx="19" cy="21" rx="6" ry="11" transform="rotate(18 19 21)" fill="url(#lSpec)" opacity=".7"/></g>
    ${extra}${big ? "" : `<text class="num" x="30" y="103" text-anchor="middle">${q.votes}</text>`}</g></svg>`;
}

function scenery(){
  let s = 9;
  const rnd = () => (s = s*16807 % 2147483647) / 2147483647, f1 = n => n.toFixed(1);
  const B1="#1c2f9e",B2="#2a4fd6",B3="#4470f2",NV="#171a55",TL="#63cdc4",TD="#2a9d97",PK="#f8bcc6",PD="#ef8fa0",CR="#f6ead6",TN="#dcae7e",RD="#e5503c",WH="#ffffff",BASE=484;
  const cloud = (x,y,k,c) => `<g transform="translate(${x} ${y}) scale(${k})"><g fill="${c}"><rect x="-60" y="-10" width="120" height="20" rx="10"/><rect x="-36" y="-26" width="76" height="20" rx="10"/><rect x="-84" y="6" width="96" height="16" rx="8"/></g><g fill="url(#hatch)"><rect x="-60" y="-10" width="120" height="20" rx="10"/><rect x="-84" y="6" width="96" height="16" rx="8"/></g></g>`;
  const house = (x,w,h,wall,roof,kind) => {
    const y = BASE-h, win = [B2,B1,TD,RD].includes(wall) ? CR : NV;
    let o = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}"/><rect x="${f1(x+w*.62)}" y="${y}" width="${f1(w*.38)}" height="${h}" fill="${NV}" opacity=".13"/>`;
    const cols = Math.max(1,Math.floor((w-8)/13)), rows = Math.max(1,Math.floor((h-22)/17)), gx = (w-cols*7)/(cols+1);
    for (let r=0;r<rows;r++) for (let c=0;c<cols;c++) o += `<rect x="${f1(x+gx+c*(7+gx))}" y="${y+8+r*17}" width="7" height="10" fill="${win}"/>`;
    o += `<path d="M${f1(x+w/2-5)} ${BASE} v-11 a5 5 0 0 1 10 0 v11Z" fill="${roof}"/>`;
    if (kind===0) o += `<path d="M${x-3} ${y} L${f1(x+w/2)} ${f1(y-w*.42)} L${x+w+3} ${y}Z" fill="${roof}"/><path d="M${f1(x+w/2)} ${f1(y-w*.42)} L${x+w+3} ${y} H${f1(x+w/2)}Z" fill="${NV}" opacity=".16"/>`;
    else if (kind===1) o += `<rect x="${x-2}" y="${y-8}" width="${w+4}" height="8" fill="${roof}"/><rect x="${f1(x+w*.16)}" y="${y-16}" width="${f1(w*.68)}" height="8" fill="${roof}"/><rect x="${f1(x+w*.32)}" y="${y-24}" width="${f1(w*.36)}" height="8" fill="${roof}"/>`;
    else if (kind===2) o += `<rect x="${x-3}" y="${y-6}" width="${w+6}" height="6" fill="${roof}"/><rect x="${f1(x+w*.7)}" y="${y-20}" width="7" height="14" fill="${roof}"/>`;
    else { const d = `M${x-3} ${y} L${f1(x+w*.18)} ${y-20} H${f1(x+w*.82)} L${x+w+3} ${y}Z`; o += `<path d="${d}" fill="${roof}"/><path d="${d}" fill="url(#hatch)"/>`; }
    return o;
  };
  const walls=[CR,PK,TN,WH,B2,CR,PD,TN,TD,CR], roofs=[RD,B1,TD,NV,RD,B1];
  let back="", front="", x=-10, i=0;
  while (x<1010){ const w=30+rnd()*30,h=120+rnd()*90,c=i%2?B1:B3; back+=`<rect x="${f1(x)}" y="${f1(BASE-h)}" width="${f1(w)}" height="${f1(h)}" fill="${c}"/>${i%3===0?`<path d="M${f1(x)} ${f1(BASE-h)} L${f1(x+w/2)} ${f1(BASE-h-w*.9)} L${f1(x+w)} ${f1(BASE-h)}Z" fill="${c}"/>`:""}`; x+=w+rnd()*26; i++; }
  x=-6; i=0;
  while (x<1004){ const w=Math.round(44+rnd()*30),h=Math.round(46+rnd()*40); front+=house(x,w,h,walls[(i*3)%walls.length],roofs[(i*5)%roofs.length],(i*7+1)%4); x+=w+2; i++; }
  let stars="", waves="", dashes="";
  for (let k=0;k<70;k++){ const sx=rnd()*1000,sy=rnd()*300,r=1.6+rnd()*2.2; stars+=k%3?`<circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(r*.5)}"/>`:`<path d="M${f1(sx-r)} ${f1(sy)} h${f1(r*2)} M${f1(sx)} ${f1(sy-r)} v${f1(r*2)}" stroke="${CR}" stroke-width="1.1" stroke-linecap="round"/>`; }
  for (let r=0;r<8;r++){ let d=""; const y=506+r*13; for (let wx=-20+(r%2)*10;wx<1020;wx+=20) d+=`M${wx} ${y} q5 -6 10 0 `; waves+=`<path d="${d}" fill="none" stroke="${r%3===0?TL:B3}" stroke-width="2" stroke-linecap="round"/>`; }
  for (let k=0;k<40;k++) dashes+=`<rect x="${f1(rnd()*1000)}" y="${f1(498+rnd()*96)}" width="${f1(8+rnd()*18)}" height="2.4" rx="1.2"/>`;
  const boat=(bx,by,k,hull,sail)=>`<g transform="translate(${bx} ${by}) scale(${k})"><path d="M-30 0 H32 L24 12 H-22Z" fill="${hull}"/><path d="M-30 0 H32 L30 3 H-28Z" fill="${CR}"/><rect x="-1" y="-58" width="2.4" height="58" fill="${NV}"/><path d="M3 -56 L28 -6 H3Z" fill="${sail}"/><path d="M3 -40 L11 -24 H3Z M3 -22 L20 -6 H3Z" fill="${RD}" opacity=".85"/><path d="M-3 -50 L-24 -6 H-3Z" fill="${WH}"/><path d="M1.4 -58 l12 4 l-12 4Z" fill="${PD}"/></g>`;
  const p1="M0 0 H1000 V120 C 860 150 720 96 560 126 C 400 156 220 100 0 136Z", p2="M0 268 C 180 236 340 280 520 256 C 700 232 860 270 1000 246 V330 H0Z", p3=`M0 400 C 120 360 260 372 380 392 C 520 414 660 356 800 372 C 900 384 960 366 1000 372 V${BASE} H0Z`;
  const both=(d,c,p)=>`<path d="${d}" fill="${c}"/><path d="${d}" fill="url(#${p})"/>`;
  return `<svg class="scenery" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>
    <pattern id="hatch" width="6" height="5" patternUnits="userSpaceOnUse"><rect width="6" height="1.4" fill="#fff" opacity=".45"/></pattern>
    <pattern id="lines" width="8" height="7" patternUnits="userSpaceOnUse"><rect width="8" height="1.2" fill="#fff" opacity=".14"/></pattern>
    <pattern id="dots" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.1" fill="#fff" opacity=".3"/><circle cx="5.5" cy="5.5" r="1.1" fill="#fff" opacity=".3"/></pattern></defs>
    <rect width="1000" height="600" fill="${B2}"/>${both(p1,B1,"dots")}${both(p2,B3,"lines")}<g fill="${CR}">${stars}</g>
    <circle cx="770" cy="112" r="64" fill="${PK}" opacity=".35"/><circle cx="770" cy="112" r="64" fill="url(#dots)"/><circle cx="770" cy="112" r="44" fill="${CR}"/><path d="M770 68 a44 44 0 0 1 0 88Z" fill="${TN}" opacity=".35"/><circle cx="756" cy="100" r="7" fill="${TN}" opacity=".5"/><circle cx="782" cy="128" r="10" fill="${TN}" opacity=".4"/>
    ${cloud(420,150,1.1,PK)}${cloud(930,214,.9,WH)}${cloud(610,60,.6,TL)}${cloud(130,210,1,PK)}${cloud(270,70,.7,WH)}
    ${both(p3,TD,"lines")}${back}
    <rect x="352" y="${BASE-176}" width="30" height="176" fill="${TN}"/><rect x="371" y="${BASE-176}" width="11" height="176" fill="${NV}" opacity=".14"/><path d="M346 ${BASE-176} L367 ${BASE-252} L388 ${BASE-176}Z" fill="${TD}"/><path d="M367 ${BASE-252} L388 ${BASE-176} H367Z" fill="${NV}" opacity=".18"/><circle cx="367" cy="${BASE-150}" r="9" fill="${CR}"/><path d="M367 ${BASE-150} v-6 M367 ${BASE-150} h4" stroke="${NV}" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="596" y="${BASE-104}" width="132" height="104" fill="${CR}"/><rect x="680" y="${BASE-104}" width="48" height="104" fill="${NV}" opacity=".12"/>${both(`M612 ${BASE-104} a50 50 0 0 1 100 0Z`,TL,"hatch")}<rect x="654" y="${BASE-176}" width="16" height="22" fill="${CR}"/><path d="M650 ${BASE-176} L662 ${BASE-196} L674 ${BASE-176}Z" fill="${RD}"/><rect x="590" y="${BASE-110}" width="144" height="8" fill="${B1}"/>
    <path d="M884 ${BASE} L890 ${BASE-150} H912 L918 ${BASE}Z" fill="${CR}"/><path d="M886.4 ${BASE-60} L887.6 ${BASE-90} H914.4 L915.6 ${BASE-60}Z M888.8 ${BASE-120} L890 ${BASE-150} H912 L913.2 ${BASE-120}Z" fill="${RD}"/><rect x="884" y="${BASE-158}" width="34" height="8" fill="${NV}"/><rect x="891" y="${BASE-178}" width="20" height="20" fill="${TL}"/><path d="M888 ${BASE-178} L901 ${BASE-196} L914 ${BASE-178}Z" fill="${RD}"/>
    ${front}<rect y="${BASE}" width="1000" height="116" fill="${B1}"/><rect y="${BASE}" width="1000" height="9" fill="${CR}"/><rect y="${BASE+9}" width="1000" height="4" fill="${NV}"/>${waves}<g fill="${CR}" opacity=".55">${dashes}</g>
    ${boat(450,548,1,RD,CR)}${boat(790,566,1.25,NV,PK)}${boat(610,524,.7,TD,CR)}${boat(960,530,.8,RD,CR)}${boat(150,560,1.1,NV,CR)}</svg>`;
}
