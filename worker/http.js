export function json(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

export function sameOrigin(request) {
  return request.headers.get('Origin') === new URL(request.url).origin;
}

export async function readJson(request, maxBytes) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    return {error: json({error: 'Use application/json.'}, 415)};
  }
  if (Number(request.headers.get('Content-Length')) > maxBytes) {
    return {error: json({error: 'This request is too long.'}, 413)};
  }
  // Bound streamed bodies as well as requests with Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return {error: json({error: 'Invalid request.'}, 400)};
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        return {error: json({error: 'This request is too long.'}, 413)};
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return {value: JSON.parse(new TextDecoder().decode(bytes))};
  } catch {
    return {error: json({error: 'Invalid request.'}, 400)};
  }
}
