#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, clamp, fail, ffmpeg, loadBrand, parseArgs, probe, readJson } from './lib.mjs';
import { captionStream } from './captions.mjs';
import { check, cut, has, parseSubs, SPEED, toSrt, toVtt } from './subs.mjs';
import { ENGINES, python } from './voices.mjs';

const HELP = `title-translate: subtitles and dubbing in another language. Work is kept in one folder, so any step can be repeated.

  listen VIDEO --dir work [--lang en]     speech to text  [--engine local|api|elevenlabs] [--model small]
  import VIDEO SUBS.srt --dir work        use subtitles you already have
  sheet --dir work --to ka                makes work/ka.json: fill in "text" for every line  [--glossary FILE]
  check --dir work --to ka                finds missing, too long, too fast and wrong-number lines
  subs --dir work --to ka [--both]        writes work/ka.srt and ka.vtt (--both: original under the translation)
  burn --dir work --to ka --out x.mp4     writes the subtitles into the picture  [--look shadow|box|light] [--both] [--brand NAME] [--audio FILE]
  dub --dir work --to ka --out x.mp4      new voice  [--engine edge|azure|elevenlabs|gemini|command] [--voice female|male|NAME]
                                          [--original -20 | --replace] [--background FILE] [--subs] [--yes]`;
const a = parseArgs(), [cmd, ...rest] = a._, dir = path.resolve(String(a.dir || 'work')), at = (f) => path.join(dir, f), write = (f, d) => fs.writeFileSync(at(f), typeof d === 'string' ? d : JSON.stringify(d, null, 1), 'utf8');
const source = () => (fs.existsSync(at('source.json')) ? readJson(at('source.json')) : fail(`${dir} has no source.json. Start with "listen" or "import".`));
const to = () => (typeof a.to === 'string' ? a.to : fail('give the language: --to ka'));
const paidStop = (engine, what) => { if (!a.yes) { console.log(`STOP: "${engine}" sends ${what} to a paid service. Show this to the owner of the account. After a yes, run again with --yes.`); process.exit(2); } };

async function main() {
  if (cmd === 'listen' || cmd === 'import') {
    const video = path.resolve(rest[0] || fail(`usage: ${cmd} VIDEO`)), info = probe(video); fs.mkdirSync(dir, { recursive: true }); let segments, lang = a.lang || 'auto';
    if (cmd === 'import') { if (!rest[1]) fail('usage: import VIDEO SUBS.srt'); segments = parseSubs(fs.readFileSync(rest[1], 'utf8')); if (!segments.length) fail('no subtitles found in ' + rest[1]); }
    else {
      if (!info.audio) fail('this video has no sound'); const engine = a.engine || 'local'; let words;
      if (engine === 'local') { ffmpeg(['-i', video, '-vn', '-ac', '1', '-ar', '16000', at('speech.wav')]); const r = spawnSync(python(), [path.join(ROOT, 'scripts/listen.py'), at('speech.wav'), a.model || 'small', lang], { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, PYTHONUTF8: '1' } }); if (r.status) fail(r.stderr.trim().split('\n').slice(-3).join('\n')); const j = JSON.parse(r.stdout); words = j.words; lang = j.lang; fs.rmSync(at('speech.wav')); }
      else {
        paidStop(engine, `${Math.ceil(info.duration / 60)} min of sound`); ffmpeg(['-i', video, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', at('speech.mp3')]); const form = new FormData(); form.append('file', new Blob([fs.readFileSync(at('speech.mp3'))]), 'speech.mp3'); let url, headers;
        if (engine === 'api') { url = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1') + '/audio/transcriptions'; headers = { Authorization: `Bearer ${process.env.OPENAI_API_KEY || fail('set OPENAI_API_KEY')}` }; form.append('model', a.model || 'whisper-1'); form.append('response_format', 'verbose_json'); form.append('timestamp_granularities[]', 'word'); if (lang !== 'auto') form.append('language', lang); }
        else if (engine === 'elevenlabs') { url = 'https://api.elevenlabs.io/v1/speech-to-text'; headers = { 'xi-api-key': process.env.ELEVENLABS_API_KEY || fail('set ELEVENLABS_API_KEY') }; form.append('model_id', a.model || 'scribe_v2'); if (lang !== 'auto') form.append('language_code', lang); } else fail(`unknown engine "${engine}"`);
        const r = await fetch(url, { method: 'POST', headers, body: form }); if (!r.ok) fail(`${engine} answered ${r.status}: ${(await r.text()).slice(0, 300)}`); const j = await r.json(); words = (j.words || []).filter((w) => !w.type || w.type === 'word').map((w) => ({ start: w.start, end: w.end, text: w.text ?? w.word })); lang = j.language_code || j.language || lang; fs.rmSync(at('speech.mp3'));
      }
      if (!words.length) fail('no speech was heard'); segments = cut(words, { maxChars: info.height > info.width ? 56 : 76 });
      const unsure = words.filter((w) => w.sure !== undefined && w.sure < 0.45); if (unsure.length) console.log(`listen again to ${unsure.length} unsure words: ${unsure.slice(0, 12).map((w) => `${w.text} (${w.start.toFixed(1)} s)`).join(', ')}`);
    }
    const src = { video, duration: info.duration, width: info.width, height: info.height, lang, segments: segments.map((s, i) => ({ id: i + 1, start: +s.start.toFixed(2), end: +s.end.toFixed(2), text: s.text })) }; write('source.json', src); write('source.srt', toSrt(src.segments));
    console.log(`${src.segments.length} lines, language ${lang}. Read work/source.srt and correct names and numbers in source.json before you translate.`.replace('work', path.basename(dir))); return;
  }
  if (cmd === 'sheet') {
    const s = source(), t = to(), file = t + '.json', old = fs.existsSync(at(file)) ? Object.fromEntries(readJson(at(file)).segments.map((x) => [x.source, x.text])) : {}, cps = SPEED[t] || 17;
    const g = a.glossary ? readJson([path.resolve(a.glossary), path.join(ROOT, a.glossary), path.join(ROOT, 'brands', a.glossary, 'glossary.json')].find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) || fail(`glossary not found: ${a.glossary}`)) : fs.existsSync(at('glossary.json')) ? readJson(at('glossary.json')) : []; const all = s.segments.map((x) => x.text).join(' '), used = g.filter((x) => Object.entries(x).some(([l, w]) => l !== t && l !== 'note' && has(all, w)));
    write(file, { from: s.lang, to: t, glossary: used, segments: s.segments.map((x) => ({ id: x.id, start: x.start, end: x.end, letters: Math.min(s.height > s.width ? 56 : 80, Math.floor((x.end - x.start) * cps)), source: x.text, text: old[x.text] || '' })) });
    console.log(`${at(file)}: ${s.segments.length} lines, ${s.segments.filter((x) => old[x.text]).length} already translated, ${used.length} glossary words. "letters" is the room each line has.`); return;
  }
  if (!['check', 'subs', 'burn', 'dub'].includes(cmd)) { console.log(HELP); if (cmd && cmd !== 'help') process.exitCode = 1; return; }

  const s = source(), t = to(), sheet = fs.existsSync(at(t + '.json')) ? readJson(at(t + '.json')) : fail(`run "sheet --to ${t}" first`), rows = sheet.segments, result = check(rows, { to: t, glossary: sheet.glossary, perLine: s.height > s.width ? 28 : 40 });
  result.errors.forEach((e) => console.log('FIX  ' + e)); result.hints.forEach((e) => console.log('LOOK ' + e));
  if (cmd === 'check') { console.log(`${rows.length} lines: ${result.errors.length} to fix, ${result.hints.length} to look at`); if (result.errors.length) process.exitCode = 1; return; }
  if (rows.some((r) => !r.text.trim())) fail('some lines have no translation'); if (result.errors.length && !a.force) fail('fix the lines above, or add --force');
  const cues = rows.map((r) => ({ start: r.start, end: r.end, text: r.text.trim(), ...(a.both ? { second: r.source } : {}) })); write(t + '.srt', toSrt(cues)); write(t + '.vtt', toVtt(cues));
  if (cmd === 'subs') { console.log(`wrote ${at(t + '.srt')} and .vtt`); return; }
  const out = path.resolve(typeof a.out === 'string' ? a.out : fail('give --out x.mp4'));
  if (out === s.video) fail('--out would replace the original video'); const size = [s.width, s.height];

  const picture = async (withSubs) => { // ffmpeg inputs and filter for the picture
    if (!withSubs) return { inputs: [], filter: null }; const c = await captionStream(cues, { size, brand: loadBrand(a.brand), dir: at('captions'), duration: s.duration, look: a.look || 'shadow', bottom: a.bottom && Number(a.bottom) }); c.problems.forEach((p) => console.log('LOOK ' + p)); return { inputs: ['-f', 'concat', '-safe', '0', '-i', c.file], filter: (n) => `[0:v][${n}:v]overlay=0:0:eof_action=pass:format=auto,format=yuv420p[v]` };
  };
  const x264 = ['-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart'];
  if (cmd === 'burn') { const p = await picture(true), own = typeof a.audio === 'string'; ffmpeg(['-i', s.video, ...p.inputs, ...(own ? ['-i', a.audio] : []), '-filter_complex', p.filter(1), '-map', '[v]', '-map', own ? '2:a' : '0:a?', ...x264, '-c:a', own ? 'aac' : 'copy', '-t', String(s.duration), out]); fs.rmSync(at('captions'), { recursive: true }); console.log('wrote ' + out); return; }

  // dub
  const name = a.engine || 'edge', engine = ENGINES[name] || fail(`unknown engine "${name}". Use ${Object.keys(ENGINES).join(', ')}`), vdir = at(`voice-${t}`); console.log(`${name}: ${engine.note}`); if (engine.paid) paidStop(name, `${rows.reduce((n, r) => n + r.text.length, 0)} letters`);
  fs.mkdirSync(vdir, { recursive: true }); const say = engine.make({ lang: t, voice: a.voice, dir: vdir }), done = fs.existsSync(path.join(vdir, 'done.json')) ? readJson(path.join(vdir, 'done.json')) : {}, long = [], parts = [];
  for (const [i, r] of rows.entries()) {
    const key = `${name}|${a.voice || ''}|${r.text}`, raw = path.join(vdir, `${r.id}.raw.mp3`), wav = path.join(vdir, `${r.id}.wav`);
    if (done[r.id] !== key || !fs.existsSync(wav)) { for (let n = 1; ; n++) { try { await say(r.text.trim(), raw); break; } catch (e) { if (n === 3 || /not installed|answered 4/.test(e.message)) fail(`line ${r.id}: ${e.message}`); await new Promise((ok) => setTimeout(ok, 1500 * n)); } } ffmpeg(['-i', raw, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse', '-ar', '48000', '-ac', '1', wav]); fs.rmSync(raw); done[r.id] = key; fs.writeFileSync(path.join(vdir, 'done.json'), JSON.stringify(done)); }
    const sec = probe(wav).duration, room = (rows[i + 1]?.start ?? s.duration) - r.start - 0.08, need = sec / room; if (need > 1.25) long.push(`#${r.id} speaks ${sec.toFixed(1)} s but has ${room.toFixed(1)} s: cut about ${Math.ceil(r.text.length * (1 - 1.2 / need))} letters`); parts.push({ wav, start: r.start, speed: clamp(need, 1, 1.25) });
  }
  if (long.length) { long.forEach((l) => console.log('FIX  ' + l)); if (!a.force) fail('the voice would overlap. Shorten these lines (finished lines are kept), or add --force'); }
  const p = await picture(!!a.subs), bg = typeof a.background === 'string' ? path.resolve(a.background) : null, keep = !a.replace && !bg && probe(s.video).audio, voiceTrack = at('voice.wav');
  // voices first, in groups, so that hundreds of lines do not meet a command-length limit
  const groups = []; for (let i = 0; i < parts.length; i += 40) { const g = parts.slice(i, i + 40), f = path.join(vdir, `group${i}.wav`); ffmpeg([...g.flatMap((x) => ['-i', x.wav]), '-filter_complex', g.map((x, j) => `[${j}]atempo=${x.speed.toFixed(3)},adelay=${Math.round(x.start * 1000)}:all=1[a${j}]`).join(';') + ';' + g.map((_, j) => `[a${j}]`).join('') + `amix=inputs=${g.length}:normalize=0:duration=longest,apad=whole_dur=${s.duration}[o]`, '-map', '[o]', '-t', String(s.duration), f]); groups.push(f); }
  ffmpeg([...groups.flatMap((g) => ['-i', g]), '-filter_complex', `${groups.map((_, i) => `[${i}]`).join('')}amix=inputs=${groups.length}:normalize=0,loudnorm=I=-16:TP=-2:LRA=11,aresample=48000[o]`, '-map', '[o]', voiceTrack]); groups.forEach((g) => fs.rmSync(g));
  const inputs = ['-i', s.video, ...p.inputs]; const vi = p.filter ? 2 : 1; inputs.push('-i', voiceTrack); const f = []; if (p.filter) f.push(p.filter(1));
  if (keep || bg) { if (bg) inputs.push('-i', bg); f.push(`[${bg ? vi + 1 : 0}:a]volume=${bg ? -4 : Number(a.original ?? -20)}dB,aresample=48000[b];[${vi}:a][b]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.84:level=false[a]`); } else f.push(`[${vi}:a]anull[a]`);
  ffmpeg([...inputs, '-filter_complex', f.join(';'), '-map', p.filter ? '[v]' : '0:v', '-map', '[a]', ...(p.filter ? x264 : ['-c:v', 'copy']), '-c:a', 'aac', '-b:a', '192k', '-t', String(s.duration), out]); fs.rmSync(at('captions'), { recursive: true, force: true }); console.log(`wrote ${out} (${parts.length} lines, ${parts.filter((x) => x.speed > 1).length} spoken a little faster)`);
}
await main();
