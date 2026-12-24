{
$("skycard").insertAdjacentHTML("afterbegin", scenery());
$("stage").insertAdjacentHTML("afterbegin", scenery());
const code = API.code, key = API.staffToken(), sky = $("sky"), nodes = new Map();
let data = {items:[], title:""}, tab = "open", selected = null, mode = null, curId = null, busy = false, first = true;
const top = () => ranked(data.items);

function layout(){
  const W = sky.clientWidth, H = sky.clientHeight; if (!W) return;
  const cap = Math.max(5, Math.min(12, Math.floor(W/52)));
  const lane = q => (q.id*0.6180339887) % 1;
  const shown = top().slice(0, cap).sort((a,b) => lane(a) - lane(b)), n = shown.length || 1;
  const slot = (W-56-10)/n, bw = Math.max(40, Math.min(96, slot*1.18)), bh = bw*114/68;
  const ground = H-24, max = Math.ceil((Math.max(8, ...shown.map(q => q.votes))+2)/10)*10;
  const yFor = v => (ground-bh) - (v/max)*(ground-bh-30);
  const step = max <= 10 ? 5 : max <= 30 ? 10 : max <= 60 ? 20 : 50; let g = "";
  for (let v = step; v <= max; v += step) g += `<div class="gridline" style="top:${yFor(v)+bh*.82}px"><span>${v}</span></div>`;
  $("grid").innerHTML = g;
  const keep = new Set(shown.map(q => q.id));
  for (const [id, el] of nodes) if (!keep.has(id)){
    nodes.delete(id); el.classList.add("leaving");
    if (data.items.find(q => q.id === id)?.answered) el.style.transform = `translate(${el._x}px,${-bh-80}px)`;
    setTimeout(() => el.remove(), reduce ? 0 : 1200);
  }
  shown.forEach((q,i) => {
    let el = nodes.get(q.id); const x = 56+slot*i+(slot-bw)/2, to = `translate(${x}px,${yFor(q.votes)}px)`;
    if (!el){
      el = document.createElement("button"); el.className = "lantern"; el.onclick = () => { selected = selected === q.id ? null : q.id; render(); };
      nodes.set(q.id, el); $("lanterns").append(el);
      el.style.transform = first ? to : `translate(${x}px,${ground-bh*.5}px)`; el.getBoundingClientRect();
    }
    el._x = x; el.style.width = bw+"px"; el.style.height = bh+"px"; el.style.transform = to;
    if (el._v !== q.votes){ el.innerHTML = lanternSVG(q); el._v = q.votes; }
    el.setAttribute("aria-pressed", selected === q.id); el.setAttribute("aria-label", `${votesTxt(q.votes)}: ${q.text}`);
  });
  if (data.title) first = false;
}
function render(){
  $("title").textContent = data.title + (data.is_open === false ? " | ההצבעה סגורה" : "");
  const open = top(), done = data.items.filter(q => q.answered).sort((a,b) => b.answeredAt-a.answeredAt), isOpen = tab === "open";
  $("tOpen").textContent = `לדיון ${open.length}`; $("tDone").textContent = `נדונו ${done.length}`;
  $("tOpen").setAttribute("aria-selected", isOpen); $("tDone").setAttribute("aria-selected", !isOpen);
  $("list").innerHTML = (isOpen ? open : done).map((q,i) => `<li style="--c:${isOpen ? pal(q).color : "var(--raise)"};--ci:${isOpen ? pal(q).ink : "var(--soft)"}"><span class="rank">${isOpen ? i+1 : "✓"}</span><div><div class="t">${esc(q.text)}</div>${byline(q) ? `<div class="m">${esc(byline(q))}</div>` : ""}</div><b aria-label="${votesTxt(q.votes)}">${q.votes}</b></li>`).join("") || `<li class="empty" style="display:block">${isOpen ? "אין כרגע פריטים לדיון." : "עדיין לא נדונו פריטים."}</li>`;
  const s = open.find(q => q.id === selected); $("caption").hidden = !s; if (s) $("caption").textContent = s.text;
  layout(); if (mode === "focus" && !busy) renderFocus();
}
function renderFocus(){
  const r = top(); let i = r.findIndex(q => q.id === curId); if (i < 0){ i = 0; curId = r[0]?.id ?? null; }
  const q = r[i], done = data.items.filter(x => x.answered).length;
  $("sCount").textContent = `${r.length} לדיון, ${done} כבר נדונו`;
  if (!q){ $("sBody").innerHTML = `<div class="bigjoin"><h2>כל הפריטים נדונו</h2></div>`; return; }
  $("sBody").innerHTML = `<div class="focus"><div class="fl" id="fl">${lanternSVG(q, true)}</div><div class="fcard"><div class="sub" style="font-size:20px;font-weight:700">${isAsk(q) ? "שאלה" : "היגד"} במקום ${i+1}, ${votesTxt(q.votes)}</div><div class="q">${esc(q.text)}</div>${byline(q) ? `<div class="sub" style="font-size:18px">${esc(byline(q))}</div>` : ""}<div class="row">${key ? `<button class="btn primary" id="fDone">סימון כנדון</button>` : ""}<button class="btn" id="fNext"${r.length < 2 ? " disabled" : ""}>הפריט הבא</button>${i ? `<button class="btn" id="fTop">חזרה לפריט המוביל</button>` : ""}</div></div></div>`;
  if (key) $("fDone").onclick = finish;
  $("fNext").onclick = () => move(1); if (i) $("fTop").onclick = () => { curId = r[0].id; renderFocus(); };
}
function move(d){ const r = top(), i = r.findIndex(q => q.id === curId); if (r.length){ curId = r[(i+d+r.length) % r.length].id; renderFocus(); } }
async function finish(){
  if (busy || !key) return; const id = curId; if (id == null) return; busy = true; $("fDone").disabled = true;
  try {
    await API.rpc("host_item", {p_code:code, p_key:key, p_item:id, p_action:"answer"});
    $("fl")?.classList.add("up"); await new Promise(r => setTimeout(r, reduce ? 0 : 750));
    const q = data.items.find(x => x.id === id); if (q){ q.answered = true; q.answeredAt = Date.now(); }
    curId = null;
  } catch (e){ warn(e.message); }
  busy = false; render();
}
const warn = m => { $("toast").textContent = m; $("toast").classList.add("on"); setTimeout(() => $("toast").classList.remove("on"), 4000); };
function openStage(m){
  mode = m; $("stage").hidden = false; $("stage").setAttribute("aria-label", m === "join" ? "הצטרפות" : "תצוגת דיון");
  if (m === "join"){ $("sCount").textContent = data.title; $("sBody").innerHTML = `<div class="bigjoin"><h2>סורקים ומצטרפים</h2>${qrSVG(API.joinUrl(code))}<div class="code">${code}</div></div>`; }
  else { curId = null; renderFocus(); }
  $("sExit").focus();
}
const close = () => { mode = null; $("stage").hidden = true; render(); };
$("present").onclick = () => openStage("focus"); $("joinstrip").onclick = () => openStage("join"); $("sExit").onclick = close;
$("tOpen").onclick = () => { tab = "open"; render(); }; $("tDone").onclick = () => { tab = "done"; render(); };
document.addEventListener("keydown", e => {
  if (!mode) return;
  if (e.key === "Escape") close();
  else if (mode === "focus" && e.key === "ArrowLeft") move(1);
  else if (mode === "focus" && e.key === "ArrowRight") move(-1);
  else if (mode === "focus" && e.code === "KeyA" && !e.ctrlKey && !e.metaKey) finish();
});
if (!API.ready) $("title").textContent = "החיבור למסד הנתונים עדיין לא הוגדר.";
else if (!code) location.replace("host.html");
else {
  $("joinstrip").innerHTML = `${qrSVG(API.joinUrl(code))}<span><span class="sub">סורקים ומצטרפים</span><br><span class="code">${code}</span></span>`;
  API.live(code, {wait:250, poll:10000, onData(d){ data = d; render(); }, onError(e){ if (e.code === "session_not_found") $("title").textContent = e.message; warn(e.message); }, onStatus(on){ $("link").classList.toggle("on", on); $("link").setAttribute("aria-label", on ? "מחובר" : "מתחבר מחדש"); }});
}
new ResizeObserver(layout).observe(sky);
}
