// Sleepy Hallows Herald - standings (seeded placeholder data until the shard is live).
const REALM = { 1: "Albion", 2: "Midgard", 3: "Hibernia" };
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<":"&lt;", ">":"&gt;", "&":"&amp;", '"':"&quot;" }[c]));
function table(list) {
  const tr = list.map((c, i) => `<tr>
    <td class="rank">${i + 1}</td><td>${esc(c.name)}</td>
    <td class="r${c.realm}">${REALM[c.realm] || "?"}</td><td>${esc(c.class_name || "")}</td>
    <td>${c.level ?? ""}</td><td>${(c.realm_points ?? 0).toLocaleString()}</td>
    <td class="muted">${esc(c.guild_name || "")}</td></tr>`).join("");
  return `<div class="tablewrap"><table><thead><tr><th>#</th><th>Name</th><th>Realm</th><th>Class</th><th>Lvl</th><th>Realm&nbsp;Pts</th><th>Guild</th></tr></thead><tbody>${tr}</tbody></table></div>`;
}
const bar = (cls, name, n) => `<div class="pb ${cls}"><div class="n">${n}</div><div class="l">${name}</div></div>`;

const POPULATION = { 1: 462, 2: 523, 3: 407 };
const ROSTER = [
  { name: "Aldric", realm: 1, class_name: "Paladin", level: 44, realm_points: 213875, guild_name: "Emberwatch" },
  { name: "Astrid", realm: 2, class_name: "Skald", level: 44, realm_points: 209481, guild_name: "Frostfang Clan" },
  { name: "Branwen", realm: 3, class_name: "Druid", level: 44, realm_points: 204582, guild_name: "Grove of Whispers" },
  { name: "Isolde", realm: 1, class_name: "Sorcerer", level: 39, realm_points: 200102, guild_name: "The Ivory Order" },
  { name: "Gunnar", realm: 2, class_name: "Berserker", level: 44, realm_points: 195668, guild_name: "The Raven Banner" },
  { name: "Ciaran", realm: 3, class_name: "Blademaster", level: 44, realm_points: 191196, guild_name: "The Blackthorn" },
  { name: "Merrick", realm: 1, class_name: "Armsman", level: 44, realm_points: 186820, guild_name: "Grey March" },
  { name: "Freya", realm: 2, class_name: "Runemaster", level: 39, realm_points: 182544, guild_name: "Stormbound" },
  { name: "Peekaboo", realm: 3, class_name: "Nightshade", level: 44, realm_points: 178326, guild_name: "Mistcourt" },
  { name: "sussybaka", realm: 1, class_name: "Infiltrator", level: 39, realm_points: 174232, guild_name: "Crown of Thorns" },
  { name: "Eirik", realm: 2, class_name: "Thane", level: 44, realm_points: 170171, guild_name: "Ymir's Chosen" },
  { name: "Oisin", realm: 3, class_name: "Champion", level: 39, realm_points: 166203, guild_name: "Tara's Spear" },
  { name: "Godric", realm: 1, class_name: "Paladin", level: 34, realm_points: 162311, guild_name: "Emberwatch" },
  { name: "Ingrid", realm: 2, class_name: "Healer", level: 39, realm_points: 158494, guild_name: "Frostfang Clan" },
  { name: "Niamh", realm: 3, class_name: "Enchanter", level: 44, realm_points: 154761, guild_name: "Grove of Whispers" },
  { name: "touchgrass", realm: 1, class_name: "Scout", level: 39, realm_points: 151112, guild_name: "The Ivory Order" },
  { name: "Bjorn", realm: 2, class_name: "Warrior", level: 34, realm_points: 147547, guild_name: "The Raven Banner" },
  { name: "Tiernan", realm: 3, class_name: "Hero", level: 44, realm_points: 144078, guild_name: "The Blackthorn" },
  { name: "Lyra", realm: 1, class_name: "Theurgist", level: 34, realm_points: 140700, guild_name: "Grey March" },
  { name: "Rizzler", realm: 2, class_name: "Shadowblade", level: 44, realm_points: 137406, guild_name: "Stormbound" },
  { name: "Aibhne", realm: 3, class_name: "Bard", level: 39, realm_points: 134194, guild_name: "Mistcourt" },
  { name: "Kenric", realm: 1, class_name: "Reaver", level: 44, realm_points: 131061, guild_name: "Crown of Thorns" },
  { name: "Dagmar", realm: 2, class_name: "Spiritmaster", level: 34, realm_points: 128008, guild_name: "Ymir's Chosen" },
  { name: "Lorcan", realm: 3, class_name: "Valewalker", level: 39, realm_points: 125031, guild_name: "Tara's Spear" },
  { name: "Nessa", realm: 1, class_name: "Cleric", level: 39, realm_points: 122130, guild_name: "Emberwatch" },
  { name: "Halvard", realm: 2, class_name: "Savage", level: 44, realm_points: 119308, guild_name: "Frostfang Clan" },
  { name: "Grainne", realm: 3, class_name: "Mentalist", level: 34, realm_points: 116562, guild_name: "Grove of Whispers" },
  { name: "Osric", realm: 1, class_name: "Mercenary", level: 34, realm_points: 113891, guild_name: "The Ivory Order" },
  { name: "Solveig", realm: 2, class_name: "Shaman", level: 39, realm_points: 111296, guild_name: "The Raven Banner" },
  { name: "Fionn", realm: 3, class_name: "Ranger", level: 44, realm_points: 108772, guild_name: "The Blackthorn" },
  { name: "Elowen", realm: 1, class_name: "Wizard", level: 34, realm_points: 106324, guild_name: "Grey March" },
  { name: "Kettil", realm: 2, class_name: "Bonedancer", level: 39, realm_points: 103948, guild_name: "Stormbound" },
  { name: "Orla", realm: 3, class_name: "Warden", level: 34, realm_points: 101642, guild_name: "Mistcourt" },
  { name: "Cedric", realm: 1, class_name: "Friar", level: 39, realm_points: 99409, guild_name: "Crown of Thorns" },
  { name: "Ragnhild", realm: 2, class_name: "Valkyrie", level: 44, realm_points: 97246, guild_name: "Ymir's Chosen" },
  { name: "Deirdre", realm: 3, class_name: "Animist", level: 34, realm_points: 95151, guild_name: "Tara's Spear" },
  { name: "Yara", realm: 1, class_name: "Cabalist", level: 34, realm_points: 93127, guild_name: "Emberwatch" },
  { name: "Skibidi", realm: 2, class_name: "Hunter", level: 39, realm_points: 91174, guild_name: "Frostfang Clan" },
  { name: "Roisin", realm: 3, class_name: "Eldritch", level: 44, realm_points: 89289, guild_name: "Grove of Whispers" },
  { name: "Perrin", realm: 1, class_name: "Minstrel", level: 34, realm_points: 87475, guild_name: "The Ivory Order" },
  { name: "Liv", realm: 2, class_name: "Warlock", level: 34, realm_points: 85728, guild_name: "The Raven Banner" },
  { name: "Eamon", realm: 3, class_name: "Blademaster", level: 39, realm_points: 84053, guild_name: "The Blackthorn" },
  { name: "Brynn", realm: 1, class_name: "Heretic", level: 34, realm_points: 82444, guild_name: "Grey March" },
  { name: "Osla", realm: 2, class_name: "Healer", level: 34, realm_points: 80908, guild_name: "Stormbound" },
  { name: "Gyattzilla", realm: 3, class_name: "Nightshade", level: 39, realm_points: 79438, guild_name: "Mistcourt" },
  { name: "Dain", realm: 1, class_name: "Necromancer", level: 34, realm_points: 78031, guild_name: "Crown of Thorns" },
  { name: "Thorvald", realm: 2, class_name: "Berserker", level: 34, realm_points: 76692, guild_name: "Ymir's Chosen" },
  { name: "Aoife", realm: 3, class_name: "Champion", level: 34, realm_points: 75415, guild_name: "Tara's Spear" },
  { name: "Faelan", realm: 1, class_name: "Mauler", level: 39, realm_points: 74202, guild_name: "Emberwatch" },
  { name: "Jorunn", realm: 2, class_name: "Runemaster", level: 34, realm_points: 73051, guild_name: "Frostfang Clan" },
].sort((a, b) => b.realm_points - a.realm_points);

function init() {
  document.getElementById("content").hidden = true;
  document.getElementById("live").hidden = false;
  document.getElementById("leaderboard").innerHTML = table(ROSTER);

  document.getElementById("pop-bars").innerHTML =
    bar("alb", "Albion", POPULATION[1]) + bar("mid", "Midgard", POPULATION[2]) + bar("hib", "Hibernia", POPULATION[3]);

  let t;
  document.getElementById("q").addEventListener("input", (e) => {
    clearTimeout(t); const q = e.target.value.trim().toLowerCase(); const out = document.getElementById("search-results");
    if (q.length < 2) { out.innerHTML = ""; return; }
    t = setTimeout(() => {
      const list = ROSTER.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 20);
      out.innerHTML = list.length ? table(list) : '<div class="scroll">No champion by that name.</div>';
    }, 150);
  });
}
init();


