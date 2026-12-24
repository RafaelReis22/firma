/** As regras do mural, sem saber onde ele está hospedado. `guarda` tem get(chave) e set(chave, valor, { ttl }). */
const HORAS_2 = 7200, MAX_SALAS = 24, MAX_CORPO = 48_000;
const SALA = /^[0-9a-f]{32}$/, CORPO = /^[\w-]{80,48000}$/;
const responder = (status, corpo) => Response.json(corpo, { status, headers: { 'cache-control': 'no-store' } });

export function criarMural({ guarda, agora, confere }) {
  /** Quem está no mural: { sala: hora do último aviso }. Muda pouco; os pacotes ficam cada um na sua chave. */
  const lerIndice = async () => { const i = await guarda().get('indice'); return typeof i === 'object' && i !== null ? i : {}; };
  return {
    async POST(pedido) {
      if (!confere(pedido, 'envio')) return responder(401, { erro: 'nao_reconhecido' });
      if (Number(pedido.headers.get('content-length') ?? 0) > MAX_CORPO + 500) return responder(413, { erro: 'grande' });
      let p;
      try { p = await pedido.json(); } catch { return responder(400, { erro: 'invalido' }); }
      if (!SALA.test(String(p?.sala)) || !Number.isSafeInteger(p.n) || !CORPO.test(String(p.corpo))) return responder(400, { erro: 'invalido' });
      const { sala, n, corpo } = p, em = agora();
      await guarda().set(`sala:${sala}`, { n, em, corpo }, { ttl: HORAS_2 });
      const indice = await lerIndice();
      // Reescrever a cada aviso custaria o dobro. Uma vez a cada 10 min basta para a sala não sumir.
      if (!(em - (indice[sala] ?? 0) < 600_000)) {
        const vivas = Object.entries({ ...indice, [sala]: em }).filter(([, t]) => em - t < HORAS_2 * 1000).sort((a, b) => b[1] - a[1]).slice(0, MAX_SALAS);
        await guarda().set('indice', Object.fromEntries(vivas), { ttl: HORAS_2 });
      }
      return responder(200, { certo: true });
    },
    /** ?tenho=sala.n,sala.n: do que não mudou volta só a hora, sem o pacote. */
    async GET(pedido) {
      const { searchParams } = new URL(pedido.url);
      if (searchParams.has('oi')) return responder(200, { firma: true });
      if (!confere(pedido, 'leitura')) return responder(401, { erro: 'nao_reconhecido' });
      const tenho = new Set((searchParams.get('tenho') ?? '').slice(0, 4000).split(','));
      const salas = await Promise.all(Object.keys(await lerIndice()).filter((s) => SALA.test(s)).map(async (sala) => {
        const g = await guarda().get(`sala:${sala}`);
        return g && typeof g === 'object' ? { sala, n: g.n, em: g.em, ...(tenho.has(`${sala}.${g.n}`) ? {} : { corpo: g.corpo }) } : null;
      }));
      return responder(200, { agora: agora(), salas: salas.filter(Boolean) });
    },
  };
}
