// Generates the party's big screen (telão) from the slides the class made
// (scripts/telao-telas/NN.webp, in order; screens can also be drawn, in the
// look of the class's transition: black and white, film grain, the 32
// glowing white), and everything that goes on the pen drive handed to the
// venue — in several formats, since we don't know what their technician uses:
//
//   telao/ABRIR O TELÃO.html     the "program": opens with a double click,
//                                goes full screen, next screen on a click,
//                                space, arrow or a presentation clicker. Fonts
//                                and images live inside the file, so it works
//                                alone and offline.
//   telao/videos/NN - Nome.mp4   (with --videos) each screen as a ~1 minute
//                                video, the same animation, for any TV or player
//   telao/telas/NN - Nome.jpg    each screen as a still image
//   telao/Telão Turma 32.pdf     the stills, one page per screen
//   telao/Telão Turma 32.pptx    the stills, one slide per screen
//   telao/musicas/NN - Nome.mp3  the graduates' songs, already cut, in the
//                                order they come down (for the DJ, or a spare)
//   telao/LEIA-ME.txt            instructions for the technician
//   telao/Telao-Turma-32.zip     all of the above, to unzip on the pen drive
//
// The class video plays in the program too, on its own screen, from a file
// kept next to the program on the pen drive (`video` in telao-lista.mjs): it
// is too big to go inside. If the file isn't there, the screen shows its
// slide and the help box says so; the video can also be dragged onto the
// program's window.
//
// The animation is plain CSS, so the program and the videos are the same
// thing: for the videos every animation is paused and set to each frame's
// time, then captured. An entrance plays when a screen shows (ENTRADA
// seconds), then a loop whose every animation divides CICLO seconds, so the
// video can repeat the loop with no visible seam.
//
// Between two screens the program passes through the class's plain
// background (scripts/telao-telas/fundo.webp, the first slide of their deck):
// the screen fades out to it, then the next one fades in over it, so the texts
// seem to vanish and appear while the background stays. Each slide itself is
// shown exactly as made. On a graduate's screen the program
// plays their song (scripts/telao-musicas, see baixar-musicas.mjs), from
// where they chose; leaving the screen fades it out. The songs live inside
// the program too; the PowerPoint, PDF, stills and videos have no sound
// (and show the class video's screen as its slide).
//
// The program has an editor (Shift+E): texts, positions, sizes, colors and
// the screens themselves can be changed right there, and "Salvar" downloads
// the edited program. The stills, PDF, PowerPoint and videos are captured
// from the program itself, so they can be made from an edited one too.
//
// Run again whenever the list below changes (seconds):
//   node scripts/gerar-telao.mjs
// With the videos too (~15 minutes):
//   node scripts/gerar-telao.mjs --videos
// From a program edited and saved in the editor (instead of the list below):
//   node scripts/gerar-telao.mjs --de "caminho/ABRIR O TELÃO.html" [--videos]
// Needs Playwright (like gerar-previas.mjs), ffmpeg, and the Inter Display
// font installed (/usr/share/fonts/opentype/inter).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';
import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'telao');
const COM_VIDEOS = process.argv.includes('--videos');
const DE = process.argv.includes('--de') ? process.argv[process.argv.indexOf('--de') + 1] : null;

/** The screens, in order (scripts/telao-lista.mjs). */
import { FUNDO, PASTA_MUSICAS, TELAS, arquivoDaMusica } from './telao-lista.mjs';

const LARGURA = 1920;
const ALTURA = 1080;
const FPS = 30;
/** Seconds the entrance takes: after this, everything is on screen. */
const ENTRADA = 2.5;
/** Every looping animation's period divides this (seconds). */
const CICLO = 8;
/** How many loops each video holds after the entrance (~1 minute). */
const VOLTAS = 7;
/** When this package was made (São Paulo time), shown in the help and LEIA-ME, so whoever opens it can tell an old copy from the new one. */
const VERSAO = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
}).format(new Date()).replace(',', ' às');

// Everything inside the files: the program has to work on any computer,
// offline, with no font installed.
const base64 = (caminho) => readFileSync(caminho).toString('base64');

// Two computers (one for the screens, one for the sound) talk through the
// site's own Supabase project (Realtime broadcast). Both values are public:
// the anon key already ships in the site's browser bundle (see middleware.ts).
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://zfwifcvvhfanheuxdjxs.supabase.co';
const SUPABASE_CHAVE =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpmd2lmY3Z2aGZhbmhldXhkanhzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg1NTYyOTMsImV4cCI6MjEwNDEzMjI5M30.2BmTyszmmvOqBAD4LCvcsbyqwURKI-9EwW8NAh-23SM';
/** The Supabase client, inside the program like everything else (it opens with no internet; only the link needs it). */
const SUPABASE_JS = readFileSync(createRequire(import.meta.url).resolve('@supabase/supabase-js/dist/umd/supabase.js'), 'utf8')
  .replace(/<\/script/gi, '<\\/script');
/** The code that pairs the two computers: new for each package, so a copy at home never talks to the one at the party. */
const CODIGO = String(1000 + Math.floor(Math.random() * 9000));
const asset = (nome) => `data:image/png;base64,${base64(join(raiz, 'public', 'assets', nome))}`;
const LOGO = asset('logo-32.png');
/** The logo's width / height, read from its PNG header. */
const LOGO_PROPORCAO = (() => {
  const png = readFileSync(join(raiz, 'public', 'assets', 'logo-32.png'));
  return `${png.readUInt32BE(16)} / ${png.readUInt32BE(20)}`;
})();
const PASTA_FONTES = '/usr/share/fonts/opentype/inter';
const FONTES = [
  [400, 'InterDisplay-Regular.otf'],
  [500, 'InterDisplay-Medium.otf'],
  [600, 'InterDisplay-SemiBold.otf'],
  [800, 'InterDisplay-ExtraBold.otf'],
]
  .map(
    ([peso, arquivo]) =>
      `@font-face { font-family: "Telao Inter"; font-weight: ${peso}; font-display: block;
       src: url(data:font/otf;base64,${base64(join(PASTA_FONTES, arquivo))}) format("opentype"); }`,
  )
  .join('\n');

const escapar = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** A fixed "random", so every run draws the same particles. */
function sorteio(semente) {
  let s = semente;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Film dust, like the transition's: tiny white specks, most of them still
 * and faint, some popping in for a frame or two. Periods divide CICLO.
 */
function poeira() {
  const r = sorteio(32);
  const ponto = (classe, estilo) =>
    `<i class="${classe}" style="left:${(r() * 100).toFixed(2)}%; top:${(r() * 100).toFixed(2)}%; ${estilo}"></i>`;
  const paradas = Array.from({ length: 110 }, () => {
    const tamanho = (1 + r() * 2).toFixed(1);
    return ponto('', `width:${tamanho}px; height:${tamanho}px; opacity:${(0.18 + r() * 0.5).toFixed(2)}`);
  });
  const piscando = Array.from({ length: 40 }, () => {
    const tamanho = (1.5 + r() * 3).toFixed(1);
    const periodo = [CICLO / 4, CICLO / 2, CICLO][Math.floor(r() * 3)];
    return ponto('pisca', `width:${tamanho}px; height:${tamanho}px; animation-duration:${periodo}s; animation-delay:${-(r() * periodo).toFixed(2)}s`);
  });
  return [...paradas, ...piscando].join('');
}

/** Film grain: grey noise, drawn once, jumped around a few times a second. */
const GRAO = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="300" height="300" filter="url(#g)"/></svg>`,
)}`;

/** The title, one span per word, so the words come in one after the other. */
const titulo = (t) => t.titulo.split(' ').map((p, i) => `<span class="w" style="--i:${i}">${escapar(p)}</span>`).join(' ');

/** "A e B", the "e" lighter. */
const nomes = (t) => t.nomes.map(escapar).join(' <span class="e">e</span> ');

/** The songs the screens play, inside the file: one <audio> each, by key. */
const chaveDaMusica = ([codigo, inicio]) => `${codigo}-${inicio}`;
const FALTAM_MUSICAS = [];
function musicas() {
  const feitas = new Set();
  return TELAS.filter((t) => t.musica)
    .map((t) => {
      const chave = chaveDaMusica(t.musica);
      if (feitas.has(chave)) return '';
      feitas.add(chave);
      const arquivo = arquivoDaMusica(t.musica);
      if (!existsSync(arquivo)) {
        FALTAM_MUSICAS.push(t.nome);
        return '';
      }
      return `<audio id="m-${chave}" preload="auto" src="data:audio/mpeg;base64,${base64(arquivo)}"></audio>`;
    })
    .join('\n');
}

/**
 * The class video(s): a <video> per file, over the whole window (outside
 * the stage, so the editor never copies it), shown while its screen is.
 * The file sits next to the program, so the src is just its name.
 */
function videos() {
  return [...new Set(TELAS.filter((t) => t.video).map((t) => t.video))]
    .map((arquivo) => `<video data-arquivo="${escapar(arquivo)}" src="${escapar(encodeURI(arquivo))}" preload="auto" playsinline></video>`)
    .join('\n');
}

/** CSS shared by every screen (the program and the capture page). */
const ESTILO = `
${FONTES}
.tela { position: absolute; left: 0; top: 0; width: ${LARGURA}px; height: ${ALTURA}px; overflow: hidden; background: #000;
        font-family: "Telao Inter", "Inter Display", "Inter", Arial, sans-serif; color: #f5f5f7; -webkit-font-smoothing: antialiased; }
.tela * { box-sizing: border-box; }

/* background, like the transition's: charcoal, a soft light in the middle,
   darker edges, film grain, dust, and a faint flicker */
.tela { background: radial-gradient(ellipse 60% 70% at 50% 46%, #1c1c1c 0%, #161616 50%, #101010 100%); }
.tela .grao { position: absolute; inset: -150px; background: url("${GRAO}") 0 0/300px; opacity: .2;
        animation: grao .5s steps(1) infinite; will-change: transform; }
@keyframes grao { 0% { transform: translate3d(0, 0, 0); } 20% { transform: translate3d(-63px, 41px, 0); }
                  40% { transform: translate3d(87px, -29px, 0); } 60% { transform: translate3d(-31px, -97px, 0); }
                  80% { transform: translate3d(52px, 76px, 0); } }
.tela .luz { position: absolute; inset: 0; background: #fff; opacity: 0; animation: luz 1s steps(1) infinite; }
@keyframes luz { 0% { opacity: 0; } 30% { opacity: .018; } 45% { opacity: 0; } 70% { opacity: .01; } 85% { opacity: 0; } }
.tela .vinheta { position: absolute; inset: 0; background: radial-gradient(ellipse 75% 80% at 50% 48%, transparent 55%, rgba(0,0,0,.55) 100%); }
/* the effects never catch the mouse: the editor's clicks go to the pieces */
.tela .grao, .tela .luz, .tela .vinheta, .tela .brilho, .tela .poeira, .tela .feixes { pointer-events: none; }

/* the white light behind the logo, breathing */
.tela .brilho { position: absolute; left: 50%; top: 300px; width: 1000px; height: 1000px; margin: -500px 0 0 -500px;
        animation: acende 1.6s ease-out both; }
.tela .brilho > div { position: absolute; inset: 0; border-radius: 50%;
        background: radial-gradient(circle, rgba(255,255,255,.11), rgba(255,255,255,0) 55%);
        animation: respira ${CICLO / 2}s ease-in-out infinite alternate; will-change: transform, opacity; }
@keyframes acende { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: none; } }
@keyframes respira { from { transform: scale(.94); opacity: .75; } to { transform: scale(1.08); opacity: 1; } }

/* dust */
.tela .poeira { position: absolute; inset: 0; }
.tela .poeira i { position: absolute; border-radius: 50%; background: #fff; }
.tela .poeira i.pisca { opacity: 0; animation-name: pisca; animation-timing-function: steps(1); animation-iteration-count: infinite; }
@keyframes pisca { 0% { opacity: 0; } 6% { opacity: .9; } 9% { opacity: 0; } 51% { opacity: .6; } 53% { opacity: 0; } }

/* content; each piece can be moved and resized in the editor (--dx, --dy, --s) */
.tela .peca { transform: translate(var(--dx, 0px), var(--dy, 0px)) scale(var(--s, 1)); }
.tela .tudo { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
        justify-content: center; text-align: center; padding: 0 140px; }
.tela .logo { margin-bottom: 44px; animation: logoEntra 1.2s cubic-bezier(.2,.75,.2,1) .1s both; }
.tela .logo .img32 { height: 300px; aspect-ratio: ${LOGO_PROPORCAO}; background: url(${LOGO}) center/contain no-repeat;
        filter: grayscale(1) brightness(1.25) contrast(1.15) drop-shadow(0 0 10px rgba(255,255,255,.55)) drop-shadow(0 0 46px rgba(255,255,255,.22));
        animation: flutua ${CICLO / 2}s ease-in-out infinite alternate; will-change: transform; }
.tela.longo .logo .img32 { height: 250px; }
@keyframes logoEntra { from { opacity: 0; transform: scale(.88); } to { opacity: 1; transform: none; } }
@keyframes flutua { from { transform: translate3d(0, 6px, 0); } to { transform: translate3d(0, -10px, 0); } }

.tela h1 { margin: 0; max-width: 1640px; text-wrap: balance; font-size: 136px; font-weight: 800; line-height: 1.04;
        letter-spacing: -.04em; padding-bottom: .08em; }
.tela.longo h1 { font-size: 104px; }
.tela h1 { color: #fff; }
.tela h1 .w { display: inline-block; padding-bottom: .06em; color: inherit;
        text-shadow: 0 0 6px rgba(255,255,255,.45), 0 0 34px rgba(255,255,255,.22);
        animation: palavra .85s cubic-bezier(.2,.75,.2,1) calc(.5s + var(--i) * .11s) both; }
@keyframes palavra { from { opacity: 0; transform: translate3d(0, 46px, 0); } to { opacity: 1; transform: none; } }
.tela .nomes { margin-top: 30px; font-size: 64px; font-weight: 600; color: #e6e6e6; letter-spacing: -.02em;
        text-shadow: 0 0 22px rgba(255,255,255,.18);
        animation: sobeEntra .8s cubic-bezier(.2,.75,.2,1) 1.4s both; }
.tela .nomes .e { font-weight: 400; opacity: .62; padding: 0 .1em; }
/* a text added in the editor */
.tela .livre { font-size: 64px; font-weight: 600; color: #e6e6e6; letter-spacing: -.02em; white-space: pre-wrap;
        text-shadow: 0 0 22px rgba(255,255,255,.18); animation: sobeEntra .8s cubic-bezier(.2,.75,.2,1) 1.4s both; }

/* side by side: the logo on the left, the title beside it */
.tela.lado .tudo { flex-direction: row; gap: 90px; }
.tela.lado .logo { margin: 0; }
.tela.lado .logo .img32 { height: 520px; }
.tela.lado h1 { max-width: 900px; text-align: left; font-size: 168px; line-height: .98; }
.tela.lado .brilho { left: 33%; top: 540px; }
@keyframes sobeEntra { from { opacity: 0; transform: translate3d(0, 24px, 0); } to { opacity: 1; transform: none; } }
@keyframes aparece { from { opacity: 0; } to { opacity: 1; } }

/* dance floor: light beams turning behind the logo, everything to a 120 bpm beat */
.tela .feixes { position: absolute; left: 50%; top: 330px; width: 2600px; height: 2600px; margin: -1300px 0 0 -1300px;
        animation: aparece 1.6s ease-out both; }
.tela .feixes > div { position: absolute; inset: 0; border-radius: 50%;
        background: repeating-conic-gradient(from 0deg, rgba(255,255,255,.09) 0deg 7deg, rgba(255,255,255,0) 12deg 45deg);
        -webkit-mask-image: radial-gradient(circle, #000 8%, transparent 58%);
        animation: gira ${CICLO}s linear infinite; will-change: transform; }
@keyframes gira { from { transform: rotate(0deg); } to { transform: rotate(90deg); } }
.tela.pista .brilho > div { animation: batida .5s ease-out infinite; }
@keyframes batida { 0% { transform: scale(1.12); opacity: 1; } 100% { transform: scale(.94); opacity: .6; } }
.tela.pista .logo .img32 { animation: pulo .5s ease-out infinite; }
/* only the logo on the dance floor, large */
.tela.pista .tudo { padding-bottom: 60px; }
.tela.pista .logo { margin: 0; }
.tela.pista .logo .img32 { height: 620px; }
.tela.pista .feixes, .tela.pista .brilho { top: 510px; }
@keyframes pulo { 0% { transform: scale(1.05); } 35% { transform: scale(1); } 100% { transform: scale(1); } }

/* a slide the class made: the image, full screen; texts added in the editor
   go on top of it. Transparent so the background (#fundo) shows while it fades. */
.tela.imagem { background: transparent; }
.tela.imagem .arte { position: absolute; inset: 0; background: center/cover no-repeat; pointer-events: none; }
`;

/** A slide's image, inside the file like everything else. */
const arte = (arquivo) => `data:image/webp;base64,${base64(join(raiz, 'scripts', 'telao-telas', arquivo))}`;

/** One screen's markup. Each piece (logo, title, names) can be moved in the editor. */
function tela(t) {
  if (t.imagem) {
    const musica = t.musica ? ` data-musica="${chaveDaMusica(t.musica)}"` : '';
    const video = t.video ? ` data-video="${escapar(t.video)}"` : '';
    return `<section class="tela imagem" data-nome="${escapar(t.nome)}" data-momento="${escapar(t.momento ?? '')}"${musica}${video}>
  <div class="arte" style="background-image:url(${arte(t.imagem)})"></div>
  <div class="tudo"></div>
</section>`;
  }
  const longo = !t.lado && (t.titulo ?? '').length > 26;
  return `<section class="tela${longo ? ' longo' : ''}${t.pista ? ' pista' : ''}${t.lado ? ' lado' : ''}" data-nome="${escapar(t.nome)}" data-momento="${escapar(t.momento ?? '')}">
  <div class="grao"></div>
  ${t.pista ? '<div class="feixes"><div></div></div>' : ''}
  <div class="brilho"><div></div></div>
  <div class="poeira">${poeira()}</div>
  <div class="tudo">
    <div class="peca"><div class="logo"><div class="img32"></div></div></div>
    ${t.titulo ? `<div class="peca"><h1 data-texto="titulo">${titulo(t)}</h1></div>` : ''}
    ${t.nomes ? `<div class="peca"><div class="nomes" data-texto="nomes">${nomes(t)}</div></div>` : ''}
  </div>
  <div class="luz"></div>
  <div class="vinheta"></div>
</section>`;
}

/**
 * The editor, inside the program (Shift+E). Everything it builds is made by
 * script, so the saved file holds no trace of it: just the screens as they
 * were left.
 */
const EDITOR_CSS = `
  body.editando { cursor: default; user-select: auto; }
  body.editando #palco .tela, body.editando #palco .tela * { animation: none !important; transition: none !important; }
  body.editando #palco .peca { cursor: move; outline: 2px dashed transparent; outline-offset: 10px; }
  body.editando #palco .peca:hover { outline-color: rgba(255,255,255,.35); }
  body.editando #palco .peca.selecionada { outline-color: #ffd84a; }
  body.editando #palco [contenteditable] { cursor: text; outline: 2px solid #ffd84a; outline-offset: 6px; }
  #editor { position: fixed; left: 0; right: 0; top: 0; z-index: 5; display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
            padding: 8px 10px; background: #1b1b1d; border-bottom: 1px solid #3a3a3c; font: 14px Arial, sans-serif; color: #eee; }
  #editor button, #editor input, #editor select { font: inherit; color: #eee; background: #2c2c2e; border: 1px solid #48484a;
            border-radius: 7px; padding: 6px 10px; cursor: pointer; }
  #editor button:hover { background: #3a3a3c; }
  #editor button.forte { background: #ffd84a; color: #000; border-color: #ffd84a; font-weight: bold; }
  #editor input[type=text] { width: 190px; cursor: text; }
  #editor input[type=color] { padding: 2px; width: 40px; height: 32px; }
  #editor .sep { width: 1px; height: 26px; background: #48484a; margin: 0 4px; }
  #editor .dica { flex-basis: 100%; color: #a1a1a6; font-size: 12px; }
`;

const EDITOR_JS = `
let editando = false;
let selecionada = null;
const historico = [];
const editor = { barra: null };

function fotografar() {
  historico.push({ html: palco.innerHTML, atual: atual });
  if (historico.length > 60) historico.shift();
}
function desfazer() {
  const antes = historico.pop();
  if (!antes) return;
  palco.innerHTML = antes.html;
  atualizarTelas();
  selecionar(null);
  atual = -1;
  mostrar(Math.min(antes.atual, telas.length - 1));
}

function selecionar(peca) {
  if (selecionada) selecionada.classList.remove('selecionada');
  selecionada = peca;
  if (peca) peca.classList.add('selecionada');
  const cor = editor.barra && editor.barra.querySelector('#e-cor');
  if (cor && peca) cor.value = corDe(peca);
}
function corDe(peca) {
  const alvo = peca.querySelector('[data-texto]');
  if (!alvo) return '#ffffff';
  const m = getComputedStyle(alvo).color.match(/\\d+/g);
  return '#' + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}
function valor(peca, nome, padrao) {
  const v = parseFloat(peca.style.getPropertyValue(nome));
  return isNaN(v) ? padrao : v;
}
function mover(peca, dx, dy) {
  peca.style.setProperty('--dx', Math.round(valor(peca, '--dx', 0) + dx) + 'px');
  peca.style.setProperty('--dy', Math.round(valor(peca, '--dy', 0) + dy) + 'px');
}
function escalar(peca, fator) {
  const s = Math.max(0.2, Math.min(5, valor(peca, '--s', 1) * fator));
  peca.style.setProperty('--s', s.toFixed(3));
}

/** Rebuilds a text's animated pieces from what was typed. */
function remontarTexto(el) {
  const texto = el.innerText.replace(/\\s+/g, ' ').trim();
  el.removeAttribute('contenteditable');
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  if (el.tagName === 'H1') {
    el.innerHTML = texto.split(' ').map((p, i) => '<span class="w" style="--i:' + i + '">' + esc(p) + '</span>').join(' ');
  } else if (el.classList.contains('nomes')) {
    el.innerHTML = esc(texto).split(' e ').join(' <span class="e">e</span> ');
  } else {
    el.textContent = texto;
  }
  if (!texto) el.closest('.peca').remove();
}
function editarTexto(el) {
  fotografar();
  el.textContent = el.innerText.replace(/\\s+/g, ' ').trim();
  el.setAttribute('contenteditable', 'true');
  el.focus();
  const faixa = document.createRange();
  faixa.selectNodeContents(el);
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(faixa);
  el.addEventListener('blur', () => remontarTexto(el), { once: true });
}
const digitando = () => !!document.querySelector('#palco [contenteditable]') || ['INPUT', 'SELECT'].includes((document.activeElement || {}).tagName);

function novoTexto() {
  const tudo = telas[atual].querySelector('.tudo');
  fotografar();
  const peca = document.createElement('div');
  peca.className = 'peca';
  peca.innerHTML = '<div class="livre" data-texto="livre">Novo texto</div>';
  tudo.appendChild(peca);
  selecionar(peca);
  editarTexto(peca.firstChild);
}
function duplicarTela() {
  fotografar();
  const copia = telas[atual].cloneNode(true);
  copia.classList.remove('ativa', 'visivel', 'sem-fade');
  copia.dataset.nome = (copia.dataset.nome || 'Tela') + ' (cópia)';
  telas[atual].after(copia);
  atualizarTelas();
  mostrar(atual + 1);
}
function apagarTela() {
  if (telas.length < 2 || !confirm('Apagar a tela "' + telas[atual].dataset.nome + '"?')) return;
  fotografar();
  const n = atual;
  telas[n].remove();
  atualizarTelas();
  atual = -1;
  mostrar(Math.min(n, telas.length - 1));
}
function moverTela(delta) {
  const destino = atual + delta;
  if (destino < 0 || destino >= telas.length) return;
  fotografar();
  if (delta < 0) telas[destino].before(telas[atual]);
  else telas[destino].after(telas[atual]);
  atualizarTelas();
  atual = destino;
  barraAtualizar();
}

function barraAtualizar() {
  if (!editor.barra) return;
  editor.barra.querySelector('#e-num').textContent = (atual + 1) + ' de ' + telas.length;
  editor.barra.querySelector('#e-nome').value = telas[atual].dataset.nome || '';
  editor.barra.querySelector('#e-layout').value = telas[atual].classList.contains('lado') ? 'lado' : 'centro';
}

function salvar() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const copia = document.documentElement.cloneNode(true);
  copia.querySelector('#editor') && copia.querySelector('#editor').remove();
  copia.querySelector('body').classList.remove('editando', 'preto');
  copia.querySelectorAll('#palco .tela').forEach((t) => t.classList.remove('ativa', 'visivel', 'sem-fade', 'tem-video', 'video-acabou'));
  copia.querySelectorAll('.selecionada').forEach((p) => p.classList.remove('selecionada'));
  copia.querySelectorAll('[contenteditable]').forEach((p) => p.removeAttribute('contenteditable'));
  copia.querySelectorAll('#musicas audio').forEach((a) => a.removeAttribute('style'));
  // A video dragged in only lives this session: the saved file looks for its file again.
  copia.querySelectorAll('#videos video').forEach((v) => {
    v.className = '';
    v.setAttribute('src', encodeURI(v.dataset.arquivo));
  });
  const aviso = copia.querySelector('#aviso-video');
  if (aviso) { aviso.removeAttribute('style'); aviso.textContent = ''; }
  const avisoSom = copia.querySelector('#aviso-som');
  if (avisoSom) { avisoSom.removeAttribute('style'); avisoSom.textContent = ''; }
  ['#aviso-ligacao', '#ligacao', '#c-ligacao', '#c-modos'].forEach((q) => {
    const el = copia.querySelector(q);
    if (el) { el.removeAttribute('style'); el.className = ''; el.textContent = ''; }
  });
  copia.querySelector('body').classList.remove('modo-som', 'config-aberta');
  copia.querySelector('#palco').removeAttribute('style');
  copia.querySelector('#ajuda').removeAttribute('style');
  if (copia.querySelector('#config')) copia.querySelector('#config').removeAttribute('style');
  copia.querySelector('title').textContent = 'Telão · Turma 32';
  const html = '<!doctype html>\\n' + copia.outerHTML;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  a.download = 'ABRIR O TELÃO.html';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function montarBarra() {
  const b = document.createElement('div');
  b.id = 'editor';
  b.innerHTML =
    '<button id="e-ant" title="Tela anterior">◀</button><span id="e-num"></span><button id="e-prox" title="Próxima tela">▶</button>' +
    '<input id="e-nome" type="text" title="Nome da tela (só aparece na lista do técnico)">' +
    '<span class="sep"></span>' +
    '<button id="e-texto">+ Texto</button>' +
    '<label title="Cor do texto selecionado">Cor <input id="e-cor" type="color" value="#ffffff"></label>' +
    '<button id="e-menos" title="Diminuir (−)">A−</button><button id="e-mais" title="Aumentar (+)">A+</button>' +
    '<button id="e-centro" title="Volta a peça selecionada para o lugar e tamanho originais">Posição original</button>' +
    '<button id="e-apagar" title="Apaga a peça selecionada (Delete)">Apagar peça</button>' +
    '<select id="e-layout" title="Arrumação da tela"><option value="centro">Logo em cima</option><option value="lado">Logo ao lado</option></select>' +
    '<span class="sep"></span>' +
    '<button id="e-dup">Duplicar tela</button><button id="e-del">Apagar tela</button>' +
    '<button id="e-esq" title="Mover a tela para antes">◀ Mover</button><button id="e-dir" title="Mover a tela para depois">Mover ▶</button>' +
    '<span class="sep"></span>' +
    '<button id="e-desfazer" title="Ctrl+Z">Desfazer</button>' +
    '<button id="e-salvar" class="forte">Salvar</button><button id="e-sair">Sair da edição (Shift+E)</button>' +
    '<div class="dica">Clique numa peça para selecionar · arraste para mover · rodinha do mouse ou + / − para o tamanho · setas para ajustar (Shift = mais) · ' +
    'dois cliques num texto para escrever · Salvar baixa o novo "ABRIR O TELÃO.html": troque o do pendrive por ele.</div>';
  document.body.appendChild(b);
  const ao = (id, f) => b.querySelector(id).addEventListener('click', (e) => { e.stopPropagation(); f(); });
  ao('#e-ant', () => mostrar(atual - 1));
  ao('#e-prox', () => mostrar(atual + 1));
  ao('#e-texto', novoTexto);
  ao('#e-menos', () => { if (selecionada) { fotografar(); escalar(selecionada, 1 / 1.08); } });
  ao('#e-mais', () => { if (selecionada) { fotografar(); escalar(selecionada, 1.08); } });
  ao('#e-centro', () => { if (selecionada) { fotografar(); ['--dx', '--dy', '--s'].forEach((v) => selecionada.style.removeProperty(v)); } });
  ao('#e-apagar', () => { if (selecionada) { fotografar(); selecionada.remove(); selecionar(null); } });
  ao('#e-dup', duplicarTela);
  ao('#e-del', apagarTela);
  ao('#e-esq', () => moverTela(-1));
  ao('#e-dir', () => moverTela(1));
  ao('#e-desfazer', desfazer);
  ao('#e-salvar', salvar);
  ao('#e-sair', alternarEdicao);
  b.addEventListener('click', (e) => e.stopPropagation());
  b.addEventListener('mousedown', (e) => e.stopPropagation());
  b.querySelector('#e-nome').addEventListener('change', (e) => { fotografar(); telas[atual].dataset.nome = e.target.value; });
  b.querySelector('#e-cor').addEventListener('input', (e) => {
    const alvo = selecionada && selecionada.querySelector('[data-texto]');
    if (alvo) alvo.style.color = e.target.value;
  });
  b.querySelector('#e-cor').addEventListener('change', () => fotografar());
  b.querySelector('#e-layout').addEventListener('change', (e) => {
    fotografar();
    telas[atual].classList.toggle('lado', e.target.value === 'lado');
    telas[atual].classList.remove('longo');
  });
  editor.barra = b;
}

function alternarEdicao() {
  editando = !editando;
  document.body.classList.toggle('editando', editando);
  ajuda.style.display = 'none';
  if (editando) {
    if (document.fullscreenElement) document.exitFullscreen();
    if (!editor.barra) montarBarra();
    editor.barra.style.display = 'flex';
    barraAtualizar();
    trocarMusica();
  } else {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    selecionar(null);
    if (editor.barra) editor.barra.style.display = 'none';
    comecou = true;
    // Start the screen over, so its entrance plays as it will on the night.
    const n = atual;
    atual = -1;
    mostrar(n);
  }
  encaixar();
}

// Dragging.
let arrasto = null;
palco.addEventListener('mousedown', (e) => {
  if (!editando || e.button !== 0) return;
  if (e.target.closest('[contenteditable]')) return;
  const peca = e.target.closest('.peca');
  selecionar(peca);
  if (!peca) return;
  e.preventDefault();
  fotografar();
  arrasto = { peca: peca, x: e.clientX, y: e.clientY };
});
addEventListener('mousemove', (e) => {
  if (!arrasto) return;
  const k = escala();
  mover(arrasto.peca, (e.clientX - arrasto.x) / k, (e.clientY - arrasto.y) / k);
  arrasto.x = e.clientX;
  arrasto.y = e.clientY;
});
addEventListener('mouseup', () => { arrasto = null; });
palco.addEventListener('dblclick', (e) => {
  if (!editando) return;
  const texto = e.target.closest('[data-texto]');
  if (texto) editarTexto(texto);
});
addEventListener('wheel', (e) => {
  if (!editando || !selecionada) return;
  e.preventDefault();
  fotografar();
  escalar(selecionada, e.deltaY < 0 ? 1.05 : 1 / 1.05);
}, { passive: false });

/** Keys while editing; true when the key was used. */
function teclaDaEdicao(e) {
  const k = e.key;
  if (digitando()) {
    if (k === 'Escape' || (k === 'Enter' && !e.shiftKey)) { e.preventDefault(); document.activeElement.blur(); }
    return true;
  }
  if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { e.preventDefault(); desfazer(); return true; }
  if ((e.ctrlKey || e.metaKey) && (k === 's' || k === 'S')) { e.preventDefault(); salvar(); return true; }
  if (k === 'E' && e.shiftKey) { e.preventDefault(); alternarEdicao(); return true; }
  if (k === 'PageDown') { e.preventDefault(); mostrar(atual + 1); return true; }
  if (k === 'PageUp') { e.preventDefault(); mostrar(atual - 1); return true; }
  if (!selecionada) return true;
  const passo = e.shiftKey ? 20 : 4;
  const setas = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
  if (setas[k]) { e.preventDefault(); fotografar(); mover(selecionada, setas[k][0], setas[k][1]); }
  else if (k === '+' || k === '=') { fotografar(); escalar(selecionada, 1.05); }
  else if (k === '-' || k === '_') { fotografar(); escalar(selecionada, 1 / 1.05); }
  else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); fotografar(); selecionada.remove(); selecionar(null); }
  else if (k === 'Enter') { const t = selecionada.querySelector('[data-texto]'); if (t) { e.preventDefault(); editarTexto(t); } }
  return true;
}
`;

/** The pen drive's program: plain HTML, so any computer with a browser runs it. */
function programa() {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Telão · Turma 32</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; cursor: none; user-select: none; }
  /* The screens are drawn at 1920×1080 and scaled to whatever screen this is. */
  #palco { position: fixed; left: 50%; top: 50%; width: ${LARGURA}px; height: ${ALTURA}px; transform-origin: 0 0; }
  #palco .tela { display: none; }
  #palco .tela.ativa { display: block; }
  #fundo { position: absolute; inset: 0; background: #000 center/cover no-repeat; }
  #videos video { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #000; display: none; z-index: 1; }
  #videos video.ativo:not(.falta):not(.acabou) { display: block; }
  /* when the video is there, its screen's slide stays hidden (only the
     background under the fading video), so the slide before it doesn't come
     back for a moment; without the video the slide shows as usual */
  body:not(.editando) #palco .tela.tem-video .arte { visibility: hidden; }
  /* and once the video has ended, the slide (the 32) comes back */
  body:not(.editando) #palco .tela.tem-video.video-acabou .arte { visibility: visible; }
  body.preto #videos, body.editando #videos { display: none; }
  #aviso-video, #aviso-som { display: none; margin: 18px 0 0; color: #ff8a80; }
  body.preto #palco { visibility: hidden; }
  ${ESTILO}
  #ajuda { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.82);
           color: #f5f5f7; font: 22px/1.5 Arial, sans-serif; cursor: pointer; z-index: 2; }
  #ajuda div { max-width: 820px; padding: 40px 48px; border: 1px solid #3a3a3c; border-radius: 22px; background: #111113; }
  #ajuda h2 { margin: 0 0 12px; font-size: 34px; color: #fff; }
  #ajuda b { color: #fff; }
  #ajuda p.comecar { margin: 22px 0 0; font-size: 26px; font-weight: bold; }
  #ajuda button, #config button, #config select { font: 20px Arial, sans-serif; color: #fff; background: #2c2c2e; border: 1px solid #48484a;
           border-radius: 10px; padding: 8px 16px; cursor: pointer; }
  #ajuda button:hover, #config button:hover { background: #3a3a3c; }
  #config { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(0,0,0,.88);
            color: #f5f5f7; font: 20px/1.45 Arial, sans-serif; cursor: default; z-index: 3; }
  #config > div { width: 760px; max-width: 94vw; max-height: 92vh; overflow: auto; box-sizing: border-box; padding: 34px 40px; border: 1px solid #3a3a3c; border-radius: 22px; background: #111113; }
  #config h2 { margin: 0 0 6px; font-size: 30px; color: #fff; }
  #config h3 { margin: 22px 0 8px; font-size: 22px; color: #fff; }
  #config p { margin: 6px 0; color: #c7c7cc; }
  #config .opcoes { display: flex; flex-direction: column; gap: 8px; }
  #config .opcoes button { text-align: left; }
  #config .opcoes button.escolhido { border-color: #0a84ff; background: #0a2a4a; }
  #config select { width: 100%; padding: 10px 12px; }
  #config .linha { display: flex; gap: 10px; margin-top: 10px; flex-wrap: wrap; }
  #config .fechar { margin-top: 26px; text-align: right; }
  #config input { font: 22px Arial, sans-serif; color: #fff; background: #2c2c2e; border: 1px solid #48484a; border-radius: 10px; padding: 8px 12px; width: 140px; letter-spacing: 3px; }
  #c-ligacao, #aviso-ligacao { color: #ffd84a; }
  #c-ligacao.ok, #aviso-ligacao.ok { color: #7ee787; }
  #aviso-ligacao { display: none; margin: 18px 0 0; }
  /* the sound computer shows, in a corner, what it is following (nobody sees that screen) */
  #ligacao { display: none; position: fixed; left: 18px; bottom: 18px; z-index: 3; max-width: 70vw; padding: 12px 18px; border-radius: 14px;
             background: rgba(17,17,19,.92); border: 1px solid #3a3a3c; color: #ffd84a; font: 20px/1.4 Arial, sans-serif; }
  #ligacao.ok { color: #7ee787; }
  body.modo-som #ligacao { display: block; }
  body.modo-som.config-aberta #ligacao { display: none; }
  body.modo-som { cursor: default; }
  ${EDITOR_CSS}
</style></head><body>
<div id="palco">
<div id="fundo" style="background-image: url(${arte(FUNDO)})"></div>
${TELAS.map(tela).join('\n')}
</div>
<div id="musicas">
${musicas()}
</div>
<div id="videos">
${videos()}
</div>
<div id="config"><div>
  <h2>Monitor, som e dois computadores</h2>
  <p>O que escolher aqui fica guardado neste computador.</p>
  <h3>Em qual monitor o telão passa</h3>
  <div class="opcoes" id="c-monitores"></div>
  <h3>Por onde sai o som (músicas e vídeo)</h3>
  <select id="c-som"></select>
  <div class="linha">
    <button id="c-testar">▶ Testar o som</button>
    <button id="c-nomes" style="display:none">Mostrar os nomes dos aparelhos</button>
  </div>
  <p id="c-som-aviso"></p>
  <h3>Dois computadores (a tela num, o som no outro)</h3>
  <p>Se a casa usa um computador para o telão e outro para o som: abra este mesmo arquivo nos dois, escolha aqui o papel de cada um e deixe os dois com o mesmo código. Os dois precisam de internet.</p>
  <div class="opcoes" id="c-modos"></div>
  <div class="linha" style="align-items:center"><span>Código da ligação:</span> <input id="c-codigo" maxlength="8" inputmode="numeric" autocomplete="off"></div>
  <p id="c-ligacao"></p>
  <div class="fechar"><button id="c-fechar">Fechar (Esc)</button></div>
</div></div>
<div id="ligacao"></div>
<div id="ajuda"><div>
  <h2>Telão · Turma 32 <small style="font-size:18px;font-weight:normal;color:#8e8e93">versão de ${VERSAO}</small></h2>
  São <span id="quantas"></span> telas, na ordem em que entram.<br>
  <b>Próxima tela:</b> clique, espaço, seta → ou o passador de slides<br>
  <b>Voltar:</b> seta ← <br>
  <b>Música:</b> toca sozinha na tela de cada formando. Na tela de um formando, o primeiro → abaixa a música até ficar bem baixinha e o texto some (fica só o fundo); o segundo → passa para a próxima, que toca a dela<br>
  <b>Vídeo:</b> toca sozinho, com som, na tela dele<br>
  <b>Tela preta:</b> tecla B (aperte de novo para voltar) · <b>Música alta de novo:</b> tecla M<br>
  <b>Primeira tela:</b> tecla Home<br>
  <b>Ver esta ajuda:</b> tecla H · <b>Sair da tela cheia:</b> Esc<br>
  <b>Escolher o monitor e a saída de som:</b> tecla C<br>
  <b>Dois computadores (o telão num, o som no outro):</b> tecla C<br>
  <b>Editar as telas:</b> Shift + E
  <p id="aviso-video"></p>
  <p id="aviso-som"></p>
  <p id="aviso-ligacao"></p>
  <p style="margin:18px 0 0"><button id="abrir-config">Escolher monitor, som e dois computadores</button></p>
  <p class="comecar">Clique em qualquer lugar para começar em tela cheia.</p>
</div></div>
<script>${SUPABASE_JS}</script>
<script>
const palco = document.getElementById('palco');
let telas = [];
function atualizarTelas() {
  telas = [...palco.querySelectorAll('.tela')];
  document.getElementById('quantas').textContent = telas.length;
}
atualizarTelas();
const ajuda = document.getElementById('ajuda');
let atual = -1;
let digitado = '';

/** Height of the editor's bar, when it shows: the screen fits below it. */
function alturaDaBarra() {
  const barra = document.getElementById('editor');
  return document.body.classList.contains('editando') && barra ? barra.offsetHeight : 0;
}
function escala() {
  return Math.min(innerWidth / ${LARGURA}, (innerHeight - alturaDaBarra()) / ${ALTURA});
}
function encaixar() {
  const barra = alturaDaBarra();
  palco.style.top = barra ? barra + (innerHeight - barra) / 2 + 'px' : '';
  palco.style.transform = 'scale(' + escala() + ') translate(-50%, -50%)';
}
addEventListener('resize', encaixar);
encaixar();

/**
 * Next (click, arrow, space, the clicker). On a graduate's screen whose song
 * is playing loud, the first "next" only fades the song down to very low
 * (it keeps playing, under the presenter's voice) and fades the screen out
 * to the plain background (esmaecer); the next one goes on, the low song fades out and the new screen plays its own.
 */
let abaixouEm = 0;
function avancar() {
  if (tocando && !tocando.paused && abaixada !== telas[atual]) {
    abaixada = telas[atual];
    abaixouEm = Date.now();
    rampa(tocando, BAIXO);
    esmaecer(telas[atual], 0, APAGA);
    return;
  }
  // A "next" right after the song went down is the same press arriving
  // twice (a key held down, a clicker or keyboard that sends it double):
  // ignored, so the low part isn't skipped. A real second press comes later.
  if (abaixada === telas[atual] && Date.now() - abaixouEm < 700) return;
  mostrar(atual + 1);
}

// The songs: each graduate's screen plays theirs (an <audio> in #musicas,
// named by the screen's data-musica) from the start; leaving it fades the
// song out. "Next" first turns a playing song down to very low (see
// avancar), so the presenter can talk over it until the next screen, whose
// song plays as usual; M turns it down too, and back up if pressed again.
// Editing keeps everything quiet.
/** The screen whose song is playing low (only that one: the next plays loud). */
let abaixada = null;
/** The volume of a song turned down: very low, still heard under a voice. */
const BAIXO = 0.12;
/** Music waits for the first click (browsers only play sound after one). */
let comecou = false;
let tocando = null;
/** Seconds a song takes to fade out when it's stopped or its screen is left. */
const SUMIR = 4;
function audioDe(tela) {
  const chave = tela && tela.dataset.musica;
  return chave ? document.getElementById('m-' + chave) : null;
}
/** Takes a playing song's volume to alvo over SUMIR seconds; at 0 it stops. */
function rampa(a, alvo) {
  clearInterval(a.sumindo);
  if (a.paused) return;
  const comeco = Date.now();
  const volume = a.volume;
  a.sumindo = setInterval(() => {
    const f = Math.min(1, (Date.now() - comeco) / (SUMIR * 1000));
    a.volume = volume + (alvo - volume) * f;
    if (f === 1) {
      clearInterval(a.sumindo);
      if (alvo === 0) {
        a.pause();
        a.currentTime = 0;
      }
    }
  }, 40);
}
const sumir = (a) => rampa(a, 0);
function tocar(a) {
  clearInterval(a.sumindo);
  a.volume = 1;
  a.currentTime = 0;
  const p = a.play();
  if (p) p.catch(() => {});
}
/** The music for the screen now showing (a duplicated screen keeps it going). */
function trocarMusica() {
  const nova = editando || !comecou ? null : audioDe(telas[atual]);
  if (tocando && tocando !== nova) sumir(tocando);
  if (nova && nova !== tocando) tocar(nova);
  tocando = nova;
  trocarVideo();
}

// The class video: its screen plays it from the start, with sound, over the
// whole window; when it ends it fades out to the background and the screen's
// slide (the 32) fades in, and stays; leaving the screen
// stops it. If the file isn't next to the program, the screen shows its
// slide and the help box says so; dragging the video onto the window works too.
// The passage between screens, in ms (see passar below).
const SAIDA = 350, PAUSA = 80, ENTRA = 400;
// On a graduate's screen, the press that turns the song down also fades the
// screen out to the background, over this many ms, so the presenter reads the
// next name over the plain background; the next press brings the next screen
// straight in.
const APAGA = 1500;
let passando = null;
const listaDeVideos = [...document.querySelectorAll('#videos video')];
function videoDe(tela) {
  const arquivo = tela && tela.dataset.video;
  return arquivo ? listaDeVideos.find((v) => v.dataset.arquivo === arquivo) || null : null;
}
// Like the screens, it fades out to the background and fades in after it
// (it starts playing once it begins to appear).
let esperaVideo = null;
function trocarVideo() {
  const novo = editando ? null : videoDe(telas[atual]);
  if (passando && passando !== novo) {
    const v = passando;
    clearTimeout(esperaVideo);
    const visto = +getComputedStyle(v).opacity;
    v.getAnimations().forEach((a) => a.cancel());
    if (editando || !v.classList.contains('ativo') || v.classList.contains('acabou')) { v.pause(); v.classList.remove('ativo', 'acabou'); }
    else {
      const a = v.animate([{ opacity: visto }, { opacity: 0 }], { duration: SAIDA, easing: 'ease-in-out', fill: 'forwards' });
      a.onfinish = () => { if (v !== passando) { v.pause(); v.classList.remove('ativo'); } a.cancel(); };
    }
  }
  if (novo && novo !== passando) {
    novo.getAnimations().forEach((a) => a.cancel());
    novo.pause();
    novo.currentTime = 0;
    novo.classList.remove('acabou');
    telas.forEach((t) => t.classList.remove('video-acabou'));
    novo.classList.add('ativo');
    const espera = passando || telas.some((t) => t !== telas[atual] && t.classList.contains('ativa')) ? SAIDA + PAUSA : 0;
    novo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ENTRA, delay: espera, easing: 'ease-in-out', fill: 'backwards' });
    passando = novo;
    clearTimeout(esperaVideo);
    esperaVideo = setTimeout(() => { esperaVideo = null; trocarVideo(); }, espera);
    return;
  }
  passando = novo;
  if (novo) {
    novo.muted = semSom() || abaixada === telas[atual];
    if (comecou && !esperaVideo && novo.paused && !novo.ended) {
      const p = novo.play();
      if (p) p.catch(() => {});
    }
  }
}
function avisarVideo() {
  const faltam = listaDeVideos.filter((v) => v.classList.contains('falta'));
  const aviso = document.getElementById('aviso-video');
  aviso.style.display = faltam.length ? 'block' : 'none';
  aviso.textContent = faltam.map((v) => {
    const n = telas.findIndex((t) => t.dataset.video === v.dataset.arquivo) + 1;
    return '⚠ Não achei o vídeo da tela ' + n + ': coloque o arquivo "' + v.dataset.arquivo +
      '" na mesma pasta deste programa (ou arraste o vídeo para esta janela).';
  }).join(' ');
}
function marcarVideo(v) {
  const ok = !v.classList.contains('falta') && v.readyState >= 2;
  telas.filter((t) => t.dataset.video === v.dataset.arquivo).forEach((t) => t.classList.toggle('tem-video', ok));
}
// The end of the video: it fades out to the background, then the screen's
// slide (the 32) fades in and stays.
function acabouVideo(v) {
  if (v !== passando || editando) return;
  const tela = telas[atual];
  const a = v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SAIDA, easing: 'ease-in-out', fill: 'forwards' });
  a.onfinish = () => {
    if (v !== passando) return;
    v.classList.add('acabou');
    a.cancel();
    tela.classList.add('video-acabou');
    const arte = tela.querySelector('.arte');
    if (arte) arte.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ENTRA, delay: PAUSA, easing: 'ease-in-out', fill: 'backwards' });
  };
}
listaDeVideos.forEach((v) => {
  v.addEventListener('ended', () => acabouVideo(v));
  v.addEventListener('error', () => { v.classList.add('falta'); marcarVideo(v); avisarVideo(); });
  v.addEventListener('loadeddata', () => { v.classList.remove('falta'); marcarVideo(v); avisarVideo(); });
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  const arquivo = [...e.dataTransfer.files].find((f) => f.type.startsWith('video/'));
  const v = videoDe(telas[atual]) || listaDeVideos[0];
  if (!arquivo || !v) return;
  v.src = URL.createObjectURL(arquivo);
  if (v === passando) { v.currentTime = 0; trocarVideo(); }
});

// The way from one screen to the next: the old one fades out to the plain
// background (SAIDA ms), the background stays a moment (PAUSA ms), then the new
// one fades in (ENTRA ms; the times are set up top). A key pressed mid-way starts again from what is on
// screen now. In the editor (and before the first screen) it is a cut.
let passagem = [];
function passar(antes, depois) {
  // how visible each screen is right now, before stopping what is running
  const agora = new Map();
  [antes, depois, ...passagem.map((a) => a.effect.target)].forEach((t) => {
    if (t && t.classList.contains('ativa')) agora.set(t, +getComputedStyle(t).opacity);
  });
  const meio = passagem.map((a) => a.effect.target);
  passagem.forEach((a) => a.cancel());
  passagem = [];
  // whatever is still half visible from an earlier passage leaves with antes
  const saem = [...new Set([antes, ...meio])].filter((t) => t && t !== depois && t.classList.contains('ativa'));
  if (editando || !saem.length) {
    saem.forEach((t) => t.classList.remove('ativa'));
    depois.classList.add('ativa');
    return;
  }
  // what leaves is already gone (the song's press faded it out): the new
  // screen comes in at once over the background
  const espera = saem.some((t) => agora.get(t) > 0.02) ? SAIDA + PAUSA : 0;
  saem.forEach((t) => {
    const a = t.animate([{ opacity: agora.get(t) }, { opacity: 0 }], { duration: SAIDA, easing: 'ease-in-out', fill: 'forwards' });
    a.onfinish = () => { t.classList.remove('ativa'); a.cancel(); };
    passagem.push(a);
  });
  const ja = agora.get(depois) || 0;
  depois.classList.add('ativa');
  const b = depois.animate([{ opacity: ja }, { opacity: 1 }], { duration: ENTRA, delay: espera, easing: 'ease-in-out', fill: 'backwards' });
  b.onfinish = () => { passagem = passagem.filter((x) => x !== b); };
  passagem.push(b);
}

/** Fades the screen on show to opacity alvo (0: only the background), staying on it. */
function esmaecer(tela, alvo, ms) {
  if (!tela || editando) return;
  const de = +getComputedStyle(tela).opacity;
  passagem = passagem.filter((a) => (a.effect.target === tela ? (a.cancel(), false) : true));
  passagem.push(tela.animate([{ opacity: de }, { opacity: alvo }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' }));
}

function mostrar(n) {
  n = Math.max(0, Math.min(telas.length - 1, n));
  document.body.classList.remove('preto');
  if (n === atual) return;
  const antes = telas[atual];
  atual = n;
  const tela = telas[n];
  passar(antes, tela);
  abaixada = null;
  document.title = (n + 1) + '/' + telas.length + ' · ' + (tela.dataset.nome || '') + ' · Telão Turma 32';
  trocarMusica();
  if (editando) { selecionar(null); barraAtualizar(); }
}

// Monitor and sound output (C, or the button in the help): which screen the
// program goes full screen on (Chrome/Edge: Window Management API) and which
// sound device plays the songs and the video (setSinkId). Both are kept in
// this computer's browser, so the next time it opens it goes the same way.
const config = document.getElementById('config');
const guardado = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
function guardar(k, v) {
  try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {}
}
const configAberta = () => config.style.display === 'flex';
const idDoMonitor = (m) => (m.label || '') + '|' + m.left + '|' + m.top;
const nomeDoMonitor = (m, i) => (m.label || 'Monitor ' + (i + 1)) + ' · ' + m.width + '×' + m.height + (m.isPrimary ? ' · principal' : '');

async function permissaoDeMonitores() {
  for (const name of ['window-management', 'window-placement']) {
    try { return (await navigator.permissions.query({ name })).state; } catch (e) {}
  }
  return 'prompt';
}
/** The monitor chosen before, if the browser still lets the program see the monitors without asking. */
async function monitorGuardado() {
  const id = guardado('telao-monitor');
  if (!id || !('getScreenDetails' in window) || (await permissaoDeMonitores()) !== 'granted') return null;
  try {
    const telasDoPc = (await getScreenDetails()).screens;
    return telasDoPc.find((m) => idDoMonitor(m) === id) || telasDoPc.find((m) => m.label && m.label === id.split('|')[0]) || null;
  } catch (e) { return null; }
}
async function listarMonitores() {
  const lista = document.getElementById('c-monitores');
  const texto = (t) => { const p = document.createElement('p'); p.textContent = t; lista.append(p); };
  lista.textContent = '';
  if (!('getScreenDetails' in window)) {
    texto('Este navegador não deixa escolher daqui (use o Chrome ou o Edge para isso). Outro jeito: arraste esta janela para o monitor do telão (ou Windows + Shift + seta) e aperte F para a tela cheia.');
    return;
  }
  let detalhes;
  try { detalhes = await getScreenDetails(); } catch (e) {
    texto('O navegador não deixou ver os monitores. Clique no cadeado ao lado do endereço, permita "Gerenciamento de janelas" e abra esta janela de novo (tecla C).');
    return;
  }
  const escolhido = guardado('telao-monitor');
  detalhes.screens.forEach((m, i) => {
    const b = document.createElement('button');
    b.textContent = nomeDoMonitor(m, i) + (m === detalhes.currentScreen ? ' · onde esta janela está' : '');
    if (idDoMonitor(m) === escolhido) b.classList.add('escolhido');
    b.onclick = async () => {
      guardar('telao-monitor', idDoMonitor(m));
      fecharConfig();
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      document.documentElement.requestFullscreen({ screen: m }).catch(() => {});
      comecar(true);
    };
    lista.append(b);
  });
  if (detalhes.screens.length < 2) texto('Só um monitor ligado agora. Ligue o telão (cabo HDMI) e abra esta janela de novo.');
}

const midias = () => [...document.querySelectorAll('#musicas audio, #videos video'), bipe];
const podeEscolherSom = !!(navigator.mediaDevices && navigator.mediaDevices.enumerateDevices && HTMLMediaElement.prototype.setSinkId);
/** A short beep, made here, to try the sound output. */
const bipe = new Audio((() => {
  const taxa = 44100, n = Math.floor(taxa * 0.7), dados = new DataView(new ArrayBuffer(44 + n * 2));
  const txt = (o, t) => [...t].forEach((c, i) => dados.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); dados.setUint32(4, 36 + n * 2, true); txt(8, 'WAVEfmt '); dados.setUint32(16, 16, true);
  dados.setUint16(20, 1, true); dados.setUint16(22, 1, true); dados.setUint32(24, taxa, true); dados.setUint32(28, taxa * 2, true);
  dados.setUint16(32, 2, true); dados.setUint16(34, 16, true); txt(36, 'data'); dados.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / 2000, (n - i) / 6000);
    dados.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 660 * i) / taxa) * 12000 * env, true);
  }
  return URL.createObjectURL(new Blob([dados], { type: 'audio/wav' }));
})());
async function aplicarSaida(id) {
  let ok = true;
  for (const m of midias()) {
    try { await m.setSinkId(id || ''); } catch (e) { ok = false; }
  }
  return ok;
}
async function listarSaidas() {
  const sel = document.getElementById('c-som');
  const aviso = document.getElementById('c-som-aviso');
  aviso.textContent = '';
  sel.textContent = '';
  const opcao = (valor, texto) => { const o = document.createElement('option'); o.value = valor; o.textContent = texto; sel.append(o); };
  opcao('', 'A saída padrão do Windows (a mesma do resto do computador)');
  if (!podeEscolherSom) {
    sel.disabled = true;
    aviso.textContent = 'Este navegador não deixa escolher daqui (use o Chrome ou o Edge). Outro jeito: escolha a saída no ícone de som do Windows, perto do relógio.';
    return;
  }
  const aparelhos = (await navigator.mediaDevices.enumerateDevices())
    .filter((d) => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
  aparelhos.forEach((d, i) => opcao(d.deviceId, d.label || 'Aparelho de som ' + (i + 1)));
  const semNomes = !aparelhos.length || aparelhos.some((d) => !d.label);
  document.getElementById('c-nomes').style.display = semNomes ? '' : 'none';
  if (semNomes) aviso.textContent = 'Para ver os aparelhos (mesa de som, HDMI, caixa...), clique em "Mostrar os nomes dos aparelhos" e permita: o navegador pede o microfone só para mostrar os nomes, nada é gravado.';
  const certo = await saidaGuardada();
  sel.value = certo || '';
  const nome = guardado('telao-som-nome');
  if (nome && !certo && !semNomes) aviso.textContent = 'A saída escolhida antes ("' + nome + '") não está ligada agora: o som sai pela padrão.';
}
/**
 * The output chosen before, as this browser names it now: the ids of sound
 * devices can change from one opening to the next, so it's found again by
 * its name (which the browser only shows once the names were allowed).
 */
async function saidaGuardada() {
  const id = guardado('telao-som');
  const nome = guardado('telao-som-nome');
  if (!id && !nome) return '';
  const aparelhos = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput');
  const achado = aparelhos.find((d) => d.deviceId === id) || aparelhos.find((d) => nome && d.label === nome);
  return achado ? achado.deviceId : '';
}
/** At the start: the output chosen before, or a warning in the help that it isn't being used. */
async function retomarSaida() {
  const nome = guardado('telao-som-nome');
  if (!podeEscolherSom || !nome) return;
  const id = await saidaGuardada();
  const ok = id && (await aplicarSaida(id));
  if (!ok) {
    aplicarSaida('');
    const aviso = document.getElementById('aviso-som');
    aviso.style.display = 'block';
    aviso.textContent = '⚠ O som vai sair pela saída padrão do Windows, não por "' + nome +
      '" (escolhida antes). Para usar ' + nome + ', aperte C e escolha de novo.';
  }
}
document.getElementById('c-som').addEventListener('change', async (e) => {
  const id = e.target.value;
  const ok = await aplicarSaida(id);
  guardar('telao-som', ok ? id : '');
  guardar('telao-som-nome', ok && id ? e.target.selectedOptions[0].textContent : '');
  document.getElementById('aviso-som').style.display = 'none';
  document.getElementById('c-som-aviso').textContent = ok ? (id ? 'Pronto: o som sai por aqui.' : 'Pronto: o som sai pela saída padrão.') : 'Não deu para usar esse aparelho; o som continua na saída padrão.';
  if (!ok) { e.target.value = ''; aplicarSaida(''); }
});
document.getElementById('c-nomes').addEventListener('click', async () => {
  try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop()); } catch (e) {}
  listarSaidas();
});
document.getElementById('c-testar').addEventListener('click', () => {
  bipe.currentTime = 0;
  const p = bipe.play();
  if (p) p.catch(() => {});
});
async function abrirConfig() {
  config.style.display = 'flex';
  document.body.classList.add('config-aberta');
  ajuda.style.display = 'none';
  await Promise.all([listarMonitores(), listarSaidas()]);
}
function fecharConfig() { config.style.display = 'none'; document.body.classList.remove('config-aberta'); }
config.addEventListener('click', (e) => e.stopPropagation());
document.getElementById('c-fechar').addEventListener('click', fecharConfig);
document.getElementById('abrir-config').addEventListener('click', (e) => { e.stopPropagation(); abrirConfig(); });
// The output chosen before, from the start.
retomarSaida();

// Two computers: one shows the screens (TELA) and plays everything silently,
// so it knows as always when a song is playing; the other (SOM) shows the same
// screens and plays the sound, following the first. The screen computer sends
// where it is (screen, song low or loud, black screen, where the song and the
// video are) after every key and once a second, over the internet through the
// class site's Supabase (Realtime broadcast, on a channel named by the code);
// the sound computer answers every 2 s, so each one shows whether the other
// is there. With no internet the sound computer keeps what it was playing and
// catches up when the link comes back. "tudo" (the default): one computer, as
// always, no internet used.
const LIGACAO_URL = '${SUPABASE_URL}';
const LIGACAO_CHAVE = '${SUPABASE_CHAVE}';
const CODIGO_PADRAO = '${CODIGO}';
var modo = ['tela', 'som'].includes(guardado('telao-modo')) ? guardado('telao-modo') : 'tudo';
function semSom() { return modo === 'tela'; }
const codigo = () => guardado('telao-codigo') || CODIGO_PADRAO;
let cliente = null, canal = null, conectado = false, outroVistoEm = 0, outroComecou = false, outroTela = null;
let toques = 0, toqueVisto = null, ultimoEstado = null;
const MODOS = [
  ['tudo', 'Um computador só: este faz a tela e o som'],
  ['tela', 'Este é o computador do TELÃO (o som sai no outro computador)'],
  ['som', 'Este é o computador do SOM (segue o computador do telão)'],
];
function aplicarModo() {
  document.body.classList.toggle('modo-som', modo === 'som');
  document.querySelectorAll('#musicas audio').forEach((a) => { a.muted = semSom(); });
  trocarVideo();
  ligar();
  desenharModos();
  desenharLigacao();
}
function ligar() {
  if (canal && cliente) cliente.removeChannel(canal);
  canal = null;
  conectado = false;
  outroVistoEm = 0;
  toqueVisto = null;
  if (modo === 'tudo' || !window.supabase) return;
  if (!cliente) cliente = supabase.createClient(LIGACAO_URL, LIGACAO_CHAVE, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const meu = cliente.channel('telao32-' + codigo(), { config: { broadcast: { self: false } } });
  canal = meu;
  meu.on('broadcast', { event: 'estado' }, (m) => { if (canal === meu) receberEstado(m.payload); });
  meu.on('broadcast', { event: 'oi' }, (m) => { if (canal === meu) receberOi(m.payload); });
  meu.subscribe((estado) => {
    if (canal !== meu) return;
    conectado = estado === 'SUBSCRIBED';
    if (conectado) { enviarEstado(); enviarOi(); }
    desenharLigacao();
  });
}
function mandar(evento, dados) {
  if (!canal || !conectado) return;
  const p = canal.send({ type: 'broadcast', event: evento, payload: dados });
  if (p && p.catch) p.catch(() => {});
}
function enviarEstado() {
  if (modo !== 'tela' || atual < 0) return;
  mandar('estado', {
    tela: atual, nome: telas[atual].dataset.nome || '', total: telas.length,
    abaixada: abaixada === telas[atual], preto: document.body.classList.contains('preto'), toques,
    musica: tocando && !tocando.paused ? tocando.currentTime : null,
    video: passando && !passando.paused && !esperaVideo ? passando.currentTime : null,
  });
}
function enviarOi() {
  if (modo === 'som') mandar('oi', { comecou, tela: atual });
}
function receberOi(o) {
  if (modo !== 'tela') return;
  const novo = Date.now() - outroVistoEm > 4000;
  outroVistoEm = Date.now();
  outroComecou = !!o.comecou;
  outroTela = o.tela;
  if (novo || o.tela !== atual) enviarEstado();
  desenharLigacao();
}
/** The sound computer: does what the screen computer did. */
function receberEstado(e) {
  if (modo !== 'som') return;
  outroVistoEm = Date.now();
  ultimoEstado = e;
  if (!telas[e.tela] || e.total !== telas.length) { desenharLigacao(); return; }
  if (e.tela !== atual) mostrar(e.tela);
  document.body.classList.toggle('preto', !!e.preto);
  const tela = telas[atual];
  const musica = audioDe(tela);
  // M on a song that had ended: it starts again
  if (toqueVisto === null) toqueVisto = e.toques;
  if (e.toques !== toqueVisto) {
    toqueVisto = e.toques;
    if (musica && comecou && !editando) { abaixada = null; esmaecer(tela, 1, ENTRA); tocar(musica); tocando = musica; }
  }
  // the song turned down (or back up)
  if (e.abaixada !== (abaixada === tela)) {
    abaixada = e.abaixada ? tela : null;
    if (tocando && !tocando.paused) rampa(tocando, e.abaixada ? BAIXO : 1);
    if (musica) esmaecer(tela, e.abaixada ? 0 : 1, e.abaixada ? APAGA : ENTRA);
    trocarVideo();
  }
  // in time with the other computer
  if (e.musica != null && tocando && !tocando.paused && Math.abs(tocando.currentTime - e.musica) > 1) tocando.currentTime = e.musica + 0.1;
  if (e.video != null && passando && !passando.paused && Math.abs(passando.currentTime - e.video) > 0.3) passando.currentTime = e.video + 0.08;
  desenharLigacao();
}
function desenharModos() {
  const lista = document.getElementById('c-modos');
  lista.textContent = '';
  MODOS.forEach(([valor, texto]) => {
    const b = document.createElement('button');
    b.textContent = texto;
    if (valor === modo) b.classList.add('escolhido');
    b.onclick = () => { modo = valor; guardar('telao-modo', valor === 'tudo' ? '' : valor); aplicarModo(); };
    lista.append(b);
  });
  const campo = document.getElementById('c-codigo');
  if (document.activeElement !== campo) campo.value = codigo();
}
document.getElementById('c-codigo').addEventListener('input', (e) => {
  const v = e.target.value.replace(/[^0-9]/g, '');
  e.target.value = v;
  if (v.length < 4) return;
  guardar('telao-codigo', v === CODIGO_PADRAO ? '' : v);
  ligar();
  desenharLigacao();
});
/** What the link is doing, in words: in the C panel and the help (and, on the sound computer, in a corner). */
function desenharLigacao() {
  const visto = Date.now() - outroVistoEm < 5000;
  let texto = '', ok = false;
  if (modo === 'tela') {
    if (!window.supabase) texto = 'Não deu para ligar os dois computadores neste navegador.';
    else if (!conectado) texto = '⚠ Sem internet: procurando o computador do som... (código ' + codigo() + ')';
    else if (!visto) texto = '⚠ Esperando o computador do som (abra o programa nele, aperte C, escolha "computador do SOM" e o código ' + codigo() + ').';
    else if (!outroComecou) texto = '⚠ O computador do som está ligado, mas falta clicar uma vez na janela dele (o navegador só toca som depois de um clique).';
    else { texto = '✓ Computador do som ligado e seguindo este (código ' + codigo() + '). As músicas e o som do vídeo saem por ele.'; ok = true; }
  } else if (modo === 'som') {
    const e = ultimoEstado;
    if (!window.supabase) texto = 'Não deu para ligar os dois computadores neste navegador.';
    else if (!conectado) texto = '⚠ Sem internet: procurando o computador do telão... (código ' + codigo() + ')';
    else if (!visto) texto = '⚠ Esperando o computador do telão (código ' + codigo() + '). Aperte C para mudar.';
    else if (e && e.total !== telas.length) texto = '⚠ O computador do telão está com outro arquivo (' + e.total + ' telas, este tem ' + telas.length + '). Use o mesmo ABRIR O TELÃO.html nos dois.';
    else if (!comecou) texto = '⚠ Clique nesta janela para liberar o som.';
    else { texto = '✓ Computador do SOM seguindo o telão · tela ' + (atual + 1) + '/' + telas.length + ' · ' + (telas[atual].dataset.nome || '') + (abaixada === telas[atual] ? ' · música baixinha' : ''); ok = true; }
    texto += '  (C: configurar)';
  }
  for (const id of ['c-ligacao', 'aviso-ligacao', 'ligacao']) {
    const el = document.getElementById(id);
    el.textContent = texto;
    el.classList.toggle('ok', ok);
  }
  document.getElementById('aviso-ligacao').style.display = texto ? 'block' : 'none';
}
setInterval(() => {
  if (modo === 'tela') enviarEstado();
  if (modo === 'som') enviarOi();
  if (modo !== 'tudo') desenharLigacao();
}, 1000);

/** Full screen, on the monitor chosen before if there is one. */
async function telaCheia() {
  const el = document.documentElement;
  if (document.fullscreenElement) return;
  const monitor = await monitorGuardado();
  if (monitor && el.requestFullscreen) { el.requestFullscreen({ screen: monitor }).catch(() => {}); return; }
  const p = (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el);
  if (p && p.catch) p.catch(() => {});
}

/**
 * The first click or key: hides the help, goes full screen and lets the
 * music play. Later, a click or key just hides the help if it's showing.
 */
function comecar(jaEmTelaCheia) {
  if (comecou && ajuda.style.display === 'none') return false;
  ajuda.style.display = 'none';
  if (!jaEmTelaCheia && modo !== 'som') telaCheia();
  comecou = true;
  trocarMusica();
  if (modo === 'som' && ultimoEstado) receberEstado(ultimoEstado);
  return true;
}
${EDITOR_JS}
document.addEventListener('click', (e) => { if (editando) return; if (!comecar() && modo !== 'som') avancar(); });
document.addEventListener('contextmenu', (e) => { if (editando) return; e.preventDefault(); if (modo !== 'som') mostrar(atual - 1); });
document.addEventListener('keydown', (e) => {
  const k = e.key;
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(k)) return; // only with another key
  if (editando && teclaDaEdicao(e)) return;
  // Shift+E, so the technician can't open it by accident on the night.
  if (k === 'E' && e.shiftKey) { e.preventDefault(); alternarEdicao(); return; }
  if (k === 'h' || k === 'H' || k === 'F1') { e.preventDefault(); ajuda.style.display = ajuda.style.display === 'none' ? 'flex' : 'none'; return; }
  if (configAberta()) {
    const escrevendo = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (k === 'Escape' || (!escrevendo && (k === 'c' || k === 'C'))) { e.preventDefault(); fecharConfig(); }
    return;
  }
  if (k === 'c' || k === 'C') { e.preventDefault(); abrirConfig(); return; }
  if (k === 'Escape') return;
  // The sound computer only follows the screen one: its keys don't move anything.
  if (modo === 'som') { e.preventDefault(); comecar(); if (k === 'f' || k === 'F') telaCheia(); return; }
  if (comecar() && (k === ' ' || k === 'Enter')) { e.preventDefault(); return; }
  if (/^[0-9]$/.test(k)) { digitado = (digitado + k).slice(-2); return; }
  if (k === 'Enter' && digitado) { e.preventDefault(); mostrar(Number(digitado) - 1); digitado = ''; return; }
  digitado = '';
  // A key held down repeats: only the press itself counts, one screen at a time.
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N'].includes(k)) { e.preventDefault(); if (!e.repeat) avancar(); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P'].includes(k)) { e.preventDefault(); if (!e.repeat) mostrar(atual - 1); }
  else if (k === 'Home') { e.preventDefault(); mostrar(0); }
  else if (k === 'End') { e.preventDefault(); mostrar(telas.length - 1); }
  else if (k === 'b' || k === 'B' || k === '.') { e.preventDefault(); document.body.classList.toggle('preto'); }
  else if (k === 'f' || k === 'F' || k === 'F5') { e.preventDefault(); telaCheia(); }
  // Turn this screen's song down (or its video's sound off), or back up.
  else if (['m', 'M', 'Pause', 'MediaPlayPause', 'MediaStop'].includes(k)) {
    e.preventDefault();
    const musica = audioDe(telas[atual]);
    if (tocando && !tocando.paused) {
      abaixada = abaixada === telas[atual] ? null : telas[atual];
      rampa(tocando, abaixada ? BAIXO : 1);
      esmaecer(telas[atual], abaixada ? 0 : 1, abaixada ? APAGA : ENTRA);
    } else if (musica) {
      // The song had ended: from the start again, loud, the screen back.
      abaixada = null;
      esmaecer(telas[atual], 1, ENTRA);
      toques++;
      if (comecou && !editando) { tocar(musica); tocando = musica; }
    } else abaixada = abaixada === telas[atual] ? null : telas[atual];
    trocarVideo();
  }
});
// The screen computer tells the sound one at once after each key or click.
document.addEventListener('keydown', () => enviarEstado());
document.addEventListener('click', () => enviarEstado());
document.addEventListener('contextmenu', () => enviarEstado());
mostrar(0);
aplicarModo();
</script>
</body></html>
`;
}

/** The screens as the program has them: names and script items, in order. */
let LISTA = [];
const limparNome = (nome) => nome.replace(/[\\/:*?"<>|]/g, '').trim() || 'Tela';
const numerado = (i, extensao) => `${String(i + 1).padStart(2, '0')} - ${limparNome(LISTA[i].nome)}.${extensao}`;

/** LEIA-ME's word on the class video: where its file has to be. */
function textoDoVideo() {
  const comVideo = LISTA.map((t, i) => ({ ...t, n: i + 1 })).filter((t) => t.video);
  if (!comVideo.length) return '';
  const arquivos = [...new Set(comVideo.map((t) => t.video))];
  const telasDoVideo = comVideo.map((t) => t.n).join(', ');
  return `
VÍDEO DA TURMA: passa dentro do programa (ABRIR O TELÃO.html), sozinho e
com som, na tela ${telasDoVideo}; quando ele acaba, some e aparece o 32. O vídeo é grande demais para ir dentro do
programa: o arquivo ${arquivos.map((a) => `"${a}"`).join(', ')} precisa estar NA MESMA PASTA
que o ABRIR O TELÃO.html, com esse nome exato. Se ele não estiver lá, a
tela mostra o logo e a ajuda (tecla H) avisa; também dá para arrastar o
arquivo do vídeo para a janela do programa. O PowerPoint, o PDF e as
imagens não têm som nem vídeo.
`;
}

function leiaMe() {
  const linhas = LISTA.map((t, i) => `  ${String(i + 1).padStart(2, ' ')}. ${t.momento ? `${t.nome.padEnd(48)}${t.momento}` : t.nome}`);
  return `TELÃO DA FORMATURA · TURMA 32 · COLÉGIO EME
============================================
Versão de ${VERSAO} (aparece também na ajuda do programa, tecla H).

Aqui estão as ${LISTA.length} telas da formatura, na ordem em que entram.
${textoDoVideo()}
Use o que for mais fácil para vocês — é o mesmo conteúdo em todos:

1) ABRIR O TELÃO.html   (o mais simples)
   Dê dois cliques. Abre no navegador (Chrome, Edge, Firefox...), sem
   precisar de internet. Clique uma vez e ele fica em tela cheia.
     Próxima tela ...... clique, espaço, Enter, seta → ou o passador de slides
     Voltar ............ seta ←  (ou botão direito do mouse)
     Tela preta ........ tecla B (aperte de novo para voltar)
     Primeira tela ..... Home       Última tela ... End
     Ir para uma tela .. digite o número e Enter (ex.: 1 1 Enter = tela 11)
     Ajuda ............. H          Sair da tela cheia ... Esc
     Monitor e som ..... tecla C (ou o botão na ajuda): escolhe em qual
                         monitor o telão passa e por onde sai o som
                         (mesa de som, HDMI...). Fica guardado no computador.
   MÚSICAS: na descida da escada, a tela de cada formando (ou grupo) toca
   sozinha a música que ele escolheu, já no trecho certo; ao passar para a
   próxima tela, a música abaixa e para. Deixem o som do computador ligado
   na mesa de som. (As músicas também estão soltas na pasta "musicas".)
   MÚSICA BAIXINHA PARA A APRESENTADORA: na tela de um formando com a música
   tocando, o primeiro "próxima" (clique, seta →, espaço ou o passador) só
   abaixa a música, devagar, até ficar bem baixinha, e ela continua tocando
   assim; ao mesmo tempo o texto da tela some e fica só o fundo, para a
   apresentadora ler o nome do próximo. O segundo "próxima" mostra o próximo
   formando, e a música dele toca alta.
   (Se abaixarem uma música sem querer, a tecla M sobe ela e a tela de novo.)
   Na última tela ele fica parado: não fecha nem volta sozinho.
   DOIS COMPUTADORES (se a casa usa um para o telão e outro para o som):
   copie esta pasta para os dois e abra o mesmo ABRIR O TELÃO.html em cada
   um. Aperte C em cada um e escolha o papel: "computador do TELÃO" num e
   "computador do SOM" no outro, com o mesmo código (este pacote já vem
   com o código ${CODIGO} nos dois). Os dois precisam de internet (Wi-Fi da
   casa serve). No do som, clique uma vez na janela para liberar o som; o
   vídeo da turma também precisa estar na pasta dele, porque o som do vídeo
   sai por ele. Daí é só passar as telas no computador do telão: o do som
   segue sozinho (músicas, música baixinha, M, vídeo). A janela C de cada um
   mostra se o outro está ligado. Sem internet, ou num computador só, deixe
   "um computador só" (o normal): tudo sai do mesmo computador.

${COM_VIDEOS ? `${'2'}) Pasta "videos"       — cada tela em vídeo MP4 (Full HD), com a mesma
                          animação. Cada vídeo tem cerca de 1 minuto: deixem
                          no modo "repetir" do player.
` : ''}${COM_VIDEOS ? 3 : 2}) Telão Turma 32.pptx  — PowerPoint (F5 para apresentar), telas paradas
${COM_VIDEOS ? 4 : 3}) Telão Turma 32.pdf   — qualquer leitor de PDF, telas paradas
${COM_VIDEOS ? 5 : 4}) Pasta "telas"        — as telas paradas em JPG (1920×1080, Full HD 16:9)
${COM_VIDEOS ? 6 : 5}) Pasta "musicas"      — as músicas dos formandos em MP3, já cortadas no
                          trecho certo, na ordem da descida (para o DJ, ou
                          se precisarem tocar fora do programa)

ORDEM DAS TELAS
${linhas.join('\n')}

${MUSICAS.length ? `MÚSICAS DA DESCIDA (pasta "musicas", na ordem)
${MUSICAS.map((t) => `  ${t.arquivo.replace(/\.mp3$/, '').padEnd(54)}tela ${t.tela}`).join('\n')}

` : ''}A tela 1 fica parada enquanto os convidados chegam, e a última
(o logo 32) fica parada quando a pista abre.

Na descida da escada, cada formando (ou grupo) tem a sua tela, e a música
dele começa junto com ela: passem para a próxima tela quando for a vez do
próximo descer.
`;
}

/** Pauses every animation on the page at `segundos` from its start. */
async function congelar(pagina, segundos) {
  await pagina.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = ms;
    }
  }, segundos * 1000);
}

const programaHtml = DE ? readFileSync(DE, 'utf8') : programa();
if (FALTAM_MUSICAS.length) {
  console.warn(`⚠ Sem música (rode node scripts/baixar-musicas.mjs): ${FALTAM_MUSICAS.join(', ')}`);
}

rmSync(saida, { recursive: true, force: true });
mkdirSync(join(saida, 'telas'), { recursive: true });
if (COM_VIDEOS) mkdirSync(join(saida, 'videos'), { recursive: true });
const quadros = join(saida, '.quadros');
writeFileSync(join(saida, 'ABRIR O TELÃO.html'), programaHtml);

// Everything is captured from the program itself, at full size: each screen
// shown on its own, its animations frozen at the wanted moment.
const navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const pagina = await navegador.newPage({ viewport: { width: LARGURA, height: ALTURA } });
await pagina.goto(pathToFileURL(join(saida, 'ABRIR O TELÃO.html')).href, { waitUntil: 'load' });
await pagina.evaluate(() => document.fonts.ready);
await pagina.addStyleTag({ content: '#ajuda, #editor, #videos, #config { display: none !important; }' });
await pagina.evaluate(() => { comecou = false; });
LISTA = await pagina.evaluate(() =>
  telas.map((t) => ({ nome: t.dataset.nome || 'Tela', momento: t.dataset.momento || '', video: t.dataset.video || '', musica: t.dataset.musica || '' })),
);

// The songs as plain MP3s too, in the order the graduates come down,
// numbered 01, 02…: the same cut files the program plays, only tagged with
// the graduate's name (the audio is copied, not re-encoded).
const MUSICAS = LISTA.map((t, i) => ({ ...t, tela: i + 1 }))
  .filter((t) => t.musica && existsSync(join(PASTA_MUSICAS, `${t.musica}.mp3`)))
  .map((t, i) => ({ ...t, arquivo: `${String(i + 1).padStart(2, '0')} - ${limparNome(t.nome)}.mp3` }));
mkdirSync(join(saida, 'musicas'), { recursive: true });
for (const [i, t] of MUSICAS.entries()) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(PASTA_MUSICAS, `${t.musica}.mp3`), '-map', '0:a', '-c', 'copy',
    '-map_metadata', '-1', '-id3v2_version', '3', '-metadata', `title=${t.nome}`, '-metadata', `track=${i + 1}/${MUSICAS.length}`,
    '-metadata', 'album=Telão Turma 32 · Descida da escada', join(saida, 'musicas', t.arquivo)]);
}
console.log(`✓ musicas (${MUSICAS.length})`);

const imagens = [];
for (const [i, t] of LISTA.entries()) {
  await pagina.evaluate((n) => {
    telas.forEach((t) => t.classList.remove('ativa'));
    atual = -1;
    mostrar(n);
  }, i);

  // The still: the moment the entrance is over.
  await congelar(pagina, ENTRADA);
  const jpg = await pagina.screenshot({ type: 'jpeg', quality: 92 });
  imagens.push(jpg);
  writeFileSync(join(saida, 'telas', numerado(i, 'jpg')), jpg);

  if (COM_VIDEOS) {
    // The entrance, then one loop; ffmpeg repeats the loop.
    rmSync(quadros, { recursive: true, force: true });
    mkdirSync(join(quadros, 'entrada'), { recursive: true });
    mkdirSync(join(quadros, 'ciclo'), { recursive: true });
    const total = (ENTRADA + CICLO) * FPS;
    for (let q = 0; q < total; q++) {
      await congelar(pagina, q / FPS);
      const pasta = q < ENTRADA * FPS ? 'entrada' : 'ciclo';
      const n = pasta === 'entrada' ? q : q - ENTRADA * FPS;
      await pagina.screenshot({ path: join(quadros, pasta, `${String(n).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 });
    }
    const quadrosDoCiclo = CICLO * FPS;
    // prettier-ignore
    execFileSync('ffmpeg', [
      '-v', 'error', '-y',
      '-framerate', String(FPS), '-i', join(quadros, 'entrada', '%04d.jpg'),
      '-framerate', String(FPS), '-i', join(quadros, 'ciclo', '%04d.jpg'),
      '-filter_complex', `[1:v]loop=loop=${VOLTAS - 1}:size=${quadrosDoCiclo}:start=0,setpts=N/${FPS}/TB[c];[0:v][c]concat=n=2:v=1[v]`,
      '-map', '[v]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-level', '4.1', '-r', String(FPS), '-movflags', '+faststart',
      join(saida, 'videos', numerado(i, 'mp4')),
    ]);
  }
  console.log('✓', t.nome);
}
await navegador.close();
rmSync(quadros, { recursive: true, force: true });

// PDF: one 16:9 page per still.
const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [LARGURA, ALTURA], hotfixes: ['px_scaling'] });
imagens.forEach((jpg, i) => {
  if (i) pdf.addPage([LARGURA, ALTURA], 'landscape');
  pdf.addImage(jpg.toString('base64'), 'JPEG', 0, 0, LARGURA, ALTURA);
});
const pdfBytes = Buffer.from(pdf.output('arraybuffer'));

// PowerPoint: one full-bleed still per slide, black background.
const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE';
pptx.title = 'Telão · Turma 32';
imagens.forEach((jpg) => {
  const slide = pptx.addSlide();
  slide.background = { color: '000000' };
  slide.addImage({ data: `image/jpeg;base64,${jpg.toString('base64')}`, x: 0, y: 0, w: 13.333, h: 7.5 });
});
const pptxBytes = Buffer.from(await pptx.write({ outputType: 'nodebuffer' }));

const arquivos = {
  'ABRIR O TELÃO.html': Buffer.from(programaHtml),
  'Telão Turma 32.pdf': pdfBytes,
  'Telão Turma 32.pptx': pptxBytes,
  // CRLF so it reads right in Windows' Notepad.
  'LEIA-ME.txt': Buffer.from('﻿' + leiaMe().replace(/\n/g, '\r\n')),
};
for (const [nome, bytes] of Object.entries(arquivos)) {
  writeFileSync(join(saida, nome), bytes);
  console.log('✓', nome);
}

const pasta = {};
for (const [nome, bytes] of Object.entries(arquivos)) pasta[nome] = [new Uint8Array(bytes), { level: 0 }];
pasta.telas = Object.fromEntries(imagens.map((jpg, i) => [numerado(i, 'jpg'), [new Uint8Array(jpg), { level: 0 }]]));
pasta.musicas = Object.fromEntries(
  MUSICAS.map((t) => [t.arquivo, [new Uint8Array(readFileSync(join(saida, 'musicas', t.arquivo))), { level: 0 }]]),
);
if (COM_VIDEOS) {
  pasta.videos = Object.fromEntries(
    LISTA.map((_, i) => numerado(i, 'mp4'))
      .filter((nome) => existsSync(join(saida, 'videos', nome)))
      .map((nome) => [nome, [new Uint8Array(readFileSync(join(saida, 'videos', nome))), { level: 0 }]]),
  );
}
writeFileSync(join(saida, 'Telao-Turma-32.zip'), zipSync({ 'Telão Turma 32': pasta }));
console.log('✓ Telao-Turma-32.zip');
