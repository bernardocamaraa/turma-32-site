// Downloads the song of each graduate's screen on the telão (the YouTube
// link and start each one chose on the site, listed in telao-lista.mjs) and
// keeps DURACAO_MUSICA seconds of it, from that start, in
// scripts/telao-musicas/<code>-<start>.mp3, with a short fade at the end.
// gerar-telao.mjs then puts them inside the program.
//
// Songs already downloaded are skipped, so it can run again after a change.
// Needs yt-dlp (pip install yt-dlp) and ffmpeg, on a computer that reaches
// YouTube:
//   node scripts/baixar-musicas.mjs
// To download one again (a song changed on YouTube's side, a bad file):
//   delete its .mp3 and run again.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DURACAO_MUSICA, PASTA_MUSICAS, TELAS, arquivoDaMusica } from './telao-lista.mjs';

/** yt-dlp as a command, or through Python when only the module is installed. */
function ytDlp(args) {
  try {
    execFileSync('yt-dlp', args, { stdio: 'inherit' });
  } catch (erro) {
    if (erro.code !== 'ENOENT') throw erro;
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-m', 'yt_dlp', ...args], { stdio: 'inherit' });
  }
}

mkdirSync(PASTA_MUSICAS, { recursive: true });
const temporaria = mkdtempSync(join(tmpdir(), 'musicas-'));
const falharam = [];
const feitas = new Set();
for (const tela of TELAS.filter((t) => t.musica)) {
  const destino = arquivoDaMusica(tela.musica);
  if (feitas.has(destino)) continue;
  feitas.add(destino);
  if (existsSync(destino)) {
    console.log('·', tela.nome, '(já baixada)');
    continue;
  }
  const [codigo, inicio] = tela.musica;
  try {
    ytDlp(['-q', '--no-playlist', '-f', 'bestaudio/best', '-o', join(temporaria, `${codigo}.%(ext)s`), `https://www.youtube.com/watch?v=${codigo}`]);
    const baixado = readdirSync(temporaria).find((a) => a.startsWith(`${codigo}.`));
    // prettier-ignore
    execFileSync('ffmpeg', [
      '-v', 'error', '-y', '-ss', String(inicio), '-i', join(temporaria, baixado), '-t', String(DURACAO_MUSICA),
      '-vn', '-af', `afade=t=in:d=0.2,afade=t=out:st=${DURACAO_MUSICA - 4}:d=4`,
      '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', destino,
    ]);
    console.log('✓', tela.nome);
  } catch (erro) {
    falharam.push(tela.nome);
    console.error('✗', tela.nome, '—', erro.message.split('\n')[0]);
  }
}
rmSync(temporaria, { recursive: true, force: true });
if (falharam.length) {
  console.error(`\nNão deu para baixar: ${falharam.join(', ')}`);
  process.exit(1);
}
console.log('\nPronto. Agora: node scripts/gerar-telao.mjs');
