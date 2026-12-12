import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleFederationRequest } from '../server/federation.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const handled = await handleFederationRequest(req, res, process.env);
    if (!handled && !res.headersSent) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, error: 'Not found' }));
    }
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Server error' }));
    }
  }
}
