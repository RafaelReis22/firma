# Firma

Um escritório em 3D que mostra os agentes do Claude Code trabalhando no seu computador.

> **In English:** Firma is a 3D office that shows your Claude Code agents at work. Each person is an agent: lamp on means working, amber lamp and raised hand means it needs you. It runs on your own machine, reads `~/.claude` without changing it, and sends nothing anywhere. Try the [demo](https://rafaelreis22.github.io/firma/), which is in English and Portuguese. The rest of this page is in Portuguese.

[![Vista de cima do escritório: salas com gente nas mesas, recepção com a placa Firma, oficina com o globo de luz, academia e rua em volta, de noite](packages/cena/assets/capa.webp)](https://rafaelreis22.github.io/firma/)

**[Abrir o demo](https://rafaelreis22.github.io/firma/)**. Não precisa instalar nada, e os dados são fictícios.

## O que dá para ver

- **Cada pessoa é um agente.** Luz da mesa acesa: está trabalhando. Luz âmbar e mão levantada: precisa de você.
- **Cada sala é um departamento.** O agente senta na sala do trabalho que recebeu: frontend, revisão de código, documentação. Se a Firma não reconhece, ele vai para "Geral".
- **O chefe é quem chamou os outros**, e fica na Direção.
- **Quem está livre descansa:** pega café, joga pebolim, vai à academia. Quem precisa de você nunca sai da mesa.
- **Os quadros mostram o que está acontecendo**, sem nada inventado. Quando não há dado, dizem "Nada ainda".

## O que dá para fazer

- **Clicar num agente** e ler o cartão de ponto: o que fez, quando e por quanto tempo.
- **Ir até quem precisa de você** com a tecla `N`. A resposta ainda é no Claude Code.
- **Trocar o 3D por uma lista** com a tecla `L`. Ela traz a mesma informação e funciona só com teclado.
- **Escrever em "Abrir…"** (tecla `/`): "quem precisa de mim", o nome de um agente, uma sala, a daily.
- **Abrir a Central** com a tecla `C` ou clicando no globo: um holograma sobre a mesa da Oficina que mostra um agente, o prédio, o que está rodando ou o robô peça por peça. Ela só mostra e não gasta uso.
- **Dar uma tarefa somente leitura**, ler a resposta na tela e parar no meio.

## Como rodar

Você precisa do Claude Code e do Node 22.18 ou mais novo. Confira:

```bash
node --version
```

Se aparecer algo abaixo de `v22.18`, instale a versão nova em [nodejs.org](https://nodejs.org). Com nvm, `nvm install 22` resolve.

```bash
git clone https://github.com/RafaelReis22/firma.git
cd firma
npm install
npm start
```

O terminal mostra um endereço que vale uma vez:

```
Firma no ar. Ctrl+C encerra.
Abra: http://127.0.0.1:4760/entrar?codigo=…  (vale uma vez)
```

Abra o endereço no navegador. As sessões que já estavam abertas aparecem sozinhas. Se não aparecer ninguém, abra o Claude Code em outro terminal, ou rode `npm run diagnostico` para ver o que a Firma encontrou.

## Como dar tarefas

O botão "Dar tarefa" só aparece depois que você diz em quais projetos a Firma pode mexer. Crie o arquivo `~/.firma/projetos.json`:

```json
[
  { "id": "loja", "nome": "Loja online", "caminho": "~/projetos/loja" },
  { "id": "blog", "nome": "Blog", "caminho": "/Users/voce/projetos/blog" }
]
```

- `id`: letras, números, hífen ou `_`, sem repetir.
- `nome`: como o projeto aparece na tela.
- `caminho`: uma pasta que existe.

Depois feche a Firma com Ctrl+C e rode `npm start` de novo.

A tarefa roda com o seu próprio `claude`, então **gasta do seu uso**. Ela só lê: não edita arquivo nem roda comando. Cada uma para em US$ 0,50 ou 10 minutos, e cabem duas ao mesmo tempo. Nada começa sem você confirmar.

## O que funciona hoje

| Onde o agente roda | Aparece? |
|---|---|
| Claude Code no terminal | Sim |
| Claude Code no aplicativo do computador, sessão local | Sim. Testado com o Claude Code 2.1.355, o que vem no aplicativo. Numa versão antiga, como a 2.1.222, o agente aparece mas não levanta a mão |
| Agentes na nuvem | Sim, se você ligar. Veja abaixo |

### Ver os agentes da nuvem

Eles rodam longe do seu computador, então precisam avisar. É opcional e usa um serviço seu, no plano grátis da [Vercel](https://vercel.com):

1. `npm run nuvem` cria as chaves e diz como publicar o ponto de encontro.
2. `npm run nuvem -- https://seu-endereco.vercel.app` confere o serviço e monta o plugin em `~/.firma/firma-nuvem.zip`.
3. Em claude.ai, libere esse endereço nos domínios permitidos da nuvem e envie o plugin em [Customize > Plugins](https://claude.ai/customize/plugins).
4. Abra a Firma de novo e comece uma conversa nova. Se ninguém aparecer, peça nela `/firma-nuvem:testar`.

O agente leva de 1 a 4 segundos para aparecer. Se você negar um pedido na nuvem, a mão só baixa no próximo passo dele, porque o Claude Code não avisa a negação.

A Firma foi feita para o macOS. No Linux os testes passam, mas ela não foi usada no dia a dia. No Windows não funciona.

## Privacidade

- **Lê `~/.claude` só para leitura.** Nenhum arquivo de lá é alterado, e nada é instalado no Claude Code.
- **Nada sai do computador.** O servidor só atende em `127.0.0.1`, e a página não busca nada de fora. Com a nuvem ligada, ele também busca avisos no seu ponto de encontro, e não manda nada para lá. A exceção é a tarefa que você der: ela roda no Claude Code e fala com a Anthropic, como qualquer sessão sua.
- **A conversa não vai para a tela.** Aparecem o título da tarefa, a ferramenta e o caminho do arquivo dentro do projeto. Arquivo sensível vira "um arquivo protegido".
- **O aviso da nuvem sai limpo e cifrado.** Leva o mesmo que a tela mostra, e só o seu computador tem a chave que abre. A Vercel vê quantidade, hora e tamanho, e guarda só o último aviso de cada sessão, por até 2 horas.
- **Nada é gravado.** Fechou a Firma, o histórico some.

Como isso é garantido está em [docs/BASE.md](docs/BASE.md), seções 10 e 11. Achou uma falha? Veja [como relatar](.github/SECURITY.md).

## Para mexer no código

```bash
npm run dev          # servidor e tela, com recarga
npm run dev:cena     # só a cena 3D, com dados de exemplo
npm run verificar    # tipos, testes e demo
npm run test:e2e     # demo no navegador
```

| Pasta | O que tem |
|---|---|
| `packages/contrato` | tipos, regras e textos que todos usam |
| `packages/cena` | o escritório em 3D, com React Three Fiber |
| `apps/servidor` | lê o disco, limpa os dados e atende a tela, com Fastify |
| `apps/nuvem` | plugin e ponto de encontro dos agentes da nuvem |
| `apps/web` | a tela, em React |

Documentos: [base e decisões](docs/BASE.md), [arquitetura](docs/arquitetura.md), [tech spec](docs/tech-spec.md), [direção visual](docs/DIRECAO-VISUAL.md), [requisitos e critérios](docs/criterios-de-aceite.md), [testes e CI](docs/testes-e-ci.md), [processo](docs/processo.md), [roadmap](docs/roadmap.md) e [changelog](CHANGELOG.md).

## Licença e créditos

O código é [MIT](LICENSE), de Rafael dos Reis.

As pessoas vêm do MakeHuman e as animações do Mesh2Motion, ambos CC0. O prédio e os móveis foram modelados para o projeto. As fontes são Archivo, Martian Mono e Patrick Hand, sob SIL OFL. A lista completa está em [CREDITOS.md](packages/cena/assets/CREDITOS.md).

Projeto independente, sem vínculo com a Anthropic. Claude Code é um produto da Anthropic.
