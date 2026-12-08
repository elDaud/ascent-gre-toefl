# Ascent: GRE and TOEFL prep

An interactive web app that prepares you for the GRE General Test, the TOEFL iBT, or both. You pick a track on the first screen, and every part of the app follows that exam's official format.

## What it does

- **Track choice**: GRE, TOEFL or both. Progress is kept separately for each track, and you can switch tracks in Settings. With both, one study plan shares your daily time between the two exams, giving more to the one that is sooner or further from its target.
- **Placement test** in the real question types:
  - GRE: 6 Verbal and 6 Quant questions, plus an optional short Issue essay
  - TOEFL: Reading, Listening, Writing and Speaking items
- **Personal learning map**: one station per official question type. Your weakest areas come first, stations you have mastered move to a short "Already mastered" list, and the map is paced in weeks up to your test date.
- **Adaptive practice**: every question type has an "On the real test" note, and every question has an explanation.
- **Timed section drills**: official question types on the official clock, with no feedback until the end, followed by a full review.
- **Resume after a reload**: an unfinished placement test, practice session or timed drill is saved after every answer and can be continued where you stopped.
- **Daily goal and study calendar**: pick how many minutes a day (with an optional weekend goal) and which days you study. Today's plan and the next 7 days are built from that budget and your gaps, with one timed drill a week (never in your first 3 days); a missed day moves its work forward, and a check warns you if the plan can't close your gaps before test day. A goal bar shows today's study minutes.
- **Mastery decay and live map** (each can be turned off in Settings): after 10 days without practice a station's mastery fades by 1.5 points a week (at most 15) and is marked "Refresh"; the live map reorders after every session, with mastered stations in their own list and a "You are here" marker.
- **GRE vocabulary trainer**: a compact "Today's words" panel beside the learning map (word of the day, today's new and review words), 200 original words in 10 sets, spaced flashcards (reviews after 1, 3, 7, 14 and 30 days), meaning and sentence-context quizzes, and words from missed Text Completion and Sentence Equivalence questions moved to the front of the queue.
- **Explain it another way**: after answering, ask Claude for a different explanation, or for why your answer is wrong (Claude artifact only).
- **Progress report**: weekly study time against your goal, sessions, mastery change, a chart per section, daily study minutes and accuracy by difficulty.
- **Exam guide**: a summary of ETS's official structure, timing, adaptivity and score scales.
- **Progress tracking**: one headline number, how far you are toward your targets, with the section furthest behind named; levels 1–6 for each section, progress bars marked with your targets, a chart over time, and estimated scores:
  - GRE: Verbal and Quant on the 130–170 scale, Analytical Writing on 0–6
  - TOEFL: 1–6 bands with CEFR levels

## Exam formats covered

**GRE General Test** (since September 2023, about 1 h 58 min)

| Section | Format |
| --- | --- |
| Analytical Writing | 1 "Analyze an Issue" task, 30 min, scored 0–6 |
| Verbal Reasoning | 12 + 15 questions, 18 + 23 min. Question types: Text Completion (1–3 blanks), Sentence Equivalence (pick two), Reading Comprehension (select one, select one or more, select-in-passage) |
| Quantitative Reasoning | 12 + 15 questions, 21 + 26 min. Question types: Quantitative Comparison, multiple choice (select one or select one or more), Numeric Entry, Data Interpretation |

**TOEFL iBT** (since January 21, 2026, about 2 h, adaptive)

| Section | Format |
| --- | --- |
| Reading | Complete the Words, Read in Daily Life, Read an Academic Passage |
| Listening | Listen and Choose a Response, Conversation, Announcement, Academic Talk |
| Writing | Build a Sentence, Write an Email (7 min), Write for an Academic Discussion (10 min) |
| Speaking | Listen and Repeat (7 sentences), Take an Interview (4 questions, 45 s each) |

Scores are reported as 1–6 bands per section, with the overall score being the average rounded to the nearest half band.

Sources: [ETS GRE test structure](https://www.ets.org/gre/test-takers/general-test/prepare/test-structure.html), [ETS GRE Verbal Reasoning](https://ets.org/gre/test-takers/general-test/prepare/content/verbal-reasoning.html), [ETS TOEFL iBT test overview](https://www.es.ets.org/pdfs/toefl/toefl-ibt-test-overview.pdf).

All practice content is original and written in these formats. None of it is copied from ETS. Score estimates are a study guide, not official scores.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Page shell and styles |
| `app.js` | Tracks, placement, mastery model, learning map, practice, timed drills, exam guide |
| `bank.js` | Question bank: passages, listening scripts, prompts and speaking sets |
| `vocab.js` | GRE vocabulary list: 200 words with original definitions and example sentences |

## Running it

Open `index.html` in a browser, or serve the folder with any static server, for example `python3 -m http.server`. Progress is saved in the browser's local storage.

Some features only work when the app runs as a Claude artifact:

- syncing progress to your account
- Claude scoring of essays and interview answers on the official scales
- "Explain it another way" and "Why is my answer wrong?" explanations
- spoken audio for listening tasks
- speech-to-text for speaking tasks

Outside an artifact, the app shows the transcript instead of playing audio, and you can type your answers and score them with a self-check list.
