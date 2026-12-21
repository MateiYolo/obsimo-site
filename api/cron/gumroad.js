// Import quotidien des ventes Gumroad (cron Vercel, voir vercel.json). Protégé par CRON_SECRET.

import { isCron } from '../_lib/auth.js';
import { gumroadConfigured, syncGumroad, gumroadMessage } from '../_lib/gumroad.js';
import { notify } from '../_lib/push.js';

export async function GET(request) {
  if (!isCron(request)) return new Response('Non autorisé', { status: 401 });
  if (!gumroadConfigured()) return new Response('Gumroad non configuré');
  try {
    const out = await syncGumroad();
    if (out.created) await notify(gumroadMessage(out));
    return Response.json(out);
  } catch (e) {
    console.error('cron gumroad', e);
    return new Response(e.message, { status: 500 });
  }
}
