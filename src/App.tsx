import { lazy, Suspense, useEffect, useState } from 'react';
import type { Catalog } from './catalog';
import Home from './Home';
import Compare from './Compare';
import StudyPanel from './study/StudyPanel';
import './site.css';
import './study/study.css';
const Ask = lazy(() => import('./Ask'));
const chatEnabled = location.pathname.startsWith('/chat');
const studyEnabled = new URLSearchParams(location.search).get('study') === '1';
function route() { const [path, query] = location.hash.slice(1).split('?'); return { view: path === 'ask' && chatEnabled ? 'ask' : path === 'compare' ? 'compare' : path === 'overview' ? 'overview' : studyEnabled ? 'compare' : chatEnabled ? 'ask' : 'overview', language: new URLSearchParams(query).get('language') || undefined }; }
export default function App() {
    const [loc, setLoc] = useState(route), [catalog, setCatalog] = useState<Catalog | null>(null), [error, setError] = useState(''), [reset, setReset] = useState(0), [visitedAsk, setVisitedAsk] = useState(route().view === 'ask');
    useEffect(() => { const update = () => { const next = route(); setLoc(next); if (next.view === 'ask')
        setVisitedAsk(true); window.scrollTo(0, 0); }; window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update); }, []);
    useEffect(() => { const c = new AbortController(); fetch('/data/corpora.json', { signal: c.signal }).then(r => { if (!r.ok)
        throw Error('Dataset summaries could not load.'); return r.json(); }).then(setCatalog).catch(e => { if (e.name !== 'AbortError')
        setError(e.message); }); return () => c.abort(); }, []);
    const resetInterface = () => { setReset(x => x + 1); setVisitedAsk(false); location.hash = 'compare'; setLoc({ view: 'compare', language: undefined }); };
    return <div className="site"><a className="skip-link" href="#main-content" onClick={e => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to content</a>
 <header className="site-header"><a className="site-brand" href="#overview"><img src="/icon.png" width="38" height="38" alt=""/><span>Dynaword<small>Scandinavian corpora</small></span></a><nav aria-label="Main navigation"><a href="#overview" aria-current={loc.view === 'overview' ? 'page' : undefined}>Overview</a><a href="#compare" aria-current={loc.view === 'compare' ? 'page' : undefined}>Compare corpora</a>{chatEnabled && <a href="#ask" aria-current={loc.view === 'ask' ? 'page' : undefined}>Ask Dynaword</a>}</nav></header>
 <div id="main-content" tabIndex={-1}>{!catalog ? <div className="site-loading">{error ? <p role="alert">{error}</p> : 'Loading dataset summaries…'}</div> : <>
 {loc.view === 'overview' && <Home catalog={catalog} chatEnabled={chatEnabled}/>}
 {loc.view === 'compare' && <Compare key={`${reset}-${loc.language || 'all'}`} catalog={catalog} initialLanguage={loc.language}/>}
 {chatEnabled && visitedAsk && <div hidden={loc.view !== 'ask'}><Suspense fallback={<p>Opening Ask Dynaword…</p>}><Ask key={reset} catalog={catalog}/></Suspense></div>}
 </>}</div>
 <footer className="site-footer"><span>Scandinavian Dynaword</span><div><a href="https://github.com/danish-foundation-models/scandinavian-dynaword-website/blob/main/LICENSE" target="_blank" rel="noreferrer">Website code · MIT licence</a><span>Corpus texts retain their source licences.</span></div></footer>
 <div className="version-links"><a href={chatEnabled ? '/visual/#overview' : '/chat/#ask'}>{chatEnabled ? 'Explore without chat' : 'Open chat version'}</a>{chatEnabled && <button type="button" onClick={async () => { try {
        const response = await fetch('/api/auth/logout', { method: 'POST' });
        if (response.ok)
            location.assign('/chat/');
    }
    catch { } }}>Lock chat</button>}</div>
 {studyEnabled && <StudyPanel condition={chatEnabled ? 'B' : 'A'} onReset={resetInterface}/>}</div>;
}
