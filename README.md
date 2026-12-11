# Is This Legit?

**Real-time scam, dark-pattern, and phishing detection for any web page.**

Is This Legit? is a Manifest V3 browser extension backed by a Node.js analysis
API. The content script extracts page signals (copy, forms, reviews, prices,
links), the backend blends deterministic heuristics with an LLM pass, and the
popup shows a single 0–100 trust score with the evidence behind it.

This repository contains three deliverable pieces:

| Path | What it is | Stack |
|---|---|---|
| [`extension/`](extension) | Loadable MV3 extension (no build step) | Vanilla JS, IndexedDB |
| [`backend/`](backend) | Analysis API | Node.js 18+, Express 4 |
| [`website/`](website) | Marketing site and docs | Next.js 16, React 19, Tailwind CSS 4 |

---

## Features

- **Composite trust score (0–100)** — heuristic signals and the LLM verdict are
  blended so neither one dominates.
- **Dark-pattern detection** — fake countdowns, scarcity messaging, pre-checked
  consent, guilt-trip opt-outs, and similar pressure tactics.
- **Domain intelligence** — WHOIS age/registrar, certificate presence, and
  lookalike-domain matching against popular brands.
- **Threat-intel lookups** — PhishTank, Google Safe Browsing, and URLhaus are
  queried in parallel; a match short-circuits the score.
- **Credential-form analysis** — flags password/SSN/passport fields and forms
  posting cross-origin.
- **LLM enrichment with model fallback** — Groq-hosted models, ordered by a
  resolved preference list, with per-model retries and a live model catalogue.
- **Local-only history** — reports and warnings live in IndexedDB; nothing is
  synced anywhere.
- **Configurable behaviour** — backend URL, API key, warning threshold,
  auto-scan, and notifications are all editable from the options page.

---

## Prerequisites

- Node.js **18+** (tested on Node 24)
- Chrome or any Chromium-based browser, for the extension
- API keys are optional; the backend degrades gracefully when a provider key is
  absent (each module returns "unknown" rather than failing the request)

---

## Quick start

### 1. Backend

```bash
cd backend
npm ci                       # or: npm install
cp .env.example .env         # Windows: copy .env.example .env
# set GROQ_API_KEY (required for LLM analysis); everything else is optional
npm start                    # -> http://localhost:3001
```

Verify it is alive:

```bash
curl http://localhost:3001/health
# {"status":"ok","version":"1.0.0","timestamp":"..."}
```

### 2. Extension

1. Open `chrome://extensions/`
2. Enable **Developer mode**
3. **Load unpacked** → select the `extension/` directory (not `dist/`; there is
   no build step)
4. Open the extension's **Options** page and confirm the backend URL
   (`http://localhost:3001` by default) and, if you set `ITL_API_KEY`, the key

### 3. Website (optional)

```bash
cd website
npm ci
npm run build && npm start   # or: npm run dev
```

---

## Environment variables (`backend/.env`)

| Variable | Required | Default | Purpose |
|---|:--:|---|---|
| `GROQ_API_KEY` | yes | — | Groq API key used for the LLM analysis pass |
| `GROQ_MODEL` | no | auto | Pin one model; empty means auto-select |
| `GROQ_MODEL_FALLBACK_ENABLED` | no | `true` | Fall through the model list on failure |
| `GROQ_MODEL_DISCOVERY` | no | `true` | Fetch the live model catalogue at startup |
| `GROQ_MODEL_SKIP_DEPRECATED` | no | `false` | Skip deprecated models in the fallback chain |
| `GROQ_MODEL_MAX_RETRIES` | no | `3` | Retries per model before moving on |
| `MODEL_CACHE_TTL_MS` | no | `3600000` | Model-catalogue cache lifetime |
| `GOOGLE_API_KEY` | no | — | Google Safe Browsing key |
| `PHISHTANK_KEY` | no | — | PhishTank API key |
| `URLHAUS_KEY` | no | — | abuse.ch URLhaus key |
| `PORT` | no | `3001` | API listen port |
| `ITL_API_KEY` | no | — | When set, `/api/*` requires this key |
| `EXTENSION_ID` | no | — | Locks CORS to one extension ID |
| `ALLOW_LOCALHOST` | no | `true` | Allow `http://localhost:*` origins (set `false` in production) |

The website needs no environment variables.

---

## Scripts

### `backend/`

| Script | Description |
|---|---|
| `npm start` | Start the API server |
| `npm run dev` | Start with nodemon auto-reload |
| `npm test` | `node test-analyze.js` — POSTs a synthetic scam page to a **running** backend and prints the verdict |

### `website/`

| Script | Description |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |

The extension has no build step — the source in `extension/` is the artifact.

---

## API

Base URL: the backend origin (default `http://localhost:3001`).

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/analyze` | Full page analysis |
| `GET` | `/health` | Liveness probe |

**Authentication** — when `ITL_API_KEY` is set, `/api/*` requires either
`X-ITL-Key: <key>` or `Authorization: Bearer <key>`. Comparison is
constant-time. `/health` is always open.

**Rate limit** — 20 requests per minute per (IP, auth-state) pair, with
`429` on exhaustion.

**Request**

```json
{
  "url": "https://example-suspicious-shop.ru",
  "domain": "example-suspicious-shop.ru",
  "title": "MEGA SALE - iPhone 15 Pro for $19!!!",
  "hasSSL": false,
  "bodyText": "LIMITED TIME ONLY! ...",
  "reviews": ["Amazing product! Best ever! 5 stars!"],
  "prices": ["$19.99"],
  "formFields": ["text:ssn", "email:email"],
  "darkPatterns": ["Fake scarcity messaging"],
  "links": []
}
```

**Response**

```json
{
  "score": 18,
  "verdict": "high_risk",
  "summary": "Newly registered domain, credential-harvesting form, and urgency copy.",
  "flags": ["Domain registered 12 days ago", "Form collects SSN"],
  "domain": { "age_days": 12, "registrar": "..." },
  "analysisMs": 842
}
```

---

## How it fits together

```
 content.js                      background.js                     backend
 ───────────                     ─────────────                     ───────
 DOM scrape          ──────►  IndexedDB cache        ──────►  POST /api/analyze
 dark patterns               chrome.storage config            ├─ heuristics.js
 forms / reviews             badge + notifications            ├─ domain.js (WHOIS)
 links / prices                                               ├─ phishtank.js
                                                              ├─ safebrowsing.js
 popup.html ◄──── score, flags, recommendations ◄────          ├─ urlhaus.js
                                                              └─ llm.js (Groq)
```

---

## Security posture

- **Constant-time API-key check** — `crypto.timingSafeEqual` with length padding
  so a wrong-length key cannot leak through timing.
- **Helmet + strict CSP** on the API, `2 MB` JSON body cap, global error handler
  that never echoes internal messages.
- **Origin allow-list** — CORS accepts the configured extension ID, any
  `chrome-extension://`/`moz-extension://` origin in permissive mode, and
  `localhost` only while `ALLOW_LOCALHOST` is on.
- **No secret in the client** — the extension never holds a provider key; it
  only ever talks to your backend.
- **Dependency hygiene** — `npm audit` is clean in `website/` and `backend/`
  (see the CI workflow for the current gate).

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Extension loads but the popup says "backend unreachable" | Backend not running, or the options page points somewhere else. Check `curl http://localhost:3001/health` |
| `401 Unauthorized` from the backend | `ITL_API_KEY` is set but the extension has no key configured |
| `403` / CORS error in the service worker console | `EXTENSION_ID` set to a different ID than the loaded extension |
| Score is always "unknown" | `GROQ_API_KEY` missing — heuristic-only scoring is expected |
| `npm test` in `backend/` reports a fetch failure | Start the server first (`npm start`) in another terminal |
| Tailwind classes missing in the website build | Build with `npm run build` in `website/`; the PostCSS pipeline uses `@tailwindcss/postcss` (Tailwind 4) |

---

## Contributing

Issues and pull requests are welcome. Keep changes focused, run
`npm run build` (website) and `npm run lint`/`npm test` where a script exists,
and describe the failure mode you are fixing.

## License

MIT — see [LICENSE.md](LICENSE.md).
