import { normalizeSource, validateFile } from "./src/parsers.js";
import { filterPublicSources } from "./src/privacy.js";
import { SAMPLE_DATASETS } from "./src/samples.js";
import {
  analyzeYear,
  askYearQuestion,
  generateShareableStory,
  generateYearPlan,
  reshapeInsight,
} from "./src/gemini.js";

const state = {
  sources: [],
  analysis: null,
  plan: null,
  storyMarkdown: "",
  chatHistory: [],
  busy: false,
};

const $ = (id) => document.getElementById(id);

const els = {
  apiKeyForm: $("api-key-form"),
  apiKeyInput: $("api-key-input"),
  toggleKeyBtn: $("toggle-key-btn"),
  apiKeyStatus: $("api-key-status"),
  globalBanner: $("global-banner"),
  navSteps: document.querySelectorAll(".nav-step"),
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
  privacyAuditBanner: $("privacy-audit-banner"),
  storyEmpty: $("story-empty"),
  storyContent: $("story-content"),
  storyBody: $("story-body"),
  copyStoryBtn: $("copy-story-btn"),
  downloadStoryBtn: $("download-story-btn"),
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

function switchStep(stepName) {
  els.navSteps.forEach((btn) => {
    const active = btn.dataset.step === stepName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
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
    els.apiKeyStatus.textContent = "Session key set";
    els.apiKeyStatus.classList.add("ready");
  } else {
    sessionStorage.removeItem("gemini_api_key");
    els.apiKeyStatus.textContent = "No key (or server proxy)";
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
  if (isBusy && label) {
    showBanner(label, "info");
  }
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

function createInsightCard(item, categoryKey) {
  const card = document.createElement("article");
  card.className = "insight-card";

  const top = document.createElement("div");
  top.className = "row-between";

  const h4 = document.createElement("h4");
  h4.textContent = item.title || "Untitled Insight";

  const conf = document.createElement("span");
  const level = ["high", "medium", "thin"].includes(item.confidence) ? item.confidence : "medium";
  conf.className = `badge ${level}`;
  conf.textContent = level === "thin" ? "Thin evidence" : `${level} confidence`;

  top.append(h4, conf);

  const body = document.createElement("p");
  body.className = "small";
  body.style.margin = "0";
  body.textContent = item.insight || "";

  card.append(top, body);

  if (Array.isArray(item.evidence) && item.evidence.length > 0) {
    for (const ev of item.evidence) {
      const evBox = document.createElement("div");
      evBox.className = "evidence-box";
      const strong = document.createElement("strong");
      strong.textContent = `${ev.source || "Source"}: `;
      const quote = document.createElement("span");
      quote.textContent = ev.quote || "";
      evBox.append(strong, quote);
      card.appendChild(evBox);
    }
  }

  const footer = document.createElement("div");
  footer.className = "row-between";
  const challengeBtn = document.createElement("button");
  challengeBtn.type = "button";
  challengeBtn.className = "btn btn-ghost btn-sm";
  challengeBtn.textContent = "Challenge / Reshape →";
  challengeBtn.addEventListener("click", () => {
    els.reshapeSelect.value = `${categoryKey}:${item.id}`;
    switchStep("explore");
    els.reshapeNote.focus();
  });
  footer.appendChild(challengeBtn);
  card.appendChild(footer);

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
  if (!state.analysis) {
    els.insightsEmpty.classList.remove("hidden");
    els.insightsContent.classList.add("hidden");
    return;
  }

  els.insightsEmpty.classList.add("hidden");
  els.insightsContent.classList.remove("hidden");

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
  setBusy(true, "Analyzing your year with Gemini 2.5 Flash...");
  try {
    state.analysis = await analyzeYear(getApiKey(), state.sources);
    renderAnalysis();
    showBanner("Analysis complete. Every insight is tied to your evidence.", "success");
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
    const answer = await askYearQuestion(
      getApiKey(),
      state.sources,
      state.analysis,
      state.chatHistory,
      question
    );
    state.chatHistory.push({ role: "assistant", text: answer });
    renderChat();
    showBanner("");
  } catch (err) {
    showBanner(err.message, "error");
  } finally {
    setBusy(false);
  }
}

async function runReshape(e) {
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
  const list = state.analysis[groupKey] || [];
  const idx = list.findIndex((item) => item.id === insightId);
  if (idx === -1) return;

  setBusy(true, "Reshaping conclusion with your context...");
  try {
    const updated = await reshapeInsight(getApiKey(), state.sources, list[idx], note);
    list[idx] = {
      ...list[idx],
      ...updated,
      id: list[idx].id,
    };
    renderAnalysis();
    els.reshapeNote.value = "";

    const logItem = document.createElement("p");
    logItem.className = "small muted";
    logItem.textContent = `Updated "${list[idx].title}": ${updated.changeNote || "Refined with your feedback."}`;
    els.reshapeLog.prepend(logItem);
    showBanner("Conclusion reshaped! Your updated insight will carry into the Plan and Story.", "success");
  } catch (err) {
    showBanner(err.message, "error");
  } finally {
    setBusy(false);
  }
}

async function runPlan() {
  if (!state.analysis) {
    showBanner("Please run Step 2 analysis before generating your Year-Ahead Plan.", "error");
    return;
  }
  setBusy(true, "Building your realistic Year-Ahead Plan...");
  try {
    state.plan = await generateYearPlan(getApiKey(), state.analysis);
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

  els.privacyAuditBanner.textContent = `Privacy Filter Active: ${excludedSourcesCount} private source(s) and ${redactedInlineCount} inline private block(s) were strictly excluded before sending to Gemini.`;
  els.privacyAuditBanner.classList.remove("hidden");

  setBusy(true, "Writing your privacy-safe Year-in-Review story...");
  try {
    state.storyMarkdown = await generateShareableStory(
      getApiKey(),
      publicSources,
      state.plan,
      els.storyTone.value
    );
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
  state.analysis = null;
  state.plan = null;
  state.storyMarkdown = "";
  state.chatHistory = [];
  renderSources();
  renderAnalysis();
  renderPlan();
  renderChat();
  showBanner(`Loaded "${sampleKey === "solo" ? "Solo Year" : "Team Retro"}" sample dataset (includes 1 Private source).`, "info");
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
      showBanner("Gemini API key saved for this browser session.", "success");
    } else {
      showBanner("Paste a valid Gemini API key (starts with AIza...) and click Save.", "error");
    }
  });
  els.toggleKeyBtn.addEventListener("click", () => {
    const isPass = els.apiKeyInput.type === "password";
    els.apiKeyInput.type = isPass ? "text" : "password";
    els.toggleKeyBtn.textContent = isPass ? "Hide" : "Show";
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
    renderSources();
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

  els.reshapeForm.addEventListener("submit", runReshape);
  els.generatePlanBtn.addEventListener("click", runPlan);
  els.generateStoryBtn.addEventListener("click", runStory);

  els.copyStoryBtn.addEventListener("click", async () => {
    if (!state.storyMarkdown) return;
    await navigator.clipboard.writeText(state.storyMarkdown);
    showBanner("Copied story Markdown to clipboard.", "success");
  });

  els.downloadStoryBtn.addEventListener("click", () => {
    if (!state.storyMarkdown) return;
    const blob = new Blob([state.storyMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "year-in-review-story.md";
    a.click();
    URL.revokeObjectURL(url);
  });

  renderSources();
  renderChat();
}

init();
