/**
 * Stage B Quote Verification (pure functions, no DOM).
 * Verifies every candidate exact_quote is a literal substring of its source record
 * after normalizing whitespace and curly/straight quotes.
 */

export function normalizeQuoteText(str) {
  return String(str || "")
    .replace(/\uFEFF/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Verify candidate evidence items against normalized Stage A records.
 * Drops any quote that fails literal substring verification.
 * @param {Array<{ record_id?: string, exact_quote?: string, why_it_matters?: string }>} candidateEvidence
 * @param {Array<{ id: string, source: string, date: string, month: string, text: string }>} records
 */
export function verifyQuotes(candidateEvidence = [], records = []) {
  const byId = new Map(records.map((r) => [r.id, r]));
  const verifiedEvidence = [];
  let droppedCount = 0;
  const totalCount = Array.isArray(candidateEvidence) ? candidateEvidence.length : 0;

  if (!Array.isArray(candidateEvidence)) {
    return { verifiedEvidence: [], droppedCount: 0, verifiedCount: 0, totalCount: 0 };
  }

  for (const item of candidateEvidence) {
    const rawQuote = String(item?.exact_quote || "").trim();
    const normQuote = normalizeQuoteText(rawQuote);
    if (!normQuote || normQuote.length < 4) {
      droppedCount += 1;
      continue;
    }

    let matchedRecord = item?.record_id ? byId.get(String(item.record_id)) : null;
    if (matchedRecord) {
      const normRecord = normalizeQuoteText(matchedRecord.text);
      if (!normRecord.toLowerCase().includes(normQuote.toLowerCase())) {
        matchedRecord = null;
      }
    }

    if (!matchedRecord) {
      // Fallback: check if exact quote exists verbatim in any record
      matchedRecord = records.find((r) =>
        normalizeQuoteText(r.text).toLowerCase().includes(normQuote.toLowerCase())
      ) || null;
    }

    if (!matchedRecord) {
      droppedCount += 1;
      continue;
    }

    verifiedEvidence.push({
      record_id: matchedRecord.id,
      source: matchedRecord.source,
      date: matchedRecord.date,
      month: matchedRecord.month,
      exact_quote: rawQuote,
      quote: rawQuote,
      why_it_matters: String(item?.why_it_matters || ""),
      verified: true,
    });
  }

  return {
    verifiedEvidence,
    droppedCount,
    verifiedCount: verifiedEvidence.length,
    totalCount,
  };
}
