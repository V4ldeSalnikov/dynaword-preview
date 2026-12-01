import {json, readJson, sameOrigin} from './http.js';

const COOKIE = '__Host-dynaword_session';
const SESSION_SECONDS = 8 * 60 * 60;
const encoder = new TextEncoder();

function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
function decode(text) {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
}
async function keyFor(env) {
  // Rotating either secret invalidates existing sessions.
  return crypto.subtle.importKey('raw', encoder.encode(env.CHAT_SESSION_SECRET + ':' + env.CHAT_PASSWORD), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']);
}
export function accessConfigured(env) {
  return typeof env.CHAT_PASSWORD === 'string' && env.CHAT_PASSWORD.length >= 8 &&
    typeof env.CHAT_SESSION_SECRET === 'string' && env.CHAT_SESSION_SECRET.length >= 32 && !!env.DB;
}
export async function sessionFor(request, env) {
  if (!accessConfigured(env)) return null;
  const cookie = (request.headers.get('Cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  if (!cookie || cookie.length > 1024) return null;
  try {
    const [payload, signature, extra] = cookie.split('.');
    if (extra || !payload || !signature) return null;
    if (!await crypto.subtle.verify('HMAC', await keyFor(env), decode(signature), encoder.encode(payload))) return null;
    const session = JSON.parse(new TextDecoder().decode(decode(payload)));
    const now = Math.floor(Date.now() / 1000);
    return typeof session.id === 'string' && /^[a-f0-9-]{36}$/.test(session.id) &&
      Number.isInteger(session.expires) && session.expires > now && session.expires <= now + SESSION_SECONDS ? session : null;
  } catch { return null; }
}
function cookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function limitValue(value, fallback, maximum) {
  const parsed = Number(value);
  return value !== undefined && Number.isInteger(parsed) && parsed >= 0 ? Math.min(parsed, maximum) : fallback;
}

// The guarded upsert is one atomic D1 write, including under concurrent requests.
// Bucket keys are bounded; changing windows reuses rows instead of growing a log.
export async function takeLimit(env, name, maximum, seconds, now = Date.now()) {
  if (maximum === 0) return false;
  const window = Math.floor(now / (seconds * 1000));
  const row = await env.DB.prepare(`INSERT INTO access_limits (key, window, count) VALUES (?, ?, 1)
    ON CONFLICT(key) DO UPDATE SET window = excluded.window,
      count = CASE WHEN access_limits.window = excluded.window THEN access_limits.count + 1 ELSE 1 END
    WHERE access_limits.window != excluded.window OR access_limits.count < ?
    RETURNING count`).bind(name, window, maximum).first();
  return !!row;
}

async function clientBucket(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const hash = new Uint8Array(await crypto.subtle.sign('HMAC', await keyFor(env), encoder.encode(ip)));
  // No raw addresses are stored. Hash into a fixed number of buckets to bound storage.
  return ((hash[0] << 8) | hash[1]) % 4096;
}

export async function authApi(request, env) {
  const path = new URL(request.url).pathname;
  if (path === '/api/auth/session' && request.method === 'GET') {
    return json({authenticated: !!await sessionFor(request, env)});
  }
  if (!['/api/auth/login', '/api/auth/logout'].includes(path)) return json({error: 'Not found.'}, 404);
  if (request.method !== 'POST') return json({error: 'Use POST.'}, 405);
  if (!sameOrigin(request)) return json({error: 'Use this website to sign in.'}, 403);
  if (path === '/api/auth/logout') return json({ok: true}, 200, {'Set-Cookie': cookie('', 0)});
  if (!accessConfigured(env)) return json({error: 'Chat access is temporarily unavailable.'}, 503);
  const body = await readJson(request, 1024);
  if (body.error) return body.error;
  if (typeof body.value?.password !== 'string' || body.value.password.length > 128) return json({error: 'Enter the access password.'}, 400);
  try {
    if (!await takeLimit(env, 'login:ip:' + await clientBucket(request, env), 10, 900) ||
        !await takeLimit(env, 'login:global', 200, 3600)) {
      return json({error: 'Too many sign-in attempts. Try again later.'}, 429, {'Retry-After': '900'});
    }
    const key = await keyFor(env);
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(env.CHAT_PASSWORD));
    if (!await crypto.subtle.verify('HMAC', key, signature, encoder.encode(body.value.password))) return json({error: 'Incorrect password.'}, 401);
    const payload = encode(encoder.encode(JSON.stringify({id: crypto.randomUUID(), expires: Math.floor(Date.now() / 1000) + SESSION_SECONDS})));
    const signed = encode(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)));
    return json({ok: true}, 200, {'Set-Cookie': cookie(payload + '.' + signed, SESSION_SECONDS)});
  } catch {
    // Fail closed: no database or quota service means no paid model access.
    return json({error: 'Chat access is temporarily unavailable.'}, 503);
  }
}

export async function reserveChatRequest(request, env, session) {
  try {
    const hourly = limitValue(env.CHAT_HOURLY_SESSION_LIMIT, 20, 100);
    // Session IDs also use a bounded bucket; opening new sessions cannot bypass the IP/global caps.
    const bucket = parseInt(session.id.replaceAll('-', '').slice(0, 4), 16) % 4096;
    if (!await takeLimit(env, 'chat:session:' + bucket, hourly, 3600) ||
        !await takeLimit(env, 'chat:ip:' + await clientBucket(request, env), 40, 3600)) {
      return json({error: 'The hourly chat limit has been reached. Please try again later.'}, 429, {'Retry-After': '3600'});
    }
    if (!await takeLimit(env, 'chat:month', limitValue(env.CHAT_MONTHLY_LIMIT, 1000, 5000), 30 * 86400) ||
        !await takeLimit(env, 'chat:day', limitValue(env.CHAT_DAILY_LIMIT, 100, 500), 86400)) {
      return json({error: 'The demo has reached its shared usage limit. You can still explore the visual website.'}, 429, {'Retry-After': '86400'});
    }
    return null;
  } catch { return json({error: 'Chat is temporarily unavailable. The visual website is still available.'}, 503); }
}
