> Status, 27 Dec 2026: everything under "Half finished" and "Not started" is done in 1.1.74 (build 301) on `claude/manna-1.1.74`. The dove lives in `handover/dove/dove.js` (drawing) and `run.js` (behaviour); `handover/style/build.py` writes both and the style into `index.html`. Remove this file and `handover/` before a release.

# Hand-over: the unreleased Manna redesign

Remove this file and the `handover/` folder before any release.

## Read first
- **The version number clashes.** This branch calls itself 1.1.73 (build 300). `main` has since shipped a different 1.1.73 (build 300, commit d1b9740, "Overnight UI refinements"). Check `version.json` on `main`; this work most likely becomes the next number after it (1.1.74, build 301), with its own What's new entry above main's.
- **`main` is not merged in here.** Merging it conflicts in three places in `index.html`: the block at the top of the page, the Faith card on a sideways phone, and the first What's new entry. Keep one of the two Faith fixes, both What's new entries, and main's `ui-overnight` style block.
- Nothing goes to `main` or live from this branch. Releasing needs a clear yes from the owner, then `RELEASE.md`. No force push.

## Where things are
| What | Commit or place |
|---|---|
| Last version on the test copy | 9cadee1 |
| The old look to aim for (1.1.70) | 25895e8 |
| Newest work, passes the checks, not on the test copy | f6cb74b, the parent of this commit. `claude/manna-1.1.73` also points there |
| New style source | `handover/style/mix.css` |
| Dove, first new drawing | `handover/dove/dove.js` |
| The four mascot options | `handover/mascot-options/` |

**Edit the style in `mix.css`, not in `index.html`.** `python3 handover/style/build.py` writes it into the `ui-mix` block, so a change made straight in that block is lost at the next build. In `mix.css`, `H ` at the start of a selector becomes `html` with extra weight, `@8` is that weight alone, and `@P{` means the paper theme.

## Finished
- Edit workout, the 1.1.70 rest timer and count-in, daily AI limit, sync and accessibility fixes, offline food amounts.
- Home: verse card, day score with its sun, the day's tasks, week tiles.
- Color cards, tiles and tinted buttons on the other pages, seen at 390 wide in the paper theme and spot-checked in seven others.
- The Daily streak card: a bar to the next badge, small stats, freezes as icons, rules behind "How it works".

## Half finished
- **Crammed text into small visuals.** Done in code for Home, Today's workout, History, Stats, food rows, the drink goal, groups and plans. Seen after the change only on Home, History and Stats, and three layout slips found there were fixed but not looked at again. Pop-ups and Settings still need a sweep.
- **Narrow phones (320 to 374 wide).** Fixes are written, not looked at.
- **The dove.** `dove.js` draws nine poses (hello, lift, cheer, read, rest, drink, eat, cook, two together) as SVG with named groups (`dv-h` head, `dv-w` and `dv-r` wings, `dv-u` upper body, `dv-p` prop, `dv-e` eyes). It is a first draft with no movement, and it is not in the app, which still shows the toast. Known flaws: the raised wing covers part of the olive branch, the barbell runs off the top of the frame, and the wide tail runs off the side of the frame in the side views.

## Not started
**1. Workouts back to how 1.1.70 worked, in the new look.** What differs now:
- The big suggested card pushes the lists down. In 1.1.70 a card showed on top only when a workout was due. Keep the suggestion, below Saved.
- Recent cards showed the date above each card. Keep a one-tap start, but small.
- Workout page order: type, name, facts, then Start workout, Make it my own and Share, exercises, body map, muscle names, schedule.
- The prepare page (sets, reps, weight, rest) always showed. Now it is skipped when weights are known: see the `lr.every(...)` line in `wstart`.
- Template types were icon tiles.
- In a live workout, "Superset with next" and "Watch a demo" sat under Next up.

**2. The dove, redrawn as a whole and put on every page.** It replaces the toast everywhere (style variables `--s-loaf`, `--s-lift`, `--s-cook` and the places that use them). Keep the toast drawings in the files.
- Lifting must read clearly: bar in front, wings that grip it, no olive branch in action poses.
- Water page drinks from a bowl, Eat page eats, a set just logged gets one very quick exercise, Faith reads, the rest timer rests, Friends has two doves, a small cheer when the day's goals are met.
- The app icon and logo stay the black loaf.

**3. Then:** all 16 themes, 320 to 430 wide, sideways, 1240 wide, a live workout, every pop-up, glass off, reduced motion. Bring pictures in threes: 1.1.70, 9cadee1 and the new one, plus the streak card before and after.

## The ask, and its limits
- **Home first and most refined; the whole app about 70% the 1.1.70 look and 30% the current one.** The glass bottom pill, glass buttons and classic font stay.
- **Text:** say each fact once, as a bar, number or icon. Leave safety, health, privacy, payment and consent wording complete and in view. Keep screen reader labels. The ads and video credit card belong to separate work: leave them alone.
- **Workouts:** Edit workout, the 1.1.70 countdowns, logged sets and the safety screens stay.
- **Dove moves:** short and light. Never over a button, the timer or the set entry, and never a delay before the next set. A still pose under reduced motion and low power. Hidden from screen readers. Nothing that ties the dove to how much someone ate or nudges them to eat more or less.
- **Every feature stays:** all pages, 16 themes, offline use, Pro and credits, sharing, schedules, supersets, plate calculator, Coach, Friends, Bible reader, imports, backups, pinch to zoom.

## Design plugins
Use the ones installed in Claude Code on this computer (`/plugin` lists them), and read each one's guide whole before the part it covers. For the dove, use Taste's own mascot guidance: the same head and body in every pose, joined limbs, a shape that reads at 32 px. For movement, use the animation guidance of Emil Kowalski's skills and Impeccable. Check the finished pages against them too, and report per plugin what it changed. Ask the owner before installing anything new or running a plugin's scripts. The app stays one file, with no new library.

## Checks
Run from the repository root after every change:

    python3 handover/style/build.py
    python3 handover/checks/jscheck.py index.html      # 36 scripts, 0 bad
    node --test tests/*.test.mjs                       # 53 pass, 0 fail, 6 skipped

`handover/checks/run.cjs` (workout flow) and `pain.cjs` (safety replies in Edit workout) need the `jsdom` package; ask before installing it, and keep it out of the repository. `run.cjs` ends without an error, `pain.cjs` prints `bad 0`. Bringing back the prepare page may need a small update in both.

## The test copy
`python3 handover/checks/conv.py index.html OUT/index.html` makes the page for the private test copy, next to `sw.js`, `manifest.webmanifest`, `privacy.html` and `version.json`. Data files are named `.wasm` there. Update the existing private test copy, never the public one, after each finished change, and show the version number with it.
