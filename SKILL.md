---
name: title-translate
description: Translate a video into another language - speech to text, a translation written by you with a glossary, readable subtitles as files or in the picture, and a new voice. Strong in Georgian, Russian and English. Use for "subtitle this", "translate/dub this video", "add captions", "სუბტიტრები დაადე", "ვიდეო თარგმნე", "ქართულად გაახმოვანე", "сделай субтитры", "переведи видео", "озвучь на грузинском". Not for translating plain documents.
---

# title-translate

You are the translator; the scripts listen, count, check, draw and speak. Work stays in one folder, so a step can be repeated. All commands: `node scripts/title.mjs`.

## Where things are

`scripts/`, `examples/` and `references/` are inside this skill's own folder: call them by their full path (`node "<skill folder>/scripts/title.mjs" ...`). Write specs and results in the user's project folder, never in the skill folder.

**Brand:** for a Charcho (ჩარჩო) video use `--brand charcho` and `--glossary charcho`. Anyone else: their own brand folder (copy `brands/neutral`, fill in `brand.json`). With no brand given the scripts use `neutral`.


## Steps

1. **Words.** `listen video.mp4 --dir work --lang en`, or `import video.mp4 subs.srt --dir work`.
   - Local recognition (`faster-whisper`) is free and private. `--model small` is a start; use `medium` or `large-v3` for noise, accents or Georgian speech.
   - Georgian speech is the weak point of local recognition. Expect to correct much, or offer `--engine elevenlabs` (paid).
2. **Correct the source** in `work/source.json`: names, brands, stones, numbers, and the unsure words it lists. A mistake here is repeated in every language. Do not change `start`, `end` or `id`.
3. **Sheet.** `sheet --dir work --to ka --glossary charcho`. It makes `work/ka.json`.
4. **Translate** by filling in each `text`:
   - Read all lines first. Say what the speaker means, as a Georgian (or Russian) would say it aloud. Do not follow English word order.
   - `letters` is the room a line has. Shorten by dropping filler, not facts. A thought may move to the next line.
   - Keep numbers, prices and names exact. Use the glossary; `*` marks a stem that takes endings.
   - Hold one form of address (შენ or თქვენ, ты or вы) all through.
   - Read the lines again without the original. Rewrite what sounds translated.
5. **Check.** `check --dir work --to ka`. Repair every `FIX`, read every `LOOK`.
6. **Deliver** what was asked:
   - files: `subs --dir work --to ka` (`--both` for two languages)
   - in the picture: `burn --dir work --to ka --out film-ka.mp4 --look shadow|box|light --brand charcho`
   - new voice: `dub --dir work --to ka --out film-ka.mp4 --voice female` (`--subs` adds subtitles). The old sound stays quietly underneath; `--replace` removes it. If a line is too long for its time, shorten that line and run again; finished lines are kept.
7. **Look and listen.** Take frames from the start, middle and end and open them. Ask a native speaker to listen before publishing.

## Voices

`edge` is free and has Georgian voices (Eka, Giorgi), but it is an unofficial client: drafts and tests. For adverts use `azure` (the same voices, with a licence). `elevenlabs` and `gemini` also speak Georgian. `command` runs the user's own program. Paid engines stop and print the amount; run them with `--yes` only after the user agreed. Keys are read from environment variables: never ask for one in the chat.

**Someone's own voice** (a clone) needs that person's written consent, for this use. Without it, use a stock voice. Never make a real person appear to say something they did not say; a faithful translation should be marked as one.

## House rules

- Answer in the user's language. Ask at most one round of questions, only for facts you cannot decide yourself; state every other assumption in one line and go on.
- Never invent a price, a material, a date, a review or a fact about the business. Leave it out or ask.
- Follow `rules` in the brand's `brand.json`.
- Nothing is published, sent or paid for without a clear yes to that exact step.
