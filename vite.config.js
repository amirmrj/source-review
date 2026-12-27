import { defineConfig } from 'vite';
import { handle } from './server/handler.mjs';

// In dev, serve the API from the same origin as the app.
const api = {
  name: 'source-review-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (!req.url.startsWith('/api/')) return next();
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const url = new URL(req.url, `http://${req.headers.host}`);
      const r = await handle(new Request(url, { method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : Buffer.concat(chunks) }), process.env, req.socket.remoteAddress);
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    });
  },
};

export default defineConfig({ plugins: [api], base: './', build: { target: 'es2022' } });
