{
$("hero").insertAdjacentHTML("afterbegin", scenery());
let code = API.code || API.store.get("lanterns_last") || "", key = code && API.hostKey(code), data = null, conn = null, tt = 0, arm = 0;
const toast = m => { $("toast").textContent = m; $("toast").classList.add("on"); clearTimeout(tt); tt = setTimeout(() => $("toast").classList.remove("on"), 3200); };
const row = (q, acts) => `<li class="item"><div><div class="t">${esc(q.text)}</div><div class="m">${[esc(byline(q)), votesTxt(q.votes)].filter(Boolean).join(" · ")}</div></div><div class="row">${acts.map(([a,t,c]) => `<button class="btn ${c||""}" data-id="${q.id}" data-act="${a}">${t}</button>`).join("")}</div></li>`;
function fill(id, n, items, acts, none){ $(n).textContent = items.length ? `(${items.length})` : ""; $(id).innerHTML = items.map(q => row(q, acts)).join("") || `<li class="sub">${none}</li>`; }
function render(){
  $("title").textContent = data.title;
  fill("pend", "nPend", data.items.filter(q => !q.approved), [["approve","אישור","primary"],["hide","דחייה"]], data.moderated ? "אין פריטים שממתינים." : "בסדנה הזו פריטים עולים ללוח מיד, ללא אישור.");
  fill("open", "nOpen", ranked(data.items), [["answer","סימון כנדון"],["hide","הסרה מהלוח"]], "אין פריטים בלוח.");
  fill("done", "nDone", data.items.filter(q => q.answered), [["reopen","החזרה לדיון"]], "עדיין לא נדונו פריטים.");
  $("toggle").textContent = data.is_open ? "סגירת ההצבעה" : "פתיחת ההצבעה";
}
function start(){
  $("login").hidden = true;
  conn = API.live(code, {key, wait:250, poll:10000,
    onData(d){
      if (!data){ API.store.set("lanterns_host_"+code, key); API.store.set("lanterns_last", code); $("room").hidden = false; $("code").textContent = code; $("url").textContent = API.joinUrl(code); $("qr").innerHTML = qrSVG(API.joinUrl(code)); $("boardLink").href = API.boardUrl(code); }
      data = d; render();
    },
    onError(e){ if (e.code === "host_denied" || e.code === "session_not_found" || !data){ conn.stop(); login(e.code === "session_not_found" ? "קוד הסדנה או מפתח המנחה שגויים." : e.message); } else toast(e.message); },
    onStatus(on){ $("link").classList.toggle("on", on); $("link").setAttribute("aria-label", on ? "מחובר" : "מתחבר מחדש"); }
  });
}
function login(m){ data = null; $("room").hidden = true; $("login").hidden = false; $("codeIn").value = code || ""; $("loginErr").textContent = m || ""; }
$("login").onsubmit = e => { e.preventDefault(); if (!API.ready) return; code = API.cleanCode($("codeIn").value); key = $("keyIn").value.trim(); $("keyIn").value = ""; if (code && key) start(); };
async function run(b, name, args, ok){ b.disabled = true; try { await API.rpc(name, {p_code:code, p_key:key, ...args}); if (ok) toast(ok); } catch (e){ toast(e.message); } b.disabled = false; conn.refresh(); }
document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) run(b, "host_item", {p_item:+b.dataset.id, p_action:b.dataset.act}); });
$("toggle").onclick = e => run(e.target, "host_session", {p_action: data.is_open ? "close" : "open"});
$("reset").onclick = e => {
  const b = e.target;
  if (!arm){ b.textContent = "לחיצה נוספת תמחק את כל הקולות"; b.classList.add("danger"); arm = setTimeout(disarm, 5000); return; }
  disarm(); run(b, "host_session", {p_action:"reset_votes"}, "כל הקולות אופסו.");
};
function disarm(){ clearTimeout(arm); arm = 0; $("reset").textContent = "איפוס כל הקולות"; $("reset").classList.remove("danger"); }
$("copy").onclick = async () => { try { await navigator.clipboard.writeText(API.joinUrl(code)); toast("הקישור הועתק."); } catch { toast("ההעתקה נחסמה. אפשר לסמן את הקישור ולהעתיק."); } };
$("logout").onclick = () => { conn.stop(); API.store.del("lanterns_host_"+code); API.store.del("lanterns_last"); key = code = ""; login(); };
if (!API.ready) login("החיבור למסד הנתונים עדיין לא הוגדר."); else if (code && key) start(); else login();
}
