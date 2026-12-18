// site/trainer/trainer.js

const INDEX_URL = "/trainer/data/index.json";
const CLASS_URL_PREFIX = "/trainer/data/classes/";
// Staged reveals live outside the server export. Only published classes get a route.
const REVEALS = [
  { realm: "alb", id: "guardian", name: "Guardian", preview: true },
  { realm: "mid", name: "???" },
  { realm: "hib", name: "???" }
];
const CLASS_ID_RE = /^[a-z0-9_]{1,32}$/;
const LINE_KEY_RE = /^[a-z0-9_]{1,48}$/;
const RA_KEY_RE = /^[a-z0-9_]{1,64}$/;

const ICON_SHEETS = new Set([0, 100, 200, 300, 400, 500, 600, 700, 800, 1500, 1600, 1800]);
const ICON_BORDER_MAX = 19;

const KIND_LABELS = {
  weapon: "Weapon",
  shield: "Shield",
  spells: "Spells",
  skill: "Skill"
};

const RA_KIND_LABELS = {
  active: "Active",
  passive: "Passive"
};

const TYPE_ORDER = ["style", "spell", "ability"];
const TYPE_PLURALS = {
  style: "Styles",
  spell: "Spells",
  ability: "Abilities"
};
const TYPE_CHIP_CLASS = {
  style: "chip-style",
  spell: "chip-spell",
  ability: "chip-ability"
};

const dom = {
  app: document.getElementById("trainer-app"),
  nav: document.querySelector(".nav"),
  realmTabs: document.getElementById("realm-tabs"),
  realmButtons: Array.from(document.querySelectorAll("#realm-tabs .realm-tab")),
  classSelect: document.getElementById("class-select"),
  classMeta: document.getElementById("class-meta"),
  levelPresets: document.getElementById("level-presets"),
  levelDec: document.getElementById("level-dec"),
  levelSelect: document.getElementById("level-select"),
  levelInc: document.getElementById("level-inc"),
  notice: document.getElementById("trainer-notice"),
  stateBox: document.getElementById("state-box"),
  roster: document.getElementById("class-roster"),
  rosterHeading: document.getElementById("roster-heading"),
  rosterGrid: document.getElementById("class-roster-grid"),
  workspace: document.getElementById("workspace"),
  pointsBar: document.getElementById("points-bar"),
  ptsAvail: document.getElementById("pts-avail"),
  ptsSpent: document.getElementById("pts-spent"),
  ptsLeft: document.getElementById("pts-left"),
  ptsMeterFill: document.getElementById("pts-meter-fill"),
  fitBtn: document.getElementById("fit-level-btn"),
  buildSummary: document.getElementById("build-summary"),
  copyBtn: document.getElementById("copy-link-btn"),
  resetBtn: document.getElementById("reset-btn"),
  realmJump: document.getElementById("realm-jump"),
  realmJumpChip: document.getElementById("realm-jump-chip"),
  realmJumpSummary: document.getElementById("realm-jump-summary"),
  baselineJump: document.getElementById("baseline-jump"),
  baselinePanel: document.getElementById("baseline-panel"),
  armoryPreview: document.getElementById("armory-preview"),
  royalWeapons: document.getElementById("royal-weapons"),
  baselineJumpSummary: document.getElementById("baseline-jump-summary"),
  specSub: document.getElementById("spec-sub"),
  expandToggleBtn: document.getElementById("expand-toggle-btn"),
  specList: document.getElementById("spec-list"),
  baselineSub: document.getElementById("baseline-sub"),
  baselineFilters: document.getElementById("baseline-filters"),
  baselineTimeline: document.getElementById("baseline-timeline"),
  realmSection: document.getElementById("realm-section"),
  realmSub: document.getElementById("realm-sub"),
  raExpandToggleBtn: document.getElementById("ra-expand-toggle-btn"),
  realmPointsBar: document.getElementById("realm-points-bar"),
  realmRankReadout: document.getElementById("realm-rank-readout"),
  realmPresets: document.getElementById("realm-presets"),
  realmDec: document.getElementById("realm-dec"),
  realmRankSelect: document.getElementById("realm-rank-select"),
  realmSubSelect: document.getElementById("realm-sub-select"),
  realmInc: document.getElementById("realm-inc"),
  realmPtsAvail: document.getElementById("realm-pts-avail"),
  realmPtsSpent: document.getElementById("realm-pts-spent"),
  realmPtsLeft: document.getElementById("realm-pts-left"),
  realmPtsMeterFill: document.getElementById("realm-pts-meter-fill"),
  realmFitBtn: document.getElementById("realm-fit-btn"),
  realmLevelLimitNote: document.getElementById("realm-level-limit-note"),
  realmSummary: document.getElementById("realm-summary"),
  realmCopyBtn: document.getElementById("realm-copy-btn"),
  realmResetBtn: document.getElementById("realm-reset-btn"),
  raRr5Slot: document.getElementById("ra-rr5-slot"),
  raToolbar: document.getElementById("ra-toolbar"),
  raFilters: document.getElementById("ra-filters"),
  raList: document.getElementById("ra-list"),
  mobileHud: document.getElementById("mobile-hud"),
  mhLvl: document.getElementById("mh-lvl"),
  mhPts: document.getElementById("mh-pts"),
  raMhPts: document.getElementById("ra-mh-pts"),
  mhFitBtn: document.getElementById("mh-fit-btn"),
  raMhFitBtn: document.getElementById("ra-mh-fit-btn")
};

const state = {
  index: null,
  realmById: new Map(),
  classById: new Map(),
  classCache: new Map(),
  abortCtrl: null,
  realm: "alb",
  stepIndex: 0,
  realmLevel: 0,
  classId: "",
  classData: null,
  specs: Object.create(null),
  realmAbilities: Object.create(null),
  openLines: new Set(),
  lineFilters: Object.create(null),
  openItems: new Set(),
  openRaItems: new Set(),
  baselineFilter: "all",
  raFilter: "all",
  specViews: new Map(),
  raViews: new Map(),
  raByKey: new Map(),
  raFilterButtons: [],
  raEmptyEl: null,
  rr5View: null,
  baselineTabs: [],
  baselineEntries: [],
  copyTimer: 0,
  listenersBound: false
};

let pointerFocusPending = false;
let pointerFocusTimer = 0;

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null) continue;
      if (k.startsWith("aria-")) {
        node.setAttribute(k, String(v));
        continue;
      }
      if (v === false) continue;
      if (k === "className") node.className = v;
      else if (k === "text") node.textContent = String(v);
      else if (k === "hidden") node.hidden = Boolean(v);
      else if (k === "disabled") node.disabled = Boolean(v);
      else if (k === "readOnly") node.readOnly = Boolean(v);
      else if (k === "tabIndex") node.tabIndex = v;
      else if (k === "value") node.value = String(v);
      else if (k === "dataset") {
        for (const [dk, dv] of Object.entries(v)) {
          if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
        }
      } else if (k === "on") {
        for (const [ev, fn] of Object.entries(v)) {
          if (fn) node.addEventListener(ev, fn);
        }
      } else {
        node.setAttribute(k, v === true ? "" : String(v));
      }
    }
  }
  for (const child of children) {
    if (child === undefined || child === null || child === false) continue;
    node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function appendTextWithBreaks(container, text) {
  const parts = String(text).split("\n");
  for (let i = 0; i < parts.length; i++) {
    if (i > 0) container.appendChild(document.createElement("br"));
    if (parts[i]) container.appendChild(document.createTextNode(parts[i]));
  }
}

function fmtInt(n) {
  return Number(n).toLocaleString("en-US");
}

function fmtSignedInt(n) {
  return n < 0 ? "\u2212" + fmtInt(Math.abs(n)) : fmtInt(n);
}

function fmtLevel(lvl) {
  return String(lvl);
}

function fmtRealmRank(rl) {
  const n = Math.max(0, Math.trunc(rl));
  return "R" + (Math.floor(n / 10) + 1) + "L" + (n % 10);
}

function safeDomId(prefix, raw) {
  return prefix + "-" + String(raw).replace(/[^a-zA-Z0-9_-]/g, "_");
}

function createGameIcon(item, large = false) {
  const size = large ? 64 : 32;
  const sizeClass = large ? " is-lg" : "";
  const ic = item?.ic;
  const hasPic =
    typeof ic === "number" &&
    Number.isInteger(ic) &&
    ic >= 0 &&
    ICON_SHEETS.has(Math.floor(ic / 100) * 100);

  if (!hasPic) {
    return el("span", {
      className: "game-icon" + sizeClass + " is-neutral",
      "aria-hidden": "true"
    });
  }

  const base = Math.floor(ic / 100) * 100;
  const cell = ic % 100;
  const col = cell % 10;
  const row = Math.floor(cell / 10);

  const iconEl = el("span", {
    className: "game-icon" + sizeClass + " ic-s" + base,
    "aria-hidden": "true"
  });
  iconEl.style.backgroundPosition =
    (col === 0 ? 0 : -col * size) + "px " + (row === 0 ? 0 : -row * size) + "px";

  const ib = item?.ib;
  if (typeof ib === "number" && Number.isInteger(ib) && ib >= 0 && ib <= ICON_BORDER_MAX) {
    const bCol = ib % 10;
    const bRow = Math.floor(ib / 10);
    const frameEl = el("span", { className: "game-icon-frame" });
    frameEl.style.backgroundPosition =
      (bCol === 0 ? 0 : -bCol * size) + "px " + (bRow === 0 ? 0 : -bRow * size) + "px";
    iconEl.appendChild(frameEl);
  }

  return iconEl;
}

function observeNavHeight() {
  if (!dom.nav) return;
  const sync = () => {
    const h = Math.ceil(dom.nav.getBoundingClientRect().height);
    if (h > 0) document.documentElement.style.setProperty("--nav-h", h + "px");
  };
  sync();
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(sync);
    ro.observe(dom.nav);
  } else {
    window.addEventListener("resize", sync, { passive: true });
  }
}

// --- Server Rules, Points, and Autotrain Math ---

function getLevels() {
  return state.index ? state.index.rules.levels : [];
}

function getStep() {
  const levels = getLevels();
  return levels[state.stepIndex] || { level: 50, maxSpec: 50 };
}

function getCharLevel() {
  return Math.floor(getStep().level);
}

function getAvailablePoints() {
  if (!state.classData || !Array.isArray(state.classData.pointsAtStep)) return 0;
  return state.classData.pointsAtStep[state.stepIndex] ?? 0;
}

function getMaxCostRank() {
  const table = state.index?.rules?.costToReach;
  return Array.isArray(table) && table.length > 0 ? table.length - 1 : 50;
}

function cumCost(rank) {
  const table = state.index?.rules?.costToReach;
  if (!Array.isArray(table) || table.length === 0) return 0;
  const clamped = Math.max(0, Math.min(rank, table.length - 1));
  return table[clamped] || 0;
}

function getFreeRank(line, charLevel = getCharLevel()) {
  const at = state.index?.rules?.autotrain;
  if (!line.autotrain || !at || at.mode !== "refund" || !at.everyLevels) return 0;
  return Math.max(1, Math.floor(charLevel / at.everyLevels));
}

function isLineTrainable(line, charLevel = getCharLevel()) {
  return charLevel >= (line.minCharLevel || 1);
}

function getStoredRank(line) {
  const init = line.initialRank || 1;
  const saved = state.specs[line.key];
  return typeof saved === "number" && Number.isFinite(saved) ? Math.max(init, saved) : init;
}

function getEffectiveRank(line, charLevel = getCharLevel()) {
  return isLineTrainable(line, charLevel) ? getStoredRank(line) : 0;
}

function getLineCost(line, rank, charLevel = getCharLevel()) {
  if (!isLineTrainable(line, charLevel)) return 0;
  const init = line.initialRank || 1;
  if (rank <= init) return 0;
  const free = getFreeRank(line, charLevel);
  const refund = free > 0 ? cumCost(Math.min(rank, free)) : 0;
  return Math.max(0, cumCost(rank) - refund);
}

function getNextRankCost(line, rank, charLevel = getCharLevel()) {
  return Math.max(0, getLineCost(line, rank + 1, charLevel) - getLineCost(line, rank, charLevel));
}

function getTotalSpent(charLevel = getCharLevel()) {
  if (!state.classData) return 0;
  let total = 0;
  for (const line of state.classData.specLines) {
    total += getLineCost(line, getEffectiveRank(line, charLevel), charLevel);
  }
  return total;
}

function computeBudget() {
  const step = getStep();
  const charLevel = Math.floor(step.level);
  const maxSpec = step.maxSpec;
  const available = getAvailablePoints();
  const spent = getTotalSpent(charLevel);
  const left = available - spent;
  let anyOverCap = false;
  if (state.classData) {
    for (const line of state.classData.specLines) {
      if (isLineTrainable(line, charLevel) && getEffectiveRank(line, charLevel) > maxSpec) {
        anyOverCap = true;
        break;
      }
    }
  }
  return {
    step,
    charLevel,
    maxSpec,
    available,
    spent,
    left,
    anyOverCap,
    isOver: left < 0 || anyOverCap
  };
}

function getMaxAffordableRank(line, budget = computeBudget()) {
  const init = line.initialRank || 1;
  if (!isLineTrainable(line, budget.charLevel)) return 0;
  const currentRank = getEffectiveRank(line, budget.charLevel);
  const currentCost = getLineCost(line, currentRank, budget.charLevel);
  const otherSpent = budget.spent - currentCost;
  const allowance = budget.available - otherSpent;
  const cap = budget.maxSpec;
  if (allowance < 0) return Math.min(init, cap);
  let best = Math.min(init, cap);
  for (let r = init; r <= cap; r++) {
    if (getLineCost(line, r, budget.charLevel) <= allowance) best = r;
    else break;
  }
  return best;
}

function fitBuildToLevel() {
  if (!state.classData) return;
  const { charLevel, maxSpec, available } = computeBudget();
  const lines = state.classData.specLines;

  for (const line of lines) {
    const init = line.initialRank || 1;
    if (!isLineTrainable(line, charLevel)) {
      state.specs[line.key] = init;
    } else if (getStoredRank(line) > maxSpec) {
      state.specs[line.key] = Math.max(init, maxSpec);
    }
  }

  let spent = getTotalSpent(charLevel);
  while (spent > available) {
    let pick = null;
    let pickRefund = -1;
    let pickRank = -1;

    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (!isLineTrainable(line, charLevel)) continue;
      const init = line.initialRank || 1;
      const r = getStoredRank(line);
      if (r <= init) continue;
      const refund = getLineCost(line, r, charLevel) - getLineCost(line, r - 1, charLevel);
      if (refund > pickRefund || (refund === pickRefund && r > pickRank)) {
        pick = line;
        pickRefund = refund;
        pickRank = r;
      }
    }

    if (!pick || pickRefund <= 0) break;
    state.specs[pick.key] = getStoredRank(pick) - 1;
    spent = getTotalSpent(charLevel);
  }

  clearNotice();
  updateWorkspaceUI();
  syncUrlHash();
}

// --- Realm Rank & Realm Ability (RvR Talent) Math ---

function getRealmRules() {
  const r = state.index?.rules?.realm;
  return {
    maxRealmLevel: typeof r?.maxRealmLevel === "number" ? r.maxRealmLevel : 130,
    cap: r?.cap && typeof r.cap.realmLevel === "number" ? r.cap : null,
    fullPointsFromLevel: typeof r?.fullPointsFromLevel === "number" ? r.fullPointsFromLevel : 28,
    levelOffset: typeof r?.levelOffset === "number" ? r.levelOffset : 10,
    rr5RealmLevel: typeof r?.rr5RealmLevel === "number" ? r.rr5RealmLevel : 40
  };
}

function getRealmPointsInfo(charLevel = getCharLevel(), rl = state.realmLevel) {
  const rules = getRealmRules();
  const clampedRL = Math.max(0, Math.min(rules.maxRealmLevel, Math.trunc(rl)));
  const levelLimited = charLevel < rules.fullPointsFromLevel;
  const levelCapPts = Math.max(0, charLevel - rules.levelOffset);
  const available = levelLimited ? Math.min(clampedRL, levelCapPts) : clampedRL;
  return {
    rl: clampedRL,
    available,
    levelLimited,
    levelCapPts,
    activelyCapped: levelLimited && clampedRL > levelCapPts,
    rules
  };
}

function getRaMaxLevel(ab) {
  return Array.isArray(ab?.costs) ? ab.costs.length : 0;
}

function getRaLevel(ab) {
  if (!ab) return 0;
  const saved = state.realmAbilities[ab.key];
  if (typeof saved !== "number" || !Number.isFinite(saved)) return 0;
  return Math.max(0, Math.min(getRaMaxLevel(ab), Math.trunc(saved)));
}

function getRaLevelByKey(key) {
  const ab = state.raByKey.get(key);
  return ab ? getRaLevel(ab) : 0;
}

function getRaCost(ab, level = getRaLevel(ab)) {
  if (!ab || !Array.isArray(ab.costs) || level <= 0) return 0;
  const lim = Math.min(level, ab.costs.length);
  let sum = 0;
  for (let i = 0; i < lim; i++) {
    sum += ab.costs[i] || 0;
  }
  return sum;
}

function getRaNextCost(ab, level = getRaLevel(ab)) {
  if (!ab || !Array.isArray(ab.costs) || level < 0 || level >= ab.costs.length) return 0;
  return ab.costs[level] || 0;
}

function getRaMinKeepInfo(ab) {
  const abilities = state.classData?.rvr?.abilities || [];
  let minKeepLevel = 0;
  const dependents = [];
  for (const other of abilities) {
    if (other.requires && other.requires.key === ab.key && getRaLevel(other) > 0) {
      const reqLvl = other.requires.level || 1;
      if (reqLvl > minKeepLevel) minKeepLevel = reqLvl;
      dependents.push(other.name);
    }
  }
  return { minKeepLevel, dependents };
}

function getRaGateState(ab, charLevel = getCharLevel()) {
  const minCharLvl = typeof ab.minLevel === "number" ? ab.minLevel : 1;
  const meetsMinLevel = charLevel >= minCharLvl;
  const req = ab.requires || null;
  const prereqLevel = req ? getRaLevelByKey(req.key) : 0;
  const meetsRequires = !req || prereqLevel >= (req.level || 1);
  return {
    minCharLvl,
    meetsMinLevel,
    req,
    prereqLevel,
    meetsRequires,
    canTrain: meetsMinLevel && meetsRequires
  };
}

function computeRealmBudget() {
  const charLevel = getCharLevel();
  const ptsInfo = getRealmPointsInfo(charLevel, state.realmLevel);
  const abilities = state.classData?.rvr?.abilities || [];
  let spent = 0;
  let trainedCount = 0;
  let anyInvalidGate = false;

  for (const ab of abilities) {
    const lvl = getRaLevel(ab);
    if (lvl > 0) {
      trainedCount++;
      spent += getRaCost(ab, lvl);
      if (!getRaGateState(ab, charLevel).canTrain) {
        anyInvalidGate = true;
      }
    }
  }

  const left = ptsInfo.available - spent;
  return {
    charLevel,
    rl: ptsInfo.rl,
    rlText: fmtRealmRank(ptsInfo.rl),
    available: ptsInfo.available,
    spent,
    left,
    levelLimited: ptsInfo.levelLimited,
    levelCapPts: ptsInfo.levelCapPts,
    activelyCapped: ptsInfo.activelyCapped,
    rules: ptsInfo.rules,
    trainedCount,
    anyInvalidGate,
    isOver: left < 0 || anyInvalidGate
  };
}

function getMaxAffordableRaLevel(ab, rBudget = computeRealmBudget()) {
  const maxLvl = getRaMaxLevel(ab);
  const gate = getRaGateState(ab, rBudget.charLevel);
  if (!gate.canTrain) return 0;
  const cur = getRaLevel(ab);
  if (rBudget.isOver) return cur;
  let best = cur;
  let rem = rBudget.left;
  for (let l = cur; l < maxLvl; l++) {
    const c = ab.costs[l] || 0;
    if (c <= rem) {
      rem -= c;
      best = l + 1;
    } else {
      break;
    }
  }
  return best;
}

function fitRealmBuild() {
  if (!state.classData || !state.classData.rvr) return;
  const charLevel = getCharLevel();
  const abilities = state.classData.rvr.abilities || [];

  let changedGate = true;
  while (changedGate) {
    changedGate = false;
    for (const ab of abilities) {
      if (getRaLevel(ab) > 0 && !getRaGateState(ab, charLevel).canTrain) {
        state.realmAbilities[ab.key] = 0;
        changedGate = true;
      }
    }
  }

  const { available } = getRealmPointsInfo(charLevel, state.realmLevel);
  const calcSpent = () => {
    let s = 0;
    for (const ab of abilities) s += getRaCost(ab, getRaLevel(ab));
    return s;
  };

  let spent = calcSpent();
  while (spent > available) {
    let pick = null;
    let pickRefund = -1;
    let pickLvl = -1;

    for (let i = abilities.length - 1; i >= 0; i--) {
      const ab = abilities[i];
      const lvl = getRaLevel(ab);
      if (lvl <= 0) continue;
      const { minKeepLevel } = getRaMinKeepInfo(ab);
      if (lvl <= minKeepLevel) continue;
      const refund = ab.costs[lvl - 1] || 0;
      if (refund > pickRefund || (refund === pickRefund && lvl > pickLvl)) {
        pick = ab;
        pickRefund = refund;
        pickLvl = lvl;
      }
    }

    if (!pick) break;
    state.realmAbilities[pick.key] = getRaLevel(pick) - 1;
    spent = calcSpent();
  }

  clearNotice();
  updateWorkspaceUI();
  syncUrlHash();
}

// --- Notice & State Panels ---

function showNotice(message, { warn = false, fallbackUrl = "" } = {}) {
  dom.notice.classList.toggle("is-warn", Boolean(warn));
  const textSpan = el("span", { text: message });
  let fallbackInput = null;
  if (fallbackUrl) {
    fallbackInput = el("input", {
      type: "text",
      className: "share-fallback",
      value: fallbackUrl,
      readOnly: true,
      "aria-label": "Shareable build link",
      on: { click: (e) => e.currentTarget.select() }
    });
  }
  const dismissBtn = el("button", {
    type: "button",
    className: "notice-dismiss",
    text: "Dismiss",
    on: { click: clearNotice }
  });
  dom.notice.replaceChildren(textSpan, fallbackInput, dismissBtn);
  dom.notice.hidden = false;
  if (fallbackInput) {
    fallbackInput.focus();
    fallbackInput.select();
  }
}

function clearNotice() {
  dom.notice.hidden = true;
  dom.notice.classList.remove("is-warn");
  dom.notice.replaceChildren();
}

function showLoadingState(message) {
  dom.stateBox.classList.remove("is-error");
  dom.stateBox.replaceChildren(document.createTextNode(message));
  dom.stateBox.hidden = false;
}

function showErrorState(message, onRetry, onBackToRoster = null) {
  dom.stateBox.classList.add("is-error");
  const retryBtn = el("button", {
    type: "button",
    className: "t-btn primary",
    text: "Retry",
    on: { click: onRetry }
  });
  const backBtn = onBackToRoster
    ? el("button", {
        type: "button",
        className: "t-btn ghost",
        text: "All Classes",
        on: { click: onBackToRoster }
      })
    : null;
  const actions = el("div", { className: "msg-actions" }, retryBtn, backBtn);
  if (backBtn) actions.style.gap = "8px";
  dom.stateBox.replaceChildren(el("div", { text: message }), actions);
  dom.stateBox.hidden = false;
}

function hideStateBox() {
  dom.stateBox.hidden = true;
  dom.stateBox.classList.remove("is-error");
}

// --- URL Hash Parsing & Sync ---

function parseKeyNumParam(rawVal, keyRe) {
  const entries = [];
  let malformed = false;
  if (!rawVal) return { entries, malformed };

  const rawParts = String(rawVal).split("-");
  const tokens = [];
  for (let i = 0; i < rawParts.length; i++) {
    const part = rawParts[i];
    if (part.endsWith(".") && i + 1 < rawParts.length && /^\d/.test(rawParts[i + 1])) {
      tokens.push(part + "-" + rawParts[i + 1]);
      i++;
    } else if (part !== "") {
      tokens.push(part);
    }
  }

  for (const tok of tokens) {
    const dot = tok.lastIndexOf(".");
    if (dot <= 0 || dot === tok.length - 1) {
      malformed = true;
      continue;
    }
    const key = tok.slice(0, dot);
    const numStr = tok.slice(dot + 1);
    const num = Number(numStr);
    if (!keyRe.test(key) || !Number.isFinite(num)) {
      malformed = true;
      continue;
    }
    entries.push({ key, num: Math.trunc(num) });
  }
  return { entries, malformed };
}

function parseSpecParam(rawS) {
  const { entries, malformed } = parseKeyNumParam(rawS, LINE_KEY_RE);
  return {
    entries: entries.map((e) => ({ key: e.key, rank: e.num })),
    malformed
  };
}

function parseRaParam(rawRa) {
  const { entries, malformed } = parseKeyNumParam(rawRa, RA_KEY_RE);
  return {
    entries: entries.map((e) => ({ key: e.key, level: e.num })),
    malformed
  };
}

function parseUrlHash(rawHash) {
  const cleaned = String(rawHash || "").replace(/^#/, "").trim();
  if (!cleaned) return { empty: true };

  let params;
  try {
    params = new URLSearchParams(cleaned);
  } catch {
    return { empty: true, malformed: true };
  }

  if (
    !params.has("c") &&
    !params.has("l") &&
    !params.has("s") &&
    !params.has("rr") &&
    !params.has("ra")
  ) {
    return { empty: true };
  }

  const rawC = params.get("c");
  if (!rawC || !CLASS_ID_RE.test(rawC)) {
    return { empty: false, invalidClass: true };
  }

  const rawL = params.has("l") ? params.get("l") : null;
  const rawRr = params.has("rr") ? params.get("rr") : null;
  const { entries, malformed } = parseSpecParam(params.get("s") || "");
  const { entries: raEntries, malformed: malformedRa } = parseRaParam(params.get("ra") || "");

  return {
    empty: false,
    invalidClass: false,
    classId: rawC,
    rawLevel: rawL,
    specEntries: entries,
    malformedSpec: malformed,
    rawRr,
    raEntries,
    malformedRa
  };
}

function resolveLevelStep(rawLevel) {
  const levels = getLevels();
  const defLvl = state.index?.rules?.defaultLevel ?? 50;
  let defaultIdx = Math.max(0, levels.length - 1);
  for (let i = 0; i < levels.length; i++) {
    if (levels[i].level === defLvl) {
      defaultIdx = i;
      break;
    }
  }

  if (rawLevel === null || rawLevel === "") {
    return { stepIndex: defaultIdx, note: "" };
  }

  const num = Number(rawLevel);
  if (!Number.isFinite(num)) {
    return {
      stepIndex: defaultIdx,
      note: "Invalid level in link; using Level " + fmtLevel(levels[defaultIdx].level)
    };
  }

  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < levels.length; i++) {
    const diff = Math.abs(levels[i].level - num);
    if (diff < 1e-6) return { stepIndex: i, note: "" };
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }

  return {
    stepIndex: bestIdx,
    note: "Level " + rawLevel + " adjusted to " + fmtLevel(levels[bestIdx].level)
  };
}

function resolveRealmLevel(rawRr) {
  const maxRL = getRealmRules().maxRealmLevel;
  if (rawRr === null || rawRr === undefined) {
    return { realmLevel: 0, note: "" };
  }

  const trimmed = String(rawRr).trim();
  if (trimmed === "") {
    return { realmLevel: 0, note: "Invalid realm rank in link; using R1L0" };
  }

  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { realmLevel: 0, note: "Invalid realm rank in link; using R1L0" };
  }

  const clamped = Math.max(0, Math.min(maxRL, Math.trunc(num)));
  if (clamped !== num) {
    return {
      realmLevel: clamped,
      note: "Realm rank " + trimmed + " adjusted to " + fmtRealmRank(clamped)
    };
  }

  return { realmLevel: clamped, note: "" };
}

function buildHashString() {
  if (!state.classData) return "";
  const step = getStep();
  const charLevel = Math.floor(step.level);
  const parts = ["c=" + state.classData.id, "l=" + fmtLevel(step.level)];
  const specTokens = [];
  for (const line of state.classData.specLines) {
    const init = line.initialRank || 1;
    const rank = getEffectiveRank(line, charLevel);
    if (rank > init) {
      specTokens.push(line.key + "." + rank);
    }
  }
  if (specTokens.length > 0) {
    parts.push("s=" + specTokens.join("-"));
  }
  if (state.classData.rvr && state.realmLevel > 0) {
    parts.push("rr=" + state.realmLevel);
  }
  if (state.classData.rvr && Array.isArray(state.classData.rvr.abilities)) {
    const raTokens = [];
    for (const ab of state.classData.rvr.abilities) {
      const lvl = getRaLevel(ab);
      if (lvl > 0) {
        raTokens.push(ab.key + "." + lvl);
      }
    }
    if (raTokens.length > 0) {
      parts.push("ra=" + raTokens.join("-"));
    }
  }
  return "#" + parts.join("&");
}

function syncUrlHash() {
  const nextHash = buildHashString();
  const base = window.location.pathname + window.location.search;
  const target = nextHash ? base + nextHash : base;
  if (window.location.pathname + window.location.search + window.location.hash !== target) {
    history.replaceState(null, "", target);
  }
}

async function applyRouteFromHash(rawHash) {
  if (!state.index) return;
  const parsed = parseUrlHash(rawHash);

  if (parsed.empty) {
    state.realmLevel = 0;
    updateRealmRankControlsUI();
    openRosterForRealm(state.realm, { clearUrl: Boolean(rawHash) });
    return;
  }

  if (parsed.invalidClass || !state.classById.has(parsed.classId)) {
    state.realmLevel = 0;
    updateRealmRankControlsUI();
    openRosterForRealm(state.realm, { clearUrl: true });
    showNotice("Class not found on server. Choose a class below.", { warn: true });
    return;
  }

  const { stepIndex, note: levelNote } = resolveLevelStep(parsed.rawLevel);
  const { realmLevel, note: rrNote } = resolveRealmLevel(parsed.rawRr);
  state.stepIndex = stepIndex;
  state.realmLevel = realmLevel;
  updateLevelUI();
  updateRealmRankControlsUI();

  await selectClass(parsed.classId, {
    specEntries: parsed.specEntries,
    malformedSpec: parsed.malformedSpec,
    levelNote,
    raEntries: parsed.raEntries,
    malformedRa: parsed.malformedRa,
    rrNote
  });
}

// --- Top Controls, Realm Rank Controls & Realm Class Roster ---

function populateLevelControls() {
  const rules = state.index.rules;
  const levels = rules.levels || [];

  const options = levels.map((entry) =>
    el("option", { value: fmtLevel(entry.level), text: fmtLevel(entry.level) })
  );
  dom.levelSelect.replaceChildren(...options);
  dom.levelSelect.disabled = false;

  const presets = [];
  const seenLevels = new Set();
  if (rules.serverCap && typeof rules.serverCap.level === "number") {
    seenLevels.add(rules.serverCap.level);
    presets.push({
      level: rules.serverCap.level,
      label: rules.serverCap.label || "Cap " + fmtLevel(rules.serverCap.level)
    });
  }
  if (Array.isArray(rules.quickLevels)) {
    for (const ql of rules.quickLevels) {
      if (typeof ql === "number" && !seenLevels.has(ql)) {
        seenLevels.add(ql);
        presets.push({ level: ql, label: "Lv " + fmtLevel(ql) });
      }
    }
  }

  const presetNodes = presets.map((p) =>
    el("button", {
      type: "button",
      className: "preset-chip",
      dataset: { level: fmtLevel(p.level) },
      text: p.label,
      on: {
        click: () => {
          const { stepIndex } = resolveLevelStep(String(p.level));
          setStepIndex(stepIndex);
        }
      }
    })
  );
  dom.levelPresets.replaceChildren(...presetNodes);
}

function updateLevelUI() {
  const levels = getLevels();
  if (levels.length === 0) return;
  const step = getStep();
  const lvlStr = fmtLevel(step.level);

  if (dom.levelSelect.value !== lvlStr) {
    dom.levelSelect.value = lvlStr;
  }
  dom.levelDec.disabled = state.stepIndex <= 0;
  dom.levelInc.disabled = state.stepIndex >= levels.length - 1;

  for (const btn of dom.levelPresets.querySelectorAll(".preset-chip")) {
    const active = Number(btn.dataset.level) === step.level;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  }
}

function setStepIndex(nextIdx) {
  const levels = getLevels();
  if (levels.length === 0) return;
  const clamped = Math.max(0, Math.min(levels.length - 1, nextIdx));
  if (clamped === state.stepIndex) return;
  state.stepIndex = clamped;
  updateLevelUI();
  if (state.classData) {
    updateWorkspaceUI();
    syncUrlHash();
  }
}

function stepCharacterLevel(delta, jumpFive = false) {
  const levels = getLevels();
  if (levels.length === 0) return;
  if (!jumpFive) {
    setStepIndex(state.stepIndex + delta);
    return;
  }
  const targetLvl = getCharLevel() + delta * 5;
  const { stepIndex } = resolveLevelStep(String(targetLvl));
  setStepIndex(stepIndex);
}

function populateRealmRankControls() {
  const rules = getRealmRules();
  const maxRank = Math.floor(rules.maxRealmLevel / 10) + 1;

  const rankOpts = [];
  for (let r = 1; r <= maxRank; r++) {
    rankOpts.push(el("option", { value: String(r), text: "R" + r }));
  }
  dom.realmRankSelect.replaceChildren(...rankOpts);
  dom.realmRankSelect.disabled = false;

  const subOpts = [];
  for (let sub = 0; sub <= 9; sub++) {
    subOpts.push(el("option", { value: String(sub), text: "L" + sub }));
  }
  dom.realmSubSelect.replaceChildren(...subOpts);
  dom.realmSubSelect.disabled = false;

  const presets = [];
  const seenRL = new Set();
  if (rules.cap && typeof rules.cap.realmLevel === "number") {
    const capRL = Math.max(0, Math.min(rules.maxRealmLevel, Math.trunc(rules.cap.realmLevel)));
    seenRL.add(capRL);
    presets.push({
      id: "realm-cap-chip",
      rl: capRL,
      label: rules.cap.label || "Cap " + fmtRealmRank(capRL)
    });
  }
  if (
    typeof rules.rr5RealmLevel === "number" &&
    rules.rr5RealmLevel <= rules.maxRealmLevel &&
    !seenRL.has(rules.rr5RealmLevel)
  ) {
    seenRL.add(rules.rr5RealmLevel);
    presets.push({
      id: "realm-rr5-chip",
      rl: rules.rr5RealmLevel,
      label: fmtRealmRank(rules.rr5RealmLevel)
    });
  }

  const presetNodes = presets.map((p) =>
    el("button", {
      id: p.id,
      type: "button",
      className: "preset-chip realm-preset-chip",
      dataset: { realmLevel: String(p.rl) },
      text: p.label,
      on: { click: () => setRealmLevel(p.rl) }
    })
  );
  dom.realmPresets.replaceChildren(...presetNodes);
}

function updateRealmRankControlsUI() {
  if (!state.index) return;
  const rules = getRealmRules();
  const rl = Math.max(0, Math.min(rules.maxRealmLevel, Math.trunc(state.realmLevel)));
  const rank = Math.floor(rl / 10) + 1;
  const sub = rl % 10;
  const maxSubForRank = Math.min(9, rules.maxRealmLevel - (rank - 1) * 10);

  if (dom.realmRankSelect.value !== String(rank)) {
    dom.realmRankSelect.value = String(rank);
  }
  for (const opt of Array.from(dom.realmSubSelect.options)) {
    opt.disabled = Number(opt.value) > maxSubForRank;
  }
  if (dom.realmSubSelect.value !== String(sub)) {
    dom.realmSubSelect.value = String(sub);
  }

  dom.realmDec.disabled = rl <= 0;
  dom.realmInc.disabled = rl >= rules.maxRealmLevel;
  dom.realmRankReadout.textContent = fmtRealmRank(rl);
  dom.realmRankReadout.dataset.realmLevel = String(rl);

  for (const btn of dom.realmPresets.querySelectorAll(".realm-preset-chip")) {
    const active = Number(btn.dataset.realmLevel) === rl;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  }
}

function setRealmLevel(nextRL) {
  if (!state.index) return;
  const rules = getRealmRules();
  const clamped = Math.max(0, Math.min(rules.maxRealmLevel, Math.trunc(nextRL)));
  const changed = clamped !== state.realmLevel;
  state.realmLevel = clamped;
  updateRealmRankControlsUI();
  if (changed && state.classData) {
    updateWorkspaceUI();
    syncUrlHash();
  }
}

function stepRealmLevel(delta, jumpRank = false) {
  setRealmLevel(state.realmLevel + delta * (jumpRank ? 10 : 1));
}

function updateRealmTabsUI(focusActive = false) {
  for (const btn of dom.realmButtons) {
    const isSelected = btn.dataset.realm === state.realm;
    btn.setAttribute("aria-checked", isSelected ? "true" : "false");
    btn.tabIndex = isSelected ? 0 : -1;
    if (isSelected && focusActive) btn.focus();
  }
}

function rosterClasses() {
  return [...REVEALS, ...state.index.classes].filter((c) => c.realm === state.realm);
}

function populateClassSelect() {
  const realmObj = state.realmById.get(state.realm);
  const realmName = realmObj ? realmObj.name : "Realm";

  const placeholder = el("option", {
    value: "",
    text: "Choose " + (/^[AEIOU]/.test(realmName) ? "an " : "a ") + realmName + " class\u2026"
  });
  const opts = rosterClasses().map((c) =>
    el("option", { value: c.id || "unrevealed", text: c.name, disabled: !c.id })
  );
  dom.classSelect.replaceChildren(placeholder, ...opts);
  dom.classSelect.disabled = false;

  const activeInRealm = state.classId && state.classById.get(state.classId)?.realm === state.realm;
  dom.classSelect.value = activeInRealm ? state.classId : "";
}

function updateClassMetaBadge(clsInfo) {
  if (!clsInfo) {
    dom.classMeta.hidden = true;
    dom.classMeta.textContent = "";
    return;
  }
  dom.classMeta.textContent = clsInfo.preview ? "Preview" : clsInfo.baseClass || "";
  dom.classMeta.hidden = !dom.classMeta.textContent;
}

function renderRoster() {
  const realmObj = state.realmById.get(state.realm);
  const realmName = realmObj ? realmObj.name : "Realm";
  dom.rosterHeading.textContent = realmName + " Classes";

  const cards = rosterClasses().map((cls) =>
    el(
      "button",
      {
        type: "button",
        className: "roster-card " + cls.realm + (!cls.id ? " is-disabled" : cls.preview ? " is-preview" : ""),
        disabled: !cls.id,
        on: cls.id ? { click: () => selectClass(cls.id) } : null
      },
      el("span", { className: "roster-name", text: cls.name }),
      el("span", {
        className: "roster-meta",
        text: !cls.id ? "Unrevealed" : cls.preview ? "Class Reveal" : cls.baseClass || ""
      })
    )
  );
  dom.rosterGrid.replaceChildren(...cards);
}

function openRosterForRealm(realmId, { focusTab = false, clearUrl = true } = {}) {
  if (state.abortCtrl) {
    state.abortCtrl.abort();
    state.abortCtrl = null;
  }
  if (state.realmById.has(realmId)) {
    state.realm = realmId;
  }
  state.classId = "";
  state.classData = null;

  clearNotice();
  hideStateBox();
  updateRealmTabsUI(focusTab);
  populateClassSelect();
  updateClassMetaBadge(null);
  renderRoster();

  dom.workspace.hidden = true;
  dom.roster.hidden = false;
  updateDataNote(false);
  if (clearUrl) syncUrlHash();
}

function handleRealmSwitch(realmId, focusTab = false) {
  if (!state.index || !state.realmById.has(realmId)) return;
  if (realmId === state.realm && state.classData) {
    updateRealmTabsUI(focusTab);
    return;
  }
  openRosterForRealm(realmId, { focusTab, clearUrl: true });
}

// --- Shared Item Rows & Lazy Detail Panels ---

function addDetailPair(dl, label, value) {
  if (value === undefined || value === null || value === "") return;
  dl.appendChild(
    el(
      "div",
      { className: "detail-pair" },
      el("dt", { className: "detail-k", text: label }),
      el("dd", { className: "detail-v", text: String(value) })
    )
  );
}

function populateDetailPanel(panelEl, item, context) {
  const dl = el("dl", { className: "detail-grid" });
  const extras = [];

  if (item.type === "style") {
    addDetailPair(dl, "Required", "Rank " + item.req);
    addDetailPair(dl, "Opening", item.opening);
    addDetailPair(dl, "Requires", item.requires);
    addDetailPair(dl, "Prerequisite", item.prerequisite);
    if (Array.isArray(item.followUps) && item.followUps.length > 0) {
      addDetailPair(dl, "Follow-up", item.followUps.join(", "));
    }
    addDetailPair(dl, "Endurance", item.endurance);
    addDetailPair(dl, "To-Hit", item.toHit);
    addDetailPair(dl, "Defense", item.defense);
    addDetailPair(dl, "Growth", item.growth);

    if (Array.isArray(item.effects) && item.effects.length > 0) {
      item.effects.forEach((eff, idx) => {
        let heading = item.randomEffect
          ? "Random Effect (one of)"
          : item.effects.length > 1
            ? "Effect " + (idx + 1)
            : "Effect";
        if (eff.chance !== undefined) heading += " \u00b7 " + eff.chance + " chance";

        const primary =
          eff.name && eff.summary && eff.summary !== eff.name
            ? eff.name + " \u2014 " + eff.summary
            : eff.name || eff.summary || "";

        const block = el(
          "div",
          { className: "detail-desc" },
          el("div", { className: "detail-k", text: heading }),
          primary ? el("p", { className: "detail-v", text: primary }) : null
        );
        if (eff.description) {
          const descP = el("p", { className: "detail-v" });
          appendTextWithBreaks(descP, eff.description);
          block.appendChild(descP);
        }
        if (eff.note) {
          block.appendChild(el("p", { className: "detail-v detail-note", text: eff.note }));
        }
        extras.push(block);
      });
    }
  } else if (item.type === "spell") {
    addDetailPair(dl, "Required", (context.isBaseline ? "Level " : "Rank ") + item.req);
    addDetailPair(dl, "Type", item.kind);
    if (context.isBaseline && context.spellLine) {
      const lineStr = context.spellLine.spec
        ? context.spellLine.name + " (" + context.spellLine.spec + ")"
        : context.spellLine.name;
      addDetailPair(dl, "Spell Line", lineStr);
    } else if (item.line) {
      addDetailPair(dl, "Spell Line", item.line);
    } else if (context.specLine?.spellLineName) {
      addDetailPair(dl, "Spell Line", context.specLine.spellLineName);
    }

    if (item.damage !== undefined) {
      addDetailPair(
        dl,
        "Damage",
        item.damageType ? item.damage + " " + item.damageType : item.damage
      );
    } else if (item.damageType) {
      addDetailPair(dl, "Damage Type", item.damageType);
    }
    addDetailPair(dl, "Value", item.value);
    addDetailPair(dl, "Pet Level", item.petLevel);
    addDetailPair(dl, "Triggers", item.triggers);
    addDetailPair(dl, "Chance", item.chance);
    addDetailPair(dl, "Target", item.target);
    addDetailPair(dl, "Cast Time", item.castTime);
    addDetailPair(dl, "Power", item.power);
    addDetailPair(dl, "Health Cost", item.health);
    addDetailPair(dl, "Endurance Cost", item.endurance);
    addDetailPair(dl, "Concentration", item.concentration);
    addDetailPair(dl, "Range", item.range);
    addDetailPair(dl, "Radius", item.radius);
    addDetailPair(dl, "Duration", item.duration);
    addDetailPair(dl, "Pulse", item.interval);
    addDetailPair(dl, "Recast", item.recast);
    if (item.focus) addDetailPair(dl, "Focus", "Yes");
    if (item.restriction) {
      extras.push(el("p", { className: "detail-desc detail-note", text: item.restriction }));
    }
  } else {
    addDetailPair(dl, "Required", (context.isBaseline ? "Level " : "Rank ") + item.req);
    addDetailPair(dl, "Category", item.category || "Ability");
  }

  if (item.description) {
    const descEl = el("p", { className: "detail-desc" });
    appendTextWithBreaks(descEl, item.description);
    extras.push(descEl);
  }

  panelEl.replaceChildren(dl, ...extras);
  panelEl.dataset.populated = "1";
}

function createUnlockRow(item, context) {
  const rowKey = context.rowKey;
  const panelId = safeDomId("detail", rowKey);
  const isOpen = state.openItems.has(rowKey);

  let chipText;
  if (item.type === "style") {
    chipText = "Style";
  } else if (item.type === "spell") {
    chipText = context.isBaseline
      ? context.spellLine.name
      : item.line || "Spell";
  } else {
    chipText = item.category || "Ability";
  }

  const reqBadge = context.isBaseline
    ? null
    : el("span", { className: "req-badge", text: "R" + item.req });

  const iconEl = createGameIcon(item, false);

  const statusLabel = el("span", { text: "" });
  const chev = el("span", { className: "chev", "aria-hidden": "true", text: "\u25be" });
  const statusWrap = el("span", { className: "unlock-status" }, statusLabel, chev);

  const detailPanel = el("div", {
    id: panelId,
    className: "detail-panel",
    hidden: !isOpen
  });

  const trigger = el(
    "button",
    {
      type: "button",
      className: "unlock-trigger",
      "aria-expanded": isOpen ? "true" : "false",
      "aria-controls": panelId,
      on: {
        click: () => {
          const nextOpen = !state.openItems.has(rowKey);
          if (nextOpen) {
            state.openItems.add(rowKey);
            if (!detailPanel.dataset.populated) {
              populateDetailPanel(detailPanel, item, context);
            }
          } else {
            state.openItems.delete(rowKey);
          }
          rowEl.classList.toggle("is-open", nextOpen);
          trigger.setAttribute("aria-expanded", nextOpen ? "true" : "false");
          detailPanel.hidden = !nextOpen;
        }
      }
    },
    reqBadge,
    iconEl,
    el(
      "span",
      { className: "unlock-main" },
      el(
        "span",
        { className: "unlock-name-row" },
        el("span", { className: "unlock-name", text: item.name }),
        el("span", {
          className: "chip " + (TYPE_CHIP_CLASS[item.type] || "chip-muted"),
          text: chipText
        })
      ),
      item.summary ? el("span", { className: "unlock-meta", text: item.summary }) : null
    ),
    statusWrap
  );

  const rowEl = el(
    "div",
    { className: "unlock-item" + (isOpen ? " is-open" : "") },
    trigger,
    detailPanel
  );

  if (isOpen) {
    populateDetailPanel(detailPanel, item, context);
  }

  return { item, rowEl, statusLabel };
}

// --- Specialization Card Icon Tray & Tooltip ---

const TRAY_HOVER_GRACE_MS = 180;

// The pointer may travel from an icon into its tooltip (to read it or reach the close button): the preview is dropped
// only after the pointer has left both, with a short grace for the gap between them.
function cancelTrayHoverClear(view) {
  window.clearTimeout(view.trayState.leaveTimer);
  view.trayState.leaveTimer = 0;
}

function scheduleTrayHoverClear(view) {
  cancelTrayHoverClear(view);
  view.trayState.leaveTimer = window.setTimeout(() => {
    view.trayState.leaveTimer = 0;
    if (view.trayState.overTip) return;
    if (view.trayState.hoverId) {
      view.trayState.hoverId = "";
      syncTrayTooltip(view);
    }
  }, TRAY_HOVER_GRACE_MS);
}

// Closes a card's tooltip. If the keyboard focus was inside the tooltip (its close button), it goes back to the icon
// the tooltip belonged to, without opening the preview again.
function dismissTrayTooltip(view) {
  const ts = view.trayState;
  const origin = view.trayById.get(ts.activeId || ts.pinnedId || ts.focusId || ts.hoverId);
  const focusWasInside = view.tooltipEl.contains(document.activeElement);
  cancelTrayHoverClear(view);
  ts.pinnedId = "";
  ts.hoverId = "";
  ts.focusId = "";
  ts.overTip = false;
  syncTrayTooltip(view);
  if (focusWasInside && origin && origin.btnEl.isConnected) {
    ts.silentFocus = true;
    origin.btnEl.focus();
    ts.silentFocus = false;
  }
}

function renderTrayTooltipContent(view, item, isPinned, overCap, maxSpec) {
  let typeLabel;
  if (item.type === "style") {
    typeLabel = "Style";
  } else if (item.type === "spell") {
    typeLabel = item.line || "Spell";
  } else {
    typeLabel = item.category || "Ability";
  }

  const closeBtn = el("button", {
    type: "button",
    className: "tray-tip-close",
    "aria-label": "Close " + item.name + " tooltip",
    text: "\u00d7",
    on: { click: () => dismissTrayTooltip(view) }
  });
  // A passing preview is not a Tab stop; a pinned tooltip's close button is.
  closeBtn.tabIndex = isPinned ? 0 : -1;

  const headEl = el(
    "div",
    { className: "tray-tip-head" },
    createGameIcon(item, true),
    el(
      "div",
      { className: "tray-tip-meta" },
      el(
        "div",
        { className: "tray-tip-title-row" },
        el("strong", { className: "tray-tip-name", text: item.name }),
        isPinned ? el("span", { className: "chip chip-gold tray-tip-pin", text: "Pinned" }) : null
      ),
      el(
        "div",
        { className: "tray-tip-chips" },
        el("span", {
          className: "chip " + (TYPE_CHIP_CLASS[item.type] || "chip-muted"),
          text: typeLabel
        }),
        el("span", {
          className: "chip " + (overCap ? "chip-warn" : "chip-muted"),
          text: overCap
            ? "Rank " + item.req + " \u00b7 Over Lv " + maxSpec + " cap"
            : "Rank " + item.req
        })
      ),
      item.summary ? el("p", { className: "tray-tip-summary", text: item.summary }) : null
    ),
    closeBtn
  );

  const detailBody = el("div", { className: "tray-tip-body" });
  populateDetailPanel(detailBody, item, {
    isBaseline: false,
    specLine: view.line
  });

  view.tooltipEl.replaceChildren(headEl, detailBody);
}

function syncTrayTooltip(view, budget = computeBudget()) {
  if (!view || !view.hasItems || !view.trayWrapEl) return;
  const { charLevel, maxSpec } = budget;
  const trainable = isLineTrainable(view.line, charLevel);
  const rank = getEffectiveRank(view.line, charLevel);
  const ts = view.trayState;

  const isItemUnlocked = (id) => {
    if (!id || !trainable) return false;
    const entry = view.trayById.get(id);
    return Boolean(entry && rank >= entry.item.req);
  };

  if (ts.pinnedId && !isItemUnlocked(ts.pinnedId)) ts.pinnedId = "";
  if (ts.hoverId && !isItemUnlocked(ts.hoverId)) ts.hoverId = "";
  if (ts.focusId && !isItemUnlocked(ts.focusId)) ts.focusId = "";

  const activeId = ts.hoverId || ts.focusId || ts.pinnedId;
  ts.activeId = activeId;

  for (const tb of view.trayItems) {
    const isPinned = ts.pinnedId === tb.item.id;
    const isActive = activeId === tb.item.id;
    tb.btnEl.classList.toggle("is-pinned", isPinned);
    tb.btnEl.classList.toggle("is-active", isActive);
    tb.btnEl.setAttribute("aria-pressed", isPinned ? "true" : "false");
    if (isActive) {
      tb.btnEl.setAttribute("aria-describedby", view.tooltipId);
    } else if (tb.btnEl.hasAttribute("aria-describedby")) {
      tb.btnEl.removeAttribute("aria-describedby");
    }
  }

  if (!activeId) {
    view.tooltipEl.hidden = true;
    view.renderedTipKey = "";
    return;
  }

  const activeEntry = view.trayById.get(activeId);
  if (!activeEntry) {
    view.tooltipEl.hidden = true;
    view.renderedTipKey = "";
    return;
  }

  const item = activeEntry.item;
  const isPinned = ts.pinnedId === item.id;
  const overCap = item.req > maxSpec;
  const nextKey = item.id + "|" + (isPinned ? "1" : "0") + "|" + maxSpec;

  if (view.renderedTipKey !== nextKey) {
    renderTrayTooltipContent(view, item, isPinned, overCap, maxSpec);
    view.renderedTipKey = nextKey;
  }
  view.tooltipEl.hidden = false;
}

// --- Specialization Line Cards & Surgical Updates ---

function describeSpecLineSub(line, distinctTypes) {
  const baseLabel = KIND_LABELS[line.kind] || "Skill";
  if (line.spellLineName && line.spellLineName !== line.name) {
    if (distinctTypes.includes("style") && distinctTypes.includes("spell")) {
      return "Styles & Spells \u00b7 " + line.spellLineName;
    }
    return baseLabel + " \u00b7 " + line.spellLineName;
  }
  if (line.items.length === 0) return "Passive skill";
  return baseLabel;
}

function buildSpecCards() {
  state.specViews.clear();
  const fragment = document.createDocumentFragment();

  for (const line of state.classData.specLines) {
    const items = Array.isArray(line.items) ? line.items : [];
    const hasItems = items.length > 0;
    const typeCounts = Object.create(null);
    for (const it of items) {
      typeCounts[it.type] = (typeCounts[it.type] || 0) + 1;
    }
    const distinctTypes = TYPE_ORDER.filter((t) => typeCounts[t] > 0);

    const autotrainChip = line.autotrain
      ? el("span", { className: "chip chip-gold", hidden: true })
      : null;
    const minLevelChip = el("span", {
      className: "chip chip-muted",
      text: "Trainable at Level " + (line.minCharLevel || 1),
      hidden: true
    });
    const overCapChip = el("span", { className: "chip chip-warn", hidden: true });
    const spentEl = el("span", { className: "line-spent", text: "0 pts" });

    const decBtn = el("button", {
      type: "button",
      className: "step-btn",
      "aria-label": "Lower " + line.name + " rank",
      text: "\u2212",
      on: { click: (e) => stepLineRank(line, -1, e.shiftKey) }
    });

    const inputEl = el("input", {
      type: "number",
      className: "spec-input",
      inputmode: "numeric",
      min: String(line.initialRank || 1),
      max: String(getMaxCostRank()),
      "aria-label": line.name + " rank",
      on: {
        keydown: (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitSpecInput(line, inputEl);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            stepLineRank(line, 1, e.shiftKey);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            stepLineRank(line, -1, e.shiftKey);
          }
        },
        change: () => commitSpecInput(line, inputEl),
        blur: () => commitSpecInput(line, inputEl)
      }
    });

    const incBtn = el("button", {
      type: "button",
      className: "step-btn",
      "aria-label": "Raise " + line.name + " rank",
      text: "+",
      on: { click: (e) => stepLineRank(line, 1, e.shiftKey) }
    });

    const maxBtn = el("button", {
      type: "button",
      className: "max-btn",
      "aria-label": "Set " + line.name + " to maximum affordable rank",
      text: "Max",
      on: { click: () => setLineToMax(line) }
    });

    const nextCostEl = el("span", { className: "line-next-cost" });

    let toggleBtn = null;
    let previewEl = null;
    let trayWrapEl = null;
    let trayEl = null;
    let trayEmptyEl = null;
    let tooltipEl = null;
    let tooltipId = "";
    const trayItems = [];
    const trayById = new Map();
    const trayState = {
      pinnedId: "",
      hoverId: "",
      focusId: "",
      activeId: "",
      overTip: false,
      leaveTimer: 0,
      silentFocus: false
    };
    let bodyEl = null;
    let filterButtons = [];
    let unlockedListEl = null;
    let dividerEl = null;
    let lockedListEl = null;
    const itemViews = [];

    const view = {
      line,
      hasItems,
      cardEl: null,
      autotrainChip,
      minLevelChip,
      overCapChip,
      spentEl,
      decBtn,
      inputEl,
      incBtn,
      maxBtn,
      nextCostEl,
      toggleBtn: null,
      previewEl: null,
      trayWrapEl: null,
      trayEl: null,
      trayEmptyEl: null,
      tooltipEl: null,
      tooltipId: "",
      trayItems,
      trayById,
      trayState,
      renderedTrayCount: null,
      renderedTipKey: "",
      bodyEl: null,
      filterButtons: [],
      unlockedListEl: null,
      dividerEl: null,
      lockedListEl: null,
      itemViews
    };

    if (hasItems) {
      const bodyId = safeDomId("line-body", line.key);
      tooltipId = safeDomId("tray-tip", line.key);
      view.tooltipId = tooltipId;

      toggleBtn = el(
        "button",
        {
          type: "button",
          className: "line-toggle",
          "aria-expanded": "false",
          "aria-controls": bodyId,
          on: {
            click: () => {
              if (state.openLines.has(line.key)) state.openLines.delete(line.key);
              else state.openLines.add(line.key);
              syncLineExpansion(line.key);
              updateExpandAllButton();
            }
          }
        },
        el("span", { text: "Unlocks (" + items.length + ")" }),
        el("span", { className: "chev", "aria-hidden": "true", text: "\u25be" })
      );

      previewEl = el("div", { className: "line-preview" });

      for (const item of items) {
        const btnEl = el(
          "button",
          {
            type: "button",
            className: "tray-btn",
            "aria-label": item.name + " (Rank " + item.req + ")",
            "aria-controls": tooltipId,
            "aria-pressed": "false",
            dataset: { itemId: item.id, req: String(item.req) },
            on: {
              pointerdown: () => {
                pointerFocusPending = true;
                window.clearTimeout(pointerFocusTimer);
                pointerFocusTimer = window.setTimeout(() => {
                  pointerFocusPending = false;
                }, 400);
              },
              pointerenter: (e) => {
                if (e.pointerType === "touch") return;
                cancelTrayHoverClear(view);
                trayState.overTip = false;
                trayState.hoverId = item.id;
                syncTrayTooltip(view);
              },
              pointerleave: (e) => {
                if (e.pointerType === "touch") return;
                if (trayState.hoverId === item.id) scheduleTrayHoverClear(view);
              },
              focus: () => {
                if (pointerFocusPending || trayState.silentFocus) return;
                trayState.focusId = item.id;
                syncTrayTooltip(view);
              },
              blur: (e) => {
                // focus moving into this card's tooltip keeps the preview (the tooltip's focusout takes over)
                if (e.relatedTarget instanceof Node && tooltipEl.contains(e.relatedTarget)) return;
                if (trayState.focusId === item.id) {
                  trayState.focusId = "";
                  syncTrayTooltip(view);
                }
              },
              click: () => {
                pointerFocusPending = false;
                window.clearTimeout(pointerFocusTimer);
                cancelTrayHoverClear(view);
                if (trayState.pinnedId === item.id) {
                  trayState.pinnedId = "";
                  trayState.hoverId = "";
                  trayState.focusId = "";
                } else {
                  trayState.pinnedId = item.id;
                }
                syncTrayTooltip(view);
              }
            }
          },
          createGameIcon(item, false)
        );
        const trayEntry = { item, btnEl };
        trayItems.push(trayEntry);
        trayById.set(item.id, trayEntry);
      }

      trayEl = el("div", {
        className: "line-tray",
        role: "group",
        "aria-label": line.name + " unlocked icons",
        on: {
          keydown: (e) => {
            const buttons = Array.from(trayEl.querySelectorAll(".tray-btn"));
            if (buttons.length === 0) return;
            const cur = buttons.indexOf(document.activeElement);
            if (cur < 0) return;
            let next = -1;
            if (e.key === "ArrowRight") next = Math.min(buttons.length - 1, cur + 1);
            else if (e.key === "ArrowLeft") next = Math.max(0, cur - 1);
            else if (e.key === "Home") next = 0;
            else if (e.key === "End") next = buttons.length - 1;
            if (next >= 0 && next !== cur) {
              e.preventDefault();
              pointerFocusPending = false;
              buttons[next].focus();
            }
          }
        }
      });

      trayEmptyEl = el("div", {
        className: "line-tray-empty",
        hidden: true
      });

      tooltipEl = el("div", {
        id: tooltipId,
        className: "tray-tooltip",
        role: "region",
        "aria-label": line.name + " unlock tooltip",
        hidden: true,
        on: {
          pointerenter: (e) => {
            if (e.pointerType === "touch") return;
            trayState.overTip = true;
            cancelTrayHoverClear(view);
          },
          pointerleave: (e) => {
            if (e.pointerType === "touch") return;
            trayState.overTip = false;
            if (trayState.hoverId) scheduleTrayHoverClear(view);
          },
          focusout: (e) => {
            const to = e.relatedTarget;
            if (to instanceof Node && tooltipEl.contains(to)) return;
            const origin = trayById.get(trayState.focusId);
            if (origin && to === origin.btnEl) return;
            if (trayState.focusId) {
              trayState.focusId = "";
              syncTrayTooltip(view);
            }
          }
        }
      });

      trayWrapEl = el(
        "div",
        { className: "line-tray-wrap" },
        trayEl,
        trayEmptyEl,
        tooltipEl
      );

      let filterBar = null;
      if (distinctTypes.length > 1) {
        const defs = [
          { key: "all", label: "All (" + items.length + ")" },
          ...distinctTypes.map((t) => ({
            key: t,
            label: TYPE_PLURALS[t] + " (" + typeCounts[t] + ")"
          }))
        ];
        filterButtons = defs.map((d) =>
          el("button", {
            type: "button",
            className: "chip",
            dataset: { filter: d.key },
            text: d.label,
            on: {
              click: () => {
                state.lineFilters[line.key] = d.key;
                updateSingleSpecCard(line, computeBudget());
              }
            }
          })
        );
        filterBar = el(
          "div",
          {
            className: "filter-chips line-filters",
            role: "group",
            "aria-label": "Filter " + line.name + " unlocks"
          },
          ...filterButtons
        );
      }

      unlockedListEl = el("div", { className: "unlock-list" });
      dividerEl = el("div", { className: "unlock-divider", hidden: true });
      lockedListEl = el("div", { className: "unlock-list" });

      for (const item of items) {
        itemViews.push(
          createUnlockRow(item, {
            isBaseline: false,
            specLine: line,
            rowKey: "spec-" + line.key + "-" + item.id
          })
        );
      }

      bodyEl = el(
        "div",
        { id: bodyId, className: "line-body", hidden: true },
        filterBar,
        unlockedListEl,
        dividerEl,
        lockedListEl
      );
    }

    const cardEl = el(
      "article",
      { className: "line-card", dataset: { lineKey: line.key } },
      el(
        "div",
        { className: "line-head" },
        el(
          "div",
          { className: "line-title-row" },
          el(
            "div",
            { className: "line-title-wrap" },
            el("h3", { className: "line-name", text: line.name }),
            el("span", {
              className: "line-sub",
              text: describeSpecLineSub(line, distinctTypes)
            }),
            el("div", { className: "line-badges" }, autotrainChip, minLevelChip, overCapChip)
          ),
          spentEl
        ),
        el(
          "div",
          { className: "line-controls-row" },
          el("div", { className: "line-stepper" }, decBtn, inputEl, incBtn, maxBtn),
          nextCostEl,
          toggleBtn
        ),
        previewEl,
        trayWrapEl
      ),
      bodyEl
    );

    view.cardEl = cardEl;
    view.toggleBtn = toggleBtn;
    view.previewEl = previewEl;
    view.trayWrapEl = trayWrapEl;
    view.trayEl = trayEl;
    view.trayEmptyEl = trayEmptyEl;
    view.tooltipEl = tooltipEl;
    view.bodyEl = bodyEl;
    view.filterButtons = filterButtons;
    view.unlockedListEl = unlockedListEl;
    view.dividerEl = dividerEl;
    view.lockedListEl = lockedListEl;

    state.specViews.set(line.key, view);
    fragment.appendChild(cardEl);
  }

  // A locked title has no item data, rank controls, state, or share-link key.
  for (const name of state.classData.lockedLines || []) {
    fragment.appendChild(el("article", { className: "line-card unreleased-line", "aria-disabled": "true" },
      el("h3", { className: "line-name", text: name }),
      el("span", { className: "release-lock", text: "Unreleased" })
    ));
  }
  dom.specList.replaceChildren(fragment);
}

function syncLineExpansion(lineKey) {
  const view = state.specViews.get(lineKey);
  if (!view || !view.hasItems) return;
  const open = state.openLines.has(lineKey);
  view.cardEl.classList.toggle("is-open", open);
  view.toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
  view.bodyEl.hidden = !open;
}

function updateExpandAllButton() {
  let expandable = 0;
  let openCount = 0;
  for (const [key, view] of state.specViews.entries()) {
    if (view.hasItems) {
      expandable++;
      if (state.openLines.has(key)) openCount++;
    }
  }
  dom.expandToggleBtn.hidden = expandable === 0 || (expandable === 1 && !!state.classData.lockedLines?.length);
  dom.expandToggleBtn.textContent =
    expandable > 0 && openCount === expandable ? "Collapse all" : "Expand all";
}

function toggleAllSpecLines() {
  const keys = [];
  for (const [key, view] of state.specViews.entries()) {
    if (view.hasItems) keys.push(key);
  }
  const allOpen = keys.length > 0 && keys.every((k) => state.openLines.has(k));
  for (const k of keys) {
    if (allOpen) state.openLines.delete(k);
    else state.openLines.add(k);
    syncLineExpansion(k);
  }
  updateExpandAllButton();
}

function stepLineRank(line, delta, jumpFive = false) {
  const budget = computeBudget();
  if (!isLineTrainable(line, budget.charLevel)) return;
  const init = line.initialRank || 1;
  const current = getEffectiveRank(line, budget.charLevel);
  const stepAmt = jumpFive ? 5 : 1;

  let next = current;
  if (delta < 0) {
    next = Math.max(init, current - stepAmt);
  } else {
    if (budget.isOver) return;
    const maxAff = getMaxAffordableRank(line, budget);
    next = Math.min(maxAff, current + stepAmt);
  }

  if (next === current) return;
  state.specs[line.key] = next;
  const view = state.specViews.get(line.key);
  if (view) view.inputEl.value = String(next);
  clearNotice();
  updateWorkspaceUI();
  syncUrlHash();
}

function setLineToMax(line) {
  const budget = computeBudget();
  if (!isLineTrainable(line, budget.charLevel) || budget.isOver) return;
  const current = getEffectiveRank(line, budget.charLevel);
  const maxAff = getMaxAffordableRank(line, budget);
  if (maxAff <= current) return;
  state.specs[line.key] = maxAff;
  const view = state.specViews.get(line.key);
  if (view) view.inputEl.value = String(maxAff);
  clearNotice();
  updateWorkspaceUI();
  syncUrlHash();
}

function commitSpecInput(line, inputEl) {
  const budget = computeBudget();
  if (!isLineTrainable(line, budget.charLevel)) {
    inputEl.value = "";
    return;
  }

  const current = getEffectiveRank(line, budget.charLevel);
  const raw = inputEl.value.trim();
  if (raw === "") {
    inputEl.value = String(current);
    return;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    inputEl.value = String(current);
    return;
  }

  const init = line.initialRank || 1;
  const desired = Math.trunc(parsed);
  const maxAff = getMaxAffordableRank(line, budget);
  const upperLimit =
    desired <= current
      ? Math.max(init, Math.min(current, budget.maxSpec))
      : Math.max(init, maxAff);

  const clamped = Math.max(init, Math.min(upperLimit, desired));
  inputEl.value = String(clamped);

  if (clamped !== current) {
    state.specs[line.key] = clamped;
    updateWorkspaceUI();
    syncUrlHash();
  }

  if (desired > clamped) {
    const reason =
      clamped >= budget.maxSpec
        ? "Rank " + budget.maxSpec + " level cap"
        : "maximum affordable with remaining points";
    showNotice(line.name + " clamped to Rank " + clamped + " (" + reason + ").");
  }
}

function updateSingleSpecCard(line, budget) {
  const view = state.specViews.get(line.key);
  if (!view) return;

  const { charLevel, maxSpec, left, isOver } = budget;
  const init = line.initialRank || 1;
  const trainable = isLineTrainable(line, charLevel);
  const rank = getEffectiveRank(line, charLevel);
  const cost = getLineCost(line, rank, charLevel);
  const free = getFreeRank(line, charLevel);
  const lineOverCap = trainable && rank > maxSpec;
  const maxAff = getMaxAffordableRank(line, budget);

  view.cardEl.classList.toggle("is-unavailable", !trainable);
  view.cardEl.classList.toggle("is-trained", trainable && rank > init);
  view.cardEl.classList.toggle("is-over", lineOverCap);

  if (view.autotrainChip) {
    if (free > 0) {
      view.autotrainChip.textContent =
        "Autotrain: first " + free + " " + (free === 1 ? "rank" : "ranks") + " free";
      view.autotrainChip.hidden = false;
    } else {
      view.autotrainChip.hidden = true;
    }
  }

  view.minLevelChip.hidden = trainable;
  if (lineOverCap) {
    view.overCapChip.textContent = "Exceeds Rank " + maxSpec + " cap";
    view.overCapChip.hidden = false;
  } else {
    view.overCapChip.hidden = true;
  }

  view.spentEl.textContent = fmtInt(cost) + " " + (cost === 1 ? "pt" : "pts");

  view.decBtn.disabled = !trainable || rank <= init;
  view.inputEl.disabled = !trainable;
  view.inputEl.max = String(maxSpec);
  view.inputEl.placeholder = trainable ? "" : "\u2014";
  if (!trainable) {
    view.inputEl.value = "";
  } else if (document.activeElement !== view.inputEl) {
    view.inputEl.value = String(rank);
  }

  view.incBtn.disabled = !trainable || isOver || rank >= maxAff;
  view.maxBtn.disabled = !trainable || isOver || rank >= maxAff;

  if (!trainable) {
    view.nextCostEl.textContent = "Trainable at Level " + (line.minCharLevel || 1);
  } else if (rank > maxSpec) {
    view.nextCostEl.textContent = "Above Rank " + maxSpec + " cap";
  } else if (rank === maxSpec) {
    view.nextCostEl.textContent = "At Rank " + maxSpec + " cap";
  } else {
    const nextCost = getNextRankCost(line, rank, charLevel);
    if (nextCost === 0) {
      view.nextCostEl.textContent = "Next: Free";
    } else if (isOver) {
      view.nextCostEl.textContent = "Next: " + fmtInt(nextCost) + " pts (over budget)";
    } else if (nextCost > left) {
      view.nextCostEl.textContent =
        "Need " + fmtInt(nextCost) + " pts (" + fmtInt(Math.max(0, left)) + " left)";
    } else {
      view.nextCostEl.textContent =
        "Next: " + fmtInt(nextCost) + " " + (nextCost === 1 ? "pt" : "pts");
    }
  }

  if (!view.hasItems) return;

  syncLineExpansion(line.key);

  const totalItems = view.itemViews.length;
  let unlockedTotal = 0;
  let nextUnlockItem = null;
  for (const iv of view.itemViews) {
    if (trainable && rank >= iv.item.req) {
      unlockedTotal++;
    } else if (!nextUnlockItem) {
      nextUnlockItem = iv.item;
    }
  }

  if (!trainable) {
    view.previewEl.replaceChildren(
      document.createTextNode(
        "0 / " + totalItems + " unlocked \u00b7 Trainable at Level " + (line.minCharLevel || 1)
      )
    );
  } else if (!nextUnlockItem) {
    view.previewEl.replaceChildren(
      el("strong", { text: unlockedTotal + " / " + totalItems + " unlocked" }),
      document.createTextNode(" \u00b7 All unlocks reached")
    );
  } else {
    let deltaNote;
    if (nextUnlockItem.req > maxSpec) {
      deltaNote = "requires Lv " + nextUnlockItem.req;
    } else {
      const delta = getLineCost(line, nextUnlockItem.req, charLevel) - cost;
      deltaNote =
        delta <= 0 ? "Free" : "+" + fmtInt(delta) + " " + (delta === 1 ? "pt" : "pts");
    }
    view.previewEl.replaceChildren(
      el("strong", { text: unlockedTotal + " / " + totalItems + " unlocked" }),
      document.createTextNode(
        " \u00b7 Next: Rank " +
          nextUnlockItem.req +
          " " +
          nextUnlockItem.name +
          " (" +
          deltaNote +
          ")"
      )
    );
  }

  if (!trainable) {
    view.trayWrapEl.hidden = true;
    view.trayState.pinnedId = "";
    view.trayState.hoverId = "";
    view.trayState.focusId = "";
    syncTrayTooltip(view, budget);
  } else {
    view.trayWrapEl.hidden = false;
    if (unlockedTotal === 0) {
      if (view.renderedTrayCount !== 0) {
        view.trayEl.replaceChildren();
        view.renderedTrayCount = 0;
      }
      view.trayEl.hidden = true;
      view.trayEmptyEl.textContent = "Nothing unlocked yet at Rank " + rank + ".";
      view.trayEmptyEl.hidden = false;
    } else {
      view.trayEmptyEl.hidden = true;
      view.trayEl.hidden = false;
      const prevCount = view.renderedTrayCount;
      if (prevCount === null) {
        view.trayEl.replaceChildren(
          ...view.trayItems.slice(0, unlockedTotal).map((t) => t.btnEl)
        );
      } else if (unlockedTotal > prevCount) {
        for (let i = prevCount; i < unlockedTotal; i++) {
          view.trayEl.appendChild(view.trayItems[i].btnEl);
        }
        if (prevCount > 0 && view.trayEl.scrollHeight > view.trayEl.clientHeight) {
          view.trayEl.scrollTop = view.trayEl.scrollHeight;
        }
      } else if (unlockedTotal < prevCount) {
        for (let i = prevCount - 1; i >= unlockedTotal; i--) {
          view.trayItems[i].btnEl.remove();
        }
      }
      view.renderedTrayCount = unlockedTotal;

      for (let i = 0; i < unlockedTotal; i++) {
        const tb = view.trayItems[i];
        tb.btnEl.classList.toggle("is-over-cap", tb.item.req > maxSpec);
      }
    }
    syncTrayTooltip(view, budget);
  }

  const activeFilter = state.lineFilters[line.key] || "all";
  for (const fb of view.filterButtons) {
    const active = fb.dataset.filter === activeFilter;
    fb.classList.toggle("is-active", active);
    fb.setAttribute("aria-pressed", active ? "true" : "false");
  }

  const nextReq = nextUnlockItem ? nextUnlockItem.req : -1;
  const unlockedNodes = [];
  const lockedNodes = [];

  for (const iv of view.itemViews) {
    if (activeFilter !== "all" && iv.item.type !== activeFilter) continue;
    const isUnlocked = trainable && rank >= iv.item.req;
    const unlockedOverCap = isUnlocked && iv.item.req > maxSpec;
    const isNext = !isUnlocked && trainable && iv.item.req === nextReq && iv.item.req <= maxSpec;

    iv.rowEl.classList.toggle("is-unlocked", isUnlocked);
    iv.rowEl.classList.toggle("is-locked", !isUnlocked);
    iv.rowEl.classList.toggle("is-next", isNext);
    iv.rowEl.classList.toggle("is-over-cap", unlockedOverCap);

    if (unlockedOverCap) {
      iv.statusLabel.textContent = "Over Lv " + maxSpec + " cap";
    } else if (isUnlocked) {
      iv.statusLabel.textContent = "Unlocked";
    } else if (!trainable) {
      iv.statusLabel.textContent = "Lv " + (line.minCharLevel || 1);
    } else if (iv.item.req > maxSpec) {
      iv.statusLabel.textContent = "Need Lv " + iv.item.req;
    } else {
      const delta = getLineCost(line, iv.item.req, charLevel) - cost;
      iv.statusLabel.textContent =
        delta <= 0 ? "Free" : "+" + fmtInt(delta) + " " + (delta === 1 ? "pt" : "pts");
    }

    if (isUnlocked) unlockedNodes.push(iv.rowEl);
    else lockedNodes.push(iv.rowEl);
  }

  view.unlockedListEl.replaceChildren(...unlockedNodes);
  view.lockedListEl.replaceChildren(...lockedNodes);

  if (lockedNodes.length > 0) {
    view.dividerEl.textContent = trainable
      ? "Locked above Rank " + rank
      : "Requires Character Level " + (line.minCharLevel || 1);
    view.dividerEl.hidden = false;
  } else {
    view.dividerEl.hidden = true;
  }
}

// Let visitors inspect the royal weapons before spending any points.
function buildArmoryPreview() {
  const armory = state.classData.specLines.find((line) => line.key === "spirit_armory");
  const weapons = armory.items.filter((item) => item.echo);
  dom.royalWeapons.replaceChildren(...weapons.map((item) => {
    const content = el("div", { className: "detail-panel" });
    populateDetailPanel(content, item, { specLine: armory });
    return el("details", { className: "royal-weapon" },
      el("summary", null,
        createGameIcon(item),
        el("span", null,
          el("strong", { text: item.name }),
          el("span", { className: "royal-echo", text: item.echo })
        ),
        el("span", { className: "req-badge", text: "R" + item.req })
      ),
      content
    );
  }));
}

// --- Baseline Timeline (Merged Abilities + Baseline Spell Lines) ---

function buildBaselineSection() {
  state.baselineEntries = [];
  state.baselineTabs = [];

  const abilities = state.classData.baseline?.abilities || [];
  const spellLines = state.classData.baseline?.spellLines || [];

  let seq = 0;
  for (const ab of abilities) {
    const view = createUnlockRow(ab, {
      isBaseline: true,
      rowKey: "base-ab-" + seq + "-" + ab.id
    });
    state.baselineEntries.push({
      req: ab.req || 1,
      group: "abilities",
      item: ab,
      view,
      seq: seq++
    });
  }

  for (const sl of spellLines) {
    const spells = sl.spells || [];
    for (const sp of spells) {
      const arrival = Math.max(sp.req || 1, sl.minCharLevel || 1);
      const view = createUnlockRow(sp, {
        isBaseline: true,
        spellLine: sl,
        rowKey: "base-sp-" + sl.key + "-" + seq + "-" + sp.id
      });
      state.baselineEntries.push({
        req: arrival,
        group: sl.key,
        item: sp,
        view,
        seq: seq++
      });
    }
  }

  state.baselineEntries.sort((a, b) => a.req - b.req || a.seq - b.seq);

  const totalCount = state.baselineEntries.length;
  const tabDefs = [
    { key: "all", label: "All (" + totalCount + ")" },
    { key: "abilities", label: "Class Abilities (" + abilities.length + ")" },
    ...spellLines.map((sl) => ({
      key: sl.key,
      label: sl.name + " (" + (sl.spells ? sl.spells.length : 0) + ")"
    }))
  ];

  state.baselineTabs = tabDefs.map((def) => {
    const tabId = safeDomId("bf-tab", def.key);
    return el("button", {
      id: tabId,
      type: "button",
      className: "chip",
      role: "tab",
      "aria-controls": "baseline-timeline",
      dataset: { filter: def.key },
      text: def.label,
      on: { click: () => setBaselineFilter(def.key) }
    });
  });

  dom.baselineFilters.replaceChildren(...state.baselineTabs);
  dom.baselineTimeline.setAttribute("role", "tabpanel");
}

function setBaselineFilter(filterKey, focusTab = false) {
  const changed = state.baselineFilter !== filterKey;
  state.baselineFilter = filterKey;
  renderBaselineTimeline(getCharLevel(), focusTab);
  if (changed) {
    dom.baselineTimeline.scrollTop = 0;
  }
}

function renderBaselineTimeline(charLevel, focusActiveTab = false) {
  const prevScrollTop = dom.baselineTimeline.scrollTop;

  let activeTabId = "";
  for (const btn of state.baselineTabs) {
    const selected = btn.dataset.filter === state.baselineFilter;
    btn.classList.toggle("is-active", selected);
    btn.setAttribute("aria-selected", selected ? "true" : "false");
    btn.tabIndex = selected ? 0 : -1;
    if (selected) {
      activeTabId = btn.id;
      if (focusActiveTab) btn.focus();
    }
  }
  dom.baselineTimeline.setAttribute(
    "aria-labelledby",
    activeTabId ? "baseline-heading " + activeTabId : "baseline-heading"
  );

  let reachedAbilities = 0;
  let reachedSpells = 0;
  for (const entry of state.baselineEntries) {
    if (entry.req <= charLevel) {
      if (entry.group === "abilities") reachedAbilities++;
      else reachedSpells++;
    }
  }

  const jumpParts = [
    reachedAbilities + " ability " + (reachedAbilities === 1 ? "unlock" : "unlocks")
  ];
  if (reachedSpells > 0 || (state.classData.baseline?.spellLines?.length || 0) > 0) {
    jumpParts.push(reachedSpells + " " + (reachedSpells === 1 ? "spell" : "spells"));
  }
  dom.baselineJumpSummary.textContent =
    "Baseline at Lv " + charLevel + ": " + jumpParts.join(", ");

  const filtered = state.baselineEntries.filter(
    (e) => state.baselineFilter === "all" || e.group === state.baselineFilter
  );

  if (filtered.length === 0) {
    dom.baselineTimeline.replaceChildren(
      el("div", { className: "tl-empty", text: "No baseline entries in this category." })
    );
    dom.baselineTimeline.scrollTop = prevScrollTop;
    return;
  }

  const byLevel = new Map();
  for (const entry of filtered) {
    let bucket = byLevel.get(entry.req);
    if (!bucket) {
      bucket = [];
      byLevel.set(entry.req, bucket);
    }
    bucket.push(entry);
  }

  const reachedNodes = [];
  const futureNodes = [];

  for (const [lvl, bucket] of byLevel.entries()) {
    const reached = lvl <= charLevel;
    const rows = bucket.map((entry) => {
      entry.view.rowEl.classList.toggle("is-unlocked", reached);
      entry.view.rowEl.classList.toggle("is-locked", !reached);
      entry.view.statusLabel.textContent = reached ? "Reached" : "Lv " + lvl;
      return entry.view.rowEl;
    });

    const nodeEl = el(
      "div",
      { className: "tl-node" + (reached ? "" : " is-locked") },
      el("div", { className: "tl-rail" }, el("span", { className: "tl-badge", text: "Lv " + lvl })),
      el("div", { className: "tl-items" }, ...rows)
    );

    if (reached) reachedNodes.push(nodeEl);
    else futureNodes.push(nodeEl);
  }

  let cutoffText;
  if (reachedNodes.length > 0 && futureNodes.length > 0) {
    cutoffText =
      "Reached at Level " + charLevel + " (0 spec points) \u00b7 Arriving at higher levels";
  } else if (futureNodes.length === 0) {
    cutoffText = "All baseline reached by Level " + charLevel + " \u00b7 0 spec points";
  } else {
    cutoffText =
      "None reached by Level " + charLevel + " \u00b7 Arriving at higher levels";
  }

  const cutoffEl = el("div", { className: "tl-cutoff", text: cutoffText });
  dom.baselineTimeline.replaceChildren(...reachedNodes, cutoffEl, ...futureNodes);
  dom.baselineTimeline.scrollTop = prevScrollTop;
}

// --- RvR Talents (Realm Abilities) Section ---

function addRaDetailPair(dl, label, value) {
  if (value === undefined || value === null || value === "") return;
  dl.appendChild(
    el(
      "div",
      { className: "ra-detail-pair" },
      el("dt", { className: "ra-detail-k", text: label }),
      el("dd", { className: "ra-detail-v", text: String(value) })
    )
  );
}

function populateRr5Detail(rr5View) {
  const rr5 = rr5View.rr5;
  const rr5Label = fmtRealmRank(getRealmRules().rr5RealmLevel);
  const dl = el("dl", { className: "ra-detail-grid" });
  addRaDetailPair(dl, "Type", "Rank 5 Realm Ability");
  addRaDetailPair(dl, "Granted", "Free at " + rr5Label + " (0 pts)");
  if (rr5.reuse) {
    addRaDetailPair(dl, "Can Use Every", rr5.reuse);
  }

  const children = [dl];
  if (rr5.description) {
    const descEl = el("p", { className: "ra-detail-desc" });
    appendTextWithBreaks(descEl, rr5.description);
    children.push(descEl);
  }

  rr5View.detailEl.replaceChildren(...children);
  rr5View.detailEl.dataset.populated = "1";
}

function populateRaDetail(view) {
  const ab = view.ab;
  const maxLvl = getRaMaxLevel(ab);
  const totalMaxCost = getRaCost(ab, maxLvl);
  const dl = el("dl", { className: "ra-detail-grid" });

  addRaDetailPair(dl, "Type", ab.kind === "active" ? "Active Realm Ability" : "Passive Realm Ability");
  addRaDetailPair(dl, "Max Level", String(maxLvl));
  addRaDetailPair(dl, "Total to Max", fmtInt(totalMaxCost) + " " + (totalMaxCost === 1 ? "pt" : "pts"));
  if (ab.minLevel) {
    addRaDetailPair(dl, "Min Character Level", "Level " + ab.minLevel);
  }
  if (ab.requires) {
    addRaDetailPair(dl, "Requires", ab.requires.name + " Lv " + ab.requires.level);
  }

  const hasAmounts = Array.isArray(ab.amounts) && ab.amounts.length > 0;
  const hasReuse = Array.isArray(ab.reuse) && ab.reuse.length > 0;
  const unit = ab.unit || "";

  const headCells = [
    el("th", { scope: "col", text: "Lv" }),
    el("th", { scope: "col", text: "Cost" }),
    el("th", { scope: "col", text: "Total" })
  ];
  if (hasAmounts) headCells.push(el("th", { scope: "col", text: "Amount" }));
  if (hasReuse) headCells.push(el("th", { scope: "col", text: "Can Use Every" }));

  const tbody = el("tbody");
  view.tableRows = [];
  let cum = 0;

  for (let i = 0; i < maxLvl; i++) {
    const stepCost = ab.costs[i] || 0;
    cum += stepCost;
    const cells = [
      el("td", { text: String(i + 1) }),
      el("td", { text: fmtInt(stepCost) + (stepCost === 1 ? " pt" : " pts") }),
      el("td", { text: fmtInt(cum) + (cum === 1 ? " pt" : " pts") })
    ];
    if (hasAmounts) {
      const amt = ab.amounts[i] !== undefined ? String(ab.amounts[i]) + unit : "\u2014";
      cells.push(el("td", { text: amt }));
    }
    if (hasReuse) {
      const reu = ab.reuse[i] !== undefined ? String(ab.reuse[i]) : "\u2014";
      cells.push(el("td", { text: reu }));
    }
    const tr = el("tr", null, ...cells);
    view.tableRows.push(tr);
    tbody.appendChild(tr);
  }

  const tableWrap = el(
    "div",
    { className: "ra-table-wrap" },
    el("table", { className: "ra-level-table" }, el("thead", null, el("tr", null, ...headCells)), tbody)
  );

  const children = [dl, tableWrap];
  if (ab.description) {
    const descEl = el("p", { className: "ra-detail-desc" });
    appendTextWithBreaks(descEl, ab.description);
    children.push(descEl);
  }

  view.detailEl.replaceChildren(...children);
  view.detailEl.dataset.populated = "1";
  syncRaDetailHighlight(view, getRaLevel(ab));
}

function syncRaDetailHighlight(view, currentLvl) {
  if (!view.tableRows || view.tableRows.length === 0) return;
  for (let i = 0; i < view.tableRows.length; i++) {
    view.tableRows[i].classList.toggle("is-current-level", i + 1 === currentLvl);
  }
}

function syncRr5Expansion() {
  const rv = state.rr5View;
  if (!rv) return;
  const open = state.openRaItems.has(rv.openKey);
  if (open && !rv.detailEl.dataset.populated) {
    populateRr5Detail(rv);
  }
  rv.rowEl.classList.toggle("is-open", open);
  rv.detailBtn.setAttribute("aria-expanded", open ? "true" : "false");
  rv.detailEl.hidden = !open;
}

function syncRaRowExpansion(abKey) {
  const view = state.raViews.get(abKey);
  if (!view) return;
  const open = state.openRaItems.has(abKey);
  if (open && !view.detailEl.dataset.populated) {
    populateRaDetail(view);
  }
  view.rowEl.classList.toggle("is-open", open);
  view.detailBtn.setAttribute("aria-expanded", open ? "true" : "false");
  view.detailEl.hidden = !open;
  if (open) {
    syncRaDetailHighlight(view, getRaLevel(view.ab));
  }
}

function updateRaExpandAllButton() {
  const visibleViews = [];
  if (state.rr5View) visibleViews.push(state.rr5View.openKey);
  for (const [key, view] of state.raViews.entries()) {
    if (!view.rowEl.hidden) visibleViews.push(key);
  }
  dom.raExpandToggleBtn.hidden = visibleViews.length === 0;
  const allOpen =
    visibleViews.length > 0 && visibleViews.every((k) => state.openRaItems.has(k));
  dom.raExpandToggleBtn.textContent = allOpen ? "Collapse all" : "Expand all";
}

function toggleAllRaDetails() {
  const keys = [];
  if (state.rr5View) keys.push(state.rr5View.openKey);
  for (const [key, view] of state.raViews.entries()) {
    if (!view.rowEl.hidden) keys.push(key);
  }
  if (keys.length === 0) return;
  const allOpen = keys.every((k) => state.openRaItems.has(k));
  for (const k of keys) {
    if (allOpen) state.openRaItems.delete(k);
    else state.openRaItems.add(k);
  }
  syncRr5Expansion();
  for (const key of state.raViews.keys()) {
    syncRaRowExpansion(key);
  }
  updateRaExpandAllButton();
}

function describeRaEffect(ab, level) {
  const maxLvl = getRaMaxLevel(ab);
  const hasAmounts = Array.isArray(ab.amounts) && ab.amounts.length > 0;
  const hasReuse = Array.isArray(ab.reuse) && ab.reuse.length > 0;
  const unit = ab.unit || "";

  if (level > 0) {
    const parts = [];
    if (hasAmounts && ab.amounts[level - 1] !== undefined) {
      let s = "Amount: " + ab.amounts[level - 1] + unit;
      if (level < maxLvl && ab.amounts[level] !== undefined) {
        s += " \u00b7 Next: " + ab.amounts[level] + unit;
      }
      parts.push(s);
    }
    if (hasReuse && ab.reuse[level - 1] !== undefined) {
      let s = "Can use every: " + ab.reuse[level - 1];
      if (
        level < maxLvl &&
        ab.reuse[level] !== undefined &&
        ab.reuse[level] !== ab.reuse[level - 1]
      ) {
        s += " \u00b7 Next: " + ab.reuse[level];
      }
      parts.push(s);
    }
    return parts.join(" \u00b7 ");
  }

  const parts = [];
  if (hasAmounts && ab.amounts[0] !== undefined) {
    parts.push("Lv 1 Amount: " + ab.amounts[0] + unit);
  }
  if (hasReuse && ab.reuse[0] !== undefined) {
    parts.push("Lv 1 Reuse: " + ab.reuse[0]);
  }
  return parts.join(" \u00b7 ");
}

function buildRr5Row(rr5) {
  if (!rr5) {
    dom.raRr5Slot.replaceChildren();
    dom.raRr5Slot.hidden = true;
    state.rr5View = null;
    return;
  }

  const openKey = "rr5:" + rr5.key;
  const detailId = safeDomId("ra-rr5-detail", rr5.key);
  const rr5Label = fmtRealmRank(getRealmRules().rr5RealmLevel);

  const statusChip = el("span", {
    className: "chip ra-rr5-status",
    text: "Granted free at " + rr5Label
  });

  const metaParts = ["Granted free at " + rr5Label + " (0 realm skill points)"];
  if (rr5.reuse) {
    metaParts.push("Can use every: " + rr5.reuse);
  }
  const metaEl = el("div", { className: "ra-rr5-meta", text: metaParts.join(" \u00b7 ") });

  const detailEl = el("div", {
    id: detailId,
    className: "ra-detail",
    hidden: true
  });

  const detailBtn = el(
    "button",
    {
      type: "button",
      className: "ra-detail-btn",
      "aria-expanded": "false",
      "aria-controls": detailId,
      "aria-label": rr5.name + " details",
      on: {
        click: () => {
          if (state.openRaItems.has(openKey)) state.openRaItems.delete(openKey);
          else state.openRaItems.add(openKey);
          syncRr5Expansion();
          updateRaExpandAllButton();
        }
      }
    },
    el("span", { text: "Details" }),
    el("span", { className: "ra-chev", "aria-hidden": "true", text: "\u25be" })
  );

  const rowEl = el(
    "article",
    {
      id: "ra-rr5-row",
      className: "ra-rr5-row is-locked",
      dataset: { raKey: rr5.key }
    },
    el(
      "div",
      { className: "ra-rr5-head" },
      createGameIcon(rr5, false),
      el(
        "div",
        { className: "ra-rr5-main" },
        el(
          "div",
          { className: "ra-rr5-title-row" },
          el("h3", { className: "ra-rr5-name", text: rr5.name }),
          el("span", { className: "chip chip-gold", text: "Rank 5 Ability" }),
          statusChip
        ),
        metaEl
      ),
      detailBtn
    ),
    detailEl
  );

  state.rr5View = {
    rr5,
    openKey,
    rowEl,
    statusChip,
    detailBtn,
    detailEl
  };

  dom.raRr5Slot.replaceChildren(rowEl);
  dom.raRr5Slot.hidden = false;
}

function buildRealmSection() {
  state.raViews.clear();
  state.raByKey.clear();
  state.raFilterButtons = [];
  state.raEmptyEl = null;
  state.rr5View = null;

  const realmData = state.classData?.rvr;
  if (!realmData || !Array.isArray(realmData.abilities)) {
    dom.realmSection.hidden = true;
    dom.realmJump.hidden = true;
    dom.raMhPts.hidden = true;
    dom.raMhFitBtn.hidden = true;
    return;
  }

  dom.realmSection.hidden = false;
  dom.realmJump.hidden = false;

  const abilities = realmData.abilities;
  let activeCount = 0;
  let passiveCount = 0;

  for (const ab of abilities) {
    state.raByKey.set(ab.key, ab);
    if (ab.kind === "active") activeCount++;
    else passiveCount++;
  }

  buildRr5Row(realmData.rr5 || null);

  const filterDefs = [
    { key: "all", label: "All (" + abilities.length + ")" },
    { key: "active", label: "Actives (" + activeCount + ")" },
    { key: "passive", label: "Passives (" + passiveCount + ")" },
    { key: "trained", label: "Trained (0)" }
  ];

  state.raFilterButtons = filterDefs.map((d) =>
    el("button", {
      type: "button",
      className: "chip ra-filter-btn",
      dataset: { raFilter: d.key },
      text: d.label,
      on: {
        click: () => {
          state.raFilter = d.key;
          updateRealmSectionUI(computeRealmBudget());
        }
      }
    })
  );
  dom.raFilters.replaceChildren(...state.raFilterButtons);

  const fragment = document.createDocumentFragment();

  for (const ab of abilities) {
    const maxLvl = getRaMaxLevel(ab);
    const detailId = safeDomId("ra-detail", ab.key);

    const kindChip = el("span", {
      className:
        "chip ra-kind-chip " + (ab.kind === "active" ? "ra-kind-active" : "ra-kind-passive"),
      text: RA_KIND_LABELS[ab.kind] || "Passive"
    });

    const minLvlChip = ab.minLevel
      ? el("span", {
          className: "chip ra-req-chip",
          text: "Lv " + ab.minLevel + "+"
        })
      : null;

    const prereqChip = ab.requires
      ? el("span", {
          className: "chip ra-req-chip",
          text: "Requires " + ab.requires.name + " " + ab.requires.level
        })
      : null;

    const depKeepChip = el("span", {
      className: "chip chip-gold ra-keep-chip",
      hidden: true
    });

    const spentEl = el("span", { className: "ra-spent", text: "0 pts" });
    const effectEl = el("div", { className: "ra-effect" });

    const decBtn = el("button", {
      type: "button",
      className: "ra-step-btn ra-dec-btn",
      "aria-label": "Lower " + ab.name + " level",
      text: "\u2212",
      on: { click: (e) => stepRaLevel(ab, -1, e.shiftKey) }
    });

    const inputEl = el("input", {
      type: "number",
      className: "ra-input",
      inputmode: "numeric",
      min: "0",
      max: String(maxLvl),
      value: "0",
      "aria-label": ab.name + " level",
      on: {
        keydown: (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitRaInput(ab, inputEl);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            stepRaLevel(ab, 1, e.shiftKey);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            stepRaLevel(ab, -1, e.shiftKey);
          }
        },
        change: () => commitRaInput(ab, inputEl),
        blur: () => commitRaInput(ab, inputEl)
      }
    });

    const maxOfEl = el("span", {
      className: "ra-max-of",
      "aria-hidden": "true",
      text: "/ " + maxLvl
    });

    const incBtn = el("button", {
      type: "button",
      className: "ra-step-btn ra-inc-btn",
      "aria-label": "Raise " + ab.name + " level",
      text: "+",
      on: { click: (e) => stepRaLevel(ab, 1, e.shiftKey) }
    });

    const nextCostEl = el("span", { className: "ra-next-cost" });

    const detailBtn = el(
      "button",
      {
        type: "button",
        className: "ra-detail-btn",
        "aria-expanded": "false",
        "aria-controls": detailId,
        "aria-label": ab.name + " details: per-level table and description",
        on: {
          click: () => {
            if (state.openRaItems.has(ab.key)) state.openRaItems.delete(ab.key);
            else state.openRaItems.add(ab.key);
            syncRaRowExpansion(ab.key);
            updateRaExpandAllButton();
          }
        }
      },
      el("span", { text: "Details" }),
      el("span", { className: "ra-chev", "aria-hidden": "true", text: "\u25be" })
    );

    const detailEl = el("div", {
      id: detailId,
      className: "ra-detail",
      hidden: true
    });

    const badgesWrap = el("div", { className: "ra-badges" }, minLvlChip, prereqChip, depKeepChip);

    const rowEl = el(
      "article",
      {
        className: "ra-row is-kind-" + (ab.kind === "active" ? "active" : "passive"),
        dataset: { raKey: ab.key, raKind: ab.kind }
      },
      el(
        "div",
        { className: "ra-head" },
        el(
          "div",
          { className: "ra-top-row" },
          createGameIcon(ab, false),
          el(
            "div",
            { className: "ra-title-wrap" },
            el(
              "div",
              { className: "ra-name-line" },
              el("h3", { className: "ra-name", text: ab.name }),
              kindChip
            ),
            effectEl,
            badgesWrap
          ),
          spentEl
        ),
        el(
          "div",
          { className: "ra-controls-row" },
          el("div", { className: "ra-stepper" }, decBtn, inputEl, maxOfEl, incBtn),
          nextCostEl,
          detailBtn
        )
      ),
      detailEl
    );

    state.raViews.set(ab.key, {
      ab,
      rowEl,
      minLvlChip,
      prereqChip,
      depKeepChip,
      badgesWrap,
      spentEl,
      effectEl,
      decBtn,
      inputEl,
      incBtn,
      nextCostEl,
      detailBtn,
      detailEl,
      tableRows: []
    });

    fragment.appendChild(rowEl);
  }

  state.raEmptyEl = el("div", {
    className: "ra-empty",
    text: "No realm abilities trained yet. Switch to All to spend realm skill points.",
    hidden: true
  });
  fragment.appendChild(state.raEmptyEl);

  dom.raList.replaceChildren(fragment);
}

function stepRaLevel(ab, delta, jumpFive = false) {
  const rBudget = computeRealmBudget();
  const current = getRaLevel(ab);
  const stepAmt = jumpFive ? 5 : 1;

  if (delta < 0) {
    if (current <= 0) return;
    const { minKeepLevel, dependents } = getRaMinKeepInfo(ab);
    if (current <= minKeepLevel) {
      showNotice(
        "Cannot lower " +
          ab.name +
          " below Level " +
          minKeepLevel +
          " while " +
          dependents.join(", ") +
          " is trained.",
        { warn: true }
      );
      return;
    }
    const next = Math.max(minKeepLevel, current - stepAmt);
    state.realmAbilities[ab.key] = next;
    const view = state.raViews.get(ab.key);
    if (view) view.inputEl.value = String(next);
    if (current - stepAmt < minKeepLevel && minKeepLevel > 0) {
      showNotice(
        ab.name +
          " kept at Level " +
          minKeepLevel +
          " (required by " +
          dependents.join(", ") +
          ")."
      );
    } else {
      clearNotice();
    }
    updateWorkspaceUI();
    syncUrlHash();
    return;
  }

  const gate = getRaGateState(ab, rBudget.charLevel);
  if (!gate.canTrain || rBudget.isOver) return;
  const maxAff = getMaxAffordableRaLevel(ab, rBudget);
  const next = Math.min(maxAff, current + stepAmt);
  if (next === current) return;
  state.realmAbilities[ab.key] = next;
  const view = state.raViews.get(ab.key);
  if (view) view.inputEl.value = String(next);
  clearNotice();
  updateWorkspaceUI();
  syncUrlHash();
}

function commitRaInput(ab, inputEl) {
  const rBudget = computeRealmBudget();
  const current = getRaLevel(ab);
  const maxLvl = getRaMaxLevel(ab);
  const gate = getRaGateState(ab, rBudget.charLevel);

  if (current === 0 && !gate.canTrain) {
    inputEl.value = "0";
    return;
  }

  const raw = inputEl.value.trim();
  if (raw === "") {
    inputEl.value = String(current);
    return;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    inputEl.value = String(current);
    return;
  }

  const desired = Math.trunc(parsed);
  const { minKeepLevel, dependents } = getRaMinKeepInfo(ab);

  if (desired <= current) {
    // Review round 11 (Astra): this branch only ever lowers. In a build that lacks a prerequisite
    // (a hand-made link), the level another ability needs can be above the current level; the floor
    // is then the current level, so leaving the box unchanged, or typing a lower number, never buys levels.
    const floor = Math.min(current, minKeepLevel);
    const clamped = Math.max(floor, Math.min(current, Math.max(0, desired)));
    inputEl.value = String(clamped);
    if (clamped !== current) {
      state.realmAbilities[ab.key] = clamped;
      updateWorkspaceUI();
      syncUrlHash();
    }
    if (desired < floor && floor > 0) {
      showNotice(
        "Cannot lower " +
          ab.name +
          " below Level " +
          minKeepLevel +
          " while " +
          dependents.join(", ") +
          " is trained.",
        { warn: true }
      );
    } else if (clamped !== current) {
      clearNotice();
    }
    return;
  }

  if (!gate.canTrain || rBudget.isOver) {
    inputEl.value = String(current);
    if (!gate.meetsMinLevel) {
      showNotice(ab.name + " requires Character Level " + gate.minCharLvl + ".", { warn: true });
    } else if (!gate.meetsRequires && gate.req) {
      showNotice(
        ab.name + " requires " + gate.req.name + " Level " + gate.req.level + ".",
        { warn: true }
      );
    } else if (rBudget.isOver) {
      showNotice("Fit or lower over-budget RvR talents before raising abilities.", { warn: true });
    }
    return;
  }

  const maxAff = getMaxAffordableRaLevel(ab, rBudget);
  const clamped = Math.max(current, Math.min(maxAff, desired));
  inputEl.value = String(clamped);

  if (clamped !== current) {
    state.realmAbilities[ab.key] = clamped;
    updateWorkspaceUI();
    syncUrlHash();
  }

  if (desired > clamped) {
    const reason =
      clamped >= maxLvl
        ? "Level " + maxLvl + " maximum"
        : "maximum affordable with remaining realm skill points";
    showNotice(ab.name + " clamped to Level " + clamped + " (" + reason + ").");
  } else if (clamped !== current) {
    clearNotice();
  }
}

function updateSingleRaRow(ab, rBudget) {
  const view = state.raViews.get(ab.key);
  if (!view) return;

  const maxLvl = getRaMaxLevel(ab);
  const lvl = getRaLevel(ab);
  const cost = getRaCost(ab, lvl);
  const gate = getRaGateState(ab, rBudget.charLevel);
  const { minKeepLevel, dependents } = getRaMinKeepInfo(ab);
  const rowInvalid = lvl > 0 && !gate.canTrain;
  const maxAff = getMaxAffordableRaLevel(ab, rBudget);

  const matchesFilter =
    state.raFilter === "all" ||
    (state.raFilter === "trained" ? lvl > 0 : ab.kind === state.raFilter);
  view.rowEl.hidden = !matchesFilter;

  view.rowEl.classList.toggle("is-trained", lvl > 0);
  view.rowEl.classList.toggle("is-unavailable", lvl === 0 && !gate.canTrain);
  view.rowEl.classList.toggle("is-over", rowInvalid);

  view.spentEl.textContent = fmtInt(cost) + " " + (cost === 1 ? "pt" : "pts");

  const effectStr = describeRaEffect(ab, lvl);
  view.effectEl.textContent = effectStr;
  view.effectEl.hidden = !effectStr;

  let anyBadgeVisible = false;
  if (view.minLvlChip) {
    anyBadgeVisible = true;
    const bad = lvl > 0 && !gate.meetsMinLevel;
    view.minLvlChip.className =
      "chip ra-req-chip " + (bad ? "chip-warn" : gate.meetsMinLevel ? "chip-muted" : "ra-chip-locked");
    view.minLvlChip.textContent = gate.meetsMinLevel
      ? "Min Lv " + gate.minCharLvl
      : "Requires Lv " + gate.minCharLvl;
  }

  if (view.prereqChip && gate.req) {
    anyBadgeVisible = true;
    const bad = lvl > 0 && !gate.meetsRequires;
    view.prereqChip.className =
      "chip ra-req-chip " +
      (bad ? "chip-warn" : gate.meetsRequires ? "chip-gold" : "ra-chip-locked");
    view.prereqChip.textContent = gate.meetsRequires
      ? gate.req.name + " " + gate.req.level + " met"
      : "Requires " + gate.req.name + " " + gate.req.level;
  }

  if (minKeepLevel > 0) {
    anyBadgeVisible = true;
    view.depKeepChip.textContent =
      "Needed by " + dependents.join(", ") + " (Lv " + minKeepLevel + "+)";
    view.depKeepChip.hidden = false;
  } else {
    view.depKeepChip.hidden = true;
  }
  view.badgesWrap.hidden = !anyBadgeVisible;

  const depLockedAtFloor = lvl > 0 && lvl <= minKeepLevel;
  view.decBtn.disabled = lvl <= 0;
  view.decBtn.classList.toggle("is-dep-locked", depLockedAtFloor);
  if (depLockedAtFloor) {
    view.decBtn.setAttribute("aria-disabled", "true");
    view.decBtn.title = "Required by " + dependents.join(", ") + " (Level " + minKeepLevel + ")";
  } else {
    view.decBtn.removeAttribute("aria-disabled");
    view.decBtn.removeAttribute("title");
  }

  const inputDisabled = lvl === 0 && !gate.canTrain;
  view.inputEl.disabled = inputDisabled;
  view.inputEl.max = String(maxLvl);
  if (document.activeElement !== view.inputEl) {
    view.inputEl.value = String(lvl);
  }

  view.incBtn.disabled = !gate.canTrain || rBudget.isOver || lvl >= maxAff;

  if (!gate.meetsMinLevel) {
    view.nextCostEl.textContent =
      lvl > 0
        ? "Requires Character Level " + gate.minCharLvl
        : "Trainable at Level " + gate.minCharLvl;
  } else if (!gate.meetsRequires && gate.req) {
    view.nextCostEl.textContent = "Requires " + gate.req.name + " " + gate.req.level;
  } else if (lvl >= maxLvl) {
    view.nextCostEl.textContent = "Max level (" + maxLvl + " / " + maxLvl + ")";
  } else {
    const nextCost = getRaNextCost(ab, lvl);
    if (rBudget.isOver) {
      view.nextCostEl.textContent =
        "Next: " + fmtInt(nextCost) + " " + (nextCost === 1 ? "pt" : "pts") + " (over budget)";
    } else if (nextCost > rBudget.left) {
      view.nextCostEl.textContent =
        "Need " +
        fmtInt(nextCost) +
        " " +
        (nextCost === 1 ? "pt" : "pts") +
        " (" +
        fmtInt(Math.max(0, rBudget.left)) +
        " left)";
    } else {
      view.nextCostEl.textContent =
        "Next: " + fmtInt(nextCost) + " " + (nextCost === 1 ? "pt" : "pts");
    }
  }

  syncRaRowExpansion(ab.key);
}

function updateRealmSectionUI(rBudget = computeRealmBudget()) {
  if (!state.classData || !state.classData.rvr) return;

  updateRealmRankControlsUI();

  dom.realmPtsAvail.textContent = fmtInt(rBudget.available);
  dom.realmPtsSpent.textContent = fmtInt(rBudget.spent);
  dom.realmPtsLeft.textContent = fmtSignedInt(rBudget.left);

  const pct = rBudget.isOver
    ? 100
    : rBudget.available > 0
      ? Math.min(100, Math.max(0, (rBudget.spent / rBudget.available) * 100))
      : rBudget.spent > 0
        ? 100
        : 0;
  dom.realmPtsMeterFill.style.width = pct.toFixed(1) + "%";

  dom.realmPointsBar.classList.toggle("is-over", rBudget.isOver);
  dom.realmFitBtn.hidden = !rBudget.isOver;
  if (rBudget.anyInvalidGate && rBudget.left >= 0) {
    dom.realmFitBtn.textContent = "Fit to Lv " + rBudget.charLevel;
  } else if (rBudget.activelyCapped) {
    dom.realmFitBtn.textContent =
      "Fit to Lv " + rBudget.charLevel + " (" + fmtInt(rBudget.available) + " pts)";
  } else {
    dom.realmFitBtn.textContent = "Fit to " + rBudget.rlText;
  }

  if (rBudget.levelLimited) {
    dom.realmLevelLimitNote.classList.toggle("is-clamping", rBudget.activelyCapped);
    if (rBudget.activelyCapped) {
      dom.realmLevelLimitNote.textContent =
        "Character Level " +
        rBudget.charLevel +
        " limits realm skill points to " +
        fmtInt(rBudget.levelCapPts) +
        " of " +
        fmtInt(rBudget.rl) +
        " (" +
        rBudget.rlText +
        "). Full realm points unlock at Level " +
        rBudget.rules.fullPointsFromLevel +
        ".";
    } else {
      dom.realmLevelLimitNote.textContent =
        "Below Level " +
        rBudget.rules.fullPointsFromLevel +
        ", Character Level " +
        rBudget.charLevel +
        " limits realm skill points to at most " +
        fmtInt(rBudget.levelCapPts) +
        " (full points from Level " +
        rBudget.rules.fullPointsFromLevel +
        ").";
    }
    dom.realmLevelLimitNote.hidden = false;
  } else {
    dom.realmLevelLimitNote.hidden = true;
    dom.realmLevelLimitNote.classList.remove("is-clamping");
  }

  dom.realmSub.textContent =
    "Realm Abilities \u2014 spend realm skill points earned from realm rank (" +
    rBudget.rlText +
    ")";

  if (state.rr5View) {
    const rr5Lit = rBudget.rl >= rBudget.rules.rr5RealmLevel;
    const rr5Label = fmtRealmRank(rBudget.rules.rr5RealmLevel);
    state.rr5View.rowEl.classList.toggle("is-unlocked", rr5Lit);
    state.rr5View.rowEl.classList.toggle("is-locked", !rr5Lit);
    state.rr5View.statusChip.className =
      "chip ra-rr5-status " + (rr5Lit ? "chip-gold" : "chip-muted");
    state.rr5View.statusChip.textContent = rr5Lit
      ? "Unlocked \u00b7 Granted free at " + rr5Label
      : "Granted free at " + rr5Label;
    syncRr5Expansion();
  }

  for (const btn of state.raFilterButtons) {
    if (btn.dataset.raFilter === "trained") {
      btn.textContent = "Trained (" + rBudget.trainedCount + ")";
    }
    const active = btn.dataset.raFilter === state.raFilter;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  }

  const abilities = state.classData.rvr.abilities || [];
  let visibleRows = 0;
  const trainedRa = [];

  for (const ab of abilities) {
    const lvl = getRaLevel(ab);
    if (lvl > 0) trainedRa.push({ ab, level: lvl });
    updateSingleRaRow(ab, rBudget);
    const v = state.raViews.get(ab.key);
    if (v && !v.rowEl.hidden) visibleRows++;
  }

  if (state.raEmptyEl) {
    state.raEmptyEl.hidden = visibleRows > 0;
  }
  updateRaExpandAllButton();

  const rr5Lit =
    Boolean(state.classData.rvr.rr5) && rBudget.rl >= rBudget.rules.rr5RealmLevel;
  const rr5Suffix = rr5Lit ? " + " + state.classData.rvr.rr5.name + " (RR5)" : "";

  if (trainedRa.length === 0) {
    dom.realmSummary.textContent =
      state.classData.name +
      " " +
      rBudget.rlText +
      ": No realm skill points spent (" +
      fmtInt(rBudget.available) +
      " available)" +
      rr5Suffix;
  } else {
    dom.realmSummary.textContent =
      state.classData.name +
      " " +
      rBudget.rlText +
      ": " +
      trainedRa.map((t) => t.ab.name + " " + t.level).join(", ") +
      rr5Suffix;
  }

  dom.realmJumpChip.className = "chip " + (rBudget.isOver ? "chip-warn" : "chip-gold");
  dom.realmJumpChip.textContent =
    rBudget.rlText + " \u00b7 " + fmtInt(rBudget.spent) + " / " + fmtInt(rBudget.available) + " Pts";

  if (trainedRa.length > 0) {
    dom.realmJumpSummary.textContent =
      "RvR Talents: " + trainedRa.map((t) => t.ab.name + " " + t.level).join(", ");
  } else {
    const rr5Name = state.classData.rvr.rr5 ? state.classData.rvr.rr5.name : "";
    dom.realmJumpSummary.textContent =
      "RvR Talents: " +
      abilities.length +
      " Realm Abilities" +
      (rr5Name ? " \u00b7 Rank 5: " + rr5Name : "");
  }

  const showMobileRa = rBudget.rl > 0 || rBudget.spent > 0 || rBudget.isOver;
  dom.raMhPts.hidden = !showMobileRa;
  if (showMobileRa) {
    dom.raMhPts.classList.toggle("is-over", rBudget.isOver);
    dom.raMhPts.textContent =
      "RvR: " + fmtSignedInt(rBudget.left) + " / " + fmtInt(rBudget.available);
  }
  dom.raMhFitBtn.hidden = !rBudget.isOver;
}

// --- Full Workspace Update ---

function updateWorkspaceUI() {
  if (!state.classData) return;
  const budget = computeBudget();
  const rBudget = computeRealmBudget();
  const { step, charLevel, maxSpec, available, spent, left, isOver } = budget;
  const lvlStr = fmtLevel(step.level);

  dom.ptsAvail.textContent = fmtInt(available);
  dom.ptsSpent.textContent = fmtInt(spent);
  dom.ptsLeft.textContent = fmtSignedInt(left);

  const pct = isOver
    ? 100
    : available > 0
      ? Math.min(100, Math.max(0, (spent / available) * 100))
      : spent > 0
        ? 100
        : 0;
  dom.ptsMeterFill.style.width = pct.toFixed(1) + "%";

  dom.pointsBar.classList.toggle("is-over", isOver);
  dom.mobileHud.classList.toggle("is-over", isOver || rBudget.isOver);

  dom.fitBtn.hidden = !isOver;
  dom.fitBtn.textContent = "Fit to Lv " + lvlStr;
  dom.mhFitBtn.hidden = !isOver;

  dom.mhLvl.textContent = "Lv " + lvlStr;
  dom.mhPts.textContent = "Left: " + fmtSignedInt(left) + " / " + fmtInt(available);
  // Review round 11 (Carbon): the phone bar's frame turns red for either build; each readout only for its own.
  dom.mhPts.classList.toggle("is-over", isOver);

  const revealed = state.classData.specLines.length;
  const pending = state.classData.lockedLines?.length || 0;
  dom.specSub.textContent = pending
    ? revealed + " of " + (revealed + pending) + " specializations revealed · Rank " + maxSpec + " cap"
    : "Spend specialization points up to Rank " + maxSpec + " (Level " + lvlStr + ")";

  const trained = [];
  state.classData.specLines.forEach((line, index) => {
    const init = line.initialRank || 1;
    const rank = getEffectiveRank(line, charLevel);
    if (rank > init) trained.push({ line, rank, index });
  });
  trained.sort((a, b) => b.rank - a.rank || a.index - b.index);

  let specSummaryText;
  if (trained.length === 0) {
    specSummaryText =
      state.classData.name +
      " " +
      lvlStr +
      ": No points spent (" +
      fmtInt(available) +
      " available)";
  } else {
    specSummaryText =
      state.classData.name +
      " " +
      lvlStr +
      ": " +
      trained.map((t) => t.rank + " " + t.line.name).join(", ");
  }

  const trainedRa = [];
  for (const ab of state.classData.rvr?.abilities || []) {
    const lvl = getRaLevel(ab);
    if (lvl > 0) trainedRa.push({ ab, level: lvl });
  }

  if (state.classData.rvr && (rBudget.rl > 0 || trainedRa.length > 0)) {
    const raPart =
      trainedRa.length > 0
        ? rBudget.rlText + ": " + trainedRa.map((t) => t.ab.name + " " + t.level).join(", ")
        : rBudget.rlText + ": No RvR talents (" + fmtInt(rBudget.available) + " available)";
    dom.buildSummary.textContent = specSummaryText + " \u00b7 " + raPart;
  } else {
    dom.buildSummary.textContent = specSummaryText;
  }

  for (const line of state.classData.specLines) {
    updateSingleSpecCard(line, budget);
  }
  updateExpandAllButton();
  if (!dom.baselinePanel.hidden) renderBaselineTimeline(charLevel, false);
  updateRealmSectionUI(rBudget);
}

// --- Class Selection, Fetching & Mounting ---

function applyBuildEntriesToState(classData, routeOpts = {}) {
  const specs = Object.create(null);
  const lineByKey = new Map();
  for (const line of classData.specLines) {
    specs[line.key] = line.initialRank || 1;
    lineByKey.set(line.key, line);
  }

  const realmAbilities = Object.create(null);
  const raMap = new Map();
  for (const ab of classData.rvr?.abilities || []) {
    realmAbilities[ab.key] = 0;
    raMap.set(ab.key, ab);
  }

  const notes = [];
  if (routeOpts.levelNote) notes.push(routeOpts.levelNote);
  if (routeOpts.rrNote) notes.push(routeOpts.rrNote);

  const skipped = [];
  let clampedAny = false;
  const maxRank = getMaxCostRank();

  if (Array.isArray(routeOpts.specEntries)) {
    for (const entry of routeOpts.specEntries) {
      const line = lineByKey.get(entry.key);
      if (!line) {
        skipped.push(entry.key);
        continue;
      }
      const init = line.initialRank || 1;
      let r = entry.rank;
      if (r < init) {
        r = init;
        clampedAny = true;
      } else if (r > maxRank) {
        r = maxRank;
        clampedAny = true;
      }
      specs[line.key] = r;
    }
  }

  if (skipped.length > 0) {
    notes.push("Unknown line skipped: " + skipped.join(", "));
  }
  if (clampedAny || routeOpts.malformedSpec) {
    notes.push("Invalid spec values adjusted to server bounds");
  }

  const raSkipped = [];
  let raClamped = false;

  if (Array.isArray(routeOpts.raEntries)) {
    for (const entry of routeOpts.raEntries) {
      const ab = raMap.get(entry.key);
      if (!ab) {
        raSkipped.push(entry.key);
        continue;
      }
      const maxLvl = getRaMaxLevel(ab);
      let lvl = entry.level;
      if (lvl < 0) {
        lvl = 0;
        raClamped = true;
      } else if (lvl > maxLvl) {
        lvl = maxLvl;
        raClamped = true;
      }
      realmAbilities[ab.key] = lvl;
    }
  }

  if (raSkipped.length > 0) {
    notes.push("Unknown realm ability skipped: " + raSkipped.join(", "));
  }
  if (raClamped || routeOpts.malformedRa) {
    notes.push("Invalid realm ability values adjusted to server bounds");
  }

  state.specs = specs;
  state.realmAbilities = realmAbilities;

  if (notes.length > 0) {
    showNotice(notes.join(" \u00b7 ") + ".", { warn: true });
  } else {
    clearNotice();
  }
}

function mountClassData(classData, routeOpts = {}) {
  const isSameClass = Boolean(state.classData && state.classData.id === classData.id);
  state.classId = classData.id;
  state.classData = classData;

  if (classData.realm && typeof classData.realm === "string" && state.realm !== classData.realm) {
    state.realm = classData.realm;
    updateRealmTabsUI(false);
    populateClassSelect();
  } else {
    const clsMeta = state.classById.get(classData.id);
    if (clsMeta && clsMeta.realm && state.realm !== clsMeta.realm) {
      state.realm = clsMeta.realm;
      updateRealmTabsUI(false);
      populateClassSelect();
    } else {
      dom.classSelect.value = classData.id;
    }
  }
  updateClassMetaBadge(state.classById.get(classData.id) || classData);

  if (!isSameClass) {
    state.openLines.clear();
    state.openItems.clear();
    state.openRaItems.clear();
    state.lineFilters = Object.create(null);
    state.baselineFilter = "all";
    state.raFilter = "all";
    buildSpecCards();
    const isPreview = Boolean(state.classById.get(classData.id)?.preview);
    dom.baselinePanel.hidden = isPreview;
    dom.baselineJump.hidden = isPreview;
    dom.armoryPreview.hidden = !isPreview;
    updateDataNote(isPreview);
    if (isPreview) buildArmoryPreview();
    else buildBaselineSection();
    buildRealmSection();
  }

  applyBuildEntriesToState(classData, routeOpts);

  hideStateBox();
  dom.roster.hidden = true;
  dom.workspace.hidden = false;

  updateWorkspaceUI();
  if (!isSameClass) {
    dom.baselineTimeline.scrollTop = 0;
  }
  syncUrlHash();
}

async function selectClass(classId, routeOpts = {}) {
  if (!CLASS_ID_RE.test(classId) || !state.classById.has(classId)) {
    openRosterForRealm(state.realm, { clearUrl: true });
    showNotice("Class not found on server. Choose a class below.", { warn: true });
    return;
  }

  if (state.abortCtrl) {
    state.abortCtrl.abort();
    state.abortCtrl = null;
  }

  const clsMeta = state.classById.get(classId);
  if (clsMeta.realm !== state.realm) {
    state.realm = clsMeta.realm;
    updateRealmTabsUI(false);
    populateClassSelect();
  }
  dom.classSelect.value = classId;
  updateClassMetaBadge(clsMeta);

  if (state.classCache.has(classId)) {
    mountClassData(state.classCache.get(classId), routeOpts);
    return;
  }

  dom.roster.hidden = true;
  dom.workspace.hidden = true;
  showLoadingState("Loading " + clsMeta.name + "\u2026");

  const ctrl = new AbortController();
  state.abortCtrl = ctrl;

  try {
    const prefix = clsMeta.preview ? "/trainer/reveals/" : CLASS_URL_PREFIX;
    const res = await fetch(prefix + classId + ".json", { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (!data || !Array.isArray(data.specLines) || !Array.isArray(data.pointsAtStep)) {
      throw new Error("Invalid class payload");
    }
    state.classCache.set(classId, data);
    if (state.abortCtrl !== ctrl) return;
    state.abortCtrl = null;
    mountClassData(data, routeOpts);
  } catch (err) {
    if (err && err.name === "AbortError") return;
    if (state.abortCtrl === ctrl) state.abortCtrl = null;
    showErrorState(
      "Could not load " + clsMeta.name + " data from the server. Check your connection and try again.",
      () => selectClass(classId, routeOpts),
      () => openRosterForRealm(state.realm, { clearUrl: true })
    );
  }
}

// --- Share & Reset Actions ---

function resetCopyButtonLabels() {
  for (const btn of [dom.copyBtn, dom.realmCopyBtn]) {
    if (btn) {
      btn.textContent = "Copy Link";
      btn.classList.remove("is-copied");
    }
  }
}

async function copyShareLink(triggerBtn = dom.copyBtn) {
  if (!state.classData) return;
  syncUrlHash();
  const url = window.location.href;
  try {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
      throw new Error("Clipboard unavailable");
    }
    await navigator.clipboard.writeText(url);
    window.clearTimeout(state.copyTimer);
    resetCopyButtonLabels();
    if (triggerBtn) {
      triggerBtn.textContent = "Copied!";
      triggerBtn.classList.add("is-copied");
    }
    state.copyTimer = window.setTimeout(resetCopyButtonLabels, 2000);
  } catch {
    showNotice("Copy build link:", { fallbackUrl: url });
  }
}

function resetCurrentBuild() {
  if (!state.classData) return;
  for (const line of state.classData.specLines) {
    state.specs[line.key] = line.initialRank || 1;
  }
  for (const view of state.specViews.values()) {
    view.trayState.pinnedId = "";
    view.trayState.hoverId = "";
    view.trayState.focusId = "";
    if (view.trayEl) view.trayEl.scrollTop = 0;
  }
  clearNotice();
  updateWorkspaceUI();
  syncUrlHash();
}

function resetRealmBuild() {
  if (!state.classData || !state.classData.rvr) return;
  for (const ab of state.classData.rvr.abilities || []) {
    state.realmAbilities[ab.key] = 0;
  }
  clearNotice();
  updateWorkspaceUI();
  syncUrlHash();
}

// --- Event Wiring & Boot ---

function bindStaticListeners() {
  if (state.listenersBound) return;
  state.listenersBound = true;

  for (const btn of dom.realmButtons) {
    btn.addEventListener("click", () => handleRealmSwitch(btn.dataset.realm, false));
  }

  dom.realmTabs.addEventListener("keydown", (e) => {
    const realms = dom.realmButtons.map((b) => b.dataset.realm);
    const cur = Math.max(0, realms.indexOf(state.realm));
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (cur + 1) % realms.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = (cur - 1 + realms.length) % realms.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = realms.length - 1;
    if (next >= 0) {
      e.preventDefault();
      handleRealmSwitch(realms[next], true);
    }
  });

  dom.classSelect.addEventListener("change", () => {
    const val = dom.classSelect.value;
    if (!val) openRosterForRealm(state.realm, { clearUrl: true });
    else selectClass(val);
  });

  dom.levelSelect.addEventListener("change", () => {
    const { stepIndex } = resolveLevelStep(dom.levelSelect.value);
    setStepIndex(stepIndex);
  });

  dom.levelDec.addEventListener("click", (e) => stepCharacterLevel(-1, e.shiftKey));
  dom.levelInc.addEventListener("click", (e) => stepCharacterLevel(1, e.shiftKey));

  dom.realmRankSelect.addEventListener("change", () => {
    const nextRank = Number(dom.realmRankSelect.value) || 1;
    const curSub = state.realmLevel % 10;
    setRealmLevel((nextRank - 1) * 10 + curSub);
  });

  dom.realmSubSelect.addEventListener("change", () => {
    const curRank = Math.floor(state.realmLevel / 10) + 1;
    const nextSub = Number(dom.realmSubSelect.value) || 0;
    setRealmLevel((curRank - 1) * 10 + nextSub);
  });

  dom.realmDec.addEventListener("click", (e) => stepRealmLevel(-1, e.shiftKey));
  dom.realmInc.addEventListener("click", (e) => stepRealmLevel(1, e.shiftKey));

  dom.fitBtn.addEventListener("click", fitBuildToLevel);
  dom.mhFitBtn.addEventListener("click", fitBuildToLevel);
  dom.realmFitBtn.addEventListener("click", fitRealmBuild);
  dom.raMhFitBtn.addEventListener("click", fitRealmBuild);

  dom.copyBtn.addEventListener("click", () => copyShareLink(dom.copyBtn));
  dom.realmCopyBtn.addEventListener("click", () => copyShareLink(dom.realmCopyBtn));
  dom.resetBtn.addEventListener("click", resetCurrentBuild);
  dom.realmResetBtn.addEventListener("click", resetRealmBuild);

  dom.expandToggleBtn.addEventListener("click", toggleAllSpecLines);
  dom.raExpandToggleBtn.addEventListener("click", toggleAllRaDetails);

  dom.baselineFilters.addEventListener("keydown", (e) => {
    const tabs = state.baselineTabs;
    if (tabs.length === 0) return;
    const cur = Math.max(
      0,
      tabs.findIndex((t) => t.dataset.filter === state.baselineFilter)
    );
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (cur + 1) % tabs.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = (cur - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    if (next >= 0) {
      e.preventDefault();
      setBaselineFilter(tabs[next].dataset.filter, true);
    }
  });

  dom.raFilters.addEventListener("keydown", (e) => {
    const btns = state.raFilterButtons;
    if (btns.length === 0) return;
    const cur = btns.indexOf(document.activeElement);
    if (cur < 0) return;
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (cur + 1) % btns.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = (cur - 1 + btns.length) % btns.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = btns.length - 1;
    if (next >= 0) {
      e.preventDefault();
      btns[next].focus();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Tab" || e.key.startsWith("Arrow")) {
      pointerFocusPending = false;
    }
    if (e.key !== "Escape" || !state.classData) return;

    const focusedCard =
      document.activeElement instanceof Element
        ? document.activeElement.closest(".line-card[data-line-key]")
        : null;
    if (focusedCard) {
      const view = state.specViews.get(focusedCard.dataset.lineKey);
      if (view && view.hasItems && view.trayState.activeId) {
        e.preventDefault();
        dismissTrayTooltip(view);
        return;
      }
    }

    for (const view of state.specViews.values()) {
      if (view.hasItems && view.trayState.activeId) {
        e.preventDefault();
        dismissTrayTooltip(view);
      }
    }
  });

  // In-page links (View RvR talents, View per-level baseline, Top) scroll without touching the address, so the build link stays intact.
  for (const link of dom.app.querySelectorAll('a[href^="#"]')) {
    link.addEventListener("click", (e) => {
      const target = document.getElementById(link.getAttribute("href").slice(1));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ block: "start" });
    });
  }

  window.addEventListener("hashchange", () => {
    const rawHash = window.location.hash;
    // A fragment without "=" is an in-page anchor, not a build link: keep the open build and put its link back.
    if (state.classData && rawHash.length > 1 && !rawHash.includes("=")) {
      syncUrlHash();
      return;
    }
    applyRouteFromHash(rawHash);
  });
}

function updateDataNote(isPreview) {
  const note = document.getElementById("data-note");
  if (!note) return;
  note.textContent = isPreview
    ? "Guardian is a class preview. Abilities and training costs may change before release."
    : note.dataset.serverNote || "";
  note.hidden = !note.textContent;
}

async function boot() {
  observeNavHeight();
  bindStaticListeners();
  showLoadingState("Loading class data from the realms\u2026");

  try {
    const res = await fetch(INDEX_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (!data || !data.rules || !Array.isArray(data.classes)) {
      throw new Error("Invalid index payload");
    }

    state.index = data;
    state.realmById.clear();
    for (const r of data.realms || []) {
      state.realmById.set(r.id, r);
    }
    state.classById.clear();
    for (const c of [...REVEALS, ...data.classes]) {
      if (c.id) state.classById.set(c.id, c);
    }

    const dataNote = document.getElementById("data-note");
    const exported =
      typeof data.generatedAt === "string" ? new Date(data.generatedAt + "T00:00:00Z") : null;
    if (dataNote && exported && !Number.isNaN(exported.getTime())) {
      dataNote.dataset.serverNote =
        "Class data exported from the Sleepy Hallows game server on " +
        exported.toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
          timeZone: "UTC"
        }) +
        ". Where a detail here differs from the in-game tooltip, the game is right.";
      updateDataNote(false);
    }

    populateLevelControls();
    populateRealmRankControls();
    const { stepIndex } = resolveLevelStep(String(data.rules.defaultLevel ?? 50));
    state.stepIndex = stepIndex;
    state.realmLevel = 0;
    updateLevelUI();
    updateRealmRankControlsUI();
    populateClassSelect();

    await applyRouteFromHash(window.location.hash);
  } catch {
    showErrorState(
      "Could not load class index from the server. Check your connection and try again.",
      boot
    );
  }
}

boot();
