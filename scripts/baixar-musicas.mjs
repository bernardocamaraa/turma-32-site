// Downloads the song of each graduate's screen on the telão (the YouTube
// link and start each one chose on the site, listed in telao-lista.mjs) and
// keeps DURACAO_MUSICA seconds of it (or up to its end), from that start, in
// scripts/telao-musicas/<code>-<start>.mp3, with a short fade at the end.
// gerar-telao.mjs then puts them inside the program.
//
// Songs already downloaded are skipped, so it can run again after a change.
// Needs yt-dlp (pip install yt-dlp) and ffmpeg, on a computer that reaches
// YouTube:
//   node scripts/baixar-musicas.mjs
// To download one again (a song changed on YouTube's side, a bad file):
//   delete its .mp3 and run again.
// A song downloaded some other way (the whole song, any format) is cut the
// same way with its YouTube code, from the list:
//   node scripts/baixar-musicas.mjs --cortar "caminho/musica.mp3" <código>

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

/** Keeps DURACAO_MUSICA seconds of `origem` from `inicio`, as the program's mp3, every song at the same loudness. */
function cortar(origem, inicio, destino) {
  // A song that ends sooner keeps what it has, the fade at its own end.
  const total = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', origem]));
  const duracao = Math.max(5, Math.min(DURACAO_MUSICA, Math.floor(total - inicio)));
  // prettier-ignore
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-ss', String(inicio), '-i', origem, '-t', String(duracao),
    '-vn', '-af', `loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=in:d=0.2,afade=t=out:st=${duracao - 4}:d=4`,
    '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', destino,
  ]);
}

mkdirSync(PASTA_MUSICAS, { recursive: true });

if (process.argv.includes('--cortar')) {
  const [origem, codigo] = process.argv.slice(process.argv.indexOf('--cortar') + 1);
  const tela = TELAS.find((t) => t.musica && t.musica[0] === codigo);
  if (!origem || !tela) {
    console.error('Use: node scripts/baixar-musicas.mjs --cortar "arquivo" <código do YouTube que está na lista>');
    process.exit(1);
  }
  cortar(origem, tela.musica[1], arquivoDaMusica(tela.musica));
  console.log('✓', tela.nome);
  process.exit(0);
}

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
    cortar(join(temporaria, baixado), inicio, destino);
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
