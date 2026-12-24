/* חיבור משותף לשלושת המסכים: קריאה, פעולות ועדכון חי */
(() => {
  const cfg = window.LANTERNS_CONFIG || {};
  const store = {
    get(k){ try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v){ try { localStorage.setItem(k, v); } catch {} },
    del(k){ try { localStorage.removeItem(k); } catch {} }
  };
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() :
    "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
  let voter = store.get("lanterns_voter");
  if (!voter){ voter = uuid(); store.set("lanterns_voter", voter); }

  const ready = Boolean(cfg.url && cfg.key);
  const client = ready ? window.supabase.createClient(cfg.url, cfg.key, {auth:{persistSession:false, autoRefreshToken:false}}) : null;
  const MESSAGES = {
    session_not_found: "לא נמצאה סדנה עם הקוד הזה.",
    host_denied: "פג תוקף הכניסה. יש להיכנס שוב עם סיסמת הצוות.",
    wrong_password: "הסיסמה שגויה.",
    too_many_tries: "היו יותר מדי ניסיונות. אפשר לנסות שוב בעוד 10 דקות.",
    too_many_seed: "אפשר לפתוח סדנה עם עד 60 פריטים.",
    session_closed: "הסדנה סגורה כרגע להוספת פריטים.",
    vote_closed: "ההצבעה על הפריט הזה סגורה.",
    too_many_items: "אפשר להוסיף עד 10 פריטים בסדנה."
  };
  async function rpc(name, args){
    if (!ready) throw new Error("החיבור למסד הנתונים עדיין לא הוגדר.");
    const {data, error} = await client.rpc("lanterns_" + name, args);
    if (error){
      const e = new Error(MESSAGES[error.message] || "החיבור נכשל. ננסה שוב בעוד רגע.");
      e.code = error.message; throw e;
    }
    return data;
  }
  const staffToken = () => store.get("lanterns_staff");
  const cleanCode = s => String(s || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

  async function snapshot(code, key){
    const d = await rpc("get", {p_code: code, p_voter: voter, p_key: key || null});
    d.items = d.items.map(i => ({...i, at: Date.parse(i.created_at), answered: Boolean(i.answered_at), answeredAt: i.answered_at ? Date.parse(i.answered_at) : 0}));
    return d;
  }

  /* קורא תמונת מצב בכל איתות, לכל היותר פעם ב-wait. בדיקה מחזורית מגבה חיבור שנותק. */
  function live(code, {key, wait = 300, jitter = 0, poll = 15000, onData, onError, onStatus}){
    let timer = null, running = false, again = false, stopped = false;
    async function pull(){
      timer = null;
      if (stopped) return;
      if (running){ again = true; return; }
      running = true;
      try { const d = await snapshot(code, key); if (!stopped) onData(d); }
      catch (e){ if (!stopped && onError) onError(e); }
      running = false;
      if (again){ again = false; ping(); }
    }
    const ping = () => { if (!timer && !stopped) timer = setTimeout(pull, wait + Math.random()*jitter); };
    const ch = client.channel("lanterns:" + code).on("broadcast", {event:"changed"}, ping)
      .subscribe(s => { if (onStatus) onStatus(s === "SUBSCRIBED"); if (s === "SUBSCRIBED") ping(); });
    const iv = setInterval(ping, poll);
    const wake = () => { if (!document.hidden) ping(); };
    document.addEventListener("visibilitychange", wake);
    pull();
    return {refresh: pull, stop(){ stopped = true; clearInterval(iv); clearTimeout(timer); document.removeEventListener("visibilitychange", wake); client.removeChannel(ch); }};
  }

  const base = location.href.replace(/[?#].*$/, "").replace(/[^/]*$/, "");
  window.API = {
    ready, voter, store, rpc, snapshot, live, staffToken, cleanCode, say: c => MESSAGES[c],
    code: cleanCode(new URLSearchParams(location.search).get("s")),
    joinUrl: c => `${base}?s=${c}`,
    hostUrl: c => `${base}host.html${c ? "?s=" + c : ""}`,
    boardUrl: c => `${base}board.html?s=${c}`
  };
})();
