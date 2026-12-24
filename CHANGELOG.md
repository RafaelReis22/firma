# Changelog

Versão mais nova no topo. As regras de versão estão em [docs/processo.md](docs/processo.md).

## Ainda sem versão

Primeira versão pública: um escritório em 3D para ver os agentes do Claude Code trabalhando no seu computador.

**Limite:** para ver os agentes da nuvem é preciso ligar, com `npm run nuvem`.

### Adicionado

- Sessões abertas no terminal e no aplicativo do computador aparecem sem instalar nem configurar nada no Claude Code.
- Agentes da nuvem, opcional: um plugin na sua conta do Claude avisa cada passo, cifrado, e só o seu computador abre.
- Topo, lista, quadro, placas e Central contam quem trabalha pela mesma regra. Tarefa que falhou de vez fica em "Parou com erro".
- Prédio com salas por departamento, sala do chefe, reunião, recepção, oficina, convivência e academia, de dia e de noite.
- Salas de equipe com mesas frente a frente em três arranjos, e um canto próprio para cada time.
- Luminária acesa na mesa de quem trabalha e âmbar na de quem precisa de você.
- Oficina com o Malote, o Gancho e um globo com uma janela acesa por agente trabalhando.
- A placa da reunião diz se a passagem de trabalho está em andamento ou concluída, e o telão mostra a tarefa de cada um.
- Estado de cada agente na luz, no corpo e na tela. Quem está livre anda e descansa.
- Cartão de ponto, lista em texto e aviso "precisa de você".
- Quadros, passagens de trabalho e daily montados só com fatos.
- Campo "Abrir…".
- Central: um holograma sobre a mesa da Oficina, pela tecla C, pelo botão ou clicando no globo. Mostra um agente à mesa, o prédio em miniatura, o que está rodando, quem precisa de você, o quadro, como a Firma funciona e o Malote em peças. Entende os mesmos pedidos do "Abrir…", em português e inglês, e funciona no celular.
- Um globo menor na mesa da Direção, com as mesmas janelas acesas, que também abre a Central.
- Tarefas somente leitura, com confirmação, resposta na tela e botão de parar.
- Demonstração em português e inglês, também no celular.

### Segurança

- Acesso só pelo próprio computador, com código de uso único.
- O texto das conversas observadas não vai para a tela.
- `@` numa tarefa só cita arquivo de dentro do projeto, e nunca `.env`.
