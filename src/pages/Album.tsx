import { useEffect, useState } from 'react';
import { AlbumEnvio } from '../components/AlbumEnvio';
import { AlbumViewer, horaDaFoto } from '../components/AlbumViewer';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Carregando } from '../components/Carregando';
import { Icon } from '../components/Icon';
import { CountdownRow } from '../components/SectionHeading';
import { useCountdown } from '../lib/countdown';
import { useIsMobile } from '../lib/useViewport';
import { buscarAlbumAberto, buscarFotos, urlDaFoto, type Foto } from '../lib/supabase';

const POLL_MS = 30000;

const PASSOS = [
  { titulo: 'A comissão abre o álbum', texto: 'Na noite do baile, o envio é liberado para a turma toda.' },
  { titulo: 'Você manda suas fotos', texto: 'Tira na hora ou escolhe da galeria, sem cadastro nem login.' },
  { titulo: 'Todo mundo vê, ao vivo', texto: 'As fotos aparecem aqui na hora e ficam no ar até o fim da noite.' },
];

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
        padding: `var(--space-9) var(--gutter-page) ${aberto && mobile ? 'calc(var(--space-10) + env(safe-area-inset-bottom))' : 'var(--space-10)'}`,
        // `backwards`, not `both`: holding the end state would make <main> the
        // containing block of the fixed send bar and dialogs inside it.
        animation: 'om-fade-up 620ms var(--ease-out) backwards',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', marginBottom: 'var(--space-7)' }}>
        <span style={{ fontFamily: 'var(--font-core)', fontSize: 'var(--fs-label)', fontWeight: 600, letterSpacing: 'var(--tracking-label)', color: 'var(--accent)' }}>
          Álbum da festa
        </span>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 'var(--fs-display-3)', lineHeight: 'var(--lh-tight)', letterSpacing: 'var(--tracking-display)' }}>
          {aberto ? 'Ao vivo, agora' : 'O álbum abre na noite do baile'}
        </h1>
        <p style={{ margin: 0, fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-normal)', color: 'var(--text-muted)', maxWidth: '60ch' }}>
          {aberto
            ? 'Quem está na festa envia; todo mundo vê. O álbum fica no ar até o fim da noite.'
            : 'O envio de fotos funciona só durante a festa, e as fotos ficam disponíveis enquanto ela acontece.'}
        </p>
      </div>

      {!aberto ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          <Card variant="tagged" padding={0} style={{ overflow: 'hidden' }}>
            <div
              style={{
                background: 'var(--wall-600)',
                backgroundImage: 'url(/assets/wall-texture.png)',
                backgroundSize: '520px',
                animation: 'om-drift 120s linear infinite',
                position: 'relative',
                padding: 'var(--space-9) var(--space-6)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 'var(--space-5)',
                textAlign: 'center',
              }}
            >
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,rgba(10,10,12,.9),rgba(10,10,12,.6),rgba(10,10,12,.9))' }} />
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: 520,
                  height: 520,
                  margin: '-260px 0 0 -260px',
                  pointerEvents: 'none',
                  background: 'radial-gradient(circle,rgba(169,211,232,.13),rgba(169,211,232,0) 66%)',
                  animation: 'om-sheen 9s ease-in-out infinite',
                }}
              />
              <span style={{ position: 'relative', fontSize: 14, color: 'var(--text-faint)' }}>Falta</span>
              <div style={{ position: 'relative' }}>
                <CountdownRow {...countdown} size={mobile ? 36 : 48} />
              </div>
              <p style={{ position: 'relative', margin: 0, maxWidth: '44ch', fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-normal)', color: 'var(--text-muted)' }}>
                Quando a comissão abrir, o botão de enviar foto aparece aqui. Pode deixar esta página salva no celular.
              </p>
            </div>
          </Card>

          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: mobile ? '1fr' : 'repeat(3,1fr)', gap: 'var(--space-4)' }}>
            {PASSOS.map((p, i) => (
              <li key={p.titulo}>
                <Card padding="var(--space-6)" style={{ height: '100%', boxSizing: 'border-box' }}>
                  <div style={{ display: 'flex', flexDirection: mobile ? 'row' : 'column', alignItems: mobile ? 'flex-start' : 'flex-start', gap: 'var(--space-4)' }}>
                    <span
                      aria-hidden
                      style={{ flex: '0 0 auto', display: 'grid', placeItems: 'center', width: 36, height: 36, borderRadius: '50%', background: 'rgba(169,211,232,.14)', color: 'var(--accent)', fontWeight: 600 }}
                    >
                      {i + 1}
                    </span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      <span style={{ fontSize: 'var(--fs-body)', fontWeight: 600 }}>{p.titulo}</span>
                      <span style={{ fontSize: 'var(--fs-body-sm)', lineHeight: 'var(--lh-normal)', color: 'var(--text-muted)' }}>{p.texto}</span>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-5)', marginBottom: 'var(--space-6)', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
              <span className="album-ao-vivo">Ao vivo na festa</span>
              <span style={{ fontSize: 14, color: 'var(--text-faint)' }} aria-live="polite">
                {fotos.length === 0 ? 'Nenhuma foto ainda' : `${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}`}
              </span>
            </div>
            {!mobile ? botaoEnviar : null}
          </div>

          {fotos.length === 0 ? (
            <Card padding="var(--space-9) var(--space-6)" style={{ borderStyle: 'dashed', borderColor: 'var(--stroke-muted)', background: 'transparent', textAlign: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-4)' }}>
                <span aria-hidden style={{ display: 'grid', placeItems: 'center', width: 72, height: 72, borderRadius: '50%', background: 'rgba(169,211,232,.12)', color: 'var(--accent)' }}>
                  <Icon name="camera" size={32} />
                </span>
                <span style={{ fontSize: 'var(--fs-h4)', fontWeight: 600, letterSpacing: 'var(--tracking-normal)' }}>O álbum está vazio</span>
                <span style={{ maxWidth: '34ch', fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-normal)', color: 'var(--text-muted)' }}>Seja o primeiro a mandar uma foto da festa.</span>
              </div>
            </Card>
          ) : (
            <ul className="album-grade" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {fotos.map((foto) => (
                <li key={foto.id}>
                  <FotoMiniatura foto={foto} onAbrir={() => setVendoId(foto.id)} />
                </li>
              ))}
            </ul>
          )}

          {mobile ? <div className="album-envio-fixo">{botaoEnviar}</div> : null}
        </>
      )}

      {enviando ? <AlbumEnvio onFechar={() => setEnviando(false)} onEnviado={atualizar} /> : null}
      {indiceVendo >= 0 ? <AlbumViewer fotos={fotos} indice={indiceVendo} onIr={(i) => setVendoId(fotos[i].id)} onFechar={() => setVendoId(null)} /> : null}
    </main>
  );
}

function FotoMiniatura({ foto, onAbrir }: { foto: Foto; onAbrir: () => void }) {
  const [carregada, setCarregada] = useState(false);
  return (
    <button
      type="button"
      className={`album-foto${carregada ? ' carregada' : ''}`}
      // Reserves a portrait-ish slot until the picture arrives, so the
      // columns don't jump around while a page of photos loads.
      style={carregada ? undefined : { aspectRatio: '4 / 5' }}
      aria-label={foto.legenda ? `Abrir foto: ${foto.legenda}` : `Abrir foto enviada ${horaDaFoto(foto.criado_em)}`}
      onClick={onAbrir}
    >
      <img
        src={urlDaFoto(foto.caminho)}
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={() => setCarregada(true)}
        onError={() => setCarregada(true)}
      />
      {foto.legenda ? <span className="album-foto-legenda">{foto.legenda}</span> : null}
    </button>
  );
}
