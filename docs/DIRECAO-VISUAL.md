# Direção visual

Como a Firma se parece hoje e por quê. Medidas em metros.

## 1. A ideia

**Um escritório de verdade, onde cada agente bate o ponto e acende a luz da mesa.**

- **Luz acesa = trabalhando.** Dá para contar de longe.
- **Luz âmbar e mão levantada = precisa de você.**
- **Cartão de ponto = o agente por dentro.** Nome, cargo, horários.

## 2. O prédio

Um prédio só, visto de cima e aberto no teto, no meio de um quarteirão com rua, calçada, árvores e carros.

| Lugar | O que tem |
|---|---|
| Corredor | atravessa o prédio; todas as salas abrem para ele |
| Direção (sala 0) | a mesa do chefe, três telas, sofá e três quadros |
| Salas de equipe | 6 mesas em duas fileiras, lousa, estante |
| Reunião | mesa para 8, telão com a daily, quadro de tarefas |
| Recepção | balcão, sofá e a placa "Firma" |
| Convivência | sofá, videogame, xadrez, pebolim, café e mesinhas |
| Academia | esteiras, bicicleta, pesos e colchonetes, ao lado da recepção |

- Sala: 9,0 × 7,0, pé-direito de 3,0. As salas da frente são cortadas a 2,28, para não esconder o fundo; as de trás, a 3,10.
- O prédio tem quatro salas de equipe fixas. Precisou de mais, ele cresce para a esquerda de duas em duas, até a sala 11. As salas novas sobem do chão e somem 4 s depois de esvaziar.
- Sala sem ninguém continua mobiliada, com a luz baixa. Mesa vaga é móvel de verdade, com a lâmpada apagada.

**Mesa.** Uma tela principal, com o que o agente faz, e uma ou duas de apoio, com código genérico que ninguém confunde com o do usuário. No canto, um globo de luz numa haste, que cresce quando a câmera se afasta:

| `luz` | Globo |
|---|---|
| apagada | cinza-claro |
| fraca | amarelo pálido |
| acesa | amarelo quente |
| chamando | âmbar, pulsando a cada 1,6 s; fixo com movimento reduzido |

## 3. Luz e materiais

Há **dia** e **noite**, e quem escolhe é o tema claro ou escuro do sistema.

- **A luz é calculada antes**, no Blender, e gravada numa imagem por tipo de sala e por tema. É ela que dá luz rebatida e sombra de contato sem pesar.
- **No navegador**, uma luz geral e um sol iluminam só as pessoas e os objetos soltos. Tom AgX, sem pós-processamento.
- **De noite**, janelas dos prédios e luminárias acendem. Sala vazia fica azulada e escura.
- O quarteirão some aos poucos numa névoa da cor do céu.

| Material | Cor |
|---|---|
| Parede | `#E2DFD8` |
| Piso das salas | tábua de carvalho |
| Metal e telas | `#1B1C1F` |

**Tapete por família de departamento:** produto, entrega e marketing `#B5754F`; arquitetura, design e pesquisa `#7D8EA8`; frontend, backend, dados e IA `#C79A3A`; qualidade, revisão e segurança `#8A8F63`; infra, confiabilidade, suporte e documentação `#8A5F66`; o resto `#8F8A80`.

## 4. Pessoas

Seis pessoas inventadas, realistas e vestidas para o trabalho. O corpo sai do id do agente: o mesmo agente tem sempre o mesmo. Na Direção é sempre a mesma pessoa. O que diferencia dois agentes é o nome, não o rosto.

| `animacao` | Pose |
|---|---|
| digitando | mãos no teclado |
| lendo | mãos paradas, cabeça acompanha a tela |
| pensando | mão no queixo |
| recostado | encosto para trás |
| mao_levantada | braço no alto |
| abatido | cabeça baixa |
| parado | respiração só |

**Elas andam.** Quem chega entra pela porta da sala, vai até a mesa e senta. Quem termina levanta e sai pela porta, com um papel na mão. Ninguém atravessa parede.

**Elas descansam.** Disponível há mais de um minuto, a pessoa vai para a convivência, a academia, a recepção ou um banco na calçada. De tempos em tempos troca de lugar, pega café ou visita alguém, no máximo três andando ao mesmo tempo. Voltou a trabalhar, volta à mesa. **Quem precisa de você nunca sai da mesa.**

Isso é só ambiente: nunca vira linha no cartão, nem conta como reunião. A sala de reunião não é encenada.

Com movimento reduzido, todos ficam parados à mesa e a câmera corta em vez de voar.

## 5. Telas, placas e quadros

Só entra conteúdo verdadeiro. Sem dado, o quadro diz "Nada ainda".

| Onde | Mostra |
|---|---|
| Tela principal da mesa | nome, frase do contrato e duração |
| Placa da sala | departamento e quantos trabalham; âmbar se alguém chama |
| Quadros da Direção | como a Firma funciona, planta do andar, o que acontece agora |
| Lousa das equipes e quadro da reunião | em andamento, travado, entregue |
| Telão da reunião | daily em três colunas, sempre com o selo "Montada a partir do histórico. Ninguém conversou." |

Etiqueta nunca cobre outra nem fica debaixo de painel. Quando não cabe, some a menos importante.

## 6. Câmera

Lente de 26°. Três vistas: `andar` (o prédio todo), `sala` e `mesa`. Arrastar move ou gira, conforme o botão "Mover" ou "Girar". Dois cliques aproximam. Setas ou WASD movem; Q e E giram.

## 7. Interface

**Fontes:** Archivo (texto), Martian Mono (só horários e caminhos) e Patrick Hand (só nos quadros da cena). Todas OFL.

| Papel | Cor |
|---|---|
| Cartão | `#EDEFE6` |
| Texto / secundário | `#1C2A25` / `#4A5A52` |
| Horário carimbado | `#1746C9` |
| Precisa de você | fundo `#F2A31B`, texto `#1C2A25` |
| Falha | `#A3261B` |
| Barra sobre a cena | `#16211D` a 86%, texto `#EEF1E8` |

`#F2A31B` nunca é cor de texto sobre o cartão: não dá para ler.

- **Topo, à esquerda:** nome, "ao vivo" ou "demonstração", quantos trabalham.
- **Topo, no centro:** faixa âmbar, só quando alguém precisa. Clique ou tecla **N** leva até a pessoa.
- **Direita:** cartão de ponto.
- **Esquerda:** lista, tecla **L**. Aberta ao vivo, fechada no demo.
- **Embaixo:** "Abrir…", tecla **/**, com uma frase curta do estado real.

| Situação | Mostra |
|---|---|
| Ninguém | "Ninguém na firma. Abra o Claude Code neste Mac e ele aparece aqui. Os agentes que você dispara pelo aplicativo do Claude, na nuvem, ainda não aparecem aqui." |
| Sem conexão | cena apagada e "Sem conexão há 12 s. Isto é o último estado recebido." |
| Sem 3D | a lista ocupa a tela |

## 8. Demo

**No computador:** a capa, que é uma foto da própria cena, fica no lugar até o prédio chegar. Título "Veja seus agentes de código trabalhando" e selo "dados fictícios". A fita abre com 9 agentes; aos 2,5 s alguém levanta a mão.

**No celular (até 760 de largura):** sem 3D. Capa no topo, lista viva com a mesma fita e o convite para abrir no computador.

## 9. Proibido

Personagem de desenho; néon; emoji; barra de progresso ou porcentagem inventada; balão de fala; texto fingindo ser código do usuário; nome, voz ou visual de filme.
