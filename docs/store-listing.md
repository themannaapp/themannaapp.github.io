# Manna store listing kit (1.1.37)

Ready-to-paste text for the Apple App Store and Google Play. Nothing here has been submitted.
Developer accounts, fees, signing and the final submit are the owner's steps.

## Name and short lines

- **App name (30 max):** Manna: Faith, Fitness, Food
- **Subtitle, Apple (30 max):** Daily verse, workouts, meals
- **Short description, Google (80 max):** Track food and workouts with personal targets and a daily Bible verse.

## Full description (Apple 4000 max, Google 4000 max)

Manna brings your faith, your fitness and your food together in one calm app.

FAITH
- A Bible verse every day, with saved verses and a reading search
- A private prayer list: add a request, mark each day you pray, and keep a record of answered prayers
- A fasting tracker for prayer fasts (media, a meal, sunrise to sunset, a Daniel fast), with a gentle health note
- Groups where friends can share prayer requests

FITNESS
- Ready-made workouts and your own, with sets, reps, weight and rest timers
- Next-weight suggestions based on your last session
- A plate calculator, supersets and form demo links
- A weekly group challenge with a friendly leaderboard

FOOD
- Log a meal by typing it, snapping a photo or scanning a barcode
- Copy yesterday's breakfast, or a whole day, in one tap
- Personal calorie and protein targets that learn from your own weigh-ins
- Body measurements and private progress photos that stay on your phone

FRIENDS
- A friends feed to cheer each other on
- Invite a friend and you both get a free week of Manna Pro

Manna Pro adds unlimited AI coaching and food logging, the Veil theme and more. Try Pro free for 7 days, no card needed.

## Keywords (Apple, 100 characters, comma separated)

christian,bible,verse,prayer,fasting,workout,gym,calorie,food,diet,macro,protein,faith,fitness,devotion

## Category

- Primary: Health & Fitness
- Secondary (Apple): Lifestyle

## Age rating

Answer the questionnaire honestly. Manna has no violence or mature content. It has user-to-user messages and groups, so both stores will ask about user-generated content and a way to report and block.

## URLs

- Privacy policy: https://themannaapp.vercel.app/privacy
- Support / marketing: https://themannaapp.vercel.app/
- Link preview picture: img/og-image.png (1200 x 630)

## Screenshots to take (on a real phone)

Apple needs 6.7 inch (1290 x 2796) and 6.5 inch (1242 x 2688). Google needs at least 2 phone shots (1080 x 1920 or larger).

1. Today: the verse and today's rings
2. Food diary with "Same as yesterday?" chips
3. A workout in progress with the next-weight suggestion
4. Stats with the smarter calorie target
5. Prayer tab with the prayer list and a fast running
6. Group challenge leaderboard

## Data safety and privacy labels (check each before submitting)

- Account: email and username (for sign-in and friends)
- Health and fitness: food, weight and workouts, kept on the device and synced when signed in
- Photos: progress photos stay on the device only and are never uploaded
- Purchases: Pro subscription handled by Stripe on the web
- Analytics: page visits only if Vercel Web Analytics is turned on (mention it on the privacy page first)

## How to ship Manna to the stores (choose one)

- **Google Play:** wrap the PWA as a Trusted Web Activity (for example with Bubblewrap or PWABuilder). Needs a Play developer account and a digital asset links file on the site.
- **Apple App Store:** wrap with a native shell (for example Capacitor or PWABuilder's iOS package). Apple reviews web-wrapped apps strictly and expects in-app purchase for digital subscriptions sold in the app.

## Before sending the weekly recap email

api/_recap.js builds the email but nothing sends it. Sending needs an email provider, a verified sender address, a "Weekly recap" on/off switch in Settings and a way to store last-seen dates.
