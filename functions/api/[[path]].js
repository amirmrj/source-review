// Cloudflare Pages Function: routes /api/* to the shared handler.
// Set ANTHROPIC_API_KEY as an encrypted secret in the Pages project settings.
import { handle } from '../../server/handler.mjs';

export const onRequest = ({ request, env }) =>
  handle(request, env, request.headers.get('cf-connecting-ip') || 'unknown');
