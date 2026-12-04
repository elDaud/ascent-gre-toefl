# Ascent: GRE and TOEFL prep

An interactive web app for preparing for the GRE General Test and the TOEFL iBT.

- **Placement test**: 3 to 5 adaptive questions for each of 7 skills (GRE Verbal, Quant and Analytical Writing; TOEFL Reading, Listening, Speaking and Writing) estimate your starting level.
- **Personal learning map**: a route of 25 stations. Weaker skills come first, and the route is paced in weeks up to your test date.
- **Adaptive practice**: question difficulty follows your mastery of each topic. Every question has an explanation, and Quant questions are generated with fresh numbers.
- **Progress**: levels 1 to 6 (Foundation, Developing, Intermediate, Proficient, Advanced, Mastery) for each skill, progress bars marked with your targets, estimated scores and a history chart.
- **Writing and speaking**: TOEFL task types follow the January 2026 format (Complete the Words, Build a Sentence, Listen and Repeat, Take an Interview, Write an Email, Academic Discussion).

All practice content is original and was written for this app. None of it comes from ETS. Score estimates are a study guide, not official scores.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Page shell and styles |
| `app.js` | Placement, mastery model, learning map, practice sessions |
| `bank.js` | Question bank (passages, listening scripts, prompts) |

## Running it

Open `index.html` in a browser, or serve the folder with any static server, for example `python3 -m http.server`. Progress is saved in the browser's local storage.

Some features only work when the app runs as a Claude artifact:

- syncing progress to your account
- Claude feedback on essays and interview answers
- spoken audio for listening tasks
- speech-to-text for speaking tasks

Outside an artifact, the app shows the transcript instead of playing audio, and you can type your answers and score them with a self-check list.
