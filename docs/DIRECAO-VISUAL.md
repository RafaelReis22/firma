# Direção visual

Como a Firma se parece hoje e por quê. Medidas em metros.

## 1. A ideia

**Um escritório de verdade, onde cada agente bate o ponto e acende a luz da mesa.**

- **Luz acesa = trabalhando.** Dá para contar de longe.
- **Luz âmbar e mão levantada = precisa de você.**
- **Cartão de ponto = o agente por dentro.** Nome, cargo, horários.

## 2. O prédio

Um prédio só, visto de cima e aberto no teto, no meio de um quarteirão com rua, calçada, árvores e carros. A entrada fica na ponta esquerda.

| Lugar | O que tem |
|---|---|
| Recepção | balcão, sofá e o letreiro aceso "Firma" |
| Academia | esteiras, bicicleta, pesos e colchonetes, atrás da recepção |
| Direção (sala 0) | a mesa do chefe, três telas, sofá e três quadros |
| Oficina | onde a firma monta os próprios robôs; a mesa redonda do globo é o centro |
| Reunião | mesa para 8, telão, quadro de tarefas |
| Convivência | sofá, videogame, xadrez, pebolim, café e mesinhas |
| Salas de equipe | 6 mesas, lousa e o canto do time |
| Corredor | atravessa o prédio; todas as salas abrem para ele |

- Sala: 9,0 × 7,0, pé-direito de 3,0. A Oficina avança 1,5 sobre a calçada. As salas da frente são cortadas a 2,28, para não esconder o fundo; as de trás, a 3,10.
- O prédio tem quatro salas de equipe fixas. Precisou de mais, ele cresce para a direita de duas em duas, até a sala 11. As salas novas sobem do chão e somem 4 s depois de esvaziar.
- Sala sem ninguém continua mobiliada e com a luz do teto ligada, só um pouco mais baixa. Nunca vira um buraco escuro.
- **Nada flutua.** Luminária tem pé, está na mesa ou presa à parede: o teto é cortado, então não há de onde pender.
- Na frente de cada sala só há peça baixa. O que é alto fica no fundo e nos lados.

**Mesas frente a frente.** Três arranjos, que se alternam conforme a sala nasce; vizinhas nunca repetem:

| Arranjo | Como é |
|---|---|
| Ilha | seis mesas num bloco, três de frente para três, com jardineira e luminária comprida no meio |
| Bancada | duas mesas junto da janela e uma ilha de quatro |
| Duplas | três pares, cada um no seu tapete |

**O canto do time** muda com o departamento: Produto tem o mural de cartões; Arquitetura e IA, a planta grande e a maquete do prédio; Frontend, Backend e Infra, a prateleira de equipamentos e uma mesa alta; Qualidade e Revisão, a bancada de testes. Os outros têm uma estante de livros.

**Mesa.** Uma tela principal, com o que o agente faz, e uma ou duas de apoio, com código genérico que ninguém confunde com o do usuário. A luminária acende quando a pessoa trabalha. No canto, um globo de luz numa haste, que cresce quando a câmera se afasta:

| `luz` | Globo da haste | Luminária da mesa |
|---|---|---|
| apagada | cinza-claro | apagada |
| fraca | amarelo pálido | apagada |
| acesa | amarelo quente | morna |
| chamando | âmbar, pulsando a cada 1,6 s; fixo com movimento reduzido | âmbar, o ponto mais forte da cena |

**A Oficina** tem dois ajudantes. O **Malote** é um robô de carvalho que leva papel pelo corredor e espera quando há alguém na frente. O **Gancho** é um braço que corre num trilho, ilumina a peça de quem está na bancada e entrega ferramenta; às vezes erra o lugar e corrige. Na mesa redonda gira um globo com uma janela acesa por agente trabalhando, âmbar para quem precisa de você. Fora o globo e a tela "Agora", é tudo ambiente.

## 3. Luz e materiais

Há **dia** e **noite**, e quem escolhe é o tema claro ou escuro do sistema.

- **A luz é calculada antes**, no Blender, e gravada numa imagem por tipo de sala e por tema. É ela que dá luz rebatida e sombra de contato sem pesar.
- **As luminárias das mesas** ficam num mapa à parte. O navegador acende uma por uma.
- **No navegador**, uma luz geral, um sol e uma contraluz iluminam só as pessoas e os objetos soltos. Tom AgX, sem pós-processamento.
- **De noite**, janelas dos prédios e postes acendem. A luz do teto continua ligada.
- O quarteirão some aos poucos numa névoa da cor do céu.

Por dentro o prédio é escuro nos materiais e claro na luz, para pessoas, telas e quadros se destacarem:

| Material | Cor de base |
|---|---|
| Parede | azul-acinzentado `#3A4250` |
| Piso das salas | concreto polido `#7D828A` |
| Direção e Convivência | tábua de carvalho queimado `#6F5747` |
| Metal e telas | `#1B1C1F` |

**Tapete e linha de luz da parede, por família de departamento:** produto, entrega e marketing `#4A6596`; arquitetura, IA e pesquisa `#8A4F3C`; frontend, backend, dados e design `#5C4A86`; qualidade, revisão e segurança `#3F6B55`; infra, confiabilidade, suporte e documentação `#3C6A78`; sem departamento `#46546E`.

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

**Elas descansam.** Disponível há mais de um minuto, a pessoa vai para a convivência, a academia, a recepção, a bancada da Oficina ou um banco na calçada. Com caneca ou papel na mão, anda mais devagar. De tempos em tempos troca de lugar, pega café ou visita alguém, no máximo três andando ao mesmo tempo. Voltou a trabalhar, volta à mesa. **Quem precisa de você nunca sai da mesa.**

Isso é só ambiente: nunca vira linha no cartão, nem conta como reunião. A sala de reunião não é encenada.

Com movimento reduzido, todos ficam parados à mesa e a câmera corta em vez de voar.

## 5. Telas, placas e quadros

Só entra conteúdo verdadeiro. Sem dado, o quadro diz "Nada ainda".

| Onde | Mostra |
|---|---|
| Tela principal da mesa | nome, frase do contrato e duração |
| Placa da sala | departamento e quantos trabalham; âmbar se alguém chama |
| Placa da reunião | "Em andamento" ou "Concluída", conforme a última passagem de trabalho; sem passagem, só o nome |
| Quadros da Direção | como a Firma funciona, planta do andar, o que acontece agora |
| Lousa das equipes e quadro da reunião | em andamento, travado, entregue |
| Mural do Produto | um cartão por agente, na coluna da situação dele |
| Tela "Agora" da Oficina | quem está trabalhando e no quê |
| Telão da reunião | a passagem de trabalho em andamento, com a tarefa e o resultado de cada um; sem passagem, a daily em três colunas, sempre com o selo "Montada a partir do histórico. Ninguém conversou." |

Os outros quadros e telas da Oficina são desenhos dos projetos da firma, sem número. Etiqueta nunca cobre outra, nem uma pessoa, nem fica debaixo de painel. Quando não cabe, some a menos importante.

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
| Ninguém | "Ninguém na firma. Abra o Claude Code neste Mac e ele aparece aqui. Para ver também os agentes que trabalham na nuvem, rode "npm run nuvem" na pasta da Firma." |
| Sem conexão | cena apagada e "Sem conexão há 12 s. Isto é o último estado recebido." |
| Sem 3D | a lista ocupa a tela |

## 8. Demo

**No computador:** a capa, que é uma foto da própria cena, fica no lugar até o prédio chegar. Título "Veja seus agentes de código trabalhando" e selo "dados fictícios". A fita abre com 9 agentes; aos 2,5 s alguém levanta a mão.

**No celular (até 760 de largura):** sem 3D. Capa no topo, lista viva com a mesma fita e o convite para abrir no computador.

## 9. Proibido

Personagem de desenho; néon; emoji; barra de progresso ou porcentagem inventada; balão de fala; texto fingindo ser código do usuário; nome, voz ou visual de filme.
