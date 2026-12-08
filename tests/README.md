# Ascent tests

A small, focused suite: each test checks one behavior a student depends on, with exact assertions.
The tests load the real `index.html` in headless Chromium (Playwright) and use Node's built-in test runner.

```
npm i -D playwright && npx playwright install chromium   # once
node --test tests/*.test.js                                # everything (about 15 seconds)
node --test tests/scoring.test.js                          # one area
```

| File | What it guarantees |
| --- | --- |
| `bank.test.js` | Every bank item is well formed and its answer key is valid; task formats match ETS (Listen and Repeat sets, Interview sets, Complete the Words, Build a Sentence); every generated GRE Quant question is answered correctly; practice and drill queues have their planned length |
| `placement.test.js` | GRE and TOEFL placement: section lengths, adaptive difficulty, high and low results, skipping a section, the self-scored placement essay |
| `learning-map.test.js` | Every station appears once, weakest first; mastered stations in their own list; today's next steps; pacing to the test date with no skipped weeks; layout on phone and desktop, including placement results and the report |
| `mastery.test.js` | The mastery model and levels; practice on every station of both exams moves mastery the right way; a session under 60% never raises mastery; the home headline agrees with the sections; decay; broken saved values; snapshots, streak and the progress report |
| `scoring.test.js` | Official scales (130–170, 0–6, 1–6 bands, CEFR); timed drill results and endings; unscored responses left out; Claude grade clamping; Listen and Repeat; numeric entry; answer rules per question type |
| `vocab.test.js` | The 200-word list; the first session; spaced-repetition intervals; missed Verbal words moving to the front |
| `daily-plan.test.js` | Study calendar budgets, rest days and the weekly drill (never in the first 3 days); the daily goal; the fit check; plan settings; one shared plan for both exams with a weekend goal |
| `state.test.js` | Reloads, resuming an unfinished placement, session or drill, broken and old (v1) saves, copy and restore (including unsafe text), reset, switching exams, goal limits |
| `journey.test.js` | A new student's full first visit; "Explain it another way"; listening audio rules |
| `helpers/harness.js` | Opens the app and answers items. It serves a copy of `app.js` that exposes internals on `window.__t` and records the item on screen as `window.__mounted`; the shipped app is not changed. |

`openApp({claude:"full"})` fakes the Claude artifact runtime (scoring, audio); `openApp({claude:"fail"})` makes scoring fail; the default has no Claude runtime, like opening the file directly.

## Keeping the suite useful

- Every app change updates the tests in the same change: add or adjust the test for the behavior you changed, and delete tests for behavior that no longer exists.
- Add a test for something a student would notice if it broke. Prefer extending an existing test's table of cases over adding a near-copy.
- A new bug fix gets one regression assertion inside the test for that area, not a new file.
