# Next round on 1.1.74: findings before building

**Start here.**
1. **Starting point: `claude/project-thread-1o710p` at 9dc44f3** (1.1.74, build 301). It sits on 596e487, the last commit on `claude/manna-1.1.74`, and adds the launch and legal fixes. Its tests ran: 62 of 68 passed and none failed. The other 6 are the phone checks, skipped here because they need `MANNA_PLAYWRIGHT` and `MANNA_CHROME` set. Run them on the Mac.
2. **Newer work may exist on the Mac.** Claude Code there was asked directly to finish the open 1.1.74 checks and to build better Pro animations (how the Pro themes open). None of that is on GitHub yet. Bring 9dc44f3 into that work, keep both, and settle any clash by hand. For Pro, take part 5 as the look and the Mac's own openings as the movement.
3. **Line numbers are for `index.html` at 9dc44f3.** Check them against the newest code before editing; the names in code style are the safer thing to search for. Parts 4 and 8 also quote 1.1.70, and say so.
4. It stays 1.1.74 on the test copy. Going live needs the owner's yes.

Nothing here is built. "Seen" means watched or run; "read" means found in the code and not run. Like the rest of `handover/`, this file goes before release.

## 1. Faith > Bible: the reader header covers the tab pill

**Cause (read; the sums match the screenshot).** 1.1.74 has a script that slides the highlight between tabs (`glide()`, line 15764 on; `position` is set on 15768). When a Faith tab is tapped it sets `position:relative` on `.sctabs`, because that box is `position:static` (line 67). An old rule in `@layer old` still gives `.sctabs` a `top` of 62px plus the safe area (line 2587, and 48px on 5152). `top` does nothing on a static box, so it was harmless until the script made the box relative. The pill then drops about 62px: that is the gap under the title, and its lower half ends up behind the reader header.

- The header wins because `.yv-top` is `z-index:5` and the title block is `z-index:2` (line 881).
- Live 1.1.73 has the same script and no bug (seen: tapped Daily, then Bible, on the live site). There the tabs fade their background over .15s (line 1552), so the script finds a clear background and stops early. 1.1.74 took that fade out (line 2273, `transition:color .15s`), and the script now runs.

**Fix.**
1. Give `.sctabs` its own `position:relative; top:auto; z-index:auto` in the unlayered rules, and delete the two old `top` rules (2587, 5152) for `.sctabs`.
2. `.yv-top` (952, 1710) adds `padding-top: env(safe-area-inset-top)` even when it isn't stuck. Move the inset into its `top`, so there is no double gap, and give it the card's rounded top or the glass.
3. Test: tap each Faith tab twice, with reduced motion on and off, and check that the pill hasn't moved and that nothing overlaps it.

**Same family, checked.** Friends' tabs share the class but are redrawn on each tap, so the script doesn't catch them; fix 1 covers them anyway. `.hptabs`, `.seg` and `.swdots` have no leftover `top`. Other bars that stick and are worth a look on a real iPhone: `#subnav` (1558), prepare-page buttons (576), Edit workout (1812, 16714), setup's bottom row (1359), `.ssbar` (3169), `.wtop` (3812), the compare table head (807), the verse bar `#bbar` (1621).

## 2. Friends: six tabs in one row

At 390px the six names need about 346px of the 350px in the pill (measured from the font files), so there is no air left between them. At 375px they need 346 of 335 and run over. The code has already shrunk them to 14px with 5px sides (2181), then 12px with 3px sides (2182), so there is nothing left to squeeze. The list is `X40FT` (15105), and `You` is added at 15449.

**Suggested:** four tabs, 15px, 12px sides, like Faith's: **Feed, Groups, Messages, People**.
- `You` becomes the card at the top of Feed (or opens from the picture in the drawer).
- `Challenges` becomes a section inside Groups.
- Keep the saved choice working: map `S.x40ft` `you` to `feed` and `chal` to `clubs`.
- Keep the unread and waiting counts (`x42n`, 15491 on), and allow room for them.
- If Messages moves to the drawer, three tabs are left and the row is roomier still.

Other rows at 390px: Faith (5 names, about 270px of text plus sides) is the next tightest and fits. Fitness, Fuel and Settings (You, Look, Body, Data, About) have room.

## 3. The push-over drawer

**As shown in the reel (seen frame by frame).**
- A round menu button at the top left opens it.
- The menu is on the left, on a plain dark ground that fills the screen. It doesn't slide over the page; it is underneath.
- The page moves right by about 70% of the screen, shrinks to about 85%, gets large rounded corners and a soft shadow on its left edge, and tilts slightly in 3D, with its left edge further away. It isn't dimmed.
- It opens in about a third to half a second and settles gently.
- The menu has a picture and name on top, then icon and label rows. The rows fade and slide in from the left one after another. The current page is in the accent color.
- Closing and swiping aren't shown. Our default: tap the page, tap the button again, Escape, or swipe left.

**What goes in it.** Home, Fitness, Fuel, Friends, Faith, then Coach, Music, Settings. The middle round button at the top right today is **Coach** (`data-act="coachopen"`), not Messages; Messages is a tab inside Friends. If Messages gets its own row, it should open Friends > Messages.

**Where it attaches.**
- The tab bar: `<nav id="tabs">` 6595. Round buttons: `.topl` 6558. Page name: `#pgname` (6558, 19191, 19284); Home has its own `.mhead` (100, 1991 on); Faith hides the page name (869) and uses its own title.
- The button: top left on every page, before the page name; the three round buttons on the right go away.
- **The page can't simply be transformed.** Everything `position:fixed` inside a transformed box stops being fixed, and a transform left on afterwards breaks the sticky bars. Put the transform on `.shell` only while the drawer is open, first set it to the scroll position (fixed height, inner offset), and take it all off at the end. Pop-ups (`.modal`), toasts and `#bbar` sit outside `.shell`: close or hide them first. The tour, setup and welcome boxes (`#tour`, `#onb`, `#wel`, `#land`, 6047 on) sit **inside** `main`, so the tour has to move out of it before it can point at an open drawer.
- `S`, the router (`location.hash`), `updateTabs()` (14058) and `TABMAP` can stay as they are: keep `data-tab` and `aria-current` on the drawer's rows so the code that marks the current page still works.

**What depends on the bottom bar, and needs a new owner when it goes.**
- Space under pages: 1535 to 1538, 1565, 1592, 1621, 1622, 1698, and `--pill`/`--pill-gap` (1503).
- Height sums that measure the bar: `vfSize()` 9647, `vpH`/`vpFit` 13481 on.
- Home Screen app rules: 1541, 1542, 1622, 17435, 17963 to 17971, 18849.
- Unread badge: `dmBadge()` 14462 writes to `.tabs a[href="#friends"]`. Move it to the Friends row and add a dot on the menu button, or nobody sees new messages.
- The computers' side menu copies its icons from the bar: `navIcon()` 13394. Give it its own icons first, or it goes blank. Computers (900px and up) keep their side menu.
- Highlight, hold-to-peek and shrink-on-scroll scripts, 14077 to 14156: remove with the bar.
- `tabMainIds()` 14159 and `tabPhoneOn()` read the bar to work out the page order for swipes.
- Four tests expect the bar (its clear names, not covering pages, sideways, and with the keyboard open). Rewrite them for the drawer; don't delete them.
- `.nofaith` hides the Faith tab: the drawer's Faith row must follow it.
- Hidden when: keyboard, live workout (`body.fitmode`), welcome and setup (166, 3706). Hide the menu button in the same places; the live workout has its own way out.

**Clashes.**
- Swiping sideways already changes page (14169 on). A drawer swipe has to start within about 24px of the left edge, or page swipes have to go. iPhone's own back swipe also starts at the left edge in Safari, so the button must always be enough by itself.
- Reduced motion, `html.rm` and `html.lite`: no tilt, no scale, just show the menu.
- Sideways phones: the menu needs to scroll.
- Focus: move it into the menu, make the page `inert`, return it to the button on close, `aria-expanded` on the button.

**Worth weighing.** With the bar gone, changing page takes two taps instead of one. If it feels slow on the phone, keeping page swipes helps.

## 4. The tour, with people tapping the next tab

Last version that had it: **1.1.70 (build 296), 25895e8**. It came in with build 169 (3fbc0fc) and went in 1.1.71 (86a0fb2). In 1.1.70's `index.html`: `TOURSEC` 5521, `TOURGATE` 5523, `tourGateSel` 5526, `tourList` 5529, `TOUR` 5537, `tourBlock` 5575, `tourSwGo`/`tourSwWatch` 5604, `tourShow` 5608, `tourPlace` 5635. In the starting point: `tabsShown` 7827, `tourList` 7830, `TOUR` 7831, `tourShow` 7866, `tourPlace` 7892. The styles for the "tap here" step are still there (3890, 3905 to 3911).

With the drawer, one gate step becomes two taps: ring the menu button ("Open the menu"), then ring the row ("Now tap Fitness"). `TOURGATE` points at `#tabs [data-tab=…]` and `#setfab`, so its targets change; `tourBlock` has to let both taps through; the tour sits at z-index 9300, above the drawer and below the age question (9600). Keep Skip on every step, and keep 1.1.71's shorter cards.

## 5. Manna Pro, where it shows

The plans box in `proBuyHtml()` (7123) carries renewal terms that have to stay: see part 10.

- The locked cards: `proLock()` 12731, one design used for Progress 12751, Weekly recap 13083, Food trends 13104, Meal plan 13175, recipe links 13237, Coach partner 15146, Deeper stats 15169, Bible help 15272. Fixing this one function and `.prolock` (161, 375, 628 to 630, 1331 to 1337, 1905) fixes them all.
- The badge: `proBadge()` 7137 and `.badge.pro`. Lock icon: `LOCK` 7134.
- Separate ones: insights and year map 14966 (`.v39lock`), older sessions 10599, Home's "Go further with Pro" 15163, themes 9835 and 7986, Settings 7141, the Pro pop-up `proRender` 14929, the welcome page's plans 6060.
- Plain words only, no design at all: "(Pro)" 10361 and 10387, "See Pro" 8839, "See Manna Pro" 9444.

**Suggested:** one calm Pro look used in all of them. The Pro mark (its gradient already exists, `#mpro-g` 6580), one line on what you get, a real preview at readable strength instead of 35%, and one button that says what it does ("See Progress with Pro"). No grey pill that only says "Part of Manna Pro".

## 6. The reel "how I made my vibe-coded app feel premium"

Two tools are named. The rest are Apple features for native iPhone apps; Manna is a web app, so each needs a web version.

| Named | Used for | In Manna |
|---|---|---|
| Claude Code | building the app | already in use |
| Paper (paper.design) | designing icons | optional, see below |
| Rolling numbers, about .2s | totals that change | calories, water, streak, day score |
| One big celebration, in the app's colors | the biggest moment only | finishing a workout or the day; quiet everywhere else |
| Pulsing placeholders in the real layout | instead of a spinner | Bible loading, Friends, Coach, AI food |
| Moving water, 30 frames, paused to save power | the header | the Drink page only |
| Small press shrink | buttons | exists (.96), make it the same everywhere |
| Vibration | feedback | skip: Apple gives websites no way to do it on iPhone |
| Face ID and one-tap privacy | hiding money | skip, or a "hide weight" switch later |
| Launch screen that matches | no white flash | check `theme-color` and first paint per theme |
| Largest text sizes | testing | still untested on 1.1.74 |
| Icon: ten ideas, readable small, dark and tinted, alternates | the app icon | icon stays as it is; alternates need a native app |

**Paper:** free plan is $0 with 100 tool calls a week and 25 MB pictures. Pro is $20 a month, or $16 a month paid yearly. To work with Claude Code it needs its desktop app installed plus a plugin, and it can both read and change design files; Claude asks before each call. Nothing unsafe found. **Both installs need the owner's yes.** Nothing in this round needs it.

The other nine ideas in the second reel (shrinking bar, floating pill, bar that grows into a menu, swiping, moving icons, search at the bottom, hold for shortcuts, collapsing title, swipe back) weren't asked for.

## 7. What reads as cartoony

1. Black outlines 7 units thick with a white sticker edge, on the dove and on every icon sticker (flames, sun, apple, dumbbells). This is most of it.
2. Many full-strength color blocks at once: orange, pink, yellow, blue.
3. A scene with hills and clouds on card after card.
4. The dove on nearly every page, in a scarf and a medal, with pink cheeks and shiny eyes.
5. Everything a full pill, next to very heavy headings.

**Calmer dove (keep it):** in `handover/dove/dove.js`, drop the white edge (`draw(t,1)`, the `edge` pass) and take the outline from 7 to about 3 in a soft dark grey-blue, or none on light parts. Take off the scarf and medal (`scarf()`), the cheeks and the second eye shine. White, one grey and one accent. Slightly longer body, smaller head. One short move, then still (the timing is already right). Show it on Home, in empty screens, after a set and on the finish screen; elsewhere use plain line icons.

## 8. Different backgrounds behind Faith's scrolling verses

It is the Daily tab, the full-height feed (`#sc-feed`, `vfSlide()` 9635).

- **Last version that had them: 1.1.70 (build 296), 25895e8.** Three in turn: sky with the wheat scene, clouds and the toast; pink with a book; yellow with a sun. In its `index.html`: 16428 to 16435, 16534, and the ones that win at 16777 to 16784. They came in with 1.1.43 (b69b9ef).
- **Before that** (build 131, 12714c3, to 1.1.42) every verse had its own soft color wash, picked by the verse's theme: `vfTheme()` 7433 and `.vslide` 1555 in 1.1.70. The function was still in 1.1.70 but the three pictures covered it.
- **Replaced in 1.1.71** (dc72d0c, "Rebuild Faith, Friends and Coach") by one fixed scene behind all verses: now `.sc-scene` 893 to 895, 1666 to 1670, with the dove at 2190 and 2277.
- The drawings and colors they need (`--s-scene`, `--s-book`, `--s-sun`, `--s-cloud`, `--pnk`, `--sun`, `--sky`, `--k`) are all still in 1.1.74 (18583, 18584).

**To bring them back:** put the background on each `.vslide` and switch off the fixed scene (`.sc-scene::before`, `::after` and its background). Words were always the dark `--k` on light colors in 1.1.70; 1.1.74 uses `--sky-ink`, which is white in some themes, so set the slide's text color with its background. Check long verses, the button row, small phones (921, 1689) and sideways (1697), where the scene is hidden today.

**A thought, not asked for:** the new Home scenes in part 9 could be these backgrounds too, one per verse. That gives far more variety than three and one style for both pages.

## 9. The Home header

**Where it is now.** `.hero` in `#v-today` (6103 on). The look that wins is 1997 to 2011, then 2186, 2187, 2238, 2239: a rounded card in `--sky`, the wheat scene `--s-scene` at 680 by 91px along the bottom, one cloud (`::before`) and the dove at 112px (`::after`, `--dv-hi`, `--dv-joy` when the day is done). The sun is hidden (2000). So the dark sky, flat sun and toast in the screenshot are live 1.1.73 and already gone, but it is still one scene on every visit. `--s-scene` is drawn once at 18584 and tinted per theme.

**The quote mark.** Still there in part. `hanging-punctuation:first` (16386) pushes the opening mark outside the text on iPhone; the newer rules reset `text-indent` but not this. In 1.1.74 the card has 20px sides, so the mark hangs into them and isn't cut off, but it isn't lined up with the words below. Either add `hanging-punctuation:none`, or give the text the extra room. The Faith verses do the same with a -.4em indent (897, 1671).

**What makes the Hoop Havoc courts look designed.** Four or five layers with depth (sky, far shapes, one landmark, near shapes), one light source that touches every edge, a small palette per place, and only one or two things moving. Take that, not the pixels: here the shapes are smooth, the colors are quiet and there is no crowd.

**How to build it so it stays quick.**
- One SVG file per scene, `img/scenes/01.svg` and so on, drawn 390 by 260 with room to crop, about 6 to 12 KB each. Not inside `index.html`, which is already 2.4 MB.
- Only the scene on show is loaded, plus the next one after the page settles. Each has a flat sky color set at once, so nothing flashes or jumps. The offline helper keeps files it has fetched; check a newly added folder works offline, and don't add all 29 to its install list.
- Shuffle once, then go through all 29 before any repeats. Change per visit (a new opening, or after 30 minutes away), never while someone is reading.
- The dove is drawn separately on top (`DOVE(pose)`), so scenes and poses can be mixed and the dove can blink.
- One slow movement per scene at most (water, leaves, a lantern), by transform or opacity only. None with reduced motion, `html.rm`, `html.lite`.

**Keeping the verse readable.**
- The top 60% of every scene is plain sky, with nothing busier than a soft cloud. The landmark and the dove live in the bottom 40%.
- Each scene states whether its words are dark or light, and a script checks the words against the lightest and darkest sky color behind them (4.5 to 1 or better).
- Themes: keep each scene's own colors, and tint the sky a little (about 15%) towards the theme's `--sky`. Dark themes use the evening version: same drawing, second palette.
- The longest verse decides the height: test it at 320px and at the largest text size. Without room, the scene shrinks, not the words.

**Text layout.** Small label "Verse of the day", the verse, the reference on its own line, then one main button (Read the chapter) with Share as a round icon beside it. The Pro mark is small next to the name, not a grey badge.

**Dove poses that exist** (`handover/dove/dove.js`): hi, lift, rep, joy, read, rest, drink, eat, cook, duo. Reused as they are in 13 of the 29 below. New ones are mostly the same body with one prop or a turned head.

**29 scenes.** The three to draw first are marked. They cover light, dark and indoor, and use poses that exist, so the style can be settled quickly.

1. **Wheat field at sunrise: standing on a fence post, waving (hi). DRAW FIRST**
2. Olive grove on a hillside: carrying a small branch in its beak (new)
3. **Still lake with mountains at dusk: drinking at the water's edge (drink). DRAW FIRST**
4. **Quiet gym in early light, tall windows: pressing a barbell (lift). DRAW FIRST**
5. Desert dunes under stars: asleep in the warm sand (rest)
6. Kitchen window with bread cooling: stirring a pot (cook)
7. Library with one lamp on: reading at the desk (read)
8. Lighthouse on a cliff: looking out to sea (new, turned head)
9. Vineyard terraces: pecking at a dropped grape (eat)
10. Mountain ridge above the clouds: gliding (new, wings wide)
11. River with stepping stones: hopping to the next one (joy)
12. Small stone chapel in a meadow: sitting on the doorstep (rest)
13. Running track at dawn: jogging in lane one (new)
14. Harbor with a few sails: perched on a mooring post (hi)
15. Pine forest after snow: leaving small footprints (new)
16. Market street before opening: sharing a loaf with a friend (duo)
17. Rainy window with a plant: watching the drops, wrapped in a blanket (new)
18. Lavender rows: smelling a flower (new, head down)
19. Rooftop garden over a calm city: watering the pots (new)
20. Orchard in blossom: catching a petal (new)
21. Rope bridge over a green valley: halfway across, steady (new)
22. Beach at low tide: stretching its wings (new)
23. Rowing boat on a glassy lake: at the oars (new)
24. Autumn park with a bench: reading with leaves around it (read)
25. Northern lights over a cabin: looking up (new, head up)
26. Well in an old courtyard: drinking from a clay bowl (drink)
27. Tent camp by a small fire: warming its wings (new)
28. Waterfall and mossy rocks: shaking off the water (new)
29. City bridge at sunrise: stretching before a walk (new)

All original drawings. No real landmark, brand, team or other app's art.

## 10. Launch-risk fixes a design change could break

### Launch fixes

All of these are in the starting point (read). They came from f4b6b9d.

| Keep | Where | How a design pass breaks it |
|---|---|---|
| Pinch to zoom | viewport line 6; `touch-action:manipulation`; no `gesturestart` blocker | adding `maximum-scale`, or a drawer swipe script that stops every touch |
| Live workout and zoom | `fxFit()` stops when zoomed; the `!zoom` check beside `kbOpen` | rewriting the height sums when the bar goes |
| Bible verses by keyboard | the `.bv` keydown handler, `S.bfoc`, `ACT.bvs` | redrawing the reader |
| The feed's name, role and focus ring | `vfBuild()` 9656, `#sc-feed:focus-visible` | new verse backgrounds, `overflow:hidden` |
| Label on the numbers by period | `.hpscroll` role, name and `tabindex` | restyled History |
| Water buttons read in order | `wadd` buttons' `aria-label` | new Drink page |
| Fasting chips are plain buttons | `x7ftype`, `aria-pressed` | swapping in another control |
| Lighter sync | `cloudHead()` and `syncNow()` | moving sync into the drawer |
| "Try again later" messages | `aiErr()` 8334 and the `rate_limited` cases | new pop-ups that drop the message |
| Server limits | `api/ai.js`, `api/push.js`, `api/stats.js`, `api/votd.js`, `vercel.json` | not design files: leave alone |
| Privacy wording | `privacy.html` and the welcome page's section | the welcome page redesign |
| The check itself | `tests/launch-guards.test.mjs`, `tests/food-amount.test.mjs` | run both before every push |

The new drawer needs the same care: names on every button, focus kept inside, works by keyboard.

### Legal pieces, new in 9dc44f3

| Keep | Where | How a design pass breaks it |
|---|---|---|
| Age question before any account | `#agem` 6560, its style 1285 to 1290; `ageGate()` 12565, `ageNo()` 12557, `ageOk()` 12558; called from `acsignup` 12473 and `acoauth` 12627 | a new sign-up or sign-in button (drawer, welcome page, tour) that skips `ageGate()`; a new pop-up style list that leaves `#agem` out; anything above z-index 9600 |
| Neutral wording | the text inside `ageGate()` | friendlier copy that hints at the right answer, like "13 or older" or "ask a parent". The answer has to stay unguided |
| Age typed in setup | setup's Age box 7980, `ONBACT.next` 8046, `ageTyped()` 12572 | a new setup that drops the step, fills in an age by itself, or moves on without `ONBACT.next` |
| What a too-young answer switches off | reminders 13265, location 12976, usage counts 13994, sync 12333, Settings `g-age` 12658 | new switches in the drawer or Settings that don't ask `ageNo()` |
| Asking before AI | `aiAsk()` 12575, `aiSend()` 12582, used at 8324, 9289 and 13228 | a new Coach, photo or "change this workout" screen that calls `/api/ai` directly. Always go through `aiSend()` |
| The AI switch | Settings > Data `#p-aiok` 6524; messages `age` and `aino` in `aiErr()` 8334 | tidying Settings; new error pop-ups that drop those two messages |
| Renewal terms | `.prorenew` 7129 inside `proBuyHtml()` 7123, and its style 1289 | the new Pro look: the paragraph must stay open, readable and **above** the Get Pro button. Not behind a link, not folded away, not pale or tiny. Also on every new Pro opening or animation that has a buy button |
| Reporting copied work, and the terms | `TERMS` 'Copyright' 7196, `termsOpen()` 7199, `privacy.html#ai` | moving or shortening the terms; losing the links from the welcome page and Settings |
| "When you use AI" | welcome page 6072 | the welcome page redesign |
| Nothing loaded from other companies | `lib/zxing-0.21.3.min.js` (barcode reader) | adding a font, script or animation library by link. Put files in the repo; `privacy.html` depends on it |
| The check itself | `tests/legal.test.mjs` (7 checks) | it looks for these names in the page, so renaming them fails it. Fix the page, not the test |

**Setup, Pro and tour screens need the most care.** Setup: walk it once with a young age and once with an adult age. Pro: open the plans at 320px and at the largest text size and check the renewal lines are read before the button. Tour: it must not start over the age question, and its "tap here" step must not cover it or the AI question. The drawer: close it before either question opens, and return focus to where the person was.

## 11. Order that makes sense

0. Bring in 9dc44f3 first, then run all the tests.
1. Faith header fix, Friends tabs, quote mark, Undo to the same place (small, separate, safe).
2. Calmer dove, then the three first scenes, as a picture to approve before the other 26.
3. The drawer, with the bar's leftovers moved over, then the tour on top of it.
4. Pro look, numbers that roll, placeholders.
5. The rest of the 13 animations in part 12, once the screens they sit on are final.
6. The other scenes, and Faith's backgrounds.

Checks each time: script check, node tests, the 360/390/430 widths, sideways, one dark and one light theme, reduced motion, the largest text size. Then the test copy. Not live.

## 12. The third reel: 13 animations

"13 animations that fix your cheap design". Asked for: all 13. All 13 were watched, each shown without and with the effect. **The reel gives no timings on screen**; times below marked "about" were judged by eye, and the rest are our own suggestions. A long comment under the reel lists its own numbers for an AI to follow. It isn't part of the reel and wasn't used.

| # | Name | How it moves in the reel | Place in Manna | Where in the code |
|---|---|---|---|---|
| 1 | Button press | the button shrinks as it's pressed, then bounces back | every button, one strength (about .97). **Repeats part 6** | three rules today, .98, .96 and .965: 55, 1929, 2667. Keep one |
| 2 | Tab indicator | the dark pill slides and stretches to the next tab while the content fades over | the drawer's highlight, moving between rows, and the tabs inside pages. **Mostly there already** | `glide()` 15764 on, 14045, 14052. Do part 1's fix first |
| 3 | Number counter | the number counts up to its new value and the chart line grows with it, in about a second | calories left on Fuel, then water and streak. **Repeats part 6's rolling numbers: build once** | none today; the day score's bars already move, 11180 |
| 4 | Expanding cards | a card grows into its details, and shrinks back to its old spot so nobody loses their place | a workout card opening into the workout page | `wRow()` 10097 and `.wcard` 10100, into `.fi-dt` 10203 |
| 5 | Magnetic buttons | the button leans gently towards the mouse as it gets close | "Start free" on the welcome page. **Computers only** | `#land .ld-hero` 1432 on |
| 6 | Mouse spotlight | a soft glow follows the mouse over dark cards and lights their edges | the Pro plans, dark themes. **Computers only** | the script is still there and sets `--mx`, `--my`, `--hl` (14212 to 14221), but no style uses them any more |
| 7 | Icon morphing | the icon changes shape instead of being swapped: menu to close, play to pause, plus to tick | menu to close on the drawer's button; pause to play in a workout; plus to tick when food is logged | drawer button (new); `spause` 10634, 10682; `.fd-add` 285 |
| 8 | Expanding buttons | a round icon button widens to show its label ("Add", "Share", "Save") while the mouse is over it; its neighbors move along; it closes on leaving | the round Share button in the new Home header (part 9) | new, in `.hero` 6103. **Phones have no hover**: there, let it widen after the tap to say "Copied", then close |
| 9 | Slide direction | Next brings the new step in from the right, Back from the left | previous and next chapter in the Bible; Back and Next when making a workout | `bbnav` 9781, 9793, 11845; `w-back`, `w-next` 6230. Setup already does it (1390) and so do pages (`pageWay()` 14035) |
| 10 | Animated sorting | rows glide to their new places; the one that moved most is lifted with a shadow | the workout list when a type or level is picked | the list built from `wRow()` 10097. Manna has almost no sort buttons, so this is for filtering |
| 11 | Drag and drop | rows have a grip; while one is dragged the others make room | order of Home's cards in Settings > Look, then exercises in Edit workout | `hsRender()` 11433 with `tmove` 11549; `weup`, `wedn` 10237, 11885 |
| 12 | Interruptible animations | a panel that is still opening turns around at once when tapped again, from where it is | the new drawer, then every pop-up | drawer (new); `modalOpen()` 7775, `modalHide()` 7777, which waits 200ms on a timer |
| 13 | Animated undo | a deleted row folds away, "Deleted, Undo" shows, and Undo puts it back in the same spot with a short outline | removing a food from today's list | `delmeal` 11754 |

**Notes on single ones.**
- **13 is also a small bug.** Undo in `delmeal` 11754 puts the food back at the **end** of the list (`S.meals.push`), which is the reel's "without" example. Remember its place and put it back there. Memory verses (15297) already do.
- **5 and 6 can't show on a phone**, because there is no mouse. Both also risk looking showy next to "more professional". One place each, faint, only under `(hover:hover) and (pointer:fine)`. If something has to be dropped, drop these two first.
- **7:** draw both shapes with the same number of lines, so they can turn into each other by moving. No library needed.
- **8 on phones:** keep an `aria-label` that doesn't change, and reserve the widest size so nothing beside it is pushed off the row at 320px.
- **11:** keep the Up and Down buttons. They are the only way in by keyboard and VoiceOver. Drag by the grip only, so the page can still scroll.
- **12 is a rule more than an effect:** movement starts from where the thing is now (transitions, or `Element.animate` read back with `getComputedStyle`), and a tap is never ignored because something is moving. It matters most for the drawer, so build the drawer this way from the start.
- **1, 2 and 3 are not new work on top of part 6 and part 3.** Do each once.

**Reduced motion.** `swCalm()` (13417) is the one question to ask: it covers the app's own switch (`html.rm`), light mode (`html.lite`) and the phone's setting. When it says calm: no movement, no counting, straight to the end state. Rows still reorder and Undo still works. Colors and short fades may stay. The numbers and labels must be right in the page from the first moment for screen readers: count up in a copy that is hidden from them.

**What could be slow on a phone.**
- 4, 10 and 13: moving many rows. Measure once, then move with `transform` only. Never animate `height` on a long list. Only animate rows that are on screen, about 12 at most.
- 6: a large moving glow repaints the card. Another reason for computers only.
- 11: put the dragged row on its own layer and move the others with `transform`.
- 12: no blur on a panel while it moves; put the glass back when it stops.
- 3: only when the value really changed, not on every visit. `mWatch()` (7784 on) already moves struggling phones to the lighter animations; new ones should respect `html.lite` too.

**Keep it calm.** About .15 to .3s for small things, .35s for a card or the drawer, no bouncing past the end except a small one on the button press. One thing moves at a time.
