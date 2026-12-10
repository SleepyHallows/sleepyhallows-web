// Sleepy Hallows weighted realm poll client (externalized for strict CSP: script-src 'self').
// Uses the self-hosted /vendor/supabase-js-2.47.10/supabase.js loaded before this module.
const SUPABASE_URL = "https://cltsqinfyjdxlfdxhuts.supabase.co";
const SUPABASE_KEY = "sb_publishable_mDRR86y-GXMsXDm64TvKaw_7OxXytaN";
const FN = SUPABASE_URL + "/functions/v1/poll";
const SLUG = "new-class-realm";
const DEFAULT_CLOSES_AT = "2026-12-14T16:00:00Z"; // Monday, Dec 14, 2026 at 8:00 AM Pacific (PST)
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce", persistSession: true } });

const $ = (id) => document.getElementById(id);
const optsEl = $("opts");
const submitEl = $("submit");
const LABELS = { albion: "The Realm of Arthur", hibernia: "The Realm of Mordred", midgard: "The Realm of Morgana" };
const SHORT = { albion: "Albion", hibernia: "Hibernia", midgard: "Midgard" };

function readStoredToken() {
  try { return localStorage.getItem("sh_poll_tok") || sessionStorage.getItem("sh_poll_tok") || null; }
  catch { return null; }
}
function saveStoredToken(tok) {
  try {
    if (tok) localStorage.setItem("sh_poll_tok", tok);
    else { localStorage.removeItem("sh_poll_tok"); sessionStorage.removeItem("sh_poll_tok"); }
  } catch { /* storage blocked */ }
}

let providerToken = readStoredToken();
if (providerToken) saveStoredToken(providerToken);
let mineRealm = null;
let selected = null;
let initialPick = null;
try {
  const p = new URLSearchParams(location.search).get("pick");
  if (p && LABELS[p]) { initialPick = p; sessionStorage.setItem("sh_poll_pick", p); }
  else {
    const saved = sessionStorage.getItem("sh_poll_pick");
    if (saved && LABELS[saved]) initialPick = saved;
  }
} catch { /* ignore */ }
let hasVote = false;
let pollOpen = true;
let myWeight = 1;
let myTier = null;
let closesAtMs = Date.parse(DEFAULT_CLOSES_AT);
let countdownTimer = null;

function formatLocalClose(ms) {
  const dt = new Date(ms);
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(dt);
  } catch {
    return dt.toLocaleString();
  }
}

function setCloseTarget(iso) {
  const parsed = iso ? Date.parse(iso) : NaN;
  if (!Number.isNaN(parsed)) closesAtMs = parsed;
  const localEl = $("cdLocal");
  localEl.replaceChildren();
  const closed = Date.now() >= closesAtMs;
  localEl.append(closed ? "Poll closed " : "Closes ");
  const b = document.createElement("b");
  b.textContent = formatLocalClose(closesAtMs);
  localEl.append(b, " (your local time)");
  tickCountdown();
}

function tickCountdown() {
  const bar = $("countdownBar");
  const diff = closesAtMs - Date.now();
  if (diff <= 0) {
    $("cdDays").textContent = "00";
    $("cdHours").textContent = "00";
    $("cdMins").textContent = "00";
    $("cdSecs").textContent = "00";
    $("cdLabelText").textContent = "Voting Closed";
    bar.classList.add("is-closed");
    if (pollOpen) {
      pollOpen = false;
      enableOptions(false);
      submitEl.classList.add("hidden");
      if (myWeight && (hasVote || !($("gate").classList.contains("hidden")))) {
        setWeighStatus(myWeight, myTier, mineRealm, false);
      } else {
        $("weigh").textContent = "This poll has closed.";
      }
    }
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    return;
  }
  bar.classList.remove("is-closed");
  $("cdLabelText").textContent = "Voting Closes In";
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  $("cdDays").textContent = String(days);
  $("cdHours").textContent = pad(hours);
  $("cdMins").textContent = pad(mins);
  $("cdSecs").textContent = pad(secs);
}

function startCountdown() {
  setCloseTarget(DEFAULT_CLOSES_AT);
  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(tickCountdown, 1000);
}

async function api(action, extra, token) {
  try {
    const r = await fetch(FN, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + (token || SUPABASE_KEY) },
      body: JSON.stringify({ action, slug: SLUG, providerToken, ...(extra || {}) }),
    });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  } catch {
    return { ok: false, status: 0, data: { error: "network", message: "Could not reach the poll service. Check your connection and try again." } };
  }
}

function setMsg(text, cls) {
  const el = $("msg");
  el.textContent = text || "";
  el.className = cls ? "msg " + cls : "msg";
}

function highlightTier(tier, weight) {
  const pill = $("tierPill");
  const pillText = $("tierPillText");
  if (weight) {
    pillText.textContent = (tier ? tier + " \u00b7 " : "Free \u00b7 ") + weight + (weight === 1 ? " Vote" : " Votes");
    pill.classList.remove("hidden");
  } else {
    pill.classList.add("hidden");
  }
  const activeKey = tier ? tier.toLowerCase() : (weight ? "free" : "");
  for (const chip of $("tiersGrid").querySelectorAll(".tchip")) {
    chip.dataset.active = chip.dataset.tier === activeKey ? "1" : "0";
  }
}

function setWeighStatus(weight, tier, voteRealm, open) {
  const el = $("weigh");
  el.replaceChildren();
  highlightTier(tier, weight);
  const tierLabel = tier ? tier + " (" + weight + " votes)" : weight + (weight === 1 ? " vote" : " votes");
  if (!open) {
    if (voteRealm) {
      el.append("This poll has closed. Your ballot weighed ");
      const b1 = document.createElement("b"); b1.textContent = String(weight) + (tier ? " (" + tier + ")" : ""); el.append(b1);
      el.append(" on ");
      const b2 = document.createElement("b"); b2.textContent = LABELS[voteRealm] || voteRealm; el.append(b2);
      el.append(".");
    } else {
      el.textContent = "This poll has closed.";
    }
    return;
  }
  if (voteRealm) {
    el.append("Your ballot weighs ");
    const b1 = document.createElement("b"); b1.textContent = String(weight) + (tier ? " (" + tier + ")" : ""); el.append(b1);
    el.append(" and stands with ");
    const b2 = document.createElement("b"); b2.textContent = LABELS[voteRealm] || voteRealm; el.append(b2);
    el.append(". Pick another realm and submit to move it.");
  } else {
    el.append("Signed in as ");
    const b1 = document.createElement("b"); b1.textContent = tierLabel; el.append(b1);
    el.append(". Choose a realm banner below, then submit your vote.");
  }
}

function renderResults(rows, total) {
  const box = $("results");
  if (!rows || (!hasVote && pollOpen)) { box.classList.add("hidden"); return; }
  const cls = { albion: "alb", hibernia: "hib", midgard: "mid" };
  box.replaceChildren();

  const head = document.createElement("div");
  head.className = "results-head";
  const h2 = document.createElement("h2");
  h2.textContent = "Current Standings";
  const tot = document.createElement("span");
  tot.className = "results-total";
  tot.textContent = total + (total === 1 ? " total vote" : " total votes");
  head.append(h2, tot);
  box.append(head);

  for (const r of rows) {
    const pct = total > 0 ? Math.round((r.weight / total) * 100) : 0;
    const div = document.createElement("div");
    div.className = "bar";
    const row = document.createElement("div");
    row.className = "row";

    const left = document.createElement("span");
    left.className = "rname";
    const sw = document.createElement("span");
    sw.className = "rswatch " + (cls[r.realm] || "");
    left.append(sw, (LABELS[r.realm] || r.realm) + " (" + (SHORT[r.realm] || r.realm) + ")");

    const right = document.createElement("span");
    right.className = "rstat";
    const b = document.createElement("b");
    b.textContent = String(r.weight);
    right.append(b, (r.weight === 1 ? " vote" : " votes") + " \u00b7 " + pct + "%");

    row.append(left, right);
    const track = document.createElement("div");
    track.className = "track";
    const fill = document.createElement("div");
    fill.className = "fill " + (cls[r.realm] || "");
    fill.style.width = pct + "%";
    track.append(fill);
    div.append(row, track);
    box.append(div);
  }
  box.classList.remove("hidden");
}

function refreshCardBadges() {
  optsEl.dataset.hasSel = selected ? "1" : "0";
  for (const b of optsEl.querySelectorAll(".opt")) {
    const isMine = b.dataset.realm === mineRealm;
    const isSel = b.dataset.realm === selected;
    b.dataset.mine = isMine ? "1" : "0";
    b.dataset.sel = isSel ? "1" : "0";
    const badge = b.querySelector("[data-badge]");
    if (badge) {
      if (isMine && (!selected || isSel)) badge.textContent = "\u2713 Your Vote";
      else if (isSel) badge.textContent = "Selected";
      else if (isMine) badge.textContent = "\u2713 Your Vote";
    }
  }
}

function setMine(realm) {
  mineRealm = realm;
  hasVote = !!realm;
  refreshCardBadges();
}

function updateSubmit() {
  const ready = pollOpen && !!selected && selected !== mineRealm;
  submitEl.disabled = !ready;
  if (ready && selected) {
    submitEl.dataset.realm = selected;
    submitEl.textContent = (hasVote ? "Move vote to " : "Cast vote for ") + (SHORT[selected] || selected);
  } else {
    delete submitEl.dataset.realm;
    submitEl.textContent = hasVote ? "Select another realm to move vote" : "Select a realm to vote";
  }
}

function setSelected(realm) {
  selected = realm;
  refreshCardBadges();
  updateSubmit();
}

function enableOptions(on) {
  for (const b of optsEl.querySelectorAll(".opt")) b.disabled = !on;
}

function showGate(text, isError) {
  setMsg(text, isError ? "bad" : "");
  $("gate").classList.remove("hidden");
  $("login").disabled = false;
  $("login").classList.remove("hidden");
}

async function getValidToken(currentToken) {
  if (currentToken) return currentToken;
  const { data: { session } } = await supabase.auth.getSession();
  return session ? session.access_token : null;
}

async function callAuthed(action, extra, authToken) {
  let tok = await getValidToken(authToken);
  if (!tok) return { ok: false, status: 401, data: { error: "auth", message: "Your sign-in expired. Sign in with Discord again." } };
  let r = await api(action, extra, tok);
  if (r.status === 401 && r.data?.code !== "UNAUTHORIZED_ASYMMETRIC_JWT") {
    const { data: refreshed } = await supabase.auth.refreshSession().catch(() => ({ data: {} }));
    if (refreshed?.session?.access_token && refreshed.session.access_token !== tok) {
      tok = refreshed.session.access_token;
      if (refreshed.session.provider_token) {
        providerToken = refreshed.session.provider_token;
        saveStoredToken(providerToken);
      }
      r = await api(action, extra, tok);
    }
  }
  return r;
}

async function load(authToken) {
  const r = await callAuthed("info", {}, authToken);
  const d = r.data || {};
  if (d.poll?.closes_at) setCloseTarget(d.poll.closes_at);
  if (typeof d.open === "boolean") pollOpen = d.open;

  if (!r.ok) {
    enableOptions(false);
    submitEl.classList.add("hidden");
    highlightTier(null, 0);
    if (d.code === "UNAUTHORIZED_ASYMMETRIC_JWT") {
      showGate("Poll service configuration error (Edge Function JWT verification needs to be disabled). Please notify staff.", true);
    } else if (r.status === 401) {
      saveStoredToken(null);
      providerToken = null;
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      showGate("Your sign-in expired. Sign in with Discord again.", true);
    } else {
      showGate(d.message || "Could not verify your Discord sign-in. Try again in a moment.", true);
    }
    return;
  }

  if (d.me && !d.me.error) {
    myWeight = d.me.weight || 1;
    myTier = d.me.tier || null;
    enableOptions(pollOpen);
    if (pollOpen) submitEl.classList.remove("hidden");
    else submitEl.classList.add("hidden");
    setMine(d.me.vote || null);
    setSelected(d.me.vote || initialPick || null);
    if (initialPick) { initialPick = null; try { sessionStorage.removeItem("sh_poll_pick"); } catch {} }
    setWeighStatus(myWeight, myTier, d.me.vote || null, pollOpen);
    $("gate").classList.add("hidden");
    setMsg("", "");
    if (hasVote || !pollOpen) renderResults(d.results, d.total || 0);
  } else if (d.me && d.me.error) {
    enableOptions(false);
    submitEl.classList.add("hidden");
    highlightTier(null, 0);
    if (d.me.error === "provider" || d.me.error === "auth") {
      saveStoredToken(null);
      providerToken = null;
    }
    showGate(d.me.message || "Sign in with Discord to vote.", true);
    if (!pollOpen && d.results) renderResults(d.results, d.total || 0);
  } else {
    enableOptions(false);
    submitEl.classList.add("hidden");
    highlightTier(null, 0);
    showGate("Sign in with Discord to vote.", false);
  }
}

optsEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".opt");
  if (!btn || btn.disabled) return;
  setSelected(btn.dataset.realm);
});

submitEl.addEventListener("click", async () => {
  if (!selected || submitEl.disabled || !pollOpen) return;
  enableOptions(false);
  submitEl.disabled = true;
  $("weigh").textContent = "Casting your ballot...";
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    enableOptions(false);
    submitEl.classList.add("hidden");
    highlightTier(null, 0);
    $("weigh").textContent = "Sign in with Discord below to pledge your realm.";
    showGate("Your sign-in expired. Sign in with Discord again.", true);
    return;
  }
  const r = await callAuthed("vote", { realm: selected }, session.access_token);
  const d = r.data || {};
  if (r.status === 200 && d.ok) {
    myWeight = d.weight || myWeight;
    myTier = d.tier !== undefined ? d.tier : myTier;
    enableOptions(true);
    setMine(selected);
    setSelected(selected);
    setWeighStatus(myWeight, myTier, selected, pollOpen);
    $("gate").classList.add("hidden");
    setMsg("", "");
    if (d.results) renderResults(d.results, d.total || 0);
  } else {
    setWeighStatus(myWeight, myTier, mineRealm, pollOpen);
    if (r.status === 401) {
      enableOptions(false);
      submitEl.classList.add("hidden");
      showGate(d.message || "Your Discord sign-in expired. Sign in again.", true);
    } else {
      enableOptions(pollOpen);
      updateSubmit();
      showGate(d.message || "Could not record your vote.", true);
    }
  }
});

$("login").addEventListener("click", async () => {
  $("login").disabled = true;
  saveStoredToken(null);
  providerToken = null;
  try { await supabase.auth.signOut({ scope: "local" }); } catch { /* no session */ }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: { scopes: "identify guilds.members.read", redirectTo: location.origin + "/poll/" },
  });
  if (error) {
    showGate("Could not start Discord sign-in: " + error.message, true);
  }
});

(async () => {
  startCountdown();
  const qs = new URLSearchParams(location.search);
  const hs = new URLSearchParams(location.hash.replace(/^#/, ""));
  const hadCode = qs.has("code");
  const oauthErr = qs.get("error_description") || hs.get("error_description") || qs.get("error") || hs.get("error");
  if (oauthErr) {
    history.replaceState({}, "", location.pathname);
    showGate("Discord sign-in failed: " + oauthErr, true);
    return;
  }
  const { data: { session }, error: sessErr } = await supabase.auth.getSession();
  if (session && session.provider_token) {
    providerToken = session.provider_token;
    saveStoredToken(providerToken);
    history.replaceState({}, "", location.pathname);
  } else if (hadCode) {
    history.replaceState({}, "", location.pathname);
  }
  if (session) {
    await load(session.access_token);
  } else if (hadCode || sessErr) {
    showGate("Discord sign-in did not complete. If you opened this link inside Discord's in-app browser, open it directly in Chrome or Safari and sign in again.", true);
  } else {
    $("login").disabled = false;
    const pub = await api("info", {}, null);
    if (pub.ok && pub.data) {
      if (pub.data.poll?.closes_at) setCloseTarget(pub.data.poll.closes_at);
      if (typeof pub.data.open === "boolean") pollOpen = pub.data.open;
      if (!pollOpen && pub.data.results) renderResults(pub.data.results, pub.data.total || 0);
    }
  }
})();
