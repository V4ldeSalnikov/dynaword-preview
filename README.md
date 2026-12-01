# Dynaword explorer

One application serves two versions from the same data and comparison components:

- `/visual/`: public visual exploration, with no paid model calls.
- `/chat/`: the same explorer plus Ask Dynaword, protected by a shared password.
- Add `?study=1` before the hash to show researcher controls, e.g. `/visual/?study=1#compare`.

## Access and usage protection

The server checks the password and issues an eight-hour signed session in a Secure,
HttpOnly, SameSite=Strict cookie. Both the chat page and `/api/chat` enforce access;
hiding the interface is not the security boundary. Changing `CHAT_PASSWORD` or
`CHAT_SESSION_SECRET` invalidates outstanding sessions. Lock chat clears the browser cookie.

Runtime secrets are configured in Sites: `OPENROUTER_API_KEY`, `CHAT_PASSWORD`, and
`CHAT_SESSION_SECRET` (at least 32 characters). Never put them in VITE variables,
source code, `.openai/hosting.json`, or a client bundle. The example environment file
lists names only. Publication must happen after secrets are configured.

D1 provides persistent, atomic usage limits:

| Limit | Default |
| --- | ---: |
| Chat requests across all visitors per UTC day | 100 |
| Chat requests per session per UTC hour | 20 |
| Chat requests per IP bucket per UTC hour | 40 |
| Chat requests per fixed 30-day window | 1,000 |
| Login attempts per IP bucket per 15 minutes | 10 |
| Login attempts across the site per hour | 200 |
| Model output tokens per request | 2,048 |

Set `CHAT_DAILY_LIMIT`, `CHAT_HOURLY_SESSION_LIMIT`, and `CHAT_MONTHLY_LIMIT` to change
limits; zero disables that quota's paid requests. The monthly window is a fixed
30-day period, not a calendar month. Failed provider attempts still count. Hashed
IP/session buckets bound database storage; collisions may conservatively share a
quota. Opening another browser cannot bypass the global caps. D1 failures deny paid
requests. No prompts or raw IP addresses are stored in D1. These are request caps,
not a dollar guarantee; an OpenRouter key credit limit is an independent billing cap.

## Source layout

- `src/`: shared React visual explorer, chat display and optional study logger.
- `worker/router.js`: public asset routing and the protected chat entry point.
- `worker/access.js`: sessions, login throttling and persistent request limits.
- `worker/api.js`: validated, authenticated OpenRouter requests.
- `worker/chat/`: server-only chart planning and grounded answer resolution.
- `public/data/corpora.json`: the single frozen catalog used by both client and server.
- `drizzle/`: deployment migrations for D1.
- `docs/iterations.md`: source history and the preserved study revision.

The configured model is `deepseek/deepseek-v4.1-flash-1017`, temperature 0, reasoning
disabled, max_tokens 2048, DeepInfra FP8 routing without provider fallbacks. Numerical
chart values are computed from the catalog, rather than supplied by the LLM.

## Build and verification

Use Node.js 24 and run `npm ci`, `npm run build`, then `npm test`.
The tests use SQLite to exercise authentication, session expiry, concurrent quota
updates, failure handling and the existing chart follow-up calculations. They do
not call a paid model. Build output is a self-contained Worker at `dist/server/index.js`.

For local preview, run `node scripts/local-server.mjs` in a terminal and provide one
JSON line through its hidden stdin with `CHAT_PASSWORD`, `CHAT_SESSION_SECRET`, and
optionally `OPENROUTER_API_KEY`. The local database is in memory. Open
`http://127.0.0.1:8787/visual/`. Password cookies require HTTPS in production; loopback
preview relies on the browser's localhost secure-context support.

The Sites workflow packages the Worker and applies the committed D1 migration.
Deploy the password-protected revision before changing the platform audience to
public. Retain the existing Site project ID in `.openai/hosting.json`.

`node scripts/check-api.mjs <origin>` is an optional paid integration check covering
eight study tasks / twelve chart turns. It reads a JSON object with `password` from
hidden stdin. Run it only when model calls are intended, not as the normal test suite.

## Study mode

Study controls are opt-in through `?study=1`. Keep one active study tab. Reset the
interface between independent tasks; preserve state for task 4's two parts. F8 starts
or finishes a task. Practice, task wording and manual correctness scoring are in the
experiment pack. The protocol is unchanged, but access is now password-based.

Logs stay in browser localStorage and are not uploaded. Export CSV and JSON after
each block. UI actions include button/link activation and filter changes; pointer
clicks and chat sends are separate counts. Time includes thinking, typing, model
waiting and corrections. Chat questions and relevant conversation context are sent
to OpenRouter and its provider. Do not enter personal or confidential material.
