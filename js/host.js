{
$("hero").insertAdjacentHTML("afterbegin", scenery());
const DEFAULT_ITEMS = [
  "קל לי יותר לבצע משימה בעצמי מאשר להאציל אותה.",
  "איך מובילים צוות בשינוי שגם לי עדיין יש לגביו סימני שאלה?",
  "אני דוחה שיחות משוב מורכבות יותר ממה שנכון לדחות.",
  "רוב הזמן שלי מוקדש לדחוף, ומעט מדי ממנו לחשוב.",
  "בצוות שלי אפשר לומר בקול שמשהו לא עובד.",
  "אילו משימות בצוות שלי נכון להעביר ל-AI, ואילו חייבות להישאר בידי אנשים?",
  "העובדים שלי יודעים בדיוק מה מצופה מהם.",
  "איך משפיעים על ממשקים שאין לי סמכות ישירה עליהם?",
  "שיתוף הפעולה בין המחלקות תלוי יותר ביחסים אישיים מאשר בתהליכים.",
  "אנחנו ממהרים לפתור בעיות לפני שהבנו אותן לעומק.",
  "איזה הרגל ניהולי אחד כדאי לי לשנות כבר מחר בבוקר?",
  "אני נותן מספיק מילה טובה על עבודה שנעשתה היטב."
];
const code = API.code;
let key = API.staffToken(), data = null, conn = null, tt = 0;
const toast = m => { $("toast").textContent = m; $("toast").classList.add("on"); clearTimeout(tt); tt = setTimeout(() => $("toast").classList.remove("on"), 3200); };
const show = id => ["login","home","room"].forEach(x => $(x).hidden = x !== id);

/* כניסה */
function login(m){ conn?.stop(); conn = null; data = null; key = null; API.store.del("lanterns_staff"); $("title").textContent = "כניסה לצוות NGG"; $("loginErr").textContent = m || ""; show("login"); $("pw").focus(); }
$("login").onsubmit = async e => {
  e.preventDefault(); if (!API.ready) return;
  const b = $("login").querySelector("button"); b.disabled = true; $("loginErr").textContent = "";
  try {
    const r = await API.rpc("login", {p_password: $("pw").value});
    if (r.error) $("loginErr").textContent = API.say(r.error);
    else { key = r.token; API.store.set("lanterns_staff", key); $("pw").value = ""; go(); }
  } catch (err){ $("loginErr").textContent = err.message; }
  b.disabled = false;
};
$("logout").onclick = async () => { const t = key; login(); try { await API.rpc("logout", {p_token: t}); } catch {} };
const go = () => code ? start() : home();

/* רשימת הסדנאות ופתיחת סדנה */
async function home(){
  try {
    const l = await API.rpc("sessions_list", {p_token: key});
    $("title").textContent = "הסדנאות של הצוות"; show("home");
    $("sessions").innerHTML = l.map(s => `<li class="item"><div><div class="t">${esc(s.title)}</div><div class="m">${new Date(s.created_at).toLocaleDateString("he-IL")} · קוד ${esc(s.code)} · ${s.is_open ? "פתוחה" : "סגורה"}${s.pending ? ` · ${s.pending} ממתינים לאישור` : ""}</div></div><div class="row"><a class="btn primary" href="${API.hostUrl(s.code)}">ניהול</a><a class="btn" href="${API.boardUrl(s.code)}" target="_blank" rel="noopener">לוח להקרנה</a></div></li>`).join("") || `<li class="sub">עדיין אין סדנאות.</li>`;
  } catch (e){ login(e.code === "host_denied" || !e.code ? e.message : "החיבור נכשל. אפשר לנסות שוב."); }
}
const form = on => { $("newForm").hidden = !on; $("newOpen").hidden = on; };
$("newOpen").onclick = () => { if (!$("nItems").value) $("nItems").value = DEFAULT_ITEMS.join("\n"); $("newErr").textContent = ""; form(true); $("nTitle").focus(); };
$("newCancel").onclick = () => form(false);
$("newForm").onsubmit = async e => {
  e.preventDefault();
  const items = $("nItems").value.split("\n").map(x => x.trim().replace(/\s+/g, " ")).filter(Boolean), long = items.findIndex(x => x.length > 200);
  if (!$("nTitle").value.trim()){ $("newErr").textContent = "יש לכתוב שם לסדנה."; return; }
  if (long >= 0){ $("newErr").textContent = `פריט ${long+1} ארוך מ-200 תווים.`; return; }
  $("create").disabled = true;
  try { location.href = API.hostUrl(await API.rpc("session_create", {p_token: key, p_title: $("nTitle").value, p_items: items, p_moderated: $("nMod").checked})); }
  catch (err){ if (err.code === "host_denied") login(err.message); else $("newErr").textContent = err.message; }
  $("create").disabled = false;
};

/* ניהול סדנה */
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
  $("code").textContent = code; $("url").textContent = API.joinUrl(code); $("qr").innerHTML = qrSVG(API.joinUrl(code)); $("boardLink").href = API.boardUrl(code);
  conn = API.live(code, {key, wait:250, poll:10000,
    onData(d){ data = d; show("room"); render(); },
    onError(e){ if (e.code === "host_denied") login(e.message); else if (e.code === "session_not_found") location.replace(API.hostUrl()); else { if (!data) $("title").textContent = e.message; toast(e.message); } },
    onStatus(on){ $("link").classList.toggle("on", on); $("link").setAttribute("aria-label", on ? "מחובר" : "מתחבר מחדש"); }
  });
}
async function run(b, name, args, ok){ b.disabled = true; try { await API.rpc(name, args); if (ok) toast(ok); } catch (e){ toast(e.message); } b.disabled = false; conn?.refresh(); }
document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) run(b, "host_item", {p_code:code, p_key:key, p_item:+b.dataset.id, p_action:b.dataset.act}); });
$("toggle").onclick = e => run(e.target, "host_session", {p_code:code, p_key:key, p_action: data.is_open ? "close" : "open"});
function twice(id, ask, act){   // פעולה שמצריכה לחיצה שנייה לאישור
  const b = $(id), label = b.textContent; let arm = 0;
  const off = () => { clearTimeout(arm); arm = 0; b.textContent = label; b.classList.remove("danger"); };
  b.onclick = () => { if (arm){ off(); act(b); } else { b.textContent = ask; b.classList.add("danger"); arm = setTimeout(off, 5000); } };
}
twice("reset", "לחיצה נוספת תמחק את כל הקולות", b => run(b, "host_session", {p_code:code, p_key:key, p_action:"reset_votes"}, "כל הקולות אופסו."));
twice("archive", "לחיצה נוספת תסגור את הסדנה ותסיר אותה מהרשימה", b => run(b, "session_archive", {p_token:key, p_code:code}));
$("copy").onclick = async () => { try { await navigator.clipboard.writeText(API.joinUrl(code)); toast("הקישור הועתק."); } catch { toast("ההעתקה נחסמה. אפשר לסמן את הקישור ולהעתיק."); } };
if (!API.ready) login("החיבור למסד הנתונים עדיין לא הוגדר."); else if (key) go(); else login();
}
