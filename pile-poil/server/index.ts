// Edge Function Supabase « pile-poil » : l'API du jeu, appelée par /pile-poil/api/* (voir vercel.json).
// À déployer avec verify_jwt = false : la connexion est gérée dans app.js.
import postgres from 'postgres';
import { creerApp } from './app.js';
import { mailResend } from './mail.js';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });

// Secrets de la fonction : RESEND_API_KEY (sans elle, les codes se prennent dans la page Équipe) et MAIL_DE.
const cle = Deno.env.get('RESEND_API_KEY');
const envoyer = cle ? mailResend(cle, Deno.env.get('MAIL_DE') || 'Pile Poil <pilepoil@obsimo.com>') : null;

Deno.serve(creerApp({ sql, envoyer }));
