import '@fontsource/caveat/latin-600.css';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { AlbumEnvio } from '../components/AlbumEnvio';
import { AlbumViewer } from '../components/AlbumViewer';
import { Button } from '../components/Button';
import { Carregando } from '../components/Carregando';
import { Icon } from '../components/Icon';
import { CountdownRow } from '../components/SectionHeading';
import { useCountdown } from '../lib/countdown';
import { useIsMobile } from '../lib/useViewport';
import { buscarAlbumAberto, buscarFotos, urlDaFoto, type Foto } from '../lib/supabase';

const POLL_MS = 30000;

const PASSOS = [
  { titulo: 'A comissão abre o álbum', texto: 'Na noite do baile, o envio é liberado para a turma toda.', giro: -2.2, fita: 'ouro' },
  { titulo: 'Você manda suas fotos', texto: 'Tira na hora ou escolhe da galeria, sem cadastro nem login.', giro: 1.6, fita: '' },
  { titulo: 'Todo mundo vê, ao vivo', texto: 'As fotos aparecem aqui na hora e ficam no ar até o fim da noite.', giro: -1.2, fita: 'giz' },
];

/** The same photo always lands at the same slight angle (and gets the same tape). */
function acaso(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return {
    giro: (((h % 97) / 97 - 0.5) * 5).toFixed(2) + 'deg',
    fita: (((((h >>> 7) % 89) / 89) - 0.5) * 14).toFixed(1) + 'deg',
    cor: ['', 'ouro', 'giz'][h % 3],
  };
}

type Pagina = { chave: string; titulo: string; fotos: Foto[] };

/** Photos (newest first) grouped by the hour they were sent, like the pages of the night. */
function paginas(fotos: Foto[]): Pagina[] {
  const hoje = new Date().toDateString();
  const mapa = new Map<string, Pagina>();
  for (const f of fotos) {
    const d = new Date(f.criado_em);
    const chave = `${d.toDateString()}-${d.getHours()}`;
    let pagina = mapa.get(chave);
    if (!pagina) {
      const dia = d.toDateString() === hoje ? '' : ` · ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
      pagina = { chave, titulo: `${String(d.getHours()).padStart(2, '0')}h${dia}`, fotos: [] };
      mapa.set(chave, pagina);
    }
    pagina.fotos.push(f);
  }
  return [...mapa.values()];
}

export function Album() {
  const countdown = useCountdown();
  const mobile = useIsMobile();
  const [aberto, setAberto] = useState<boolean | null>(null);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [vendoId, setVendoId] = useState<string | null>(null);

  async function atualizar() {
    const [valorAberto, listaFotos] = await Promise.all([buscarAlbumAberto(), buscarFotos()]);
    setAberto(valorAberto);
    setFotos(listaFotos);
  }

  useEffect(() => {
    let ativo = true;
    async function checar() {
      // A phone left on this page during the party shouldn't keep asking
      // while the screen is off or the tab is in the background.
      if (document.hidden) return;
      try {
        const [valorAberto, listaFotos] = await Promise.all([buscarAlbumAberto(), buscarFotos()]);
        if (ativo) {
          setAberto(valorAberto);
          setFotos(listaFotos);
        }
      } catch (e) {
        console.error(e);
        if (ativo) setAberto((atual) => atual ?? false);
      }
    }
    checar();
    // The committee flips this from another device, and other guests upload
    // from theirs — polling is the simplest way for a phone sitting on the
    // album page during the party to pick up either change.
    const id = setInterval(checar, POLL_MS);
    document.addEventListener('visibilitychange', checar);
    return () => {
      ativo = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', checar);
    };
  }, []);

  const grupos = useMemo(() => paginas(fotos), [fotos]);

  if (aberto === null) return <Carregando tela texto="Abrindo o álbum…" />;

  const indiceVendo = vendoId ? fotos.findIndex((f) => f.id === vendoId) : -1;
  const botaoEnviar = (
    <Button size={mobile ? 'lg' : 'md'} fullWidth={mobile} iconLeft={<Icon name="camera" size={18} />} onClick={() => setEnviando(true)}>
      Enviar foto
    </Button>
  );

  return (
    <main
      style={{
        maxWidth: 'var(--maxw-page)',
        margin: '0 auto',
        padding: `var(--space-8) var(--gutter-page) ${aberto && mobile ? 'calc(var(--space-10) + env(safe-area-inset-bottom))' : 'var(--space-10)'}`,
        // `backwards`, not `both`: holding the end state would make <main> the
        // containing block of the fixed send bar and dialogs inside it.
        animation: 'om-fade-up 620ms var(--ease-out) backwards',
      }}
    >
      {/* A capa */}
      <header className="album-capa">
        <span className="album-lombada" aria-hidden />
        <div className="album-capa-conteudo">
          <img className="album-capa-logo" src="/assets/logo-32.png" alt="" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', alignItems: 'flex-start', minWidth: 0 }}>
            <span style={{ fontSize: 'var(--fs-label)', fontWeight: 600, letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--gild-300)' }}>
              Turma 32 · Formatura 2026
            </span>
            <h1
              className="texto-ouro"
              style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'var(--fs-display-3)', lineHeight: 'var(--lh-tight)', letterSpacing: 'var(--tracking-display)' }}
            >
              {aberto ? 'Álbum da festa' : 'O álbum abre na noite do baile'}
            </h1>
            <p style={{ margin: 0, fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-normal)', color: 'var(--text-muted)', maxWidth: '46ch' }}>
              {aberto
                ? 'Quem está na festa envia; todo mundo vê. As fotos ficam coladas aqui até o fim da noite.'
                : 'O envio de fotos funciona só durante a festa, e as fotos ficam disponíveis enquanto ela acontece.'}
            </p>
            {aberto ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap', marginTop: 'var(--space-3)', width: mobile ? '100%' : undefined }}>
                {!mobile ? <Button variant="gild" size="lg" iconLeft={<Icon name="camera" size={18} />} onClick={() => setEnviando(true)}>Enviar foto</Button> : null}
                <span className="album-ao-vivo">Ao vivo na festa</span>
                <span style={{ fontSize: 14, color: 'var(--text-faint)' }} aria-live="polite">
                  {fotos.length === 0 ? 'Nenhuma foto ainda' : `${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}`}
                </span>
              </div>
            ) : (
              <div style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <span style={{ fontSize: 14, color: 'var(--text-faint)' }}>Falta</span>
                <CountdownRow {...countdown} size={mobile ? 34 : 44} />
              </div>
            )}
          </div>
        </div>
      </header>

      {!aberto ? (
        <>
          <ol style={{ listStyle: 'none', margin: 0, padding: '12px 4px 0', display: 'grid', gridTemplateColumns: mobile ? '1fr' : 'repeat(3,1fr)', gap: mobile ? 'var(--space-7)' : 'var(--space-8)' }}>
            {PASSOS.map((p) => (
              <li key={p.titulo}>
                <div className="album-papel" style={{ '--giro': `${p.giro}deg` } as CSSProperties}>
                  <span className={`album-fita ${p.fita}`} aria-hidden />
                  <h3>{p.titulo}</h3>
                  <p>{p.texto}</p>
                </div>
              </li>
            ))}
          </ol>
          <p style={{ margin: 'var(--space-8) 0 0', textAlign: 'center', fontSize: 'var(--fs-body-sm)', color: 'var(--text-faint)' }}>
            Pode deixar esta página salva no celular: quando a comissão abrir, o botão de enviar aparece aqui.
          </p>
        </>
      ) : (
        <div className="album-pagina">
          {fotos.length === 0 ? (
            <div className="album-vazio">
              <button type="button" className="album-foto" style={{ '--giro': '-2.5deg' } as CSSProperties} onClick={() => setEnviando(true)} aria-label="Enviar a primeira foto">
                <span className="album-fita" aria-hidden />
                <span className="album-foto-quadro">
                  <Icon name="camera" size={44} />
                </span>
                <span className="album-foto-nota"><span>Cola aqui a primeira foto!</span></span>
              </button>
            </div>
          ) : (
            grupos.map((g) => (
              <section key={g.chave} aria-label={`Fotos das ${g.titulo}`}>
                <h2 className="album-hora">
                  {g.titulo}
                  <small>{g.fotos.length === 1 ? '1 foto' : `${g.fotos.length} fotos`}</small>
                </h2>
                <ul className="album-grade">
                  {g.fotos.map((foto) => (
                    <li key={foto.id}>
                      <FotoRevelada foto={foto} onAbrir={() => setVendoId(foto.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}

      {aberto && mobile ? <div className="album-envio-fixo">{botaoEnviar}</div> : null}
      {enviando ? <AlbumEnvio onFechar={() => setEnviando(false)} onEnviado={atualizar} /> : null}
      {indiceVendo >= 0 ? <AlbumViewer fotos={fotos} indice={indiceVendo} onIr={(i) => setVendoId(fotos[i].id)} onFechar={() => setVendoId(null)} /> : null}
    </main>
  );
}

/** One print on the page: cream border, tape, a few degrees off, caption in handwriting. */
function FotoRevelada({ foto, onAbrir }: { foto: Foto; onAbrir: () => void }) {
  const [carregada, setCarregada] = useState(false);
  const acasoDaFoto = useMemo(() => acaso(foto.id), [foto.id]);
  const hora = new Date(foto.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <button
      type="button"
      className={`album-foto${carregada ? ' carregada' : ''}`}
      style={{ '--giro': acasoDaFoto.giro, '--fita': acasoDaFoto.fita } as CSSProperties}
      aria-label={foto.legenda ? `Abrir foto: ${foto.legenda}` : `Abrir foto enviada às ${hora}`}
      onClick={onAbrir}
    >
      <span className={`album-fita ${acasoDaFoto.cor}`} aria-hidden />
      <span className="album-foto-quadro">
        <img src={urlDaFoto(foto.caminho)} alt="" loading="lazy" decoding="async" onLoad={() => setCarregada(true)} onError={() => setCarregada(true)} />
      </span>
      <span className={`album-foto-nota${foto.legenda ? '' : ' so-hora'}`}><span>{foto.legenda || hora}</span></span>
    </button>
  );
}
