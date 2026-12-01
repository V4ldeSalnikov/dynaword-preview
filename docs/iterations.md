# Website iterations

## Active application

This repository maintains one frontend with two routes: `/visual/` and `/chat/`.
They share `public/data/corpora.json` and the same comparison components. Chat planning
and answer calculation live only in `worker/chat/`; the browser contains a response
type and presentation code. There is no browser model download.

## Preserved study version

The original deployed study version is commit
`835f49b8ac01da58849ac503a7e0ea5d462a2819` (local tag `study-v1-frozen`).
It remains in the source history and hosted version 3. Do not mix its participant
records with a changed protocol without recording the difference.

The source was derived from `V4ldeSalnikov/dynaword-preview` at `a85f0f2`,
with corrected hosted-benchmark integration code. Those upstream repositories and
the benchmark artifacts are retained as historical references.

## Public access revision

- Public visual explorer; chat page and paid API require a server-verified password.
- Secure, HttpOnly sessions expire after eight hours. Password rotation invalidates sessions.
- D1 enforces login throttling and shared request quotas across Worker restarts.
- Researcher controls appear only with `?study=1`; normal visits do not record study events.
- Removed unreachable record/topic explorer components and the unused browser LFM planner.
- Consolidated the two identical catalog copies into the public catalog used by both client and server.
- Worker routing is a normal source module instead of code assembled by editing bundled exports.

The frozen data, study questions and numerical answer calculations are unchanged.
