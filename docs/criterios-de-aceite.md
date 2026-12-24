# Requisitos, histórias e critérios de aceite

O que a v1 precisa fazer, para quem, e como saber que ficou pronto.

## Como ler

- **P1:** sem ela a versão não sai. **P2:** importante. Nas histórias, "eu" é quem usa vários agentes do Claude Code no próprio computador, salvo onde está dito outra coisa.
- **[A]** prova sem gastar uso: teste automático, ou o servidor de verdade contra um `~/.claude` de mentira e um `claude` falso. **[M]** conferência manual.
- **(erro)** e **(limite)** marcam falha e caso-limite.
- O tempo conta da mudança no disco até a tela.
- Texto entre aspas vem do contrato, da [BASE](BASE.md) ou da [direção visual](DIRECAO-VISUAL.md), nunca escrito à parte.
- O que ainda não passa está em [roadmap](roadmap.md), "O que falta na v1".

## Requisitos

| R | O que é | US |
|---|---|---|
| R-01 | Ver toda sessão aberta no computador sem instalar nem configurar nada | US-01, US-09 |
| R-02 | Limpar os dados em três barreiras, por lista de permitidos | US-08 |
| R-03 | Manter o estado e transmitir por SSE, com instantâneo ao conectar | US-01 |
| R-04 | Salas por departamento, sala do chefe e de reunião, com luz e materiais realistas | US-01, US-15 |
| R-05 | Refletir o estado na luz, no corpo e na tela em até 1 s | US-02 |
| R-06 | Clicar num agente abre o cartão de ponto | US-03 |
| R-07 | Dar uma tarefa somente leitura, com confirmação | US-05 |
| R-08 | Parar uma tarefa criada pela Firma | US-06 |
| R-09 | Demo público, com fita, sem nenhum comando | US-07 |
| R-10 | Acesso restrito: só `127.0.0.1`, código, `Host`, `Origin` com porta | US-08 |
| R-11 | Cumprir o orçamento de desempenho | US-02, US-07 |
| R-12 | Lista em texto equivalente, teclado e movimento reduzido | US-10 |
| R-14 | Avisar quando um agente precisa do usuário, e parar quando ele responde | US-04 |
| R-15 | Mostrar 20 agentes sentados; quem não couber é contado, nunca escondido | US-01 |
| R-16 | Reconhecer departamento e cargo por regra fixa; sem correspondência, "Geral" | US-15 |
| R-17 | Demo em português e inglês, com capa e versão para celular | US-07 |
| R-18 | Mostrar a resposta da tarefa lançada | US-05 |
| R-19 | Quadros só com conteúdo verdadeiro | US-12 |
| R-20 | Passagem de trabalho e daily a partir de fatos, sem inventar conversa | US-19 |
| R-21 | Abrir agente, sala ou resposta curta por um campo único, por regra fixa | US-18 |

## US-01: Agentes chegando, trabalhando e saindo

**P1.** Vejo cada agente chegar, trabalhar e sair, para saber quantos estão ativos.

- **CA-US01-1** [A] Dada a Firma aberta, quando uma sessão abre no terminal, então ela entra na lista em até 1 s e ganha mesa.
- **CA-US01-2** [A] (limite) Dado um chefe, quando ele chama 18 subagentes do mesmo tipo em 2 s, então aparecem os 18, cada um com a própria descrição. Até ela chegar, o nome é "Subagente", nunca o de outro.
- **CA-US01-3** [A] (limite) Dados 20 agentes em até 11 departamentos, quando todos entram, então todos têm mesa. Quem passar da capacidade entra em "+N sem mesa", com N exato.
- **CA-US01-4** [A] Dada uma sessão com equipe, quando ela fecha ou o processo morre, então todos saem em até 1 s e linha atrasada não traz ninguém de volta.
- **CA-US01-5** [A] (erro) Dada a tela aberta, quando a conexão cai, então aparece "Sem conexão há N s" sobre o último estado. Ao voltar, ninguém fica duplicado.
- **CA-US01-6** [M] Dados 10 agentes reais, quando comparo com os terminais, então nomes e quantidade batem.

## US-02: Entender só de olhar

**P1.** Leio o estado no corpo, na luz e na tela, para saber logo quem lê, escreve ou falhou.

- **CA-US02-1** [A] Dado cada um dos 15 estados, quando ele chega, então luz, corpo, tela e frase são os do contrato em até 1 s, salvo o tempo mínimo do visual anterior.
- **CA-US02-2** [A] Dado um agente trabalhando, sem equipe nem comando em segundo plano, quando aperto Esc, então em até 1 s a luz apaga e ele sai da conta de "trabalhando". A frase termina em "Interrompido por você" e linha atrasada não muda isso.
- **CA-US02-3** [A] Dado um chefe com equipe ativa, quando o turno dele fecha, então mostra "Esperando a equipe" e nunca "Disponível".
- **CA-US02-4** [A] (limite) Dado um comando em primeiro plano, quando passa de 10 s, então vira "Esperando", com a duração contada do início do comando.
- **CA-US02-5** [A] (erro) Dado um agente ativo, quando chega o limite de uso, então mostra "Parado: limite de uso atingido" e sai da conta de "trabalhando".
- **CA-US02-6** [A] (limite) Dada uma sessão cujo registro não traz situação, quando passa 5 min sem linha nova, então mostra "Sem notícia", mesmo com leitura, edição, pesquisa ou MCP em aberto. Comando e equipe demoram de verdade e continuam, com a duração contada do começo.
- **CA-US02-7** [M] Dada a vista de andar com 8 agentes, quando alguém que conhece o produto olha por 3 s, então aponta certo quem chama e quem está com a luz apagada.
- **CA-US02-8** [M] (limite) Dados 20 agentes em 8 salas, a 1440×900, quando a cena roda 1 min, então nunca fica abaixo de 45 quadros por mais de 1 s.

## US-03: Cartão de ponto

**P2.** Clico num agente e leio o cartão de ponto, para decidir se intervenho.

- **CA-US03-1** [A] Dado um agente na cena ou na lista, quando clico nele, então o cartão mostra nome, cargo, departamento, quem o chamou e até 12 ações com horário, frase e duração.
- **CA-US03-2** [A] Dado o cartão aberto, quando o agente troca de ação, então entra uma linha em até 1 s. "Pensando" não vira linha.
- **CA-US03-3** [A] (erro) Dado o cartão aberto, quando o agente sai, então o cartão continua legível, com "Saiu às" e a hora.

## US-04: Quem precisa de mim

**P1.** Percebo quem precisa de mim, para responder logo.

- **CA-US04-1** [A] Dado um subagente trabalhando, quando ele pede permissão, então em até 1 s só ele levanta a mão, e a faixa e o título da aba avisam. A faixa diz o que ele quer e "Responda no Claude Code".
- **CA-US04-2** [A] Dado um pedido aberto, quando nego no Claude Code, então em até 1 s a mão baixa e os dois avisos somem.
- **CA-US04-3** [M] Dado um pedido aberto, quando aprovo no Claude Code, então acontece o mesmo em até 1 s.
- **CA-US04-4** [A] (limite) Dadas três sessões com pedido, quando aperto N, então a câmera vai a uma pessoa e a faixa mostra "1 de 3". Cada N leva à seguinte.
- **CA-US04-5** [A] (erro) Dado um pedido sem dono identificável, quando passa 1 s, então quem levanta a mão é a sessão principal, com "Espera sua resposta no Claude Code".
- **CA-US04-6** [A] Dado qualquer pedido, quando abro o cartão, então não há botão de aprovar nem de negar.

## US-05: Dar uma tarefa e ler a resposta

**P2.** Dou uma tarefa somente leitura e leio a resposta, para ir além de observar.

- **CA-US05-1** [A] Dados projeto e texto preenchidos, quando envio, então a confirmação mostra projeto, texto, "somente leitura" e o teto de US$ 0,50. Nenhum processo nasce antes do sim.
- **CA-US05-2** [A] Dada uma tarefa lançada, quando termina, então o agente mostra "Resposta pronta" e o painel traz o texto completo, sem formatação. Ele sai quando fecho ou após 10 min.
- **CA-US05-3** [A] (erro) Dada uma tarefa rodando, quando o `claude` falha ou passa de 10 min, então a tela diz que falhou e não mostra resposta.
- **CA-US05-4** [A] (limite) Dadas duas tarefas rodando, quando envio a terceira, então ela é recusada com aviso e nenhum processo nasce. Envio repetido roda uma vez só.
- **CA-US05-5** [A] (erro) Dado um texto vazio, acima de 2.000 caracteres, iniciado por "/" ou com `@` para fora do projeto (`..` em qualquer parte, `~`, caminho absoluto, `\` ou esses disfarçados) ou para `.env`, quando envio, então é recusado.
- **CA-US05-6** [M] (erro) Dado um repositório com gancho hostil e `.env`, quando lanço uma tarefa, então o gancho não roda e o `.env` não é lido.

## US-06: Parar uma tarefa

**P2.** Paro uma tarefa que criei, para não gastar à toa.

- **CA-US06-1** [A] Dada uma tarefa minha rodando, quando confirmo "parar", então o processo termina em até 6 s, mesmo ignorando o primeiro sinal, e o agente sai.
- **CA-US06-2** [A] (erro) Dada uma sessão observada, quando abro o cartão, então não há "parar". Ordem enviada direto ao servidor é recusada e o processo continua vivo.
- **CA-US06-3** [A] (limite) Dada uma tarefa já terminada, quando fecho a resposta, então o agente sai e nenhum processo recebe sinal.

## US-07: Demo para o recrutador

**P1.** Como visitante, abro o demo e entendo em um minuto, inclusive no celular, para avaliar o projeto sem instalar nada.

- **CA-US07-1** [A] Dado o link aberto a 10 Mb/s num computador com placa de vídeo, quando carrega, então a capa aparece em 1 s com o selo "dados fictícios", e a cena em 6 s. As pessoas chegam em seguida. Até 5 s depois de abrir, a faixa avisa que alguém precisa de ajuda.
- **CA-US07-2** [A] (limite) Dada uma tela de 390 de largura, quando abro o link, então vejo a lista viva e o convite para o computador, sem baixar o 3D nem rolar de lado.
- **CA-US07-3** [A] Dado um navegador em inglês, quando abro o link, então tudo está em inglês, inclusive títulos. O botão PT/EN troca na hora.
- **CA-US07-4** [A] (erro) Dado o demo aberto, quando a fita toca inteira, então não há botão de comando nem chamada fora do próprio site.
- **CA-US07-5** [M] Dadas 3 pessoas que não conhecem o projeto, quando usam o demo por 1 min, então todas dizem quem trabalha e quem precisa de ajuda.

## US-08: Sem medo de vazar

**P1.** Uso sem medo de vazar dados, para mostrar a tela a alguém.

- **CA-US08-1** [A] Dado um texto secreto posto em conversa, arquivo e comando, quando o agente trabalha ou o leitor falha, então ele não aparece em evento, tela nem log.
- **CA-US08-2** [A] Dado um agente que lê `.env` ou arquivo externo, quando abro o cartão, então vejo "um arquivo protegido" ou "um arquivo fora do projeto", sem caminho.
- **CA-US08-3** [A] (erro) Dado um site em outra porta, quando ele manda um comando com o meu cookie, então recebe 403 e nada executa. Sem cookie, 401.
- **CA-US08-4** [A] (limite) Dado um código já usado, quando alguém o repete, então é recusado.
- **CA-US08-5** [A] Dado o servidor ligado, quando chamo pelo IP da rede, então a conexão falha.
- **CA-US08-6** [A] Dados arquivos `.key` ao lado do registro, quando o leitor roda, então nenhum é aberto.

## US-09: Um comando, sem mexer na configuração

**P1.** Ligo tudo com um comando, sem mexer na configuração do Claude Code, para usar todo dia.

- **CA-US09-1** [A] Dadas sessões já abertas, quando rodo `npm start` e abro o endereço do terminal, então elas aparecem sem outro passo.
- **CA-US09-2** [A] Dada a pasta `~/.claude` de mentira, quando a Firma liga, roda e desliga, então nenhum arquivo dela mudou.
- **CA-US09-3** [A] (limite) Dado nenhum agente, quando abro a tela, então leio "Os agentes que você dispara pelo aplicativo do Claude, na nuvem, ainda não aparecem aqui."
- **CA-US09-4** [A] (erro) Dada a porta 4760 ocupada, quando rodo `npm start`, então ele para com aviso e não troca de porta.
- **CA-US09-5** [A] (erro) Dado um registro ausente ou desconhecido, quando o servidor liga, então a tela mostra "leitura básica" e segue funcionando.

## US-10: Sem 3D, teclado e leitor de tela

**P1.** Como pessoa sem mouse, visão ou WebGL, tenho uma lista com a mesma informação, para acesso, e plano B.

- **CA-US10-1** [A] Dado só o teclado, quando uso Tab, Enter, L, N e /, então chego a todo agente, cartão e aviso, com foco sempre visível.
- **CA-US10-2** [A] (erro) Dado um navegador sem WebGL, quando abro, então a lista ocupa a tela com os mesmos nomes, frases e contagens.
- **CA-US10-3** [M] Dado o VoiceOver ligado, quando alguém precisa de mim, então ouço um aviso só. Troca comum de estado não interrompe.
- **CA-US10-4** [A] Dado movimento reduzido, quando troco de vista, então a câmera corta e as pessoas ficam em pose parada.

## US-12: Quadro da equipe

**P2.** Vejo num quadro o que anda, o que me espera e o que foi entregue, para saber o que falta.

- **CA-US12-1** [A] Dados agentes em vários estados, quando olho o quadro do chefe, então as três colunas têm os mesmos nomes e contagens da lista.
- **CA-US12-2** [A] (erro) Dado um subagente, quando termina bem, então vai para "entregue" em até 1 s. Se falhou ou foi parado, não vai.
- **CA-US12-3** [A] (limite) Dado nenhum dado, quando olho qualquer quadro, então leio "Nada ainda", sem item de exemplo.

## US-15: Sala do departamento

**P1.** Acho cada agente na sala do departamento, para achar quem procuro.

- **CA-US15-1** [A] Dado o subagente "Revisar o login", quando entra, então senta em "Revisão de código".
- **CA-US15-2** [A] (erro) Dado um agente que o catálogo não reconhece, quando entra, então senta em "Geral", sem cargo.
- **CA-US15-3** [A] (limite) Dada uma sala com 6 pessoas, quando chega a sétima do departamento, então abre outra sala dele e ninguém muda de lugar.

## US-18: "Abrir…"

**P2.** Escrevo em "Abrir…" e chego ao que quero, para atalho numa sala cheia.

- **CA-US18-1** [A] Dado um agente com pedido, quando digito "quem precisa de mim", então leio o nome e a frase dele, e a câmera vai até lá.
- **CA-US18-2** [A] (erro) Dado um texto não reconhecido, quando envio, então a tela diz o que dá para pedir, sem palpite nem chamada de rede.
- **CA-US18-3** [A] (limite) Dados dois resultados empatados, quando envio, então vejo as opções e nada abre sozinho.
- **CA-US18-4** [A] Dado um arquivo entregue, quando peço para abrir, então vejo caminho e autor, nunca o conteúdo.
- **CA-US18-5** [A] Dada a Central aberta, quando peço um agente, então vejo a pessoa, o estado e a tarefa dele, e um botão que leva até a mesa.
- **CA-US18-6** [A] (limite) Dada a Central aberta, quando um agente precisa de mim, então o aviso do topo aparece por cima dela.

## US-19: Passagem de trabalho e daily

**P2.** Vejo a passagem de trabalho e a daily, sem conversa inventada, para entender a equipe só com fatos.

- **CA-US19-1** [A] Dado um chefe, quando chama dois ou mais agentes com até 5 s entre chamadas, então a placa mostra "em andamento" e o telão, a tarefa de cada um. Quando todos saem, "concluída".
- **CA-US19-2** [A] (limite) Dado nenhum encontro, ou um só agente chamado, quando olho a sala de reunião, então ela está vazia, com placa apagada e sem pauta.
- **CA-US19-3** [A] Dada a daily no telão, no painel ou pelo "Abrir…", quando ela aparece, então o selo "Montada a partir do histórico. Ninguém conversou." está visível, também em inglês.
- **CA-US19-4** [A] (erro) Dado um agente que falhou, quando abro a passagem, então ele consta como falha, não como entrega.
- **CA-US19-5** [A] Dado um agente que escreve a outro, quando isso ocorre, então leio só "Falando com outro agente".
