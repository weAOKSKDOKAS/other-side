// Shared plumbing that adapts a platform-neutral Request -> Response handler
// onto Node-style (req, res) streams. Used by the local dev server (index.ts)
// and by the Alibaba Function Compute web-function entry (fc.ts).
import type http from 'node:http';

export type PlatformHandler = (request: Request) => Promise<Response>;

export function handleNodeRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  handler: PlatformHandler,
): void {
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', () => {
    const url = `http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers.set(key, value);
    }
    const request = new Request(url, {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method ?? '') ? undefined : Buffer.concat(chunks),
    });
    handler(request)
      .then(async (response) => {
        res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
        const body = await response.arrayBuffer();
        res.end(Buffer.from(body));
      })
      .catch((error: unknown) => {
        console.error(error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'UPSTREAM', requestId: null }));
      });
  });
  req.on('error', () => {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'BAD_REQUEST', requestId: null }));
  });
}
