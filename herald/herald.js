// Sleepy Hallows Herald - live standings (moved out of herald/index.html on 2026-11-19 so the site can run a strict
// Content-Security-Policy: script-src 'self').
const SUPABASE_URL = "https://cltsqinfyjdxlfdxhuts.supabase.co";
const SUPABASE_KEY = "sb_publishable_mDRR86y-GXMsXDm64TvKaw_7OxXytaN";
const REALM = { 1: "Albion", 2: "Midgard", 3: "Hibernia" };
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<":"&lt;", ">":"&gt;", "&":"&amp;", '"':"&quot;" }[c]));
async function rest(path) {
  const r = await fetch(SUPABASE_URL + "/rest/v1/" + path, { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY } });
  if (!r.ok) throw new Error("http " + r.status); return r.json();
}
function table(list) {
  const tr = list.map((c, i) => `<tr>
    <td class="rank">${i + 1}</td><td>${esc(c.name)}</td>
    <td class="r${c.realm}">${REALM[c.realm] || "?"}</td><td>${esc(c.class_name || "")}</td>
    <td>${c.level ?? ""}</td><td>${(c.realm_points ?? 0).toLocaleString()}</td>
    <td class="muted">${esc(c.guild_name || "")}</td></tr>`).join("");
  return `<div class="tablewrap"><table><thead><tr><th>#</th><th>Name</th><th>Realm</th><th>Class</th><th>Lvl</th><th>Realm&nbsp;Pts</th><th>Guild</th></tr></thead><tbody>${tr}</tbody></table></div>`;
}
const bar = (cls, name, n) => `<div class="pb ${cls}"><div class="n">${n}</div><div class="l">${name}</div></div>`;

async function init() {
  // only reveal the live Herald if there are real characters; otherwise keep the honest "opens when live" notice
  let board = [];
  try { board = await rest("leaderboard?select=name,realm,class_name,level,realm_points,guild_name&order=realm_points.desc&limit=50"); }
  catch { return; }
  if (!board.length) return;

  document.getElementById("content").hidden = true;
  document.getElementById("live").hidden = false;
  document.getElementById("leaderboard").innerHTML = table(board);

  try {
    const pop = await rest("realm_population?select=realm,characters");
    const by = { 1: 0, 2: 0, 3: 0 }; for (const r of pop) by[r.realm] = r.characters;
    document.getElementById("pop-bars").innerHTML = bar("alb","Albion",by[1]) + bar("mid","Midgard",by[2]) + bar("hib","Hibernia",by[3]);
  } catch {}

  let t;
  document.getElementById("q").addEventListener("input", (e) => {
    clearTimeout(t); const q = e.target.value.trim(); const out = document.getElementById("search-results");
    if (q.length < 2) { out.innerHTML = ""; return; }
    t = setTimeout(async () => {
      try {
        const list = await rest(`leaderboard?select=name,realm,class_name,level,realm_points,guild_name&name=ilike.*${encodeURIComponent(q)}*&order=realm_points.desc&limit=20`);
        out.innerHTML = list.length ? table(list) : '<div class="scroll">No champion by that name.</div>';
      } catch { out.innerHTML = ""; }
    }, 250);
  });
}
init();
