import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowUpRight, BarChart3, Download, LoaderCircle, MessageSquare, Square, Table2, Trash2 } from "lucide-react";
import type { Catalog } from "./catalog";
import { number, type Answer } from "./chat/types";
import { recordStudyEvent } from "./study/log";
import "./chat/chat.css";
const Chart = lazy(() => import("./Chart"));
type Turn = {
    id: number;
    question: string;
    answer?: Answer;
    error?: string;
};
const suggestions = ["Who developed Dynaword?", "What sources does Danish Dynaword include?", "Plot token counts by language"];
// Render the model's basic emphasis as React text, never as HTML or generated links.
function AnswerText({ text }: {
    text: string;
}) {
    return <div className="ask-answer-text">{text.split(/\n\s*\n/).map((paragraph, i) => <p key={i}>{paragraph.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((part, j) => /^\*\*[^*\n]+\*\*$/.test(part) ? <strong key={j}>{part.slice(2, -2)}</strong> : /^`[^`\n]+`$/.test(part) ? <code key={j}>{part.slice(1, -1)}</code> : part)}</p>)}</div>;
}
function AnswerCard({ answer }: {
    answer: Answer;
}) {
    const [display, setDisplay] = useState<"chart" | "table">(answer.format === "chart" && answer.rows.some(r => r.value !== null) ? "chart" : "table");
    const known = answer.rows.filter(r => r.value !== null);
    const chartOption = {
        grid: { left: 12, right: 40, top: 14, bottom: 36, containLabel: true },
        tooltip: { trigger: "axis" as const, axisPointer: { type: "shadow" as const }, valueFormatter: (n: unknown) => typeof n === "number" ? `${number(n)} ${answer.unit}` : "Not published" },
        xAxis: { type: "value" as const, name: answer.unit, nameLocation: "middle" as const, nameGap: 27, axisLabel: { fontSize: 10, formatter: (v: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(v) }, splitLine: { lineStyle: { color: "#eceef1" } } },
        yAxis: { type: "category" as const, inverse: true, data: known.map(r => r.label), axisLabel: { width: 180, overflow: "truncate" as const, fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false } },
        series: [{ type: "bar" as const, data: known.map(r => r.value!), barMaxWidth: 25, itemStyle: { color: "#b7192d", borderRadius: [0, 3, 3, 0] } }],
    };
    function download() {
        const csv = [['Label', answer.unit], ...answer.rows.map(r => [r.label, r.value === null ? "Not published" : String(r.value)])].map(row => row.map(s => '"' + s.replaceAll('"', '""') + '"').join(',')).join('\r\n');
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const a = document.createElement('a');
        a.href = url;
        a.download = "dynaword-answer.csv";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return <article className="ask-answer">
    {answer.title && <h2>{answer.title}</h2>}<AnswerText text={answer.text}/>
    {answer.rows.length > 0 && <div className="ask-result">
      <div className="ask-result-tools"><div role="group" aria-label="Answer display"><button type="button" aria-pressed={display === "chart"} disabled={!known.length} onClick={() => setDisplay("chart")}><BarChart3 size={14}/>Chart</button><button type="button" aria-pressed={display === "table"} onClick={() => setDisplay("table")}><Table2 size={14}/>Table</button></div><button type="button" onClick={download} aria-label="Download answer data as CSV"><Download size={14}/>CSV</button></div>
      {display === "chart" && known.length > 0 ? <><Suspense fallback={<p>Drawing chart…</p>}><Chart option={chartOption} height={Math.max(220, known.length * 34 + 70)} ariaLabel={`${answer.title}. ${answer.unit}. Exact values are available in the table.`}/></Suspense>{answer.rows.filter(r => r.value === null).map(r => <p className="ask-missing" key={r.label}>{r.label}: not published</p>)}</> : <div className="ask-table-scroll"><table><caption className="sr-only">{answer.title}</caption><thead><tr><th scope="col">Selection</th><th scope="col">{answer.unit}</th></tr></thead><tbody>{answer.rows.map(r => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.value === null ? <span className="ask-missing">Not published</span> : number(r.value)}</td></tr>)}</tbody></table></div>}
    </div>}
    {answer.notes.length > 0 && !answer.generated && <details className="ask-answer-notes"><summary>Data notes</summary>{answer.notes.map(note => <p key={note}>{note}</p>)}</details>}
    {answer.generated && answer.notes.filter(note => !note.startsWith("AI-generated explanation")).map(note => <p className="ask-answer-note" key={note}>{note}</p>)}
    {answer.sources.length > 0 && <div className="ask-citations"><span>Sources</span>{answer.sources.map(source => <a key={source.label} href={source.url} target="_blank" rel="noreferrer">{source.label}<ArrowUpRight size={12}/></a>)}</div>}
  </article>;
}
export default function Ask({ catalog: _catalog }: {
    catalog: Catalog;
}) {
    const [turns, setTurns] = useState<Turn[]>([]), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false);
    const input = useRef<HTMLTextAreaElement>(null), transcript = useRef<HTMLDivElement>(null), controller = useRef<AbortController | null>(null), previous = useRef<unknown>(null), request = useRef(0);
    useEffect(() => () => controller.current?.abort(), []);
    useEffect(() => { if (transcript.current)
        transcript.current.scrollTop = transcript.current.scrollHeight; }, [turns, busy]);
    async function ask() {
        const question = draft.trim();
        if (!question || busy)
            return;
        const id = ++request.current, abort = new AbortController();
        controller.current = abort;
        const history = turns.filter(t => t.answer).slice(-2).map(t => ({ question: t.question, answer: [t.answer!.text, ...t.answer!.notes].join('\n') }));
        setTurns(ts => [...ts, { id, question }]);
        setDraft('');
        setBusy(true);
        recordStudyEvent('chat_submit', { question, requestId: id });
        const started = performance.now();
        try {
            const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, history, previous: previous.current }), signal: abort.signal });
            const data = await response.json();
            if (response.status === 401) {
                location.reload();
                return;
            }
            if (!response.ok)
                throw Error(data.error || 'The assistant could not answer. Please try again.');
            previous.current = data.previous;
            setTurns(ts => ts.map(t => t.id === id ? { ...t, answer: data.answer } : t));
            recordStudyEvent('chat_result', { requestId: id, latencyMs: Math.round(performance.now() - started), providerLatencyMs: data.providerLatencyMs, model: data.model, answer: data.answer, plan: data.previous?.plan || null, costUsd: data.costUsd });
        }
        catch (error) {
            const message = abort.signal.aborted ? 'Stopped. You can ask another question.' : error instanceof Error ? error.message : 'The assistant could not answer.';
            setTurns(ts => ts.map(t => t.id === id ? { ...t, error: message } : t));
            recordStudyEvent('chat_error', { requestId: id, latencyMs: Math.round(performance.now() - started), message });
        }
        finally {
            setBusy(false);
            controller.current = null;
            input.current?.focus();
        }
    }
    function clear() { if (busy)
        return; setTurns([]); previous.current = null; setDraft(''); recordStudyEvent('chat_clear', {}); input.current?.focus(); }
    return <main className="ask-page"><header className="ask-heading"><h1>Ask Dynaword</h1></header>
 <div className="ask-model-bar" aria-label="Chat model"><div className="ask-model-info"><strong>DeepSeek Flash</strong><span>Questions are sent through OpenRouter</span></div><span role="status">{busy ? 'Preparing your answer…' : 'Ready'}</span></div>
 <section className="ask-conversation" aria-label="Dynaword chat">
 {turns.length ? <><div className="ask-conversation-top"><button disabled={busy} onClick={clear}><Trash2 size={13}/>Clear chat</button></div><div ref={transcript} className="ask-transcript" role="log" aria-label="Conversation" aria-live="polite">{turns.map(t => <div key={t.id} className="ask-turn"><div className="ask-user"><p>{t.question}</p></div>{t.answer ? <AnswerCard answer={t.answer}/> : t.error ? <div className="ask-reply-error" role="alert"><MessageSquare size={17}/><p>{t.error}</p></div> : <div className="ask-thinking"><LoaderCircle className="spin" size={15}/>Preparing your answer…</div>}</div>)}</div></> : <div className="ask-welcome"><h2>What would you like to know?</h2><div className="ask-suggestions">{suggestions.map(q => <button key={q} onClick={() => { setDraft(q); input.current?.focus(); }}>{q}</button>)}</div></div>}
 <form className="ask-composer" onSubmit={e => { e.preventDefault(); ask(); }}><label className="sr-only" htmlFor="dynaword-question">Your question about Dynaword</label><textarea ref={input} id="dynaword-question" placeholder="Ask about Dynaword…" value={draft} maxLength={1200} rows={2} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        ask();
    } }}/>{busy ? <button type="button" className="ask-send" onClick={() => controller.current?.abort()} aria-label="Stop answering"><Square size={16}/></button> : <button type="submit" className="ask-send" disabled={!draft.trim()} aria-label="Send question"><ArrowUp size={20}/></button>}</form>
 <p className="ask-bottom-note">AI answers can be wrong. Check the chart, units and sources. Do not enter personal information.</p></section></main>;
}
