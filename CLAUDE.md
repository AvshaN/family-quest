# Aura: guide for Claude

"Aura" is a working name (2026-11-11); the girls will vote on the real one after
a few days of use. The name is in index.html, manifest.webmanifest, the
wordmark in app.js and the Sheet's `app_name` setting (the emails).

A daily five-question study app for three sisters, built for their dad,
Avsha (Nir). He is a marketing/CRM analyst and a novice coder: he decides,
tests with the girls and gives feedback; Claude writes the code.

## The person and the girls

- **Plain language, step by step** for anything technical he has to do
  (Google, GitHub, phones). Say what you checked and what you couldn't.
- **He never hands over credentials.** Sign-ins, deployments in his Google
  account and repo settings are his; give him the steps.
- **The girls** (13, 13 and 16) are the users. Their first reaction to the
  first prototype was expected to be "too childish": keep the look grown-up
  (dark, glass, editorial type, their own colours), never cartoonish.
- **Privacy:** the girls' names, answers and the family code live only in
  the family's Google Sheet. Keep names out of this repo (the repo may be
  made public for GitHub Pages). Demo names are placeholders.
- **Show it, do not say it** (Avsha, 2026-11-27, of the whole app:
  "whatever can be communicated by visual cues rather than with text,
  should be implemented in this way. for example, the banners 'push with
  your finger' and such could be replaced by an animated glow on an object
  when an action needed. if text can be avoided by clear visual cues,
  that's the route we should take in all aspects of this project, not only
  the creature section"). Before a banner, a hint or a label is written,
  look for the cue that says it: the thing to touch glows or moves, the
  field that is missing shakes, the number that changed pops, a card
  arrives in a glow. Words stay where a cue cannot carry it (who sent a
  gift, an error from the Sheet). The tools (app.js beside `toast`):
  `nope(el)` shakes and glows what is missing or wrong, `arrived(el)`
  brings into view and glows what was just saved or given, `waitCue()`
  pulses the buttons that wait for the Sheet, `examEl(p, date, subj)` finds
  an exam's row on the screen. **Each says whether it found its element,
  and where it did not the caller still says it in words**, so nothing
  passes in silence: keep that shape (`if (!arrived(el)) toast(...)`).
  Done in the creature's section: the care scenes have no hints (below); a
  name not given shakes its field; a new level pops its number; a choice
  reached arrives as its card in a glow; a thing not hers shakes and the
  choices that can give it glow; a thing taken is simply seen on it.
  Done in the rest of the app (his "yes" to a list of them, the same
  evening): an exam form with no date or subject shakes what is missing; an
  exam saved, and a grade saved, glow their row (a grade saved from her
  home screen, where no row of it is left, is still said in words); a
  grade that is not a grade shakes its field; a token Dad gives bursts in
  gold on her name; a tap on a round's button while the Sheet answers
  pulses the waiting buttons. **Still in words, and candidates for the
  next pass** (mostly Dad's own confirmations): "הסימון הוסר" and its
  three siblings, "אושר: המבחן נספר", "המבחן נמחק", "התמונה הוסרה",
  "נשמר. הבנות יראו את זה בכספת.", the notebook page sent, the gift's
  schedule. Scratch `t_cues.js` walks the ones done.

## How it fits together

- `app.js` is the whole app, no build step. `config.js` holds the Apps
  Script URL; empty means demo mode (example history, localStorage only).
- `backend/Code.gs` runs inside the Sheet. Tabs: Settings, Profiles,
  Answers, Tokens, Tests, Pages. API: GET `state | photos`, POST `submit |
  profile | test | untest | grade | gradeok | unflag | block | unblock |
  page | pagedone | redeem | pin | grant | settings`. Timers: `nightlyDigest`,
  `monthlyClose`. `state` sends `api` (2 since 2026-11-14, 3 since
  2026-11-22: photos, 4 the same day: "not learned yet" marks, 5: the gift at
  a month's end, 6 since 2026-11-26: one reading of each tab a request,
  fix-it lessons, a grade after an exam, `exams`, `trend` and `sis`; 7 the
  same day: notebook pages; 8 the same day: the parent's word on a mark,
  a photo and his yes for a grade, the token for three exams; 9 since
  2026-11-27: each girl's creature in her profile; 10 since 2026-12-01: a
  lesson is no points from December; 11 the same day: the family goal's
  number saved from his Settings; 12 since 2026-12-07: a revenge round is
  no points from December, a write answers with the state when asked
  (`back: "state"`), an exam entered twice is kept once; 13 the same day:
  a week of pause for the sisters' streak, and the week the streak began,
  `sis.since`; 14: a token is cashed once; 15: communications; 16 since
  2026-12-17: what she answered when wrong, rehearsals of exams (kind 4),
  each phone's report, `phone` and `phones`; 17 the same day: a full week
  counts whole in the month of its Saturday, and the rows sent begin on a
  Sunday; 18 since 2026-12-18: every row sent carries its hour, and the
  evening email says "not yet" and names who played after the last one; 19:
  a photo with no subject, and one the father passes on in her name (`by`):
  "One camera button", near the end):
  the app is live
  the minute it is pushed, the script only when it is put in the Sheet
  (until 2026-12-16 by his paste; since then by one command on his PC,
  `node tools/script_update.js go`: "His PC", near the end), so anything
  the old script would get wrong (practice rows, deleting an exam) is shown
  only when `api` is 2. Test a build against the old script too.
  Dad's Settings tab says whether the script in the Sheet is current
  (`scriptCard`: `SCRIPT_API` in app.js against the `api` it got), and his
  Today tab warns when it is behind: raise `SCRIPT_API` with `API`, and add a
  line to `SCRIPT_ADDS`. The Sheet shows no trace of a paste until a girl
  plays, and the web app tells nothing without the family code, so this card
  is how to know; ask him what it says.
- **Opening** (`boot`, `sync`, `repaint`, `greet`; Avsha, 2026-11-26: "the
  purple screen and about 30 seconds later the app loads"). A phone that has
  opened the app before opens it from its last copy of the Sheet (`L.cache`)
  and its own copies of the banks (the cache `fq-banks`, which `sw.js` keeps
  over a version), and asks the Sheet and the site meanwhile. Until they
  answer `waiting()` is true: a round cannot start (`waitAttr`, the guards
  in `startQuest`, `startPractice`, `startFix`) and the popups wait, because
  the day's five read her sisters' rows and the exams. A new button that
  starts a round needs the same two things. `repaint` draws the screen again
  quietly when the answer changed anything, and waits while a sheet or a
  round is open or Dad is typing his settings. The script reads each tab
  once a request (`values_`, dropped by `wrote_()` after every write and at
  each entry point: add `wrote_()` after any new write) and formats a row's
  hour only for yesterday's and today's rows. Before: 20 readings and 1,261
  date formats for 315 rows; after, 5 and 22. Since api 18 every row the
  phones are sent has its hour (his day-by-day table), worked out once for
  each moment (`hm_`: a round's rows share one): 185 formats for 762 rows on
  the simulator. **Ask what his Settings' speed line says after it.** `sw.js` serves its copy of a
  file when the site has not answered in 2.5 s, so `index.html` and `app.js`
  can be of two versions for one opening: keep a change to one harmless to
  the other. Dad's Settings tab says how long the Sheet took (`loadCard`):
  ask him what it says. `tools/sheet_sim.js` has `/__lag?ms=` and `/__reads`.
  **A second opening the same day does not wait** (`L.cacheAt`, 2026-12-07):
  a phone whose copy of the Sheet was taken today, with nothing waiting in
  its outbox, opens with its round ready (`SYNC` "ok"), and the Sheet's
  answer still repaints what changed. Only the day's first opening waits.
- **A change does not wait for the Sheet** (`write`, `mirror`, `pushPend`,
  `L.pend`, `takeState`, `sendNow`, `busy`; Avsha, 2026-12-07: "approving a
  test or entering a choice for 'not learned yet' takes a few seconds of
  screen freeze"). Each of those taps waited for two answers of the
  Sheet's, the write and then a whole reading, five to eight seconds with
  the screen as it was. Now his word on a mark (`unflag`, `block`,
  `unblock`), his yes for a grade (`gradeok`), his settings and the gift,
  her exams (`test`, `untest`) and a grade with no photo are made on the
  phone's copy at once (`mirror`: the script's own change, written again in
  app.js, and safe to make twice), kept in `L.pend` and sent after; the
  last of a run asks for the state back (`back: "state"`, api 12: the
  script's answer carries `state_()`, so one answer and no reading); with
  an older script the reading follows by itself. A copy of the Sheet that
  arrives later is taken with every change still waiting, or sent after it
  was asked, made over it again (`takeState`), so an old answer never undoes
  one on the screen. One with no answer waits on the phone and goes again
  in 20 seconds, when the connection comes back, when the app comes to the
  front, at the next opening; one the script refuses is dropped and the
  screen goes back, with a word. His changes carry no PIN while they wait:
  they take it when sent, and wait for his unlock. **A new write to the
  Sheet goes this way only if it can be sent twice without harm**, with its
  `mirror` case; a token given or cashed, and a grade with its photo, wait
  for their answer (`sendNow`), with the button breathing (`.btn.busy`),
  but only for that answer. On a lag of 2.5 s (the simulator's
  `/__lag?ms=2500`): a mark taken, a topic stopped, a grade approved, an
  exam saved or deleted are on the screen in 20-60 ms, against seconds;
  a token given 2.5 s, against twice that. A fault found on the way: a
  change made while a run of sends read the Sheet after it waited for the
  next run, and with the old script nothing started one (a girl's exam
  deleted was never sent); a run ends by starting the next when something
  waits. Scratch `t_fast.js` (every tap timed, what reached the Sheet, the
  requests) and `t_more.js` (a photo grade, a token given), on both
  scripts.
- **Scoring lives in two places** and must stay identical: `stats()` in
  `app.js` and `scoreMonth_()` in `Code.gs` (`POINTS_BY` in both, by month:
  to change a rule, add a line with the month it starts; never edit a past
  one, or closed months change). Until November 2026 a day was 10, a right
  answer 4, a revenge round 8; from December 5, 5, 5 more for a perfect day,
  and a revenge round 5 (at double, missing on purpose and winning it back
  paid more than knowing). `tools/sheet_sim.js` has `/__score` to compare.
  From 2026-11-26 `lesson` (5) is in both lines of both lists, for a day
  with three fix-it answers; no row of that kind is older, so no closed
  month changed.
  **From December 2026 a lesson is no points** (`lesson: 0`; Avsha,
  2026-12-01, looking at November's table: the gymnast twin "is winning
  despite being less accurate than" the eldest "with the same number of
  days answered ... we need to make sure the system rewards perfect runs,
  atm it seems the best way to win is to answer 4 out of 5 and revenge").
  November closed 640, 602, 584 (gymnast twin, eldest, art twin): the
  first two on the same nineteen days, 76 right of 95 against 83, four
  perfect days against twelve. Under November's rule four right and a
  revenge round won was 34 and a perfect day 30, so each miss won back
  was 4 more than knowing it: her revenge rounds gave 96 points, her
  sister's 40. December's rule (his, of 2026-11-14) had closed that, and
  the lesson's points, added twelve days later, opened it again: only a
  girl who misses has a topic stuck, so 5 a day for a lesson is 5 a day
  for missing. Four right, a revenge round and a lesson came to 35, a
  perfect day's worth, and a perfect day with both to 45, which a girl
  with nothing to mend cannot reach. November's rows under December's
  rule: 635 to 605 for the eldest; with a lesson done on every day from
  the day after a topic first stuck (18.11 for the gymnast twin), 625 to
  640. With no points for a lesson, 625, 585, 525. A lesson still grows
  her creature by 6 and is its wish when one is offered: the board counts
  what she knew, the creature her work, as with practice.
  **A rule that needs a newer script says so** (the third item of a line
  in app.js's `POINTS_BY`, `ruleApi`): with an older script in the Sheet
  the app counts by the line under it, so the phones and the month's
  close always agree; in the script the December line is simply changed
  (the month was one day old, and only the art twin's lesson of the 1st
  was in it: her day is 25 where it was 30). `POINTS` is read each time
  it is asked, because which line is this month's can change when the
  Sheet answers. The old December line in app.js can go once api 10 is
  in the Sheet. Scratch `t_points.js` (`points.sh`) checks November as it
  closed, December on both scripts, a lesson by real taps, and two
  made-up girls: all right every day 190, four right with a revenge round
  and a lesson every day 165 (190 each on the old count).
  **Was she missing on purpose?** He wondered whether she "found an
  exploit". Nothing in the rows says so, and they were read for it
  (scratch `nov_points.py`, `nov_rules.py` on a copy of the Sheet): her
  misses took as long as her right answers (a median of 34 seconds to
  31; one of thirteen timed misses was quick); they fall in every place
  of the five; ten of nineteen are math and six of those signed numbers,
  which she also got wrong in revenge rounds, where a wrong answer cost
  her 8 points (five of seventeen lost, the same level-1 question twice).
  Only right or wrong and the seconds are kept, not what she tapped, so
  this is what the rows suggest and no proof. The app itself gives her a
  question from her weakest topic every day (`weakTopic`), which is why
  four of five is her usual day. **Seen on the way, for later**: her
  lesson asked the same three or four level-1 questions five days
  running and her answers got worse (two of three, three times, then
  none of three, one of them a question she had had right three days
  running): the lesson paid the same whatever she answered and has few
  questions to choose from. A lesson that changes its questions, or ends
  with a new one, is worth offering him.
  **Offered and not chosen** (ask before doing either): a revenge round
  at 3, so that every miss costs something even when won back (at 5 a
  second miss on a day already imperfect costs nothing once won back;
  November's rows would be 615, 561, 499), and a larger bonus for a
  perfect day (at 10: 685, 605, 540). Either widens the gap to the art
  twin, who answered 72 in a hundred: tell him that with it.
  **From December 2026 a revenge round is no points either** (api 12, a
  first line in app.js's `POINTS_BY` that needs it; Avsha, 2026-12-07: the
  art twin led although the eldest "has the same number of days answered
  with a slightly higher accuracy, which is what we attempted to fix with
  the new scoring system"). On 1-6 December both played six days, 25 right
  of 30 against 24, two perfect days each; the art twin led 200 to 190 on
  her revenge rounds, 5 to 2 of them. A revenge round comes back for a miss
  2-21 days old, so whoever missed more, November included, has one waiting
  nearly every day, a perfect day too: a perfect day of hers was 40, her
  sister's 35. At any value above 1 it put her ahead (at 3, 190 to 186), so
  none: the board counts the five as they were first answered, and a won
  revenge round lights the map and the family goal as before. 1-6
  December on the new count: 180, 175, 140 (eldest, art twin, gymnast
  twin); November is unchanged (640, 602, 584). It counts for the whole of
  December once the script is pasted, and until then the phones count the
  old way (`ruleApi`), so the board does not jump until the Sheet agrees.
  A card on her board and vault says what changed, until 16 December
  (`news`, "חדש בניקוד"). This replaces the "revenge round at 3" offered
  below: what is offered there is for a later month. Scratch `t_score.js`
  checks the script's ranking against the phone's on both scripts, from a
  copy of the real Answers tab (kept in scratch only).
  **From December 2026 a full week counts whole, in the month its Saturday
  is in** (`whole` in `POINTS_BY`, `monthWeeks` / `monthWeeks_`, api 17;
  Avsha, 2026-12-17, of the board: "why the table in the screenshot shows 1
  week for [the gymnast twin] while she didn't miss any"). Weeks were cut at
  the month's ends. Of 29.11 to 5.12 December held five days, so all five
  were needed: the gymnast twin had played six of the seven, two of them in
  November, and the week was in neither month's table (her own streak and
  its token count whole weeks and always had it). On the rows of 16.12 it
  made 460, 445, 430 into 460, 445, 445, with her second by accuracy; the
  other two had that week already. November keeps the cut weeks it closed
  with (640, 602, 584). A week that ends in January is January's: played
  over the turn of the year on the simulator, script and phone agree on
  both months. The phones hold last month's rows from the Sunday on or
  before its 1st for this (`from` in `state_`).
  **Harder questions are not worth more**: the eldest, at nine in ten,
  is given hardest first (`bandOf`); of her right answers in November 27
  were level 3, of the gymnast twin's 8, for the same points.
- **An Answers row**: `revenge` is 0 (one of the five), 1 (a revenge round),
  2 (practice: no points, counts for the map and the family goal), 3 (a
  fix-it lesson's question) or 4 (a rehearsal of an exam: as practice);
  `secs` is how long her first answer took. `r.r` is truthy for 1 to 4:
  write `r.r === 1` when you mean a revenge round. `answer` (`r.a`, api 16)
  is what she answered when it was wrong, as text; "50:50" for a right one
  with two options taken away; "—" for one left empty in a rehearsal, which
  is wrong in its mark and no miss in the topic (`NO_ANS`).
- **The fix-it lesson** (`stuckOf`, `fixOffer`, `startFix`, `LESSONS`; from
  their first fifteen days, 2026-11-26: one twin had signed numbers wrong 7
  of 12 times, the other perimeter and area 6 of 10). A topic is stuck when,
  over four weeks, her misses less half her right answers come to three or
  more (`FIX`; `stuck_` in Code.gs for the email). The most stuck is offered
  on her home screen from the next day, once a day: the idea (`LESSONS`, by
  pool and topic, written for 22 math topics; add a topic's lines when it
  shows up stuck in another subject), a worked example (a question of her
  twin's half of the pool, which she is never asked), then three questions,
  easiest first, the one she last missed to close. Three answers of kind 3
  in a day earn `lesson` points on a day that counts: 5 in November 2026,
  none from December once the script of api 10 is in the Sheet (see
  "Scoring"), when its screens stop promising points and its result says
  what it gave her creature. A "not learned yet"
  mark does not keep a lesson away; what Dad stopped does. Dad's Today and
  the evening email name what is stuck. Needs api 6: the older script stores
  kind 3 as a revenge round.
- **Difficulty** (`bandOf`, `LEVEL`): over her last two weeks in a pool, nine
  in ten right and her new questions come hardest first; six in ten or
  fewer, easiest first. The eldest got 43 of 45 right once her questions
  were limited to her class's topics; 28 level-3 questions were added for
  her math (g10-math-156 to 183). Write more level 3 when a girl stays in
  the upper band: count them with the loop in the commit of that date.
- **The round** (`newRound`, `settle`, `finishQuest`; Avsha, 2026-11-14, after
  a review found a day of random taps took seconds and paid half a perfect
  day): only the first answer is recorded; a miss rejoins the end of the
  queue until right. A question is typed on a number pad (`typedOf`: math,
  four plain-number options), matched in pairs (`matchOf`: "What does “x”
  mean?"), or four options; `data/README.md` has the rules. Leaving after an
  answer moves on at the return (it used to show the question again).
- **Rushed** (`RUSH`): three of the five in under three seconds each. Dad's
  Today and the email mark it; her result screen says so too. The Me screen
  tells the girls everything Dad sees: keep that line true.
- **Full weeks** (`weeksOf` / `weeks_`, `PATH`): calendar weeks with five
  days played, from 2026-11-15. The streak is on her home screen; every
  fourth full week, in a row or not, is a token (`pathTokens_`, reason
  "weeks N", an email to Dad), so a girl behind on the board has one to play
  for. A token is 100 ₪ of Avsha's money: he chose this.
  **Its popup** (`weeksDue`, `weeksCheck`, `renderWeeks`, `weeksToken`,
  `weeksMade`; Avsha, 2026-12-07: "do we have a popup planned for the
  personal full weeks reward awarding the token? as we've done with the
  winner of the month", and yes to its being seen by all of us and shared
  when two or three earn it the same week): each sister and Dad see it
  once (`L.seenWeeks`, by viewer), for a "weeks N" token of the last two
  weeks, one popup for each week with every girl who earned one in it:
  her photo in a gold wreath, her four weeks as five days each (the last
  gold), and she herself taps "+1 token" for the coin (`claimTok`; her
  `tokenCheck` ceremony is left to it). A girl already shown is drawn dim
  (`.was`) beside a sister who is news. Her own comes as she leaves the
  day's result (`weeksMade` notes it on her phone before the Sheet
  answers). It comes after the exam token in the chain (`POPS`). Dad's
  Settings preview it for one, two or three (`weeksPreview`). Scratch
  `t_streak.js weeks` (`streak.sh`) plays two girls finishing their
  fourth week and every phone opening after, on both scripts.
- **The map** (`knowOf`, `knowMap`, the `know` tab): a topic is known after
  right answers on three different days (`KNOW`). **Practice**
  (`practiceSet`): after the five, two optional rounds a day, mostly what she
  has seen (missed first), so the pools last (eight rounds in an exam week). The Sheet sends `path` and
  `know` for what is older than the two months of rows the phones hold.
- **A page from her notebook** (`pageSheet`, `pageSend`, `fitPage`,
  `syncPages`; `addPage_`, `pageDone_`, `pagesCounted_` in
  Code.gs; Avsha, 2026-11-26, his option A). She photographs a notebook page,
  her homework or a paper she was handed, from her class tab since
  2026-12-01 (below; until then from a small "דף" button at the foot of her
  home screen, which he had not noticed was there): the app shrinks it (1800 px,
  JPEG) and the script saves it in a folder of his Drive ("Aura · מחברות",
  its id in the setting `pages_folder`) with a row in the Pages tab (when,
  date, profile, subject, note, file id, status, questions, done). Dad's
  Today and the evening email list what waits.
  **When he says there are new notebook pages:** read `Pages!A1:I` with the
  Sheets connector and take the rows with an empty status (the head of a
  row's note says what the photo is: "שיעורי בית" her homework, "דף עבודה"
  a paper she was handed, nothing a notebook page; homework with her own
  answers on it also says what she has and has not got: tell him what it
  shows of each girl, he asked for "a clearer idea of their current
  progress in each subject"); open each photo
  with the Drive connector's `download_file_content` on its file id (it
  arrives as a picture; tested 2026-11-26); write the questions by his rule
  for every round (what the curriculum states beside what is on the page
  counts, the next topic does not) and open the topic in `STUDYING`; then
  add each page to `data/pages.json`, `"<file id>": { "n": 12 }` for the
  questions it gave or `{ "skip": "why, in Hebrew" }` for one that cannot be
  read (she sees the reason and a button to photograph again: say what to do
  better); run the checks; publish. **Since 2026-12-31 a photo says nothing of
  itself** (no subject, often no note; `by` "dad" for one he passed on), so
  the entry says it: `{ "n": 102, "s": "math", "t": "רשימת הנושאים למבחן",
  "x": "2027-01-14", "q": ["g10-math-227", "g10-math-328"] }`: `s` its subject,
  `t` what it is, as her popup and her list say it ("שאלות חדשות מ<t> ששלחת",
  so a phrase that follows "מ"), `x` the exam it belongs to (its row then
  shows the questions), `q` the first and last question written from it (more
  pairs may follow): those carry a small camera when she meets them. No name
  and no school in `t`: the file is public. A list of an exam's topics also
  goes into `EXAM_TOPICS`, and its exam into the Tests tab at his word. The first phone that opens the app marks
  the rows through the script (`pagedone`) and she sees "12 שאלות · +5".
  **Do not write the Sheet yourself**: a write of Claude's to the Sheet was
  refused on that day, and this way the questions and the mark arrive
  together. A photo may show the school's name, the family name or an exam
  date: none of it goes into the repo, and an exam date is told to Avsha.
  A page that became questions earns `page` (5) in the month it was marked,
  the first two of each calendar week (`pagesCounted`, in both places).
  The script needs Drive permission: after pasting, he runs `setup` once
  and allows it (SETUP.md), or every request and timer fails.
- **Stars that fade** (`FADE`, `knowLast`, `fadedIn`): a known topic with no
  right answer in four weeks dims on the map and is not counted as known
  until one right answer lights it again; practice brings faded topics
  right after what she missed. The first can fade about 2026-12-09.
- **The sisters' streak** (`sisOf`, `sisCard`; `sisters_` in Code.gs): weeks
  in which every sister had a full week, in a row. Weeks and not days, so a
  rest day breaks nothing; a week not filled sets it back to zero.
  **Its flame** (Avsha, 2026-12-07: "each consecutive week the counter is
  flaming hotter and hotter (peaks at week 12)"; and on what then, "count
  on"): `sisFlame` heats a step a week, from a deep ember to white-hot and
  a blue-white core at twelve (`SIS.peak`, `HEAT`), and stays there; the
  number counts on. `sisTrack` shows the round of twelve (`sisLap`: the
  16th week is the second round's 4th) with the creatures' rewards at 4, 8
  and 12 (`SIS.rung`), lit once passed, the next breathing; `sisNextLine`
  says what the next rung gives when its tier has things.
  **A week of pause** (`pauseCard` in his Settings, `pause_` and the setting
  `pause`, a JSON list of Sundays; api 13): a trip, an exam week. A paused
  week cannot break the streak; if all three still play five days in it, it
  counts as any other (he was told so). Her own full weeks and their token
  know nothing of it. He taps this week, next week or the week after; with
  an older script the card says it needs the new one. `sisters_` returns
  `since`, the week the run began, which the rewards are keyed by (the
  phones work it out from their rows with an older script).
  **Its rewards for the creatures**: see "The sisters' streak, for the
  creatures" under the creature. **Against yourself** (`versusSelf`, `selfCard`):
  her points this week so far against the same weekday last week. Both are
  on the board, and one line of each under her week on the home screen.
- **Good luck** (`luckCheck`, `renderLuck`, `liveLuck`; Avsha, 2026-11-26):
  the day before an exam each sister and Dad see, once, her photo in a
  laurel wreath and "בהצלחה במבחן ב… מחר"; twins sitting the same exam share
  one. Not opened that day: shown on the exam's morning, worded "today".
  Dad's Exams card has a preview link. Her name under her wreath is 32 px
  for one girl, 25 and 20 where two or three share a wish (`.luckavs.n2`,
  `.n3`): at 15 px he found it "too small" on his phone (2026-11-30, the
  first wish he saw for real, the eldest's English exam of 1.12), and of
  26: "let's go a bit bigger". (In the winner's popup her name is the
  headline itself, 54 px.)
- **"Not learned yet"** (`canFlag`, `marksWaiting`, `markRow`, `flagsCard`,
  `stoppedCard`; `unflag_`, `block_`, `unblock_`, `marksSection_` in Code.gs).
  A girl can mark any question "we have not learned this yet" (Avsha,
  2026-11-22). She answers it all the same and it counts; the mark is the
  question's text in the Answers tab's `flag` column. **His rule since
  2026-11-26: a mark changes nothing by itself. He is told and decides.**
  The evening email lists every waiting mark with its question, a popup
  shows it once when he opens the app, and it stays on his Today tab ("Your
  call") until he takes one of three ways: "זה נלמד" removes the mark;
  "לעצור רק את השאלה" stops that one question; "לעצור את כל הנושא" stops its
  topic. Stopping is for her and the girl she shares a class with (the
  pair), is kept in the setting `blocked` (a JSON list: s, pool, t, q, d,
  by, text), clears the marks it settles, and is undone from the "Stopped"
  card ("הכיתה הגיעה לזה: לפתוח"). A stopped question is as one her class
  has not reached (`stopped`, inside `studied()`): out of the five, the
  revenge rounds, practice, the lesson and the map. Until that day a mark
  of hers or her twin's left its topic out of the weakest-topic question
  by itself, and for some hours out of the lesson; two of the first two
  marks were not that (a slip on a rectangle's perimeter; one hard
  question, `−3²`, in the twins' main topic). **At the start of a session,
  read the flag column** and the `blocked` setting's effect in `state`:
  tell Avsha what waits, and never switch a topic off in `STUDYING` for a
  mark; that is his word to give in the app. Stopping needs api 8; with
  api 7 he can only remove.
  **Beside each mark, what was already answered in its topic**
  (`markPast`; his words, 2026-12-01: "another addition to the 'didn't
  learn yet' section, if they answered a similar question/s before and the
  results of those answers. in the case of the twins, also adding if the
  other answered the exact or similar questions with outcomes"). A similar
  question is one of the same topic of the same pool. On his Today and in
  the popup of what waits, under the question: her own answers there (the
  marked one apart), the same question another time if she met it again (a
  revenge round), and for a girl of a pair her classmate's, the very
  question and the topic's others: each a count ("3, מהן 2 נכון") and a
  row of ✓ and ✗, the oldest first, with the questions themselves in a
  fold, the newest first. "עוד לא היו לה" is said too: a topic never
  asked before is news as well. It reads the rows his phone holds (two
  months). **The evening email does not carry it**: the script does not
  know a question's topic (the banks are on the site), so it could only
  say whether her sister had the very question; offer that if he asks.
  Scratch `t_marks.js` stages the rows and walks it.
- **What waits for Dad** (`newsItems`, `newsCheck`, `renderNews`,
  `dadPopups`; Avsha, 2026-11-26: "any other changes that require my
  attention to appear as a popup once when opening the app (along with the
  current), like when a new test is added or notebook images"). After the
  month's popup and the good-luck one, a sheet lists what is new since his
  phone last showed it: the waiting marks with their buttons, a token
  redeemed (to pay), a topic a girl is newly stuck in, notebook pages that
  wait, exams added, grades entered. Each is shown once (`L.dadSeen`, on
  his phone; the first time everything but the marks is taken as seen; what
  he enters himself on his phone is not news). A new thing that needs him
  is a new kind in `newsItems`, with a key that names it.
- **Her weakest topic** (`weakTopic`, `WEAK`): of her two math questions a
  day, the second is from the studied topic with most misses left over the
  last four weeks (a miss one, a right answer half off), a question she has
  not met or met a week ago or more. A mark no longer leaves a topic out
  (2026-11-26); a topic Dad stopped is out, as everywhere.
- **Matching has a fifth meaning** (`pairs.decoy`): in their first eleven
  days all three got every matching right, 20 of 20.
- **A day is played once.** `flush` keeps a batch in `FAM.rows` when the
  Sheet has taken it. It used to drop it from the outbox and wait for the
  next `state`: for a second or three the day looked unplayed, the home
  screen drawn then kept its start button, and on 2026-11-22 one twin played
  her day twice for a second revenge round. `startQuest` also refuses a
  played day, and `submit_` takes five questions and one revenge round a day.
- **What an exam covers** (`EXAM_TOPICS`, by track, subject and date): when
  Avsha sends an exam's page, list its topics there, and for its week the
  subject's three questions and the practice come from them first (four
  practice rounds a day in an exam week, two otherwise). The eldest's
  English test of 24.11.2026 was her sheet "Module E - Test 2 Vocabulary":
  each of its 43 words is asked by translation (matched), by definition and
  in a sentence (`Vocabulary: Test 2`, 129 questions).
- **A sketch for a graph question** (`figSVG`, `figOf`, a question's `fig`;
  the eldest, by Avsha, 2026-12-16: "in math questions that describes an
  x/y graph or will include the graph if appeared in a test or worksheet,
  please add a sketch of the graph and lines to them (as we done with
  formulas)"). A question's `fig` names what is in the picture (points,
  lines, segments, a shape, a parabola: `data/README.md` has the format and
  the rules) and the app draws it under the question, and under a lesson's
  worked example: a pair of axes with no grid and no numbers, so nothing
  can be read off it; a label says only what the question says ("(1, k)"
  stands where k really is). **The line she is asked for is not drawn**:
  ten sketches first had it dashed, and its lean alone ruled out two of
  the four equations in five of them and nearly gave the slope in three
  more (counted, scratch `figs/tighten.py`); a point she is asked for is
  a dot with no name only where the drawn givens show its place anyway
  (two drawn lines meeting, the middle of a drawn segment). **Where the
  picture itself shows the answer among the four, it comes after she
  answers, under the explanation** (`"after": 1`, `figOf(q, "after")`): a
  picture with no numbers still shows which side of an axis a point is
  on, which way a line leans and whether it is steeper than 45 degrees,
  and the wrong answers of these questions are mostly a wrong sign or a
  wrong axis. Twenty-two are so (017, 018, 019, 027, 028, 030, 062, 065,
  068, 073, 080, 083, 085, 086, 095, 117, 118, 142, 145, 146, 157, 167):
  every one where only the right answer of the four fits what the
  picture shows (a count by signs and steepness, scratch
  `figs/tighten.py` and the session's notes), and three the second reader
  named. In 38 more a sketch shown before still rules out one or two of
  the four (two left in 23, three in 15): that is what a sketch does, on
  paper too, and **he was told; stricter is his word** (after for every
  four-answer question, or before only where she types the number). 98 of the grade-10 math questions have one (the
  line's topics, the parabola, midpoint, distance, a triangle's area, the
  parallelograms on the axes); five were left without on purpose (074,
  090, 121, 029, which ask what a picture simply shows and could get an
  `after` sketch, and 103 which has no axes); sixteen draw an unknown at
  its true place, fourteen of them typed on the number pad, where a sign
  is no answer; the twins' bank has no such
  question yet. **When a page of hers shows a graph, the question written
  from it gets its `fig`.** The lines' four colours are fixed, not her
  aura's (two of the auras are near greys), and were run through the
  dataviz skill's palette check on the picture's ground. A label is set by
  the app where it touches the least (`place`); a fourth item on a point
  forces its side. The picture is 204 px high so that the four answers and
  the tools stay on the first screen of a 390 x 844 phone; a question
  typed on the number pad scrolls. `tools/check_bank.py` checks a sketch's
  shape and refuses a label that holds the answer. **How it was checked**:
  every sketch drawn and looked at, the labels' overlaps measured in the
  page; a second reader, blind, worked each question out again and
  compared the lines, the points and the hidden values with the sketch
  (no mistake in any; scratch `figs-review/verify.py`);
  two questions played in Dad's test profile at 390 x 844, one before
  and one after. **Not seen on a
  real phone: ask the eldest** whether it helps, whether it is large
  enough, and whether any picture says too much.
- **The formula sheet** (`FORMULAS`, `openFormulas`; the eldest, 2026-11-22):
  a math question has a "formulas" button that opens the sheet her class is
  handed in tests, whole, over the question. Only what the Ministry's sheet
  gives, for the topics her class has reached: add a section as a topic with
  formulas opens (trigonometry and probability wait). The twins have none.
- **Photos** (the girls, 2026-11-22: "the others should see my picture"):
  her photo is also a cell of the Profiles tab (192 px, under 40,000
  characters), `state` carries a stamp of each (`pic`), and a phone fetches
  the photos (`photos`) only when a stamp is new (`sharePhoto`,
  `fetchPhotos`, `L.pics`). Her Me screen says who sees it and lets her take
  it off. Never in the repo, never in the test profile.
- **Motion** (Avsha, 2026-11-14: the girls react well to animation and
  interesting graphics, "not a simple drawing with a couple frames"). The
  aura is a small WebGL shader behind everything (`auraStart`, `auraMood`,
  `auraPulse`): 120 px across and stretched, every second frame; it drops to
  72 px, then back to the three CSS discs, on a phone under 20 frames a
  second, and the discs are also what reduced motion or no WebGL gets. While
  a round, story or ceremony is open, `body.deep` hides the page under it so
  the one aura shows through. `#fx` carries the short effects (`sparks`,
  `ring`, `streamTo`, `comet`). `paintArt(root)` starts every living canvas
  in a screen: her artwork assembling (`liveArt`; `artPlan` keeps a day's
  piece the same for ever), the gymnast's apparatus of the day (`liveAppar`),
  the stage (`liveStage`), the map's sky (`liveSky`), all through `animate`,
  which stops when the canvas leaves the page. A new token is a ceremony
  (`tokenCheck`). The oldest phone is an old Xiaomi; the others are iPhone
  14 and 16. None of this was seen on a real phone: ask how it runs there.
  Check motion with frames at set times (Playwright with
  `--use-gl=swiftshader`), and run once with `reducedMotion: 'reduce'`.
  An effect over the page must take no taps (`pointer-events:none`), and a
  clip on a screen also cuts its taps: the round first opened through a
  growing `clip-path` circle and quick taps outside it were lost.
- **The daily pick** (`shareOf`, `take`): each pool has one fixed shuffled
  order (`permOf`); girls who share a pool (same `pair`) split it by that
  order, alternate questions each, so the twins never share a question. Each
  girl takes the first questions of her share she hasn't answered (history
  before the day only, so the day's five stay put), then the oldest seen.
  A twin never takes a question her sister has answered: adding questions
  reshuffles the order and so the halves (on 2026-11-13 each twin would have
  met two of her sister's first-day questions on 28-29 Nov). So appending is
  safe; deleting or reordering only changes what comes next.
  `tools/simulate_days.js` plays the coming days and reports repeats (from
  2026-11-13: the twins' math runs out on 28-29 Nov; the eldest's none in 30
  days; from 2026-11-22, with 36 more grade-7 questions on signed numbers and
  on perimeter and area, the twins' math first repeats on 4-5 Dec).
- **The day's "other" subject** (`otherPool`, `OTHER_FAIR`, `OTHER_DAYS`):
  two math, two English and one question from her other subjects, by the
  weights in `TRACKS`. Until 2026-11-26 the subject was drawn at random
  each day. After sixteen days the art twin had met art eight times and
  science and Bible never (her one science day fell in her Hebrew exam's
  week, when the exam's subject takes the place; her one Bible day she did
  not play), and Avsha asked why she had no accuracy in them beside her
  twin of the same class. From 2026-11-27 it is the subject she is most
  owed: the one her daily questions of the last 21 days held on the fewest
  days for its weight, never the subject of the last day she played when
  there is another, a tie settled by the date's seeded draw. It reads only
  rows before the day, so the day's five stay put, and Dad's phone works
  out the same five. Dates before `OTHER_FAIR` keep the old draw. Played
  from their real history, the art twin gets science the first day and
  Bible the second. The same day he asked to "dial back a bit the art
  questions": art's weight went from 3 to 2, the same as science (the old
  draw keeps 3 for past days, `OTHER_OLD`). Geography had come up for neither twin by chance and now will:
  its pool and the Bible's are not limited in `STUDYING` (no notebook of
  either came), so expect "not learned yet" marks there. Dad's month tab
  names under each girl's accuracy bars the subjects with no answer yet.
- **What each class has reached** (`STUDYING` in `app.js`, by track and
  pool): a listed pool gives only those topics, in the five and in revenge
  rounds. The eldest complained on 2026-11-13 of probability and modals she
  hadn't studied; her math is now her notebook's test list (the straight
  line: slope, line equation, parallel lines, axes and two lines meeting,
  midpoint, distance, triangle area, Pythagoras; then from her notebook the
  test's algebra: shortcut multiplication, quadratic equations, algebraic
  fractions; and the parallelogram and rhombus) and her English the present
  simple and progressive and reading, and from her English notebook George
  Eliot's "Count That Day Lost", simile and metaphor, and two word lists
  (Unit 1; Module E Test 2). Her Bible (`g10-bible`, added the same
  day from her notebook) is Tanakh structure and Genesis 1-3, the sentences
  read as an aetiological story.
  Avsha is sending each subject's notebook pages; build each pool from them.
  **His rule for every round** (2026-11-13): the notebooks don't cover all
  that was taught, so compare them with the curriculum, and a topic or part
  the curriculum states beside one in the notes counts as studied (her
  perpendicular lines, beside parallel lines); the topic that comes after it
  does not (the kinds of verb complement; Herzl after Zionism's causes). Say what
  was added this way; the girls will complain if it's wrong.
  Her Hebrew language (`g10-heb`): the argument text, parts of speech and
  the verb / infinitive / action-noun forms, subject, predicate, noun and
  verb complements, logical connectors and the cardinal numbers; since
  2026-12-17 binyan qal and binyan nif'al ("The eldest's Hebrew exam of
  21.12.2026", near the end).
  Her biology (`g10-bio`): homeostasis, surface-to-volume, the membrane and
  transport (diffusion, osmosis, hypo/iso/hypertonic, passive and active),
  the molecules of life and their elements, and the organelles (taught without
  notes, she said); enzymes and the body's systems are written and wait off.
  Her history (`g10-hist`): time concepts, the five W's, the nation and its
  components, the French Revolution, the causes of Zionism (emancipation,
  antisemitism); Herzl onward waits off. Her civics (`g10-civ`, added
  2026-11-13): rights (natural, political, social, group), democracy's
  principles and Israel's electoral system. Code.gs knows `civ` only once
  Avsha pastes the script again (a civics test is refused until then).
  Open a topic as the class reaches it.
  **Her literature is on hold** (Avsha, 2026-11-30: she "isn't studying
  literature (ספרות) at the moment, please hold any related questions
  until further notice"): `"g10-lit": []` in `STUDYING`. An empty list is
  no topic: nothing of the pool is asked (the five, revenge rounds,
  practice, a lesson), it is not the day's "other" subject, an exam in it
  takes no week of focus (`asks`), it leaves her map, and Dad's month tab
  does not name it as a subject still waiting. What she answered stays
  counted. **It comes back on his word only**: take the line out, or list
  the topics her class has reached. (Four days earlier he had stopped one
  of its topics in the app, on her mark: `blocked` in the Sheet still
  holds that.) Scratch `t_hold.js` plays six weeks forward on the new code
  and on a copy of the live one: on the live code her next literature
  question was due on 7 December; the twins' days are the same on both.
  **The twins** (one class, one notebook each for everything, and loose
  worksheets; sent 2026-11-13): `STUDYING.g7` serves both tracks. History is
  time and historical thinking, aliyot (push and pull), the melting pot,
  nation and identity (the ancient world first written for them waits);
  science is science and technology, units and SI, the lab, body and
  material, the greenhouse effect; Hebrew is reading skills, question types,
  fact, opinion and rumour, their word lists; a new pool, `g7-midrash`
  (בית מדרש), is their unit on change (Rabbi Akiva, the fork-girl poem,
  eradication or sublimation, the role model); English is their word list,
  reading and the present tenses. Math is not limited: one worksheet (the
  distributive law) is all that came. Worksheets carry the school's name
  and the girls' family name: keep both out of the repo.
  Their books (covers, same day): English "Teamwork" (7th grade, Band II
  word list; no unit started), science Matmon Hadash "Exploring Matter and
  Energy A" (first gate, materials, open; the particle model, the second
  gate, waits).
- **Exams** (Avsha, 2026-11-13): every exam found in a notebook goes into the
  Sheet's Tests tab (profile id, date as text, subject key, note), as the
  girls' "+ מבחן" does; the eldest's Hebrew 21.12, 8.3 and the internal bagrut
  23.5 were entered that day. For `TEST_LEAD` (7) days before one, three of
  her five come from its subject (`activeTest`, `dailySet`), her home screen
  chip says how long is left, and Dad's Today tab (`examsCard`) and the
  evening and monthly emails (`examsSection_`) list every upcoming exam.
  Since 2026-12-01 her exams are in her class tab (above), not at the
  foot of her home screen; a grade that waits is still asked on her home
  screen too.
  From 2026-11-26: an exam a twin enters is saved for her sister too (a
  switch on the sheet, `#tmates`; Avsha, the same day: the twins share every
  class, English and math too, but their major: art for one, "role models",
  דמויות מופת, for the other); an exam that has passed
  asks for its grade on her home screen (`gradeDue`, `gradeSheet`, the
  script's `grade` action, column F of Tests), and Dad's all-time tab shows
  each girl's weeks as a chart and each exam with the week before it and
  the grade (`trendChart`, `overTime`; the script's `trend_`, `examsPast_`).
  Her Me screen shows her own, and says Dad sees them: keep that true.
  The app's own form takes only a date from today on; the script takes any
  date. So an exam that has already passed (she wants to enter its grade)
  is a row appended to the Tests tab with the Sheets connector, and only
  when Avsha asks for those rows in so many words: on 2026-11-26 he sent
  the eldest's English tests and quizzes of the year (her class group's
  list) and nine were appended (when as text, profile, date as text, `eng`,
  note "מבחן" or "בוחן"); an append he had not asked for was refused
  earlier that day. Read the tab first and do not add an exam that may be
  one already there: her list's 22.11 was held back, because every date on
  it is a Sunday and she already had an English test on 24.11 (two rows for
  one test would count twice for the token). Dates on such a list may be
  the week's Sunday and not the day: the week of focus and the good-luck
  popup follow the row, so say so.
- **Three exams above 85 are a token** (`EXAMTOK` / `EXAM`, `counts`,
  `examCount`, `gradesCard`, `gradeRow`; `setGrade_`, `gradeOk_`,
  `examTokens_` in Code.gs; Avsha, 2026-11-26: "3 exams above 85 grants a
  token, each will need to add an image of the graded test, not only enter
  the grade"). "Above" is 86 and up. She enters the grade with a photo of
  the graded exam (`#gradeFile`, shrunk by `fitPage`, saved in the notebook
  folder of his Drive; its file id is column G of Tests) and it waits for
  his yes (column H: "yes", "no" or empty). His yes is asked for on his
  Today tab ("Grades to confirm", with a link to the photo), in the popup
  of what waits for him and in the evening email (`gradesSection_`); a
  grade he enters himself on his screen (the PIN goes with it) counts at
  once, with no photo. A girl changing a grade empties his yes. Every third
  counted exam the script grants a token, reason "exams 3", "exams 6", and
  emails him; un-approving later takes no token back. A token is 100 ₪ of
  his money, which is why his yes is in the way: he did not ask for the
  approval step in so many words, so take it out if he says so. Her vault
  shows the dots; chips by each grade say where it stands. Needs api 8.
- **The token's popup, seen by all of us** (`starDue`, `starCheck`,
  `renderStar`, `starToken`, `closeStar`; his words: "another 'congrats'
  popup, animated and personalized as possible, shared once between all of
  us"). Each sister and Dad see it once (`L.seenStar`, by viewer), for a
  token of the last three weeks: her photo in a gold wreath in her colours
  (`liveLuck` with `data-gold`), her three grades as medals that turn in
  and count up, her own kind of piece, a comet and sparks. She taps "+1
  token" for the coin and gets no second ceremony (`claimTok`; `tokenCheck`
  leaves an exam token to this popup). Dad sees it the moment his yes
  grants it. A preview link is on his Exams card.
- **The popups of an opening** come one at a time, each as the one before
  it is closed, until nothing is due (`POPS`, `popupsFrom`): the month's
  winner (and her recap of the month if she asks for it), the exam token,
  good luck, for Dad what waits, for a girl a new token's ceremony
  (`tokenCheck`), and last the fact of the day. His words, 2026-11-30,
  after a wish for an exam was all his opening showed and the fact came
  only once he had closed the app and opened it again: "I don't believe
  the girls will open the app, close it completely and open it again
  daily, so the current popup logic won't work, we need to show them one
  at the time, when closing the 1st, the 2nd pops up and the next ones if
  pending. fact of the day can be the lowest priority and shown last".
  (Until then the fact kept away from an opening that had shown another
  popup, and a girl's wish was followed by nothing.) **Every way a popup
  closes goes on with `popupsFrom` from the place after its own**
  (`POP_NEWS`, `POP_TOKEN`, `POP_FACT` name the places): its button, and
  also the news sheet closing by itself when its last mark is settled,
  the recap's last slide (`closeStory`, `then`), the token ceremony's "to
  the vault" (`data-pops`). A chain that stops leaves the rest unseen
  until another day's opening, which is the fault he met. A new popup is
  a new entry in `POPS` and a close that goes on. Scratch `t_chain.js`
  plays two days and asks for each phone's whole chain in one opening and
  nothing at the next; `t_dec1.js` has the 1st of a month.
- **The fact of the day** (`loadFacts`, `factOf`, `factCheck`, `openFact`,
  `factPicture`, `factShare`, `factRow`; `data/facts.json`,
  `data/facts/<id>.webp`, `tools/facts.py`; Avsha, 2026-11-26: "a shared
  daily popup once when opening the app with an interesting fact of the
  day, a general fact not from their classes ... something impressive they
  can share with their friends", with a picture). The file lists the facts
  in order from its `start` date, so all four read the same one on a day;
  each sees its popup once that day (`L.seenFact`, by viewer) and it stays
  as a card on her home screen and at the foot of Dad's Today. It is the
  last of an opening's popups: whatever else is due comes first, and it
  follows when that is closed (since 2026-11-30; before, it kept away from
  an opening that had another popup).
  Nothing of it touches the Sheet, so it needs no script. Sharing sends one
  picture made in the page (photo, headline, text, credit; a JPEG, because
  WhatsApp takes a WebP for a sticker), prepared when the popup opens
  because a share sheet opens only straight from a tap. **Never share the
  app's address: it carries the family code.**
  The first 61 run from 2026-11-26 to 2027-01-25 and 42 more, added
  2026-12-26, to 2027-03-08; after the last the list goes round again, so
  add at the end before that. **Every fact is checked
  against a published source before it goes in** (he was told so): the
  first 61 were checked by three agents with web search, which corrected
  about twenty (the Eiffel Tower grows centimetres, not 15; a blue whale's
  heart is a golf cart, not a car; "honey still edible after 3,000 years"
  is unproven) and found one disputed (more stars than grains of sand: out).
  Leave out what experts dispute, and keep to what the source says: the
  girls repeat these to friends. The source is the last column of
  `data/facts/CREDITS.md`.
  **Pictures**: public domain, CC0, CC BY or CC BY-SA only, never an
  AI-made picture of a real animal or planet; the short credit is shown on
  the picture and travels on the shared one, the full one is a row of
  CREDITS.md. `python3 tools/facts.py image <id> <file>` cuts one to
  900 x 600; look at every picture after cutting it. From this machine
  NASA's library answers freely (`images-api.nasa.gov/search?q=`, then
  `/asset/<id>`). Wikimedia's API and its `Special:FilePath` refuse after a
  few requests (429); what works is one batched request (the lead picture
  of up to 50 Wikipedia articles: `prop=pageimages&piprop=name`), the
  files straight from `upload.wikimedia.org/wikipedia/commons/<a>/<ab>/
  <File_name>` (a and ab from the MD5 of the name with underscores; a
  `thumb/.../1280px-` copy when there is one), and the licences through a
  web-fetch agent on the API address (`prop=imageinfo&iiprop=extmetadata`).
  On 2026-12-26 the files' own address refused too, after about seven
  quick requests (429, "retry-after: 10"): **one request at a time, seven
  seconds apart, and after a refusal the wait it names and a little more**
  brought all 43. A file that was renamed answers 404 at its old name: ask
  the API once for the real one (`titles=File:...&redirects=1`). A picture
  of fine detail all over is too heavy at 900 x 600: `--soft`, in the
  tool's head.
- **The emails** (`report_` builds what they show; `shell_`, `todaySection_`, `monthSection_`,
  `focusSection_`, `lifetimeSection_`): tables in inline styles. Never put a name next to a
  score like "3/5": Gmail read a girl's name followed by ": 3/5" as a street address (her name as the street, 3 the number, 5 the flat) and linked it to Maps
  (2026-11-11). Scores are "3 מתוך 5" and `nm_()` puts an invisible joiner in each name.
  The digest timer has `nearMinute(0)`; without it Google fires at any minute of the hour.
  **A girl may play after the evening email** (Avsha, 2026-12-18: the email had the gymnast
  twin missing and the app had her playing; she played at 22:32, the email went at 21:00).
  Since api 18 the email says "עוד לא שיחקה" (its headline "עוד לא שיחקה: ..."), and the next
  evening's says under its Today table who played yesterday after `digest_hour` and when
  (`lateYesterday_`: "אתמול אחרי 21:00: ... שיחקה ב־22:32, 4 מתוך 5"). Moving the email later
  was not chosen: it needs `setup` run again in the editor, and a day still ends after it.
- **Dad's screen is laid out to be found in** (2026-12-01; app.js
  "Dad's screen, laid out to be found in", app.css's last block). His
  words: "although we have tabs, the scrolling down in some is very long
  and I find it hard to distinguish between the sections at a glance, can
  you find ways to make the presentation more pleasant, clearer, easier
  to navigate". On a copy of the family's rows his Today was 4.3 screens
  (the exams' table alone more than one: every exam of the year), his
  Settings 2.9, and every section the same glass card under a small grey
  English label. Now a tab function returns a list of sections
  (`psec(id, name, title, html, aside, n)`; one with nothing in it is not
  drawn; `{ html }` is a thing with no title, the fact's card):
  each is a title on open ground, an icon (`PICON`) and a Hebrew name in
  the display face, with its cards under it. **The tabs and, under
  them, a row of the tab's sections stay at the top of the screen**
  (`.pnav`, sticky; `.pjump`: a tap goes to the section, `pjump`; the one
  in view is lit, `pspy`; the bar takes its dark ground only once held,
  `.stuck`). **What waits for his word is Today's first section and the
  only warm colour on the screen** (`call`: the marks, the grades to
  confirm, the notebook pages that wait; its button in the row carries
  the count; with nothing waiting the section is not there). **What is
  long is a fold with its gist on it** (`pfold`; `pmore` inside a card),
  shut at first and then as he last left it on that phone (`L.pfold`; a
  fold given "always" is open whatever he did, for a fault he must see:
  the script behind, a slow Sheet): each girl's questions of the day (her
  score, her mistakes, "stuck", on the fold), the exams past the coming
  fortnight (`EXAMS_NEAR`; three are always shown), how exams work, what
  is stopped, each girl's month and her weeks, the tokens' history, the
  gift at a month's end, and the system's four lines (script, speed,
  sound, the evening email), each with its state on the fold. Settings
  are four groups: the goal and the prizes, tokens as gifts, the test
  profile, the system. A card inside a section has a Hebrew name in
  ordinary type (`.plabel`) where the English label was. Today is 2.9
  screens with a mark waiting and Settings 2.3. **A new thing on his
  screen is a section or a card in one, never a loose card**, and a long
  one is a fold. `arrived()` opens a shut fold round the row it glows.
  The page's side gutter is 26 px (the page's 18 and the body's 8): the
  bar's negative margin is that. **The date at its top** is the day, the
  month and the weekday at 36 px, "1 דצמבר, יום שלישי" (his words the
  same afternoon, on seeing the pictures: "the month and day at the top
  of the screen should be a bit smaller and structured as: 1 דצמבר, יום
  שלישי"; it was "דצמבר, יום 1" at 46, and the small label over it,
  which gave the date again in figures, is now the one word). Scratch `look_parent.js OUT TAG` takes
  each tab whole and lists its sections with their heights;
  `t_parent.js` (`parent.sh`) walks the folds, the row of sections, the
  goal's field, 360 x 640 with reduced motion, on both scripts. **Not
  seen on a real phone**: the held bar on the old Xiaomi (it blurs what
  passes under it), and whether 115 px of bar is too much of a small
  screen: ask. The girls' tabs were not touched: offer the same if he
  likes it.
- **Dad's screen in a PC window** (2026-12-16; app.js "Dad's screen in a PC
  window", app.css's last block). His words, of the read-only page first
  made for his PC ("His PC", near the end): "I described it as a companion
  app which wasn't the correct term, I'd like this app to have the same
  options/features like the parent phone app and then some. it's easier
  and more useful for me to review everything on this pc than on the
  phone, which the email provides to some degree but not interactively. I
  only use my phone when necessary". So the PC's app **is this screen**,
  opened on the PC from the family's link and installed from the browser
  as an app: every tab, button and write is the phone's, by the same code,
  with his code and PIN typed by him as on the phone. In a window of 1000
  px and more (`DESK`, set in `show`; `body.desk`) the tabs stand in a rail
  at the side with the tab's sections under them, the Sheet's last reading
  and the lock at its foot (`deskParent`); the sections lie in two columns
  from 1240 px (`DESK_SIDE` names the second column's, `DESK_WIDE` the
  ones that take the whole width); what waits for him is first, its rows
  side by side; a girl's fold is open until he shuts it and the three
  stand side by side. Under 1000 px it is the phone's screen to the
  letter. **One tab is the PC's alone, "מעקב"** (`parentTrack`): eight
  weeks day by day for the three (a cell in her colour, fuller the more of
  her five were right; a tap shows what each was asked that day and how
  she answered, arrows step a day; since 2026-12-18, his three notes on
  it: a cell's tip and a day's head have the hour of her five, every day's
  from the script of api 18 and yesterday's and today's before it, which
  is what the script had sent; a week's date stands over its Sunday, the
  week's first cell from the right, where it had stood over its Saturday;
  and the table starts at the first week the phone holds rows of, so
  that no week stands empty before the app began, nor in a month's first
  days, when the phones hold rows from the Sunday before last month's
  1st and eight weeks reach further: `--wk` is the count), and **the new questions left in each
  subject as days of play** (`stockOf`: her share of the pool that her
  class has reached and that neither she nor her classmate has met, at
  two a day for math and English and by the subject's weight for the
  fifth; under 14 days gold, under 7 red: this is where a refill is seen
  coming). It reads the rows the app holds (two months). A PC window is
  left open, so it reads the Sheet again when he comes back to it, five
  minutes apart at most, and by the round button (`deskSync`); it starts
  a new day by itself after midnight; his PIN can be typed on the
  keyboard; the rail offers "install" where the browser allows it. **A
  new section of his gets a place**: add its id to `DESK_SIDE` or
  `DESK_WIDE`, or it goes to the first column. Walked on the simulator
  with a copy of the family's rows (scratch `companion-test/stage.js`
  stages it; `_yard.html?k=TEST42`): every tab at 1440, 1100 and 400 px
  (no sideways scroll; at 400 the phone's four tabs), a mark taken off
  from the PC layout reaching the Sheet, a day chosen and stepped, the
  reading again, the lock and the typed PIN, his test profile and back.
  **Not seen from here**: the live site in his own browser on the PC, the
  install as an app, how the popups (phone-shaped sheets in the middle)
  feel on a wide window. **Ask.** Next, his to choose: the popups and
  sheets laid out for the PC; a notebook photo opened large beside its
  row; the bank's questions by topic with who answered what; the points
  and the board by any week.
- **The girls' tabs are laid out as his** (2026-12-01, the same day: "do
  the same for the girls' tabs with a few updates"; app.js "the girls' tab
  bar", "the girls' tabs, laid out as his"). **Six tabs**: today, her
  creature, the class, the map, the board, the vault (`GIRL_TABS`,
  `tabBar`); her own screen ("me") is the round button at the head of
  every tab, with a way back. **The bar is built by app.js, not by
  index.html** (whose five buttons are what an older page had: the two
  files can be of two versions for one opening), its columns set in the
  button's own style so that an older app.css still lays it out. Her
  creature's face and its name are its tab; a dot on a tab says something
  waits there (care, a choice, a gift, its first world; a grade to enter).
  A tab is a head (`ghead`) and a list of sections as on his screen
  (`gpage`, `psec`; `PICON` has the girls' icons too); with more than two
  named sections their row is held at the top (`.gnav`: his row, without
  his tabs over it). The home screen has no row: its first cards are the
  day's own, untitled (the five, her lesson, a grade that waits, one quiet
  line to the class tab when she has sent nothing for a week,
  `shareNudge`; until she has a creature, its invitation), then "this
  week", the fact, the month. Its three numbers are buttons to the board
  and the vault. **What is long is a fold**: each subject of her map (the
  map was 5.2 screens on a copy of the family's rows and is 2.1; a
  subject's tile opens its fold and brings it into view, `toSubj`), her
  weeks in numbers on her own screen, the older exams and pages. The
  cards' small English labels are Hebrew names in ordinary type
  (`.plabel`), as on his screen; the hero's, the piece's flavour word and
  the black card's are left. Her exams left her own screen for the class
  tab (`overTime(p, false, true)`); its line of what Dad sees is still
  true: keep it so. Scratch `look_girl.js OUT TAG GIRL [WxH]` takes each
  tab whole with its blocks' heights; `t_share.js` walks the bar at
  360 x 640 (six tabs of 52 x 56 px), every tab's sections, the row, the
  folds.
- **The class tab** (`renderShare`, `PAGE_KINDS`, `pageKind`, `examBackSheet`,
  `petGive`, `sharedToast`; his words: "right now they can add screenshots
  for tests but I want them to add homework or papers they received that
  will help us shape their questions accordingly and get a clearer idea of
  their current progress in each subject. the test additions and now
  homework sharing should have its own tab and easy access, maybe even
  offering growth points when done, I really think encouraging them to
  share with us as much as possible is the key for keeping the app
  relevant and synced to their currently learned subjects"). It had five
  large buttons (a notebook page, homework, a paper she was handed, an exam
  that is coming, an exam that came back); **since 2026-12-31 the first
  three are one camera button that asks nothing** ("One camera button", near
  the end). Then what waits for her (a grade to
  enter, in the one warm colour, as his "waits for you"), her exams (the
  coming ones with their delete; the past ones with grade, chip and the
  three-exam dots, three shown and the rest in a fold), and what became of
  what she sent, with a fold of who sees it and what it gives.
  **What a photo is went at the head of the row's note, in words** (until
  that day; an exam's list of topics still does)
  (`PAGE_KINDS[k].tag`: "שיעורי בית: ...", "דף עבודה: ..."; a notebook
  page has none): the script of api 7 keeps a note as it comes, so nothing
  was pasted and the row reads right in the Sheet; Dad's card names the
  kind beside the subject. **An exam that came back** and has no grade is
  picked from a list; one that was never entered is entered with its past
  date (`testSheet(null, null, true)`: yesterday to sixty days back; the
  script always took any date) and its grade is asked at once. A twin's
  switch saves it for her sister too, as ever: two rows for one exam count
  twice for the token only if he approves both, and each needs its own
  photo. Everything saved here returns here (`show(view)`), its row
  arriving in a glow.
  **Sharing is growth for her creature**, his "growth points": `D` a photo
  sent (`PET.page` 4, the day's first `PET.pages` 2: read off the Pages
  rows by `petCredit`, so another phone of hers counts it too), `X` an
  exam entered (3) and `G` a grade entered (4), each once a day
  (`petGive`, at the moment). Growth and not points: the board still
  counts only what she knew (a page that became questions is still 5
  points, two a week, as before). Each button shows what it gives, with
  her creature's face, and a check once the day's is taken; the thanks
  say it ("נשלח. תודה! +4 ל..."). A photo of nothing is 4 growth, two a
  day at most, and he sees every photo: he was told. **Dad's test
  profile keeps its pages on his phone** (`L.sand.pages`; `canPage()` is
  true there), so he can try the whole tab and nothing is sent.
- **Dad's screen** has tabs (`parentToday`, `parentMonth`, `parentLife`, `parentSettings`);
  all-time numbers come from `state_().lifetime` and `tokenLog` (all the Answers tab, not just
  the two months of rows the phones get), computed in the demo from what the app holds.
  His PIN unlock lasts the session (`keepUnlock`, sessionStorage): the phone's pull-down
  reload keeps him in, on the same tab; reopening the app, leaving his screen or a girl
  claiming the phone asks for it again (2026-11-14).
  **His own phone knows his PIN** (`pinDigest`, `L.pinH`, only where `L.parent`;
  2026-12-07): the first time, the dots breathe while the Sheet checks it (2.5
  to 4 seconds); after that a SHA-256 digest of the code and the PIN, kept on
  that phone, opens his screen at once (90 ms) and the Sheet is asked behind
  it. If the Sheet then refuses (he changed the PIN in the Sheet), the digest
  is dropped and the PIN asked again. Never the PIN itself, and never on a
  girl's phone.
- **Dad's test profile** (`SANDBOX`, entered from his Settings tab; Avsha,
  2026-11-14): a girl's app for a profile "test" that only his phone knows,
  following the questions of the girl he picks. Its answers and exams live
  in `L.sand`; nothing of it is sent (every `api` call and the outbox are
  skipped while `SANDBOX` is set), it is on the board only on his phone and
  only while he is in it, the right answer is written under each question,
  and "reset" lets him play the day again. A new write to the Sheet needs
  the same `!SANDBOX` guard; `walk`-style tests should count POSTs.
- **The month's winner, and Dad's gift** (`monthCheck`, `openPops`,
  `renderPop`; Avsha, 2026-11-22). In a month's first week, the first time
  each girl opens the app (and Dad unlocks his screen), a popup names last
  month's winner: her photo under a crown, her points, in her colours and
  with her kind of result piece. The winner taps "+1 token" and the coin
  comes in. Dad can schedule a gift on his Settings tab (`bonusCard`): a
  token on the 1st for each girl he ticks who played enough days in the
  month's last full week, with a line of his own; the script grants it
  (`bonusTokens_`, reason "dedication YYYY-MM", setting `bonus` as
  "month|ids|days|week") and her popup follows the winner's. The first was
  for November 2026, for their dedication. A token taken in a popup gets no
  second ceremony (`claimTok`, `L.preTok`). A preview button shows him both.
  An app left open overnight reloads when she returns to it on a new day.
  **The first close ran by itself**: on 2026-12-01 at 00:26 the Tokens
  tab got its four rows, a dedication token for each of the three and the
  winner's for the gymnast twin (read that morning), and the email came
  ("I received the email"). The month's close needs nothing from him.
  **The first month ever closes on 2026-12-01**, and he asked the day
  before to "make sure the popups for tomorrow are still active". It was
  rehearsed on a copy of the family's own rows ("A rehearsal", under
  Checking work): the Sheet's `bonus` was still set for all three, each
  had her five days of the week of 22.11, the script grants the three
  dedication tokens and the winner's at 00:30 and nothing twice, a phone
  opened before 00:30 shows both popups from its own rows and is not shown
  them again, the phone's November table is the script's, and the wish for
  the eldest's English exam of the 1st showed on the 30th ("tomorrow") and
  on the 1st ("today") for a phone not opened the day before. What cannot
  be seen from here is the timer in his Google account, which has never
  yet had a 1st to act on: **ask whether the email "Aura · נובמבר: ...
  אלופת החודש" came and whether the Tokens tab has its four rows**. If
  not, `monthlyClose` run by hand in the script editor on the 1st does it
  (on any other day it does nothing; the phones show the popups either
  way, and the tokens arrive when the script has run).
  **A trap found in the rehearsal and closed** (`giftFor`): the `bonus`
  setting holds one month, so had he set December's gift on the 1st
  before a girl opened the app, her "From Dad" popup would not have
  shown (the token would still have come, with the plain ceremony). Now
  her token of that month in the log ("dedication 2026-11") also says
  she is owed the popup.
- **The family goal is 400 right answers a month** (he set it in his
  Settings at the start of December 2026, he said on 2026-12-18; a
  note that December's 307 by the 18th had passed it was wrong). It was
  250, then 300 from 2026-12-01 (Avsha: "increase the family goal to
  300"). It is the `goal`
  row of the Sheet's Settings tab, which Claude changed at his word, the
  one cell (`Settings!B6`; column A was read to find it, never the rows
  of the family code and the PIN). The same day he asked for "a field for
  the goal number in settings": it is the first field of his Settings
  (`#pgn`, `GOAL`: a whole number from 50 to 5,000, or the field shakes
  and nothing is saved), saved with the prizes (`saveSettings_` takes
  `goal` from api 11). With an older script the number is shown and not
  asked for (`canGoal`): a save would report success and change nothing.
  The 250 in app.js and Code.gs is only what a new Sheet or the demo
  starts with. In November's twenty days the three had about 320 right
  answers together, so 300 is some three weeks of a full month: he was
  told.
- **Ties share a place** (`placeOf` / `placeOf_`): equal points, accuracy
  and days. A tie for first on the 1st gives each girl in it a token.
- **Banks:** `data/bank/<pool>.json`, format in `data/README.md`;
  `options[0]` is always right; `{...}` marks left-to-right math in Hebrew.
  Run `python3 tools/check_bank.py` after any change.
- **Tracks** (`TRACKS` in `app.js`): `g10-bio` (eldest), `g7` (gymnast
  twin), `g7-art` (art twin). Profiles in the Sheet point at a track.

## Checking work

- `node --check app.js`
- `python3 tools/check_bank.py`
- `python3 tools/facts.py check` after touching the facts or their pictures.
- `python3 tools/art.py check` after touching the art or a line that names a
  picture: every picture app.js names is in `art/`, and each sheet fits.
- `python3 tools/sounds.py check` after touching the sounds or a line that
  plays one: every sound the table names is in `audio/`, and every name the
  app asks for is one of SOUNDS.md. (On his PC with ComfyUI's Python:
  `C:\Users\user\ComfyUI\.venv\Scripts\python.exe`.)
- `python3 tools/build_preview.py /tmp/x.html --names "A,B,C"` and open it
  (or walk it with Playwright) for a demo-mode look at every screen.
- The walks of 2026-11-26 are the pattern for a new feature: stage rows with
  `/__load`, open a phone with Playwright, answer through real taps (the
  round's form is `FQ_TEST.api.round().form`), then compare `stats()` with
  `/__score`. Run a build against the script of `origin/main` too (a copy of
  the repo with that `Code.gs`, on another port), and Dad's test profile
  with the POSTs counted.
- `node tools/stock.js TABS.json` says what the questions are short of, by the
  app's own pick (its head has the file's form).
- `node tools/script_update.js` (his PC only) reads the Sheet's own
  script: which api the web app runs, whether it is `backend/Code.gs`,
  and that its address is config.js's. It changes nothing; `go` does.
- `node tools/companion/build.js` (his PC) after a change to the
  companion's page, the banks or `STUDYING`; `node tools/companion/serve.js`
  for a look at it ("His PC", near the end).
- `node tools/sheet_sim.js 8765` runs `Code.gs` on an in-memory Sheet and
  serves the app live against it (`/?k=TEST42`; `/__run?fn=...&now=...`
  runs a timer, `/__sheet?tab=...` shows a tab, `/__now?t=...` sets the
  script's clock, `/__load` stages rows (a first cell such as
  `2026-12-17T22:32:00+02:00` is kept as a date and time, as the Sheet keeps it), `/__score` gives its ranking,
  `/__mails` the emails sent). With Playwright's `page.clock.setFixedTime`
  on the phone's side, any date can be played.
- **A rehearsal on the family's own rows** (2026-11-30, scratch
  `t_dec1.js`). Read the tabs with the Sheets connector's `get_spreadsheet`
  (`includeGridData`, the fields `sheets.properties.title` and
  `sheets.data.rowData.values.formattedValue`; its answer is saved as a
  file), stage them in the simulator (`/__load` for Answers and Tests, the
  `profile` action for each creature, the `settings` action for the gift),
  and play the dates with `/__now` and the phone's clock
  (`page.clock.install`, then `resume`; the context's `timezoneId`
  "Asia/Jerusalem"; a phone of the day before is the same
  `storageState`). The copy stays in the scratch folder: names and photos
  never go into the repo. A button that pulses for ever (the token's) is
  clicked with `force`: Playwright waits for it to stand still.
- **In a month's first week the demo opens on the month's winner** (and a
  family with a last month does too). On 2026-12-01, the first 1st the
  walks met, six walks of the demo page failed waiting for a home screen
  that lay under that popup; the code of the day before failed the same
  way, so it was the date. The scratch walks now close the winner's popup
  and Dad's gift as they appear, her token taken first (`phone()` in
  lib.js, and the same lines in the walks that open their own page);
  `phone(br, opts, "month")` leaves them for a walk that is about them
  (`t_art_tie.js`), `true` leaves the fact too. The browser's "Blocked
  call to navigator.vibrate" is not counted as a fault: a popup at
  opening buzzes before any tap.
- **The walks of 2026-12-01** (scratch): `t_share.js` (the bar of six at
  360 x 640, each tab's sections and row, the map's folds, the class tab:
  an exam, one that came back, homework photographed, what each gives her
  creature, Dad's card, his test profile sending nothing), `t_world.js`
  with `NO_WORLD=1` (the tab bar over the creature's screens, the first
  choice, what moves, a milestone's world, moving, the Sheet's copy on
  another phone, a sister's visit and Dad's, a painting that does not
  come, reduced motion, a round ending back in its world), `t_marks.js`
  (a mark's history, on staged rows); each also against the script of
  origin/main. **A walk's creature is housed without the choice**
  (`FQ_TEST.world`, set by `phone()` in lib.js and in the walks that write
  their own flags): without it the first choice of a world opens over the
  creature's screen the first time a walk comes to its tab. In the walks
  the way home from the creature is the tab (`#tabs [data-to=home]`), the
  way to it `#tabs [data-to=pet]`, an exam is entered from
  `.shtile[data-act=addTest]` in the class tab, and her exams' rows are
  `#ps-exams .exrow`. **Close a popup by its button's own click**
  (`evaluate(() => b.click())`): a forced tap at the close button's place,
  in a sheet scrolled past it, took a mark off under it in one walk.
- With `window.FQ_TEST = {}` set before the app loads, `FQ_TEST.api` gives a
  test the round on screen (`round()`), `typedOf`, `weeksOf`, `knowMap`,
  `ranking` and more, to answer right or wrong through real taps.
- The real Sheet can be read with the Google Sheets connector (the file is
  "Aura" in Avsha's Drive). Never repeat the family code or PIN in chat.
- **A failed test stops the push.** On 2026-11-14 a live walk failed, the
  output was piped through a grep that hid the reason, and the push in the
  same command went out: the tap-blocking opening was live for ten minutes.
  Run the tests, read their end, then push in a separate step.
- After changing app files, bump `VERSION` in `sw.js` so phones update.
- **Check the push reached the site**: the live `sw.js` should show the new
  `VERSION` within a few minutes. GitHub Pages publishes each push to main
  through its own "pages build and deployment" run; during a GitHub outage
  (2026-11-11) two runs ended in "startup failure" and a re-run sat queued
  for over an hour and could not be cancelled, so the site kept the old
  version. A new push starts a new run.

## Asked, waiting on Avsha (2026-11-26)

- **The script of api 13 is in the Sheet by his word** (2026-12-08: "the
  script is updated, please review"). It cannot be seen from here, and the
  Sheet shows no trace of it (the `pause` row is written only when he
  pauses a week): the sign is on his phone, where the script card says it
  is current and the pause card offers its three weeks. **The review**
  (scratch `rev1208/t_rev.js`, on a copy of the family's tabs read that
  afternoon and staged on the repo's script and on the one before it):
  the script's December board and a phone's are the same on both (the
  eldest 205 on seven days, the art twin 200 on seven, the gymnast twin
  175 on six), November as it closed, and the sisters' streak is 3 since
  the week of 2026-11-15 by script and phone alike (api 13 sends `since`;
  with api 12 the phone works out the same week). No mark, grade or page
  waited. **The week of 6-12 December is each girl's fourth full week and
  the streak's fourth** (each had two days of it on the 8th). Played
  forward: a girl's fifth day of the week gives her the "weeks 4" token
  at once (three tokens, 300 ₪, an email each; Thursday the 10th at the
  earliest), every phone shows the three in the four weeks' popup, and
  when the last of the three has her fifth day the streak is 4 on the
  phones and the choice of the three fire things waits on each creature
  (the script itself says 4 from Sunday the 13th: it counts the weeks
  before its own). He was told. **Ask** what the girls made of the fire
  things when they came, and what the twelfth week should be.

- **A new phone asked her to choose a creature again: mended and live**
  (2026-12-08, fq-54, on his "push to main" the same evening; found in
  that review). `petSync` ran once an opening (`greet`), before anyone had said
  who she is; so on a phone with nothing kept on it (a new phone, a
  browser's data cleared) her creature's tab showed the choice of six
  although hers was in the Sheet, until the app was next opened, and a
  creature chosen there was sent and took the place of hers in the Sheet,
  its level, its things and its worlds with it. Now the Sheet's copy is
  taken as she says who she is (`case "claim"`) and once more before the
  choice of six would be drawn (`openPet`). Scratch `rev1208/t_newphone.js
  PORT GIRL` (on the staged copy: before, the choice of six; after, her
  dragon of level 3 on its beach, dressed, with nothing sent unless a
  milestone was newly reached; the same with the script before),
  `t_nopet.js PORT` (a girl with no creature is still offered the choice,
  and it is kept and sent). **He may replace a twin's phone**: it was
  mended before he did, and none of the girls had met it. The same push
  carried the fire aura's new name (below).

- **The eighth week's five things are live** (2026-12-08, fq-53, on his
  "push to main" after pictures of each thing on a creature, the choice
  of five and the rides in use; his "push to main" of that morning had
  been for the streak build and the worlds' screen, and these waited on
  the branch for a word of their own). They need no script. A girl meets
  them when the sisters' streak reaches its eighth week, not before.
  His answers the same afternoon: the fire aura is "הילת אש" ("הילת אש
  is fine"; it was "מעטה אש", renamed with fq-54);
  of which the girls would want first, "I'd say the vehicles but against
  these other options, it's hard to say. we can offer all 5 as choices",
  which is what the eighth week does; and yes to sounds for the rides:
  the two prompts are SOUNDS.md's round 4 (`ride_hover`, `ride_scooter`).
  **When his WAVs come** (on `sounds`, or in the chat): cut each to its
  steadiest four seconds, loop it, send him the cuts to hear, and only
  then play them while a ride moves (its ride across the screen and its
  game), following it across the speakers as the steps do. Until then a
  ride is silent but for the chime at each star caught.

- **The script of api 12 is in the Sheet** (2026-12-07, an hour after
  fq-51: "I updated the script, it says מעודכן"). December is counted with
  no points for a revenge round on the phones and at the month's close
  alike. On the rows of that evening (the art twin had played the 7th, 4 of
  5): 200, 180, 140 (art twin on seven days, eldest on six, gymnast twin on
  five); on the old count it would have been 230, 190, 165. The two older
  December lines of app.js's `POINTS_BY` (for api 10 and before) are dead
  now and can go with the next change to that file. **Ask**: whether he
  wants the girls told in his words (the card on their board says it until
  16 December), and how the taps feel now on his phone.

- **The girls' tabs, the class tab, the creature's tab with its eight
  worlds, a mark's history, and the wand and the space helmet are live**
  (2026-12-01, fq-50, on his "then push to main" that evening; fq-49 had
  waited on the branch for that word, with pictures of each tab before
  and after and of a creature standing in each world). None of it needs
  a script: the Sheet's is api 11 and stays. **Ask**: whether the girl
  who asked for the wand found it in the choice that waited for her, and
  which look she wears; whether she meant one wand of three colours or
  three wands (built: one choice, three looks); whether the helmet should
  be an everyday thing (it is special: first at level 4); how six tabs
  sit on the twins' phones; whether the class tab's five buttons are the
  right five, and what the girls send first; how a world runs on the old
  Xiaomi (a painting, a canvas at 24 frames a second, the creature's own
  canvas and on two floors its reflection: none of it was on a real
  phone); which worlds the girls chose.
  **The worlds' story, for the next ones**: he chose "three samples
  first"; the three (9:16) drew his note that the creatures floated;
  two were painted again from the eye-level camera and shown standing in
  the app; a spend of 54 credits for the other six was stopped until he
  said "you have my ok to create the other worlds". Credits: 27 for the
  first three (none is used now), 18 and 54 for the eight that stand: 99,
  and 1,218 for the app in all. A painting comes with its ground line
  lower than the third asked for (0.38 to 0.52): read it off the picture.
  Tasks (3:4): lake 01a23268-bb34-76f9-a3ce-aabe55630c41, loft
  01a23268-c117-736f-86e4-8a26feff4498, moon
  01a23298-88e0-761a-9230-d76ecc7ad980, beach
  01a23298-8e69-74c7-8fab-d7ae47ebffc5, forest
  01a23298-9436-729d-abc5-e28172eddef2, desert
  01a23298-9a65-75bb-87ed-cd0b6c3af906, rooftop
  01a23298-9f20-72a4-b6f0-e189895d96e7, sea
  01a23298-a4ac-74fc-ab7b-57c24e498164.

- **The new layout of his screen and the goal's field are live**
  (2026-12-01, fq-48, on his "push to main" after pictures of before and
  after). **The script of api 11 is in the Sheet by his word** ("script
  is updated", the same afternoon); it was not seen from here. The sign
  on his phone: no warm card on his Today, and the goal's number in his
  Settings is a field. He was asked to say if either is not so. **Ask how the held bar and
  the folds are on his phone**, and whether he wants the girls' longer
  tabs done the same way.

- **The script of api 10 is in the Sheet** (2026-12-01, an hour after
  fq-47 went to main on his "push to main": "script is updated", and then
  "the script card says מעודכן", which is the app reading api 10 from the
  Sheet). So December is counted without the lesson's points on the
  phones and at the month's close alike. The old December line of
  `POINTS_BY` in app.js is dead now and can go with the next change to
  that file (not worth a version of its own).
  **November's token went to the gymnast twin under November's rule**;
  under December's the eldest would have had it (635 to 605). He was
  told; whether the eldest gets a token too is his (he can give one from
  his screen), and he has not said.

From the research of that day (what brings learners back; rivals) he liked
seven ideas. Six are built (the notebook pages last, above). Waiting:
- **Do the iPhones have sound now?** (Avsha, 2026-11-30: "there's no
  sound on apple devices, only in the xiaomi phone".) Nothing here can
  listen to an iPhone, so the cause was reasoned and not seen: a page's
  own sound (Web Audio, which is all of ours: the beeps, the creature's
  sounds, its music) is "ambient" to an iPhone and the ringer switch on
  silent mutes it, where a video plays on; an Android has no such switch
  for media. Since fq-43 the app tells the phone its sound is "playback"
  (`audioKind`: `navigator.audioSession.type`; in Safari from iOS 16.4,
  and by an Apple engineer's word on WebKit's bug 237322 it does this
  from iOS 17), so it follows the volume buttons alone. **The price, told
  to him**: while the app's sound switch is on, music from another app
  stops when ours starts, and the app is heard on a phone set to silent;
  the sound switch on her Me screen turns all of it off, and then the
  phone is told nothing. Also since fq-43: every tap asks a held context
  to go on (an iPhone says "interrupted" after a call or a while in the
  background and takes the asking only from inside a tap; before, only
  the taps that beep asked), a page that is not in front holds its sound
  (the app left, the phone locked: as playback an iPhone might otherwise
  play the creature's music on from a pocket; this was reasoned too, not
  seen), the sound switch turned on is heard at once,
  and Dad's Settings have a **Sound** card (`soundCard`, `soundTest`): a
  line such as `on · running · session playback · file ok` and a test
  button. **If an iPhone is still silent, ask him to open his screen on
  that phone, tap the test and read the line.** "no session api" is an
  iOS older than 16.4 (update the phone; failing that, a silent `<audio>`
  element kept playing is the known way and the next thing to build);
  "suspended" or "interrupted" after the test is the tap not reaching the
  context; "file failed" is the fetch or the MP3; a line that reads right
  with no sound is the phone's volume, or playback not doing on that iOS
  what it should. If he would rather the ringer switch went on silencing
  the app, take `audioKind` out. Scratch `t_ios.js` walks the app's side
  of it in Chromium with stand-ins for the iPhone's parts.
- **One "not learned yet" mark waits for his word** (the Sheet, read
  2026-12-01): the art twin's of that day on multiplying two negative
  fractions (`g7-math-015`, signed numbers). The three that waited on
  30.11 are settled. He has the popup and his Today tab for it.
- **The evening reminder** (below): which phones, and whether the girls
  use Telegram.
  He is still to confirm, and may replace one twin's phone in a few days.
- **The creatures wait for his review** (2026-11-27). He said "push to
  main" for it, so they are on the site switched off for the girls
  (`PET_LIVE`), and he is trying them in his test profile on his phone.
  The care scenes, the music and the cues went to main the same evening on
  his "push to main" (fq-38), and on his second "push to main" the word
  חיה, the dressing sound as he made it, the cues in the rest of the app
  and the scenes' own sounds (fq-40), then his three cheers and the drier
  effects (fq-41). A push to main needs his word for what it carries: one
  made on an earlier "push to main" for later work was stopped. **Ask how
  the scenes felt under a finger, and how loud the music is**.
  Ask what he thought of each creature, its motions and its outfits,
  whether the numbers (care a day, what each outfit takes) feel right, and
  how it ran on his phone: it is the first real phone any of this has been
  on. **He said go on 2026-11-28**: see "A creature to care for".
- **Tricks and a glow, after the creatures are live** (2026-11-27, his
  "yes but after the app is live"): a new trick at certain levels, as in
  Adopt Me (a Meshy motion is 3 credits a creature, then its sheet and the
  eleven layers for each creature, about an hour of drawing a motion), and
  a glow round it at a high level, drawn by the app with no new art. A new
  grown-up body was offered and not chosen: about 59 credits a creature and
  every sheet and layer drawn again.
- **The design review, and its eight points built** (2026-11-27; his "do
  all eight"). He added the "UI Design Review" and "Design" plugins and said
  yes to a review of the creature's screens. It was done from rendered
  screens at 390 x 844 and 360 x 640 with measures (scratch `rev.js`: no
  tap target under 44 px, no sideways scroll), without the plugin's UXKIN
  library: its connector asked him to buy a subscription with no clear way
  on, "which lowered my trust in its usefulness", so do not lean on it or
  send him there. Two faults were fixed at once (a tall hat stood on the
  name above the stage: the stage grows to what is worn, `petRise`,
  `--rise`; the keyboard's Done on a name did nothing). The eight, as
  built: the wardrobe's small lines and the "who sees it" sentence are
  12.5 px and the muted colour, not the faint; "this creature is mine"
  and the choice's "take" stay in sight at the foot of a short screen
  (`.petfoot`: sticky, a soft dark halo round the button and no band
  behind it: a band with hard edges stood in the middle of the screen);
  before her five the wish's card has no second button to the five; the
  home invitation's button is the quiet kind until she has played; Dad's
  three creatures stand in one row (`.petfam.n3`); the list is headed
  "Growth"; a toast over a creature's screen is shown at the top
  (`.toast.high`), clear of the care buttons; today's care is said in
  words beside its hearts (`petCareLine`). Light mode, the phone's largest
  text size and a real phone were not looked at.
- **Half of the creature's effects are from his PC since 2026-12-19**
  (fq-64; SOUNDS.md, round 5, has the table, the how and what H3 does with
  a prompt). He "didn't like any" of Suno's effects; MiniMax H3 in
  ComfyUI made all eighteen again (`tools/sounds_h3.py`, its prompts in
  `tools/sounds_h3.json`), he heard 50 cuts and chose eleven files: eat,
  play, a sixth cheer ("maybe"), the wash, both scrubs, the bed's sigh,
  waking, the swing, the bump, dressing (one sound now, `wear_on`, where
  there were two). "The rest aren't better than the current": they and the
  music stay Suno's. `tools/sounds_round5.sh` cuts them, and runs after
  `sounds_round1.sh`, which would put Suno's back. **A new effect: H3
  first; a jingle or music: Suno.** Eat's crunches and the cookie's bites
  are timed together (`bites`, `sndAt`): another eating sound needs its
  own. On his PC `tools/sounds.py` runs with ComfyUI's Python (no ffmpeg
  there). **Ask how they sound on a phone, and whether the sixth cheer
  stays.** What follows is how Suno's were made, and still holds for those
  kept.
- **The creature's sounds are in, all thirteen; nobody has heard them as
  the app plays them** (SOUNDS.md, 2026-11-27). He made twelve of the
  thirteen in Suno at first (all but the steps) and pushed thirteen WAVs, 9.6 MB, on the branch
  `sounds`, in a folder "sound effects", since renamed `sounds/` (a cloud session cannot reach a
  folder on his computer, and nothing was in his Drive: a push from his
  computer is the way; a Claude session there did it for him). They are
  cut into fifteen MP3s, 390 KB, in `audio/` by `tools/sounds_round1.sh`,
  whose every number was read off measures and none chosen by ear: **ask
  him how each sounds on his phone**, in his test profile, and change the
  script's line for what does not fit (louder or softer is `--v`).
  **Cut, do not reshape** (his word on the first try, the same day): the
  adoption's sound with a pitched copy laid over it "sounds terrible, far
  from the original, especially the sound at the end", and the wash laid
  out six times was "too repetitive". A sound of his goes in as he made
  it, trimmed and levelled; anything more (a pitch, a speed, a filter, a
  repeat) is shown to him first as a file to listen to, beside the plain
  cut. `SendUserFile` with the MP3s reaches his phone in a minute. The
  WAVs stay on `sounds` and are not merged: to make the sounds again,
  `git archive origin/sounds sounds | tar -x -C SOMEWHERE` and run
  the script on `SOMEWHERE/sounds`. What was done for his notes: the bath came as
  a splash and bubbles in two files, each heard once, the splash and then
  the bubbles (1.4 s; the rest of the wash is quiet, and a longer download
  of bubbles would fill it);
  `wear_on` held two takes, both kept and played in turn; `pet_sleep` was
  "too deep and bassy": of its six breaths three are deep and three are
  light whistles near 1 kHz, and two of the light ones repeat; the `adopt`
  sound's swoosh is met by the creature's entrance (below). **Two things
  found by measuring**: the swoosh and both `wear_on` takes were nearly all
  under 150 Hz (64, 63 and 44 Hz), which a phone's speaker does not give,
  though his computer's does. The swoosh is left as he made it (above), so
  on a phone's speaker it is soft and on earphones it is all there. Each
  `wear_on` thump is sped up five or six times into a small pop near 300
  Hz: he heard both and did not object, and they are the likeliest to be
  wrong still. The waking squeak is very high (its strongest note at 6 kHz): it
  plays low, and `;lowpass=5000` softens it if he finds it sharp. **The steps took five rounds
  of tries, and are in** (`pet_walk`, the same evening). Suno gave heavy
  steps twice ("sounds like a grown human"; `pet_walk.wav`, then
  `steps.wav`, "still too bassy but better": four thumps 0.8 s apart,
  strongest at 50 Hz, on what sounds like wood), though his prompt asked
  for a carpet. What he said, in order: the rhythm "should be determined
  by the animation" (the waddle is three sways in its 24 frames, so a step
  every third of a second, from 0.083 s); "a softer sound, like walking on
  a carpet and not a wooden floor"; of the soft tries, the second, with
  "increase the muffle"; then "more muffled"; then his pick, the fourth
  round's `steps_soft_2b_most_muffled`: the four steps of `steps.wav` with
  what is under 250 Hz and over 380 Hz taken off (`steep=2`), each start
  eased in over 60 ms. The two tries muffled further (300 and 220 Hz) he
  passed over. It is in the recipe as a loop of four seconds, twelve
  steps, exactly the file he chose (checked: correlation 1.000), played
  twice over the walk's eight seconds, at `v` 0.9 because most of it is
  under 500 Hz and a phone gives that softly: **ask how loud it is on his
  phone**. What worked: every try was a file sent with `SendUserFile`
  (`make ... --to=DIR`), two or three a round, each named for what it is,
  and he answered in a line. `tools/sounds_steps_tries.py` still makes
  all the tries. Both takes of the steps came as uploads first; he then
  pushed them on the `sounds` branch with the others (fifteen WAVs, in
  `sounds/` since that push). Checked the same evening: the branch's files
  are the ones the sounds were made from, and the recipe run on the
  branch's folder alone makes every file of `audio/` again, byte for byte.
  **The player** (app.js "recorded sounds": `SOUNDS`, `snd`, `sndWarm`,
  `sndBuf`, `sndWatch`, `acOn`): files of `audio/` decoded into the beeps'
  AudioContext and played from memory, so a sound a second after a tap
  still plays on an iPhone. `snd(name)` is false when the table has no
  such sound, and the caller beeps as before. A motion's sound starts with
  the motion (`snd` on an item of `E.play`'s list, `sndAt` seconds in: the
  munching starts as the treat reaches its mouth), a walk's steps repeat
  for the motion's length, its breathing repeats while it sleeps on screen
  (`petSnore`). **The adoption** (`renderPet(true)`, `.petstage.arriving`):
  while the sound's chord rises there are only sparks gathering over the
  floor's glow, and the creature appears in a flip at the sound's `cue`
  (2.05 s, the swoosh); with sound off it is there at once as before.
  Takes of one name play in turn. A sound stops when its screen is gone
  (`alive`) and all follow the sound switch. The service worker serves
  the phone's copy of a sound without asking, and keeps it with the
  version and not for good (unlike `art/`): a sound cut again arrives with
  the next version under the same name. `tools/sounds.py`: `look` (the
  takes in a download and where each one's energy is), `make NAME PIECE
  ...` (pieces of downloads, each with its own `speed`, `pitch`, `highpass`,
  `gain`, set at its moment; `--loop`, `--v`, `--cue`), `table` (writes
  `SOUNDS` in app.js from `audio/sounds.json`: never by hand), `check`.
  Every sound is brought to one loudness as a phone gives it (300 to 6000
  Hz), so `v` alone says how loud each is. A repeating sound is made with
  `--loop`: its end is faded into its start and the file carries a little
  before and after the repeating part, because an MP3 has silence at both
  ends. The walk of the sounds is scratch `t_snd.js` on `snd_setup.sh` (a
  copy of the repo, with a stand-in of tones for any sound not made): it
  checks what plays and when, not how it sounds. No Suno connector was found in the
  directory.
- **The script of api 9 is in the Sheet** (he pasted it on 2026-11-28 as
  the creatures went live: "script is updated"). His Settings tab's script
  card should say it is current: ask him if anything looks off.
- **The script of api 7 is in the Sheet** (pasted 2026-11-26; the Pages tab
  exists, the mark on perimeter is gone, the Sheet answers in 4.2 seconds
  by his Speed line, against about 30 before). **The script of api 8 waits
  for his paste** (his word on a mark; the photo and his yes for a grade;
  the token for three exams). He held the paste back on purpose until the
  exam token was in it.
- **Powers of negative numbers are not taught yet** (the art twin told him,
  2026-11-26, after her mark on `−3²`, `g7-math-100`). The five
  signed-number questions with a power (007, 008, 099, 100, 101) now have
  a topic of their own, "חזקות של מספרים מכוונים", with its own lesson
  lines. He said to stop it for the twins; the stopping is his tap, because
  Claude does not write the Sheet: after the paste, the mark's row offers
  "לעצור את כל הנושא (5 שאלות)". Ask whether he tapped it, and read
  `blocked` in `state` to see. Until then one of the other four can still
  come up for a twin.
- **The exam token was never seen on a real phone**: the photo's upload to
  Drive from a grade, and the popup's motion on the old Xiaomi. Ask.
- **The fact of the day was never seen on a real phone**: whether the share
  button sends the picture to WhatsApp on the iPhones and the Xiaomi (it
  was tested with a stand-in for the phone's share sheet), and whether the
  popup arriving a few seconds after the home screen gets in the way of a
  girl about to start her five. Ask.
- **The other twin's major** (exemplary figures): is the pool `g7-midrash`
  that major, and so hers alone, or a class both take? Both tracks draw on
  it. He does not know (the classes are new to him and the notebooks say
  little): the girls can say, or the art twin can mark its questions "not
  learned yet". The pool came from worksheets sent on 2026-11-13 (change,
  Rabbi Akiva, a poem, the role model).

## The app's art, from Meshy (built 2026-11-26)

Avsha has a Meshy subscription and added its skill ("meshy-3d-agent"), as in
his football project. He asked to "test for ideas to elevate the app's
design, added animations, appealing graphics", saw a mock page, and said:
"build all five in and the 3d pieces for each girl, I don't mind investing
up to 1-2K credits on this app (probably more if we'll find worthy additions
in the future)". So far 231 credits are spent (4,269 of 4,500 left).

- **What is in the app** (`art/`, 20 pictures, 1.8 MB; app.js "the app's
  art"; app.css, the last block):
  - **The token coin**, a 3D model: it spins in and comes to rest on its
    face in every token ceremony (`coinBox`: a new token, the winner's and
    the exam token's "+1" tap), and is the small coin of the vault.
  - **The laurel wreath** round her photo (`wreathed`, `liveWreath`): gold
    for what she won (the month's winner, the exam token), and for a
    good-luck wish the same leaves in her own colours (`tinted`: the gold's
    light and dark over her two colours). Each girl of a shared wish has her
    own. It grows from the foot up and a light runs along it.
  - **The crown**, a 3D model, drops onto the month's winner and turns (one
    each when two share the month).
  - **An emblem for each of the twelve subjects** (`emb`): on the day's
    chips, the question's chip, the map (a tile for each subject that
    scrolls to its topics, dim until a topic is known, and by each subject's
    name), her exams, the good-luck popup, the accuracy bars (hers and
    Dad's) and Dad's exam table.
  - **The black card** is the vault's ten-token prize (`.bcard`,
    `liveCard`): always there as what she is saving for, muted until she
    has ten, then shining; it sways and leans to a finger.
  - **Her own piece** (`PIECE`, `pieceOf`, `pieceCv`), a 3D model for each
    kind of result: a paint palette for `portfolio`, a rhythmic gymnast's
    hoop, ball and clubs for `routine`, a stage microphone for `stage`. It
    stands over her points on a good day's result (larger on a perfect day,
    when a finger can turn it), on her Me screen (to turn), small by her
    month on the home screen, and before her backdrop in the winner's and
    the exam token's popups. He was told which piece each girl got and that
    one can be swapped (39 credits); ask if he wants another.
- **No 3D engine runs on a phone** (the old Xiaomi). A model is drawn once,
  here, from every side: `node tools/spin/spin.js MODEL.glb DIR` (three.js
  in headless Chromium; `--axis=base` turns a trophy round its foot,
  `--half=1` is a coin with two like faces) and `python3 tools/art.py sheet
  DIR NAME` packs the views into one sheet, eight a row (250 to 390 KB).
  `liveSpin` shows the view for the angle, blended with the next
  (`data-turn`, `data-rock`, `data-in`, `data-hold`, `data-drag`). Do not
  name a new attribute `data-wait`: that is the app's mark of a button
  waiting for the Sheet, and a walk waited for ever on a canvas that had it.
- **Each picture has its fallback**, what the app drew before: a picture
  that fails is taken out (`pic`, the `error` listener) and the CSS coin,
  the drawn wreath (`drawnWreath`), the plain chip show. Tested with every
  request for `art/` refused.
- **The service worker keeps `art/` for good** (`fq-art` in sw.js, served
  without asking the site), so 1.8 MB is not fetched again at every
  version. **A changed picture therefore gets a new name, or a line in
  `REDRAWN`** (sw.js, since fq-46): pictures drawn again under their old
  names, by a pattern; a phone lets go of its kept copies of them once (a
  note in the cache `fq-notes` says it has) and the new ones are fetched
  as they are asked for, from the site itself ("no-cache": the browser's
  own copy may be ten minutes old). The first line is the creatures' eye
  sheets of 2026-11-30: new names would have meant new names in five
  places of app.js and in the tools, and the outfits' layers go by the
  motions' names. A line is added for each time and never changed.
  Scratch `t_redrawn.js` gives a phone old copies and lets the worker
  arrive. `artWarm`
  fetches the coin, the wreath and her piece while the phone is idle.
- **Making more.** The CLI: `npm exec --yes --package=meshy-cli@0.4.0 --
  meshy`. A new machine is signed out: `auth login --device` prints a link
  and a code for him to approve in his browser; keep the turn alive until it
  exits. An image is 9 credits (`text-to-image`, model `nano-banana-pro`,
  or `image-to-image` with one of ours as the reference, which is how the
  four later emblems match the first eight), a textured 3D model from an
  image 30 (`image-to-3d --should-texture true`; download with
  `--model-format glb`). Ask for "pure solid black background, no text";
  for a piece, "a small trophy sculpture ... on a small round black base,
  polished gold and dark smoked glass", neutral light, so it suits whichever
  colours she picked. `python3 tools/art.py cut DIR` cuts the flat ones (a
  solid object by clearing what the black reaches from the frame's edge, a
  thin one by brightness as opacity). **Every model is kept on the branch
  `models`** (its README lists each with its task ids; not merged into
  main, as the sounds' WAVs are on `sounds`). That is since 2026-12-07,
  when the creatures' rigged and animated models were found gone: tasks
  made through the API from a cloud session never show in his Meshy
  website, and the API answers "not found" for the old ones. The older
  pieces' GLBs below were never kept; the art drawn from them is all there
  is. Tasks: images coin 01a2193b-d57b-77ea-8076-ac649483b9d9,
  wreath 01a2193b-d9bc-7556-8f6f-5a6df5a0a8da, crown
  01a2193b-de30-73fa-ba25-1835f06a00af, emblems
  01a2193b-e2ab-7219-9660-9b9f8bb63ba2, card
  01a2193b-e73c-7480-9aeb-877ca06ca693, palette
  01a2194f-2dbc-720a-99db-8db7c5f8c4ff, gym
  01a2194f-32c9-7236-bf03-513854dba8c9, mic
  01a2194f-3704-740b-aedb-34827dcb8f16, emblems2 (image-to-image)
  01a2194f-3bdf-77d1-b655-8afb14207f1e; models crown
  01a2193d-7e6c-7207-8e4a-99cdc148bf28, palette
  01a2194f-cebb-743e-8760-eb73b65ee104, gym
  01a2194f-d61a-7466-b9be-21b79d997157, mic
  01a2194f-debf-7572-b8d7-1f995c56e920, coin
  01a2194f-e69c-722d-bc24-b1fdb8769edd.
- **Rules.** No AI picture standing for a real animal or planet (the facts
  keep their free photographs); these are objects and emblems. No text
  inside a picture: the app is Hebrew. Propose a spend before making it
  beyond what he has said.
- **Never seen on a real phone**: how the turning pieces run on the old
  Xiaomi, and whether the coin's sheet (386 KB) arrives in time for a
  ceremony on the phones' first opening after the update. Ask.

## A creature to care for (its first stage built 2026-11-27)

Avsha, 2026-11-26: the girls play Adopt Me! on Roblox (the eldest confirmed
it, and that they enjoy all of it: raising, dressing up, collecting, showing
each other), and it reminded him of the Tamagotchi. His idea: each girl
picks a cute creature and cares for it by answering questions, "daily points
are also translated to the amount of actions allowed each day", with "proper
animations as reactions to the actions picked, maybe a reaction to a pet by
swiping on the screen", perhaps a second creature and a house after a high
threshold. "This is an added layer on the current, all other systems like
rewards stay the same." The eldest also sent a screenshot of a streak pet
(it looks like TikTok's): a simple round creature with outfits, a level bar
of growth points and a "grow your pet" list of daily tasks. He saw a mock
page and said the animations are good, bar one whose face turned upside
down (a wash made of a head rub: replaced), and: "let them choose in the app
from the 6 designs ... eventually I'm sure they'll all be used".

- **Open to the girls since 2026-11-28** (`PET_LIVE` true; fq-42). His
  words: "I'm gonna see the girls in a few, let's go live", and he pasted
  the script of api 9 as it went out ("script is updated"), so a creature
  is kept in the Sheet and the sisters see each other's. It went out after
  a quick gate of seven walks of the live state, the full round following
  the push. **Ask what the girls made of it**: which creature each chose,
  what they did first, what they asked for, and how it ran on the old
  Xiaomi. What follows is how it was before, kept because `petReview`
  and the test profile's tools are still in the code (a walk sees that
  state with `FQ_TEST.petOff`):
  Avsha, 2026-11-27: "I'd like to review the creatures, animations and
  process before it's actually live". Until he said so a girl saw nothing
  of creatures (no card, no line on her Me screen, nothing sent), Dad's
  Today has no card, and the whole of it is in his test profile, on his own
  phone: the choice, care, the wardrobe, and two made-up creatures for the
  girls to visit (`petDemo` in review, kept apart in `L.petSand`, never in
  `L.pet`, so a made-up one can never be sent as a girl's). His creature's
  screen there has four review buttons (`petTry`: 100 growth, another
  choice, which reaches the next milestone for him, every outfit, another
  creature). His Settings say so by the test profile's
  door. **To open it: set `PET_LIVE` to true, bump the version, push, and
  ask him to paste the script of api 9 first.** The walks run with it open
  (`FQ_TEST.petLive`, set in the walks' lib.js; `PET_OFF=1` for the state
  before).
- **His rules**: a creature never gets sick and never dies; a day off costs
  it nothing, as with full weeks. Tokens, the board and the prizes do not
  know it exists, and nothing of it is bought with tokens.
- **Its tab, and its world** (2026-12-01; app.js "the creature's world",
  `show("pet")`, `openPet`). His words: "they should have a tab for the
  pet, as if they enter their environment or world when clicking that tab,
  the music starts playing, now thinking about it, can we add animated
  backgrounds? only shown in the pet's tab, they'll be able to choose the
  1st background out of a few options as with the creatures, then they can
  be offered as milestone rewards and switched whenever they'd like"; and,
  before any was painted, "I don't want it too childish".
  **The tab**: her creature's screens are still drawn in the layer over
  the page, and while the view is "pet" the tab bar is kept over them
  (`body.inworld`, set by the layer's observer; `.inworld .petfoot` and the
  screen's foot leave it room). Its own screen has no X: the tabs are the
  way out. A round begun there ends back there (`closeQuiz` and `quit`
  return to "pet"). Her home screen has no card of it any more (the
  invitation stays until she has one); the tab's dot says what the card
  said. The music starts with the tab as it did with the card (the tap is
  what an iPhone needs). Left open on its tab overnight, the app still
  starts the new day when she comes back (the reload on a new day waits
  for a round to end, not for the creature's screen).
  **A world** is a painting and what moves in it. He chose the look from
  three ("cinematic": a real-feeling place at dusk or at night, painted as
  for a film; not "hand-painted, lighter" nor "minimal") and the eight
  places: a loft window in the rain, a beach at dusk, a forest clearing
  with fireflies, a desert under the Milky Way, a rooftop over a city at
  night (everyday, tier 1); the northern lights over a frozen lake, under
  the sea, the moon with the Earth in the sky (special, tier 2). He also
  said "we can add an astronaut helmet as an accessory but not mandatory":
  made the same evening, on his word ("A wand and a space helmet", below).
  **Standing in it** (his second note, on the first three samples: "the
  pets seem to be floating in their background, I want it to feel as
  they're really there so they should be standing on the bg's surface").
  Those were 9:16, filled the screen, and had the horizon a third of the
  way down, behind the creature's feet: but the creatures are drawn from
  their own eye level, so a horizon at their feet made them giants on the
  far shore. What put it right, and must hold for every world: the
  painting is made **from a camera at the creature's eye level**, 3:4,
  its ground running to the viewer with its texture growing (the frame
  of words, with one sentence of the scene before it: "Camera: very low,
  at the eye level of a small animal standing on the ground, about 30 cm
  above it, looking straight ahead and level, not down. Composition: the
  horizon line [or: the line where the floor meets the back wall] is
  exactly one third of the way down the image and runs level across it;
  below it the ground runs toward the viewer in strong perspective and
  fills the lower two thirds of the image, its texture clearly larger
  and more detailed toward the bottom edge. The middle of the ground, in
  the centre of the image, is open and empty ... Style: cinematic concept
  art for a film, painterly realism, night or deep dusk, deep muted
  colours, soft atmospheric light, calm and quiet, grown-up, not
  cartoonish. No characters, no people, no animals, no text ..."); it
  lies at the
  head of the creature's screen, **inside what scrolls** (so the creature
  never leaves its ground), and `worldPlace` sets it so that its ground
  line (`line`, a share down the painting) is `rise` creature-frames over
  the creature's feet: behind its head for a horizon (`WORLD.rise` 0.55),
  a little over its feet for the foot of a wall (the loft and the
  rooftop, 0.2; the forest's trees 0.45, the reef 0.4; the moon 0.3, lower
  than a horizon belongs, so that the Earth is in the picture), making
  the painting larger where its top must reach the screen's top or its
  ground must run on under the cards. It swells a little about the
  creature's feet (never about its middle: the feet would slide). The
  creature has its own shadow and **no glowing disc** under it; on ice or
  a wet floor (`ground: "mirror"`) its reflection (`-webkit-box-reflect`
  on its canvas; the mask of a reflection is turned over with it; none
  asleep, nor in a care scene, which lifts it by CSS).
  **What moves** (`worldStart`, `WORLD_FX`): a canvas the painting's own
  size, 24 frames a second, drawing a world's list of effects, each with
  its place as shares of the painting: `aurora`, `stars`, `shoot`, `fall`
  (snow), `rain` (on a window), `lights` (a string of bulbs, at places
  found in the painting), `bokeh`, `flies`, `mist`, `glints`, `embers`,
  `windows`, `plane`, `rays`, `rise` (bubbles), `glow`. In a world a card
  is not glass (a blur over a picture that moves is drawn again every
  frame, which the old Xiaomi cannot afford) and the aura is not drawn
  under it (`worldMark`, `GLA.off`). Reduced motion: the painting, still.
  A painting that does not come is taken out and the aura is as before.
  **Hers**: the first is her pick of the everyday ones (`renderWorlds
  ("first")`: it opens by itself when she comes to the tab, once a day
  until chosen, and its card glows on the creature's screen); the others
  are milestones' choices (`PET_MILES` with `bg`: three shared photos,
  level 3, level 5 everyday; ten shared photos, level 6 special; two or
  three offered, as with things, `petOptions`), and she moves between hers
  from "the world of ..." on its screen (`renderWorlds("move")`: all are
  shown, the ones not hers locked, to look at). `b` the world it is in,
  `bo` hers with their days, `bv` when she last moved: in the creature's
  JSON, so the Sheet's copy carries them with no new script (`petCanon`
  and the merge in `petSync` know them), and a sister's visit and Dad's
  are in her world. Dad's test profile has "every world" among its tools.
  **The worlds' screen fits its first view** (`worldFit`, `WORLD_FIT`; Avsha,
  2026-12-08, with a picture of his phone: "the button is covering the
  whole bottom row ... I'd prefer the first screen you see when moving to
  this tab won't look like an oversight"). The foot button is held over
  whatever is too long for the screen, and at 360 px wide and up to 760
  high that was the second row of worlds, 27 to 99 px of it. Now, moving
  between hers, there is no instruction card (the locks, the count at the
  top and the button say it; the button names her world from the start),
  four to a row are lower tiles, and the creature's stage gives way by
  what the screen is still too long (its `--pw`, down to 150 px: its size
  and the painting's place follow it), measured before the engine starts
  and with the tab bar's room counted (`body.inworld` is set a moment
  later by the layer's observer: the first choice, opened with the tab,
  was measured without it). On a phone under 740 high the first choice's
  five stand in one row. **A screen with a foot button is checked at
  360 x 640 and 360 x 760 with everything it can hold**: the fault was
  only on phones shorter than the ones the pictures were taken at.
  Scratch `look_worlds.js` measures what the button covers in each use at
  six sizes, `t_worlds.js` walks the three uses by taps at three.
  **Making one**: Meshy `text-to-image`, `nano-banana-pro`, `--aspect-ratio
  3:4`, 9 credits; `python3 tools/art.py world PICTURE KEY` cuts it to
  720 x 960 and a small one for the choice (30 to 60 KB a world);
  then its line in `PET_WORLDS` (between the WORLDS marks, which art.py's
  check reads): look at the painting for `line` and for each effect's
  place. Scratch `look_ground.js OUT world:kind[:level] ...` takes a
  creature standing in each, at rest; `look_world.js` the choice.
- **What is built** (app.js "a creature to care for"; app.css, the last
  block): its tab (until 2026-12-01 a card on her home screen); the choice among the six (fox, dragon,
  axolotl, bunny, cat, a star spirit: `PET_KINDS`) with a name; its screen.
  **A day's points are that day's care** (`petCare`: an action for every
  `PET.per` points, `PET.max` at most; none until she has played): feeding,
  play, a wash, a walk, sleep. A stroke of the finger is free. **Growth**
  (`PET_PTS`, `petGrowth`, `petLevel`): 3 for each care action, and what she
  learns: 5 for the five, 3 more for a perfect day, 6 for a fix-it lesson, 2
  for a practice round (two a day), 4 for **its wish of the day**
  (`petWish`: her lesson when one is offered, the five until she has
  played, else a practice round; chosen once a day and kept). The first
  level takes 100, each next 30 more; it is drawn a little larger each level
  up to the seventh. The day's result has a button to it when care waits.
- **Where it lives** (`L.pet`, by profile id; Dad's test profile has its
  own, and sends nothing): `{ k kind, n name, d the day chosen, c: { date:
  letters }, g0, t, v, s }`, and from the second stage `o`, `w`, `wv`,
  `nw`, `h`, `hs`, `hf`, `hn`, `sw`, `m`, `pm` (below). A day's letters are what it
  was given: e p w k s for care, F the five, P a perfect day, L a lesson, R
  a practice round, W its wish, h a gift from a sister, and from
  2026-12-01 what she shares of school: D a photo sent (two a day), X an
  exam entered, G a grade entered (the class tab, above). `petCredit` writes
  the learning letters from the rows of the last ten days (called when her home screen is drawn and when its screen
  opens), and folds days older than `PET.keep` into `g0` and their letters
  into the counts `t` (what an outfit is earned by is counted over all its
  days: `petCount`). `s` is the growth she has been shown: the difference
  is played to her when she comes.
  **The Sheet's copy** (api 9; `canPetSync`, `petSync`, `petSend`): the same
  JSON in a ninth column of Profiles, `pet`, through the `profile` action
  (the script checks it is a creature: a known kind, a short name, under
  6,000 characters), and `state` carries it, so a new phone gets it back and
  a sister's phone and Dad's hold it. Two
  copies that differ are merged, a day's letters joined, so no phone's care
  is lost; what it owns is the union, what it wears is as it was last
  dressed (`wv`), hearts are joined (`petCanon` tells whether two copies say
  the same). `sent`, `s`, `nw`, `hn` are a phone's own notes and are not
  sent. **With the script of api 8 it lives on her phone alone**: tell
  him to paste before a phone is replaced. A phone takes the Sheet's copy
  at each opening (`greet`) and, since 2026-12-08, as she says who she is
  and before the choice of six is drawn: until then a new phone offered
  her the choice of six, and choosing there replaced hers in the Sheet.
- **The pictures** (`art/pet/<kind>/<motion>.webp`, about 2 MB a creature,
  fetched a motion at a time and kept by the service worker): each creature
  is a Meshy model (image-to-3d with `--pose-mode a-pose`), rigged
  (`rigging create`, 5 credits) and given eight of Meshy's 680 ready-made
  motions (3 credits each; `animate create --rig-task-id --action-id`; the
  list with preview GIFs is public at
  api.meshy.ai/web/public/animations/resources): 0 (rest, a blink, a smile,
  looking about), 466 a hop, 342 hand to mouth (eating), 22 a dance (play),
  405 a sway (the wash), 363 sitting down (sleep), 62 a waddle (the walk, drawn from three quarters as `stroll`),
  452 a backflip (a new level). `PET_CLIPS` has each sheet's frames, the
  same for every creature, twelve a second (`petEngine` shows them one at a
  time: blended, as the turning objects are, a fast arm came out double).
  **They are human motion capture**: on a creature with a big head and
  short arms the whole-body ones read well and the ones with hands by the
  head do not (290 a wave, 27 a heart, 316 a head rub, 298 a cheer: not
  used). Models, rigs and motions can be downloaded again from his account.
- **Drawing them**: `tools/spin/clip.html` and `clip.js` render a rigged
  GLB's motion from one camera (`--d --aim`, `--from --to --fps`; `--info`
  measures it; its hips are kept over one spot; `--lift` and `--rise` make
  a jump leave the floor, which on legs this short it hardly does).
  **Eyelids** (`--eyes=closed|happy`): a face is painted on and cannot
  blink, so the tool finds the eyes at rest (the pair of dark patches that
  mirror each other on the front of the face; a fox's dark ear tips were
  taken for eyes before it looked only there) and shuts them. **Since
  2026-11-30 a shut eye is the face itself** (the girls, by Avsha: "the
  creatures' eyes are too bulged when they blink, eyes closed"; until
  then a dome in the skin's colour was laid over each eye, and an eye of
  these models is a ball that stands out of the face, so the dome stood
  out further still). The whole eye is found by colour, direction by
  direction from its dark (its white and its shine belong to it; a pale
  muzzle beside it, which never turns to skin, does not); the face under
  it is taken from the skin in a ring round it, as a gentle bowl over the
  eye's own plane; the ball is pressed toward that bowl until a share of
  its height is left (`--flat`, 0.22), and its normals turned as much; the
  eye is painted over with the skin's colour in the model's own pictures
  (colour, normal, roughness, metalness); and the dark curved line, down
  for sleep and up for delight, lies on it. Nothing is laid on top, so no
  edge shows. Two tries failed on the way and are worth knowing: a cap
  over the pressed ball (its edge and the eye's white showed beside it),
  and a sphere fitted for the head's round (small and to one side for the
  bunny and the axolotl, whose eye then stood out like a patch). Scratch
  `lid_try.py` and `lid_look.py` draw the heads large, front and side,
  beside what the app has: look at all six before `pets.py`. Seven
  motions carry lids (blink, smile, hop, wash, asleep, flip, abed):
  `pets.py ANIM kinds blink,smile,hop,wash,asleep,flip,abed` drew them
  again in fifteen minutes, two jobs side by side; a blink then differs
  from the resting picture at the eyes alone (checked pixel by pixel).
  **Do not draw while walks run**: a timing walk failed beside a render. **Something worn** (`--wear=FILE.glb`): a second model
  handed to the head bone (the first trial, with the crown; the outfits
  are made with `outfit=1`, below). A bug worth remembering: `--info` moved the camera and left it
  there, so every frame was drawn from too near and a hop left the frame.
  `tools/spin/pets.py ANIM_DIR` makes the app's sheets from a folder of
  the animated models (a camera for each creature at 70% of the frame, the
  highest hop and flip that stay in it, the packing); about ten minutes a
  creature on this machine.
- **What it wears** (2026-11-27; Avsha: "I'd like to continue with ...
  Outfits, seeing each other's creatures, a second creature with a house
  (this can wait as a 2nd creature should be granted after a certain high
  threshold/s), and your own view of them"). Fifteen things in five places
  (eighteen since 2026-12-07 and twenty-three since 2026-12-08: the
  sisters' streak's three and then its five, below)
  (`PET_WEAR`, `PET_SLOTS`: head, face, neck, back, since 2026-12-01
  its hand, and since 2026-12-08 the fire round it, its tail and what it
  rides; one to a place), each earned and never bought: eleven at
  first, then a wand in three looks and a space helmet (below).
  **A milestone gives a choice, not a named thing** (the same day, his
  words: "for the milestones rewards, let's allow them to choose an
  accessory from 2-3 options so they won't be forced to get the same one
  as the others, if you can identify other points where they can have
  choices, instead of getting the exact reward, please update them too").
  A thing is everyday (`tier` 1: bow tie, heart glasses, wool hat,
  glasses, flower crown, headphones, graduation cap) or special (`tier` 2:
  halo, wings, wizard hat, crown). The milestones (`PET_MILES`): level 2,
  5 gifts sent to her sisters' creatures, 5 days of the five, 3 perfect
  days, 8 practice rounds, 60 care actions give an everyday thing; level
  4, a week in which every sister played five days (`petSisWeek`, from the
  week it was chosen) and level 7 a special one. Each offers up to three
  things of its tier that she does not have (`petOptions`: the order is
  drawn once for the girl and the milestone, so it is the same whenever she
  looks, and differs between sisters); she tries each on her creature and
  keeps one (`renderChoose`, `petTryOn`, `petTakeTap`, `petTake`). There
  are fewer milestones than things in each tier (six for seven, three for
  four), so the last choice is still between two and no two wardrobes need
  be the same. An only child has no sisters' milestones (`petMiles`), and
  the gifts one waits for the script of api 9. The numbers are a first
  guess at a spread. `petTally` counts; `petEarn` writes a milestone newly
  reached into `m` (milestone: the day) and notes it in `nw` until she has
  been told; `pm` is what each gave her (milestone: the item), `o` what
  she owns, `w` what is on; a choice that waits is a milestone in `m` and
  not in `pm` (`petPending`: shown as a card on her creature's screen,
  `petGiftCard`, a line on her home card and a button in the wardrobe's
  list). A choice does not expire and she is not hurried. `petEarn` runs
  after her learning is credited, after each care action and after a gift
  is sent. `renderWardrobe`: what she has (a tap puts on or takes off,
  `petWear`), the list of milestones with how far she is and what each
  gave, and what is still to choose from. Nothing is ever taken back. A
  creature from before there were choices keeps what it was given, each
  thing standing for one of the milestones it had reached (`petEarn`, the
  branch for a copy with no `m`); with every thing hers no choice waits.
  **Where a choice was left out, on purpose**: tokens, the month's prize
  and Dad's gift are his money and his rule ("all other systems like
  rewards stay the same"); the creature's wish of the day is the thing
  that helps her most (her lesson when one is offered), and letting her
  swap it would undo that. Say so if he asks for more.
- **A wand and a space helmet** (2026-12-01, evening; `helmet`, `wandy`,
  `wandp`, `wandw`, `PET_SETS`, `petSet`). His words: one of the girls
  "just messaged me she's not happy with the accessory choices she just
  got and suggested to add wands adding an example" (a picture: a
  glittering gold star on a stick, curled ribbons under it), "please add a
  wand and the helmet then push to main", and a little later: "she asked
  specifically for the colors pink, white and yellow for the wands". Her
  creature was read in the Sheet: the choice of three perfect days,
  reached that day, still waited, and what it offered her, by her id's
  draw, was heart glasses, a graduation cap and glasses.
  **In the app**: a fifth place, its hand, laid over the others. The wand
  is a **set** (`set: "wand"`, `PET_SETS`): three looks, each of pink,
  white and yellow only (a yellow, a pink or a white star, the ribbons of
  the other two), because "the colors pink, white and yellow for the
  wands" may mean one wand of three colours or three wands, and this is
  both. A choice offers a set once, by its first look and under the set's
  own name, with a dot for each look; a tap on its tile tries it on and
  each further tap shows the next look (`petTryOn`); taking it gives her
  every look (`petTake`) and puts on the one she took it in; in her
  wardrobe they are three things of the one place. The wand is everyday;
  the helmet is special (the choices of level 4 and level 7): **he was
  told that is one word to change**. **`fresh`**: a thing added after the
  creatures went live is offered first at each girl's next choice of its
  tier, the one that already waits too (`petOptions`: its draw less one),
  so that the girl who asked meets it at once: her waiting choice became
  the wand, heart glasses and the graduation cap. **New things go at the
  end of `PET_WEAR`**: each thing's draw is taken in the list's order, so
  the older ones keep theirs and no choice a girl has seen is shuffled
  again. When the next things are added, take `fresh` off these, or they
  stay ahead of everything. Nothing of it needs a script: `o`, `w.hand`
  and `pm` are in the creature's JSON, and a phone still on the older app
  leaves a hand it does not know alone.
  **How they are drawn**: both are built in clip.html, with no Meshy
  model and no credits (`make.wand`, `make.helmet`). The wand hangs on the
  right hand's bone at its palm (`handR`: the middle of the skin that bone
  moves; the left hand is the one that goes to its mouth when it eats, and
  held in that one the wand was eaten with). **A thing held in a hand is
  given as it should stand at rest** (`rot`): things are hung in the bind
  pose, where a hand is turned otherwise, so the measure keeps each hand's
  turn between the two (`M.hands`, taken on the resting motion) and the
  page applies it. Its ribbons are set against its lean, so at rest they
  hang straight down (they are stiff, and swing with the hand). **What a
  motion changes** (`MOTION` in wear.py; an outfit list is written for
  each motion now): in the motion of sitting down its hands are together
  before it from the first moment and the wand stood over its nose, so
  through `sit` and `asleep` it leans well out to its side (`rot2`, `ref`,
  `blend`); on its walk, seen from three quarters with that hand on the
  far side, the star crossed its face, so there it is carried by its
  chest, leaning the way it walks and turned to us (`AHEAD`); lying in
  its bed it has put the wand down (`hide`: an empty sheet). The helmet is
  a glass egg round its whole head, ears, crest and gills and all
  (`M.egg`: the smallest egg, round as seen from above, cut flat at a
  collar just under the chin, `EGG_CUT`, with every point of the head
  inside it, a tall one counted for more than a round one and what is
  wide low by the collar left out. Three fits failed first: to the head's
  box, a fox's ear tips stood out of it; grown evenly until they were in,
  the dragon's was half as wide again as its head; with a dragon's cheek
  fins counted it was a saucer), on a white collar with a coral band,
  with a small aerial. The glass is a shader, nearly clear face-on and
  showing at its rim, with two glints; in a layer it comes out
  see-through. The axolotl's is as wide as its gills, a fishbowl. In a
  tumble a bubble sinks a few pixels under the frame's foot and is cut
  flat there: seen in the frames, left. The measures were taken again for
  this (`_wear/<kind>/measure.json`): every older anchor came out the
  same. The four things on six creatures were fifteen minutes of drawing,
  two jobs, and 8 MB (`art/` is 47.5 MB). **Look at a new thing in every
  motion before drawing its layers**, not only at rest (scratch
  `acc/motions.py KIND ITEMS OUT.jpg` draws a creature whole through each
  motion wearing the named things): the eating hand, the wand before a
  seated face and the star crossing a walker's face were all found so.
  Scratch `t_wand.js` walks the app's side of it (in `tabs.sh`, on both
  scripts). **Not seen on a real phone**: five layers on the old Xiaomi,
  and whether a girl finds that a second tap changes the colour (the dots
  and "3 צבעים" are the only signs; she gets all three whatever she
  tapped).
- **How the outfits are drawn.** A thing worn is a layer of its own over
  the creature's frame: `art/pet/<kind>/<item>/<motion>.webp`, frame for
  frame with the creature's sheet (ten motions: blink and smile use the
  resting layer), each frame a quarter larger than the creature's (340 px;
  `PET_OVER`: an eighth more on each side, a quarter more above), because a
  hat rises over the creature's frame at the top of a jump and wings reach
  past its sides; the creature's frame is the layer's bottom middle. So
  any four can be worn together with no sheet per combination. `petEngine`
  puts the frame and its layers together on a canvas of its own (`compose`)
  and draws again only when the picture changes; its canvas is 1.25 times
  `--pw`. `petPic` does the same for the small pictures with layered CSS
  backgrounds (it steps back a little when something is on the head or the
  back). A motion's layers are fetched with the motion; a layer that cannot
  be had is left out for that motion.
  **Memory** (the old Xiaomi): a sheet as a picture in memory is four bytes
  a pixel, and full 340 px frames of four layers were several hundred
  megabytes over a creature's motions. So a layer's sheet holds only the
  part of the frame its item ever touches in that motion, and where that
  part sits is the table `PET_BOX` in app.js (`petBox`), which
  `wear.py draw` and `wear.py pack` write between its two marker comments
  together with the sheets: never one without the other, and never by
  hand. And the engine lets go of a long motion's sheets when it has played
  (`letGo`, `artImg.drop`; rest, blink, smile, asleep, hop and look are
  kept), fetching them again from the phone's own copy the next time. The
  service worker keeps art by name for good, so layers drawn again need new
  names (a new folder), like every changed picture.
  The pipeline (`tools/spin/wear.py`, its head says how to run it):
  `clip.html` with `outfit=1` hangs each item on a bone at a place found on
  the body at rest (`top` of the skull over the forehead, `face` between
  the eyes the eyelid finder found, `chest` under the chin, `back`), in
  shares of the creature's height; `KIND` in wear.py corrects what cannot
  be found (the dragon's crest and the bunny's ears stand where the skull's
  top is looked for) and gives each skull's width, by which hats are sized.
  `layer=1` draws the creature into the depth only, so each item comes out
  as what shows of it; `pad=1` gives the larger frame. Round glasses, heart
  glasses and the halo are built in code (the glasses from the eyes'
  places), and so are the wand and the space helmet; the other eight are
  Meshy models. `look` shows all six at rest
  wearing the named items, front and side: use it before `draw`. `pack`
  makes the sheets again from frames already drawn (they stay in
  ANIM_DIR/_wear).
  **Speed**: drawn from Meshy's own models (135,000 to 300,000 triangles a
  creature, drawn again for every item of every frame) the full set was
  three hours. `slim.mjs` (gltf-transform) makes stand-ins: items at 25,000
  triangles, creatures at 15,000 (`SLIM=`), and the places are still
  measured on Meshy's own model and handed over (`given`); then it is
  about 0.13 s a picture, 21,000 pictures (some fifty minutes; the 660
  sheets are 27 MB, `art/` 39 MB in all). Run two jobs at most on four
  cores: three were slower than one. **A fault to know**: on a busy machine
  a run can lose its WebGL context, and everything it draws after that is
  about half as bright (two layer runs of 54, and the cat's flip of the
  first stage, were). `clip.js` now refuses such a run and `wear.py` draws
  it again, and `art.py check` compares each sheet's lightness with the
  same thing's other motions (LIGHT). A scarf and a medal were tried and
  dropped: these creatures' heads sit on their bodies with no neck, and
  their hands rest on the tummy. The month's trophy crown was too spindly
  as a hat; a chunky toy crown was made for this.
- **Sisters** (`petAny`, `petSisters`, `petShared`, `petFamily`,
  `renderVisit`, `petHeart`, `PET_GIFTS`): with the script of api 9 every
  phone holds every creature's copy, so her creature's screen shows her
  sisters' creatures, dressed, and a tap visits one. After her own five
  she can leave it a gift, once a day for each sister, and which is her
  pick of three (another of the choices he asked for): a heart, a cookie
  or a star. All three are the same growth (`PET.heart`, 2); what differs
  is what the creature does with it when its owner opens it (hearts and a
  hop, eating, sparks and a flip) and the word she is told ("... sent a
  cookie"). `h` is sister: the days, a day written alone for a heart and
  as "day:t" or "day:s" for a cookie or a star (`petGiftOf`); `hs` is how
  many in all. The gift is written in the sender's creature; the
  receiver's phone finds it there (`petCredit`), gives her creature the
  letter `h` once for each sender and day (`hf`), and says who sent what
  the next time she opens it (`hn`: "sister:gift", `petNews`). Nothing new
  in the script: it is all inside the creature's JSON. With the script of
  api 8 no creature is shared and the sisters' part is not shown. In the
  demo two sisters' creatures are made up (`petDemo`), one of which has
  sent a cookie, so the preview shows it. Two phones' copies are joined
  when a phone gets the other's (`petSync`: a milestone is reached once,
  the newer copy's choice stands); a phone that changes something before
  it has heard of the other sends its own copy, and the other joins the
  two at its next opening.
- **Dad** (`petsCard` on his Today, `renderVisit(id, true)`): each girl's
  creature with its level, what it wears and today's care; his look has no
  gift. Her Me screen's line of what Dad sees names the creature, and her
  creature's screen says her sisters and Dad see it: keep both true. The
  evening email says nothing of creatures.
- **Credits**: the six designs 54, each creature about 59 (model 30, rig 5,
  eight motions 24), the trial's extra motions 39: 423 for the creatures;
  the outfits 312 (eight items, an image 9 and a model 30 each): 966 for
  the app in all (see `auth status` for what is left). Outfit tasks
  (image, model): beanie 01a21cbf-8c48-7104-b8cd-f5557b928d26, gradcap
  01a21cbf-918d-77ed-b691-38e8a6e259a6, flowers
  01a21cbf-9785-7445-ad82-7f5685cc3a0d, headphones
  01a21cbf-9bea-77f0-b1de-85fb6168bd0d, wings
  01a21cbf-a04a-7164-a5c2-70a612f89c5c, wizard
  01a21cbf-a484-76c0-8af6-8b2d2f6ae31c, bow
  01a21cbf-a8f1-7253-a678-3a5a09672583, crown
  01a21ccb-9493-75b8-a67e-fdb52ee07ab1 (its model
  01a21ccc-2a4b-7762-bad1-d0810e21930d); the other models' ids are in his
  Meshy account by date.
- **His first notes from his phone** (2026-11-27, seven of them, the first
  time any of this was on a real phone), and what was done:
  - *The word "יצור" is "a bit off, any other ideas?"* Of פֶּט, גור, קמע,
    מלווה and חיה he said: "let's go with חיה for now". It is in fifteen
    strings of the creature's module (`grep -n "חיה\|חיות" app.js`), and
    being feminine it turned the words round it ("נותנים לה שם", "החיות
    עוד לא פתוחות"); the code's names and these notes still say creature.
    "For now": the girls may yet choose another.
  - *"איך קוראים לו is forcing its gender, maybe add /ה".* The label is "איך
    קוראים לו/ה?", and the other lines that took a named creature for a
    "he" say it another way (no "קיבל", "נחלש", "לו"). Keep new lines so.
  - *The walk was "crab style".* It was drawn from the front, stepping side
    to side over a road that passed under it. Then: "let the creature walk
    to one side of the screen until he disappears and emerge from the
    other side walking back to the center". So the walk is a new motion,
    `stroll`: Meshy's waddle drawn from three quarters, facing left
    (`--turn=-58` of clip.html, which turns the model after everything was
    measured and hung on it facing the camera; pets.py and wear.py have it
    in their CLIPS, a fourth item of a motion being more options). In the
    app (`PET_ACTS.k`) it goes off the left of the screen in the walk's
    first four seconds and comes in from the right in the last four
    (`step(p)` on the motion's item sets `--walk` on the stage, which moves
    the canvas and its shadow; `.petscr .quiz-in{overflow-x:hidden}` keeps
    the screen from scrolling sideways), and its steps go with it across
    the speakers (`pan`). The road (`.petway`) is gone, and the old `walk`
    sheets are deleted.
  - *"Feeding is very simple, a star moving to creature's mouth without
    any reaction from it."* The eat motion's first second is standing
    still, so it is entered at frame 10 (`from`); the treat is a cookie
    that lands as its head goes down, is eaten in three bites (crumbs, a
    squash of the canvas, `E.pulse`, and a buzz at each: `E.treat.bites`,
    seconds from the tap), and it ends with hearts and a hop. Its mouth is
    found for each creature under its glasses' place (`petBox(kind,
    "glasses", "rest")`): a cat's is far lower in its frame than a fox's.
  - *"A few more cheers to avoid repetitiveness when petted, softer than
    the current. A couple different animations as well."* `petJoy`,
    `PET_JOYS`: a hop, a shimmy where it stands (`E.wiggle`, CSS), a sway
    with its eyes shut (the wash's first 22 frames), a dance step (the
    play's first 20), and seldom a spin (the play from frame 42) or the
    flip; none twice running; the first is the hop while the others'
    sheets are fetched (`E.warm`). All from motions it already had: **a new
    Meshy motion made for being stroked was offered** (3 credits a
    creature and about an hour of drawing with its layers). The cheer is
    one of two, in turn and lower (`pet_chirp_1`, `_2`, `v` 0.4): the chirp
    and the giggle that opens the play sound, each a plain cut (a third,
    the "ah" that closes the waking sound, he heard and did not like);
    **he was asked for more in Suno** (SOUNDS.md, round 2).
  - *"The wear on sound is too fast."* It was his two thumps sped up five
    and six times. Of three slower tries (as he made it, twice as fast,
    three times) he chose "the 1st one": both takes are in as he made
    them. They are nearly all under 150 Hz, so on a phone's speaker they
    are soft and on earphones full: his choice, heard as a file.
  - *"Level up sound gets cut off too quickly."* It is the whole of his
    sound now (4.9 s), not its first 2.7.
  The engine learned three things for these, all on an item of `E.play`'s
  list: `from` and `to` (a part of a motion, in frames), `step(p)` (called
  each frame with how far through it is) and `pan` (where its sound is).
  The walk of these is scratch `t_feedback.js`: it samples the page
  against its own clock from the tap, because a screenshot takes a third
  of a second there and threw a first version's times off.
- **The care scenes** (2026-11-27, his second notes from his phone; app.js
  "the care scenes", app.css beside `.petprops`). His words: "bath: we can
  generate an actual bath via meshy that drops down from the top of the
  screen to the creature who looks like is in it ... allow the girls to
  'hold' a sponge and scrub the creature for a couple of seconds before the
  task is complete, the bath is pulled back up and the creature shines
  clean for a second"; "play: too simple, we need a few options, maybe a
  swing drops down and she can push it ... another rotating option is a
  seesaw drops down where she can use her finger to be on the other side";
  "sleep: we need a pet's bed to drop down and the creature lays in it
  comfortably, maybe circular and fluffy, we can add better beds as
  upgrades later on, especially when we'll get to the 'house' part".
  - **The props** (`art/prop/`, eight pictures, 130 KB; `PET_PROP`):
    Meshy models of a tub, a round bed and a seesaw, and pictures of a
    swing's seat and a sponge. `tools/spin/props.py MODELS IMAGES` makes
    them all (`prop.html`, `prop.js` draw a model whole or cut by a plane):
    the tub and the bed in two halves, behind the creature and before it,
    so it is seen inside (the tub from 12 degrees up, the bed from 18, to
    show their openings; the creatures are drawn from 6 and it does not
    jar); the seesaw parted by colour into its plank, which turns about
    its middle, and its foot. In the page two holders stand at the point
    on the floor the creature is scaled about, one before its canvas and
    one after (`#propback`, `#propfront`); every place is a share of
    `--pw`, so a prop is the creature's size at every level. A prop drops
    from above the screen (`propMount`, `.propset.drop`, landing at
    `PROP_LAND` 0.38 s) and `lift()` pulls it up.
  - **A scene** (`petScene`, `petSceneRun`, `PET_SCENES`) holds the
    creature (`E.lock`: no other care, no stroke, no cheer begins) and has
    her finger (`PETUI.scene.down / move / up`, routed in `petStroke`).
    The care is written at the tap as before, so leaving in the middle
    loses nothing; what it gave (the +3, the heart spent) is painted when
    the scene ends. A scene she does not join plays itself after about
    three seconds; with reduced motion, or pictures that have not come in
    2.5 s, each is the plain motion it was (`petSuds`, `petDance`). The
    creature is moved by three CSS properties of its own, which leave its
    transform (its size, its breathing, its squash) alone: `--py` lifts it
    (`translate`), `--pr` leans it (`rotate`), `--sz` draws creature and
    prop smaller together (`scale`); side to side is `--walk`. The engine
    gained `E.tick`, `E.paint` (the scene's own frame and drawing),
    `E.tween`, `E.pose(name, frame)`, `E.rest()`, `E.unlock()`, and on an
    item of a motion `off` (what to undo however it stops: the walk's
    `--walk`).
  - **The bath** (`petBath`): the tub lands round it with a splash and
    the wash sound; the sponge follows her finger over the creature, foam
    stays where it has been, a meter under the tub fills (about 1,200 px
    of scrubbing); then the foam runs off, the tub goes up, and it shines
    for a second (`.petcv.shine`) before its happy hop.
  - **Play** is the swing and the seesaw in turn, by how many times it has
    played (`petCount`). **The swing** (`petSwing`): a seat on two ropes;
    it hops on, seated (the last frame of `sit`); a drag across or a tap
    pushes it; seen from the front it swings side to side, the seat level
    on its ropes; less far on a narrow screen; after 3.4 s of real
    swinging it slows and the creature hops off. **The seesaw**
    (`petSeesaw`): it sits on the left end; her finger anywhere on the
    stage is the weight on the other; pressed, the creature goes up and
    leaves its seat for a moment; four flights and it hops back.
    A chooser between the two was thought of (he likes choices) and not
    built: his word was "rotating".
  - **The bed and the lying pose** (`petBed`, `BED`, `E.sleepPose`): the
    bed comes down, the creature hops in and lies curled up on its side,
    and the bed stays while it sleeps (and is there, with no drop, when
    the screen opens on a sleeper; with reduced motion too). The pose is
    one new frame a creature, `abed`: the end of Meshy's motion 370,
    "Stand to Side Lying", turned to face us (`--turn=-90`: as it comes,
    its head is toward the camera and no face shows) and set back in the
    middle of its frame with its underside on the floor (`--shift`,
    `--raise` of clip.html; `lying()` in pets.py measures them and keeps
    them in cams.json as `bedx`, `bedy` for the outfits' layers). With no
    bed pictures it sits down and shuts its eyes as before.
  - **No words in a scene** (the rule at the top of this guide): the
    sponge glows and bobs until she holds it; the swing's seat glows and
    arrows run outward at its two sides until she pushes; the seesaw's
    other end has a glowing spot, a ring and an arrow down onto it. The
    three banners first written for these are gone.
  - **Sounds**: their own, from his round 3 (SOUNDS.md has his note on
    each download): the splash and two seconds of bubbles as the tub
    lands, two scrubs in turn while the sponge moves (`pet_scrub`), a
    sparkle as it shines (`pet_shine`), the creature's "whee" once a swing
    and at her push, a little faster or slower each time as he suggested
    (`pet_swing`, `SWING_RATES`, the player's `rate`), a bump as each end
    of the seesaw meets the ground (`pet_bump`), its sigh as it settles
    into the bed (`pet_bed`). Of seven new cheers sent to him cut and
    numbered he kept "1, 4 and 7": a stroke had five then, six since fq-64.
    **Echo**: he
    finds "too much echo" in what Suno makes; of three levels he heard he
    chose "b - a little drier", so every effect is made with `--dry=0.8`
    (tools/sounds.py: what is more than 12 dB under a sound's loudest
    moment is turned down further), all but the song, the sleeping
    breaths and the steps, which are as they were (SOUNDS.md says why). **The
    section's music** (`petTheme`, `THEME`): his song "Quest for the
    Crown" ("the melody fits well", after two demos of it under the
    creature's sounds), whole, at `v` 0.14, fading in and out with the
    creature's screens, going on from where it stopped, switched by a note
    button in the header (`L.petMusic`). Its original is on the `sounds`
    branch as `pet_theme.wav` since his push of that night (twenty-three
    WAVs there now; the recipe run on that folder alone makes every file
    of `audio/` again). **The sleeping sound**: of three
    higher tries he said "let's just leave it as is but less frequent":
    the same two breaths, five seconds apart.
  - **A fault the sounds' walk found**: the hop after a bath was begun a
    second after the creature was let go, and cut short a walk begun in
    that second (which would have left it off the middle). A scene now
    lets go only as its last hop begins, and a new level's cheer looks
    again when its moment comes.
  - **Walks**: scratch `t_scenes.js` (each scene by hand and left alone,
    leaving in the middle, the bed found asleep, reduced motion, no
    banners) and `look_scenes.js KIND LEVEL w,p,p2,s [WIDTH HEIGHT]`,
    which takes pictures at set times: every creature was looked at in
    each scene, a large axolotl at 360 x 640, a dressed cat lying down.
  - **Meshy**: 153 credits (five pictures 45, three models 90, the lying
    motion for six creatures 18); 1,119 for the app in all. Pictures: tub
    01a21e65-2229-7680-96ee-53fa17e30246, bed
    01a21e65-2763-7460-a159-8fed0853ebcf, seesaw
    01a21e65-2b65-7024-899a-f0eaee0d8966, swing seat
    01a21e65-3029-73d9-9ef9-680371cb9dda, sponge
    01a21e65-3483-754e-bf8b-2d204ce5ac40; models: tub
    01a21e6b-0adf-72f8-bb68-46b05e471ff7, bed
    01a21e6b-11f8-7725-80c9-89c73d58b155, seesaw
    01a21e6b-1c52-70b8-a251-5889676207d1; the motions are in his account
    by date (the fox's: 01a21e87-44a7-72c0-8d96-0758611ff8d4).
  - **Never seen on a real phone**, and to ask: whether the sponge, the
    push and the press feel right under a finger (they were driven by a
    mouse here), how the CSS `translate` / `rotate` / `scale` properties
    behave on the old Xiaomi's browser (they need Chrome 104 or Safari
    14.1), how loud the music is beside the sounds, and whether a tall hat
    on a lying creature running off the screen's edge matters.
- **Next, when he says so**: a second creature and a house, which he said
  can wait, "granted after a certain high threshold/s" (ask what
  threshold; level 7 is about five weeks of good days), with better beds
  as upgrades there; more outfits (39 credits and about seven minutes of
  drawing each for a Meshy model; no credits for one built in code, as
  the wand and the helmet were); more games to play (a prop is a picture and some eighty
  lines); a line of the creatures in the evening email. **Never seen on a
  real phone**: how the layered creature runs on the old Xiaomi (up to
  five pictures drawn a frame while it moves).

## The sisters' streak, for the creatures (built 2026-12-07)

Avsha: "the sisters' streak should have rewards tied to their creatures,
maybe special accessories granted only through it", the fourth week "a
choice from modest 2-3 options", the eighth "a choice from 'higher tier'
4-5 options", the twelfth "a 2nd creature, a 'place it yourself' house,
vehicles"; then "go ahead" on modest things marked with a flame for the
fourth, and the eighth and twelfth to be designed after.

- **The fourth week** offers three things of `tier: 3` with `fire: 1` in
  `PET_WEAR`: a black cap with a flame (`firecap`), flame sunglasses
  (`fireshades`), a hand torch (`torch`). Only the streak gives them
  (`petOptions` keeps `fire` things to its rungs and every other milestone
  off them). A rung is a milestone made on the fly (`fireMile`), keyed by
  its week count and the week the run began, `fire4@2026-11-15`, so a new
  run after a break earns its rungs again; `fireReached` lists the rungs
  passed, `petFire` adds them to `petMiles(pet)`, and the choice waits
  like any other (`petPending`). Each rung's tier is `FIRE_TIER`: 4, 8 and
  12 are tiers 3, 4 and 5, and the 16th week is a 4th again; a rung whose
  tier has no things yet is not offered (`fireTierHas`), so today only the
  4th, 16th, 28th ... are. The wardrobe marks them with a flame
  (`.pwfire`), says "only from the streak" when one not hers is tapped, and
  lists the next rung (`fireNext`). Worn, a fire thing's layer flickers in
  the engine (drawn a second time with "lighter", by `fl`).
- **How they were drawn** (`tools/spin/follow.py`): the creatures' models
  are gone (above, "The app's art"), so each new thing follows one they
  already wear, frame by frame in the app's sheets: the cap the wool hat,
  the sunglasses the glasses, the torch the yellow wand. Its picture at
  rest is placed by hand (`FOLLOW`), each frame's fit of the old thing
  (OpenCV, similarity and ECC, best overlap) moves it, what hides the old
  thing hides it, and a view of its model at the motion's angle is used
  (the walk from three quarters). Looked at on all six creatures in eight
  moments, lying in bed and mid-flip too; a flip seen from behind is its
  weakest. 198 sheets, about 10 MB (`art/` 57.5 MB).
- **Meshy**: 117 credits (three pictures 27, three models 90). The models
  and their pictures are on `models` (`models/streak/`).
- **Week 12 is still to design** with him: a second creature (a house
  later, about May). Its tier (5) has no things, so the wardrobe's list
  goes from the 8th week to the 16th.
- Scratch `t_streak.js fire` plays the fourth week's choice on both
  scripts: offered, tried on, taken, worn, in the Sheet's copy.

### The eighth week: five things, two of them to ride (built 2026-12-08)

Avsha, of five ideas offered for the eighth week: "I like all of your
suggestions for week 8 rewards, let's create all 5 (we promise more
options)", and: "for the hoverboard and scooter, they need to be
implemented in a way so the creature can interact with them, maybe not
only for the walk". Live since the same day (fq-53): see "Asked, waiting
on Avsha" for what he has still to answer.

- **The five** (`tier: 4`, `fire: 1`, at the end of `PET_WEAR`; three new
  places in `PET_SLOTS`: `aura`, `trail`, `ride`): a mantle of fire
  (`fireaura`, "הילת אש" by his word that afternoon; first "מעטה אש"), wings of fire (`firewings`, on its back, so in
  place of the white wings), a comet's tail (`comet`), a hoverboard
  (`hover`) and a scooter (`scooter`). The eighth week's choice offers all
  five in one row (`petOptions`: five for a rung of tier 4 and up, three
  otherwise; `.petwear.n5`), and its screen fits its first view at
  360 x 640 as the worlds' screen does (`worldFit(".choosescr")`).
- **`draw` on a thing of `PET_WEAR`** ("aura", "trail", "ride") says it is
  not a layer of sheets: the app draws it. `petLayers(worn)` is the worn
  things that are layers; everything that reads sheets or `PET_BOX` goes
  through it. `tools/art.py check` leaves `draw` things out of the layers
  it expects, and knows `art/ride/`.
  - **The mantle of fire** (`aura` in `petEngine`): the creature's own
    canvas, drawn small (a seventh), each two-pixel strip stretched up
    from its feet by a flicker that runs across it, so its top is tongues
    of flame; filled with a colour and laid **behind** what is on the
    canvas (`destination-over`) in three coats, each wider (`AURA`),
    fourteen times a second, with embers rising. It follows any pose and
    anything worn, wings too, and costs no art. Asleep it burns low. A
    first try, the whole shape scaled up three times, read as a blurred
    outline; strips of thirteen read as stairs.
  - **The comet's tail** (`trail`): a chain of fourteen points on a canvas
    of its own under the creature (`.petfx.under`), each following the one
    before with a lag, so it trails up and away at rest and streams behind
    it when it moves; four ribbons, wide and faint to narrow and bright,
    and small stars running down it. When the creature goes off one side
    and comes in from the other the chain starts again (it had crossed the
    whole screen). Asleep it has none.
  - **What it rides** (`PET_RIDE`, `E.ride`, `.petride`): a picture or two
    of `art/ride/` in two holders at the point it stands on, one behind
    its canvas and one before it, moved by the stage's `--rx`, `--ry`,
    `--rr` (a lean about the floor), `--rs` (the scooter's pictures turned
    about their own middle) and `--rf` (the way it faces); the creature is
    lifted by `--ride` and both bob by `--bob`. **The board** hovers and
    the creature always stands on it (`stand`); the stage is made taller
    for it (`petRise`). **The scooter** waits beside it, before it and to
    its right; ridden, its rear part is behind the creature and its
    column before it, and the creature takes frame 8 of its walk, which
    is seen from three quarters as the scooter is. `E.ride`: `at(x, up,
    turn, face)`, `home()`, `mount(v)`, `hop(on, done)`, `hit(x, y)`,
    `away()`, `busy`, `lift`, `park`. A ride is put away while it sleeps
    and in a care scene (but the one played on it), and the creature's
    reflection in a mirror floor is off while it is on one.
  - **In the small pictures** (`petPic`): the ride's pictures as more
    backgrounds (the board under it, the scooter beside it), the tail as
    a small drawing (`COMET_PIC`), the fire as a glow (`.petpic.afire`).
- **How she plays with a ride** (his second sentence): **a tap on it is a
  trick** (`rideTrick`, from `petStroke` when a touch has not moved): on
  the board, in turn, a hop with the board turning over under it and a
  jump, board and all, rocking over and back; on the scooter it hops on,
  jumps with the scooter spun right round under it, and hops off.
  **Its walk is a ride** (`rideWalk`, from `petAct("k")`): off the left of
  the screen and in from the right, leaning the way it goes, sparks
  behind. **Play has a third game** (`petRideGame`, a scene: `PET_SCENES.p`):
  stars fall and it catches six of them; her finger steers it (it goes
  to where she touches) and, left alone, it goes for the lowest star;
  arrows to its two sides are the cue, and there are no words. It is the
  first game played after she gets a ride (`L.rideGame`), then takes its
  turn with the swing and the seesaw. **Putting one on shows it off**
  (`petShowOff`): a ride by its trick, a tail by a dart to each side.
  With reduced motion a ride is simply there: no trick, the plain walk.
- **Faults found by looking, each worth knowing**: the scooter's spin was
  first the holder's `rotate`, about the point on the floor, and it swung
  down through the floor; then the picture's, whose middle as drawn is
  its left edge (it is set back by half its width: `transform-origin: 0
  50%`). It first hopped over to the parked scooter, and a creature of
  level 7 then rode half off the side of a narrow screen: the scooter
  rolls in under it, and the creature stays in the middle. The handlebar
  lay across its mouth at 0.41 of the frame; at 0.37 (`SCOOT`) it is under
  its chin. The small picture's fire used the class `aura`, which is the
  page's own background (it vanished); the tail's inline SVG had double
  quotes inside a style attribute (it vanished too). **A ride taken off
  or changed in the middle of its trick** (a tap in the wardrobe while it
  jumps) left a tween reading a ride that was gone, and an error inside a
  tween stops the engine's frame loop for good: a ride's own functions
  now go through the ride itself (`me`) and do nothing once it is `gone`,
  and `dress()` takes its CSS properties off the stage and stands the
  creature at rest if it was on it. **With reduced motion nothing is
  drawn again when a scene ends**, so a ride put away for a bath stayed
  away, the creature on the floor, until the next thing it did: with
  reduced motion a ride is not put away for a scene (there the scene is
  its plain motion, with no tub or swing round it); asleep it still is.
- **Tools.** `tools/spin/rides.py MODELS` makes `art/ride/*.webp` from
  the two models (`prop.js`, with new shots `fore` and `aft`: a model
  parted across its own length at `cut`), turns Meshy's cream back to
  fire (`fire()`), and **writes `PET_RIDE` in app.js: never by hand**;
  `rides.py MODELS look OUT.jpg [kinds]` shows each creature on the board,
  by the parked scooter and riding. The wings are `follow.py`'s key
  `wings` (they follow the white wings): `behind` (the creature hides
  them wherever the old wings do not show over it) and `flat` (a wide
  flat thing half faded reads as a dark ghost of itself, so in each frame
  it is fully there or gone, by how well the old wings were found, and it
  fades over 14 px at the frame's edge, where it was cut flat).
  `FOLLOW_HOLD=places.json ... draw` keeps a job's places aside and
  `follow.py boxes - a.json b.json` merges them into `PET_BOX`, for two
  jobs side by side. 66 sheets of wings and three ride pictures; `art/`
  is 66.5 MB.
- **Walks** (scratch): `w8/look_w8.js PREVIEW OUT tag:kind:items:action
  [:WxH[:level]]` takes pictures at set times on the demo page (`rest`,
  `trick`, `walk`, `game`, `gamehand`, `tap`, `actwalk`, `actplay`,
  `sleep`, `bath`, `ward`, `wear`, `choose`, `tryall`; `-item` is hers and
  not on; `REDUCED=1`; `#w=WORLD` in the address): every creature was
  looked at on each ride, a level-7 one at 360 x 640, in a mirror world,
  asleep, in the bath. `t_streak.js fire8` (in `streak.sh`) plays the
  eighth week on both scripts at 360 x 640: the streak reaches 8, the five
  are offered, each is tried on, the board is taken, a tap is a trick,
  the walk and the play buttons ride, care is counted, the Sheet's copy
  has it. `w8/t_off.js PREVIEW` takes a ride off, or changes it for the
  other or for the tail, at four moments of a trick (ten cases): each
  ends unlocked, at rest, with no ride's property left on the stage, the
  engine still drawing, no error. `w8/t_plain.js PREVIEW` is what was
  there before, on a creature with nothing the app draws, one in layers
  only, and two with rides under reduced motion: a tap, a stroke, the
  walk, play twice (the swing, then the seesaw), the bath, asleep and
  awake, each ending free with its ride in place. **A walk waits for the creature to be free** before it acts
  (`!E.lock && (!E.busy || E.soft) && !E.ride.busy`): the demo's sister
  has sent a cookie, and for some seconds after its screen opens it eats.
- **Meshy**: 117 credits (three pictures 27, three models 90; the mantle
  and the tail none): 1,452 for the app in all by these notes' count. The
  models are on `models` (`models/streak8/`, with their task ids).
- **Never seen on a real phone**: the mantle's fourteen redraws a second
  and the tail's canvas on the old Xiaomi; whether a tap on a small
  scooter is easy to land (the touch has 8 px of grace round its
  pictures); how the ride game feels under a finger (it was steered by a
  mouse here). The rides have no sounds of their own.

## Reminders (looked into 2026-11-14, not built)

Avsha asked whether a girl who hasn't played can get an evening reminder on
her phone. Possible, untested: standard Web Push with no payload, sent by
Code.gs from an evening timer (it knows who played). Apps Script has no
ECDSA, so the VAPID signature (ES256) must be written in plain JS, and
BigInt may not work there (use a non-BigInt bignum). iPhones need iOS 16.4+
and the app on the Home Screen, and drop a subscription that shows no
notification. A Telegram bot is the simple fallback if the girls use
Telegram. Ruled out: ntfy (weak on iPhone), Firebase (needs a project, and
has an open issue with sites under a subpath like ours), Calendar (can't
set another person's reminder), WhatsApp (paid), email (ignored). Ask which
phones the girls have before building.

## Monthly

Write more questions before a pool runs out (each girl sees 2 math and 2
English a day; the twins share the grade-7 pools, so those go twice as
fast). Ask Avsha what the girls are learning now, or for their tests, and
keep `STUDYING` in step: a limited pool runs out sooner, so count its
listed topics' questions, not the whole bank.

**The twins' refill of 2026-12-16** (the first session on his own PC, his
"yes, go ahead"; live since that evening on his "Push to main", with
everything else of that day: fq-56). Their English had run out: the gymnast twin's daily English
was repeats from 5 December (18 of 29 that month), the art twin's from
the 10th (12 of 34), and their math had about a week left. Added:
`g7-eng-129` to `270` (142: Band II, 49 words asked by meaning and 25 in
a sentence; 11 new sentences for their September word list; 28 reading
passages; 15 present simple, 14 present progressive) and `g7-math-123`
to `267` (145: signed numbers 35, perimeter and area 19, equations 16,
angles 13, expressions 13, ratio 12, order of operations 11, the
distributive law 9, word problems 7, percent 5, statistics 5).
- **A Band II word is checked against the Ministry's own list** (the
  English Inspectorate's "Lexical Band II" spreadsheet of November 2020,
  its sheet "Band II Core I"): every word asked in the new questions is
  on it. Of the thirty older ones nine are not there as single words
  (advice, arrive, choose, decide, explain, famous, mistake, neighbor,
  worry): easier words, and harmless.
- **No two matching questions of a pool share a word or a meaning**, and
  a meaning that reads two ways alone is said in full ("הרגל (משהו
  שרגילים לעשות)", "מוכר (שכבר מכירים אותו)"): the matching game shows
  a meaning with no sentence round it. "calm" is asked in a sentence,
  because "שקט" (the older "quiet") is a fair meaning of it too.
- **Left out on purpose**, until his word on the art twin's marks of
  12-15 December: powers of signed numbers (stopped since 26.11), two
  negative fractions multiplied, an equation with fractions, with a
  negative coefficient or asking "how many solutions", a negative number
  multiplying brackets that must be opened, `x/a = b/c`. The new
  equations are one and two steps with whole numbers; the new ratio
  questions are price for one, sharing by a ratio, a recipe, a map.
- **How it was checked**: every math answer worked out by Python beside
  the question (the scratch `build.py`: it also refuses a word not on
  the list, a meaning used twice, math outside braces); two reviewers
  with fresh eyes solved all 287 before looking at the key (no wrong
  key; one math question read two ways and one English question had a
  second answer: both mended); a day's five of the new questions played
  by taps in the offline page (typed, four options, matching).
- **Played forward from their real rows, 35 days, each girl every day**:
  the twins never share a question; the gymnast twin's English has no
  repeat, the art twin's first on 14 January; math repeats only in the
  weakest-topic question (0 to 9 of 70 at 85-90% right, more when she
  misses more; before the refill, 60 of 70). Unmet on 16 December:
  English 84 and 58, math 83 and 79. **The next refill is due by about
  10 January, English first** (done 26.12, below) (the weekly session counts it since 17.12). The art twin's weakest topic that day was
  equations, then ratio (her marks are there too): the app asks one of
  that topic a day until she is right twice for each miss, so both got
  eight easy questions more.
- **Playwright is not on his PC**, so `tools/simulate_days.js` did not
  run as it is. Its loop ran in the app's browser pane: a page built by
  `build_preview.py`, with `<script>window.FQ_TEST = {}</script>` before
  it and the rows as a script file, served by `sheet_sim.js` (it serves
  any file under the repo's folder).
- **A bank needs no new `VERSION`**: every opening asks the site for each
  bank again (`freshBanks`) and takes a changed one before she starts
  her day.

**The first page a girl sent** (the same session; his "please accept"
it). The gymnast twin's homework photo of 14 December, filed under Bible,
is the cover sheet of the beit midrash's roots unit, part A: birth (the
"first birth" and the "second birth", who she chooses to be; two sources,
of Rabbi Elimelech Bar Shaul and of the Vilna Gaon; a saying after the
Jerusalem Talmud). **Only the cover was photographed** in the app: one
row in Pages, one file in the folder. He then sent the other seven pages
in the chat (they are in no folder: a later session cannot open them).
**35 questions**, `g7-midrash-026` to `060`: "שורשים: לידה" (26: the
cover; source 1, "two births" from Rabbi Bar Shaul's "מצווה ולב", with
the sheet's own glossary; source 2, the Vilna Gaon on being born anew
each day; the two "שער לדמות" boxes) and "שורשים: שם" (9: Ecclesiastes
7:1 and Midrash Tanchuma's three names). `data/pages.json` lists the
one file with 35, all the booklet gave.
- **What her copy shows**: she filled the comparison table of the two
  births, six cells, all right (one after a crossed-out try). Her sheets
  of the name part are blank, so **the class may not have discussed the
  three names yet** though the booklet's home tasks for both parts were
  due on 15.12.2026: he was told, and the name questions wait on his
  word or a mark.
- **Beyond the pages**: the plain meaning of "טוב שם משמן טוב"; three
  questions that draw a conclusion the sheet only asks about (what
  "התברכה" teaches, what the two sources share, what the second birth
  and the name one acquires share).
- **Not written**: the home tasks (her own birth certificate, the
  interview, her name's story) and the self-evaluation page: they are
  hers, not knowledge.
- The cover carries her full name and her class's number, and every
  page the beit midrash's name: none is in the repo. The chat he named
  for the same pages is not a session on this PC and could not be read.
  Neither file needs a new `VERSION` (`pages.json` is asked for at every
  opening, as the banks are).
- **Checked** as the refill was: a second reader answered all 35 from
  the booklet's text before seeing a key and agreed with every one
  (scratch `midrash-review/`); its notes were wording, and are applied.
  `037` was written again after that read (it had asked what `029`
  asks) and was read only by its writer.

**Her marks, read against her twin's answers** (the same day; his words:
the art twin "is marking too many questions ... probably because the
structure of the question isn't familiar to her rather than the subject",
her twin "just probably guessing", and "any other way to approximate
what learned or not?" without asking their teacher each time). The rows
of 11.11 to 15.12 (scratch `marks.py`), the seven marks that waited, all
math, six questions:
- **The gymnast twin is not guessing**: on the number pad, where there
  is nothing to guess from, 34 of 41 right over five weeks; no answer
  under three seconds in 135; a median of 28 seconds. Equations: 7 of 7,
  five of them typed, one of level 3.
- **Three of the seven marks are on questions the art twin answered
  right** (`x/2 + x/3 = 10` typed, `4(x + 2) − 2(x − 3)`, and the second
  time `(−3/4) · (−8/9)`). Every marked question is in a topic one of the
  twins answers right elsewhere: what she marks is the harder form, as
  he thought. Two forms have no sign of being taught: two negative
  fractions multiplied (marked on 1, 12 and 14 December, the bank's only
  such question) and `x/12 = 5/8` (wrong twice; neither twin has had one
  right). `7 − 2x = 15`, wrong twice, is a gap of hers and not an
  unlearned topic.
- **She can mark after she has seen she was wrong** (the flag button
  stays under the answered question), and the rows do not say which came
  first.
- **Registered by Claude, at his word** (the same day: "the marks:
  please register them following your 'i'd tap' recommendation"): "זה
  נלמד" for 034, 019 and 030; "לעצור רק את השאלה" for 015, 055 and
  036; no topic stopped. Done with the Sheets connector as the script
  does it: the seven flag cells of the Answers tab emptied (column K,
  the rows read again the minute before), and three entries added to
  the `blocked` setting's list (one cell of Settings; column A read to
  find the row). Read back after: one mark waits, the eldest's
  (`g10-heb-043`), and it is his. **This is the way only when he says
  so in so many words**; otherwise a mark is his tap in the app.
- **The yardstick** (`markRead`, `READ`, `.mread`, `.btn.lit`; his "add
  the yardstick option as well"; live since that evening, fq-56, on his
  "Push to main"). Beside each waiting mark, on his Today
  and in the popup, a compass and a few words, and the button they
  point to lit in the section's gold. The rules, in order: marked on
  two days or more, stop the question; she or her classmate answered it
  right ("בהקלדה" is said when it was typed), it was learned; both got
  it wrong, stop the question; one of them answered two of the topic's
  other questions of this level or harder right, it was learned and
  the miss is hers; she alone got it wrong twice, stop the question; a
  topic the class mostly misses is said in words with nothing lit;
  otherwise nothing is shown. **It never points at stopping a topic.**
  **A right answer given after 50:50 is no proof** (Avsha, 2026-12-18,
  of the eldest's mark on `g10-heb-115`, right that way: "yes, change
  it"): none of the rules counts it as right, and where nothing else
  speaks the reading says "ענתה עליה נכון רק אחרי 50:50", with nothing
  lit.
  On a copy of the rows as they were before the marks were registered
  (the simulator, his screen at 375 px) it pointed where the by-hand
  reading had for six of the seven, and showed nothing for 036, whose
  evidence was the weakest: that one was stopped on Claude's call. It
  needs no script. The evening email does not carry it (the script
  does not know a question's topic).
- **Offered, not built** (ask before doing either): her mark asking one
  more tap, "the topic" or "this kind of question"; keeping whether a
  mark came before or after her answer. And the plain one: a photo of
  the latest notebook page in a subject says where the class is, and in
  three weeks one page came.

**Two faults of sending, mended** (the same day, from the review of the
first session on his PC; fq-56 and the script of api 14; **both live
since that evening**: the script first, put in the Sheet by the command
and not his paste, then the app on his "Push to main", the site read
back a minute later with fq-56 on it).
- **A waiting round could be dropped** (`flush`, `flushRun`,
  `FLUSHING`). `flush` runs from the opening, from a round's end and
  from the connection coming back; two runs at once each sent the first
  waiting round and each then dropped "the first" of the outbox, so with
  two rounds waiting the second left the phone unsent. Now one run at a
  time (a second caller waits and sends what is still there), a round
  leaves the outbox by being that round, and a send with no answer goes
  again in 20 seconds and when the app comes to the front (it waited
  for the next opening). Read in the code, not seen happen: no row of
  the Sheet says a round was lost this way. On the simulator, three
  runs at once with two rounds waiting: both in the Sheet, five rows
  each, none twice.
- **A token could be cashed twice** (`redeem_`, `L.cashing`, `rid`): a
  cashing that got no answer on the phone may have reached the Sheet,
  and her second tap took a second token (100 ₪). The tap carries a
  number of its own, the same for ten minutes after a try with no
  answer, kept in a fifth column of the Tokens tab; the script of
  api 14 answers a number it has as done, with no token taken and no
  email. On the simulator: three taps with one number, one token and
  one email; a new number, another; a phone of the older app (no
  number) as before.
- **Found in the same review and not touched, each his to decide**:
  anyone with the family code can cash a sister's token with no PIN
  (he gets the email) and send answers for past days; the PIN can be
  guessed with no limit. A stranger with only the site's address gets
  nothing.

**His PC, and what he asked of it** (2026-12-16: "start working on the
weak points and blind spots you found, and improvements you suggested
like auto updates instead of my manual ones, a companion app that sits
on this computer allowing me better visibility and more").
- **The script by one command, not his paste: built, and used once**
  (`tools/script_update.js`, its head says the rest; api 14 went into
  the Sheet by it on 2026-12-16, version 16, the web app's address
  unchanged). `node tools/script_update.js` looks and changes nothing:
  the api the web app runs, whether that and the editor's code are
  `backend/Code.gs`, the address, the manifest. `go` puts
  `backend/Code.gs` in the editor, makes a version and moves **the one
  deployment of config.js** to it (`clasp update-deployment`), then
  reads back that it landed at the same address; `go --dry` says what
  it would do; `back N` moves the web app to an older version (before
  api 14 it was 15). **It is run by Claude when a change to Code.gs is
  ready, at his word for the change** (he asked for "auto updates
  instead of my manual ones", gave the Script ID after being told the
  web app would be updated with it, and watched it run in his Terminal
  panel); his sign-in stays his. **Its stops**: a manifest in the Sheet
  that is not `backend/appsscript.json` (it holds who the web app runs
  as and who may reach it: change it only with him); a script that
  does not parse; a push that reads back otherwise; and **a script
  that uses a Google service the running one does not**, which needs a
  permission only he can give: the code goes into the editor, the web
  app is not moved, and he runs `setup` there and allows (SETUP.md),
  then `go --allowed`. **It never calls the web app**: that the address
  still serves is read from Google's list of the deployment's entry
  points, and the last check is his phone, where the script card in
  his Settings gives the number ("14"). Asked to look; **his answer
  was not in when this was written.**
  What it rests on, read and not guessed: the Sheet's project is one
  file, `Code`, and a manifest with the `webapp` block; it has two
  deployments, the editor's own `@HEAD` and the web app's; the code in
  the Sheet before the update was main's `Code.gs` to the letter (so
  every paste of his had taken); clasp's `update-deployment` calls
  `deployments.update` with the manifest's name, so the web app is
  kept for as long as the manifest has that block. The timers run the
  editor's code and the web app its version: after `go` they are one.
  **No copy of the family's project was made to try it on** (a second
  public web app in his account was not asked for): its stops and its
  dry run were rehearsed on a scratch copy of the repo with the Sheet
  only read, and the first real run was the family's, with `back 15`
  at hand.
  Three things learned on the way: **a global npm install from
  Claude's own shell lands in a copy of AppData that only the Claude
  app sees**, so his terminal did not find `clasp`; install such a
  tool through his Terminal panel (`run_in_terminal`). His PowerShell
  does not run scripts (the execution policy; left as it is), so there
  it is `clasp.cmd`, never `clasp` (the tool goes through `cmd`, so it
  runs in either shell). And **the Sheet's script is bound to the
  Sheet, so `clasp list-scripts` does not show it**: its Script ID is
  in `.clasp.json` at the repo's top, on this PC only (ignored by git:
  the repo is public; on another machine he copies it again from the
  Sheet: Extensions, Apps Script, the gear, "Script ID"). If clasp
  says he is signed out, `clasp.cmd login` in his terminal is his.
- **The companion: its first version is built** (`tools/companion/`;
  his "a companion app that sits on this computer allowing me better
  visibility and more"). A page of his own in Claude, "Aura companion",
  private to him, which the Claude desktop app installs as an app with
  its own window and icon (the page's own button, or "Install as app"
  in its menu). **It reads the Sheet when it is opened, through his
  Google Sheets connector** (one tool, `get_values`), so no family code
  is on the PC and nothing of the family is in the page or the repo:
  names and rows come from the Sheet each time. It never writes. It
  reads Profiles A to G (not the photos, not the creatures), Answers,
  Tests, Pages, Tokens, the names in column A of Settings and then only
  the cells of `blocked`, `pause` and `goal`.
  **What it shows**: first what waits for him (marks, grades to
  confirm, pages, a subject with new questions for under 14 days, the
  facts' last three weeks, a girl who can no longer reach five days
  this week), the sisters' streak with each girl's days of the week,
  the family goal; then a panel a girl, in her own colours: today's
  five, the week, accuracy over 28 days against the 28 before, full
  weeks, the month's perfect days, accuracy week by week and by
  subject, **the new questions left in each subject, as days**, eight
  weeks day by day, the topics that keep going wrong; then the exams.
  In Hebrew, with few words: a number's meaning is on its hover.
  **"Days left" is the app's own split of a pool**: `hash`, `rng`,
  `shuffle`, `permOf`, `sharers`, `shareOf` and `studied` are written
  again in the page (**change one in app.js and it changes there
  too**): the questions of her share that neither she nor her classmate
  has met, at two a day for math and English and by the subject's
  weight for the fifth question. On the rows of 16 December it gave the
  twins' English 84 and 58 unmet, as the count by hand had that
  morning. An estimate: an exam's week and the weakest-topic question
  draw otherwise. The family goal is counted as `scoreMonth_` counts
  `right`. **Points are not shown**: the board's rule already lives in
  two places; ask before a third.
  **The banks' outline goes with the page** (`data.json`: each
  question's id, topic and level, the tracks, `STUDYING`, the facts'
  count; a page in Claude may load nothing from another site). So
  **after a refill or a change to `STUDYING`, build and publish it
  again**, or its days are of the old banks: `node
  tools/companion/build.js` writes `tools/companion/dist/` (and refuses
  a page whose script does not parse), then `publish_files` with the
  slug of `tools/companion/published.json`, the version `get_artifact`
  gives, and the three files of `dist`. Which Sheet it reads is
  `tools/companion/sheet.json`. Both notes are on this PC only (ignored
  by git). What the page may use (`mcp`: Google Sheets, `get_values`;
  `desktop`) was declared once and is carried over by a republish.
  **A look without Claude**: `node tools/companion/serve.js 8791
  ROWS.json` serves `dist` with a stand-in for the connector that
  answers from a file of the tabs (kept in scratch: it holds names);
  `?fail=CODE` and `?lag=MS` in the address. With no rows file, or
  where the Sheet cannot be read, the page shows made-up girls, marked
  as an example.
  **Checked** on the stand-in with a copy of the family's tabs of that
  evening: 1440, 1280 and 400 px wide (no sideways scroll), the wait,
  a reading that fails (each reason has its own words; rows he may no
  longer read leave the screen), and that it asks for nothing of
  Settings but the three cells. **Not seen from here**: the page inside
  Claude reading the real Sheet, the question Claude asks him the first
  time (to allow Google Sheets for this page), and the installed
  window. **Ask what he saw.**
  **Next, his to choose**: an icon by the clock with the count of what
  waits, and a notice when something new does (each asks his leave
  once); the yardstick beside each mark; the live version against the
  repo's; anything he misses in it.
- **The PC's app is Dad's screen itself, not that page** (the same
  evening, on seeing it: "a companion app ... wasn't the correct term").
  See "Dad's screen in a PC window" above: fq-57. The page in Claude is
  still there, private and read-only, and still wants a rebuild after a
  refill for as long as it is kept: **ask whether to delete it** (a
  delete is his word; `tools/companion/` would go with it). What it had
  that his screen did not, the days of new questions left and the weeks
  day by day, is in the PC's tab "מעקב" now, by the app's own functions
  and not a second copy of them.
- **Not on this PC**: Playwright (the walks of this guide), ffmpeg,
  Android's USB tools. A walk here is the simulator, a test page with
  `FQ_TEST` (`_yard.html`: index.html with the flag set before app.js;
  ignored by git) and the app's browser pane, as `markRead` and the two
  sending faults were checked.

**The twins' math exam of 22.12.2026** (2026-12-17; the school's notice,
pasted by him: angles, by name, kind, measuring and comparing, adjacent
and vertical; the coordinate system, a point's coordinates, lengths of
segments and lines parallel to the axes, points on the two axes;
perimeter and area; word problems). **Live since that afternoon, fq-58,
on his "Push and add exam".**
- `EXAM_TOPICS` has it for both tracks ("זוויות", "מערכת צירים", "היקף
  ושטח"). **The week of focus starts only when the exam is a row of the
  Tests tab**, and it was not there: at his word ("add exam") Claude
  appended the two rows with the Sheets connector (when as text, the
  twin, the date as text, `math`, the material as the note; the tab read
  first, and read back after). Without such a word a twin enters it in
  her class tab (the switch saves it for her sister).
- **The bank had no question on the coordinate system**, which the class
  did on 22-24 November (the school's site, below). Added: `g7-math-268`
  to `336`, 56 of a new topic "מערכת צירים" (reading a point, what the
  two numbers mean, points on the axes, lengths, parallels to an axis,
  perimeter and area on the axes, word problems; 23 with a sketch) and 13
  of "זוויות" (naming, kinds, comparing, vertical). `LESSONS` has the
  topic's lines. Math is not limited in `STUDYING`, so the topic is asked
  from the day it is live.
- **A sketch with a grid** (`"grid": 1` in a question's `fig`): a line
  and a number at every unit, for a question where reading the picture is
  the question. The eldest's sketches have none on purpose (nothing can
  be read off them); `check_bank.py` wants `win` in whole numbers with
  it. A point on the frame's top edge has its name beside the axis's "y":
  give the window a unit more.
- **Beside the notice, by his rule for every round**: five questions
  that name the four quarters, one on a right triangle's area on the
  axes, one where a point on an axis gives a one-step equation (`291`).
  The topic "זוויות" also holds older questions on a triangle's angles
  and on parallel lines, which the notice does not name: in the exam's
  week they can be asked too. Adjacent angles are asked by seven older
  questions and by none of the new.
- **Not possible yet**: an angle in a drawing (to name it, to say its
  kind, to measure it). A sketch is drawn on axes only; the angle
  questions are in words. A sketch of two rays with an arc is the next
  thing to offer him.
- **Checked**: every answer computed by the script beside its question
  (scratch `exam2212/build.py`, which can be run again: it takes its own
  questions out first); a second reader solved all 69 blind and agreed
  with every key, and its wording notes are applied; each of the 23
  sketches looked at; six played by taps in Dad's test profile on the
  simulator, at 390 x 844 and 360 x 640 (the picture and four answers on
  the first screen; a typed one scrolls, as the eldest's do); the day's
  five of each twin with the exam staged: three math of the exam's
  topics, none shared. **Not seen on a real phone.**

**The eldest's Hebrew exam of 21.12.2026** (2026-12-17; his "Yes, go
ahead" to questions on what the school's site showed: her class reviewed
binyan qal and learned binyan nif'al on 13.12, and the pool had two
questions on binyanim, both of other binyanim and switched off). **Live
since the same day, fq-59, on his "Push to main"**, the shared-days rule
below with it (he was told it was not asked for and could be left out).
- **58 questions**, `g10-heb-064` to `121`, a topic of their own, "בניין
  קל ובניין נפעל" (18 easy, 27 middle, 13 hard), open in `STUDYING`, in
  `EXAM_TOPICS` for that exam, with its lines in `LESSONS["g10-heb"]`
  (the first lesson lines outside math). What they ask: which binyan a
  form is; its root (the nun of nif'al is no root letter; a qal verb
  whose first root letter is nun); tense and person; nif'al's past in
  patach against its present in qamats; its future, imperative and
  infinitive, where the nun is swallowed and a dagesh comes; action nouns;
  a sentence turned from active to passive and back; a word that is qal
  in one sentence and nif'al in another (נלמד, נשלח, נשכח); full
  spelling (תיסגר, ניפגש). Regular roots only, gutturals among them; no
  weak-root class, and no other binyan as a right answer.
- **Beside "review qal, learn nif'al", by his rule for every round**:
  that nif'al is not always passive (reciprocal, and plain active verbs);
  the action nouns of the two binyanim; the passive participle of qal
  (בינוני פעול, one question, `114`); what a guttural does to the
  pointing. **What the exam holds is not known**: no notice came, and it
  is worth his asking her whether binyanim are in it.
- **Pointed words** are written with their points where the point is the
  question (212 of them); the app's face (Heebo) draws them rightly, seen
  at phone size. Where a question turns on patach against qamats, the
  vowel is also named in words ("בפתח", "בקמץ"): on a phone the two look
  alike.
- **Checked**: a second reader solved all 58 with no key and agreed with
  every one; a third went over every pointed word mark by mark and every
  grammar claim, found no wrong pointing, key or spelling, and one wrong
  explanation (a passive paired with the wrong active verb), mended with
  some twenty notes of wording from the two. Three were played by taps in
  Dad's test profile on the simulator. `check_bank.py` does not read
  Hebrew pointing: a mechanical check of the points (a shin with no dot,
  two vowels on one letter) was run by hand and is not in the repo.
  **Not seen on a real phone.**
- **Her English exam moved from 20.12 to 24.12** (his word the same
  afternoon: "please update the app"): Claude changed the one date cell
  of its row in the Tests tab (read before, read back after). So from
  18.12 her Hebrew exam is the nearest: three Hebrew questions a day,
  binyanim first, nine before the exam's day and three on its morning;
  then three English a day until the 24th. Played forward on a copy of
  her rows.
- **Two exams a day apart share the days before them** (`secondTest`,
  `TWO_EXAMS`, `TWO_GAP`, in `dailySet` and `practiceSet`). Found while
  the English exam was still on the 20th: the week's exam questions go
  to the nearest exam only (`activeTest`), so an exam the day after
  another had its questions on its own morning alone, and one on the
  same day never. Now, when the next exam in another subject is on the
  nearest one's day or the day after, the five are two of each and one
  of math or English (`[p1, p2, p1, p2, x]`), each with its own exam's
  topics first, and practice takes them in turn. Exams further apart are
  as before: the nearer takes its three until its day. **Since January 2027
  two days apart share too** (`TWO_GAP`), and with a mix of her own (`MIX`)
  and math one of the two, `x` is math: "The eldest's biology exam of
  12.1.2027", near the end. From 2026-12-18,
  so no played day is picked otherwise. **It sleeps**: with the English
  exam on the 24th no girl has two exams so close. Played on the
  simulator in both states (the exams a day apart: two and two; three
  days apart: as before); the twins' days are the same to the question.
  He did not ask for it and pushed it knowing so: take it out if he
  says so (the two call sites fall back to the old line when
  `secondTest` gives nothing).

**The school's site** (Mashov; first read 2026-12-17, at his word and
reading only; how to get in and what not to touch is in Claude's memory
on his PC, `mashov-school-site`). He signs in himself in Chrome and
Claude reads there; the app's own browser is refused at the site's robot
check. All three girls are on his account (the eldest at another school,
linked by him). **What it gives Aura**: each lesson's topic with its
homework (sparse), every quiz and exam with its date, the real
timetable, exam notices as mail (opening one marks it read: ask first).
It has no list of coming exams. **Never in the repo**: grades, teachers'
names, the schools' names.
- **The twins**: "דמויות מופת" and "תנ"ך - בית מדרש" are lessons both
  take, so `g7-midrash` is for both (the question kept under "Asked,
  waiting on Avsha" is answered); only the art twin has a major, art.
  Their timetable has no lesson named history, geography, Hebrew or
  literature: holding geography was offered, and is his word. Their
  English exam is dated 11.12 there and 6.12 in the Tests tab.
- **The eldest**: no literature lesson (as held since 30.11). Her Hebrew
  class reviewed binyan qal and learned nif'al on 13.12, and her Hebrew
  exam is on 21.12: the pool had nothing on either, and has 58 questions
  since that day (the block before this one). The biology unit on levels
  of organisation and her second major, communications, were missing too:
  both are built (the next block).

**Communications, and biology's levels of organisation** (2026-12-17; his
"please add the biology topic and the communications subject and
questions"). **Live since that evening on his "Yes, do all three"**: the
script of api 15 first (version 17, by `tools/script_update.js`), then
fq-60. The tool cried failure though the move had landed: it read
Google's list once, a moment too early. Looking again (`node
tools/script_update.js`) showed it in place; it now reads five times
before it says so. **After such a stop, look before going back.** The other way
round too (api 18, 2026-12-18): `go` said version 20 was in, and a look at once still
showed 19 on the web app; half a minute later, 20. Look again before doing anything.
- **`g10-comm`, a new subject** ("תקשורת", the key `comm`), 91 questions
  in six topics: the process of communication (15), transmission and
  convergence after Carey (17), reality and its construction (17: Plato's
  cave, The Truman Show), metaphors (13), research and the idea for a film
  (13), modes and genres (16). No notebook of it came: the topics are the
  units the school's site names (theory and production), the content is
  the Ministry's curriculum and lessons (its PDFs; `pdftotext` is on his
  PC, and reads them). **`g10-bio` has "רמות ארגון"**, 35 questions
  (`g10-bio-084` to `118`). `STUDYING` and `LESSONS` have both.
- **The documentary modes by the Ministry's Hebrew names**: חשיפתי (not
  "הסברי"), תצפיתי, משתתף / אישי, פואטי, רפלקסיבי. A film about its
  maker's own family is the participating mode there; the performative
  mode is not asked, because the sources define it differently. The
  Ministry does not call documentary a genre.
- **Beside what the site names, by his rule**: the parts of the process
  (sender, message, receiver, channel, feedback, noise), objective and
  subjective, framing, the two words ontology and epistemology (they are
  in the unit's list of terms), the stages of production. Semiotics, the
  functions of communication and the history of its technologies come
  after and are not written. **Which metaphors her class did is not
  known** (an assignment's name is all there is): the questions ask the
  common ones for the media (mirror, window, gatekeeper, watchdog, tribal
  fire) and metaphors in headlines.
- **Its weight is 2** beside biology's 3, from 2026-12-18 (a third item in
  a line of `TRACKS`: the day a pool joins, so that no earlier day is
  picked otherwise). Played forward: hers first on 22.12; the twins' days
  are the same to the question.
- **A new subject touches**: `TRACKS`, `STUDYING`, `SUBJ` in app.js and in
  Code.gs (an exam or a page of a subject the script does not know is
  refused, hence api 15), `POOLS` in check_bank.py, data/README.md, its
  emblem in `art/em/`. The emblem is Meshy's (9 credits, 1,461 for the app
  in all; task 01a28459-647b-74de-9d7d-7065b13f2de1), from a sheet of ours
  as the reference; it came on white, so `tools/art.py emblem` cuts either
  ground.
- **The right answer was the longest of the four in half of the first
  draft**, which gives it away: the script that writes a batch now counts
  it (16 of 91 here). Count it in the next one.
- **Checked**: a second reader solved all 126 with no key and agreed with
  every one; a third checked every fact against the Ministry's texts and
  others and found the modes' name and one misplaced mode; some fifty
  wording notes of the two are applied, and those questions were read
  again only by their writer. Five played by taps at 390 x 844; the map,
  the exam form and an exam saved on the new script. **Not seen on a real
  phone.**

**The eldest's science and technology** (2026-12-19; by Avsha: she "has
another subject not mentioned in the app ... add lower priority questions on
it (it's a one hour lesson a week subject)"). `g10-sci`, 54 questions in four
topics: the heart and blood vessels (16), food and health (15), scientific
literacy (13), science and values (10). The subject key is the twins' `sci`,
so neither the script nor an emblem was needed.
- **What her course is**: the school's site calls it "מדע וטכנולוגיה מבוסס
  ערכים". No programme of that exact name was found; the closest is the
  Ministry's מדע וטכנולוגיה לכל (מוט"ל) in its values edition, for pupils
  who do not major in science. Its eight units have no fixed order, so what
  comes after health cannot be foreseen: the school's site shows it (her
  tasks there), or ask her. Energy, radiation, genetics, microbes, ecology
  and the rest are not written.
- **Weight and body shape are in no question, on purpose**, though her class
  had a unit on them. The heart-disease questions name smoking, age and
  heredity only. Writing that unit is his word, asked for and not given yet.
- **Its weight is a half** in `TRACKS`, from 2026-12-20: about one day in
  nineteen, where history or civics is one in ten. Exams and practice ask it
  as any other subject.
- **Checked**: a second reader solved all 54 with no key and agreed with
  every one, and checked the facts (the food labels in the regulations, the
  retracted vaccine study); its wording notes are applied. One question was
  answered by a tap on the simulator at 390 x 844. Played forward 45 days
  with `tools/stock.js`. **Not seen on a real phone.**

**The Tenth of Tevet, for the twins** (2026-12-20, his "Write them" to what the
review of the school's site found: that day's beit midrash lesson).
`g7-midrash-061` to `080`, 20 questions, topic "עשרה בטבת"; the pool is not
limited in `STUDYING`, so they are open once live. The first 12 were written
before the class's page was seen: the siege, the four fasts, the verses and
the general Kaddish day. Then he sent the homework (a photo of the board,
three questions: what happened, what were the reasons, what is customary on
the day), and `073` to `080` are the reasons (Zedekiah's revolt, Jeremiah's
word, the reason Chronicles gives, political against religious) and the
customs. Checked against the Bible's text, Wikipedia and the Ministry's page;
Egypt's part in the revolt is disputed and not asked. A second reader solved
all 20 with no key and agreed; its wording notes are applied, and `080` was
given a new answer after that read (its own key gave it away), read only by
its writer.

**A review of the school's site by itself** (the same day: "can we
automate a mashov review for new updates and additions?"). **Scheduled
on his yes, Sundays and Wednesdays at 17:00**, as a task of the Claude
app on his PC (`mashov-review`; a run by hand that evening read all eight
pages of the three girls in two and a half minutes, nothing refused and
nothing asked; a run by the clock is still to be seen). `.mashov/` on his
PC only (ignored by git: page ids, names): `REVIEW.md`, what a session
does; `compare.py`, which prints what is new since the last review and
keeps no grade and no teacher's name; `seen.json`, as of 2026-12-17. It
reads and reports; it writes nothing to the Sheet and pushes nothing.
- **What it rests on**: the Claude app open and the PC awake, Chrome
  running, and **his own sign-in** (the sign-in page has a robot check: a
  session that finds the site signed out says so and stops). The sign-in
  lasted the three hours of that day; how many days it lasts is not known.
- **Two traps in the site**, met that day: asked for a page of the other
  school, it shows the girl it was last on; and the name at its side can
  lag behind. The school is chosen by the selector, the girl by the
  address, and `compare.py` refuses a page whose address is not hers.

**Items 2 to 8 of the list of ideas** (2026-12-17, his "let's continue with
your list"; item 1, the school's site, is above). **Live since that evening
on his "Push to main"**: the script of api 16 first (version 18; `back 17`
undoes it), then fq-61.
- **Drawings for the twins' geometry** (`geoSVG`, a `fig` with `geo`;
  `data/README.md` has the format). 67 older questions of "זוויות" and
  "היקף ושטח" got one (12 after the answer) and 31 new were written,
  `g7-math-337` to `367`: an angle's name, its kind in a picture, comparing
  two, reading a protractor (five), two that make a third, shapes made of
  rectangles, a height outside its triangle. These are what the notice of
  their exam of 22.12 names and words could not ask. Scratch
  `geo1712/build.py` makes all of them and measures 73 answers off the
  drawing; a second reader solved the 31 blind and agreed with every one.
  **Faint orange and gold turn brown on the dark ground**: the second and
  fourth colours of angles are pink and teal (checked for every eye).
- **A rehearsal of an exam** (`MOCK`, `mockOffers`, `startMock`,
  `finishMock`, `mockResult`; kind 4). From a week before an exam, once a day
  for each: 16 questions of its topics, a clock (90 seconds a question in
  math, 50 elsewhere), any order, answers can be changed, nothing is said
  until it is handed in; then a mark, the topics weakest first, each
  mistake with her answer, the right one and why, and a way to practise
  them. The clock stops when she leaves or the phone sleeps (`L.mock`,
  until midnight). A card on her home screen, a button by the exam in her
  class tab with the marks so far; Dad sees the mark on his Today, by the
  exam and in the evening email. With one or two topics in `EXAM_TOPICS`,
  six of the sixteen come from the rest of `STUDYING`.
  **It pays her creature** (Avsha, while it was being built: "the rehearsal
  exam should reward growth points or accessories for the creatures. they
  need an incentive, otherwise they might dismiss it"): handed in with ten
  answers or more, 5 growth and 2 for every two right (21 at most, the
  largest single thing of a day; letters `M` and `m`, written by
  `petCredit` from the rows), and two milestones that are a choice of
  something to wear: the first rehearsal (everyday) and the fourth
  (special). Fewer than ten answers is kept as practice and it can be held
  again that day. No points on the board.
- **What she answered** (`keepTap`, `tapText`; `herAns`, `slipOf`,
  `slipsIn`): under each mistake on his screens, and in math what kind it
  looks like where the two numbers say it (the sign turned, perimeter for
  area, the angle that completes it, twice, half, one off); the kind that
  repeats is said beside a stuck topic. Nothing of it is on rows from before.
- **Each phone's own report** (`tele`, `teleSend`, `teleFrames`,
  `phonesBox`; the tab Phones, a row a phone a day): seconds to the first
  screen and to the Sheet's answer, pictures a second on her home screen and
  in her creature's world ("pet 32/4": 32 a second, 4% late), faults in the
  code, its English voices, its sound, its kind and version. On his "מעקב"
  tab and in his Settings, under the system. **At the start of a session,
  read `Phones!A1:K`**: it answers most of the "never seen on a real phone"
  list. Her Me screen says Dad sees how the app runs: keep it true. The
  family code is cut out of any text it sends.
- **Ideas that move** (`MOVES`, `moveBox`, `movePlay`, `ideaOpen`): signed
  numbers on a number line, an equation as a scale, a walk round a
  rectangle against tiles in it, a point by its two numbers, angles, per
  cent, a ratio, the distributive law; for the eldest a line's slope. Each is
  a function of an example and a moment, so reduced motion shows its last
  picture. They open the lesson, and are a tap away after a question
  answered wrong ("לראות את הרעיון") and beside a topic on her map (a play
  button; a bulb where there are only lines).
- **The lesson changes its questions** (`fixOffer`): seven lessons of seven
  had asked one twin `g7-math-087`, eight of eight the other `063`. Now a
  question rests a week (`FIX.rest`), a new one comes first, the second is a
  step harder, and after a lesson that went all right the next starts a step
  higher.
- **English by ear** (`earOf`, `EAR`, `earSay`, `spellTap`): with the phone's
  own voice, a word she has met is heard and spelled from its letters, one
  new word in three is heard and its meaning picked, one short text in three
  is read to her (the text a tap away). Not with sounds off, with no English
  voice, or for the rest of a day on which she tapped the crossed speaker or
  the voice did not start in four seconds. **Nobody has heard it on a
  phone**: the reports say which voices each has and whether they spoke
  ("ear ok", "ear silent"). Ask the girls how it sounds.
- **The weekly session** (the app's scheduled task `aura-weekly`, Sundays at
  about 18:10; `.weekly/WEEKLY.md`, on his PC only): notebook pages become
  questions, a subject with under 14 days of new questions is refilled,
  facts are added under 35 days; a branch `weekly-<date>` in its own tree
  (`.weekly/tree`), and the push is his word. It counts with
  `node tools/stock.js TABS.json`, which runs app.js itself in Node (no
  browser; it replaces `simulate_days.js` on his PC): the new questions left
  as days, 35 days played ahead, the exams without topics, what is stuck.
  Not run yet.
- **Not on a real phone, any of it.** Walked on the simulator at 390 x 844 and
  360 x 640, on the new script and on the one before it (there the
  rehearsal, its milestones and the report are simply absent); the
  script's board and the phone's were the same with a rehearsal in the rows.

**The eldest's own mix of the five** (2026-12-23; his "Please do" to more
communications after her first report, and "we might need to bump up her math
questions as well" after a math exam). `MIX` and `mixOf` in app.js, from
2026-12-24, for the track `g10-bio` alone (fq-66):
- **Three math and one English a day**, where the others have two and two; two
  and two in the week before an English exam, four math before a math exam,
  two math beside three of any other exam's subject. The app's two lines about
  an exam's week now say "more questions" and not "three of five". **The
  evening email still says three of five** (Code.gs, `examsSection_`): change
  it with the next change to the script.
- **`mend` is analytic geometry from 2026-12-28** (his "Yes, switch it", 27.12;
  fq-68): the school's site lists the exam this mix was made for as the one of
  17.12, "analytic", and not the one of 19.11. Eleven topics, from the slope to
  the parallelogram, 62 questions she had not met; two lines meeting had never
  been asked. Each line of `mend` has the day it starts (`mendOn`), so the days
  before are picked as they were. Played four weeks ahead eight times at three
  right in four: 43 of 69 math questions on it, where it was 28, and 21 on
  equations, where it was 33 (her weakest topic still brings those). About a
  question a day of it, so it lasts some six weeks before questions repeat.
  What follows is how it was from the 24th to the 27th.
- **`mend`**: the day's first math question is on equations or systems of
  equations. The school's site has the exam of 19.11 as "equations and
  analytic geometry"; analytic geometry had 64 questions she had not met,
  equations and systems five between them. So 43 were written, `g10-math-184`
  to `226` (29 and 14), every answer worked out by sympy beside the question
  (scratch `eq/build.py`), solved blind by a second reader who agreed with
  every key; its notes are applied (one question read two ways, two pairs came
  to the same equation). About 30 of her math questions in four weeks are of
  these two topics. **Her graded exam paper was not seen**: with its photo,
  aim the questions at what she got wrong.
- **`lead`**: communications is the day's fifth question every day until
  3.1.2027, so her other subjects rest for those eleven days; then its weight
  is 5 where it was 2 (`weightOn`: a second weight and its date in a line of
  `TRACKS`): 12 in four weeks, where it was 6. The eleven days are not held
  against it when the subjects are weighed (`otherPool`), or it would have
  been away for weeks after.
- Checked: her days before the 24th and all the twins' days are picked as
  before; 40 days played ahead; the 24th played by taps on the simulator, the
  script's board and the phone's the same. **Not on a real phone.** It has no
  end date: take the line out of `MIX` at his word, and look again when her
  next math exam is back.

**The eldest's math exam of 14.1.2027** (2026-12-31; her class's list, sent
to her father and by him here: "please add it to aura and update the
questions"). **Live since the same day, fq-69, on his "Push to main".**
- **The exam is a row of the Tests tab** (appended by Claude at his word).
  Its list: equations; the parallelogram and the rectangle; triangles (kinds,
  area, the isosceles one's height that is also a median and a bisector,
  Pythagoras, the median to the hypotenuse); the line (slope, equation,
  perpendiculars, the axes, two lines meeting, midpoint, distance, distance
  parallel to an axis); statistics, with no detail.
- **102 questions**, `g10-math-227` to `328`: four new topics, "סטטיסטיקה"
  (30), "טווח וסטיית תקן" (12), "משולשים" (26), "מקבילית ומלבן" (18), and 16
  more on distance, perpendiculars, the axes and a triangle's area; all four
  open in `STUDYING`, with their lines in `LESSONS`. **What of statistics her
  class did is not known**: written by the Ministry's programme for grade 10,
  4 units (kinds of variable, tables and charts, mean, mode, median, range,
  standard deviation). Quartiles and deciles, in the programme too, are not
  written. The range and the standard deviation are a topic of their own so
  that one tap of his stops them alone.
- **An exam's topics can be in parts** (`examParts`: `topics` as a list of
  lists in `EXAM_TOPICS`): the day's questions are dealt from the parts in
  turn, a rehearsal's as many of each. In one list they come by how many
  questions a topic has: of the 47 math questions she would have met before
  the exam three were on statistics; in parts, one a day of the week is.
  Practice is still drawn from all the exam's topics together. The older
  entries are plain lists and work as before.
- **`MIX`'s `mend`** is the four new topics from 1.1 until the exam, and
  analytic geometry again from 15.1 (`ANALYTIC`). Look at it again when the
  exam is back.
- **A frequency table or a bar chart under a question** (`fig` with `table`
  or `bars`; `tableFig`, `barsSVG`; `data/README.md`): there the picture is
  the question. Two charts side by side share one scale. **The formula
  sheet** has the mean and the standard deviation, as the Ministry's sheet
  for 4 units has them, and its small digits are true subscripts now: the
  display face draws ₁ as a full digit, so x₁f₁ read as x1f1 (and the
  slope's formula had been so since November).
- **Checked**: every answer worked out by the script beside its question
  (scratch `ex1401/build.py`), and the shapes' angles and lengths; a second
  reader solved all 102 with no key and agreed with every one; a third went
  over the explanations, the Hebrew and the pictures (no wrong key; some
  forty notes, applied: steps that were skipped, and "only the first claim
  proves it" where the app shuffles the four), and the 31 reworded after it were
  read once more; the 47 pictures looked at; a day of the exam's week and a rehearsal played by taps on the
  simulator at 390 x 844, the script's board and the phone's the same. **Not
  on a real phone.**

**One camera button, and a picture he passes on** (the same day; of the list
she had sent him: "unfortunately she still prefers to message me instead of
sharing it on aura which makes me wonder if we need to rethink aura's sharing
features"; and to a proposal of three, "build all 3"). **Live since
that evening on his "push to main": the script of api 19 first (version 21;
`back 20` undoes it), then fq-70.**
- **What the Sheet said that day**: since the class tab opened on 1.12 one
  notebook page had come and no coming exam was entered by a girl, while the
  eldest had photographed five graded exams since November. So the upload was
  never what stopped her: a graded exam counts for a token, and a list of
  topics had no place at all (the form of a coming exam took a date and forty
  letters). A message to him takes two taps and gets an answer.
- **One button** (`pickPhotos`, `snapSheet`, `sendPhotos`, `pageSend`): a tap
  opens the camera or the gallery, then one sheet with the pictures and
  "send"; a note is optional. The five kinds are gone from the class tab;
  `PAGE_KINDS` is what older rows say. Her home screen's nudge opens the
  camera too. With a script before api 19 the sheet asks the subject.
- **A coming exam takes a picture**: in its form, or later from the camera by
  its row (`examShot`); the photo's note is "נושאים למבחן 14.1" (`examTag`),
  which ties it to the exam, for a twin's sister too (`examPhotos`).
- **He passes on what she sent him** (`passCard`, "תמונה שקיבלת מהן" on his
  Today: her face, then his gallery; a paste or a drop in the window on the
  PC, `handed`; WhatsApp's share button on an Android, `share_target` in the
  manifest, `takeShared` in sw.js, `sharedIn`). It is hers in everything: her
  row, her creature's growth, the points when it becomes questions. No PIN is
  asked for it. **Android learns of a new share target by itself, within days
  of the app being opened**, or at once by installing the app again. An
  iPhone gives a web app no such place, as far as was found.
- **What became of it is shown to her once** (`gotCheck`, `renderGot`, in
  `POPS` before the fact): his picture arrived; a photo became questions (the
  subject's emblem, the number counting up, what it gave); one that could not
  be read, with the camera again. A question from a page of hers carries a
  small camera (`fromHer`). He can see the popup from his card.
- **While the phone's camera is open nothing of ours is on the screen**: `PICK`
  says so, and an opening's popups wait for it (`HELD`, `openPopups`); without
  that a popup opened under the camera, was counted as seen and was then
  replaced by the photo's sheet. A send that ends after its sheet was closed
  leaves the screen as it is (`here`, `away`). Each photo carries a number
  (`rid`, the column after `by`), so one sent again after a lost answer is kept
  once. (Nine such faults were found by a reviewer that ran the change, and
  each was replayed after its fix.)
- **Growth**: a photo 4 as before, and 6 more when it becomes questions (`Q`,
  the first two of a day). Growth and not points.
- **Checked** on the simulator at 390 x 844, 360 x 640 and 1440: each way in
  by taps with a stand-in for the camera, the share target as a real form
  post through the service worker, the older script, his test profile
  (nothing sent), the evening email, the points in both places. **Not on a
  real phone**: ask how the camera opens on the iPhones, and whether Aura
  shows in WhatsApp's share list on his.

**The eldest's biology exam of 12.1.2027** (2026-12-31; by Avsha: she "just
notified me she has a biology test on Jan 12, she didn't share the topics yet,
other than throwing words like נשימה תאית, ATP and the rest she'll share
later"). **Live since that evening, fq-70, on his "Yes, add the exam, update the
script and push to main"**; the exam is a row of the Tests tab.
- **57 questions**, `g10-bio-119` to `175`: "נשימה תאית" (28, then 20: below),
  "אנרגיה בתא" (13, ATP) and "תסיסה" (16, off since: below), with their lines in
  `LESSONS`. Written by the Ministry's programme (its file for grades 10-12:
  `pdftotext` reads it), whose line on respiration asks for two stages,
  glycolysis and the aerobic one, each by what goes in, what comes out and the
  relative gain, with no steps; lactic and alcoholic fermentation the same way;
  and ATP as the go-between for active transport and building. So fermentation
  was added by his rule for every round. The old six of "אנרגיה בתא" were
  dealt between these and "פוטוסינתזה" (two questions, off).
- **Then her course's own site** (the same evening; he opened it in his Chrome,
  signed in as her: CET's "גוף האדם בדגש הומיאוסטזיס"). It shows where the class
  is: after the introductions (their exam was in November), three units of the
  **respiratory system** were set with a date (structure and gas exchange; the
  mechanism of breathing and its regulation; air pollution and smoking), and
  nothing of digestion or transport. Aura had two questions on it, both off.
  **It also shows how deep they go**: cellular respiration whole (glucose and
  oxygen in, carbon dioxide and water out, part of the energy to ATP from ADP,
  the rest heat), with no stages, as the Ministry's programme says for this
  course ("ללא פירוט התהליכים"). So what had gone live an hour before was too
  deep in part: glycolysis and the two stages are now a topic of their own,
  "שלבי הנשימה התאית" (8), and with "תסיסה" (16) it is **off**, until the unit on
  the cell. The mistake: the line read in the programme was the cell unit's, and
  not the one of the unit her class is in. **Find which unit the class is in
  before reading a line of the programme.**
- **76 questions more**, `g10-bio-176` to `251`: "מערכת הנשימה" (24), "מנגנון
  הנשימה וויסותה" (34), "זיהום אוויר ועישון" (18), in our own words (the site's
  text and questions are CET's and are not copied). The unit on the mechanism she
  had not begun, so it was opened only at his word ("she said yes so you can open
  it for more focused questions"), and 14 of the 34 came of it (`238` to `251`):
  active and passive, קרומי האדר, a ventilator, the sensors in the brainstem,
  hydrogen ions and pH, sleep, depth beside rate. Nothing on the birth weight of smokers' babies, which the
  unit has: no weight in any question of hers.
- **The exam's parts** in `EXAM_TOPICS`: the respiratory system; cellular
  respiration with ATP; the mechanism; pollution and smoking. **She confirmed it**
  the same evening (all three units). Enzymes (six questions) and photosynthesis (two) stay off. **Live since
  that evening, fq-71, on his "Push to main"** (no script needed).
- **Reading that site**: her account, so nothing is answered, checked,
  cleared or handed in there ("הגשה", "בדיקה", "נקה"), and a unit she has not begun
  is opened only at his word. **What the three units teach**, in our own words and
  with the course's terms: `.study/1201/CONTENT.md` (his PC only).
- **Biology on the 12th and math on the 14th**: biology alone would have
  taken three a day to its morning, and the parts of the math exam would have
  been dealt on two days only. Now two of biology and three of math a day
  from the 5th to the 12th (`TWO_GAP`), then four of math.
- **A chart with letters under its bars** has the letters of the four answers
  beside it: name the bars by numbers. Four digits on its side axis are cut:
  count in hundreds.
- **Checked**: a second reader solved all 56 of the first draft with no key
  and agreed with every one; its notes of wording are applied (one weak question
  taken out). A third checked every key, number and explanation against the
  Ministry's file and published sources: no wrong key, six explanations mended,
  two questions added for what the programme asks and none did; the 30 that
  changed were solved blind once more and all agreed, and its last ten notes are
  applied and read only by their writer. "בקרה" is this course's word for a
  control, not "ביקורת". On the simulator at 390 x 844: the 5th of January
  by taps, the rehearsal's sixteen (8, 4 and 4), the script's points and the
  phone's the same. Her days before the 4th and all the twins' days are
  picked as before.
- **The 62 checked** the same way: a second reader solved them blind and agreed
  with every one; a third held them against the Ministry's book and other sources
  (no wrong key; five mended, one of them for safety: a question on heaters in a
  closed room could be read as "fine with a window open", and is now charcoal
  indoors, never); the 50 that changed were solved blind again, all agreed, and
  its last eight notes are applied and read only by their writer. A day of the
  exam's week by taps at 390 x 844, all 62 on the first screen, the rehearsal
  4, 4, 4 and 4 by part, the script's points and the phone's the same. The last 14
  the same way: solved blind, every answer the same; the facts checked (two
  statements mended: the drug of an operation relaxes the skeleton's muscles and
  not all, and in sleep less CO2 is made but its level in the blood does not
  fall, whatever the course says). **None of the 133 on a real phone.**

**The twins' English, and six weeks of facts** (2026-12-26; his "yes,
write them" to both, after a look at what was running short). **Live since
that afternoon on his "Push to main"**, with no new version: the banks
and the facts are asked for at every opening.
- **`g7-eng-271` to `423`**, 153 questions: Band II 82 (48 words asked by
  meaning, 34 in a sentence), their September word list 5, reading 34, the
  present simple 16, the present progressive 16; by level 13, 74 and 66
  (in December the twins were right in 37 of 43 and 43 of 48 of their
  English, so most are the middle and the hard). The rules of the refill
  of 16.12 hold, and the same script refused what broke them (scratch
  `now/eng/build.py`): every Band II word is on the Ministry's list, no
  word or meaning comes twice among the matching questions of the pool.
  The right answer is the longest in 21 of the 105 with four English
  answers. A second reader solved all 153 with no key and agreed with
  every one; its nine notes of wording are applied. Six were played by
  taps as a twin on the simulator: matching with its fifth meaning, a
  word in a sentence, a text read to her, the two tenses.
- **Played forward 45 days** from that day's rows (`tools/stock.js`): no
  English question repeats and the twins share none; new English is left
  for 67 and 66 days, to about the start of March. **Short next: their
  geography and their Bible**, 2 or 3 new questions each, two to four
  weeks at those subjects' pace; math repeats only in the weakest-topic
  question, as before.
- **42 facts**, `sea-otters` (26.1.2027) to `sharks-trees` (8.3.2027):
  animals 9, earth 7, history 6, numbers 5, inventions 5, space 4, the
  body 3, physics 3. Three agents with web search checked 44 against
  published sources and corrected 14 (sea otters mostly wrap themselves in
  kelp and seldom hold paws; a million seconds is 11 days and 14 hours;
  the gold medal's last solid year was 1912; the Great Wall is not seen by
  eye from orbit, which is now the fact). Two were left out, one for want
  of a free picture. **A second reader then held each Hebrew text against
  its source and found two errors the first check had passed**, both in
  the checked claim itself: Krakatoa's wave was recorded passing up to
  seven times, which is three or four times round the Earth and not
  seven, and a sleeping dolphin's open eye is on the side opposite its
  waking half. Five titles said more than their texts ("every second
  breath comes from the sea", "all the gold in the world") and were
  brought down to them; some fifteen notes of wording are applied. **So a
  batch of facts gets both readings**: the claim against the source, then
  the Hebrew against the claim.
- **Their pictures** are all from Wikimedia Commons (NASA's among them),
  each looked at before and after its cut. Two were changed for what they
  show: the tickling one is a painting of the 1800s, because the photo
  offered was of somebody's children, and the medal is Stockholm's of
  1912, which the fact names. Two say what is in the picture ("בתמונה:
  ..."), where it is not the thing itself. Seen in the app at 390 x 844
  and 360 x 640: the longest text (255 letters) with both buttons in
  view, a padded picture, the shared picture. **Not on a real phone.**
- **From the school's site the same day** (its review had not run on the
  23rd; the site was signed out): the eldest's Hebrew homework of 21.12 is
  practice of all seven binyanim, and her pool has qal and nif'al only;
  her science class began a unit on finding the source of a disease,
  which `g10-sci` does not have. Nothing new for the twins. Both were
  written the same day, at his word (the next block).

**The eldest's seven binyanim, and "disease detectives"** (2026-12-26, the
same day; his word, by the line the app had suggested to him: "write the
five missing binyanim and the science unit"; he had thought them done, and
they had only been offered). **Live since that afternoon, fq-67, on his
"Push to main"** (a new version for the two topics in `STUDYING` and
their lines in `LESSONS`).
- **`g10-heb-122` to `190`**, 69 questions, a topic of their own, "שבעת
  הבניינים" (19 easy, 36 middle, 14 hard). What they ask: which of the
  seven a form is; pi'el, pu'al, hif'il, huf'al and hitpa'el by their
  marks in the past, present, future, imperative and infinitive; roots
  (hitpa'el's ת that changes place after ס ש צ ז and turns to ט or ד; a
  four-letter root; a ת that is a root letter, as in התחיל and הסתיר);
  the pairs of active and passive, and a sentence turned from one to the
  other; action nouns by their pattern; what hif'il and hitpa'el add to a
  meaning (causing, on oneself, each other, a change of state); full
  spelling (הוזמן, לימד). Regular roots, gutturals among them; no
  weak-root class. **What her class did of each binyan is not known**: the
  school's site names a site's practice of "7 הבניינים" and nothing more.
  The two old questions of "שורשים ובניינים" (`010`, `011`) stay off: one
  is of a weak root.
- **"פעיל" is "active" and, in "הפעיל", a binyan**: a question that asks
  for a passive verb's active partner says "(אקטיבי)". The grammar reader
  read one as "the hif'il verb", whose form was among the wrong answers.
- **A topic's name is shown over each of its questions** (the chip): "how
  many binyanim are there" under "שבעת הבניינים" was answered by it, and
  was changed for another. Hold a topic's name against its questions.
- **`g10-sci-055` to `081`**, 27 questions, a topic "בלשי המחלות" (7, 12,
  8). **What the task held is not known**: the school's site has its name
  and its date (a self-study task of 22.12) and no lesson of that name was
  found in the Ministry's material. Written as the basics of how a
  disease's source is found: who fell ill, where and when; the ill held
  against the well (one question is a table to work out: 70 in a hundred
  against 4); a link that is no cause; a disease that passes on and one
  that does not; pathogen, carrier, incubation; water and food, air,
  touch, a mosquito; John Snow and the pump of 1854; Semmelweis; vaccines,
  herd immunity, the reproduction number; smallpox. Nothing of weight or
  body shape. **Ask her what the task was**, and write to that.
- **John Snow as the history has it**, not as it is usually told: the map
  was of one neighbourhood and bore out what he already held, and the
  pump's handle came off when the outbreak was already falling (the UCLA
  site on him; the Davidson Institute). Malaria is caught from a
  mosquito: a question had asked how it passes "from person to person".
- **Checked**: a second reader solved all 96 with no key and agreed with
  every one; a third went over each of the 146 pointed words mark by mark
  and every grammar claim (no wrong point, no wrong key; two questions
  that could be read two ways, mended, and fifteen notes); a fourth held
  every science fact against the WHO's, the CDC's, the UCLA site's and
  Davidson's pages (no wrong fact; six notes). The right answer is the
  longest alone in 12 of the 69 and in 2 of the 27, the shortest alone in
  5 of the 27 (the science's first draft had it the longest in 24, and
  the mending of that overshot to 11 shortest: count both). The 25 that
  were reworded after those readings were solved blind once more, and
  their explanations read (every key agreed; five small notes, applied;
  what changed after that is wording in five explanations and in two
  science questions, read only by their writer). Seventeen were played
  by taps in practice rounds as the eldest on the simulator, fourteen of
  them at 390 x 844 with the four answers on the first screen; at
  360 x 640 the table question scrolls. **Not on a real phone.**
- **She will seldom meet them from day to day**, and he was told: Hebrew
  is one of her "other" subjects at 1 of 12.5 and science at a half.
  Played 75 days ahead from that day's rows (`stock.js`'s loop), the
  binyanim come three times before the week of her Hebrew exam of
  8.3.2027 and nine times in it; the science unit twice. They are there
  for an exam's week, its rehearsals and practice. A larger weight is his
  word. **When that exam's material is known, list it in `EXAM_TOPICS`.**
- The lesson line on the dagesh said "before a guttural or ר", in the
  older line on nif'al too: it is the guttural itself that takes none
  ("באות גרונית וב־ר׳ אין דגש").

The facts of the day run out on 2027-03-08: add a month's worth before
then (above: checked against a source, a free picture, a row of credits).
Ask him which ones the girls talked about, and write more of that kind.
