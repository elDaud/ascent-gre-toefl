# Ascent tests

Browser tests that load the real `index.html` in headless Chromium (Playwright) and drive it the way a student would.
They use Node's built-in test runner, so there is nothing to install besides Playwright.

```
npm i -D playwright && npx playwright install chromium   # once
node --test tests/*.test.js                                # everything
node --test tests/hard-cases.test.js                       # only the hard / edge cases
```

| File | What it covers |
| --- | --- |
| `hard-cases.test.js` | **The regression file.** Hard and edge cases, one test per case ID (HC-xx). Run it after every upgrade. |
| `content.test.js` | Question bank integrity and the GRE Quant generators |
| `gre-flows.test.js` | GRE placement, practice and timed drills |
| `toefl-flows.test.js` | TOEFL placement, practice and timed drills |
| `features.test.js` | Vocabulary trainer, explanations, study calendar and daily goal, mastery decay, live map, progress report |
| `state.test.js` | Saving, restoring, migration, settings, dates, layout |
| `helpers/harness.js` | Opens the app. It serves a copy of `app.js` that also exposes internals on `window.__t`, so tests can read state. The shipped app is not changed. |

`openApp({claude:"full"})` fakes the Claude artifact runtime (scoring, audio); `openApp({claude:"fail"})` makes scoring fail; the default has no Claude runtime, like opening the file directly.
