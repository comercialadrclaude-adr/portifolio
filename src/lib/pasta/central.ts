// Tipos do módulo comum dos painéis (pasta-do-painel.js, o mesmo arquivo em todos os repositórios): usa a pasta conectada
// na Central de links, acha a subpasta deste painel pelo nome e dá a data do arquivo mais recente.
import './pasta-do-painel.js';

export interface PastaRaiz {
  kind: 'directory';
  name: string;
}
export type TipoEstado =
  'sem-navegador' | 'sem-pasta' | 'clique' | 'lendo' | 'achou' | 'nao-achou' | 'lido' | 'erro';
export interface EstadoPasta {
  tipo: TipoEstado;
  texto: string;
  nome: string;
}
export interface PastaAchada<H> {
  pasta: H;
  nome: string;
  caminho: string;
  raiz: H;
  /** false quando a subpasta não foi achada e a leitura é da pasta-raiz inteira. */
  propria: boolean;
}
export interface Ligacao {
  iniciar(): Promise<boolean>;
  carregar(): Promise<boolean>;
}
export interface DataArquivo {
  quando: number;
  nome: string;
}
interface Modulo {
  CENTRAL: string;
  TEXTOS: { sumiu(nome: string): string };
  suporta(): boolean;
  sumiu(erro: unknown): boolean;
  liga<H extends PastaRaiz>(o: {
    painel: string;
    reserva?: () => Promise<H | null | undefined>;
    ler: (r: PastaAchada<H>) => Promise<void>;
    estado: (s: EstadoPasta) => void;
  }): Ligacao;
  maisRecente(arquivos: Array<{ nome: string; modificado: number }>): DataArquivo | null;
  textoData(quando: number): string;
}

export const PastaDoPainel = (globalThis as unknown as { PastaDoPainel: Modulo }).PastaDoPainel;
