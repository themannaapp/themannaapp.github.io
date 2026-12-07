# Turning on Manna Pro payments (Stripe)

Checkout stays off ("coming soon") until all four Stripe settings below are in Vercel and the billing SQL has been run. Do it in **test mode** first, try a purchase with a test card, then repeat with live keys.

## 1. Database (once)

Supabase → SQL Editor → paste and run `supabase/v212-billing.sql`, then `supabase/v217-lifetime.sql`. They add the `subscriptions` and `stripe_events` tables and the Lifetime columns. Only the server can write them.

## 2. Stripe: the product and prices

Stripe Dashboard → Product catalog → **Add product**: name it **Manna Pro**, with two recurring prices:

| Price | Amount | Billing |
|---|---|---|
| Monthly | $7.00 USD | Every month |
| Yearly | $70.00 USD | Every year |
| Lifetime | $150.00 USD | One time |

Add a third, **one-time** price for Lifetime: **$150.00 USD, One time**.

Copy each price's ID (`price_...`). The app shows $7 and $70 (from `PRO_PRICE` in the app), so keep the Stripe prices the same.

## 3. Stripe: the webhook

Stripe Dashboard → Developers → Webhooks → **Add endpoint**

- URL: `https://manna-beta-five.vercel.app/api/stripe-webhook`
- Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`

Copy its **Signing secret** (`whsec_...`).

## 4. Stripe: the customer portal

Stripe Dashboard → Settings → Billing → **Customer portal** → turn on: cancel subscriptions (at end of period), update payment method, view invoices, switch between the monthly and yearly price. Save.

## 5. Vercel: the settings

Vercel → manna → Settings → Environment Variables (Production):

| Name | Value |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_test_...` for testing, later `sk_live_...` |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` from step 3 |
| `STRIPE_PRICE_MONTH` | the monthly `price_...` |
| `STRIPE_PRICE_YEAR` | the yearly `price_...` |
| `STRIPE_PRICE_LIFETIME` | the one-time Lifetime `price_...` (optional: Lifetime is only offered once this is set) |
| `STRIPE_MANAGED_PAYMENTS` | optional: `true` turns on Stripe Managed Payments (Stripe handles sales tax as the seller). Give every product a tax code in Stripe first, or checkout fails. Leave it unset to keep it off. |

Then redeploy. The Pro screen switches from "coming soon" to a real checkout.

## 6. Test it

1. Sign in to Manna, open Settings → Manna Pro → **Get Pro**.
2. Pay with Stripe's test card `4242 4242 4242 4242`, any future date, any CVC.
3. Back in Manna you should see "Welcome to Pro" within a few seconds, and Settings shows the renewal date and **Manage subscription**.
4. Manage subscription → cancel → Settings says "Ends on …", and Pro stays on until then.
5. Stripe Dashboard → Webhooks → your endpoint should list each event with a 200 reply.

Lifetime: pick Lifetime on the Pro screen and pay with the same test card. Settings should say "You have Lifetime Pro". Refund it fully in Stripe and Pro switches off.

## 7. Go live

Switch Stripe to live mode, make the same product, prices, webhook and portal there, and replace all four Vercel settings with the live ones. Redeploy.

## How it fits together

- `api/billing.js`: starts checkout, opens the portal, reports a person's plan. Needs the person signed in.
- `api/stripe-webhook.js`: Stripe tells Manna about payments, renewals, cancellations and failed cards. Checks Stripe's signature, ignores repeats, and always re-reads the subscription from Stripe so late or out-of-order events can't leave a wrong status.
- `api/account.js`: deleting an account first cancels a live Pro subscription in Stripe. If Stripe can't be reached, the account is kept and the app explains why, so nobody is charged for an account that no longer exists.
- `api/_billing.js`, `api/_stripe.js`: shared helpers (no Stripe package to install).
- `api/ai.js`: a paid subscription counts as Pro (unlimited AI), along with the existing `PRO_EMAILS` / `PRO_USERNAMES` lists.
- `tests/billing.test.mjs`: `node tests/billing.test.mjs` runs the whole flow against a fake Stripe and Supabase.

## Using a restricted key (rk_live_...)
A restricted key works the same as a secret key. Give it **Write** on Checkout Sessions, Customers, Subscriptions and Customer portal. Everything else can stay None. Refunds arrive as webhook events, so the key needs no refund access. Also give it **Read** on Charges: refunds need it when the webhook sends thin events (see below), and it lets Manna catch a refund whose webhook was missed.

Both webhook payload styles work: "snapshot" events carry the object, and "thin" events (type starts with `v1.`) only link to it, so Manna fetches it with the key.

## Refunds
A full refund ends Pro straight away on every plan. For Lifetime the Lifetime flag is removed; for monthly or yearly Manna also cancels the subscription in Stripe immediately, so no paid time is kept. A partial refund changes nothing.
