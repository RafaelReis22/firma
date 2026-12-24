# Base

O que vale para todos os documentos e para o código. Quando dois discordam, vence nesta ordem: o código do contrato (`packages/contrato/src/`), esta base, `DIRECAO-VISUAL.md`, o resto.

Marcas: **[T]** testado, **[F]** fonte com link, **[S]** suposição ainda não conferida. Sem marca é decisão.

## 1. O que é

A **Firma** é um escritório em 3D que mostra os agentes do Claude Code trabalhando no seu computador. O nome não usa "Claude Code" porque as [regras de marca](https://code.claude.com/docs/en/agent-sdk/overview) não deixam [F].

## 2. Problema e público

Quem usa vários agentes não sabe, num olhar, quem trabalha, quem travou e quem espera resposta.

1. **Quem usa o Claude Code** no próprio Mac, com 10 a 20 agentes de uma vez.
2. **Quem visita o demo** por um minuto, muitas vezes no celular.

Duas regras guiam o resto: **parecer real** e **nunca mentir sobre o estado**. Na dúvida, a tela mostra menos.

## 3. O que a v1 faz

**Faz:** mostra todas as sessões abertas no computador, sem instalar nada no Claude Code; uma sala por departamento, sala do chefe e sala de reunião; estado na luz, no corpo e nas telas; cartão de ponto; lista em texto equivalente; aviso "precisa de você"; quadros com conteúdo verdadeiro; daily montada do histórico; campo "Abrir…"; Central, que mostra o mesmo em holograma; tarefa somente leitura, com resposta na tela e botão de parar; demo em português e inglês, com versão para celular.

**Não faz ainda:** aprovar pela tela, gravar o que aconteceu, uso do plano (v1.1); reunião em que agentes conversam, voz, replay, telão, primeira pessoa, pausar (v1.2).

### Quais agentes aparecem

| Onde o agente roda | Aparece? | Por quê |
|---|---|---|
| Terminal | Sim [T] | Deixa registro e transcrição em `~/.claude` |
| `claude -p` | Sim [T] | Idem, mas o registro não diz a situação |
| Aplicativo no computador, sessão local, e editor | Sim, com o programa do aplicativo [T]; aberta por dentro dele, falta ver | Usam [a mesma configuração](https://code.claude.com/docs/en/desktop) do terminal [F]. Na 2.1.355 o registro diz a situação; na 2.1.222 ainda não dizia |
| **Aplicativo do Claude, sessão na nuvem** | **Só com `npm run nuvem`** | Roda numa máquina da Anthropic, que [não lê o `~/.claude` do seu computador](https://code.claude.com/docs/en/cloud-environments) [F] |

A tela vazia diz como ligar: "Para ver também os agentes que trabalham na nuvem, rode "npm run nuvem" na pasta da Firma."

## 4. Glossário

| Termo | Significado |
|---|---|
| Sessão | Uma execução do Claude Code |
| Principal | O agente que fala com o usuário. `agenteId = sessaoId` |
| Subagente | Chamado por outro. `agenteId = sessaoId:agent_id`. Chefe é quem chamou, e só |
| Observado / lançado | Aberto pelo usuário / criado pela Firma |
| Registro | `~/.claude/sessions/<pid>.json`: sessão aberta e situação |
| Transcrição | `.jsonl` que o Claude Code grava. O conteúdo nunca sai do servidor |
| Sinal | O que sobra de uma linha depois da primeira limpeza |
| Evento | Item limpo do contrato (`EventoEscritorio`) |
| Departamento, cargo | Do `catalogo.ts`. A Firma reconhece papéis; não cria nem comanda agentes |
| Sala, mesa | Sala tem 6 mesas (0 a 5). A sala 0 é a do chefe, com 1 |
| Batida | Linha do cartão de ponto: o que fez e quando começou |
| Encontro | O chefe chamou dois ou mais agentes de uma vez. Só isso é reunião |
| Fita | JSONL de eventos usado no demo. Os primeiros 10 s são o prólogo |

## 5. Por que ler o disco, e não usar hooks

Medido com o Claude Code 2.1.222 e 2.1.356 num Linux isolado, com uma API falsa no lugar do modelo [T]. A leitura está em `packages/contrato/fitas/leituras-reais.jsonl`, com o conteúdo trocado.

| Situação | Hooks | Registro e transcrição |
|---|---|---|
| Negar um pedido ou apertar Esc | nenhum evento: a mão ficaria levantada até 60 min | `idle` na hora |
| Aviso de permissão | 0,1 s, e outro aos 6 s sem dizer qual agente | na hora |
| Nome do subagente no início | não vem | `meta.json` com descrição e `toolUseId` |
| Precisa mudar configuração | sim | não |

O registro traz `status` (`busy`, `idle`, `waiting`, `shell`) e `waitingFor`. Na 2.1.222 só a sessão de terminal trazia esses campos; na 2.1.355 e na 2.1.358, o modo do aplicativo também traz [T, 24/12/2026, num Mac]. Limite de uso chega como `isApiErrorMessage` com `error: "rate_limit"`.

**O preço:** esse formato não é uma interface prometida e pode mudar. Por isso o leitor é tolerante, tem a reserva `claude agents --json` e o `npm run diagnostico`.

## 6. Decisões

| # | Decisão | Motivo |
|---|---|---|
| D-01 | Monorepo com npm workspaces: `contrato`, `cena`, `servidor`, `web` | Cada parte muda sem mexer na outra |
| D-02 | TypeScript em tudo; o servidor roda `.ts` direto no Node | Sem build. Exige sintaxe apagável e import com `.ts` |
| D-03 | Contrato com redutor, textos e catálogo compartilhados | Servidor, tela, cena e demo não divergem |
| D-04 | Servidor em Fastify 5 | Poucas rotas |
| D-05 | Servidor para tela: SSE. Tela para servidor: POST | O navegador reconecta sozinho |
| D-06 | Ao conectar, vai o instantâneo inteiro | Dispensa recuperar eventos |
| D-07 | Estado só em memória, nada gravado | Gravar seria risco sem uso na v1 |
| D-08 | A fonte é o que o Claude Code já grava, só para leitura | §5 |
| D-09 | Nada é instalado nem configurado no Claude Code deste computador. O plugin da nuvem é opcional, e aqui ele não faz nada | O usuário não perde nada ao parar de usar |
| D-10 | Tarefa com o `claude` já instalado (`claude -p`), com as travas da §10 | Sem dependência nova |
| D-11 | Aprovar pela tela só na v1.1, com o Agent SDK | [Ele espera a resposta do usuário](https://code.claude.com/docs/en/agent-sdk/user-input) [F] |
| D-12 | Sessão observada nunca é aprovada nem parada pela tela | Não foi a Firma que abriu |
| D-13 | WebGL com React Three Fiber 9 | O 10 ainda é alfa |
| D-14 | Pessoas realistas do MakeHuman e animações do Mesh2Motion, ambos CC0 | Manequim ficava estranho |
| D-15 | Demo estático no GitHub Pages, sem o código de comandos | Não há o que atacar |
| D-16 | Sala é departamento. Um modelo só, repetido, com a luz calculada antes | Cabe no orçamento |
| D-17 | Sem pós-processamento | A luz calculada já traz sombra e contato |
| D-18 | Demo com capa, dois idiomas e versão para celular | É por ele que a maioria chega |
| D-19 | Câmera guiada: andar, sala, mesa | Andar livre mostra rosto e textura de perto |
| D-20 | Reunião nunca é encenada. `encontros()` e `daily()` só contam o que houve; a daily leva o `SELO_DAILY` | Separar conversa real de animação |
| D-21 | "Abrir…" entende por regra fixa, sem modelo | Não gasta uso e não erra com confiança |

## 7. Pastas

```
packages/contrato/src/   contrato.ts, catalogo.ts, encontros.ts
packages/contrato/fitas/ leituras-reais.jsonl e fita-exemplo.jsonl
packages/cena/src/       Cena.tsx, motor/ (andar, gente, vida, câmera, quadros, carga) e central/ (o holograma)
packages/cena/assets/    modelos, luz, texturas, fonte e CREDITOS.md
packages/cena/modelos/   scripts que geram os modelos (ver LEIAME.md)
apps/servidor/src/       leitor/ normalizador/ escritorio/ comandos/ http/ nuvem/
apps/nuvem/              src/ (gancho, mensageiro, montagem), plugin/ e ponto/ (o serviço na Vercel)
apps/web/src/            fontes/ estado/ paineis/ comandos/ idiomas/ estilos/
apps/web/fitas/          demo.pt.jsonl e demo.en.jsonl
scripts/                 dev.mjs e conferir-demo.mjs
```

## 8. Contrato

Fonte única: `@firma/contrato`. Não copie tipos.

| Rota (`http://127.0.0.1:4760`) | Acesso | Faz |
|---|---|---|
| `GET /api/saude` | livre | `{ ok, versao }` |
| `GET /entrar?codigo=…` | código | grava o cookie e responde 303 para `/` |
| `GET /api/eventos` | cookie | SSE: `instantaneo` uma vez, depois `evento`; `: ping` a cada 15 s |
| `POST /api/comandos` | cookie | `Comando` → `RespostaComando`. Corpo até 16 KB |
| `GET /api/tarefas/:agenteId` | cookie | `ResultadoTarefa`: a resposta da tarefa lançada |

```json
{"v":3,"seq":13,"em":"2026-12-22T19:40:09.000Z","sessaoId":"bbdee29c","agenteId":"bbdee29c:a77b9b55","tipo":"agente.pediu","dados":{"pedidoId":"p1","motivo":"permissao","ferramenta":"Bash","alvo":"git push","respondivel":false}}
```

- O evento não traz frase pronta. Nome, frase, alvo e duração saem de `nomeDe()`, `frase()`, `textoDoAlvo()` e `duracao()`, em português e inglês. Ninguém escreve outro texto de estado.
- Duração usa `agora()` da fonte. No demo é o relógio da fita, nunca `Date.now()`.
- O mesmo `comandoId` devolve a mesma resposta, sem executar de novo. `pedido.responder` responde `nao_disponivel` na v1.
- `<Cena/>` recebe `PropsCena` e nada mais.

**Lugares.** `reduzir()` dá sala e mesa. A primeira principal vai para a sala 0; as outras, para a sala "Sessões principais". Subagente vai para a sala do departamento; se encheu, abre outra. Ninguém muda de lugar. São até 12 salas; quem não couber conta em "+N sem mesa".

**Departamento.** `classificar()` usa o tipo do agente e, se for genérico, a descrição. Sem correspondência: "Geral". Nunca palpite.

**Encontros.** Contas puras sobre o estado. `SendMessage` aparece como "Falando com outro agente", sem o texto.

## 9. De sinal a estado

| Sinal | Estado | Luz | Corpo | Tela |
|---|---|---|---|---|
| Subagente apareceu | chegando | fraca | parado | neutra |
| Turno aberto, sem ferramenta | pensando (ou "Planejando") | acesa | pensando | neutra |
| Read, Grep, Glob | lendo | acesa | lendo | documento |
| Edit, Write | digitando | acesa | digitando | código |
| Bash | executando ou testando | acesa | digitando | terminal ou testes |
| Bash aberto há 10 s, ou deixado rodando | esperando | acesa | recostado | terminal |
| WebFetch, WebSearch | pesquisando | acesa | lendo | web |
| MCP e outras | usando | acesa | digitando | neutra |
| Turno fechado com equipe ativa | delegando | fraca | recostado | equipe |
| Registro `waiting` | **aguardando** | chamando | mão levantada | alerta |
| Resultado com erro | erro | fraca | abatido | alerta |
| Erro da API: limite, login, falha | bloqueado | chamando | abatido | alerta |
| Registro `idle` | ocioso | apagada | parado | apagada |
| 5 min sem linha e sem registro que diga | sem_sinal ("Sem notícia") | apagada | parado | apagada |

`APARENCIA`, no contrato, é a fonte. Cor nunca é o único sinal. Só o registro abre sessão, então linha atrasada não cria ninguém.

**Silêncio com ferramenta aberta.** Passados 5 min sem linha nova:

- Bash e equipe (`Agent`) continuam valendo, com a duração contada do começo: eles demoram de verdade.
- Leitura, edição, pesquisa e MCP viram "Sem notícia" quando o registro não diz a situação.
- Se o registro da sessão diz "ocupado", a principal não apaga: leitura, edição e pesquisa paradas viram "Pensando", e MCP continua. O registro só fala da principal; subagente com ferramenta parada fica "Sem notícia".

**Leitor** (`apps/servidor/src/leitor/`):

1. A cada 300 ms: linhas novas das sessões abertas, depois `sessions/`, depois `relogio()`.
2. Em `sessions/`, só arquivos `^\d+\.json$`. Os `.key` ao lado são segredo do Claude Code: nunca são abertos.
3. A transcrição é achada pelo nome `<sessionId>.jsonl` em `projects/*/`; subagentes, em `<sessionId>/subagents/`.
4. Só linhas inteiras. Linha acima de 1 MB é pulada.
5. Processo morto equivale a registro apagado.
6. Ao ligar, lê os últimos 256 KB e ignora subagente terminado ou parado há mais de 10 min.
7. Sem `sessions/`, ou com formato desconhecido: usa `claude agents --json` a cada 5 s e mostra "leitura básica" na tela.
8. `npm run diagnostico` diz a versão, o que achou e o que não entendeu, sem conteúdo.

## 10. Lançar, ler e parar com segurança

1. Só em projetos de `~/.firma/projetos.json` (`id`, `nome`, `caminho`), editado à mão. A tela recebe `id` e `nome`.
2. `spawn('claude', args, { cwd })`, sem shell. O texto vai pela entrada padrão.
3. Argumentos fixos, nesta ordem: `-p --session-id <uuid> --setting-sources user --safe-mode --disable-slash-commands --strict-mcp-config --permission-mode dontAsk --max-budget-usd 0.50 --output-format json --model haiku --tools Read,Grep,Glob --disallowedTools 'Read(**/.env*)'`.
4. **`--setting-sources user` é obrigatório.** Sem ele, só de lançar num repositório hostil, o gancho e o `apiKeyHelper` daquele repositório rodaram no computador [T]. Com ele, não [T].
5. Leitura fora do projeto, por link simbólico, de `.env` e uso de Bash foram negados [T]. `@/pasta/arquivo` no texto anexava arquivo de fora [T]: `lerComando()` recusa `@` com `..`, `~`, caminho absoluto, `\`, esses mesmos disfarçados por codificação, e `.env`.
6. Até 2 tarefas, 10 minutos cada. A confirmação mostra projeto, texto, "somente leitura" e teto de gasto.
7. A resposta fica em memória e sai só em `GET /api/tarefas/:agenteId`, como texto puro. O agente fica na mesa com "Resposta pronta" até o usuário fechar ou passarem 10 min.
8. Parar: `SIGINT` e, após 5 s, `SIGTERM`, só em processo que a Firma criou. Fechar a Firma para todos eles.
9. **Proibido em qualquer versão:** `bypassPermissions`, `--dangerously-skip-permissions` e aprovar sem clique do usuário.

## 11. Ameaças

| Ameaça | Defesa |
|---|---|
| Site aberto no navegador chama `127.0.0.1` | `Host` exato; `Origin` exato, com porta, no POST; recusa `Sec-Fetch-Site` diferente de `same-origin` ou `none`; só JSON; sem CORS |
| Página de outra porta usa o cookie | [Cookie não separa porta](https://datatracker.ietf.org/doc/html/rfc6265#section-8.5) [F]: quem defende é o `Origin`. CSP com `frame-ancestors 'none'` |
| Alguém na rede acessa | Escuta só em `127.0.0.1`, sem opção para mudar |
| Conversa ou segredo na tela | Três barreiras: `sinaisDaLinha()` não tem campo para conteúdo; cada valor é limpo; `lerEvento()` reprova o que sobrar |
| Texto hostil engana a tela | Texto puro; sem caractere invisível; aviso de término só vale com `origin` do próprio Claude Code |
| Repositório hostil | §10, itens 3 a 5 |
| Demo executa algo | Build sem `src/comandos/`; `conferir-demo.mjs` na CI |

Fora do alcance: outro programa rodando com o mesmo usuário do computador.

Código de acesso: 128 bits, aparece no terminal e vale um uso. Cookie `HttpOnly`, `SameSite=Strict`. Porta ocupada: para com aviso, nunca troca. Nenhum log leva linha de transcrição, nem em erro.

## 12. Orçamento do 3D

| Item | Meta |
|---|---|
| Quadros por segundo | 60; nunca abaixo de 45 por mais de 1 s, com 20 agentes em 8 salas a 1440×900 |
| Resolução interna | até 2 na qualidade alta, 1 na baixa |
| Download até a cena aparecer | 6 MB; capa até 180 KB |
| Primeira imagem a 10 Mb/s | capa em 1 s; cena em 6 s |

A cena baixa em levas: prédio, recepção, rua, Direção e até dois arranjos de mesas das salas com gente, com a luz do tema em uso; quem está presente e os movimentos de trabalho; o resto das salas de equipe, os cantos dos times e a reunião; os outros corpos; por fim, Oficina, convivência, academia e movimentos de descanso. A luz do outro tema só baixa se o tema mudar.

Medido em 23/12/2026 no demo, a 10 Mb/s e 1440×900, numa máquina sem placa de vídeo: primeira leva em 4 s, com 4,5 MB, a capa inclusa; primeiro desenho em 6,5 s; 13 MB ao todo com um tema só. O pacote do demo tem 17 MB, porque leva os dois temas. Com o prédio de oito salas, um quadro faz 305 desenhos e 0,9 milhão de triângulos; o teto é de 550 e 1,2 milhão. Falta medir quadros por segundo com placa e com 20 agentes [S].

## 13. Portas e scripts

Servidor **4760**, web **4761**, prévia do demo **4762**, cena isolada **4763**, sempre de `PORTAS` e sempre em `127.0.0.1`.

| Script | Faz |
|---|---|
| `npm start` | monta a web e liga o servidor em 4760 |
| `npm run dev` / `dev:cena` | servidor e web / cena com a fita de exemplo |
| `npm run tipos` / `npm test` / `npm run test:e2e` | tipos / Vitest / Playwright |
| `npm run build:demo` | demo estático |
| `npm run verificar` | tipos, testes, demo e conferência do demo |
| `npm run diagnostico` | confere o leitor nesta máquina |

## 14. Riscos

| Risco | Plano |
|---|---|
| Abrir e não ver nada, porque o agente está na nuvem | Aviso na tela vazia, que diz como ligar a nuvem |
| O Claude Code muda o formato do disco | Leitor tolerante, leitura guardada por versão, `claude agents --json`, `diagnostico` |
| 3D pesado | Qualidade baixa; a lista sempre funciona |
| Gasto inesperado | Teto por tarefa, limite de 2, modelo barato |
| Distribuir para outros | Cada pessoa usa a própria instalação; [login claude.ai não pode ser oferecido](https://code.claude.com/docs/en/agent-sdk/overview) [F] |

## 15. Convenções

- Nomes do domínio em português, sem acento no código. Componentes em `PascalCase`, lógica em `kebab-case.ts`.
- Documentos em português; tela em português e inglês. Frases curtas, sem emoji.
- Commits no padrão Conventional Commits, em português: `feat(cena): adiciona mão levantada`. Escopos: `contrato`, `servidor`, `web`, `cena`, `docs`, `ci`.
- Testes sem rede. Nenhum chama o Claude de verdade.
- Licença do código: MIT.
