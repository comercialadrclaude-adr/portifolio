// Dados lidos da pasta do usuário. Quando há dados locais, o painel usa eles no lugar dos arquivos
// publicados em public/data/. Tudo fica neste navegador: nada é enviado a servidor algum.

import { create } from 'zustand';
import {
  deLista,
  ErroPasta,
  impressao,
  listarPasta,
  nomesUnicos,
  type ArquivoPasta,
  type HandlePasta,
} from '@/lib/pasta/arquivos';
import {
  esquecerResultado,
  guardarResultado,
  lerPasta,
  lerResultado,
  type OrigemDados,
  type ResultadoSalvo,
} from '@/lib/pasta/armazenamento';
import { PastaDoPainel, type EstadoPasta } from '@/lib/pasta/central';
import { processar } from '@/lib/pasta/cliente';
import type { ResumoPipeline } from '@/lib/pasta/pipeline';

export type Trabalho =
  | { status: 'ocioso' }
  | { status: 'lendo'; mensagem: string }
  | { status: 'erro'; mensagem: string };

interface Estado {
  /** Muda a cada troca de fonte (publicada ↔ pasta): quem lê dados refaz a leitura. */
  versao: number;
  /** Conteúdo dos arquivos de dados da pasta; `null` = usando os dados publicados. */
  textos: Record<string, string> | null;
  origem: OrigemDados | null;
  resumo: ResumoPipeline | null;
  trabalho: Trabalho;
  /** Mensagem informativa da última tentativa (ex.: "a pasta não mudou"). */
  aviso: string | null;
  /** Havia dados guardados de uma versão anterior do painel; é preciso ler a pasta de novo. */
  desatualizado: boolean;
  /** Nome da pasta em uso: a do painel ou, antes da leitura, a conectada na Central de links. */
  pastaLembrada: string | null;
  /** Situação da pasta da Central de links, para o aviso no topo. `null` = nada a mostrar. */
  estadoPasta: EstadoPasta | null;

  restaurar: () => Promise<void>;
  /** Ao abrir: lê a pasta da Central sozinho ou espera um clique para liberar a leitura. */
  iniciarPasta: () => Promise<void>;
  atualizarDaPasta: (forcar?: boolean) => Promise<void>;
  importarArquivos: (arquivos: File[]) => Promise<void>;
  voltarAosPublicados: () => Promise<void>;
}

const INICIAL = {
  versao: 0,
  textos: null,
  origem: null,
  resumo: null,
  trabalho: { status: 'ocioso' } as Trabalho,
  aviso: null,
  desatualizado: false,
  pastaLembrada: null,
  estadoPasta: null as EstadoPasta | null,
};

export const suportaConexaoDePasta = () => PastaDoPainel.suporta();

// Quem escolheu "Voltar aos dados publicados" continua neles ao reabrir, até pedir para ler a pasta.
const SO_PUBLICADOS = 'painel-r4:so-publicados';
const soPublicados = () => {
  try {
    return localStorage.getItem(SO_PUBLICADOS) === '1';
  } catch {
    return false;
  }
};
const marcarSoPublicados = (sim: boolean) => {
  try {
    if (sim) localStorage.setItem(SO_PUBLICADOS, '1');
    else localStorage.removeItem(SO_PUBLICADOS);
  } catch {
    // sem armazenamento: vale só nesta visita
  }
};

/** Nome da origem quando os arquivos foram escolhidos soltos (sem uma pasta). */
const NOME_ARQUIVOS = 'Arquivos selecionados';

/** Como chamar a origem na tela: "Pasta “Interior”" ou "Arquivos selecionados". */
export function rotuloOrigem(o: OrigemDados): string {
  return o.nome === NOME_ARQUIVOS ? NOME_ARQUIVOS : `Pasta “${o.nome}”`;
}

/** "da pasta “Interior”" ou "dos arquivos selecionados", para frases corridas. */
export function origemEmFrase(o: OrigemDados): string {
  return o.nome === NOME_ARQUIVOS ? 'dos arquivos selecionados' : `da pasta “${o.nome}”`;
}

// --- Endereços temporários para o mapa (o MapLibre busca as camadas por URL) -------------------
const urls = new Map<string, string>();

function soltarUrls() {
  for (const u of urls.values()) URL.revokeObjectURL(u);
  urls.clear();
}

/** Endereço (blob:) de um arquivo de dados da pasta; `null` se ele não existe nos dados locais. */
export function urlLocal(arquivo: string): string | null {
  const texto = useDadosLocais.getState().textos?.[arquivo];
  if (texto === undefined) return null;
  let url = urls.get(arquivo);
  if (!url) {
    url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    urls.set(arquivo, url);
  }
  return url;
}

// ----------------------------------------------------------------------------------------------

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const useDadosLocais = create<Estado>()((set, get) => {
  function aplicar(r: ResultadoSalvo) {
    soltarUrls();
    set((s) => ({
      versao: s.versao + 1,
      textos: r.arquivos,
      origem: r.origem,
      resumo: r.resumo,
      trabalho: { status: 'ocioso' },
      desatualizado: false,
      aviso: null,
    }));
  }

  async function processarLista(lista: ArquivoPasta[], origem: Pick<OrigemDados, 'nome' | 'via'>) {
    if (lista.length === 0) {
      set({
        trabalho: {
          status: 'erro',
          mensagem: 'Nenhum arquivo KMZ ou KML encontrado. Confira se escolheu a pasta certa.',
        },
      });
      return;
    }
    set({ aviso: null, trabalho: { status: 'lendo', mensagem: 'Preparando…' } });
    try {
      const saida = await processar(nomesUnicos(lista), {
        aoProgredir: (mensagem) => set({ trabalho: { status: 'lendo', mensagem } }),
      });
      const resultado: ResultadoSalvo = {
        assinatura: __PIPELINE_ASSINATURA__,
        origem: {
          ...origem,
          lidoEm: new Date().toISOString(),
          arquivosLidos: lista.length,
          impressao: impressao(lista),
          maisRecente: PastaDoPainel.maisRecente(
            lista.map((a) => ({ nome: a.nome, modificado: a.arquivo.lastModified })),
          ),
        },
        resumo: saida.resumo,
        arquivos: saida.arquivos,
      };
      aplicar(resultado);
      await guardarResultado(resultado);
    } catch (e) {
      set({ trabalho: { status: 'erro', mensagem: mensagemDe(e) } });
    }
  }

  async function lerPastaEProcessar(pasta: HandlePasta, forcar: boolean) {
    set({ aviso: null, trabalho: { status: 'lendo', mensagem: 'Lendo a pasta…' } });
    let lista: ArquivoPasta[];
    try {
      lista = await listarPasta(pasta);
    } catch (e) {
      if (PastaDoPainel.sumiu(e)) throw e; // pasta renomeada ou movida: o aviso é o da Central
      set({
        trabalho: {
          status: 'erro',
          mensagem:
            e instanceof ErroPasta ? e.message : `Não foi possível ler a pasta: ${mensagemDe(e)}`,
        },
      });
      return;
    }
    const { origem } = get();
    if (!forcar && origem?.via === 'pasta' && origem.impressao === impressao(lista)) {
      set({
        trabalho: { status: 'ocioso' },
        aviso: 'A pasta não mudou desde a última leitura. Os dados já estão atualizados.',
      });
      return;
    }
    await processarLista(lista, { nome: pasta.name, via: 'pasta' });
  }

  // A leitura pedida por clique (Atualizar, Carregar) lê a pasta-raiz se a subpasta não for achada; a
  // automática não, porque o painel já mostra os dados publicados.
  let pedida = false;
  let forcarLeitura = false;
  const ligacao = PastaDoPainel.liga<HandlePasta>({
    painel: 'extensoes',
    reserva: () => lerPasta(),
    estado: (e) => {
      if (e.tipo === 'clique') set({ pastaLembrada: e.nome });
      if (e.tipo === 'lendo' || e.tipo === 'lido') return;
      set({ estadoPasta: e });
      if (e.tipo === 'erro') set({ trabalho: { status: 'erro', mensagem: e.texto } });
    },
    ler: async ({ pasta, propria }) => {
      set({ pastaLembrada: pasta.name });
      if (!propria && !pedida) {
        set({
          estadoPasta: {
            tipo: 'nao-achou',
            nome: pasta.name,
            texto: `Não achei a pasta “Extensões de Rede” em “${pasta.name}”. O painel mostra os dados publicados.`,
          },
        });
        return;
      }
      await lerPastaEProcessar(pasta, forcarLeitura);
    },
  });

  return {
    ...INICIAL,

    async restaurar() {
      // Só o resultado: a pasta é procurada depois que o painel abriu, em iniciarPasta.
      const salvo = await lerResultado();
      if (salvo?.assinatura === __PIPELINE_ASSINATURA__) aplicar(salvo);
      else if (salvo) {
        // o painel foi atualizado: os dados guardados têm o formato da versão anterior
        set({
          desatualizado: true,
          aviso:
            'O painel foi atualizado desde a última leitura. Leia a pasta de novo para ver os dados da pasta.',
        });
      }
    },

    async iniciarPasta() {
      if (soPublicados()) return;
      pedida = false;
      forcarLeitura = false;
      const abriu = await ligacao.iniciar();
      // à espera do clique: a leitura que ele dispara foi pedida pela pessoa
      if (!abriu) pedida = true;
    },

    async atualizarDaPasta(forcar = false) {
      marcarSoPublicados(false);
      pedida = true;
      forcarLeitura = forcar;
      await ligacao.carregar();
    },

    async importarArquivos(arquivos) {
      let lista: ArquivoPasta[];
      try {
        lista = deLista(arquivos);
      } catch (e) {
        set({ trabalho: { status: 'erro', mensagem: mensagemDe(e) } });
        return;
      }
      await processarLista(lista, { nome: NOME_ARQUIVOS, via: 'arquivos' });
    },

    async voltarAosPublicados() {
      soltarUrls();
      marcarSoPublicados(true);
      await esquecerResultado();
      set((s) => ({ ...INICIAL, pastaLembrada: s.pastaLembrada, versao: s.versao + 1 }));
    },
  };
});
