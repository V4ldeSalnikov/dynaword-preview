import { answerPlan } from './chat/planner.js';
import { resolveReply } from './chat/knowledge.js';
// A pure domain filter must preserve the prior comparison's units and selection.
// Match only an unambiguous whole request; other changes remain model-planned.
export function resolveStudyReply(raw, catalog, question, previous) {
    const reply = resolveReply(raw, catalog, question, previous);
    if (!reply.plan || !previous || !['size', 'domains'].includes(previous.view))
        return reply;
    const q = question.trim().replace(/[?.!]+$/, '').replace(/^(?:now|and|instead)[,\s]+/i, '');
    const match = q.match(/^(?:(?:restrict|limit|narrow|filter)\s+(?:(?:this|that|the|our)\s+)?(?:comparison|chart|view|data|results?)\s+to|(?:what|how)\s+about|only|just)\s+(.+)$/i);
    if (!match)
        return reply;
    const selected = match[1].replace(/\s+(?:text|domain|documents|records)$/i, '').trim();
    const domain = catalog.datasets.flatMap(d => d.domains.map(g => g.name)).find(name => name.toLowerCase() === selected.toLowerCase());
    if (!domain)
        return reply;
    const plan = { ...previous, view: 'domains', domain };
    return { plan, answer: answerPlan(plan, catalog) };
}
