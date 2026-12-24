/** Um por sessão, na máquina da nuvem. Lê o caderno, junta o que mudou, fecha e entrega. Vai embora quando a sessão para. */
import { closeSync, openSync, readFileSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import type { Anotacao } from './caderno.ts';
import { arquivos, estaVivo, lerConfig, pastaDoCaderno } from './caderno.ts';
import { fechar, MAX_CORPO, salaDe } from '@firma/servidor/cofre';
import { criarRemessa } from './remessa.ts';

const PASSO_MS = 250;
/** O primeiro aviso sai na hora; os seguintes esperam juntar. Pedido ao usuário não espera. */
const CADENCIA_MS = 3000, URGENTE_MS = 600;
/** Sem novidade, repete o último pacote para o computador saber que a sessão continua viva. */
const VIVO_TRABALHANDO_MS = 60_000, VIVO_PARADO_MS = 240_000;
const DESISTE_MS = 30 * 60_000;

const sessao = process.argv[2] ?? '', { caderno, vez, situacao } = arquivos(pastaDoCaderno(), sessao);

/** Dois ganchos podem chamar ao mesmo tempo: fica um só. */
function pegarAVez(): boolean {
  for (let i = 0; i < 2; i++) {
    try { const f = openSync(vez, 'wx', 0o600); writeSync(f, String(process.pid)); closeSync(f); return true; } catch { /* já tem dono */ }
    let dono = 0;
    try { dono = Number(readFileSync(vez, 'utf8')); } catch { continue; }
    if (dono > 0 && estaVivo(dono)) return false;
    try { unlinkSync(vez); } catch { /* outro tirou antes */ }
  }
  return false;
}

async function trabalhar(): Promise<void> {
  const config = lerConfig(), sala = salaDe(config.envio, sessao), remessa = criarRemessa(sessao);
  let lidas = 0, ultimaNota = Date.now(), entregue = 0, entregueEm = 0, urgente = false, espera = 0, acabou = false;

  const lerCaderno = (): void => {
    let texto = '';
    try { texto = readFileSync(caderno, 'utf8'); } catch { return; }
    const linhas = texto.slice(0, texto.lastIndexOf('\n') + 1).split('\n').slice(0, -1);
    const novas = linhas.slice(lidas).flatMap((l) => { try { return [JSON.parse(l) as Anotacao]; } catch { return []; } }).sort((a, b) => a.em - b.em);
    lidas = linhas.length;
    for (const { em, p } of novas) { remessa.receber(p, em); if (p.hook_event_name === 'PermissionRequest') urgente = true; acabou = p.hook_event_name === 'SessionEnd'; }
    if (novas.length > 0) ultimaNota = Date.now();
  };
  const entregar = async (): Promise<void> => {
    const n = remessa.ultimo(), corpo = fechar(config.publica, sala, remessa.pacote());
    let codigo = 0;
    try {
      if (corpo.length <= MAX_CORPO) codigo = (await fetch(`${config.endereco}/api/mural`, { method: 'POST', headers: { authorization: `Bearer ${config.envio}`, 'content-type': 'application/json' }, body: JSON.stringify({ sala, n, corpo }), signal: AbortSignal.timeout(10_000) })).status;
    } catch { /* sem rede, ou a sessão não pode falar com este endereço */ }
    entregueEm = Date.now();
    if (codigo === 200) { entregue = n; urgente = false; espera = 0; } else espera = Math.min(60_000, Math.max(5000, espera * 2));
    try { writeFileSync(situacao, JSON.stringify({ em: entregueEm, codigo }), { mode: 0o600 }); } catch { /* só serve ao teste */ }
  };

  for (;;) {
    lerCaderno();
    const agora = Date.now();
    remessa.relogio(agora);
    const novidade = remessa.ultimo() > entregue, passou = agora - entregueEm;
    const vence = espera > 0 ? espera : novidade ? (urgente ? URGENTE_MS : CADENCIA_MS) : remessa.trabalhando() ? VIVO_TRABALHANDO_MS : VIVO_PARADO_MS;
    if (passou >= vence || (acabou && novidade)) await entregar();
    if (acabou || agora - ultimaNota > DESISTE_MS) return;
    await new Promise((r) => setTimeout(r, PASSO_MS));
  }
}

if (/^[\w-]{1,64}$/.test(sessao) && pegarAVez()) {
  try { await trabalhar(); } catch { /* nada aqui pode atrapalhar a sessão */ } finally { try { unlinkSync(vez); } catch { /* já foi */ } }
}
