import test from "node:test";
import assert from "node:assert/strict";

import { computeCoverage } from "../src/coverage.js";
import { DEMO_RESULTS } from "../src/demo-results.js";
import { formatSourcesForPrompt } from "../src/gemini.js";
import { normalizeSource, parseCsvRows, summarizeIcs, summarizeJson, validateFile } from "../src/parsers.js";
import { filterPublicSources, redactInlinePrivate } from "../src/privacy.js";
import { SAMPLE_DATASETS } from "../src/samples.js";
import { validateAnalysis } from "../src/validate.js";

test("parsers: CSV handles quoted commas, quoted newlines, BOM, CRLF, empty, and ragged rows", () => {
  const csv = '\uFEFFdate,note,amount\r\n"2026-03-01","Lunch, coffee\nand snack",18\r\n2026-04-02,Book\r\n';
  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[1][1], "Lunch, coffee\nand snack");
  assert.equal(rows[2].length, 2); // ragged row preserved

  const empty = normalizeSource({ id: "1", title: "empty.csv", rawText: "" });
  assert.equal(empty.normalizedText, "(empty CSV)");
});

test("parsers: ICS handles folded lines, all-day events, and malformed input", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "DTSTART;VALUE=DATE:20260504",
    "SUMMARY:All-day offsite",
    "DESCRIPTION:Line one",
    "  and folded line two",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const out = summarizeIcs(ics);
  assert.match(out, /\[20260504\] All-day offsite — Line one and folded line two/);

  const malformed = summarizeIcs("NOT A VALID ICS FILE");
  assert.equal(malformed, "NOT A VALID ICS FILE");
});

test("parsers: JSON handles nested and invalid JSON, MD/TXT, and oversized file validation", () => {
  const nested = summarizeJson('{"a":{"b":[1,2]}}');
  assert.match(nested, /"b": \[/);
  assert.equal(summarizeJson("{bad json"), "{bad json");

  const okFile = validateFile({ name: "notes.md", size: 1024 });
  assert.equal(okFile.ok, true);
  const bigFile = validateFile({ name: "huge.txt", size: 3 * 1024 * 1024 });
  assert.equal(bigFile.ok, false);
});

test("privacy: strips Private sources, [PRIVATE] blocks (multiline/unclosed), and #private lines", () => {
  const inline = redactInlinePrivate(
    "Public line\n[private]Secret\nMultiline[/PRIVATE]\nAnother #PRIVATE line\n[PRIVATE]Unclosed secret"
  );
  assert.equal(inline.cleanText, "Public line");
  assert.equal(inline.redactedCount, 3);

  const sources = [
    normalizeSource({
      id: "1",
      title: "public.md",
      rawText: "Shipped v1\nSalary note #private",
      isPrivate: false,
    }),
    normalizeSource({
      id: "2",
      title: "secret.txt",
      rawText: "Confidential medical info",
      isPrivate: true,
    }),
  ];

  const { publicSources, excludedSourcesCount, redactedInlineCount } = filterPublicSources(sources);
  assert.equal(excludedSourcesCount, 1);
  assert.equal(redactedInlineCount, 1);

  const promptPayload = formatSourcesForPrompt(publicSources);
  assert.doesNotMatch(promptPayload, /Confidential medical info/);
  assert.doesNotMatch(promptPayload, /Salary note/);
  assert.match(promptPayload, /Shipped v1/);
});

test("coverage: handles empty data, single month, Dec/Jan boundaries, timezone edges, thin months, missing types", () => {
  const emptyCov = computeCoverage([]);
  assert.equal(emptyCov.missingMonths.length, 12);
  assert.equal(emptyCov.missingSourceTypes.length, 4);

  const boundarySources = [
    normalizeSource({
      id: "1",
      title: "journal.md",
      type: "journal",
      rawText: "2026-01-01T00:30:00Z New year start\n2026-12-31 Year end",
    }),
  ];
  const cov = computeCoverage(boundarySources);
  assert.equal(cov.monthlyCounts[0].count, 1); // Jan (not shifted to Dec by TZ)
  assert.equal(cov.monthlyCounts[11].count, 1); // Dec
  assert.ok(cov.thinMonths.includes("Jan"));
  assert.ok(cov.thinMonths.includes("Dec"));
  assert.ok(cov.missingSourceTypes.includes("calendar"));
  assert.ok(cov.missingSourceTypes.includes("expenses"));
  assert.ok(cov.missingSourceTypes.includes("retro"));
});

test("validate: verifies real quotes, flags fabricated quotes, and downgrades confidence to thin", () => {
  const sources = [
    normalizeSource({
      id: "1",
      title: "notes.md",
      rawText: "Mar 24: Exhausted. Worked 3 weekends straight.",
    }),
  ];

  const raw = {
    overallSummary: "Summary",
    evidenceGaps: [],
    patterns: [
      {
        id: "p1",
        title: "Real pattern",
        insight: "Worked weekends",
        confidence: "high",
        evidence: [{ source: "notes.md", quote: "Mar 24: Exhausted.   Worked 3 weekends straight." }],
      },
      {
        id: "p2",
        title: "Hallucinated pattern",
        insight: "Made up",
        confidence: "high",
        evidence: [{ source: "notes.md", quote: "This quote does not exist" }],
      },
    ],
    turningPoints: [],
    blindSpots: [],
  };

  const { validatedAnalysis, verifiedCitations, totalCitations } = validateAnalysis(raw, sources);
  assert.equal(verifiedCitations, 1);
  assert.equal(totalCitations, 2);
  assert.equal(validatedAnalysis.patterns[0].confidence, "high");
  assert.equal(validatedAnalysis.patterns[1].evidence[0].verified, false);
  assert.equal(validatedAnalysis.patterns[1].confidence, "thin");
});

test("demo-results: all sample citations verify 100% against sample datasets", () => {
  for (const key of ["solo", "team"]) {
    const sources = SAMPLE_DATASETS[key].map((item, i) => normalizeSource({ id: `${key}_${i}`, ...item }));
    const { verifiedCitations, totalCitations } = validateAnalysis(DEMO_RESULTS[key].analysis, sources);
    assert.ok(totalCitations > 0);
    assert.equal(verifiedCitations, totalCitations, `Unverified citation in ${key} demo results`);
  }
});
