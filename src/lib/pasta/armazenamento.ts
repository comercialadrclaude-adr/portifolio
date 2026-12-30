// Guarda no navegador (IndexedDB) o último resultado processado, para o painel abrir já com os
// dados da pasta. A pasta em si é a da Central de links; a que este painel guardava é só reserva. Se o armazenamento estiver bloqueado (janela privada,
// dados do site limpos), tudo continua funcionando, só sem lembrar entre as visitas.

import type { HandlePasta } from './arquivos';
import type { DataArquivo } from './central';
import type { ResumoPipeline } from './pipeline';

const BANCO = 'painel-r4';
const LOJA = 'dados';

export interface OrigemDados {
  /** Nome da pasta (ou "Arquivos selecionados"). */
  nome: string;
  via: 'pasta' | 'arquivos';
  lidoEm: string;
  arquivosLidos: number;
  impressao: string;
  /** O arquivo modificado por último entre os lidos (a data embaixo do nome do painel). */
  maisRecente?: DataArquivo | null;
}

export interface ResultadoSalvo {
  /** Versão do pipeline que gerou os dados (ver vite.config.ts). */
  assinatura: string;
  origem: OrigemDados;
  resumo: ResumoPipeline;
  arquivos: Record<string, string>;
}

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolver, rejeitar) => {
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(LOJA);
    req.onsuccess = () => resolver(req.result);
    req.onerror = () => rejeitar(req.error);
  });
}

async function operar<T>(
  modo: IDBTransactionMode,
  fn: (loja: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  try {
    const db = await abrir();
    return await new Promise<T | null>((resolver, rejeitar) => {
      const tx = db.transaction(LOJA, modo);
      const req = fn(tx.objectStore(LOJA));
      tx.oncomplete = () => {
        db.close();
        resolver(req.result ?? null);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        rejeitar(tx.error);
      };
    });
  } catch {
    return null;
  }
}

/** Pasta que este painel guardava antes da Central de links. */
export const lerPasta = () => operar<HandlePasta>('readonly', (l) => l.get('pasta'));
export const guardarResultado = (r: ResultadoSalvo) =>
  operar('readwrite', (l) => l.put(r, 'resultado'));
export const lerResultado = () => operar<ResultadoSalvo>('readonly', (l) => l.get('resultado'));

export async function esquecerResultado(): Promise<void> {
  await operar('readwrite', (l) => l.delete('resultado'));
}
