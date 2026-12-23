{
$("hero").insertAdjacentHTML("afterbegin", scenery());
const arrow = `<svg viewBox="0 0 12 9" aria-hidden="true"><path d="M6 0 L12 9 H0Z" fill="currentColor"/></svg>`;
let code = API.code, data = null, conn = null, tt = 0;
const inflight = new Map();   // הצבעות שנשלחו וטרם אושרו
const toast = m => { $("toast").textContent = m; $("toast").classList.add("on"); clearTimeout(tt); tt = setTimeout(() => $("toast").classList.remove("on"), 3200); };

function row(q){
  const by = byline(q), off = q.answered || !data.is_open;
  return `<li class="item"><div><div class="t">${esc(q.text)}</div>${by ? `<div class="m">${esc(by)}</div>` : ""}</div><button class="vote" data-id="${q.id}" aria-pressed="${q.voted}" aria-label="${q.voted ? "ביטול הצבעה" : "הצבעה"}, ${votesTxt(q.votes)}"${off ? " disabled" : ""}>${arrow}${q.votes}</button></li>`;
}
function render(){
  $("title").textContent = data.title;
  $("closed").hidden = data.is_open; $("dock").hidden = !data.is_open;
  const items = data.items.filter(q => !q.answered);   // סדר קבוע, כדי שכפתור לא יזוז מתחת לאצבע
  const focus = document.activeElement?.dataset?.id;
  $("items").innerHTML = items.map(row).join("") || `<li class="empty">עדיין אין פריטים. אפשר להוסיף את הראשון.</li>`;
  const done = data.items.filter(q => q.answered);
  $("doneWrap").hidden = !done.length; $("done").innerHTML = done.map(row).join("");
  if (focus) document.querySelector(`[data-id="${focus}"]`)?.focus();
}
function start(){
  $("enter").hidden = true;
  conn = API.live(code, {wait:700, jitter:900, poll:20000,
    onData(d){
      for (const q of d.items) if (inflight.has(q.id)){ const on = inflight.get(q.id); if (q.voted !== on){ q.votes += on ? 1 : -1; q.voted = on; } }
      data = d; $("room").hidden = false; render();
    },
    onError(e){ if (e.code === "session_not_found"){ conn.stop(); enter(e.message); } else toast(e.message); },
    onStatus(on){ $("link").classList.toggle("on", on); $("link").setAttribute("aria-label", on ? "מחובר" : "מתחבר מחדש"); }
  });
}
function enter(msg){ $("room").hidden = $("dock").hidden = true; $("enter").hidden = false; $("codeIn").value = code; $("enterErr").textContent = msg || ""; }
$("enter").onsubmit = e => { e.preventDefault(); const c = API.cleanCode($("codeIn").value); if (c) location.search = "?s=" + c; };

document.addEventListener("click", async e => {
  const b = e.target.closest(".vote"); if (!b || b.disabled) return;
  const q = data.items.find(x => x.id === +b.dataset.id); if (!q || inflight.has(q.id)) return;
  const on = !q.voted; inflight.set(q.id, on); q.voted = on; q.votes += on ? 1 : -1; render();
  try { await API.rpc("vote", {p_code:code, p_item:q.id, p_voter:API.voter, p_on:on}); }
  catch (err){ toast(err.message); }
  inflight.delete(q.id); conn.refresh();
});
const dlg = $("dlg");
$("addOpen").onclick = () => { $("addErr").textContent = ""; dlg.showModal(); $("text").focus(); };
$("cancel").onclick = () => dlg.close();
$("text").oninput = () => $("count").textContent = `${$("text").value.length} / 200`;
$("addForm").onsubmit = async e => {
  e.preventDefault();
  const text = $("text").value.trim().replace(/\s+/g, " "); if (!text) return;
  $("send").disabled = true; $("addErr").textContent = "";
  try {
    await API.rpc("add", {p_code:code, p_voter:API.voter, p_text:text, p_who:$("who").value, p_role:$("role").value});
    $("text").value = ""; $("text").oninput(); dlg.close();
    toast(data.moderated ? "נשלח. הפריט יופיע לאחר אישור המנחה." : "הפריט נוסף ללוח."); conn.refresh();
  } catch (err){ $("addErr").textContent = err.message; }
  $("send").disabled = false;
};
if (!API.ready) enter("החיבור למסד הנתונים עדיין לא הוגדר."); else if (code) start(); else enter();
}
