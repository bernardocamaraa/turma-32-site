import { useEffect, useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { urlDaFoto, type Foto } from '../lib/supabase';

/** "agora", "há 5 min", "há 2 h" — or the clock time once it's old news. */
export function horaDaFoto(iso: string): string {
  const data = new Date(iso);
  const minutos = Math.round((Date.now() - data.getTime()) / 60000);
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  if (minutos < 6 * 60) return `há ${Math.round(minutos / 60)} h`;
  return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/**
 * Full-screen photo viewer for the album: tap a photo, see it large, go to
 * the next with the arrows, a swipe or the keyboard. The page behind stops
 * scrolling, focus stays inside and goes back to the photo that opened it.
 */
export function AlbumViewer({ fotos, indice, onIr, onFechar }: { fotos: Foto[]; indice: number; onIr: (indice: number) => void; onFechar: () => void }) {
  const foto = fotos[indice];
  const fechar = useRef<HTMLButtonElement | null>(null);
  const raiz = useRef<HTMLDivElement | null>(null);
  const toque = useRef<{ x: number; y: number } | null>(null);
  const tinhaFoco = useRef<Element | null>(null);

  const anterior = indice > 0 ? indice - 1 : null;
  const proxima = indice < fotos.length - 1 ? indice + 1 : null;

  useEffect(() => {
    tinhaFoco.current = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    fechar.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (tinhaFoco.current instanceof HTMLElement) tinhaFoco.current.focus({ preventScroll: true });
    };
  }, []);

  // Warm the neighbours so the next one is already there when asked for.
  useEffect(() => {
    for (const i of [anterior, proxima]) {
      if (i !== null) new Image().src = urlDaFoto(fotos[i].caminho);
    }
  }, [anterior, proxima, fotos]);

  function teclas(e: KeyboardEvent) {
    if (e.key === 'Escape') onFechar();
    else if (e.key === 'ArrowLeft' && anterior !== null) onIr(anterior);
    else if (e.key === 'ArrowRight' && proxima !== null) onIr(proxima);
    else if (e.key === 'Tab') {
      // Keep Tab inside the viewer.
      const itens = raiz.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (!itens?.length) return;
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    }
  }

  if (!foto) return null;

  return createPortal(
    <div
      ref={raiz}
      className="album-visor"
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${indice + 1} de ${fotos.length}`}
      onKeyDown={teclas}
      onTouchStart={(e) => {
        toque.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      }}
      onTouchEnd={(e) => {
        const inicio = toque.current;
        toque.current = null;
        if (!inicio) return;
        const dx = e.changedTouches[0].clientX - inicio.x;
        const dy = e.changedTouches[0].clientY - inicio.y;
        if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0 && proxima !== null) onIr(proxima);
          if (dx > 0 && anterior !== null) onIr(anterior);
        } else if (dy > 90 && dy > Math.abs(dx) * 1.4) {
          onFechar(); // pull down to dismiss
        }
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'max(12px, env(safe-area-inset-top)) var(--space-4) var(--space-3)' }}>
        <span style={{ fontSize: 'var(--fs-body-sm)', color: 'var(--text-muted)', paddingLeft: 'var(--space-3)' }} aria-live="polite">
          {indice + 1} de {fotos.length}
        </span>
        <button ref={fechar} type="button" className="album-visor-botao" aria-label="Fechar foto" onClick={onFechar}>
          <Icon name="x" size={20} />
        </button>
      </div>

      <div className="album-visor-palco" onClick={(e) => e.target === e.currentTarget && onFechar()}>
        {anterior !== null ? (
          <button type="button" className="album-visor-seta" style={{ left: 'var(--space-5)' }} aria-label="Foto anterior" onClick={() => onIr(anterior)}>
            <Icon name="chevron-left" size={26} />
          </button>
        ) : null}
        <img key={foto.id} src={urlDaFoto(foto.caminho)} alt={foto.legenda ?? `Foto da festa, ${horaDaFoto(foto.criado_em)}`} style={{ animation: 'om-fade-in 260ms var(--ease-out) both' }} />
        {proxima !== null ? (
          <button type="button" className="album-visor-seta" style={{ right: 'var(--space-5)' }} aria-label="Próxima foto" onClick={() => onIr(proxima)}>
            <Icon name="chevron-right" size={26} />
          </button>
        ) : null}
      </div>

      <div style={{ padding: 'var(--space-4) var(--space-6) max(20px, env(safe-area-inset-bottom))', textAlign: 'center', minHeight: 72 }}>
        {foto.legenda ? <p style={{ margin: 0, fontFamily: 'var(--font-mao)', fontWeight: 600, fontSize: 30, lineHeight: 1.1, color: 'var(--chalk-050)' }}>{foto.legenda}</p> : null}
        <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-faint)' }}>Enviada {horaDaFoto(foto.criado_em)}</span>
      </div>
    </div>,
    document.body,
  );
}
