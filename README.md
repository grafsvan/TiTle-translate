# TiTle-translate

ვიდეოს თარგმანი: მეტყველება ტექსტად, თარგმანი, სუბტიტრი და გახმოვანება. ქართული ხმებით (ეკა, გიორგი).

Video translation: speech to text, translation, subtitles and a new voice, with Georgian as a first-class language.

## დაყენება / Install

Node.js 22+, ffmpeg, Chrome / Edge / Chromium. npm პაკეტები არ სჭირდება. / No npm packages.

არჩევითი / Optional: `pip install faster-whisper` (მეტყველების ამოცნობა / speech to text), `pip install edge-tts` (უფასო ხმა დრაფტისთვის / free draft voice).

```
git clone https://github.com/grafsvan/TiTle-translate ~/.claude/skills/title-translate
```

Windows PowerShell: `git clone https://github.com/grafsvan/TiTle-translate "$HOME\.claude\skills\title-translate"`

მერე Claude Code-ში უბრალოდ დაწერე, რა გინდა. / Then just say what you want in Claude Code.

## გამოყენება ხელით / Use by hand

```
node scripts/title.mjs import examples/clip.mp4 examples/en.srt --dir work
node scripts/title.mjs sheet --dir work --to ka
# fill in work/ka.json (Claude does this)
node scripts/title.mjs check --dir work --to ka
node scripts/title.mjs burn --dir work --to ka --out film-ka.mp4
node scripts/title.mjs dub --dir work --to ka --subs --out film-ka-voice.mp4
```

თარგმანს თავად Claude წერს, ცალკე API გასაღები ამისთვის არ სჭირდება. / Claude writes the translation; no extra API key is needed for it.


## ბრენდი / Brand

`brands/charcho` ჩარჩოს ფერებია, ლოგოს გარეშე. შენი ბრენდისთვის დააკოპირე `brands/neutral`, შეცვალე `brand.json` და მიუთითე `"brand": "ბილიკი/საქაღალდემდე"`.

`brands/charcho` holds the colours of Charcho, without the logo. For your own brand copy `brands/neutral`, edit `brand.json`, and set `"brand": "path/to/folder"`. A private brand with a logo can live in `~/.claude/video-brands/NAME/`; it is found by name and stays out of the repository.

## საზღვრები / Limits

- ქართული მეტყველების ადგილობრივი ამოცნობა სუსტია; ინგლისური და რუსული კარგია. / Local recognition of Georgian speech is weak; English and Russian are good.
- edge ხმა დრაფტისთვისაა. რეკლამისთვის Azure აიღე. / The edge voice is for drafts; use Azure for adverts.
- მუსიკას და ხმას ერთმანეთისგან ვერ აცილებს; ცალკე ფონი მიეცი `--background`-ით. / It does not separate voice from music; give a clean background with `--background`.
- **შეუმოწმებელია / Not tested yet:** azure, elevenlabs, gemini, api, command.
- შემოწმებულია მხოლოდ Windows-ზე. / Tested on Windows only; macOS and Linux are untested.

## წარმოშობა და ლიცენზია / Origin and licence

The order of work (listen, translate, cut, dub) is known from [VideoLingo](https://github.com/Huanshere/VideoLingo). The code here is new and separate.

MIT, see `LICENSE`. The name Charcho is not included in the licence. The font FiraGO is under the SIL Open Font License.
