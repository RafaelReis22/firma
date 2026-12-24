export interface Guarda { get(chave: string): Promise<unknown>; set(chave: string, valor: unknown, opcoes?: { ttl: number }): Promise<void> }
export function criarMural(opcoes: { guarda: () => Guarda; agora: () => number; confere: (pedido: Request, papel: 'envio' | 'leitura') => boolean }): { GET(pedido: Request): Promise<Response>; POST(pedido: Request): Promise<Response> };
