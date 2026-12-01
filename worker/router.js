import {api} from './api.js';
import {accessConfigured, authApi, sessionFor} from './access.js';
import {loginPage} from './login.js';
import {json} from './http.js';

export function createWorker(assets) {
  return {async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/auth/')) return authApi(request, env);
    if (url.pathname.startsWith('/api/')) return api(request, env);
    if (!['GET', 'HEAD'].includes(request.method)) return json({error: 'Method not allowed.'}, 405);
    if (url.pathname === '/' || url.pathname === '/visual' || url.pathname === '/chat') {
      const destination = url.pathname === '/chat' ? '/chat/' : '/visual/';
      return Response.redirect(url.origin + destination + url.search, 302);
    }
    if (url.pathname === '/chat/' && !await sessionFor(request, env)) return loginPage(accessConfigured(env));
    // Do not expose index.html as an alternative to the protected route.
    const path = ['/visual/', '/chat/'].includes(url.pathname) ? '/index.html' : url.pathname;
    if (url.pathname === '/index.html') return Response.redirect(url.origin + '/visual/', 302);
    const asset = assets[path];
    if (!asset) return new Response('Not found', {status: 404});
    const bytes = Uint8Array.from(atob(asset.body), c => c.charCodeAt(0));
    return new Response(request.method === 'HEAD' ? null : bytes, {headers: {
      'Content-Type': asset.type,
      'Cache-Control': path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
    }});
  }};
}
