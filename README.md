# Year-in-Review Analyst

A GenAI-powered assistant built with **Google Gemini (`gemini-2.5-flash`)** that turns a person's or team's year into honest, evidence-backed reflection—complete with interactive Q&A, conclusion reshaping, a realistic year-ahead plan, and a privacy-filtered shareable story.

## Connected Workflow

1. **Bring Your Year (Multi-Format Ingestion + Privacy Tagging)**
   - Upload `.txt`, `.md`, `.csv`, `.ics` (calendar exports), or `.json` files, paste notes/logs directly, or load a built-in sample dataset (`Solo Year` or `Team Retro`).
   - Mark any source as **Private** (or use inline `[PRIVATE]...[/PRIVATE]` / `#private` tags).
2. **Honest Insights & Evidence**
   - Gemini extracts **Patterns**, **Turning Points**, and **Blind Spots**, tying every claim to specific source quotes/rows.
   - Displays confidence badges (`high`, `medium`, `thin`) and an explicit **Honest Evidence Gaps** section when data is sparse.
3. **Ask Anything & Reshape Conclusions**
   - Ask open-ended questions (e.g., *"Which months drained me most, and why?"*) grounded in your sources.
   - Challenge or reshape any conclusion with your own context; Gemini re-evaluates and updates the insight in place.
4. **Realistic Year-Ahead Plan**
   - Converts your refined insights into **Keep Doing**, **Stop / Reduce**, **Start / Experiment**, **Guardrails**, and **90-Day Q1 Milestones**.
5. **Shareable Year-in-Review Story (Privacy-Safe)**
   - Deterministically strips all Private sources and inline private blocks before generating a shareable Markdown story, with an explicit privacy audit banner.

## GenAI Service Utilized

- **Google Gemini API (`gemini-2.5-flash`)** via `generativelanguage.googleapis.com` in [`src/gemini.js`](src/gemini.js) (and optional [`server.py`](server.py) `/api/gemini` proxy):
  - Structured JSON analysis of multi-format year data (`analyzeYear`)
  - Grounded conversational Q&A (`askYearQuestion`)
  - Interactive conclusion reshaping (`reshapeInsight`)
  - Realistic year-ahead planning (`generateYearPlan`)
  - Privacy-filtered narrative generation (`generateShareableStory`)

## Security & Accessibility

- **Zero hardcoded secrets**: API keys are entered at runtime (stored in `sessionStorage` only) or supplied via `GEMINI_API_KEY` env var on the optional Python proxy.
- **XSS prevention**: Zero `innerHTML` usage with user or AI content; all DOM rendering uses `textContent`.
- **HTTP security headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` in `server.py`.
- **Accessibility**: Semantic landmarks, skip link, keyboard-accessible drop zone, `aria-live` status regions, WCAG AA contrast, and `prefers-reduced-motion` support.

## Running Locally & Testing

```bash
# Run automated tests
python3 -m unittest discover -s tests -v

# Start local server (optional: export GEMINI_API_KEY=your_key)
python3 server.py
```

Open `http://127.0.0.1:8000` in your browser. For static hosting (e.g., GitHub Pages), deploy the repository root directly and paste your Gemini API key in the top bar.
