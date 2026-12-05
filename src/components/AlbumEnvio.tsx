import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { Input } from './Input';
import { enviarFoto } from '../lib/supabase';

const TAMANHO_MAXIMO = 10 * 1024 * 1024;
const MAXIMO_POR_VEZ = 10;

type Item = { id: string; arquivo: File; url: string; estado: 'espera' | 'enviando' | 'ok' | 'erro' };

const ehImagem = (f: File) => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * The "send photos" sheet. Two big choices up front — take a photo now, or
 * pick from the gallery (several at once) — then a row of previews you can
 * trim, an optional caption, and one button. Photos go up one after the
 * other with a visible "2 de 5", and any that fail stay put to try again.
 */
export function AlbumEnvio({ onFechar, onEnviado }: { onFechar: () => void; onEnviado: () => Promise<void> | void }) {
  const [itens, setItens] = useState<Item[]>([]);
  const [legenda, setLegenda] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [terminou, setTerminou] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const camera = useRef<HTMLInputElement | null>(null);
  const galeria = useRef<HTMLInputElement | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  function adicionar(lista: FileList | File[] | null) {
    const arquivos = Array.from(lista ?? []);
    if (!arquivos.length) return;
    const imagens = arquivos.filter(ehImagem);
    const leves = imagens.filter((f) => f.size <= TAMANHO_MAXIMO);
    const vaga = Math.max(0, MAXIMO_POR_VEZ - itens.length);
    const aceitas = leves.slice(0, vaga);

    const avisos: string[] = [];
    if (imagens.length < arquivos.length) avisos.push('Só dá pra enviar fotos.');
    const pesadas = imagens.length - leves.length;
    if (pesadas) avisos.push(`${pesadas === 1 ? '1 foto passa' : `${pesadas} fotos passam`} de 10 MB e ${pesadas === 1 ? 'ficou' : 'ficaram'} de fora.`);
    if (leves.length > vaga) avisos.push(`O máximo é ${MAXIMO_POR_VEZ} fotos por vez — manda o resto em seguida.`);
    setAviso(avisos.length ? avisos.join(' ') : null);

    if (!aceitas.length) return;
    const novos = aceitas.map<Item>((arquivo) => {
      const url = URL.createObjectURL(arquivo);
      urls.current.push(url);
      return { id: crypto.randomUUID(), arquivo, url, estado: 'espera' };
    });
    setTerminou(false);
    setItens((atuais) => [...atuais, ...novos]);
  }

  function tirar(id: string) {
    setItens((atuais) => atuais.filter((i) => i.id !== id));
  }

  function soltar(e: DragEvent) {
    e.preventDefault();
    setArrastando(false);
    adicionar(e.dataTransfer.files);
  }

  function marcar(id: string, estado: Item['estado']) {
    setItens((atuais) => atuais.map((i) => (i.id === id ? { ...i, estado } : i)));
  }

  async function enviar() {
    const fila = itens.filter((i) => i.estado !== 'ok');
    if (!fila.length) return;
    setEnviando(true);
    setAviso(null);
    let falhas = 0;
    for (const item of fila) {
      marcar(item.id, 'enviando');
      try {
        await enviarFoto(item.arquivo, legenda);
        marcar(item.id, 'ok');
      } catch (e) {
        console.error(e);
        falhas += 1;
        marcar(item.id, 'erro');
      }
    }
    try {
      await onEnviado();
    } catch (e) {
      console.error(e);
    }
    setEnviando(false);
    if (falhas === 0) setTerminou(true);
    else setAviso(`${plural(falhas, 'foto não foi enviada', 'fotos não foram enviadas')}. Confira a conexão (ou se a comissão fechou o álbum) e toque em tentar de novo.`);
  }

  function maisFotos() {
    setItens([]);
    setLegenda('');
    setTerminou(false);
    setAviso(null);
  }

  const pendentes = itens.filter((i) => i.estado !== 'ok');
  const enviadas = itens.length - pendentes.length;
  const comFalha = itens.some((i) => i.estado === 'erro');

  const fechar = () => {
    if (!enviando) onFechar();
  };

  return (
    <Dialog
      open
      width={480}
      eyebrow="Álbum da festa"
      title={terminou ? (itens.length === 1 ? 'Foto no álbum!' : 'Fotos no álbum!') : 'Enviar fotos'}
      onClose={fechar}
      footer={
        terminou ? (
          <>
            <Button variant="secondary" onClick={maisFotos}>
              Enviar mais
            </Button>
            <Button onClick={onFechar}>Ver o álbum</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" disabled={enviando} onClick={onFechar}>
              Cancelar
            </Button>
            <Button disabled={!pendentes.length} carregando={enviando} iconLeft={comFalha && !enviando ? <Icon name="retry" size={16} /> : undefined} onClick={enviar}>
              {enviando
                ? `Enviando ${Math.min(enviadas + 1, itens.length)} de ${itens.length}…`
                : comFalha
                  ? 'Tentar de novo'
                  : pendentes.length > 1
                    ? `Enviar ${pendentes.length} fotos`
                    : 'Enviar foto'}
            </Button>
          </>
        )
      }
    >
      {terminou ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-4)', padding: 'var(--space-5) 0', textAlign: 'center' }}>
          <span aria-hidden style={{ display: 'grid', placeItems: 'center', width: 64, height: 64, borderRadius: '50%', background: 'rgba(127,185,138,.16)', color: 'var(--state-ok)' }}>
            <Icon name="check" size={30} />
          </span>
          <span>{itens.length === 1 ? 'Sua foto já está no álbum' : `${itens.length} fotos já estão no álbum`}, e todo mundo da festa consegue ver. Ela fica no ar até o fim da noite.</span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
            <button type="button" className="album-escolha" style={itens.length ? { minHeight: 88 } : undefined} disabled={enviando} onClick={() => camera.current?.click()}>
              <Icon name="camera" size={26} />
              Tirar foto
            </button>
            <button
              type="button"
              className={`album-escolha${arrastando ? ' arrastando' : ''}`}
              style={itens.length ? { minHeight: 88 } : undefined}
              disabled={enviando}
              onClick={() => galeria.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setArrastando(true);
              }}
              onDragLeave={() => setArrastando(false)}
              onDrop={soltar}
            >
              <Icon name="image-plus" size={26} />
              Da galeria
              {!itens.length ? <small>pode escolher várias</small> : null}
            </button>
          </div>
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ''; }} />
          <input ref={galeria} type="file" accept="image/*" multiple hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ''; }} />

          {itens.length ? (
            <>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(88px,1fr))', gap: 'var(--space-3)' }}>
                {itens.map((item) => (
                  <li key={item.id} className="album-previa">
                    <img src={item.url} alt="" />
                    {item.estado === 'enviando' ? (
                      <span className="album-previa-estado" aria-label="Enviando">
                        <span className="roda roda-grande" style={{ fontSize: 26 }} />
                      </span>
                    ) : item.estado === 'ok' ? (
                      <span className="album-previa-estado" style={{ color: 'var(--state-ok)' }} aria-label="Enviada">
                        <Icon name="check" size={24} />
                      </span>
                    ) : item.estado === 'erro' ? (
                      <span className="album-previa-estado" style={{ color: 'var(--state-error)', fontSize: 12, fontWeight: 600 }}>
                        Falhou
                      </span>
                    ) : null}
                    {!enviando && item.estado !== 'ok' ? (
                      <button type="button" className="album-previa-tirar" aria-label="Tirar essa foto" onClick={() => tirar(item.id)}>
                        <Icon name="x" size={14} />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <Input
                label={itens.length > 1 ? 'Legenda (opcional, vale para todas)' : 'Legenda (opcional)'}
                placeholder="Diz alguma coisa sobre a foto"
                maxLength={140}
                disabled={enviando}
                value={legenda}
                onChange={(e) => setLegenda(e.target.value)}
              />
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 'var(--fs-body-sm)', textAlign: 'center', color: 'var(--text-faint)' }}>Fotos de até 10 MB. Aparecem no álbum assim que forem enviadas.</p>
          )}

          {aviso ? (
            <span role="alert" style={{ fontSize: 'var(--fs-body-sm)', color: comFalha ? 'var(--state-error)' : 'var(--state-warn)' }}>
              {aviso}
            </span>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
