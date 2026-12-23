# Roadmap

A ordem pode mudar. O que o produto nunca faz não muda.

## Hoje

Pronto e com teste: ler as sessões do computador, o escritório em 3D, a lista, o cartão, o aviso "precisa de você", os quadros, a daily, "Abrir…", dar tarefa somente leitura, ler a resposta, parar, e o demo.

`claude -p` com os argumentos da BASE §10 e uma sessão de terminal já foram vistos funcionando num Mac.

## O que falta na v1

**Conferir com o Claude Code de verdade:**

- Negar um pedido e aprovar outro no terminal, e ver a mão baixar (CA-US04-3). Hoje só a negação foi vista, numa leitura gravada.
- Sessão local do aplicativo do computador e do editor.
- Dez agentes ao mesmo tempo (CA-US01-6) e 20 agentes a 45 quadros por segundo (CA-US02-8).
- Sessão nova aparecer em até 1 s (CA-US01-1): num Mac levou 1,5 s.
- Que o `.env` de um repositório não é lido por uma tarefa (CA-US05-6).
- VoiceOver, Safari e Firefox.

**Acertar no código:**

- Agente com erro aparece em "Travado" no quadro e em "Trabalhando" na lista (CA-US12-1).
- O número de "trabalhando" no topo não conta quem espera a equipe; a lista conta. Falta escolher uma regra só.
- A sala de reunião não mostra se a passagem de trabalho está em andamento ou concluída (CA-US19-1). O painel mostra.
- De longe, a etiqueta cobre a pessoa quando duas mesas vizinhas estão ocupadas.

## v1.1: enxergar a nuvem

1. **Agentes da nuvem.** Um plugin envia eventos limpos e cifrados para um ponto de encontro, e o computador busca. Quem hospeda vê quantidade, hora e tamanho, nunca o conteúdo. O desenho está em [arquitetura](arquitetura.md), seção 7.
2. **Aprovar pela tela** os pedidos das tarefas que a Firma lançou, sempre com clique. Sessão aberta fora dela continua só para ver.
3. **Uso do plano**, se houver fonte confiável para o número.
4. **Gravar fitas** do que aconteceu, sem conteúdo de conversa.

## v1.2: interagir mais

Sem ordem fechada: reuniões em que agentes conversam, com custo estimado e confirmação antes; voz no "Abrir…", avisando para onde vai o áudio; replay de um dia; telão com CI e gasto; primeira pessoa; pausar e retomar.

## O que nunca entra

- **Aprovar sozinho** ou pular os pedidos de permissão.
- **Chefe inventado.** Chefe é só quem de fato chamou outro agente.
- **Porcentagem de progresso.** A Firma não sabe quanto falta.
- **Conversa ou reunião inventada.**
- **Agente criado para encher sala.** A Firma reconhece papéis; não cria gente.
