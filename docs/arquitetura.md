# Arquitetura

Como as peças se encaixam e por quê. Rotas, estados e limites estão na [BASE](BASE.md); funções e erros, no [tech-spec](tech-spec.md).

## 1. Contexto

```mermaid
flowchart LR
    U["Quem usa o Claude Code"]
    V["Visitante"]
    subgraph MAC["O computador de quem usa"]
        CC["Claude Code"]
        DISCO[("~/.claude")]
        FIRMA["Firma"]
    end
    DEMO["Demo no GitHub Pages"]
    NUVEM["Agentes na nuvem"]
    PONTO["Ponto de encontro<br/>opcional"]
    CC -->|grava| DISCO
    DISCO -->|só leitura| FIRMA
    U -->|olha e dá tarefa| FIRMA
    FIRMA -->|"abre claude -p"| CC
    V --> DEMO
    NUVEM -.->|avisos cifrados| PONTO
    FIRMA -.->|busca| PONTO
```

A nuvem é opcional: sem `npm run nuvem`, nada a liga à Firma (seção 7). O demo também não conversa com computador nenhum.

## 2. Partes

```mermaid
flowchart LR
    DISCO[("~/.claude")]
    subgraph SRV["apps/servidor, porta 4760"]
        LEI["leitor"]
        NOR["normalizador"]
        ESC["escritorio<br/>estado em memória"]
        HTTP["http"]
        COM["comandos"]
    end
    subgraph NAV["Navegador"]
        WEB["apps/web"]
        CENA["packages/cena"]
    end
    CLI["claude -p"]
    DISCO --> LEI -->|linhas| NOR -->|eventos limpos| ESC --> HTTP
    HTTP -->|SSE| WEB -->|PropsCena| CENA
    WEB -->|POST| HTTP --> COM --> CLI
    COM -->|"lancou, entregou, fechou"| NOR
```

`packages/contrato` não aparece porque todos o usam. Três regras sustentam o desenho:

1. **A conversa para no normalizador.** A única exceção é a resposta da tarefa lançada: sai por uma rota própria, nunca em evento.
2. **O estado nasce num lugar só.** Servidor, tela e demo usam o mesmo `reduzir()`.
3. **A tela não sabe de onde vem o evento.** Ela só conhece `FonteDeEventos`: ao vivo é SSE, no demo é fita.

## 3. Do disco até a tela

```mermaid
sequenceDiagram
    participant C as Claude Code
    participant D as Disco
    participant L as Leitor
    participant N as Normalizador
    participant E as Estado
    participant T as Tela e cena
    T->>E: GET /api/eventos
    E-->>T: instantâneo inteiro
    C->>D: grava linha e situação
    loop a cada 300 ms
        L->>D: linhas novas, depois sessions/
        L->>N: linha(), meta(), registro(), relogio()
        N->>N: descarta conteúdo, limpa, lerEvento()
        N->>E: eventos limpos
        E->>E: reduzir()
        E-->>T: evento por SSE
        T->>T: reduzir() e redesenha
    end
```

**A ordem importa.** As linhas vêm antes do registro para que, quando a sessão disser "estou esperando", a ferramenta que pediu já seja conhecida. O relógio fecha a volta porque comando longo e silêncio dependem só do tempo.

**Caiu a conexão?** O navegador reconecta e recebe o instantâneo de novo. Não há fila para recuperar.

## 4. Dar tarefa e ler a resposta

```mermaid
sequenceDiagram
    actor U as Usuário
    participant T as Tela
    participant S as Servidor
    participant C as claude -p
    U->>T: escolhe projeto, escreve e confirma
    T->>S: POST /api/comandos, tarefa.criar
    S->>S: confere acesso, lerComando(), limite de 2
    alt recusada
        S-->>T: código de erro do contrato
    else aceita
        S->>C: spawn sem shell, texto na entrada padrão
        S->>S: lancou(), o agente senta
        S-->>T: aceito, com agenteId
        Note over S,C: o leitor acompanha como na seção 3
        C-->>S: JSON com a resposta
        S->>S: guarda em memória, entregou()
        S-->>T: SSE com resposta_pronta, sem o texto
        T->>S: GET /api/tarefas/ID
        S-->>T: resposta em texto puro
        U->>T: fecha
        T->>S: POST agente.parar
        S-->>T: SSE com agente.saiu
    end
```

O aviso e a resposta viajam separados. Assim o texto só vai para quem pediu e nunca entra no fluxo de eventos.

Quem numera os eventos é sempre o normalizador, inclusive nas tarefas. Dois contadores fariam a tela ignorar eventos como repetidos.

## 5. Demo

```mermaid
sequenceDiagram
    actor V as Visitante
    participant P as GitHub Pages
    participant T as Tela
    participant F as Fonte de fita
    V->>P: abre o link
    P-->>T: capa e fita no idioma do navegador
    T->>F: iniciar()
    F->>F: lerEvento() em cada linha
    F-->>T: instantâneo, modo demo, sem comandos
    P-->>T: prédio e luz: a cena entra no lugar da capa
    P-->>T: quem está presente; depois, lazer e descanso
    loop no ritmo da fita
        F-->>T: evento
        T->>T: reduzir() e redesenha
    end
```

Não há servidor. O código de comandos nem entra no pacote, e `conferir-demo.mjs` reprova se entrar. No celular, a mesma fita alimenta a lista, sem 3D.

## 6. O preço de cada decisão

O motivo de cada uma está na BASE §6.

| Decisão | Em vez de | Preço aceito |
|---|---|---|
| D-01, D-03 | cada parte com seus tipos | mudar o contrato afeta todos |
| D-02 | compilar o servidor | só sintaxe que o Node apaga |
| D-04 a D-06 | WebSocket e fila de eventos | reconectar reenvia tudo |
| D-07 | banco de dados ou fitas | reiniciar apaga histórico e respostas |
| D-08, D-09 | hooks | depender de formato não prometido |
| D-10 a D-12 | SDK e aprovação já na v1 | para aprovar, é preciso voltar ao terminal |
| D-13, D-16, D-17 | WebGPU, salas únicas, pós-processamento | mudar a sala exige calcular a luz de novo |
| D-14 | manequim | modelos mais pesados |
| D-15, D-18 | demo com servidor | dados fictícios |
| D-19 | andar livre | menos liberdade de câmera |
| D-20 | encenar reunião | sala de reunião vazia |
| D-21 | modelo interpretando o pedido | só entende o que está na regra |

## 7. Nuvem

Opcional. Só existe para quem rodou `npm run nuvem`. O código está em `apps/nuvem` e em `apps/servidor/src/nuvem/`.

```mermaid
flowchart LR
    subgraph ANT["Nuvem da Anthropic"]
        AG["Agente<br/>VÊ: a conversa inteira"]
        GA["Gancho e mensageiro do plugin<br/>VEEM: um passo por vez<br/>limpam e cifram"]
    end
    PE["Ponto de encontro, na Vercel<br/>VÊ: quantidade, hora e tamanho"]
    subgraph MAC2["O computador de quem usa"]
        SV["Servidor<br/>VÊ: o evento já limpo"]
        TE["Tela<br/>VÊ: o mesmo de sempre"]
    end
    AG --> GA -->|cifrado| PE -->|o servidor busca| SV --> TE
```

| Peça | Faz e limita |
|---|---|
| `gancho.ts` | Roda a cada passo. Anota o mínimo num caderno local e sai. Não escreve na saída, não decide nada e sempre termina bem. Fora da nuvem não faz nada |
| `mensageiro.ts` | Um por sessão. Passa o caderno pelo mesmo normalizador do servidor, junta por 3 s, cifra e entrega. Vai embora depois de 30 min sem passo |
| `ponto/` | Guarda o último pacote de cada sessão no cache da Vercel, por até 2 h. Não tem a chave que abre |
| `nuvem.ts` | Busca a cada 3 a 15 s, abre, confere evento por evento e aplica |

- **Quem abre:** só o computador tem a chave privada, em `~/.firma/nuvem.json`. O plugin leva a pública, que apenas fecha. Cada pacote usa uma chave descartável (X25519, HKDF e AES-256-GCM), presa à sessão.
- **Token de envio:** vai dentro do plugin, então o agente consegue lê-lo. Com ele dá para mandar um aviso falso ou encher o serviço, nunca para ler. O serviço guarda só o resumo dos tokens.
- **Aviso falso não vira outra coisa:** tudo passa por `lerEvento()`, e sessão da nuvem tem sempre o prefixo `nuvem-`. Ela não se passa por agente deste computador nem por tarefa lançada.
- **Nenhuma porta se abre no computador:** é ele quem busca.
- **Por que ganchos aqui:** a máquina da nuvem não guarda registro nem transcrição que dê para ler. Os limites dos hooks (BASE §5) voltam: se o usuário negar ou apertar Esc, a mão só baixa no próximo passo. O cartão diz isso.
- **Silêncio:** 5 min sem sinal no meio do trabalho vira "sem sinal"; 35 min, a pessoa vai embora.
- **Custo:** cabe no plano grátis da Vercel, que pausa em vez de cobrar.

## 8. Por que a Firma não expõe um servidor MCP

- **É para uma pessoa olhar.** Nenhum requisito pede que um agente consulte o escritório.
- **Nada a configurar.** Um servidor MCP teria de entrar na configuração do Claude Code.
- **Porta nova para mandar.** Um agente poderia criar ou parar tarefa sem o clique do usuário.
- **Vazamento de contexto.** Nomes de projetos e respostas iriam para a conversa de outro agente.

Agente observado que usa MCP aparece como "Usando" e o nome do servidor. Tarefa lançada roda sem MCP (`--strict-mcp-config`).
