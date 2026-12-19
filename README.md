# Year-in-Review Analyst

A GenAI-powered assistant built with **Google Gemini (`gemini-2.5-flash`)** and zero-dependency vanilla HTML/CSS/JS that turns a person's or team's year into honest, evidence-verified reflection—complete with a deterministic Jan–Dec coverage strip, slide-over citation drawer, inline conclusion reshaping, a realistic year-ahead plan, and a privacy-filtered shareable story.

## Architecture

```text
+-------------------------------------------------------------------+
| Browser (index.html, styles.css, app.js)                          |
|  1. Data & Privacy   -> src/parsers.js (CSV/ICS/JSON/MD/TXT)      |
|  2. Insights         -> src/coverage.js (Jan-Dec counts)          |
|                      -> src/validate.js (citation verification)   |
|  3. Ask & Challenge  -> inline & panel reshape + dirty flags      |
|  4. Year-Ahead Plan  -> 90-day grounded milestones                |
|  5. Shareable Story  -> src/privacy.js (deterministic redaction)  |
|  Offline Fallback    -> src/demo-results.js (pre-computed)        |
+-------------------------------+-----------------------------------+
                                | POST /api/gemini (same-origin)
                                v
+-------------------------------------------------------------------+
| Serverless Proxy (api/gemini.js on Vercel, or server.py locally)  |
|  - Reads process.env.GEMINI_API_KEY (or x-gemini-api-key)         |
|  - Pins model to gemini-2.5-flash, clamps maxOutputTokens         |
|  - Origin check, 250 KB cap, 20 req/10m per-IP rate limit, 30s    |
+-------------------------------+-----------------------------------+
                                | HTTPS (server-side x-goog-api-key)
                                v
                   Google Gemini 2.5 Flash API
```

## Privacy Model

- **Source-level & inline redaction (`src/privacy.js`)**: Any source marked **Private**, any `[PRIVATE]...[/PRIVATE]` block (including unclosed tags), and any `#private` line is deterministically stripped by `filterPublicSources()` before generating a Shareable Story.
- **Verifiable audit badge**: The UI displays the exact count of excluded private items (`0 bytes of private data sent`) computed from `filterPublicSources()`.
- **Note**: Private sources *are* included in Step 2 (Personal Insights) so you get honest self-reflection, and strictly excluded from Step 5 (Shareable Story).

## Security Model & Honest Limits

- **No hardcoded secrets**: `GEMINI_API_KEY` lives in server environment variables; optional user-supplied keys are stored in `sessionStorage` only and sent via `x-gemini-api-key` to `/api/gemini`.
- **Strict CSP & XSS defense**: `vercel.json` enforces `default-src 'self'; script-src 'self'; connect-src 'self'`. All DOM rendering uses `textContent` and `createElement`—zero `innerHTML` with user or AI content.
- **Proxy guardrails (`api/gemini.js`)**: Enforces `POST`-only, JSON content-type, 250 KB max body, strict request-shape allowlist, `Origin` check, 30s `AbortController` timeout, and generic error messages that never echo keys or upstream internals.
- **Known security limits**: In-memory per-IP rate limiting (20 req / 10 min) resets across serverless cold starts or separate edge instances; `x-forwarded-for` can be spoofed outside Vercel's trusted edge.

## Deploying to Vercel

1. Push this repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Set **Framework Preset** to **Other** (no build command or output directory needed).
4. Add Environment Variable: `GEMINI_API_KEY` = your Google AI Studio key.
5. Click **Deploy**.

If `GEMINI_API_KEY` is not set (or the API is rate-limited/unreachable), the app automatically falls back to **Demo Mode** (`src/demo-results.js`) with a visible `"Demo mode: pre-computed example"` badge—never faking live AI results.

## Running Tests

```bash
# Zero-dependency Node test suite (Node 18+)
npm test

# Python server, security, and static asset tests
python3 -m unittest discover -s tests -v
```

## Known Limitations

- Node (`node --test`) is required to run `tests/core.test.mjs` and `tests/proxy.test.mjs`; Python 3.9+ is required for `tests/test_app.py` and `server.py`.
- Custom-file analysis in Demo Mode provides a structural preview only; full semantic synthesis on custom files requires a live Gemini API key.
- Static-only hosts without serverless functions (like GitHub Pages) cannot serve `/api/gemini`; deploy to **Vercel** for full live proxy support.
