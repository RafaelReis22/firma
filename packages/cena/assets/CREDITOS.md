# Créditos dos arquivos da cena

Conferido em 23/12/2026. "Do projeto" quer dizer: feito para a Firma, sob a mesma licença MIT do código.

## Modelos

| Arquivo | Origem | Licença | O que foi feito aqui |
|---|---|---|---|
| `equipe-ilha`, `equipe-bancada`, `equipe-duplas`, `cantos`, `direcao`, `reuniao`, `recepcao`, `oficina`, `convivencia`, `academia`, `predio`, `anexo`, `terreno` (`.glb`) | Modelados por código no Blender (`modelos/andar.py`) | Do projeto | tudo |
| `caio`, `ana`, `davi`, `lia`, `bruno`, `nina` (`.glb`) | [MakeHuman](http://www.makehumancommunity.org), de Data Collection AB, Joel Palmius, Jonas Hauquier e equipe, no pacote npm `ara3d-data` 1.4.0, de Joshua Olatunde. Esqueleto do [MPFB2](https://github.com/makehumancommunity/mpfb2) | CC0 1.0 | Corpos, roupas e cores montados para a Firma (`modelos/clipes/fazer.py`) |

As pessoas são inventadas. O Malote, o Gancho e a bicicleta de carga da Oficina são desenhos próprios da Firma.

## Texturas e luz

| Arquivo | Origem | Licença |
|---|---|---|
| `piso`, `carvalho`, `trama` (`.webp`) | Geradas por código | Do projeto |
| `luz-*.webp` | Luz calculada no Cycles, do Blender. Ruído tirado com Open Image Denoise, que é ferramenta e não vai no pacote | Do projeto |
| `capa.webp` | Foto da própria cena, com dados fictícios | Do projeto |
| `andar.json` | Medidas e lugares gerados pelos scripts | Do projeto |

## Animações

| Arquivo (`.glb`) | Origem | Licença | O que foi feito aqui |
|---|---|---|---|
| `digitando`, `sentado`, `sentado-falando`, `sentar`, `levantar`, `em-pe`, `em-pe-falando`, `ouvindo`, `telefone`, `andar`, `andar-carregando`, `correr` | [Mesh2Motion](https://github.com/scottpetrovic/mesh2motion-app) | CC0 1.0 | Ajustadas a cada corpo; mãos no teclado refeitas |
| `pedalar`, `halter`, `barra`, `alongar`, `pebolim` | Feitas por código sobre poses paradas do Mesh2Motion | Do projeto e CC0 1.0 | O movimento |

## Fontes

| Fonte | Autoria | Licença |
|---|---|---|
| Patrick Hand (`patrick-hand.woff2`, recorte latino do Fontsource) | Patrick Wagesreiter | SIL OFL 1.1, em `patrick-hand-OFL.txt` |
| Archivo | The Archivo Project Authors | SIL OFL 1.1 |
| Martian Mono | The Martian Mono Project Authors | SIL OFL 1.1 |

## Bibliotecas incluídas na tela e no demo

React, three.js, @react-three/fiber, zustand e outras, todas MIT. O texto das licenças sai junto em cada build: `licencas.txt` (fontes e as que não trazem o texto) e `licencas-bibliotecas.md`.
