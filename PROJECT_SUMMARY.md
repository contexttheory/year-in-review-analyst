# Year-in-Review Analyst — Project Summary

## What It Is
**Year-in-Review Analyst** is a GenAI-powered reflection assistant that turns a person's or team's raw year-end artifacts (journal notes, `.ics` calendar exports, expense/activity `.csv` files, `.json` logs, and retrospectives) into an honest, evidence-tied review.

Unlike generic summarization tools, it:
- Ties every **Pattern**, **Turning Point**, and **Blind Spot** to **verifiable verbatim quotes** from the uploaded sources.
- Computes **Jan–Dec evidence coverage** deterministically and explicitly admits when data is thin or missing.
- Lets users **ask follow-up questions** and **challenge or reshape conclusions** inline, propagating updates into the **Year-Ahead Plan** and **Shareable Story**.
- Enforces **deterministic privacy filtering** so anything marked `Private` (or tagged `[PRIVATE]...[/PRIVATE]` / `#private`) is excluded before generating the shareable story.

---

## Tech Stack & Services Used

| Layer | Technology / Service | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Vanilla HTML5, CSS3, ES Modules (`index.html`, `styles.css`, `app.js`, `src/*`) | Zero-build, zero-dependency 5-step workflow UI |
| **Generative AI** | Google Gemini API (`v1beta` `generateContent`) | Structured JSON analysis, grounded Q&A, conclusion reshaping, planning, and story generation |
| **Models Used** | `gemini-3.8-flash` (primary) with automatic fallback to `gemini-3.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.0-flash` | Resilient inference across rate limits (`429`), `404`, and timeouts |
| **Backend Proxy** | Vercel Serverless Function (`api/gemini.js`, Node.js) + `server.py` (Python 3 stdlib for local dev) | Secures `GEMINI_API_KEY`, pins models, enforces rate limits, size caps, and origin checks |
| **Hosting & Security** | Vercel (`vercel.json`) | Strict CSP (`connect-src 'self'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` |
| **Testing** | Node built-in test runner (`node:test`) + Python `unittest` | Unit tests for parsers, privacy redaction, coverage, citation validation, proxy security, and static hygiene |

---

## Project Structure

- `index.html` — Semantic 5-step application shell, header key disclosure, and slide-over evidence drawer.
- `styles.css` — Light/dark (`prefers-color-scheme`) editorial theme, responsive layout, print/PDF stylesheet, reduced-motion support.
- `app.js` — Client state management, DOM rendering (`textContent`/`createElement` only, no `innerHTML`), keyboard navigation, and drawer focus trap.
- `api/gemini.js` — Zero-dependency Vercel serverless proxy (`GET` health check + `POST` validated Gemini proxy).
- `vercel.json` — Security headers, strict CSP, and 60s `maxDuration` for `api/gemini.js`.
- `src/gemini.js` — Frontend API client with backoff retries, JSON repair retry, and direct fallback on static hosts.
- `src/parsers.js` — Multi-format ingestion (`.txt`, `.md`, `.csv`, `.ics`, `.json`) handling BOM, CRLF, quoted CSV cells/newlines, and folded ICS lines.
- `src/coverage.js` — Pure Jan–Dec monthly entry counter and gap detector.
- `src/validate.js` — Schema validator and verbatim citation verifier (downgrades unverified insights to `thin` confidence).
- `src/privacy.js` — Deterministic redaction of `Private` sources, `[PRIVATE]...[/PRIVATE]` blocks, and `#private` lines.
- `src/samples.js` & `src/demo-results.js` — Built-in Solo Year and Team Retro datasets with verified offline Demo Mode outputs.
- `tests/` — `core.test.mjs`, `proxy.test.mjs`, and `test_app.py`.

---

## Security & Privacy Highlights
- **No hardcoded secrets**: `GEMINI_API_KEY` is stored in Vercel environment variables; optional user keys stay in `sessionStorage` only.
- **XSS prevention**: Zero `innerHTML` usage with user or AI content.
- **Abuse protection**: `POST`-only inference, 250 KB payload cap, strict request-shape allowlist, 20 req/10 min per-IP rate limit, 12s per-model timeout, and generic error masking.
- **Privacy guarantee**: Private items are stripped deterministically in `src/privacy.js` before any Shareable Story request leaves the browser.
