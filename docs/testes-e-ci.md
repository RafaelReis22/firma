# Testes e CI

## Ciclo

1. Escreva o teste com o nome do comportamento, em português: "linha pela metade espera o resto".
2. Rode e veja falhar pelo motivo certo.
3. Escreva o mínimo para passar.
4. Arrume e rode `npm run verificar`.

Bug novo começa por um teste que o repete.

## O que cada camada testa

| Camada | Como |
|---|---|
| Contrato | Funções puras e a fita de exemplo: lugares, estados, comandos recusados |
| Normalizador | Linha entra, evento sai. Inclui texto hostil, segredo plantado e silêncio longo |
| Leitor | Arquivos de verdade numa pasta temporária |
| HTTP | Pedidos com `Host`, `Origin`, cookie e código errados |
| Tarefas | Processos de verdade, com um `claude` falso no `PATH` |
| Web | Funções puras e a tela em jsdom, com a cena trocada por um dublê |
| Cena | Só a lógica: planta, caminhos, gestos, tempo mínimo de cada visual. A imagem é conferida a olho |
| Demo | Playwright no computador e no celular, com o demo pronto |

Três regras:

- Teste o que se vê: estado, frase, resposta HTTP.
- Privacidade por ausência: o teste planta um segredo e exige que ele não saia.
- Nenhum teste lê o `~/.claude` de verdade, usa rede ou chama o Claude.

| Dublê | Onde |
|---|---|
| `~/.claude` de mentira, que toca `leituras-reais.jsonl` na ordem e na hora | `apps/servidor/test/apoio/claude-de-mentira.ts` |
| `claude` falso que responde, demora, falha ou ignora sinal | `apps/servidor/test/apoio/claude-que-trabalha.ts` |
| Fonte com relógio parado | `apps/web/test/apoio.ts` |

Se o Claude Code mudar o formato do disco, acrescente uma leitura da versão nova antes de mexer no leitor, e guarde a antiga.

## O que nenhum teste cobre

Porta ocupada, movimento reduzido na cena e tempo de carga. São conferidos à mão. Tudo o que depende do Claude Code de verdade está no [roadmap](roadmap.md), "O que falta na v1".

## Rodar

```bash
npm run verificar     # tipos, testes, demo e conferência do demo
npm run test:e2e      # demo no navegador
```

O e2e usa o Google Chrome instalado. Em outro caminho: `FIRMA_CHROME=/caminho/do/chrome npm run test:e2e`. Nesse caso e na CI, o WebGL é por software: a tela do teste é menor e o prazo, maior. Na CI, um teste que falha é repetido até duas vezes.

## CI

| Arquivo | Quando | Faz |
|---|---|---|
| `.github/workflows/ci.yml` | todo PR e push na `main` | `verificar` e `demo`, este com WebGL por software |
| `.github/workflows/pages.yml` | push na `main`, ou à mão | roda `verificar` e publica o demo no GitHub Pages |

- Nenhum segredo é usado. Tudo só lê o repositório; só o trabalho `publicar` escreve no Pages, e ele não baixa o código.
- `pages.yml` só roda com o repositório público e o Pages ligado: em Settings > Pages, escolha "GitHub Actions" como fonte. Se a publicação automática não disparar, use "Run workflow".
- O repositório precisa se chamar `firma`: o `vite.config.ts` fixa `/firma/` como base do demo.
- As actions estão presas por SHA, com a versão no comentário ao lado.

`scripts/conferir-demo.mjs` reprova rota de servidor, nome de comando, caminho de usuário e cara de segredo. Ele só lê texto: imagem e modelo precisam de olho humano.

**Voltar atrás:** `git revert` por PR; o push na `main` publica de novo. Se algo vazou, primeiro "Unpublish site" em Settings > Pages, depois o conserto.
