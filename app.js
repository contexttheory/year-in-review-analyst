import { computeCoverage } from "./src/coverage.js";
import { buildGenericDemoAnalysis, DEMO_RESULTS, detectSampleKey } from "./src/demo-results.js";
import {
  analyzeYear,
  ApiUnavailableError,
  askYearQuestion,
  generateShareableStory,
  generateYearPlan,
  reshapeInsight,
} from "./src/gemini.js";
import { normalizeSource, validateFile } from "./src/parsers.js";
import { filterPublicSources } from "./src/privacy.js";
import { SAMPLE_DATASETS } from "./src/samples.js";
import { validateAnalysis } from "./src/validate.js";

const state = {
  sources: [],
  coverage: null,
  analysis: null,
  verifiedCitations: 0,
  totalCitations: 0,
  plan: null,
  storyMarkdown: "",
  chatHistory: [],
  demoMode: false,
  planDirty: false,
  storyDirty: false,
  busy: false,
  lastFocusedBeforeDrawer: null,
};

const $ = (id) => document.getElementById(id);

const els = {
  modeIndicator: $("mode-indicator"),
  switchLiveBtn: $("switch-live-btn"),
  apiKeyForm: $("api-key-form"),
  apiKeyInput: $("api-key-input"),
  toggleKeyBtn: $("toggle-key-btn"),
  apiKeyStatus: $("api-key-status"),
  globalBanner: $("global-banner"),
  navSteps: Array.from(document.querySelectorAll(".nav-step")),
  panels: {
    ingest: $("panel-ingest"),
    insights: $("panel-insights"),
    explore: $("panel-explore"),
    plan: $("panel-plan"),
    story: $("panel-story"),
  },
  dropZone: $("drop-zone"),
  fileInput: $("file-input"),
  pasteForm: $("paste-form"),
  pasteTitle: $("paste-title"),
  pasteType: $("paste-type"),
  pasteContent: $("paste-content"),
  pastePrivate: $("paste-private"),
  loadSampleSolo: $("load-sample-solo"),
  loadSampleTeam: $("load-sample-team"),
  sourceCount: $("source-count"),
  privacySummary: $("privacy-summary"),
  sourceList: $("source-list"),
  clearSourcesBtn: $("clear-sources-btn"),
  analyzeBtn: $("analyze-btn"),
  reanalyzeBtn: $("reanalyze-btn"),
  citationVerifyBadge: $("citation-verify-badge"),
  coverageCard: $("coverage-card"),
  coverageSummaryText: $("coverage-summary-text"),
  coverageStrip: $("coverage-strip"),
  coverageTableBody: $("coverage-table-body"),
  insightsSkeleton: $("insights-skeleton"),
  insightsEmpty: $("insights-empty"),
  insightsContent: $("insights-content"),
  overallSummary: $("overall-summary"),
  evidenceGapsList: $("evidence-gaps-list"),
  patternsList: $("patterns-list"),
  turningPointsList: $("turning-points-list"),
  blindSpotsList: $("blind-spots-list"),
  chatHistory: $("chat-history"),
  chatForm: $("chat-form"),
  chatInput: $("chat-input"),
  chatSendBtn: $("chat-send-btn"),
  reshapeForm: $("reshape-form"),
  reshapeSelect: $("reshape-select"),
  reshapeNote: $("reshape-note"),
  reshapeBtn: $("reshape-btn"),
  reshapeLog: $("reshape-log"),
  generatePlanBtn: $("generate-plan-btn"),
  planDirtyBanner: $("plan-dirty-banner"),
  planDirtyRefresh: $("plan-dirty-refresh"),
  planEmpty: $("plan-empty"),
  planContent: $("plan-content"),
  planTheme: $("plan-theme"),
  planKeep: $("plan-keep"),
  planStop: $("plan-stop"),
  planStart: $("plan-start"),
  planGuardrails: $("plan-guardrails"),
  planQ1: $("plan-q1"),
  storyTone: $("story-tone"),
  generateStoryBtn: $("generate-story-btn"),
  storyDirtyBanner: $("story-dirty-banner"),
  storyDirtyRefresh: $("story-dirty-refresh"),
  privacyAuditBanner: $("privacy-audit-banner"),
  storyEmpty: $("story-empty"),
  storyContent: $("story-content"),
  storyBody: $("story-body"),
  copyStoryBtn: $("copy-story-btn"),
  printStoryBtn: $("print-story-btn"),
  drawerBackdrop: $("drawer-backdrop"),
  evidenceDrawer: $("evidence-drawer"),
  drawerTitle: $("drawer-title"),
  drawerStatus: $("drawer-status"),
  drawerExcerpt: $("drawer-excerpt"),
  drawerCloseBtn: $("drawer-close-btn"),
};

function makeId(prefix = "src") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function showBanner(message, type = "info") {
  if (!message) {
    els.globalBanner.classList.add("hidden");
    els.globalBanner.textContent = "";
    return;
  }
  els.globalBanner.className = `banner ${type}`;
  els.globalBanner.textContent = message;
  els.globalBanner.classList.remove("hidden");
}

function setDemoMode(enabled) {
  state.demoMode = enabled;
  els.modeIndicator.classList.toggle("hidden", !enabled);
}

function switchStep(stepName) {
  els.navSteps.forEach((btn) => {
    const active = btn.dataset.step === stepName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
    if (active) {
      btn.setAttribute("aria-current", "step");
    } else {
      btn.removeAttribute("aria-current");
    }
  });
  Object.entries(els.panels).forEach(([key, panel]) => {
    panel.classList.toggle("hidden", key !== stepName);
  });
}

function getApiKey() {
  return els.apiKeyInput.value.trim();
}

function syncApiKeyUI() {
  const key = getApiKey();
  if (key) {
    sessionStorage.setItem("gemini_api_key", key);
    els.apiKeyStatus.textContent = "Own key active (session only)";
    els.apiKeyStatus.classList.add("ready");
  } else {
    sessionStorage.removeItem("gemini_api_key");
    els.apiKeyStatus.textContent = "Using server proxy";
    els.apiKeyStatus.classList.remove("ready");
  }
}

function setBusy(isBusy, label = "") {
  state.busy = isBusy;
  els.analyzeBtn.disabled = isBusy || state.sources.length === 0;
  els.reanalyzeBtn.disabled = isBusy || state.sources.length === 0;
  els.chatSendBtn.disabled = isBusy;
  els.reshapeBtn.disabled = isBusy;
  els.generatePlanBtn.disabled = isBusy;
  els.generateStoryBtn.disabled = isBusy;
  els.insightsSkeleton.classList.toggle("hidden", !isBusy);
  if (isBusy && label) {
    showBanner(label, "info");
  }
}

function updateDirtyBanners() {
  els.planDirtyBanner.classList.toggle("hidden", !(state.plan && state.planDirty));
  els.storyDirtyBanner.classList.toggle("hidden", !(state.storyMarkdown && state.storyDirty));
}

function renderSources() {
  els.sourceCount.textContent = String(state.sources.length);
  els.clearSourcesBtn.disabled = state.sources.length === 0;
  els.analyzeBtn.disabled = state.busy || state.sources.length === 0;

  const privateCount = state.sources.filter((s) => s.isPrivate).length;
  if (state.sources.length === 0) {
    els.privacySummary.textContent = "No sources added yet.";
  } else {
    els.privacySummary.textContent = `${state.sources.length} source(s) loaded · ${privateCount} marked Private (excluded from shareable story).`;
  }

  els.sourceList.replaceChildren();
  for (const src of state.sources) {
    const li = document.createElement("li");
    li.className = `source-item${src.isPrivate ? " private" : ""}`;

    const meta = document.createElement("div");
    meta.className = "source-meta";

    const title = document.createElement("span");
    title.className = "source-title";
    title.textContent = src.title;

    const sub = document.createElement("span");
    sub.className = "muted small";
    sub.textContent = `${src.type.toUpperCase()} · ${src.charCount.toLocaleString()} chars`;

    meta.append(title, sub);

    const actions = document.createElement("div");
    actions.className = "row-gap";

    if (src.isPrivate) {
      const privBadge = document.createElement("span");
      privBadge.className = "badge private";
      privBadge.textContent = "Private";
      actions.appendChild(privBadge);
    }

    const togglePrivBtn = document.createElement("button");
    togglePrivBtn.type = "button";
    togglePrivBtn.className = "btn btn-secondary btn-sm";
    togglePrivBtn.textContent = src.isPrivate ? "Make Shareable" : "Mark Private";
    togglePrivBtn.addEventListener("click", () => {
      src.isPrivate = !src.isPrivate;
      renderSources();
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn btn-ghost btn-sm";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      state.sources = state.sources.filter((item) => item.id !== src.id);
      renderSources();
    });

    actions.append(togglePrivBtn, removeBtn);
    li.append(meta, actions);
    els.sourceList.appendChild(li);
  }
}

function addSource(input) {
  const normalized = normalizeSource({
    id: makeId("src"),
    ...input,
  });
  state.sources.push(normalized);
  renderSources();
}

async function handleFiles(fileList) {
  const files = Array.from(fileList || []);
  for (const file of files) {
    const check = validateFile(file);
    if (!check.ok) {
      showBanner(check.error, "error");
      continue;
    }
    const text = await file.text();
    addSource({
      title: file.name,
      type: "notes",
      rawText: text,
      isPrivate: false,
    });
  }
}

function renderCoverage() {
  if (!state.coverage || state.sources.length === 0) {
    els.coverageCard.classList.add("hidden");
    return;
  }
  els.coverageCard.classList.remove("hidden");

  const maxCount = Math.max(2, ...state.coverage.monthlyCounts.map((m) => m.count));
  els.coverageStrip.replaceChildren();
  els.coverageTableBody.replaceChildren();

  for (const m of state.coverage.monthlyCounts) {
    const col = document.createElement("div");
    col.className = "cov-col";

    const barWrap = document.createElement("div");
    barWrap.className = "cov-bar-wrap";

    const bar = document.createElement("div");
    bar.className = `cov-bar ${m.status}`;
    bar.style.height = m.count === 0 ? "0%" : `${Math.max(20, Math.round((m.count / maxCount) * 100))}%`;
    barWrap.appendChild(bar);

    const lbl = document.createElement("span");
    lbl.className = "cov-label";
    lbl.textContent = m.label;

    const cnt = document.createElement("span");
    cnt.className = "cov-count";
    cnt.textContent = `${m.count}`;

    col.append(barWrap, lbl, cnt);
    els.coverageStrip.appendChild(col);

    const tr = document.createElement("tr");
    const tdM = document.createElement("td");
    tdM.textContent = m.label;
    const tdC = document.createElement("td");
    tdC.textContent = String(m.count);
    const tdS = document.createElement("td");
    tdS.textContent = m.status;
    tr.append(tdM, tdC, tdS);
    els.coverageTableBody.appendChild(tr);
  }

  const thinList = state.coverage.thinMonths.join(", ") || "none";
  const missingList = state.coverage.missingMonths.join(", ") || "none";
  els.coverageSummaryText.textContent = `Thin (<2 entries): ${thinList} · Missing: ${missingList}`;
}

function openEvidenceDrawer(evidenceItem, triggerEl) {
  state.lastFocusedBeforeDrawer = triggerEl || document.activeElement;
  const sourceObj = state.sources.find(
    (s) => s.title.toLowerCase() === String(evidenceItem.source || "").toLowerCase()
  );

  els.drawerTitle.textContent = evidenceItem.source || "Unknown Source";
  els.drawerStatus.textContent = evidenceItem.verified
    ? "Verified verbatim excerpt in source."
    : "Unverified citation — exact quote was not found verbatim in this source.";

  els.drawerExcerpt.replaceChildren();
  const fullText = sourceObj ? sourceObj.rawText || sourceObj.normalizedText : "(Source not found in loaded files)";
  const quote = String(evidenceItem.quote || "").trim();

  if (quote && fullText.toLowerCase().includes(quote.toLowerCase())) {
    const idx = fullText.toLowerCase().indexOf(quote.toLowerCase());
    const before = fullText.slice(0, idx);
    const matched = fullText.slice(idx, idx + quote.length);
    const after = fullText.slice(idx + quote.length);

    els.drawerExcerpt.appendChild(document.createTextNode(before));
    const mark = document.createElement("mark");
    mark.textContent = matched;
    els.drawerExcerpt.appendChild(mark);
    els.drawerExcerpt.appendChild(document.createTextNode(after));
  } else {
    els.drawerExcerpt.textContent = fullText;
  }

  els.drawerBackdrop.classList.remove("hidden");
  els.evidenceDrawer.classList.remove("hidden");
  els.drawerCloseBtn.focus();
}

function closeEvidenceDrawer() {
  els.drawerBackdrop.classList.add("hidden");
  els.evidenceDrawer.classList.add("hidden");
  if (state.lastFocusedBeforeDrawer && typeof state.lastFocusedBeforeDrawer.focus === "function") {
    state.lastFocusedBeforeDrawer.focus();
  }
}

async function applyReshape(categoryKey, insightId, userChallenge) {
  const list = state.analysis?.[categoryKey] || [];
  const idx = list.findIndex((item) => item.id === insightId);
  if (idx === -1) return;

  const original = list[idx];
  const previousText = original.insight;
  setBusy(true, "Reshaping conclusion with your context...");

  try {
    let updated;
    try {
      updated = await reshapeInsight(getApiKey(), state.sources, original, userChallenge);
      setDemoMode(false);
    } catch (err) {
      if (!(err instanceof ApiUnavailableError)) throw err;
      setDemoMode(true);
      updated = {
        title: original.title,
        insight: `${original.insight} [Reshaped with your context: "${userChallenge}"]`,
        confidence: original.confidence,
        evidence: [
          ...(original.evidence || []),
          { source: "User Context", quote: userChallenge },
        ],
        changeNote: "Applied your counter-context in Demo Mode.",
      };
    }

    list[idx] = {
      ...original,
      ...updated,
      id: original.id,
      reshapedByUser: true,
      previousInsight: previousText,
    };

    const revalidated = validateAnalysis(state.analysis, state.sources);
    state.analysis = revalidated.validatedAnalysis;
    state.verifiedCitations = revalidated.verifiedCitations;
    state.totalCitations = revalidated.totalCitations;
    state.planDirty = true;
    state.storyDirty = true;

    renderAnalysis();
    updateDirtyBanners();

    const logItem = document.createElement("p");
    logItem.className = "small muted";
    logItem.textContent = `Updated "${list[idx].title}": ${updated.changeNote || "Refined with your feedback."}`;
    els.reshapeLog.prepend(logItem);
    showBanner("Conclusion reshaped! Plan and Story marked for refresh.", "success");
  } catch (err) {
    showBanner(err.message, "error");
  } finally {
    setBusy(false);
  }
}

function createInsightCard(item, categoryKey) {
  const card = document.createElement("article");
  card.className = "insight-card";

  const top = document.createElement("div");
  top.className = "row-between";

  const h4 = document.createElement("h4");
  h4.textContent = item.title || "Untitled Insight";

  const badges = document.createElement("div");
  badges.className = "row-gap";

  if (item.reshapedByUser) {
    const reshapedBadge = document.createElement("span");
    reshapedBadge.className = "badge reshaped";
    reshapedBadge.textContent = "Reshaped by you";
    badges.appendChild(reshapedBadge);
  }

  const conf = document.createElement("span");
  const level = ["high", "medium", "thin"].includes(item.confidence) ? item.confidence : "medium";
  conf.className = `badge ${level}`;
  conf.textContent = level === "thin" ? "Thin evidence" : `${level} confidence`;
  badges.appendChild(conf);

  top.append(h4, badges);

  const body = document.createElement("p");
  body.className = "small";
  body.style.margin = "0";
  body.textContent = item.insight || "";

  card.append(top, body);

  if (item.reshapedByUser && item.previousInsight) {
    const diffBox = document.createElement("div");
    diffBox.className = "diff-box";
    const beforeP = document.createElement("span");
    beforeP.className = "muted";
    beforeP.textContent = `Before: ${item.previousInsight}`;
    const afterP = document.createElement("span");
    afterP.textContent = `After: ${item.insight}`;
    diffBox.append(beforeP, afterP);
    card.appendChild(diffBox);
  }

  if (Array.isArray(item.evidence) && item.evidence.length > 0) {
    for (const ev of item.evidence) {
      const evBtn = document.createElement("button");
      evBtn.type = "button";
      evBtn.className = `citation-chip${ev.verified ? "" : " unverified"}`;
      const header = document.createElement("strong");
      header.textContent = `${ev.source || "Source"} (${ev.verified ? "verified" : "unverified"})`;
      const quote = document.createElement("span");
      quote.textContent = ev.quote || "";
      evBtn.append(header, quote);
      evBtn.addEventListener("click", () => openEvidenceDrawer(ev, evBtn));
      card.appendChild(evBtn);
    }
  }

  // Inline Challenge / Reshape control
  const inlineToggle = document.createElement("button");
  inlineToggle.type = "button";
  inlineToggle.className = "btn btn-ghost btn-sm";
  inlineToggle.textContent = "Challenge / Reshape";

  const inlineForm = document.createElement("form");
  inlineForm.className = "inline-reshape-form hidden";

  const ta = document.createElement("textarea");
  ta.rows = 2;
  ta.placeholder = "Add your counter-perspective or missing context...";
  ta.setAttribute("aria-label", `Challenge ${item.title}`);

  const formActions = document.createElement("div");
  formActions.className = "row-gap";
  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btn-secondary btn-sm";
  submitBtn.textContent = "Apply Reshape";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-ghost btn-sm";
  cancelBtn.textContent = "Cancel";
  formActions.append(submitBtn, cancelBtn);
  inlineForm.append(ta, formActions);

  inlineToggle.addEventListener("click", () => {
    inlineForm.classList.toggle("hidden");
    if (!inlineForm.classList.contains("hidden")) ta.focus();
  });
  cancelBtn.addEventListener("click", () => {
    inlineForm.classList.add("hidden");
  });
  inlineForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const note = ta.value.trim();
    if (!note) return;
    await applyReshape(categoryKey, item.id, note);
  });

  card.append(inlineToggle, inlineForm);
  return card;
}

function renderInsightColumn(container, items, categoryKey) {
  container.replaceChildren();
  if (!Array.isArray(items) || items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted small";
    empty.textContent = "No items identified.";
    container.appendChild(empty);
    return;
  }
  for (const item of items) {
    container.appendChild(createInsightCard(item, categoryKey));
  }
}

function populateReshapeOptions() {
  els.reshapeSelect.replaceChildren();
  if (!state.analysis) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Run analysis first...";
    els.reshapeSelect.appendChild(opt);
    return;
  }

  const groups = [
    { key: "patterns", label: "Pattern" },
    { key: "turningPoints", label: "Turning Point" },
    { key: "blindSpots", label: "Blind Spot" },
  ];

  for (const group of groups) {
    for (const item of state.analysis[group.key] || []) {
      const opt = document.createElement("option");
      opt.value = `${group.key}:${item.id}`;
      opt.textContent = `[${group.label}] ${item.title}`;
      els.reshapeSelect.appendChild(opt);
    }
  }
}

function renderAnalysis() {
  renderCoverage();

  if (!state.analysis) {
    els.insightsEmpty.classList.remove("hidden");
    els.insightsContent.classList.add("hidden");
    els.citationVerifyBadge.classList.add("hidden");
    return;
  }

  els.insightsEmpty.classList.add("hidden");
  els.insightsContent.classList.remove("hidden");

  els.citationVerifyBadge.textContent = `${state.verifiedCitations} of ${state.totalCitations} citations verified`;
  els.citationVerifyBadge.classList.remove("hidden");
  els.citationVerifyBadge.classList.toggle("ready", state.verifiedCitations === state.totalCitations && state.totalCitations > 0);

  els.overallSummary.textContent = state.analysis.overallSummary || "";

  els.evidenceGapsList.replaceChildren();
  const gaps = state.analysis.evidenceGaps || [];
  if (gaps.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No major evidence gaps flagged.";
    els.evidenceGapsList.appendChild(li);
  } else {
    for (const gap of gaps) {
      const li = document.createElement("li");
      li.textContent = gap;
      els.evidenceGapsList.appendChild(li);
    }
  }

  renderInsightColumn(els.patternsList, state.analysis.patterns, "patterns");
  renderInsightColumn(els.turningPointsList, state.analysis.turningPoints, "turningPoints");
  renderInsightColumn(els.blindSpotsList, state.analysis.blindSpots, "blindSpots");
  populateReshapeOptions();
}

function renderChat() {
  els.chatHistory.replaceChildren();
  if (state.chatHistory.length === 0) {
    const hint = document.createElement("p");
    hint.className = "muted small";
    hint.textContent = "Ask anything about your year—e.g. \"Which months drained me most, and why?\"";
    els.chatHistory.appendChild(hint);
    return;
  }
  for (const msg of state.chatHistory) {
    const div = document.createElement("div");
    div.className = `chat-msg ${msg.role}`;
    div.textContent = msg.text;
    els.chatHistory.appendChild(div);
  }
  els.chatHistory.scrollTop = els.chatHistory.scrollHeight;
}

function fillList(ul, items) {
  ul.replaceChildren();
  for (const item of items || []) {
    const li = document.createElement("li");
    li.textContent = item;
    ul.appendChild(li);
  }
}

function renderPlan() {
  updateDirtyBanners();
  if (!state.plan) {
    els.planEmpty.classList.remove("hidden");
    els.planContent.classList.add("hidden");
    return;
  }
  els.planEmpty.classList.add("hidden");
  els.planContent.classList.remove("hidden");
  els.planTheme.textContent = state.plan.theme || "";
  fillList(els.planKeep, state.plan.keep);
  fillList(els.planStop, state.plan.stop);
  fillList(els.planStart, state.plan.start);
  fillList(els.planGuardrails, state.plan.guardrails);
  fillList(els.planQ1, state.plan.q1Milestones);
}

async function runAnalysis() {
  if (state.sources.length === 0) {
    showBanner("Add at least one source first.", "error");
    return;
  }
  state.coverage = computeCoverage(state.sources);
  setBusy(true, "Analyzing your year and verifying citations...");

  try {
    let rawAnalysis;
    let fallbackReason = "";
    try {
      rawAnalysis = await analyzeYear(getApiKey(), state.sources, state.coverage);
      setDemoMode(false);
    } catch (err) {
      if (!(err instanceof ApiUnavailableError)) throw err;
      fallbackReason = err.message;
      setDemoMode(true);
      const sampleKey = detectSampleKey(state.sources);
      rawAnalysis = sampleKey
        ? structuredClone(DEMO_RESULTS[sampleKey].analysis)
        : buildGenericDemoAnalysis(state.sources);
    }

    const { validatedAnalysis, verifiedCitations, totalCitations } = validateAnalysis(
      rawAnalysis,
      state.sources
    );
    state.analysis = validatedAnalysis;
    state.verifiedCitations = verifiedCitations;
    state.totalCitations = totalCitations;
    state.planDirty = Boolean(state.plan);
    state.storyDirty = Boolean(state.storyMarkdown);

    renderAnalysis();
    updateDirtyBanners();
    showBanner(
      state.demoMode
        ? `Demo Mode active (${fallbackReason || "API unavailable"}): showing pre-computed verified example.`
        : `Analysis complete · ${verifiedCitations} of ${totalCitations} citations verified.`,
      state.demoMode ? "warning" : "success"
    );
    switchStep("insights");
  } catch (err) {
    showBanner(err.message, "error");
  } finally {
    setBusy(false);
  }
}

async function runChatQuestion(question) {
  if (state.sources.length === 0) {
    showBanner("Please add your year's sources in Step 1 first.", "error");
    return;
  }
  state.chatHistory.push({ role: "user", text: question });
  renderChat();
  setBusy(true, "Searching your year's evidence...");

  try {
    let answer;
    try {
      answer = await askYearQuestion(
        getApiKey(),
        state.sources,
        state.analysis,
        state.chatHistory,
        question
      );
      setDemoMode(false);
    } catch (err) {
      if (!(err instanceof ApiUnavailableError)) throw err;
      setDemoMode(true);
      const sampleKey = detectSampleKey(state.sources);
      if (sampleKey) {
        const isDrainQ = /drain|exhaust|burnout|worst/i.test(question);
        answer = isDrainQ
          ? DEMO_RESULTS[sampleKey].qaFallback.drained
          : DEMO_RESULTS[sampleKey].qaFallback.default;
      } else {
        answer = "Demo Mode: Live AI is currently unavailable. Connect /api/gemini or provide your own Gemini key to ask custom questions.";
      }
    }

    state.chatHistory.push({ role: "assistant", text: answer });
    renderChat();
    showBanner("");
  } catch (err) {
    showBanner(err.message, "error");
  } finally {
    setBusy(false);
  }
}

async function runReshapeFromForm(e) {
  e.preventDefault();
  if (!state.analysis) {
    showBanner("Run the initial analysis first before reshaping an insight.", "error");
    return;
  }
  const selected = els.reshapeSelect.value;
  const note = els.reshapeNote.value.trim();
  if (!selected || !note) {
    showBanner("Select an insight and enter your counter-perspective.", "error");
    return;
  }
  const [groupKey, insightId] = selected.split(":");
  els.reshapeNote.value = "";
  await applyReshape(groupKey, insightId, note);
}

async function runPlan() {
  if (!state.analysis) {
    showBanner("Please run Step 2 analysis before generating your Year-Ahead Plan.", "error");
    return;
  }
  setBusy(true, "Building your realistic Year-Ahead Plan...");
  try {
    try {
      state.plan = await generateYearPlan(getApiKey(), state.analysis);
      setDemoMode(false);
    } catch (err) {
      if (!(err instanceof ApiUnavailableError)) throw err;
      setDemoMode(true);
      const sampleKey = detectSampleKey(state.sources);
      state.plan = sampleKey
        ? structuredClone(DEMO_RESULTS[sampleKey].plan)
        : {
            theme: "Focus on Consistent Evidence Tracking",
            keep: ["Capture regular notes across all 12 months."],
            stop: ["Leaving multi-month gaps undocumented."],
            start: ["Connect live Gemini API for tailored planning."],
            guardrails: ["Review progress monthly."],
            q1Milestones: ["Complete Q1 check-in."],
          };
    }
    state.planDirty = false;
    renderPlan();
    showBanner("Year-Ahead Plan ready.", "success");
  } catch (err) {
    showBanner(err.message, "error");
  } finally {
    setBusy(false);
  }
}

async function runStory() {
  if (state.sources.length === 0) {
    showBanner("Add sources in Step 1 first.", "error");
    return;
  }
  const { publicSources, excludedSourcesCount, redactedInlineCount } = filterPublicSources(state.sources);
  if (publicSources.length === 0) {
    showBanner("All sources are marked Private. Unmark at least one source to generate a shareable story.", "error");
    return;
  }

  const totalExcludedItems = excludedSourcesCount + redactedInlineCount;
  els.privacyAuditBanner.textContent = `Privacy Verified: ${totalExcludedItems} private item(s) excluded (0 bytes of private data sent to AI).`;
  els.privacyAuditBanner.classList.remove("hidden");

  setBusy(true, "Writing your privacy-safe Year-in-Review story...");
  try {
    const tone = els.storyTone.value;
    try {
      state.storyMarkdown = await generateShareableStory(getApiKey(), publicSources, state.plan, tone);
      setDemoMode(false);
    } catch (err) {
      if (!(err instanceof ApiUnavailableError)) throw err;
      setDemoMode(true);
      const sampleKey = detectSampleKey(state.sources);
      state.storyMarkdown = sampleKey
        ? DEMO_RESULTS[sampleKey].stories[tone] || DEMO_RESULTS[sampleKey].stories.candid
        : `# Year in Review\n\nDemo Mode preview generated from ${publicSources.length} public source(s). Private items were strictly excluded.`;
    }
    state.storyDirty = false;
    updateDirtyBanners();
    els.storyEmpty.classList.add("hidden");
    els.storyContent.classList.remove("hidden");
    els.storyBody.textContent = state.storyMarkdown;
    showBanner("Shareable story generated with private items excluded.", "success");
  } catch (err) {
    showBanner(err.message, "error");
  } finally {
    setBusy(false);
  }
}

function loadSample(sampleKey) {
  const items = SAMPLE_DATASETS[sampleKey] || [];
  state.sources = items.map((item) =>
    normalizeSource({
      id: makeId("sample"),
      ...item,
    })
  );
  state.coverage = computeCoverage(state.sources);
  state.analysis = null;
  state.plan = null;
  state.storyMarkdown = "";
  state.chatHistory = [];
  state.planDirty = false;
  state.storyDirty = false;
  renderSources();
  renderAnalysis();
  renderPlan();
  renderChat();
  showBanner(`Loaded "${sampleKey === "solo" ? "Solo Year" : "Team Retro"}" sample dataset (includes 1 Private source).`, "info");
}

function setupKeyboardNav() {
  els.navSteps.forEach((btn, idx) => {
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = els.navSteps[(idx + 1) % els.navSteps.length];
        next.focus();
        switchStep(next.dataset.step);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = els.navSteps[(idx - 1 + els.navSteps.length) % els.navSteps.length];
        prev.focus();
        switchStep(prev.dataset.step);
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (els.evidenceDrawer.classList.contains("hidden")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeEvidenceDrawer();
    } else if (e.key === "Tab") {
      const focusables = [els.drawerCloseBtn, els.drawerExcerpt];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

function init() {
  const savedKey = sessionStorage.getItem("gemini_api_key");
  if (savedKey) {
    els.apiKeyInput.value = savedKey;
  }
  syncApiKeyUI();

  els.apiKeyInput.addEventListener("input", syncApiKeyUI);
  els.apiKeyForm.addEventListener("submit", (e) => {
    e.preventDefault();
    syncApiKeyUI();
    if (getApiKey()) {
      setDemoMode(false);
      showBanner("Gemini API key saved for this browser session.", "success");
    } else {
      showBanner("Cleared custom key; using server proxy.", "info");
    }
  });
  els.toggleKeyBtn.addEventListener("click", () => {
    const isPass = els.apiKeyInput.type === "password";
    els.apiKeyInput.type = isPass ? "text" : "password";
    els.toggleKeyBtn.textContent = isPass ? "Hide" : "Show";
  });

  els.switchLiveBtn.addEventListener("click", () => {
    setDemoMode(false);
    runAnalysis();
  });

  els.navSteps.forEach((btn) => {
    btn.addEventListener("click", () => switchStep(btn.dataset.step));
  });
  document.querySelectorAll(".nav-jump").forEach((btn) => {
    btn.addEventListener("click", () => switchStep(btn.dataset.step));
  });

  els.dropZone.addEventListener("click", () => els.fileInput.click());
  els.dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      els.fileInput.click();
    }
  });
  els.dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.dropZone.classList.add("drag-over");
  });
  els.dropZone.addEventListener("dragleave", () => els.dropZone.classList.remove("drag-over"));
  els.dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.dropZone.classList.remove("drag-over");
    handleFiles(e.dataTransfer.files);
  });
  els.fileInput.addEventListener("change", (e) => {
    handleFiles(e.target.files);
    els.fileInput.value = "";
  });

  els.pasteForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const rawText = els.pasteContent.value.trim();
    if (!rawText) {
      showBanner("Paste some content before adding a source.", "error");
      return;
    }
    addSource({
      title: els.pasteTitle.value.trim() || `Pasted ${els.pasteType.value}`,
      type: els.pasteType.value,
      rawText,
      isPrivate: els.pastePrivate.checked,
    });
    els.pasteTitle.value = "";
    els.pasteContent.value = "";
    els.pastePrivate.checked = false;
    showBanner("Source added.", "success");
  });

  els.loadSampleSolo.addEventListener("click", () => loadSample("solo"));
  els.loadSampleTeam.addEventListener("click", () => loadSample("team"));
  els.clearSourcesBtn.addEventListener("click", () => {
    state.sources = [];
    state.coverage = null;
    renderSources();
    renderAnalysis();
  });

  els.analyzeBtn.addEventListener("click", runAnalysis);
  els.reanalyzeBtn.addEventListener("click", runAnalysis);

  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => runChatQuestion(chip.dataset.prompt));
  });

  els.chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = els.chatInput.value.trim();
    if (!q) return;
    els.chatInput.value = "";
    runChatQuestion(q);
  });

  els.reshapeForm.addEventListener("submit", runReshapeFromForm);
  els.generatePlanBtn.addEventListener("click", runPlan);
  els.planDirtyRefresh.addEventListener("click", runPlan);
  els.generateStoryBtn.addEventListener("click", runStory);
  els.storyDirtyRefresh.addEventListener("click", runStory);

  els.copyStoryBtn.addEventListener("click", async () => {
    if (!state.storyMarkdown) return;
    await navigator.clipboard.writeText(state.storyMarkdown);
    showBanner("Copied story Markdown to clipboard.", "success");
  });
  els.printStoryBtn.addEventListener("click", () => window.print());

  els.drawerCloseBtn.addEventListener("click", closeEvidenceDrawer);
  els.drawerBackdrop.addEventListener("click", closeEvidenceDrawer);

  setupKeyboardNav();
  renderSources();
  renderChat();
}

init();
