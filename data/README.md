# The question banks

Each file in `bank/` is one pool of questions: a grade and a subject. The app
picks five a day from the pools of each girl's track (see `TRACKS` in
`app.js`), the same five on every phone that day, and never the same
question to both twins.

| Pool | Who | What |
|---|---|---|
| `g7-math` | the twins | grade 7 math |
| `g7-eng` | the twins | grade 7 English |
| `g7-sci` | the twins | grade 7 science and technology |
| `g7-heb` | the twins | grade 7 Hebrew language (לשון) |
| `g7-hist` | the twins | grade 7 history |
| `g7-bible` | the twins | grade 7 Bible (תנ״ך) |
| `g7-geo` | the twins | grade 7 geography |
| `g7-midrash` | the twins | their class's beit midrash units (בית מדרש): change, then roots (birth and name), from their worksheets; the Tenth of Tevet |
| `g7-art` | the art twin | her art major, grade 7 level |
| `g10-math` | the eldest | grade 10 math, 4 units |
| `g10-eng` | the eldest | grade 10 English, 5 points |
| `g10-bio` | the eldest | her biology major, grade 10 |
| `g10-hist` | the eldest | grade 10 history |
| `g10-lit` | the eldest | grade 10 literature |
| `g10-heb` | the eldest | grade 10 Hebrew language (לשון) |
| `g10-bible` | the eldest | grade 10 Bible (תנ״ך), from her notebook |
| `g10-civ` | the eldest | grade 10 civics (אזרחות), from her notebook |
| `g10-comm` | the eldest | her communications major (תקשורת), grade 10: theory and production, from the Ministry's curriculum |
| `g10-sci` | the eldest | science and technology (מדע וטכנולוגיה), one hour a week: health and food, scientific literacy and values, from the Ministry's curriculum |

## One question

```json
{
  "id": "g7-math-001",
  "topic": "משוואות",
  "level": 2,
  "q": "פתרי את המשוואה: {3x − 7 = 14}",
  "options": ["{x = 7}", "{x = 3}", "{x = 21}", "{x = 7/3}"],
  "explain": "מוסיפים 7 לשני האגפים: {3x = 21}. מחלקים ב־3: {x = 7}.",
  "ltr": false
}
```

- `options[0]` is always the right answer. The app shuffles them, a
  different order for each girl.
- `{...}` marks math (or any left-to-right run) inside Hebrew text. Without
  it the browser flips it: "−1" shows as "1−". An option with no Hebrew at
  all is laid out left to right by itself, so `"−1"` needs no braces.
- `ltr: true` for English questions: the question and explanation are laid
  out left to right.
- `level`: 1 easy, 2 standard, 3 a stretch.
- `topic`: the unit, as the school names it. The parent dashboard groups
  mistakes by it, and `STUDYING` in `app.js` limits a girl to the topics her
  class has reached, so spell a unit the same way every time.

## How a question is asked

Every question is written with four options, and the app decides how to ask
it (`typedOf`, `matchOf` in `app.js`):

- **Typed on a number pad:** a math question whose four options are plain
  numbers, all with the same `x =` before them or the same unit after them
  (`"12"`, `"x = −5"`, `"40 סמ״ר"`, `"25%"`). She types the number. A question
  that says "which of the following" (הבאים) or "approximately" (בקירוב), or
  writes thousands with a comma (`"72,250"`), stays four options. To keep any
  other question as options, add `"choice": true` to it.
- **Matched in pairs:** an English question of the exact form
  `What does “word” mean?` with a Hebrew first option becomes four words to
  pair with their meanings: its own and three more of the same pool.
- **By ear:** some English questions, on a phone that has an English voice
  (`earOf`): a word she has met is heard and spelled from its letters, one new
  word in three is heard and its meaning picked, and one short text in three
  (`Read: “...” question`, with no quotation mark in the question) is read to
  her. Nothing in the bank says which; keep to those two forms and they work.
- **Four options:** everything else. In a rehearsal of an exam a matching
  question is four options too.

## A sketch for a graph question

A math question that describes something on a pair of axes (a line, points,
a triangle by its vertices, a parabola), or that came with a graph on the
test or the worksheet it was taken from, carries a `fig`: what the app draws
under the question (`figSVG` in `app.js`; the eldest asked for it,
2026-12-16).

```json
"fig": {"lines": [{"m": 2, "b": -1, "t": "y = 2x − 1"}], "pts": [[4, 1, "(4, 1)"]]}
```

- `lines`: each is `{"m", "b"}` (y = mx + b), `{"x"}` (a vertical line) or
  `{"p": [x1, y1, x2, y2]}` (through two points); `"t"` is its label,
  `"dash": 1` draws it dashed (a helper line the question itself gives,
  never the line it asks for).
- `pts`: `[x, y]` a dot, `[x, y, "label"]` a named one; a fourth item (`"n"`,
  `"sw"` ...) puts the label on that side when the app's own choice is poor.
- `segs`: `[x1, y1, x2, y2]` a segment (a fifth item makes it dashed);
  `poly`: three or more `[x, y]`, a filled shape; `par`: `{"a", "b", "c"}`
  with `"t"`, a parabola.
- `win`: `[x0, x1, y0, y1]` when the app's own window is poor (a line that
  meets an axis far away); `"free": 1` lets the two axes have different
  scales.
- `"after": 1`: the sketch is shown under the explanation, once she has
  answered, and not under the question.
- `"grid": 1` (with a `win` of whole numbers): a grid to read from, a line
  and a number at every unit. For the twins' coordinate system, where
  reading a point's place off the picture is the skill itself: points are
  named by a letter (`[3, 2, "A"]`), and the question asks for what the
  grid shows (a point's coordinates, a segment's length, a rectangle's
  perimeter). The rules below are for a sketch without a grid.

The rules:

- **It is a sketch**: true in its shape, with no grid and no numbers on the
  axes, so nothing can be read off it.
- **A label says only what the question says.** A point the question calls
  `(1, k)` is drawn where it really is and labelled `(1, k)`. The checker
  refuses a label that holds the right answer.
- **What she is asked for is not drawn** when drawing it would narrow the
  answers: the line the question asks for is left out (its lean alone
  rules out two of four equations), and so is a point whose place the
  drawn lines do not already show. A point that the givens show anyway
  (where two drawn lines meet, the middle of a drawn segment, where a
  drawn line meets an axis) may be a dot with no label.
- **Where the picture shows the answer itself among the four, it comes
  after** (`"after": 1`). A picture with no numbers still shows which
  side of an axis a point is on, whether a line rises or falls, and
  (the two axes share a scale) whether it is steeper than 45°. So for a
  question with four answers, look at the four: if only the right one
  fits what the picture shows ("where does y = 2x − 6 meet the x axis":
  only one answer is on the positive x axis; a slope of −2 among 2, −1/2
  and 0; the fourth vertex of a parallelogram), the sketch is marked
  `after`. A question typed on the number pad needs no such care: a
  sign is not a number.
- A question that asks what a picture simply shows ("in how many points
  do they meet", "are they perpendicular") has no sketch, or one marked
  `after`. A horizontal line whose slope is asked is fine before: she
  still has to know what that means.
- Labels are math, left to right, with no Hebrew, and the minus is `−`.
- Look at every new sketch drawn before publishing (a page with
  `FQ_TEST.api.figSVG`, or the question itself in Dad's test profile).

## A drawing of shapes and angles

A question on perimeter, area or angles carries a `fig` with `geo`: a drawing
with no axes (`geoSVG` in `app.js`).

```json
"fig": {"geo": {"poly": [[0, 0], [9, 0], [9, 4], [0, 4]],
                "lens": [[0, 0, 9, 0, "9"], [9, 0, 9, 4, "4"]], "angs": [[0, 0, 0, 90]]}}
```

- `poly`: the filled shape's corners, y upward. `segs`: `[x1, y1, x2, y2]`, a
  fifth item makes it dashed (a height, a line inside).
- `lens`: a length beside a segment, `[x1, y1, x2, y2, "9"]`; it sits on the
  side away from the shape (a sixth item, `-1`, puts it on the other: a
  height's, inside).
- `angs`: `[x, y, from, to, "65°", colour]`, degrees counter-clockwise from
  the right; exactly 90 is drawn as the small square. `ticks`: marks of equal
  sides. `pts`: `[x, y, "A", side, 1]`, a letter (the last 1: with no dot).
  `text`: `[x, y, "S = 48"]`. `prot`: `[x, y, radius]`, a protractor.
- **True to size**, and only what the question gives is written on it; what
  is asked for is `"?"`. The same rule as a sketch's: a question of four
  answers that the picture alone settles ("what kind of angle") is marked
  `"after": 1`; a typed one needs no such care, but a right angle asked for
  as a number does (it looks like one).
- Make them with a script that measures the answer off the drawing (the
  twins' 98 of 2026-12-17 were: an area, a perimeter, a side or an angle
  computed from the coordinates had to equal the bank's answer).

## A frequency table or a bar chart

A statistics question carries its data in a `fig` too (`tableFig`, `barsSVG`
in `app.js`), alone:

```json
"fig": {"table": [["הציון", "6", "7", "8"], ["מספר התלמידות", "3", "5", "k"]]}
"fig": {"bars": {"v": [["0", 3], ["1", 7]], "x": "מספר הספרים", "y": "מספר התלמידות", "step": 1}}
```

- `table`: each row is a name and its values, all as text; six values at most
  (a phone's width).
- `bars`: `v` the value under each bar and its height, a whole number; `step`
  between the lines. A list of two charts, each with its name in `t`, puts them
  side by side, the first on the right, to be compared.
- Here the picture is the question: it holds the numbers, and the question asks
  what they come to.

Check a bank before using it: `python3 tools/check_bank.py`.
