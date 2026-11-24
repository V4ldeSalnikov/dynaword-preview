# Dynaword comparative study

Two routes use the same frozen data and visual controls: `/visual/` (A) and `/chat/` (B, with Ask Dynaword). The Site is owner-private for supervised sessions on the researcher's computer. The original GitHub Pages repositories are unchanged.

The server calls OpenRouter with `deepseek/deepseek-v4.1-flash-1017`, temperature 0, reasoning disabled, max_tokens 2048, and DeepInfra FP8 provider routing with fallbacks disabled. `OPENROUTER_API_KEY` is a secret in the Sites runtime, never in the client. The platform's private access boundary protects this API. Do not make the site public without adding durable server-side authorization and quota controls; the per-minute in-memory limiter is only a secondary convenience.

Chart planning and resolution retain the corrected hosted-benchmark snapshot. Pre-study checks identified a domain-percentage ambiguity; the study adds general denominator instructions to the planner and routes natural 'which has more' statistics questions to it. A deployed follow-up check also exposed an unsolicited change from counts to percentages. The wrapper now preserves the prior metric, scale, languages and format for unambiguous domain-only follow-ups, and computes the filtered answer from the catalog. Explicit unit changes remain model-planned. These are documented integration revisions, not a rerun of the model benchmark. Both conditions use the identical `public/data/corpora.json` snapshot. Generated chart values are computed from that data; the model does not invent the numbers.

## Run the experiment

Use the accompanying experiment PDF. Set a pseudonymous participant ID and task in Researcher controls. Reset the interface between independent tasks, close the controls, and scroll to the comparison view before presenting the card. F8 starts or finishes recording from anywhere on the page. Keep one active study tab; do not open both conditions simultaneously during a timed task. Preserve chat state for the two parts of task 4.

Logs remain in this browser's localStorage. Export CSV and full JSON for the participant after each block; they contain that participant's tasks from both conditions. They are not uploaded to a research database. Chat questions and the last two relevant exchanges are sent to OpenRouter and the model provider. Do not enter names, personal records or confidential research material. Recording consent is obtained before starting.

UI actions count button/link/summary activation and filter changes. Raw pointer clicks are separate; keyboard activation is included in UI actions. Chat sends are a separate count, including Enter submissions. Researcher controls are excluded. End-to-end task time includes thinking, typing, waiting and corrections. Chat latency includes the endpoint request and is not subtracted from task time. Exported 'submitted' is not a correctness judgement; score the answer manually using the PDF.

## Build and checks

`npm run build` compiles TypeScript and Vite, then embeds static assets and the API in the Worker. `npm test` checks shared routes, secret isolation and request validation. `node scripts/check-api.mjs <origin>` exercises eight tasks / twelve chart turns with independent data-derived expected values; these are developer smoke checks, not participant results. The full API check must be run only with authorized credentials. Local preview credentials are supplied through hidden stdin to `scripts/local-server.mjs`, never written to a file.

Study source derives from V4ldeSalnikov/dynaword-preview at a85f0f2, with the hosted-integration-v3 benchmark snapshot for server calculations. Preserve this version during data collection; pilot before the first participant and record any protocol changes.
