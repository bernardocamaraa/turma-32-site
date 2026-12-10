# Turma 32 — site da formatura

Site **informativo** da formatura da Turma 32: data, local, traje, perguntas
frequentes, a lista dos formandos e o álbum de fotos da noite. Implementado a
partir do protótipo em `../project/Site Turma 32.dc.html` (ver
`../chats/chat1.md` para o histórico de decisões).

Stack: Vite + React + TypeScript, Supabase (Postgres + Edge Functions) para
guardar as mensagens para a comissão e as fotos do álbum.

## O site não coleta confirmação de presença

A lista de convidados é feita no portal da casa de festas, onde cada formando
tem login e cadastra os convidados dele. Ter um RSVP aqui também criaria duas
listas diferentes da mesma festa — a do site e a da casa de festas — e a
divergência entre elas apareceria na portaria, no dia. Por isso o site só
explica, em `src/components/AvisoConfirmacao.tsx`, que para confirmar presença
o convidado deve falar com o formando que o convidou.

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha com os valores do seu projeto Supabase
npm run dev
```

## Configurando o Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Em **SQL Editor**, rode `supabase/schema.sql` — cria as tabelas
   `mensagens`, `configuracoes` e `fotos` (com RLS habilitado) e o bucket de
   Storage `fotos-album` para o álbum. Se o projeto já rodou uma versão antiga
   do arquivo, ele também traz, comentada, a linha para apagar a tabela
   `rsvps`, que não é mais usada.
3. Em **Project Settings → API**, copie a `Project URL` e a `anon public key`
   para `.env.local` (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
4. Publique a Edge Function que alimenta a área da comissão:
   ```bash
   supabase login
   supabase link --project-ref SEU_PROJECT_REF
   supabase functions deploy committee-data
   supabase secrets set COMMITTEE_CODE=turma32
   ```
   Troque `turma32` pelo código real combinado com a turma.

### Por que uma Edge Function para a área da comissão?

O app fala com o Supabase usando a chave `anon`, que fica no bundle do site —
qualquer pessoa que abrir o site consegue vê-la. Se a tabela `mensagens`
permitisse leitura com essa chave, o código de acesso da comissão seria só
decoração: qualquer um poderia ler as mensagens de todo mundo direto pela API
do Supabase, sem nunca digitar o código.

Por isso o RLS (`supabase/schema.sql`) só libera **INSERT** para a chave
anon — dá pra mandar mensagem, mas não dá pra listar.
A leitura acontece só dentro da Edge Function `committee-data`
(`supabase/functions/committee-data`), que roda no servidor do Supabase,
guarda a *service role key* (nunca exposta ao navegador) e só devolve os
dados depois de conferir o código digitado.

## Área da comissão (`/comissao`)

Tudo o que a comissão administra fica num lugar só, com uma entrada só: o
**código da comissão**, que fica lembrado no aparelho (o botão "Sair da área
da comissão" esquece). O link fica no rodapé do site, e o menu não mostra.
Cada parte é uma aba, com endereço próprio (dá para salvar ou mandar):

| Aba | Endereço | O que tem |
| --- | --- | --- |
| Início | `/comissao` | Um resumo de cada parte: quem falta votar, lugares marcados, fotos de criança, álbum e mensagens. |
| Votação | `/comissao/votacao` | Perguntas, WhatsApp dos formandos, quem falta votar, resultados e o aviso no celular. |
| Mesas | `/comissao/mesas` | Quantas pessoas cada formando leva, os links pessoais e o mapa. |
| Fotos de criança | `/comissao/fotos-de-crianca` | A foto de cada formando, para baixar todas juntas. |
| Músicas | `/comissao/musicas` | A música de cada formando na descida da escada, quem falta e a lista para o DJ. |
| Adesivos | `/comissao/adesivos` | Os pedidos da loja de adesivos, quem pagou, o total de cada modelo para a gráfica e o adesivo de criança de cada um para baixar. |
| Álbum e mensagens | `/comissao/album` | Liberar o álbum da festa, moderar as fotos e ler as mensagens. |

As abas ficam presas no topo ao rolar a página. Os endereços antigos
(`/votacao/comissao`, `/mesas` sem link, `/infancia`) levam para a aba certa.
As páginas dos formandos continuam separadas: `/votacao` e `/musica`
(entram pelo WhatsApp) e `/mesas/<link pessoal>`.

## Álbum da festa

O álbum liga em três peças do Supabase, todas em `schema.sql`:

- Tabela `configuracoes` (`album_aberto`): a comissão liga/desliga o álbum
  manualmente (botão "Liberar álbum" / "Fechar álbum") em vez do site tentar
  adivinhar pela data — evita depender do relógio de quem visita ou de o
  evento atrasar. Leitura pública, escrita só pela Edge Function.
- Tabela `fotos` (caminho, legenda, criado_em) + bucket público
  `fotos-album` no Storage: convidados enviam com legenda opcional
  enquanto `album_aberto=true` (checado via RLS, não só na interface).
  A comissão apaga qualquer foto pela Edge Function.

## Mapa das mesas (`/mesas/<link>` e `/comissao/mesas`)

Cada formando recebe da comissão um **link pessoal** (`/mesas/<link>`) e,
por ele, marca em qual mesa a família dele vai sentar. Cada mesa começa com 10 lugares, desenhados como
bolinhas em volta dela, e vai enchendo conforme a turma marca: dourado para
os lugares de quem está vendo e azul para os dos outros. Uma mesa pode ser
dividida entre vários formandos (ex.: 3 + 3 + 4). Um formando também pode
espalhar os lugares dele por mais de uma mesa, se não couber tudo numa só.

- **Quantos convidados cada formando leva** é a comissão que define,
  copiando do portal da casa de festas (que continua sendo a lista de
  convidados). Ela digita só os convidados, sem contar o formando; o site
  soma +1 pelo próprio formando e guarda o total de lugares. O formando só
  distribui esses lugares. Isso fica no painel da aba **Mesas** da área da
  comissão (`/comissao/mesas`).
- **Links pessoais**: no mesmo painel, cada formando tem os botões "Copiar
  link", "Mandar no WhatsApp" e "Novo link". Este último troca o link na
  hora, caso algum vaze, e o antigo para de funcionar.
- **Mesa dos professores**: `P`, a redonda em frente à pista. Tem 13
  lugares, um para cada professor (`mesas.ocupantes_fixos`), e já fica
  completa. As duas retangulares ao lado da pista, `R1` e `R2`, e a redonda
  `C1`, embaixo da R2 e perto da P, são mesas comuns da turma.
- **Cadeiras de cada mesa**: a comissão escolhe, no mapa da aba Mesas, quantas
  cadeiras cada mesa tem: toca na mesa e usa "Cadeiras nesta mesa" (de 1 a
  20, e nunca menos que as pessoas já sentadas nela). O mapa desenha as
  cadeiras novas na hora. Fica em `mesas.capacidade`, gravado por
  `definir_capacidade` (`mesas.sql`).
- **Sugestão de mapa** (só a comissão, abaixo do painel da aba Mesas): um
  segundo mapa, montado do zero pelo site (`src/lib/sugestaoMesas.ts`), que
  **não muda nada no mapa da turma**. Parte de quantas pessoas cada formando
  leva e dos grupos de afinidade, e busca o arranjo com cada família inteira
  numa mesa (as maiores que uma mesa em mesas vizinhas), os grupos na mesma
  mesa ou ao lado e quem deve ficar longe, longe, com até N cadeiras por
  mesa (12 por padrão). Mostra quantas cadeiras cada mesa precisa e o
  motivo de cada um estar ali; "Copiar a lista" leva o resultado para a casa
  de festas. Os grupos ("sentar juntos" e "ficar longe") ficam no banco
  (`afinidades_mesas`) e a comissão edita na mesma tela; só a comissão
  recebe, nunca ficam no código do site.
- **PDF para a casa de festas**: o botão "Baixar PDF das mesas", no painel
  da comissão, gera na hora o mapa do salão e a lista de quem senta em cada
  mesa (formando e quantas pessoas do grupo dele), com um aviso se ainda
  tiver gente sem mesa (`src/lib/pdfMesas.ts`).
- **Fechar o mapa**: o botão "Fechar mapa" congela as mudanças da turma
  (por exemplo, quando o mapa for mandado para a casa de festas). A comissão
  continua podendo mexer.
- Lotação e limite de cada formando são conferidos dentro do Postgres
  (`definir_lugares` em `mesas.sql`), com trava na linha da mesa. Assim,
  dois formandos marcando o último lugar ao mesmo tempo não estouram a mesa.
- O desenho do mapa (posições das mesas) está em `src/lib/mesas.ts`.

Com o link, o formando só mexe nos lugares dele: quem decide de quem são
os lugares é a Edge Function, a partir do link, e não o que a página manda.
O link de um colega nunca é enviado para o navegador de outro formando.

Para colocar no ar:

1. Rode `supabase/mesas.sql` no **SQL Editor** (uma vez). Num projeto que
   ainda não tem nada, rode `supabase/schema.sql` antes.
2. Publique a função (a comissão entra com o mesmo `COMMITTEE_CODE` da
   área da comissão):
   ```bash
   supabase link --project-ref SEU_PROJECT_REF
   supabase functions deploy mesas
   ```

## Votação (`/votacao`)

A votação é uma página à parte do mapa das mesas, com **um link só para a
turma toda**: `/votacao`. O formando entra digitando o WhatsApp dele, e o
site reconhece quem ele é pelo número, sem precisar escolher o nome. O número
pode ser digitado de qualquer jeito: com ou sem DDD (sem DDD, vale o 21),
com ou sem +55, e até sem o 9 da frente. O site acerta o formato sozinho
(`normalizarWhatsapp` em `src/lib/votacao.ts`).

- **Números dos formandos:** a comissão cadastra na aba Votação da área da comissão (`/comissao/votacao`),
  com o código dela, na lista "WhatsApp dos formandos" (botões "Adicionar"
  e "Editar"; apagar o número libera o nome). Os números só aparecem para a
  comissão.
- **Número fora da lista:** o formando escolhe o nome dele entre os que
  ainda não têm número, e o número fica preso a esse nome.
- **Limite:** o número não é confirmado por SMS, como num Google Forms sem
  login. Com os números cadastrados, só dá para votar como um colega
  sabendo o WhatsApp dele.
- **Mapa das mesas:** com o número cadastrado, o botão "Mandar no WhatsApp"
  do painel das mesas abre direto a conversa daquele formando.

- **Perguntas:** a comissão cria na aba Votação (`/comissao/votacao`). As opções
  são os próprios formandos ("o mais engraçado"; ninguém vota em si mesmo)
  ou uma lista escrita pela comissão ("qual música de entrada?").
- **Deixar pronta:** ao criar, a comissão escolhe entre "Criar e abrir agora"
  e "Deixar pronta". A pergunta pronta fica guardada na área da comissão: a
  turma não vê nem vota nela (o banco também recusa o voto) até a comissão
  tocar em "Abrir votação". Com duas ou mais prontas, aparece "Abrir as N
  agora", que abre todas juntas. Abrir não tem volta.
- **Editar:** até ser encerrada, a pergunta tem o botão "Editar". Pronta,
  ou aberta sem ninguém ter votado, muda tudo: o texto, os nomes
  (acrescentar ou tirar um candidato), o tipo e quantas escolhas cada um
  faz. Aberta com votos, dá para corrigir o texto e acrescentar opções
  (só quem ainda não votou vê); as que já estavam, o tipo e o número de
  escolhas não mudam mais, porque os votos são contados por eles. Um nome
  acrescentado que está numa pergunta em que alguém já votou sem ter votado
  nesta pede confirmação, porque a pessoa poderia repetir o nome
  (`editar_pergunta` em `votacao.sql`).
- **Como um editor de formulário:** a aba Votação mostra as perguntas na
  ordem da cédula (a mesma que a turma vê), numeradas, e o formulário de
  pergunta nova fica no fim, porque a pergunta nova entra no fim da cédula.
  - **Ordem da cédula:** a lista de todas as perguntas, com setas para subir
    e descer cada uma. Vale na hora, para a turma também. Tocar numa
    pergunta leva até o cartão dela. A ordem fica em
    `votacao_perguntas.ordem` (`ordenar_perguntas` em `votacao.sql`).
  - **Duplicar:** todo cartão tem o botão "Duplicar", que faz uma cópia
    pronta logo abaixo da original, com "(cópia)" no fim do texto para
    editar. Serve para "Orador (2º voto)" ou para um segundo turno.
  - **Pré-visualizar a cédula:** mostra a cédula em tela cheia como o
    formando vai ver, com as prontas já abertas e os resultados liberados.
    Dá para testar as escolhas, o voto em branco e a regra de não repetir o
    nome. "Enviar meus votos" só avisa que estaria tudo certo: nada é
    enviado.
- **Um voto por formando em cada pergunta.** Como o voto é secreto, ele não
  pode ser trocado depois.
- **Vários votos:** ao criar a pergunta, a comissão diz quantos votos cada
  formando tem ("1 voto", "2 votos"… "5 votos"), como no orador, que é uma
  pergunta só de 2 votos. Cada voto vai para um nome diferente. Quem quiser
  votar em menos marca os nomes e toca em "Anular o 2º voto" (ou "Anular os
  outros N votos"): cada voto anulado conta como um voto em branco, e o
  branco inteiro conta tantos brancos quantos votos a pergunta tem. Assim a
  contagem é a mesma de quando eram duas perguntas ("1º voto" e "2º voto").
  Precisa sobrar pelo menos uma opção sem marcar (com 4 opções, no máximo 3
  votos).
- **Tudo de uma vez:** o formando escolhe em todas as perguntas abertas e
  envia tudo junto no fim da página. O botão "Enviar meus votos" só libera
  quando todas têm uma escolha, e o servidor confere de novo
  (`votar_cedula` em `votacao.sql`).
- **A cédula:** as opções de cada pergunta aparecem como uma cédula de
  papel: um nome por linha, com um quadradinho que fica preto com ✓ ao
  ser marcado. A linha inteira é o toque. Um nome já escolhido em outra
  pergunta ganha um risco vermelho de caneta por cima, e o voto em branco
  desenha um X gigante na cédula daquela pergunta.
- **Voto em branco:** toda pergunta tem, na última linha da cédula,
  "Votar em branco", que conta como resposta. No resultado, os brancos
  aparecem à parte ("1 voto em branco"), fora das barras e das
  porcentagens, que são só dos votos dados a uma opção ("votos válidos"). No banco, o branco
  é contado na opção `''` (vazia), que nunca é uma opção de verdade.
- **O voto não se repete:** ninguém pode escolher a mesma opção (a mesma
  pessoa) em duas perguntas, de nenhuma categoria (orador 1º e 2º voto,
  juramento, homenagens…). A página avisa no topo, marca como "já
  escolhido" o que foi usado em outra pergunta, mostra um erro se a escolha
  se repetir e não deixa enviar; o servidor confere de novo. O nome é
  comparado sem acento, maiúscula nem espaço a mais ("Laís Boldrim" e
  "lais boldrim" são a mesma pessoa), porque a comissão digita os nomes de
  cada pergunta à mão (`chave_opcao` em `votacao.sql`).
- **Perguntas com nomes em comum abrem juntas:** como o voto não fica
  guardado, a conferência só vale entre as perguntas enviadas juntas. Por
  isso, deixe todas prontas e abra de uma vez ("Abrir as N agora"), antes de
  a turma começar a votar. Depois que alguém votou numa pergunta, o site não
  abre outra que tenha algum nome dela (`abrir_perguntas` em `votacao.sql`):
  quem já votou ia votar nela à parte e poderia repetir o nome. A comissão vê
  qual nome e qual pergunta, e pode abrir mesmo assim, se quiser (por
  exemplo, uma votação separada mais tarde, onde repetir não tem problema).
  Abrir só uma das prontas que têm nomes em comum também avisa antes.
- **Voto secreto de verdade:** o banco guarda separado quem já votou
  (`votacao_participacao`) e quantos votos cada opção tem
  (`votacao_contagem`). Nenhum registro liga uma pessoa à escolha dela.
- **Enquanto a pergunta está aberta,** a comissão vê só quantos votaram e
  quem falta. A contagem aparece quando ela **encerra** a pergunta.
  Encerrar não tem volta: ver a contagem ao vivo, ou reabrir depois de
  espiar, permitiria descobrir votos comparando quem acabou de votar com
  quem ganhou um voto.
- **Resultado para a turma:** "Mostrar resultado para a turma" libera o
  resultado para todos (e encerra a pergunta, se ainda estiver aberta).
  "Esconder resultado" volta atrás.
- **O que a turma vê:** a contagem completa, com as barras de todas as
  opções, fica só com a comissão. A turma vê só os mais votados, em letras
  grandes e douradas, revelados quando o resultado aparece na tela: um nome
  de cada vez sai de um borrão, um brilho passa por ele, cai um confete
  dourado e os votos válidos e em branco sobem contando (com movimento
  reduzido no aparelho, tudo aparece de uma vez). Em cada pergunta
  encerrada, o quadro "O que a turma vê do resultado" escolhe quantos nomes
  aparecem (no começo, quantos votos a pergunta tinha; empate na última
  vaga traz todos os empatados), se mostra os votos de cada um e se mostra
  os votos válidos e em branco, com uma prévia. "Votos válidos" são os
  votos dados a um nome: numa pergunta de 2 votos, válidos e brancos somam
  2 por formando que votou. O que fica escondido nem é enviado ao
  celular da turma (`resultado_*` em `votacao.sql`).
- **Uma vaga por pessoa:** quando alguém está entre os mais votados de mais
  de uma categoria, fica com a vaga na que teve mais votos, e nas outras a
  vaga passa para quem veio depois (e, se essa pessoa também ganhou em
  outra, para o seguinte). O site faz isso sozinho com as perguntas
  encerradas, indo do maior número de votos para o menor (`eleger` na
  função `votacao`). A turma vê os vencedores já assim, com uma nota ("Laís
  Boldrim ficou com a vaga em "Orador", onde teve mais votos…"); a comissão
  continua vendo a contagem completa, com a lista de quem saiu de cada
  categoria. Se a mesma pessoa tiver o mesmo número de votos em duas
  categorias, a comissão vê um aviso de empate para decidir.
- **Primeiro a cédula, depois os resultados:** enquanto o formando ainda
  tem pergunta aberta para votar, a página dele é só a cédula, com as
  perguntas que faltam, sem resultados anteriores (a função nem os envia).
  Depois que ele envia os votos, aparecem as outras perguntas e os
  resultados liberados, revelados quando a urna sai da tela. A prévia da
  cédula da comissão mostra o mesmo: só as abertas e as prontas.
- **A urna eletrônica:** depois de enviar, aparece uma urna eletrônica
  como a de verdade: um dedo digita 3 e 2 (ou BRANCO, no voto em branco),
  a tela mostra o número e a Turma 32 como candidata, e o CONFIRMA leva ao
  FIM, com confete. Cada tecla apita e o CONFIRMA toca o som de confirmação
  da urna (`public/assets/confirma-urna.mp3`; o apito das teclas é uma nota
  desse mesmo som). O navegador só deixa tocar som que começa num toque,
  então ele é ligado no toque em "Enviar meus votos". No iPhone, não toca
  com o celular no silencioso.

- **Aviso no celular:** na aba Votação (`/comissao/votacao`), o botão "Me avisar quando
  todos votarem" liga a notificação do próprio navegador (Web Push) naquele
  aparelho, e já manda uma de teste. Quando o último formando vota numa
  pergunta, todo aparelho que ligou o aviso recebe "Todo mundo votou", uma
  vez só por pergunta (`votacao_completas` em `votacao.sql`). No Android e
  no computador funciona direto no Chrome. No iPhone (iOS 16.4 ou mais novo),
  só com o site adicionado à Tela de Início e aberto pelo ícone: a página
  explica o passo a passo. As chaves do Web Push são criadas pela própria
  função na primeira vez e ficam na tabela `chaves_push`. O service worker
  (`public/sw.js`) só mostra essas notificações e só é instalado em quem liga
  o aviso.

Para colocar no ar: rode `supabase/votacao.sql` no SQL Editor (depois do
`mesas.sql`) e publique a função com `supabase functions deploy votacao`.
Rodar o arquivo de novo é seguro (ele só acrescenta o que falta), então,
quando a votação ganhar algo novo no banco (como as perguntas prontas), rode
o `votacao.sql` inteiro de novo **antes** de publicar a função.

## Música da descida da escada (`/musica`)

No baile, cada formando desce a escada com uma música. Em `/musica` ele
escolhe qual e em que minuto ela começa.

- **Passo a passo:** depois de entrar, a página guia o formando em 4
  passos, com uma barra no topo mostrando onde ele está (dá para tocar num
  passo já feito para voltar): **1. Só ou em grupo** (com os convites
  recebidos e o estado do grupo), **2. A música** (como copiar o link no
  YouTube, com botão "Colar" e a miniatura do vídeo quando o link está
  certo), **3. O minuto** (dar play, pausar e tocar em "Começar daqui", ou
  digitar) e **4. Pronto** (a música salva, com "Mudar o minuto", "Trocar a
  música" e "Tirar a música", com o disco da música girando e confete
  dourado ao salvar). Quem já tem música cai direto no passo 4. No passo 3
  o tempo fica em dois campos grandes (minuto e segundo), e "Começar daqui"
  pega o ponto onde o vídeo está pausado.
- **O disco do "Pronto"** tem no meio a foto de criança da pessoa (a
  primeira que a comissão colocou na aba Fotos de criança). A função
  `musicas` manda um link temporário (vale 1 dia) só da foto de quem entrou,
  nunca a de outra pessoa. Em grupo, ou para quem ainda não tem foto, vai a
  logo da turma.
- **O player volta para o minuto escolhido** quando o vídeo termina: tocar
  de novo começa dali, não do 0:00.
- **Vídeos que não tocam fora do YouTube** (a Vevo e algumas gravadoras
  bloqueiam): no lugar do player aparece a capa do vídeo com a explicação
  e o botão "Abrir no YouTube em 1:30". A música vale normalmente, porque o
  DJ toca direto do YouTube. Logo abaixo, o site mostra até 3 versões da
  mesma música que tocam aqui ("lyrics", "áudio"): a função `musicas`
  (`acao: 'alternativas'`) procura na página de busca do próprio YouTube,
  tira remix, cover, mix e vídeos longos, põe as com letra/áudio primeiro e
  confere no oEmbed quais tocam fora do YouTube. Tocar numa delas troca o
  link e leva ao passo 3 com o mesmo minuto, para conferir (em outra versão
  o começo pode mudar). Cada busca deixa uma linha nos logs da função. Como
  depende da página do YouTube, pode parar de achar se o YouTube mudar a
  página; aí aparece só "Não achamos outra versão".
- **Notificações em tela cheia** (`src/components/Popups.tsx`): uma de cada
  vez, no meio da tela. As confirmações das próprias ações ("Música
  salva!", "Convite enviado!") fecham sozinhas em ~2,5 s; as novidades que
  vêm dos colegas esperam um toque e têm um botão que leva ao passo certo:
  convite novo, alguém aceitou/recusou/decidiu descer sem grupo/entrou em
  outro grupo/saiu, grupo completo, grupo desfeito, música do grupo
  escolhida e lista fechada pela comissão. A página confere a cada 15 s
  (`novidades` em `src/pages/Musica.tsx`). Esc ou um toque fora fecha.
- **Um link só para a turma toda**, como a votação: o formando entra com o
  WhatsApp, e é o mesmo número da votação (quem já votou naquele celular
  entra direto; quem não está na lista escolhe o nome, como lá).
- **O link da música:** só do YouTube, colado do jeito que o botão
  "Compartilhar" dá: youtu.be, music.youtube.com, Shorts, link com `?t=`
  ou dentro de uma frase. Playlist é recusada com uma explicação, e link
  do Spotify também: o site pede para procurar a música no YouTube. (O
  Spotify foi aceito no começo e saiu, porque o player dele na página só
  tocava um trecho.) A regra fica em `lerLinkDaMusica`
  (`src/lib/musicas.ts`), e a função confere de novo; o banco também só
  aceita vídeo do YouTube.
- **O minuto:** dois campos, minuto e segundo. O vídeo aparece na página: o
  formando dá play, pausa onde quer e toca em "Começar daqui", e "Ouvir a
  partir de 1:30" confere. Um link que já traz o tempo (`?t=95`) preenche
  os campos sozinho.
- **O nome da música** vem do próprio YouTube (oEmbed) quando a música é
  salva. Um vídeo que não existe ou é privado é recusado.
- **Surpresa:** só a comissão vê as músicas. O formando vê só a dele, e um
  aviso (sem dizer de quem) se outro formando escolheu a mesma.
- **Aba Músicas** (`/comissao/musicas`): o link para mandar no grupo, quantos
  já escolheram e quem falta, e a lista de todos, cada um com "Ouvir" (já no
  minuto escolhido), "Editar" e "Tirar" — a comissão pode colocar a música de
  quem mandou pelo WhatsApp. "Copiar lista para o DJ" e "Baixar planilha
  (.csv)" levam uma linha por formando ou grupo, no formato
  `NOME DO FORMANDO/GRUPO - LINK DA MÚSICA - MINUTO` (o link do YouTube já
  abre no minuto). Escolhas iguais aparecem marcadas ("Mesma música de…").
- **Descer em grupo (até 3 pessoas, uma música só):** em "Vai descer em
  grupo?", o formando escolhe 1 ou 2 colegas e manda o convite. Cada
  convidado vê o convite quando entra em `/musica` e escolhe:
  - **Aceitar:** entra no grupo. Quando todos os convidados aceitam (e são
    pelo menos 2), o grupo fica completo e qualquer um escolhe a música do
    grupo. Enquanto o grupo está completo, a música de cada um fica de lado
    (não é apagada: se o grupo se desfizer, volta).
  - **Vou descer sem grupo:** quem convidou vê o aviso, mas o convite não é
    recusado: continua lá, e a pessoa ainda pode mudar de ideia e aceitar.
  - **Recusar:** quem convidou vê "Recusou" e pode chamar outra pessoa.

  Uma pessoa pode receber vários convites e escolhe qual aceitar; os outros
  continuam esperando (quem convidou vê que ela "entrou em outro grupo").
  Ela só fica em um grupo por vez. Quem criou o grupo pode chamar mais
  gente (até 3 no total), tirar um convite ou desfazer o grupo; os outros
  podem sair. As regras ficam no banco (`musica_*` em `musicas.sql`), com
  trava, então dois aceites ao mesmo tempo não colocam ninguém em dois
  grupos. Na aba **Músicas**, cada grupo completo aparece como uma linha só
  (e assim vai para a lista do DJ), e os grupos ainda se formando aparecem
  à parte, com quem falta responder. A comissão pode desfazer um grupo.
- **Fechar lista:** congela as escolhas da turma (por exemplo, quando a lista
  for para o DJ). A comissão continua podendo mexer. Começa aberta.

Para colocar no ar: rode `supabase/musicas.sql` no SQL Editor (depois do
`votacao.sql`) e publique a função com `supabase functions deploy musicas`.

## Fotos de criança (`/comissao/fotos-de-crianca`)

Um "drive" só da comissão para juntar a foto de criança de cada formando.
Os formandos mandam a foto para a comissão no WhatsApp, e a comissão coloca
cada uma no nome certo, na aba **Fotos de criança** da área da comissão.

- **Cada formando tem um cartão** com o botão "Adicionar foto". Dá para
  mandar mais de uma foto por formando, e várias de uma vez. Cada foto tem
  os botões de baixar e de excluir.
- **Sem salvar a foto antes:** dá para arrastar a foto direto para o cartão
  (do computador ou do WhatsApp instalado). Do WhatsApp Web o navegador não
  deixa a foto sair arrastando: aí é clicar com o botão direito na foto,
  "Copiar imagem", e tocar em "Colar" no cartão (ou clicar no cartão e
  apertar Ctrl+V). O botão "Colar" também funciona no celular, com a foto
  copiada.
- **Quem falta:** o topo mostra quantos já têm foto, e o filtro "Faltam"
  deixa só os que ainda não têm.
- **Baixar tudo:** "Baixar todas (.zip)" junta todas as fotos num arquivo
  só, cada uma com o nome do formando (`Bernardo Câmara.jpg`; com mais de
  uma, `Bernardo Câmara 1.jpg`, `Bernardo Câmara 2.jpg`). O .zip é montado
  no próprio navegador.
- **Fotos privadas:** são fotos da turma criança, então o bucket
  `fotos-infancia` é privado e a chave anon não lê nem envia nada nele. A
  função `infancia` confere o código e só então entrega links assinados
  (valem um dia) e links de envio. O arquivo vai do navegador direto para o
  Storage, sem passar pela função. Até 25MB por foto, só imagens (inclusive
  o `.heic` do iPhone).
- Não há tabela: os próprios arquivos são o registro, em
  `<slug do formando>/<id>.<extensão>`.

Para colocar no ar: rode `supabase/infancia.sql` no SQL Editor (depois do
`mesas.sql`) e publique a função com `supabase functions deploy infancia`.

## Prévia dos links (WhatsApp, iMessage, Telegram…)

O cartão que aparece quando alguém cola um link do site vem das tags
`og:*` do bloco `<!-- previa -->` em `index.html`: título, descrição e a
imagem `public/previas/turma-32.jpg`.

O link da música (`/musica`) tem imagem própria, `public/previas/musica.jpg`,
com notas musicais e "Clique aqui para escolher".

O link pessoal de cada formando (`/mesas/<link>`) mostra o nome e a imagem
dele. Como os apps montam a prévia sem rodar o JavaScript do site, quem
faz isso é o `middleware.ts`, na raiz do projeto, que roda na Vercel:

- **Robôs de prévia:** o middleware pergunta à função `mesas` de quem é o
  link e troca o bloco pela versão com o nome e com
  `public/previas/mesas/<slug>.jpg`.
- **Pessoas abrindo o link:** passam direto, sem consulta nenhuma.
- **Qualquer erro:** o link continua funcionando, com a prévia geral.

As imagens são geradas por `scripts/gerar-previas.mjs`, a partir de
`src/lib/formandos.ts`. Se a lista de formandos mudar, rode de novo:

```bash
node scripts/gerar-previas.mjs          # precisa do Playwright instalado
node scripts/gerar-previas.mjs musica   # só a imagem da música
```

O WhatsApp guarda a prévia de cada endereço por um tempo. Para conferir uma
mudança, use um link que ainda não foi enviado, ou acrescente `?1` no fim.

## Conteúdo que a comissão edita no código

- **Perguntas frequentes**: a lista `DUVIDAS` no topo de `src/pages/Baile.tsx`.
  Só entram ali respostas já fechadas com a casa de festas — estacionamento,
  horário de encerramento e cardápio ficaram de fora justamente porque ainda
  não estão definidos.
- **Traje e dicas**: a mesma página, seção `#traje`.
- **Formandos**: `src/lib/formandos.ts`. Se a lista mudar, atualize também o `insert into public.convidados_formando` em `supabase/mesas.sql` (os nomes precisam ser idênticos) e gere de novo as imagens de prévia (`node scripts/gerar-previas.mjs`).
- **Data e hora do countdown**: `src/lib/countdown.ts`.

## Estrutura

```
src/
  components/   # Badge, Button, Card, Input, Select, NavBar, Dialog, etc.
                 # (porte 1:1 do design system em ../project/_ds)
  pages/        # Home, Baile, Turma, Album, Mesas, Votacao, Musica (formandos) e
                 # Comissao (a área da comissão, com as abas: Votacao,
                 # Mesas, Infancia e o álbum e mensagens)
  lib/          # Supabase client, countdown, formandos, hooks de motion/scroll
supabase/
  schema.sql                        # tabelas + RLS
  mesas.sql                         # mapa das mesas (rodar depois do schema.sql)
  functions/committee-data/index.ts # Edge Function da área da comissão
  functions/mesas/index.ts          # Edge Function do mapa das mesas
  votacao.sql                       # votação (rodar depois do mesas.sql)
  functions/votacao/index.ts        # Edge Function da votação
  infancia.sql                      # fotos de criança (rodar depois do mesas.sql)
  functions/infancia/index.ts       # Edge Function das fotos de criança
  musicas.sql                       # música da descida (rodar depois do votacao.sql)
  functions/musicas/index.ts        # Edge Function das músicas
```

> A Edge Function é publicada à parte (`supabase functions deploy
> committee-data`): um `git push` atualiza o site, mas não ela.

## Loja de adesivos (`/adesivos`)

Cada formando entra com o WhatsApp (o mesmo da votação e da música) e
escolhe quantos quer de cada modelo de adesivo para distribuir no baile.

- **Os modelos à venda** são cadastrados pela comissão, na aba Adesivos:
  imagem, nome e descrição. Dá para editar, mudar a ordem, esconder
  e apagar (só quem nenhum pedido tem; para os outros, esconder).
- **"Você criança"** já vem cadastrado: é a foto de criança de cada formando
  (a que a comissão colocou na aba Fotos de criança) por baixo da moldura
  `public/assets/adesivo-crianca-moldura.webp` — o modelo da comissão com o
  círculo da foto recortado. Cada formando só vê o seu. Na aba Adesivos, a
  comissão vê o de todo mundo e baixa um por um ou todos num .zip, em PNG no
  tamanho do modelo (1181 × 1181).
- **Enquadramento da foto**: a parte da foto que aparece no círculo pode ser
  ajustada (arrastar e zoom) pelo próprio formando, no cartão do adesivo
  ("Ajustar foto"), e pela comissão, na lista de adesivos de criança
  ("Ajustar"). Fica salvo em `enquadramentos_infancia` e vale para a loja, os
  arquivos baixados e o PDF. Sem ajuste, uma foto em pé é cortada mais para
  cima, onde costuma estar o rosto.
- **Crie seu adesivo**: um editor na própria loja (`src/components/EditorAdesivo.tsx`,
  desenho em `src/lib/criacao.ts`). O formando monta um adesivo redondo com a
  foto de criança dele, a logo da 32 (grafite ou lisa, com cor da sombra e do
  preenchimento), a assinatura dele, textos (9 fontes, contorno, texto curvo)
  e formas (estrela, coração, coroa, raio…), em qualquer cor (inclusive
  arco-íris), sobre um fundo de cor, degradê, arco-íris ou muro, com borda.
  Arrasta para mover, puxa o canto dourado para aumentar e girar, a bolinha
  azul em cima de um texto para curvá-lo (ou os botões de curvatura), desfaz.
  A assinatura entra em versão vetorial (`public/assets/assinaturas/*.svg`,
  geradas dos PNG por `scripts/vetorizar-assinaturas.py`), nítida em qualquer
  tamanho.
  Salvo, vira um adesivo só dele (`modelos_adesivos.dono`), com o projeto
  guardado (`design`) para editar depois; ele escolhe a quantidade como nos
  outros. A comissão vê todos em "Criações da turma", e eles entram nos
  pedidos e no PDF da gráfica. Até 10 por formando.
- **"Logo da Turma 32"** também já vem cadastrado, com a logo do próprio site
  (`/assets/logo-32.png`) e a cor da sombra e do preenchimento para escolher.
- **Cor personalizada**: quando a comissão sobe uma imagem, o site analisa as
  cores dela (`src/lib/cores.ts`) e sugere quais partes ficam legais em outra
  cor — no 32, a sombra azul e o preenchimento preto; o branco (a borda) e
  fotos não são sugeridos. A comissão marca as partes, dá um nome a cada uma
  (é o que a turma vê) e vê uma prévia. Na loja, o formando escolhe a cor de
  cada parte e pode pedir várias combinações. A lista para a gráfica separa
  por combinação, com o arquivo de cada uma.
- **Arquivo para a gráfica**: um PDF no tamanho real, folhas de 33 × 46 cm
  com margem de 3 cm, todos os adesivos com 6 cm (4 × 6 = 24 por folha), com
  linha de corte opcional (`src/lib/folhas.ts`). Todos são redondos: uma
  arte que não é (como o 32) vai encaixada inteira dentro do círculo, sobre
  branco, com folga para o corte (`src/lib/redondo.ts`) — e aparece assim
  também na loja.
- **Preço**: um só para todos os adesivos, que a comissão define na aba
  Adesivos. Enquanto estiver vazio, o site não mostra valor nenhum (os
  pedidos funcionam normalmente). A chave Pix fica em `PIX`, em
  `src/lib/adesivos.ts`, e só aparece quando há preço.
- Para ligar: rode `supabase/adesivos.sql` no SQL Editor (depois de
  `infancia.sql`) e publique a função com `supabase functions deploy adesivos`.

## Telão da formatura

`scripts/gerar-telao.mjs` monta o telão da cerimônia com os slides que a
turma fez (`scripts/telao-telas/01.webp` … `37.webp`, 1920×1080, na ordem em
que entram: os números dos arquivos são a ordem) e tudo o que vai no pendrive
para a casa de festas, em vários formatos, porque não sabemos o que o técnico
de lá usa. A lista das telas (nome de cada uma e, para o técnico, quando
entra) fica no topo do script. Para trocar um slide, substitua o arquivo com o
mesmo número; para incluir ou tirar, mexa nos arquivos e na lista
(`scripts/telao-lista.mjs`).

O vídeo da turma passa dentro do programa, na tela dele (logo depois do
slide 10), sozinho e com som. Ele é grande demais para ir dentro do arquivo:
no pendrive, o vídeo fica na mesma pasta do `ABRIR O TELÃO.html` com o nome
`VIDEO DA TURMA.mp4` (MP4 comum, H.264, que qualquer Chrome/Edge toca). Sem
o arquivo, a tela mostra o logo e a ajuda do programa avisa; dá também para
arrastar o vídeo para a janela. O nome e o lugar ficam em `VIDEO`, em
`scripts/telao-lista.mjs`.

Na descida da escada, a tela de cada formando (ou grupo) toca sozinha a
música que ele escolheu em `/musica`, já do trecho escolhido, e a música
abaixa e para ao passar de tela. Tudo na seta: na tela de um formando com a
música tocando, o primeiro "próxima" (seta, clique, passador) só abaixa a
música até ficar bem baixinha (ela continua tocando, por baixo da
apresentadora); o segundo passa para a próxima tela, que toca a dela alta (a
tecla M sobe a música de novo). As músicas ficam em
`scripts/telao-musicas/` e vão dentro do programa (e, como MP3 soltos na ordem da
descida, na pasta `musicas` do pacote, para o DJ); quem baixa é
`scripts/baixar-musicas.mjs`, num computador que acesse o YouTube (precisa de
`yt-dlp` e ffmpeg):

```bash
node scripts/baixar-musicas.mjs
```

Uma música baixada de outro jeito (a música inteira, qualquer formato) é
cortada do mesmo modo, com o código do YouTube que está na lista:

```bash
node scripts/baixar-musicas.mjs --cortar "caminho/musica.mp3" <código>
```

O código e o minuto de cada música estão na lista; se alguém trocar a música
no site, mude lá também e rode de novo.

| Arquivo (em `telao/`) | O que é |
| --- | --- |
| `ABRIR O TELÃO.html` | O "programa": abre com dois cliques em qualquer navegador, sem internet, fica em tela cheia e passa de tela com clique, espaço, setas ou passador de slides. Entre uma tela e outra o texto some e o próximo aparece sobre o fundo da turma (o primeiro slide, só com o fundo: `scripts/telao-telas/fundo.webp`); cada slide aparece exatamente como foi feito. Fontes, imagens e músicas vão dentro do arquivo; o vídeo da turma fica ao lado (`VIDEO DA TURMA.mp4`). A tecla C (ou o botão na ajuda) escolhe o monitor e a saída de som (Chrome/Edge), e a escolha fica guardada no computador. Na mesma janela dá para usar dois computadores, um para o telão e outro para o som: os dois abrem o mesmo arquivo e conversam pela internet, pelo Realtime do Supabase do site, num canal com o código de 4 dígitos que cada pacote traz. O do som segue o do telão (músicas, música baixinha, M, tela preta, vídeo). |
| `Telão Turma 32.pptx` / `.pdf` | As telas paradas, para PowerPoint ou leitor de PDF (sem música). |
| `telas/` | As telas paradas em JPG 1920×1080, numeradas na ordem. |
| `videos/` | Só com `--videos`: cada tela em MP4 Full HD (~1 minuto, para deixar repetindo), com a mesma animação. |
| `LEIA-ME.txt` | Instruções para o técnico e a ordem das telas. |
| `Telao-Turma-32.zip` | Tudo junto, para descompactar no pendrive. |

O programa tem um editor (Shift+E): dá para pôr textos por cima dos slides
(arrastar, redimensionar, mudar a cor), duplicar, apagar e reordenar telas. Os
slides em si não mudam lá: para isso, troque a imagem e gere de novo. "Salvar" baixa o novo `ABRIR O TELÃO.html`, que vai para o
pendrive no lugar do antigo. As telas paradas, o PDF, o PowerPoint e os
vídeos saem do próprio programa, então dá para gerá-los a partir do arquivo
editado:

```bash
node scripts/gerar-telao.mjs --de "caminho/ABRIR O TELÃO.html"
```

Para gerar de novo depois de mudar (segundos; precisa de Playwright, ffmpeg e
da fonte Inter Display instalada):

```bash
node scripts/gerar-telao.mjs
```

Com os vídeos MP4 também (uns 15 minutos):

```bash
node scripts/gerar-telao.mjs --videos
```

A pasta `telao/` não vai para o Git.
