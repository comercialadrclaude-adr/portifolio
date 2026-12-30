import { PastaDoPainel } from '@/lib/pasta/central';
import { FolderOpen } from 'lucide-react';
import { useEffect } from 'react';
import { useDadosLocais } from './dadosLocais';

/** Faixa do topo com a situação da pasta conectada na Central de links. */
export function AvisoPasta() {
  const estado = useDadosLocais((s) => s.estadoPasta);

  // "Pasta do painel encontrada" some sozinho; os outros avisos ficam até a situação mudar.
  useEffect(() => {
    if (estado?.tipo !== 'achou') return;
    const t = setTimeout(() => useDadosLocais.setState({ estadoPasta: null }), 8000);
    return () => clearTimeout(t);
  }, [estado]);

  if (!estado) return null;
  const carregar = estado.tipo === 'clique' || estado.tipo === 'erro';
  const central = estado.tipo === 'sem-pasta' || estado.tipo === 'erro';
  return (
    <div role="status" data-aviso-pasta={estado.tipo} className="bg-tint-brand">
      <div className="mx-auto flex max-w-page flex-col items-start sm:flex-row sm:items-center gap-x-3 gap-y-2 px-4 py-2 text-xs md:px-8">
        <FolderOpen size={14} aria-hidden className="hidden shrink-0 sm:block" />
        <span className="min-w-0 flex-1">
          {estado.tipo === 'clique'
            ? 'A pasta já está conectada na Central de links. O navegador pede um clique para liberar a leitura: escolha “Permitir em todas as visitas” e ela abre sozinha nas próximas vezes.'
            : estado.texto}
          {estado.tipo === 'sem-pasta' && ' Enquanto isso, o painel mostra os dados publicados.'}
        </span>
        {carregar && estado.nome && (
          <button
            type="button"
            data-pasta-carregar=""
            onClick={() => void useDadosLocais.getState().atualizarDaPasta()}
            className="shrink-0 rounded-md px-3 py-2 font-semibold"
            style={{ background: 'var(--net-extension)', color: 'var(--sidebar-bg)' }}
          >
            {`▶ Carregar a pasta “${estado.nome}”`}
          </button>
        )}
        {central && (
          <a
            href={PastaDoPainel.CENTRAL}
            className="shrink-0 font-medium underline underline-offset-2"
          >
            Abrir a Central de links
          </a>
        )}
      </div>
    </div>
  );
}
