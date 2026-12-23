// Gera demo.pt.jsonl e demo.en.jsonl a partir da fita de exemplo. Uso: node apps/web/fitas/gerar-fitas.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { classificar, lerEvento } from '@firma/contrato';
import type { EventoEscritorio, Idioma } from '@firma/contrato';

const TITULOS_EN: Record<string, string> = {
  'Criar o carrinho de compras': 'Build the shopping cart',
  'Componentes do carrinho': 'Cart React components',
  'Página de pagamento': 'Checkout frontend',
  'Rotas de pedido': 'Order routes on the server',
  'API de pagamento': 'Payment API',
  'Testes do carrinho': 'Cart tests',
  'Organizar a base de pedidos': 'Clean up the orders database',
  'Migração da tabela de pedidos': 'Orders table migration',
  'Revisar o carrinho': 'Review the cart',
  'Mapear consultas lentas': 'Map slow queries',
  'Listar páginas sem teste': 'List pages without tests',
  'Auditoria de segurança': 'Security audit',
  'Documentar a API': 'API documentation',
};

/** Só o título muda de idioma; departamento e cargo são recalculados pela regra do contrato. */
export function traduzir(evento: EventoEscritorio, idioma: Idioma): EventoEscritorio {
  if (evento.tipo !== 'agente.entrou') return evento;
  const { titulo } = evento.dados;
  if (titulo !== null && !(titulo in TITULOS_EN)) throw new Error(`sem tradução: ${titulo}`);
  const novo = idioma === 'pt' || titulo === null ? titulo : TITULOS_EN[titulo]!;
  return { ...evento, dados: { ...evento.dados, titulo: novo, ...classificar({ ...evento.dados, titulo: novo }) } };
}

export function gerar(exemplo: string, idioma: Idioma): string {
  return exemplo.trim().split('\n').map((linha) => {
    const evento = lerEvento(JSON.parse(linha));
    if (!evento) throw new Error('linha reprovada pelo contrato');
    return `${JSON.stringify(traduzir(evento, idioma))}\n`;
  }).join('');
}

if (process.argv[1] === import.meta.filename) {
  const exemplo = readFileSync(join(import.meta.dirname, '../../../packages/contrato/fitas/fita-exemplo.jsonl'), 'utf8');
  for (const idioma of ['pt', 'en'] as const) writeFileSync(join(import.meta.dirname, `demo.${idioma}.jsonl`), gerar(exemplo, idioma));
}
