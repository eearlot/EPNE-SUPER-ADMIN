import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleFederationRequest } from '../server/federation';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const handled = await handleFederationRequest(req, res, process.env);
  if (!handled) {
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  }
}
