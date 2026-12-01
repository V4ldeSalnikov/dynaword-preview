import { plannerPrompt, parsePlan } from './chat/planner.js';
import { assistantPrompt, isStatisticsQuestion, conversationMessages } from './chat/knowledge.js';
import { resolveStudyReply } from './study-planning.js';
import catalog from '../public/data/corpora.json';
import { accessConfigured, reserveChatRequest, sessionFor } from './access.js';
import { json, readJson, sameOrigin } from './http.js';
const MODEL = 'deepseek/deepseek-v4.1-flash-1017';
export async function api(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health')
        return json({ ready: !!env.OPENROUTER_API_KEY && accessConfigured(env), model: env.DEEPSEEK_MODEL || MODEL, version: 'password-demo-v1' });
    if (url.pathname !== '/api/chat')
        return json({ error: 'Not found.' }, 404);
    if (request.method !== 'POST')
        return json({ error: 'Use POST.' }, 405);
    if (!sameOrigin(request))
        return json({ error: 'This request must come from this website.' }, 403);
    const session = await sessionFor(request, env);
    if (!session)
        return json({ error: 'Enter the access password to use chat.' }, 401);
    if (!env.OPENROUTER_API_KEY)
        return json({ error: 'The chat connection has not been configured.' }, 503);
    const parsed = await readJson(request, 16000);
    if (parsed.error)
        return parsed.error;
    const body = parsed.value;
    if (typeof body?.question !== 'string' || !body.question.trim() || body.question.length > 1200)
        return json({ error: 'Ask a question of up to 1,200 characters.' }, 400);
    const question = body.question.trim(), history = Array.isArray(body.history) ? body.history.slice(-2).filter(x => x && typeof x.question === 'string' && typeof x.answer === 'string').map(x => ({ question: x.question.slice(0, 1200), answer: x.answer.slice(0, 2000) })) : [];
    let previous;
    try {
        if (body.previous?.plan)
            previous = { question: String(body.previous.question || '').slice(0, 1200), plan: parsePlan(JSON.stringify(body.previous.plan), catalog) };
    }
    catch {
        return json({ error: 'The conversation state is invalid. Clear the chat and try again.' }, 400);
    }
    const limited = await reserveChatRequest(request, env, session);
    if (limited)
        return limited;
    const statistics = isStatisticsQuestion(question, previous?.plan) || /\b(which|what)\b.*\b(more|larger|higher|proportion|share)\b.*\b(tokens?|records?|corpus|corpora)\b/i.test(question);
    const denominatorGuidance = 'For a domain as a percentage of each corpus\'s own total, use group_by="domain", domain set to the requested domain, and as_percent=true. This uses each corpus as its denominator. group_by="language" with as_percent=true instead measures shares of the combined selected values; do not use that for within-corpus domain proportions. When switching this domain comparison to counts, retain the domain and languages.';
    const messages = [{ role: 'system', content: statistics ? plannerPrompt(catalog) + '\n' + denominatorGuidance : assistantPrompt(catalog, question, history) }, ...conversationMessages(question, statistics ? [] : history, previous)];
    const started = Date.now();
    try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Dynaword university study' }, body: JSON.stringify({ model: env.DEEPSEEK_MODEL || MODEL, messages, temperature: 0, max_tokens: 2048, reasoning: { enabled: false }, provider: { order: ['deepinfra/fp8'], allow_fallbacks: false } }), signal: AbortSignal.timeout(45000) });
        const providerLatencyMs = Date.now() - started;
        if (!response.ok) {
            let reason = '';
            try {
                const failure = await response.json();
                reason = String(failure.error?.message || '').replace(/sk-[A-Za-z0-9-]+/g, '[redacted]').slice(0, 180);
            }
            catch { }
            console.warn('OpenRouter error', response.status, reason);
            return json({ error: response.status === 401 ? 'The model connection needs the researcher’s attention.' : response.status === 402 ? 'The model account needs credit. Please tell the researcher.' : response.status === 429 ? 'The model service is busy. Please try again shortly.' : 'The model service could not answer. Please try again.', upstreamStatus: response.status }, 502);
        }
        const result = await response.json(), raw = result.choices?.[0]?.message?.content;
        if (typeof raw !== 'string')
            return json({ error: 'The model returned no answer. Please try again.' }, 502);
        try {
            const reply = resolveStudyReply(raw, catalog, question, previous?.plan);
            return json({ answer: reply.answer, previous: reply.plan ? { question, plan: reply.plan } : null, model: env.DEEPSEEK_MODEL || MODEL, providerLatencyMs, costUsd: result.usage?.cost ?? null });
        }
        catch (error) {
            return json({ error: error instanceof Error ? error.message : 'The requested chart could not be prepared.', providerLatencyMs }, 422);
        }
    }
    catch {
        return json({ error: 'The model connection timed out or was interrupted. Please try again.' }, 504);
    }
}
