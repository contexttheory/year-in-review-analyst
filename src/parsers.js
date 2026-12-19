/**
 * Multi-format file & text parsers for Year-in-Review Analyst.
 * Normalizes CSV, ICS, JSON, Markdown, and plain text into compact,
 * evidence-addressable representations for Gemini analysis.
 */

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per file
const MAX_PREVIEW_CHARS = 12000;

/**
 * Validate file size and extension before reading.
 * @param {File} file
 * @returns {{ ok: boolean, error?: string }}
 */
export function validateFile(file) {
  const allowed = [".txt", ".md", ".csv", ".ics", ".json"];
  const lower = file.name.toLowerCase();
  const hasAllowedExt = allowed.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return { ok: false, error: `Unsupported file type: ${file.name}` };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, error: `${file.name} exceeds the 2 MB limit.` };
  }
  return { ok: true };
}

/**
 * Parse CSV text into headers, row count, and compact line-numbered records.
 * @param {string} raw
 * @returns {string}
 */
export function summarizeCsv(raw) {
  const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return "(empty CSV)";
  const header = lines[0];
  const rows = lines.slice(1);
  const maxRows = 120;
  const sampled = rows.slice(0, maxRows).map((r, i) => `Row ${i + 1}: ${r}`);
  const suffix = rows.length > maxRows ? `\n... (${rows.length - maxRows} additional rows omitted)` : "";
  return `CSV Columns: ${header}\nTotal Rows: ${rows.length}\n${sampled.join("\n")}${suffix}`;
}

/**
 * Parse iCalendar (.ics) text into compact VEVENT lines.
 * @param {string} raw
 * @returns {string}
 */
export function summarizeIcs(raw) {
  const events = [];
  const blocks = raw.split("BEGIN:VEVENT");
  for (let i = 1; i < blocks.length; i += 1) {
    const block = blocks[i].split("END:VEVENT")[0] || "";
    const dtStart = (block.match(/DTSTART[^:]*:([^\r\n]+)/) || [])[1] || "unknown-date";
    const summary = (block.match(/SUMMARY[^:]*:([^\r\n]+)/) || [])[1] || "Untitled Event";
    const desc = (block.match(/DESCRIPTION[^:]*:([^\r\n]+)/) || [])[1] || "";
    events.push(`[${dtStart}] ${summary}${desc ? ` — ${desc.slice(0, 120)}` : ""}`);
  }
  if (events.length === 0) return raw.slice(0, MAX_PREVIEW_CHARS);
  return `Calendar Events (${events.length}):\n${events.slice(0, 150).join("\n")}`;
}

/**
 * Parse JSON text into pretty-printed, bounded text.
 * @param {string} raw
 * @returns {string}
 */
export function summarizeJson(raw) {
  try {
    const parsed = JSON.parse(raw);
    return JSON.stringify(parsed, null, 2).slice(0, MAX_PREVIEW_CHARS);
  } catch {
    return raw.slice(0, MAX_PREVIEW_CHARS);
  }
}

/**
 * Normalize a raw source into a structured source object.
 * @param {{ id: string, title: string, type: string, rawText: string, isPrivate: boolean }} input
 */
export function normalizeSource(input) {
  const ext = (input.title.split(".").pop() || "").toLowerCase();
  let normalized = input.rawText.trim();
  let detectedType = input.type || "notes";

  if (ext === "csv" || detectedType === "csv") {
    detectedType = "csv";
    normalized = summarizeCsv(normalized);
  } else if (ext === "ics" || detectedType === "calendar") {
    detectedType = "calendar";
    normalized = summarizeIcs(normalized);
  } else if (ext === "json") {
    detectedType = "json";
    normalized = summarizeJson(normalized);
  } else if (normalized.length > MAX_PREVIEW_CHARS) {
    normalized = `${normalized.slice(0, MAX_PREVIEW_CHARS)}\n... (truncated for efficiency)`;
  }

  return {
    id: input.id,
    title: input.title.trim() || "Untitled Source",
    type: detectedType,
    rawText: input.rawText,
    normalizedText: normalized,
    isPrivate: Boolean(input.isPrivate),
    charCount: input.rawText.length,
  };
}
