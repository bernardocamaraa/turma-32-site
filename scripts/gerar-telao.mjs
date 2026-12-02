// Generates the screens for the party's big screen (telão), one per moment of
// the ceremony script (roteiro), and everything that goes on the pen drive
// handed to the venue — in several formats, since we don't know what their
// technician uses:
//
//   telao/ABRIR O TELÃO.html     the "program": opens with a double click,
//                                goes full screen, next screen on a click,
//                                space, arrow or a presentation clicker.
//                                The images live inside the file, so it
//                                works alone and offline.
//   telao/telas/NN - Nome.jpg    the same screens as plain images
//   telao/Telão Turma 32.pdf     one page per screen
//   telao/Telão Turma 32.pptx    one slide per screen (PowerPoint)
//   telao/LEIA-ME.txt            instructions for the technician
//   telao/Telao-Turma-32.zip     all of the above, to unzip on the pen drive
//
// Music and the class video are the venue's (the video comes on another
// pen drive), so the screens are images only.
//
// Run again whenever the list below changes:
//   node scripts/gerar-telao.mjs
// Needs Playwright (like gerar-previas.mjs) and the Inter font installed.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'telao');

/**
 * The screens, in the order of the script. `momento` is the script's item,
 * shown faintly in a corner and in LEIA-ME so the technician can follow
 * along; `sobre` is the small blue line, `titulo` the big one (HTML: " e "
 * between names is drawn smaller), `linha` the grey one below.
 */
const TELAS = [
  { nome: 'Espera', momento: 'Antes de começar', sobre: 'Formatura 2026', titulo: 'Turma 32', linha: 'Ensino Médio · Colégio EME' },
  { nome: 'Abertura', momento: '1 · Abertura', sobre: 'Turma 32', titulo: 'Colação de Grau', linha: '3º ano do Ensino Médio · Colégio EME' },
  { nome: 'Entrada dos Formandos', momento: '2 · Entrada dos formandos', sobre: 'Recebam com aplausos', titulo: 'Entrada dos Formandos', linha: 'Turma 32' },
  { nome: 'Entrada dos Professores', momento: '3 · Entrada dos professores', sobre: 'Aplausos aos nossos mestres', titulo: 'Entrada dos Professores', linha: 'Turma 32' },
  { nome: 'Homenagem aos Pais', momento: '4 · Homenagem aos pais', sobre: 'Homenagem aos pais', titulo: 'Caio Bezerra', linha: 'Em nome da Turma 32' },
  { nome: 'Homenagem aos Mestres', momento: '5 · Homenagem aos mestres', sobre: 'Homenagem aos mestres', titulo: 'Lívia Whitaker', linha: 'Em nome da Turma 32' },
  { nome: 'Homenagem às Professoras', momento: '5.1 · Homenagem à Prof.ª Flávia e à Prof.ª Lorena', sobre: 'Homenagem às professoras Flávia e Lorena', titulo: 'Guilherme Warrak <span class="e">e</span> João Pedro Jardim', linha: 'Em nome da Turma 32' },
  { nome: 'Homenagem dos Professores', momento: '5.2 · Homenagem dos professores aos alunos', sobre: 'Homenagem aos alunos', titulo: 'Prof.ª Flávia <span class="e">e</span> Prof.ª Lorena', linha: 'Para a Turma 32' },
  { nome: 'Oradores', momento: '6 · Oradores', sobre: 'Oradores da turma', titulo: 'Bernardo Câmara <span class="e">e</span> Laura Viana', linha: 'Turma 32' },
  { nome: 'Nossa Trajetória', momento: '7 · Vídeo (antes do vídeo)', sobre: 'A seguir', titulo: 'Nossa Trajetória', linha: 'Os três anos da Turma 32 no Ensino Médio' },
  { nome: 'Juramento', momento: '8 · Juramento', sobre: 'Juramento', titulo: 'Arthur Caetano', linha: 'Turma 32' },
  { nome: 'Imposição de Grau', momento: '9 · Imposição de grau', sobre: 'Turma 32', titulo: 'Imposição de Grau', linha: 'Colégio EME · 2026' },
  { nome: 'Entrega dos Diplomas', momento: '10 · Entrega simbólica dos diplomas', sobre: 'Turma 32', titulo: 'Entrega dos Diplomas', linha: 'Aplaudam, e muito, cada formando!' },
  { nome: 'Encerramento', momento: '11 · Encerramento', sobre: 'Encerramento', titulo: 'Obrigado!', linha: 'A Turma 32 agradece a presença de todos' },
  { nome: 'Descida da Escada', momento: '12 · Descida da escada', sobre: 'Agora é festa', titulo: 'Descida da Escada', linha: 'Turma 32' },
  { nome: 'Parabéns', momento: 'Fim', sobre: 'Colégio EME · 2026', titulo: 'Parabéns, Turma 32!', linha: '' },
];

const LARGURA = 1920;
const ALTURA = 1080;

// Embedded as data URIs: a page built with setContent can't load file:// URLs.
const asset = (nome) => `data:image/png;base64,${readFileSync(join(raiz, 'public', 'assets', nome)).toString('base64')}`;
const LOGO = asset('logo-32.png');
const MURAL = asset('assinaturas-mural.png');

const escapar = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const doHtml = (t) => t.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** The site's look (gerar-previas.mjs's `cartao`), at 1920×1080. */
function tela({ sobre, titulo, linha, momento }) {
  const longo = doHtml(titulo).length > 22;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin: 0; box-sizing: border-box; }
  body { width: ${LARGURA}px; height: ${ALTURA}px; background: #000; overflow: hidden; position: relative;
         font-family: "Inter Display", "Inter", Arial, sans-serif; color: #f5f5f7; -webkit-font-smoothing: antialiased; }
  .mural { position: absolute; inset: -30px; background: url(${MURAL}) center/2000px;
           opacity: .26; -webkit-mask-image: radial-gradient(ellipse 62% 80% at 50% 45%, #000 10%, transparent 75%); }
  .brilho { position: absolute; left: 50%; top: 300px; width: 900px; height: 900px; margin: -450px 0 0 -450px;
            border-radius: 50%; background: radial-gradient(circle, rgba(169,211,232,.3), rgba(169,211,232,0) 62%); }
  .tudo { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
          justify-content: center; text-align: center; padding: 0 140px; }
  .logo { height: ${longo ? 250 : 300}px; filter: drop-shadow(0 0 56px rgba(169,211,232,.3)); margin-bottom: 44px; }
  .sobre { font-size: 44px; font-weight: 600; color: #a9d3e8; letter-spacing: -.01em; margin-bottom: 18px; }
  h1 { max-width: 1600px; text-wrap: balance; font-size: ${longo ? 104 : 136}px; font-weight: 800; line-height: 1.02;
       letter-spacing: -.04em; padding-bottom: .08em;
       background: linear-gradient(180deg, #fff 40%, #a1a1a6 100%); -webkit-background-clip: text; color: transparent; }
  h1 .e { font-weight: 500; font-size: .62em; letter-spacing: -.01em; padding: 0 .15em; }
  .linha { margin-top: 26px; font-size: 40px; color: #a1a1a6; letter-spacing: -.005em; }
  .momento { position: absolute; right: 44px; bottom: 30px; font-size: 20px; color: #6e6e73; opacity: .5; }
  </style></head><body>
  <div class="mural"></div><div class="brilho"></div>
  <div class="tudo">
    <img class="logo" src="${LOGO}">
    ${sobre ? `<div class="sobre">${escapar(sobre)}</div>` : ''}
    <h1>${titulo}</h1>
    ${linha ? `<div class="linha">${escapar(linha)}</div>` : ''}
  </div>
  <div class="momento">${escapar(momento)}</div>
  </body></html>`;
}

/** The pen drive's program: plain HTML, so any computer with a browser runs it. */
function programa(imagens) {
  const lista = JSON.stringify(imagens.map((img, i) => ({ src: `data:image/jpeg;base64,${img.toString('base64')}`, nome: TELAS[i].nome })));
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Telão · Turma 32</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; cursor: none; user-select: none; }
  img.tela { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: contain; opacity: 0; transition: opacity .45s ease; }
  img.tela.visivel { opacity: 1; }
  body.preto img.tela { opacity: 0 !important; }
  #ajuda { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.82);
           color: #f5f5f7; font: 22px/1.5 Arial, sans-serif; cursor: pointer; }
  #ajuda div { max-width: 820px; padding: 40px 48px; border: 1px solid #3a3a3c; border-radius: 22px; background: #111113; }
  #ajuda h2 { margin: 0 0 12px; font-size: 34px; color: #a9d3e8; }
  #ajuda b { color: #a9d3e8; }
  #ajuda p.comecar { margin: 22px 0 0; font-size: 26px; font-weight: bold; }
  #numero { position: fixed; left: 24px; bottom: 18px; color: #6e6e73; font: 18px Arial, sans-serif; opacity: 0; transition: opacity .3s; }
  #numero.mostrar { opacity: .8; }
</style></head><body>
<div id="telas"></div>
<div id="numero"></div>
<div id="ajuda"><div>
  <h2>Telão · Turma 32</h2>
  São ${imagens.length} telas, na ordem do roteiro da cerimônia.<br>
  <b>Próxima tela:</b> clique, espaço, seta → ou o passador de slides<br>
  <b>Voltar:</b> seta ← <br>
  <b>Tela preta:</b> tecla B (aperte de novo para voltar)<br>
  <b>Primeira tela:</b> tecla Home<br>
  <b>Ver esta ajuda:</b> tecla H · <b>Sair da tela cheia:</b> Esc
  <p class="comecar">Clique em qualquer lugar para começar em tela cheia.</p>
</div></div>
<script>
const TELAS = ${lista};
const caixa = document.getElementById('telas');
const ajuda = document.getElementById('ajuda');
const numero = document.getElementById('numero');
const imgs = TELAS.map((t) => { const i = new Image(); i.className = 'tela'; i.src = t.src; i.alt = t.nome; caixa.appendChild(i); return i; });
let atual = 0;
let digitado = '';
let timerNumero = 0;

function mostrar(n) {
  atual = Math.max(0, Math.min(TELAS.length - 1, n));
  imgs.forEach((img, i) => img.classList.toggle('visivel', i === atual));
  document.body.classList.remove('preto');
  numero.textContent = (atual + 1) + ' de ' + TELAS.length + ' · ' + TELAS[atual].nome;
  numero.classList.add('mostrar');
  clearTimeout(timerNumero);
  timerNumero = setTimeout(() => numero.classList.remove('mostrar'), 1600);
}

function telaCheia() {
  const el = document.documentElement;
  if (document.fullscreenElement) return;
  (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el);
}

function comecar() {
  if (ajuda.style.display === 'none') return false;
  ajuda.style.display = 'none';
  telaCheia();
  return true;
}

document.addEventListener('click', () => { if (!comecar()) mostrar(atual + 1); });
document.addEventListener('contextmenu', (e) => { e.preventDefault(); mostrar(atual - 1); });
document.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'h' || k === 'H' || k === 'F1') { e.preventDefault(); ajuda.style.display = ajuda.style.display === 'none' ? 'flex' : 'none'; return; }
  if (k === 'Escape') return;
  if (comecar() && (k === ' ' || k === 'Enter')) { e.preventDefault(); return; }
  if (/^[0-9]$/.test(k)) { digitado = (digitado + k).slice(-2); return; }
  if (k === 'Enter' && digitado) { e.preventDefault(); mostrar(Number(digitado) - 1); digitado = ''; return; }
  digitado = '';
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N'].includes(k)) { e.preventDefault(); mostrar(atual + 1); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P'].includes(k)) { e.preventDefault(); mostrar(atual - 1); }
  else if (k === 'Home') { e.preventDefault(); mostrar(0); }
  else if (k === 'End') { e.preventDefault(); mostrar(TELAS.length - 1); }
  else if (k === 'b' || k === 'B' || k === '.') { e.preventDefault(); document.body.classList.toggle('preto'); }
  else if (k === 'f' || k === 'F' || k === 'F5') { e.preventDefault(); telaCheia(); }
});
mostrar(0);
</script>
</body></html>
`;
}

const nomeArquivo = (i) => `${String(i + 1).padStart(2, '0')} - ${TELAS[i].nome}.jpg`;

function leiaMe() {
  const linhas = TELAS.map((t, i) => `  ${String(i + 1).padStart(2, ' ')}. ${t.nome.padEnd(28)} roteiro: ${t.momento}`);
  return `TELÃO DA FORMATURA · TURMA 32 · COLÉGIO EME
============================================

Aqui estão as ${TELAS.length} telas da cerimônia, na ordem do roteiro.
É só uma imagem por momento: a música e o vídeo da trajetória não estão
aqui (o vídeo vem em outro pendrive).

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
   Na última tela ele fica parado: não fecha nem volta sozinho.

2) Telão Turma 32.pptx  — PowerPoint (F5 para apresentar)
3) Telão Turma 32.pdf   — qualquer leitor de PDF, em modo apresentação
4) Pasta "telas"        — as imagens em JPG (1920×1080, Full HD 16:9),
                          numeradas na ordem, para qualquer TV ou player.

ORDEM DAS TELAS
${linhas.join('\n')}

Na tela "Nossa Trajetória" o mestre de cerimônia chama o vídeo: passem o
vídeo do outro pendrive e depois voltem para a tela seguinte (Juramento).
`;
}

rmSync(saida, { recursive: true, force: true });
mkdirSync(join(saida, 'telas'), { recursive: true });

const navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const pagina = await navegador.newPage({ viewport: { width: LARGURA, height: ALTURA } });
const imagens = [];
for (const [i, t] of TELAS.entries()) {
  await pagina.setContent(tela(t), { waitUntil: 'load' });
  await pagina.evaluate(() => document.fonts.ready);
  const jpg = await pagina.screenshot({ type: 'jpeg', quality: 92 });
  imagens.push(jpg);
  writeFileSync(join(saida, 'telas', nomeArquivo(i)), jpg);
  console.log('✓', nomeArquivo(i));
}
await navegador.close();

// PDF: one 16:9 page per screen.
const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [LARGURA, ALTURA], hotfixes: ['px_scaling'] });
imagens.forEach((jpg, i) => {
  if (i) pdf.addPage([LARGURA, ALTURA], 'landscape');
  pdf.addImage(jpg.toString('base64'), 'JPEG', 0, 0, LARGURA, ALTURA);
});
const pdfBytes = Buffer.from(pdf.output('arraybuffer'));

// PowerPoint: one full-bleed image per slide, black background.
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
  'ABRIR O TELÃO.html': Buffer.from(programa(imagens)),
  'Telão Turma 32.pdf': pdfBytes,
  'Telão Turma 32.pptx': pptxBytes,
  // CRLF so it reads right in Windows' Notepad.
  'LEIA-ME.txt': Buffer.from('﻿' + leiaMe().replace(/\n/g, '\r\n')),
};
for (const [nome, bytes] of Object.entries(arquivos)) {
  writeFileSync(join(saida, nome), bytes);
  console.log('✓', nome);
}

const zip = { 'Telão Turma 32': {} };
for (const [nome, bytes] of Object.entries(arquivos)) zip['Telão Turma 32'][nome] = [new Uint8Array(bytes), { level: 0 }];
zip['Telão Turma 32'].telas = Object.fromEntries(imagens.map((jpg, i) => [nomeArquivo(i), [new Uint8Array(jpg), { level: 0 }]]));
writeFileSync(join(saida, 'Telao-Turma-32.zip'), zipSync(zip));
console.log('✓ Telao-Turma-32.zip');
