// Sleepy Hallows launcher sign-in, step 2 (moved out of launcher-login/done/index.html on 2026-11-19 for a strict
// Content-Security-Policy). Supabase's client is the self-hosted /vendor/supabase-js-2.47.10/supabase.js, loaded first.
// 2026-11-19 (security review): when the launcher's sign-in was started from a different network than this browser,
// the launcher function answers "confirm_network" and this page asks the player before anything is approved - a link sent
// by someone else can no longer quietly hand that person the player's game account. "No" cancels that sign-in for good.
const SUPABASE_URL = "https://cltsqinfyjdxlfdxhuts.supabase.co";
const SUPABASE_KEY = "sb_publishable_mDRR86y-GXMsXDm64TvKaw_7OxXytaN";
const FN = SUPABASE_URL + "/functions/v1/launcher";
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce", persistSession: true } });
const $ = (id) => document.getElementById(id);

function button(text, cls, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = text;
  b.addEventListener("click", onClick);
  return b;
}

function done(ok, title, msg, link) {
  $("spin").style.display = "none";
  $("title").textContent = title;
  $("title").className = ok ? "ok" : "bad";
  $("msg").textContent = msg;
  $("extra").replaceChildren();
  // only ever link to a Discord invite (the function's INVITE_URL), never to anything else it might return
  if (typeof link === "string" && /^https:\/\/discord\.(gg|com)\//.test(link)) {
    const a = document.createElement("a");
    a.className = "btn";
    a.href = link;
    a.rel = "noopener noreferrer";
    a.textContent = "Join the Discord";
    $("extra").append(a);
  }
}

async function signOut() {
  await supabase.auth.signOut().catch(() => {});
  try { sessionStorage.removeItem("sh_session"); } catch {}
}

async function approve(session, sessionId, extra) {
  const r = await fetch(FN + "/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + session.access_token },
    body: JSON.stringify({ sessionId, providerToken: session.provider_token, ...extra }),
  });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}

async function show(r) {
  const data = r.data;
  if (r.ok && data.result === "confirm_network") {
    // ask first; the browser keeps its sign-in until the player answers
    $("spin").style.display = "none";
    $("title").textContent = "Is this your launcher?";
    $("title").className = "warn";
    $("msg").textContent = data.message || "This sign-in was started from a different network than this browser.";
    const code = document.createElement("div");
    code.className = "code";
    code.textContent = data.userCode || "";
    const yes = button("Yes, it's my launcher and the code matches", "btn", async () => {
      yes.disabled = no.disabled = true;
      await finishWith({ confirmNetwork: true });
    });
    const no = button("No - cancel this sign-in", "btn alt", async () => {
      yes.disabled = no.disabled = true;
      await finishWith({ decline: true });
    });
    $("extra").replaceChildren(code, yes, no);
    return;
  }
  await signOut();   // the launcher, not the browser, holds the session
  if (r.ok && data.result === "approved") done(true, "Done!", "Return to the Sleepy Hallows launcher - it will start the game.");
  else if (data.result === "declined") done(false, "Cancelled", "That sign-in was cancelled. Nothing was signed in.");
  else if (data.result === "not_member" || data.error === "not_member") done(false, "Not a member yet", data.message || "You are not in the Sleepy Hallows Discord. Join it first.", data.link);
  else if (data.result === "banned" || data.error === "banned") done(false, "Account banned", data.message || "This account is banned from Sleepy Hallows.");
  else if (data.result === "vpn") done(false, "Connection not allowed", data.message || "Sleepy Hallows does not allow VPNs, proxies or Tor. Turn it off and try again.");
  else done(false, "Sign-in didn't complete", data.message || "Please start again from the launcher.");
}

let current = null;
async function finishWith(extra) {
  await show(await approve(current.session, current.sessionId, extra));
}

async function finish() {
  // supabase-js completes the PKCE exchange from the URL on load; get the session + Discord provider token
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { done(false, "Sign-in didn't complete", "Please start again from the launcher."); return; }
  const sessionId = (() => { try { return sessionStorage.getItem("sh_session"); } catch { return null; } })();
  if (!sessionId) { await signOut(); done(false, "Sign-in link lost", "Open the sign-in page from the launcher again."); return; }
  current = { session, sessionId };
  await finishWith({});
}

finish().catch(async (e) => { await signOut(); done(false, "Something went wrong", String(e && e.message || e)); });
