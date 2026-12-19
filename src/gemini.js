/**
 * Gemini API client for Year-in-Review Analyst.
 * Supports either a session-only browser API key or a backend /api/gemini proxy.
 */

const GEMINI_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];

function getGeminiUrl(model, apiKey) {
  const base = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  return apiKey ? `${base}?key=${encodeURIComponent(apiKey.trim())}` : base;
}

/**
 * Format sources into a compact prompt context block.
 * @param {Array<{ id: string, title: string, type: string, normalizedText: string, isPrivate: boolean }>} sources
 */
export function formatSourcesForPrompt(sources) {
  return sources
    .map(
      (s, idx) =>
        `=== SOURCE ${idx + 1}: "${s.title}" (type: ${s.type}${s.isPrivate ? ", PRIVATE_FOR_ANALYSIS_ONLY" : ""}) ===\n${s.normalizedText}`
    )
    .join("\n\n");
}

/**
 * Execute a Gemini generateContent call via direct key or /api/gemini proxy.
 * @param {{ apiKey: string, systemInstruction: string, userPrompt: string, expectJson?: boolean }} opts
 */
async function callGemini({ apiKey, systemInstruction, userPrompt, expectJson = false }) {
  const payload = {
    system_instruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.35,
      ...(expectJson ? { responseMimeType: "application/json" } : {}),
    },
  };

  let response;
  const trimmedKey = apiKey ? apiKey.trim() : "";

  if (trimmedKey.length > 0) {
    let lastErrorText = "";
    for (const model of GEMINI_MODELS) {
      response = await fetch(getGeminiUrl(model, trimmedKey), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (response.ok) break;
      lastErrorText = await response.text().catch(() => "");
      // Retry with fallback model only if model is not found / unsupported
      if (response.status !== 404) {
        throw new Error(`Gemini request failed (${response.status}): ${lastErrorText.slice(0, 220)}`);
      }
    }
    if (!response || !response.ok) {
      throw new Error(`Gemini request failed (${response?.status || "error"}): ${lastErrorText.slice(0, 220)}`);
    }
  } else {
    // Fallback to optional local Python proxy (/api/gemini) if server has GEMINI_API_KEY
    response = await fetch("/api/gemini", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      if (response.status === 404 || response.status === 405 || response.status === 501) {
        throw new Error("Please paste your Gemini API key in the top bar to run AI analysis.");
      }
      throw new Error(`Gemini request failed (${response.status}): ${errText.slice(0, 220)}`);
    }
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini returned an empty response. Please try again.");
  }

  if (expectJson) {
    try {
      return JSON.parse(text);
    } catch {
      const cleaned = text.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
      return JSON.parse(cleaned);
    }
  }
  return text;
}

/**
 * Step 2: Analyze all ingested sources into structured, evidence-tied insights.
 */
export async function analyzeYear(apiKey, sources) {
  const systemInstruction = `You are an honest, perceptive Year-in-Review Analyst.
Rules:
1. Base EVERY insight strictly on the user's provided sources. Never invent dates, numbers, or events.
2. Tie every pattern, turning point, and blind spot to specific evidence (source title + exact quote or row/date).
3. If data for a period or claim is sparse or missing, set confidence to "thin" and plainly admit what is missing in evidenceGaps.
4. Return ONLY valid JSON matching this exact schema:
{
  "overallSummary": "2-3 sentence honest synthesis",
  "evidenceGaps": ["Plain admission of where data is thin or missing"],
  "patterns": [
    {
      "id": "p1",
      "title": "Short pattern title",
      "insight": "Clear explanation",
      "confidence": "high" | "medium" | "thin",
      "evidence": [{ "source": "filename", "quote": "exact snippet or row" }]
    }
  ],
  "turningPoints": [
    {
      "id": "t1",
      "title": "Short turning point title",
      "insight": "What shifted and why it mattered",
      "confidence": "high" | "medium" | "thin",
      "evidence": [{ "source": "filename", "quote": "exact snippet or row" }]
    }
  ],
  "blindSpots": [
    {
      "id": "b1",
      "title": "Short blind spot title",
      "insight": "Honest, constructive observation of what may be overlooked",
      "confidence": "high" | "medium" | "thin",
      "evidence": [{ "source": "filename", "quote": "exact snippet or row" }]
    }
  ]
}`;

  const userPrompt = `Analyze the following year-in-review sources:\n\n${formatSourcesForPrompt(sources)}`;
  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: true });
}

/**
 * Step 3a: Answer any user question about their year, citing evidence or admitting gaps.
 */
export async function askYearQuestion(apiKey, sources, analysis, chatHistory, question) {
  const systemInstruction = `You are an honest Year-in-Review Analyst answering follow-up questions.
Rules:
- Cite specific sources, dates, or CSV rows as evidence for every claim.
- If the evidence is thin or missing to answer part of the question, say so plainly.
- Respect any user corrections/challenges in the conversation history.
- Keep answers concise, structured, and actionable.`;

  const historyText = chatHistory
    .slice(-6)
    .map((m) => `${m.role.toUpperCase()}: ${m.text}`)
    .join("\n");

  const userPrompt = `SOURCES:\n${formatSourcesForPrompt(sources)}\n\nCURRENT ANALYSIS SUMMARY:\n${JSON.stringify(
    analysis
  )}\n\nRECENT CONVERSATION:\n${historyText}\n\nUSER QUESTION: ${question}`;

  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: false });
}

/**
 * Step 3b: Reshape a specific insight based on user's challenge/counter-context.
 */
export async function reshapeInsight(apiKey, sources, targetInsight, userChallenge) {
  const systemInstruction = `The user is challenging or reshaping one of your Year-in-Review conclusions.
Re-evaluate the insight honestly using both the original sources and the user's new context.
Return ONLY valid JSON:
{
  "title": "Updated or refined title",
  "insight": "Updated conclusion incorporating the user's context and remaining evidence",
  "confidence": "high" | "medium" | "thin",
  "evidence": [{ "source": "filename or User Context", "quote": "supporting snippet" }],
  "changeNote": "1-sentence explanation of how the conclusion was reshaped"
}`;

  const userPrompt = `ORIGINAL INSIGHT:\n${JSON.stringify(targetInsight)}\n\nUSER CHALLENGE / NEW CONTEXT:\n${userChallenge}\n\nSOURCES:\n${formatSourcesForPrompt(
    sources
  )}`;

  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: true });
}

/**
 * Step 4: Convert refined analysis into a realistic Year-Ahead Plan.
 */
export async function generateYearPlan(apiKey, analysis) {
  const systemInstruction = `Convert the user's refined Year-in-Review analysis into a realistic, grounded plan for the year ahead.
Avoid generic clichés. Every recommendation should connect to an observed pattern, turning point, or blind spot.
Return ONLY valid JSON:
{
  "theme": "One clear, grounded theme for the year ahead",
  "keep": ["3-4 specific habits/practices that worked with evidence"],
  "stop": ["2-3 specific drains or traps to stop or reduce"],
  "start": ["2-3 realistic experiments to start"],
  "guardrails": ["2-3 concrete guardrails against the uncovered blind spots"],
  "q1Milestones": ["3-4 realistic 90-day milestones for Q1"]
}`;

  const userPrompt = `REFINED ANALYSIS:\n${JSON.stringify(analysis)}`;
  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: true });
}

/**
 * Step 5: Generate a privacy-safe Shareable Year-in-Review Story.
 * Only receives publicSources (private items are already stripped deterministically).
 */
export async function generateShareableStory(apiKey, publicSources, plan, tone) {
  const toneGuide = {
    candid: "Candid, grounded, and honest—celebrating real progress while naming lessons learned.",
    team: "Clear, collaborative team retrospective tone suitable for sharing with stakeholders or teammates.",
    celebratory: "Warm, reflective, and encouraging while staying anchored in real facts.",
  }[tone] || "Candid and grounded.";

  const systemInstruction = `Write a shareable Year-in-Review story in clean Markdown.
Rules:
- Tone: ${toneGuide}
- Use ONLY the public sources provided below. Never mention or guess anything private.
- Include a short title, a 2-3 paragraph narrative arc (with turning points), 3-5 bulleted highlights, and a brief look ahead.
- Keep it concise (300-450 words) and ready to share.`;

  const userPrompt = `PUBLIC SOURCES ONLY:\n${formatSourcesForPrompt(publicSources)}\n\nYEAR-AHEAD THEME (optional context):\n${
    plan?.theme || "None yet"
  }`;

  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: false });
}
