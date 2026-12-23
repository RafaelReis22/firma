# Tech spec

Onde cada requisito vive no código e o que acontece quando dá errado. Tipos, rotas, estados e travas estão na [BASE](BASE.md). Os números R estão em [criterios-de-aceite](criterios-de-aceite.md).

Caminho do dado: disco, `criarLeitor`, `criarNormalizador`, `criarEscritorio`, `criarHttp`, `criarFonteSse`, `criarLoja`, `<Cena/>`.

## Leitor (R-01)

`apps/servidor/src/leitor/`. Só lê. A pasta vem de `pastaDoClaude()`: `CLAUDE_CONFIG_DIR` ou `~/.claude`. O `index.ts` chama `ciclo()` ao ligar e a cada 300 ms.

| Função | Faz e limita |
|---|---|
| `criarRegistros().ler()` | Só `sessions/<pid>.json`. Arquivo pego no meio da gravação vale pelo anterior |
| `processoVivo(pid, iniciadaEm)` | Descarta processo morto ou anterior à última vez que o computador ligou |
| `criarReserva()` | `claude agents --json` a cada 5 s, com prazo de 10 s |
| `acharConversa()`, `listarSubagentes()`, `lerMeta()` | Acham a conversa pelo `sessionId` e os subagentes |
| `criarCauda(caminho).ler()` | Só linhas inteiras. Arquivo que encolhe é relido |

Arquivo ausente ou ilegível vira `null` ou lista vazia. Registro incompreensível por mais de 2 s liga a leitura básica: a tela mostra a faixa e o terminal avisa. Uma passada que lança erro imprime só o tipo do erro, uma vez, e o servidor segue.

Tudo o que se supõe sobre o disco está em `formato.ts`.

## Normalizador (R-02, R-05, R-14, R-16)

`criarNormalizador()` é puro: não lê arquivo nem relógio. É o único dono do `seq`.

| Chamada | Quem chama |
|---|---|
| `registro()`, `linha()`, `meta()`, `relogio()`, `fechou()`, `leitura()` | leitor |
| `lancou()`, `entregou()`, `fechou()` | comandos |

**Três barreiras (R-02):** `sinaisDaLinha()` não tem campo para conteúdo; `limparTexto()`, `limparCaminho()` e `limparShell()` limpam cada valor; `lerEvento()` reprova o resto. Reprovado, o evento vai sem `alvo` e `titulo`; reprovado de novo, não vai. Arquivo sensível vira `#protegido`; fora do projeto, `#fora`.

**Estado (R-05):** tabela da BASE §9, em `derivar()`. Esc vem do registro `idle`. Comando aberto além de `COMANDO_LONGO_MS` vira `esperando`. Silêncio acima de `SILENCIO_MS` segue a regra da BASE §9.

**Quem precisa (R-14):** com registro `waiting`, `acharQuemPediu()` procura a ferramenta aberta mais próxima da hora em que a sessão parou. Espera 400 ms; sem certeza, aponta o melhor palpite aos 600 ms e segue conferindo. Saiu de `waiting`, a mão desce.

## Escritório (R-03, R-15, R-19, R-20)

`criarEscritorio()` tem `estado()`, `aplicar(eventos)` e `ouvir(fn)`. Guarda tudo em memória e só muda por `reduzir()`, que ignora evento velho ou de agente desconhecido. Guarda até `MAX_BATIDAS` ações por agente e `MAX_SAIDAS` subagentes que saíram.

`encontros()`, `daily()` e `pastasMexidas()` são contas sobre esse estado.

## HTTP e acesso (R-03, R-10)

`criarHttp()` escuta só em `127.0.0.1:PORTAS.servidor`. Fastify sem log, corpo até 16 KB, só JSON.

`criarAcesso()`: `origemAceita()` roda em todo pedido; `autorizado()` confere o cookie; `trocarPorCookie()` gasta o código e gera outro. Com `FIRMA_DEV=1`, vale também o `Origin` da página do Vite.

| Erro | Quando |
|---|---|
| 400 `comando_invalido` | JSON ruim ou recusado por `lerComando()` |
| 401 `nao_autorizado` | sem cookie, ou código errado ou usado |
| 403 `origem_recusada` | `Host`, `Origin` ou `Sec-Fetch-Site` de outro lugar |
| 404 `nao_encontrado` | rota, projeto ou tarefa que não existe |
| 409 `conflito` | tarefa que já foi parada |
| 429 `limite` | já há 2 tarefas rodando |
| 500 `falha_interna` | o `claude` não abriu, ou erro do servidor |
| 501 `nao_disponivel` | `pedido.responder`, ou servidor fechando |

Mensagem de erro é fixa: a original poderia citar o que chegou. Aba com mais de 1 MB parado é desligada. Porta ocupada: avisa e encerra.

## Comandos (R-07, R-08, R-18)

`apps/servidor/src/comandos/`.

| Peça | Comportamento |
|---|---|
| `lerProjetos()` | Lê `~/.firma/projetos.json`. Item sem `id`, `nome` ou pasta que existe fica de fora, e o terminal diz quantos |
| `executar(comando)` | `tarefa.criar` abre o `claude` com os argumentos da BASE §10; `agente.parar` para, ou fecha a resposta pronta. O mesmo `comandoId` devolve a mesma resposta |
| `resultado(agenteId)` | `ResultadoTarefa`. É o único lugar por onde a resposta sai |
| `relogio()` | Prazo de 10 min, insistência com `SIGTERM` e limpeza da resposta após 10 min |
| `encerrar()` | Ao fechar a Firma, para tudo o que ela criou |

Saída com erro, acima de 4 MB ou fora do formato esperado conta como falha.

## Web (R-06, R-09, R-12, R-17, R-21)

| Módulo | Papel | Erro e limite |
|---|---|---|
| `criarFonteSse()` | Lê o SSE; cada evento passa por `lerEvento()` | Tenta de novo em 3 s; instantâneo de outra versão vira "sem conexão" |
| `criarLoja()` | Estado, seleção, foco, filtro | Sem conexão, o relógio para |
| `Cartao` | Cartão de ponto | Quem saiu continua legível, com "Saiu às" |
| `Lista`, `useAtalhos()` | Texto equivalente; teclas N, L e Esc | Sem WebGL, no celular ou com a cena quebrada: só a lista |
| `Abrir` | "Abrir…", tecla `/` | Vence a palavra mais longa; empate mostra opções |
| `DarTarefa`, `TarefaLancada` | Pedir, conferir, ler e parar | `problemaDoTexto()` usa as regras do contrato antes de enviar |
| `criarFonteFita()`, `criarDemo()` | Demo, em português e inglês | Uma linha reprovada derruba a fita |

O build com `__DEMO__` sai em `dist-demo`, sem SSE e sem comandos. Cada build leva `licencas.txt` e `licencas-bibliotecas.md`.

## Cena (R-04, R-05, R-11, R-19)

`<Cena {...PropsCena}/>`, carregada por `Palco`. `vistaDe()` decide a vista e a sala. Se a cena quebrar ou alguém não baixar, `LimiteDaCena` passa para a lista.

| Arquivo de `motor/` | Cuida de |
|---|---|
| `recursos.ts` | Baixar em três levas (BASE §12) |
| `andar.ts` | Prédio, salas, telas, quadros, etiquetas, dia e noite |
| `gente.ts`, `gestos.ts`, `vida.ts` | Andar, sentar, trabalhar e descansar |
| `camera.ts` | Voar entre vistas, mover e girar |
| `desenhos.ts` | O que aparece em telas e quadros |
| `visual.ts` | Tempo mínimo de cada visual; `aguardando` não espera |
