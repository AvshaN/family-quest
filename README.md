# Aura

(A working name: the girls will vote on the real one.)

A daily study quest for three sisters: five questions a day from what they
learn at school, math and English first, each girl at her own grade, with a
monthly leaderboard, tokens worth real prizes, and an evening email to their
dad. A web app they add to their home screens; a Google Sheet as the record.
No accounts, no server, no cost.

- **Setting it up:** [SETUP.md](SETUP.md)
- **The questions:** [data/README.md](data/README.md)
- **For Claude:** [CLAUDE.md](CLAUDE.md)

## What's in it

| | |
|---|---|
| The daily five | 2 math, 2 English, 1 from her other subjects (biology for the eldest, art for one twin). The twins never get the same question. |
| The round | Only her first answer counts, and it is timed (no clock on her screen). A question she misses comes back at the end of the round until she gets it right. Math with a number for an answer is typed on a number pad; vocabulary is four words to match with their meanings. |
| "Not learned yet" | A mark she can put on any question. She still answers it, and the mark changes nothing by itself: Dad is told (the evening email, a popup once) and decides to remove it or to stop the question or its topic until the class gets there. Beside each mark he sees what she, and her twin, already answered in that topic, right and wrong. |
| What waits for Dad | When he opens the app, one sheet of what is new and needs him: marks to decide, a token to pay, a topic a girl is stuck in, notebook pages, exams added, grades. Each once. His decisions, approvals, settings and the girls' exams show on the screen at once and reach the Sheet behind them; one made offline is sent when the phone is back online. |
| Weakest topic | One of her two math questions a day comes from the topic she misses most. |
| Revenge round | A question she missed comes back two days later, part of her round until she wins it. From December 2026 it lights the map and the family goal but is no points on the board, so the board follows what she knew the first time. |
| The map | "What I know": every topic her class has reached, filling up with right answers on three different days. |
| Practice | After the five, up to two optional rounds a day on what the map still lacks. No points for the board; it counts for the map and the family goal. |
| Full weeks | A week with five days played is full. Her streak of full weeks is on her home screen, and every four full weeks, in a row or not, earn her a token, which she, her sisters and Dad each see once in a popup (one popup for the sisters who earn it the same week). |
| Test mode | She adds a test (or it is entered from her notebook); for a week before it three of her five come from that subject. Dad's screen and the evening email list every upcoming exam. |
| The board | Points for days played, right answers, perfect days and full weeks (5 of 7 days); from December 2026 a right answer is worth as much as showing up, and a revenge round or a lesson adds nothing. Resets on the 1st; the winner gets a token. |
| The vault | Tokens: one is worth 100 ₪, or save 5 or 10 for bigger prizes. |
| Fact of the day | Once a day, on opening the app, one surprising fact with a picture, the same for the whole family: space, animals, the human body, the planet, physics, numbers, inventions. It stays as a card on the home screen and can be shared as a picture. Each fact is checked against a published source. |
| Three exams above 85 | Every three exams with a grade above 85 earn her a token. She enters the grade with a photo of the graded exam, and Dad confirms it. When the token comes, the whole family sees a popup once: her photo in a gold wreath, her three grades as medals. |
| Exam weeks | When an exam's material is known, its week's questions and practice come from it first, with more practice rounds allowed. |
| Formula sheet | Math questions for the eldest have the formula sheet her class gets in tests, one tap away. |
| Her own look | Each girl picks her colours ("aura") and her photo or drawing, and her sisters see both on the board. Each has her own result screen: a generative art piece, a gymnastics score (D + E), or a live set. |
| Motion | Her colours are a living background that brightens with a streak of right answers, greys at a miss and turns gold on a perfect day. Her result piece moves: the artwork assembles, the gymnast's apparatus of the day performs, the stage plays. The map has a sky of stars, one per topic, and a new token arrives with a ceremony. |
| A creature of her own | She picks one of six creatures and names it. A day's points are that day's care: feeding, play, a wash, a walk, sleep, each with its own motion, and a stroke of the finger any time. Care and learning make it grow by levels, and each day it wishes for the thing that would help her most. It never gets sick and a day off costs it nothing. |
| Its tab, and its world | The creature has a tab of its own: its face and its name on the bar, and its music when she steps in. It lives in a world: a painting of a place at dusk or at night (a loft window in the rain, a beach, a forest clearing, a desert, a rooftop; the northern lights, under the sea, the moon) with things that move in it, painted from the creature's own eye level so that it stands on the ground there. Her first world is her pick of five; the others are milestones' choices, and she moves between hers whenever she likes. |
| What it wears, and visits | Eighteen things to wear, each earned by learning or care and never bought (a wand to hold, in three colours, and a space helmet came at a girl's own request). A milestone (a level, five days of the five, three perfect days, a full week of all the sisters ...) does not give a named thing: it offers two or three, she tries each on her creature and keeps one, so no two sisters need end with the same wardrobe. Sisters see each other's creatures and can leave one a gift a day after their own five, a heart, a cookie or a star; Dad sees them all on his Today tab. |
| Its sounds | A chirp at a stroke, munching, a giggle, a bath, a yawn and its breathing while it sleeps, bells for a new level and a thing to wear, and a chord that ends in a swoosh as a new creature appears. Made by Avsha with Suno and with a model on his own PC, cut here into small files (`audio/`, `tools/sounds.py`); they follow the sound switch. |
| The art | A gold token coin, a laurel wreath, a crown, a black card for the ten-token prize, an emblem for every subject, and a piece of her own for each girl (a paint palette, a gymnast's hoop, ball and clubs, a stage microphone). The coin, the crown and the pieces are 3D models that turn; no 3D engine runs on the phone, each was drawn from every side ahead of time. Made with Meshy. |
| The month's winner | On the first opening of a new month, a popup congratulates last month's winner in her own colours, and she taps for her token. Dad can add a gift token for everyone who kept playing, with his own words. |
| Monthly recap | Her last month, as a story. |
| Opening | The app opens at once from what the phone holds and asks the Sheet meanwhile; the start button waits for its answer. |
| Fix-it lesson | A topic she keeps missing is offered as a lesson: the idea, a worked example, three questions. It grows her creature; it is no points on the board, so that knowing a thing the first time is always worth most. |
| Difficulty | Nine in ten right over two weeks, and her new questions come hardest first; six in ten or fewer, easiest first. |
| Stars that fade | A topic she knows dims on the map after four weeks without a right answer, until she answers it again. |
| Sisters' streak | Weeks in which all three had a full week, in a row: the one count they raise only together, back to zero when a week is missed. Its flame burns hotter each week up to the twelfth. Every fourth week of it gives their creatures a choice of things only the streak gives (the fourth: a fire cap, flame glasses or a torch). Dad can pause a week (a trip, exams): it cannot break the streak, and counts if all three play it anyway. |
| Against yourself | Her points this week against the same day last week, on the board and on her home screen. |
| Good luck | The day before an exam, each of us sees once her photo in a wreath and a wish. |
| After an exam | An exam a twin enters is her sister's too. Once it has passed she can enter its grade, and Dad sees each girl's weeks and each exam beside the week before it. |
| The class tab | Everything she shares of school in one tab: a notebook page, homework, a paper she was handed (photographed, saved in Dad's Drive, and questions are written from it: a page that became questions earns 5 points, two a week), an exam that is coming, an exam that came back with its grade. Each also grows her creature a little, so sharing is its own small reward. |
| Dad's test profile | From his Settings tab: a profile like the girls', on his phone only, to try right and wrong answers, practice and every screen. Nothing of it reaches the Sheet or the girls' board. |
| Dad's screen | Behind a PIN: each girl's month, weak topics, today's questions, what she got wrong with the right answers, how long she took (a rushed day is marked), exams he can add or take off, and the evening email. |

## Files

- `index.html`, `app.css`, `app.js`, `config.js`: the app (no build step).
- `sw.js`, `manifest.webmanifest`, `icons/`: what makes it install and work offline.
- `art/`: the pictures (the coin, the wreath, the crown, the card, the emblems, each girl's piece),
  cut and packed by `tools/art.py` and `tools/spin/` from what Meshy made.
- `data/bank/*.json`: the question banks.
- `backend/Code.gs`: the Apps Script that runs inside the family's Sheet.
- `tools/`: `check_bank.py` (checks the banks), `build_preview.py` (one-file demo),
  `make_icons.js` (the icons).

Run it locally with any static server from the repo root, e.g.
`python3 -m http.server 8000`, then open <http://localhost:8000>. With
`config.js`'s `apiUrl` empty it runs as a demo with example data.
