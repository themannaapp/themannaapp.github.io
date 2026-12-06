// Tells the app whether accounts are switched on, and the public Supabase details
// it needs to sign people in. The anon/publishable key is meant to be public:
// the database's row-level security rules are what protect people's data.
import { supaEnv, cors } from './_supa.js';
import { stripeEnv } from './_stripe.js';

export default function handler(req, res) {
  if (cors(req, res)) return;
  const env = supaEnv();
  res.setHeader('cache-control', 'private, max-age=60'); // not cached on Vercel's edge: the reply depends on which site asked
  res.status(200).json({
    accounts: env.ready,
    url: env.ready ? env.url : null,
    anonKey: env.ready ? env.anon : null,
    aiNeedsLogin: process.env.AI_REQUIRE_LOGIN === '1',
    ghealth: !!(process.env.GOOGLE_HEALTH_CLIENT_ID && process.env.GOOGLE_HEALTH_CLIENT_SECRET),
    billing: stripeEnv().ready,   // Manna Pro checkout is on once the Stripe keys and prices are set
    lifetime: stripeEnv().ready && !!stripeEnv().prices.lifetime,   // Lifetime Pro is offered once STRIPE_PRICE_LIFETIME is set too
  });
}
