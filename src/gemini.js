/**
 * Gemini API client for Year-in-Review Analyst.
 * Calls same-origin /api/gemini proxy by default (CSP connect-src 'self' compliant),
 * with optional user-provided key via x-gemini-api-key header, exponential backoff
 * retries on 429/5xx, and one-shot JSON repair retry on malformed JSON responses.
 */

const PROXY_ENDPOINT = "/api/gemini";
const MAX_RETRIES = 2;

export class ApiUnavailableError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiUnavailableError";
    this.status = status;
  }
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseJsonWithRepair(text) {
  try {
    return JSON.parse(text);
  } catch {
    const cleaned = text
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/, "")
      .trim();
    return JSON.parse(cleaned);
  }
}

async function fetchProxyWithBackoff(payload, apiKey) {
  const headers = { "Content-Type": "application/json" };
  const trimmedKey = apiKey ? apiKey.trim() : "";
  if (trimmedKey) {
    headers["x-gemini-api-key"] = trimmedKey;
  }

  let lastStatus = 0;
  let lastMessage = "AI service unavailable.";

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    let response;
    try {
      response = await fetch(PROXY_ENDPOINT, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
    } catch {
      lastStatus = 0;
      lastMessage = "Network error reaching /api/gemini.";
      if (attempt < MAX_RETRIES) {
        await sleep(350 * 2 ** attempt);
        continue;
      }
      throw new ApiUnavailableError(lastMessage, lastStatus);
    }

    lastStatus = response.status;
    if (response.ok) {
      return response.json();
    }

    let errPayload = {};
    let rawErrText = "";
    try {
      rawErrText = await response.text();
      errPayload = JSON.parse(rawErrText);
    } catch {
      errPayload = {};
    }
    const detail = errPayload.error || rawErrText.slice(0, 200) || response.statusText || "Unknown error";
    lastMessage = `POST /api/gemini failed (${response.status}): ${detail}`;
    console.error("[Year-in-Review]", lastMessage);

    // Retry on 429 or 5xx (except 501/503 unconfigured)
    const isTransient = response.status === 429 || (response.status >= 500 && response.status !== 501 && response.status !== 503);
    if (isTransient && attempt < MAX_RETRIES) {
      const retryAfter = Number(response.headers.get("Retry-After"));
      const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 4000)
        : 400 * 2 ** attempt;
      await sleep(delayMs);
      continue;
    }

    if (response.status === 404 || response.status === 405 || response.status === 429 || response.status >= 500) {
      // On static hosts (404/405 for /api/gemini), if the user supplied their own key, try direct Gemini REST
      if ((response.status === 404 || response.status === 405) && trimmedKey) {
        const directModels = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
        let directRes = null;
        for (const model of directModels) {
          const cleanModel = String(model).replace(/^models\//, "");
          const directUrl = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent`;
          directRes = await fetch(directUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": trimmedKey,
            },
            body: JSON.stringify(payload),
          });
          if (directRes.status !== 404 && directRes.status !== 429) break;
        }
        if (directRes && directRes.ok) {
          return directRes.json();
        }
        let directMsg = `HTTP ${directRes?.status || "error"}`;
        try {
          const directText = await directRes.text();
          const directJson = JSON.parse(directText);
          directMsg = directJson?.error?.message || directText.slice(0, 300) || directMsg;
        } catch {
          // keep status
        }
        const fullMsg = `Direct Gemini failed (${directRes?.status || "error"}): ${directMsg}`;
        console.error("[Year-in-Review]", fullMsg);
        throw new Error(fullMsg);
      }
      throw new ApiUnavailableError(lastMessage, response.status);
    }
    throw new Error(lastMessage);
  }

  throw new ApiUnavailableError(lastMessage, lastStatus);
}

/**
 * Execute a Gemini call via /api/gemini, with one-shot JSON repair retry if needed.
 * @param {{ apiKey?: string, systemInstruction: string, userPrompt: string, expectJson?: boolean, maxOutputTokens?: number }} opts
 */
async function callGemini({ apiKey = "", systemInstruction, userPrompt, expectJson = false, maxOutputTokens = 2048 }) {
  const payload = {
    systemInstruction: {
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
      maxOutputTokens,
      ...(expectJson ? { responseMimeType: "application/json" } : {}),
    },
  };

  const data = await fetchProxyWithBackoff(payload, apiKey);
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("AI returned an empty response.");
  }

  if (!expectJson) {
    return text;
  }

  try {
    return parseJsonWithRepair(text);
  } catch {
    // One-shot JSON repair retry
    const repairPayload = {
      systemInstruction: {
        parts: [{ text: "Fix the malformed JSON below and return ONLY valid JSON matching the requested schema." }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: `Malformed output:\n${text}` }],
        },
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens,
        responseMimeType: "application/json",
      },
    };
    const repairedData = await fetchProxyWithBackoff(repairPayload, apiKey);
    const repairedText = repairedData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    return parseJsonWithRepair(repairedText);
  }
}

/**
 * Step 2: Analyze all ingested sources into structured, evidence-tied insights.
 */
export async function analyzeYear(apiKey, sources, coverageSummary = null) {
  const systemInstruction = `You are an honest, perceptive Year-in-Review Analyst.
Rules:
1. Base EVERY insight strictly on the user's provided sources. Never invent dates, numbers, or events.
2. Tie every pattern, turning point, and blind spot to specific evidence (source title + exact verbatim quote or row/date).
3. If data for a period or claim is sparse or missing, set confidence to "thin" and plainly admit what is missing in evidenceGaps.
4. Your evidenceGaps MUST agree with the deterministic coverage summary provided.
5. Return ONLY valid JSON matching this exact schema:
{
  "overallSummary": "2-3 sentence honest synthesis",
  "evidenceGaps": ["Plain admission of where data is thin or missing"],
  "patterns": [
    {
      "id": "p1",
      "title": "Short pattern title",
      "insight": "Clear explanation",
      "confidence": "high" | "medium" | "thin",
      "evidence": [{ "source": "filename", "quote": "exact verbatim snippet or row" }]
    }
  ],
  "turningPoints": [
    {
      "id": "t1",
      "title": "Short turning point title",
      "insight": "What shifted and why it mattered",
      "confidence": "high" | "medium" | "thin",
      "evidence": [{ "source": "filename", "quote": "exact verbatim snippet or row" }]
    }
  ],
  "blindSpots": [
    {
      "id": "b1",
      "title": "Short blind spot title",
      "insight": "Honest, constructive observation of what may be overlooked",
      "confidence": "high" | "medium" | "thin",
      "evidence": [{ "source": "filename", "quote": "exact verbatim snippet or row" }]
    }
  ]
}`;

  const coverageBlock = coverageSummary
    ? `\n\nDETERMINISTIC COVERAGE SUMMARY:\n${JSON.stringify(coverageSummary)}`
    : "";

  const userPrompt = `Analyze the following year-in-review sources:${coverageBlock}\n\n${formatSourcesForPrompt(sources)}`;
  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: true, maxOutputTokens: 1600 });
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

  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: false, maxOutputTokens: 1200 });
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

  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: true, maxOutputTokens: 1000 });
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
  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: true, maxOutputTokens: 1500 });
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

  return callGemini({ apiKey, systemInstruction, userPrompt, expectJson: false, maxOutputTokens: 1200 });
}
