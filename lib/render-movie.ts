import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import sharp from 'sharp';
import { dataRoot, readImage, moviePath } from './storage';
import { MovieModel } from '@/src/memory-models';
import { InputError } from './session';
import type { Scene } from './movie-types';
function ffmpeg(args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const p = spawn(
      process.env.FFMPEG_PATH || 'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-y', ...args],
      { windowsHide: true },
    );
    let error = '';
    p.stderr.on('data', (d) => {
      error = (error + d).slice(-3000);
    });
    p.on('error', (e) =>
      reject(
        new Error('Không tìm thấy FFmpeg. Cài FFmpeg hoặc cấu hình FFMPEG_PATH. ' + e.message),
      ),
    );
    p.on('close', (code) => (code === 0 ? resolve() : reject(Error('FFmpeg: ' + error))));
  });
}
export async function probeFfmpeg() {
  try {
    await ffmpeg(['-version']);
  } catch {
    throw new InputError('FFmpeg chưa được cài hoặc FFMPEG_PATH chưa đúng.', 503);
  }
}
function escapeXml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function wrap(s: string, count: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of s.split(/\s+/)) {
    if ((line + ' ' + word).length > count && line) {
      lines.push(line);
      line = word;
    } else line += (line ? ' ' : '') + word;
  }
  if (line) lines.push(line);
  return lines.slice(0, 5);
}
async function narration(text: string, voice: string, path: string) {
  if (!process.env.OPENAI_API_KEY) throw new Error('Thiếu OPENAI_API_KEY để tạo giọng đọc.');
  const r = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.OPENAI_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENAI_TTS_MODEL || 'tts-1',
      voice: voice === 'male' ? 'onyx' : 'nova',
      input: text,
    }),
    signal: AbortSignal.timeout(120000),
  });
  if (!r.ok) throw Error('Không tạo được giọng đọc AI.');
  await writeFile(path, Buffer.from(await r.arrayBuffer()));
}
export async function renderMovie(
  id: string,
  scenes: Scene[],
  ratio: string,
  quality: number,
  voice: string,
  subtitles: boolean,
  music?: Buffer,
) {
  const dir = join(dataRoot, 'render', id);
  const output = moviePath(id);
  await mkdir(dir, { recursive: true });
  await mkdir(dirname(output), { recursive: true });
  const base = quality === 1080 ? 1080 : 720;
  const [w, h] =
    ratio === '9:16'
      ? [base, Math.round((base * 16) / 9 / 2) * 2]
      : ratio === '1:1'
        ? [base, base]
        : [Math.round((base * 16) / 9 / 2) * 2, base];
  try {
    const segments: string[] = [];
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i];
      const frame = join(dir, 'frame' + i + '.jpg'),
        clip = join(dir, 'clip' + i + '.mp4'),
        speech = join(dir, 'speech' + i + '.mp3');
      const caption = wrap(s.caption, ratio === '9:16' ? 26 : 44),
        font = Math.round(w * 0.037);
      const svg = Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".72"/></linearGradient></defs><rect y="' +
          Math.round(h * 0.57) +
          '" width="' +
          w +
          '" height="' +
          Math.round(h * 0.43) +
          '" fill="url(#g)"/>' +
          (subtitles || !s.photoId
            ? caption
                .map(
                  (l, j) =>
                    '<text x="' +
                    w / 2 +
                    '" y="' +
                    (h * 0.83 - (caption.length - j - 1) * font * 1.45) +
                    '" text-anchor="middle" font-family="sans-serif" font-size="' +
                    font +
                    '" fill="#fff">' +
                    escapeXml(l) +
                    '</text>',
                )
                .join('')
            : '') +
          '</svg>',
      );
      const source = s.photoId
        ? sharp(await readImage(s.photoId, 'preview')).resize(w, h, { fit: 'cover' })
        : sharp({ create: { width: w, height: h, channels: 3, background: '#70545b' } });
      await source
        .composite([{ input: svg }])
        .jpeg({ quality: 90 })
        .toFile(frame);
      const audio = voice !== 'none' && s.caption.trim();
      if (audio) await narration(s.caption, voice, speech);
      await ffmpeg([
        '-loop',
        '1',
        '-i',
        frame,
        ...(audio
          ? ['-i', speech, '-af', 'apad']
          : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo']),
        '-t',
        String(s.seconds),
        '-vf',
        "zoompan=z='min(zoom+0.0006,1.13)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=" +
          w +
          'x' +
          h +
          ':fps=25,fade=t=in:st=0:d=0.25,fade=t=out:st=' +
          Math.max(0, s.seconds - 0.25) +
          ':d=0.25',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-ar',
        '44100',
        '-ac',
        '2',
        clip,
      ]);
      segments.push("file 'clip" + i + ".mp4'");
      await MovieModel.updateOne(
        { _id: id },
        { $set: { progress: Math.round(((i + 1) / scenes.length) * 90) } },
      );
    }
    await writeFile(join(dir, 'concat.txt'), segments.join('\n'));
    const concatenated = music ? join(dir, 'joined.mp4') : output;
    await ffmpeg([
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      join(dir, 'concat.txt'),
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      concatenated,
    ]);
    if (music) {
      const musicPath = join(dir, 'music');
      await writeFile(musicPath, music);
      await ffmpeg([
        '-i',
        concatenated,
        '-stream_loop',
        '-1',
        '-i',
        musicPath,
        '-filter_complex',
        '[1:a]volume=0.20[a];[0:a][a]amix=inputs=2:duration=first[out]',
        '-map',
        '0:v',
        '-map',
        '[out]',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-movflags',
        '+faststart',
        output,
      ]);
    }
    await MovieModel.updateOne({ _id: id }, { $set: { progress: 100, status: 'completed' } });
  } catch (e) {
    await rm(output, { force: true });
    await MovieModel.updateOne(
      { _id: id },
      { $set: { status: 'failed', error: String(e.message || e).slice(0, 400) } },
    );
    throw e;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
