# Processo

Como uma ideia vira código na `main`. O projeto é de uma pessoa; as regras existem para o histórico ficar claro.

## 1. A especificação vem antes

Requisito, história e critério estão em [criterios-de-aceite](criterios-de-aceite.md). Antes de começar, três perguntas: qual R isto atende? Qual CA diz que terminou? Precisa mudar o contrato?

Se especificação e código divergem, um deles está errado e é corrigido na hora. A ordem de autoridade está no começo da [BASE](BASE.md).

### Mudar o contrato (hoje na v3)

1. Escreva em três linhas o que falta, por que o contrato atual não resolve e quem é afetado.
2. Suba `VERSAO_CONTRATO` em `packages/contrato/src/contrato.ts`.
3. Mude tudo de uma vez: tipo, redutor, `lerEvento()` e textos em português e inglês.
4. Escreva um teste para o caso novo.
5. Refaça as fitas, porque `lerEvento()` recusa outra versão. A de exemplo fica em `packages/contrato/fitas/`; as do demo saem de `node apps/web/fitas/gerar-fitas.ts`.
6. Ajuste servidor, web e cena no mesmo PR.

## 2. Branch

`main` sempre funcionando. Cada entrega tem uma branch e um PR: `feature/o-que`, `fix/o-que` ou `docs/o-que`. Se a `main` mudar no meio, traga com `git merge origin/main`, sem push forçado.

Na proteção da `main`: sem exclusão nem push forçado, com PR obrigatório e os checks `verificar` e `demo`.

## 3. Pull request

- Título no padrão de commit: `feat(web): mostra os agentes em lista`. Escopos: `contrato`, `servidor`, `web`, `cena`, `docs`, `ci`.
- O corpo segue `.github/pull_request_template.md`: o que muda, por quê, roteiro de leitura, como testar e **o que não foi testado**.
- Evidência só com dados fictícios, do demo ou da fita. A tela ao vivo mostra nome de projeto real.

## 4. Revisão

Rode `npm run verificar` e, se a tela mudou, `npm run test:e2e`. Leia o diff nesta ordem: privacidade, acesso, contrato, web, 3D. O que não deu para conferir entra no PR como "não conferi".

**Bloqueia o PR:**

| Código | Problema |
|---|---|
| B1 | Conteúdo de transcrição em evento, log ou erro |
| B2 | Tarefa lançada sem `--setting-sources user`, com `bypassPermissions` ou sem clique do usuário |
| B3 | `Origin` conferido sem a porta |
| B4 | Texto de estado fora do contrato |
| B5 | Estado, reunião ou entrega mostrados sem um sinal que os justifique |
| B6 | HTML montado a partir de dado de evento |
| B7 | Arquivo de terceiros sem linha no `CREDITOS.md` |

O resto é sugestão: corrija agora ou anote.

## 5. Merge

- Squash: uma entrega vira um commit na `main`, com a mensagem escrita à mão.
- Conflito no `package-lock.json`: resolva primeiro os `package.json`, pegue o lock da `main` e rode `npm install`.
- Para desfazer, `git revert` em branch e PR próprios. Nunca apague história da `main`.

## 6. Issues

Issue é para bug, com o modelo de `.github/ISSUE_TEMPLATE/bug.yml`. Ideia vai para o [roadmap](roadmap.md). Falha de segurança vai em particular, como explica `.github/SECURITY.md`.

**Nunca cole** transcrição do Claude Code, código de acesso ou chave. `npm run diagnostico` foi feito para ser colado: não traz conversa, nome nem caminho.

## 7. Versões

`MAIOR.MENOR.CORREÇÃO`, com o que mudou para quem usa no `CHANGELOG.md`.

- MAIOR: o usuário precisa refazer algo, como o `projetos.json`.
- MENOR: função nova.
- CORREÇÃO: conserto sem função nova.

A tag (`v1.0.0`) nasce na `main`, depois que a publicação dá certo, e não muda de lugar.
