# Projeto Orquídea

**Plataforma de desafio de API ao vivo, com estética de Ordem Paranormal, para uma turma inteira jogar ao mesmo tempo.**

Quem conduz libera uma *ocorrência* pelo telão. Cada agente recebe uma função Python
quebrada que consome uma API real, tem alguns minutos para consertar, testa contra a
própria API e sela o arquivo. Quando o tempo fecha, a Ordem dá o parecer: o código de
cada um é executado contra registros que ele nunca viu, e o quadro sobe no projetor.

Construído para o **Geração Caldeira — IA e Dados 2026**, turma de 50 agentes, aula de
**28/10/2026**.

🔗 **[projeto-orquidea.vercel.app](https://projeto-orquidea.vercel.app)** · 📄 [English](README.en.md)

![O agente resolve a ocorrência](docs/img/agente-resolve.gif)

---

## Sumário

- [Por que ele existe](#por-que-ele-existe)
- [As três telas](#as-três-telas)
- [A trilha](#a-trilha)
- [Como o código é corrigido](#como-o-código-é-corrigido)
- [O que o agente não pode ver](#o-que-o-agente-não-pode-ver)
- [Arquitetura em um minuto](#arquitetura-em-um-minuto)
- [Rodar na sua máquina](#rodar-na-sua-máquina)
- [Publicar](#publicar)
- [Documentação](#documentação)
- [Plano B](#plano-b)

---

## Por que ele existe

Consumir API é a tarefa mais cotidiana de quem trabalha com dados, e a mais mal
ensinada: o aluno copia um trecho que funciona, não lê o que volta, e descobre o
cabeçalho errado só quando o painel mostra zero. O Orquídea transforma isso em
ocorrência policial — cada defeito é uma falha de campo com sintoma, enunciado e
prazo —, e cobra o que a aula normalmente não cobra: **ler a resposta da API**.

Três regras de desenho vieram daí:

| Regra | Consequência no produto |
|---|---|
| O erro tem que ser barulhento | O retorno cru da API aparece na tela do agente, com status e corpo |
| O julgamento tem que ser honesto | O código roda contra registros ocultos, não é comparado com texto |
| A sala não pode travar | Nada depende de CDN externo, e cada falha tem uma saída escrita na tela |

## As três telas

### Quem conduz — `/host`

Carrega o dossiê, abre a sala e recebe três endereços: o do telão, o da turma e o
código curto para quem perder o link. É também daqui que as ocorrências são liberadas
e os pareceres publicados.

![A sala do host, com os três endereços](docs/img/host-saguao.png)

O painel **máquinas da turma** é a checagem automática do saguão: enquanto os agentes
digitam o nick, cada navegador baixa o Python, bate na API e responde se conseguiu.
Com cinquenta computadores que só existem no dia da aula, esse é o único ensaio
possível — e ele acontece sozinho, antes de a primeira ocorrência abrir.

![A turma entrando e a contagem fechando](docs/img/host-saguao.gif)

![Uma máquina com problema aparece com nome e motivo](docs/img/host-maquina-ruim.png)

### O agente — `/`

Na primeira vez que abre o link, o terminal da Ordem se apresenta: o selo fecha
marca a marca enquanto a conexão é estabelecida.

![A abertura](docs/img/abertura.gif)

Depois disso é entrar pelo link ou pelo código, escolher um nick, ler um briefing
curto e cair na ocorrência: o registro em 3D à esquerda, o terminal Python à
direita, a ampulheta correndo.

![A ocorrência aberta](docs/img/agente-ocorrencia.png)

Em **testar evidências** o código roda no próprio navegador e o retorno da API aparece
inteiro — status, URL e corpo formatado. É a diferença entre adivinhar e depurar.

![O retorno da API aberto](docs/img/agente-evidencias.png)

### O telão — `/telao/CODIGO`

A sala do ritual em 3D gira no saguão enquanto a turma chega, com o código da
operação e os nomes de quem já entrou. Abre em qualquer máquina, não só na de
quem conduz.

![O saguão no telão](docs/img/telao-saguao.gif)

Durante a ocorrência, a ampulheta corre e a barra de arquivos selados enche
conforme a turma entrega:

![O telão durante a ocorrência](docs/img/telao-ocorrencia.png)

Quando o tempo fecha, o parecer: quantos selaram a marca, quem passou e quem não.

![O parecer da Ordem](docs/img/telao-parecer.png)

E o quadro de agentes, com as patentes subindo a cada ocorrência:

![O quadro de agentes](docs/img/telao-quadro.gif)

No fim das seis, o ritual — o selo completo e a orquídea abrindo:

![O ritual final](docs/img/telao-ritual.gif)

### A jornada do agente

| | |
|---|---|
| ![Identificação](docs/img/agente-identificacao.png) | ![Briefing](docs/img/agente-briefing.png) |
| O agente entra pelo link e escolhe um nick | Um briefing curto o nomeia e situa a operação |
| ![Telão no saguão](docs/img/telao-saguao.png) | ![Laudo da Ordem](docs/img/agente-laudo.png) |
| O telão espera a turma com o código da sala | Reprovado, ele recebe o registro em que o código dele falhou |

## A trilha

Seis ocorrências, 45 minutos de relógio somados, dificuldade crescente. Cada uma é uma
função que já existe e está quebrada de um jeito específico, e todas se resolvem com uma
única chamada à API — a trilha é calibrada pela aula de API da turma e não pede nada que
ela não tenha visto.

| # | Ocorrência | Elemento | Nível | Tempo | O que cobra |
|---|---|---|---|---|---|
| 1 | O painel mudo | Conhecimento | recruta | 5 min | a resposta não é o conteúdo: falta `.json()` |
| 2 | A ficha que não abre | Morte | recruta | 6 min | parâmetro de rota, não de consulta |
| 3 | O filtro que não filtra | Energia | recruta | 6 min | `params=` em vez de montar a URL na mão |
| 4 | A ocorrência que não existe | Sangue | recruta | 7 min | olhar o `status_code` antes de ler o corpo |
| 5 | Credencial recusada | Medo | agente | 9 min | cabeçalho `Bearer` e leitura do 401 |
| 6 | O mapa do elemento | Orquídea | agente | 12 min | percorrer a lista do JSON e acumular |

Duas reservas (`R1` forma real do JSON e `R2` página contra total) ficam no dossiê para
quando a turma anda mais rápido que o previsto.

Detalhe de cada uma, com a armadilha e o que ela ensina: **[docs/DESAFIOS.md](docs/DESAFIOS.md)**.

## Como o código é corrigido

Nada de comparar texto com gabarito. Quando o tempo fecha, o navegador de quem conduz
executa **o código de cada agente** contra uma bateria de registros ocultos e compara o
comportamento com o do gabarito:

```
código do agente ─┐
                  ├─► mesma bateria de casos ─► os dois resultados batem? ─► selo
gabarito oculto ──┘
```

Isso tem três consequências que importam em sala:

- **Qualquer solução correta passa.** Não existe "o jeito certo de escrever".
- **Chumbar o valor não passa.** Em A1, quem escreve `"Bearer ORDO-2026"` na mão acerta o
  exemplo visível e falha nos casos ocultos — que é justamente a falha de segurança que a
  ocorrência ensina a não cometer.
- **O formato não derruba ninguém.** Código vindo de um chat ou de um PDF chega com espaço
  invisível, aspa tipográfica e tabulação misturada; o executor normaliza isso antes de
  compilar e **conta ao agente o que ajustou**.

## O que o agente não pode ver

Requisito do professor, desde o primeiro dia: *nenhum aluno encontra resposta no código-fonte
ou nos diretórios*. O que foi feito para isso:

- O dossiê com os gabaritos **nunca entra no build** — mora em `src/dados/`, e quem conduz o
  carrega por um seletor de arquivo. Ele existe só na memória daquele navegador.
- A sala nasce com as seis ocorrências em forma de **talão** (número, elemento, nível, tempo).
  O enunciado e o código quebrado de cada uma só são publicados no instante em que ela abre.
- O banco só devolve ao agente **o próprio envio** — o código do colega ao lado não é legível
  nem com o DevTools aberto, porque a política de leitura é do servidor, não da tela.
- O build sai **sem sourcemap**: publicá-lo entregaria o TypeScript original de bandeja.

## Arquitetura em um minuto

```mermaid
flowchart LR
  subgraph conduz["Navegador de quem conduz"]
    H["Tela do host"] --> G[("dossiê + gabaritos<br>só nesta máquina")]
    H --> PY1["Pyodide<br>julga os envios"]
  end
  subgraph agente["Navegador do agente"]
    A["Tela do agente"] --> PY2["Pyodide<br>testa evidências"]
  end
  T["Telão"]
  SB[("Supabase<br>Postgres + RLS + Realtime")]
  API["Arquivo da Ordem<br>função serverless"]
  H <--> SB
  A <--> SB
  T <--> SB
  PY1 --> API
  PY2 --> API
```

Pontos que explicam o resto:

- **O Python roda no navegador.** Pyodide num Web Worker, servido do nosso próprio domínio
  (nada de CDN em rede de evento), com três tentativas de carregamento e prazo em cada uma.
- **O transporte é por intenção, não por publicação.** A interface tem `abrirSala`,
  `entrarNaSala`, `mudarFase`, `selar`, `julgar` — e não um `publique este objeto`. É o que
  permite ao banco autorizar cada operação: o agente só insere o próprio envio, só quem
  conduz muda a fase e lança pontos.
- **Duas implementações do mesmo transporte.** Supabase para a aula; `localStorage` +
  `BroadcastChannel` para ensaiar sozinho, em abas, sem rede (`?demo`).
- **A API é determinística.** `api/ordem.js` gera 57 ocorrências com um gerador de números
  pseudoaleatórios de semente fixa: a mesma resposta em qualquer chamada, em qualquer máquina.

Tudo detalhado em **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

## Rodar na sua máquina

Precisa de **Node 20+**. O `npm run dev` baixa o Pyodide na primeira vez (≈12 MB).

```bash
git clone https://github.com/scale-richard/projeto-orquidea.git
cd projeto-orquidea
npm install
cp .env.example .env.local     # opcional: sem isto, roda no modo local
```

Dois terminais:

```bash
npm run api    # Arquivo da Ordem (API falsa) em :8899
npm run dev    # aplicação em :8765
```

| Endereço | Quem usa |
|---|---|
| `localhost:8765/host` | quem conduz |
| `localhost:8765/` | o agente |
| `localhost:8765/telao/CODIGO` | o projetor |
| `localhost:8765/diag` | diagnóstico: roda o gabarito das seis e confere os exemplos |

Sem as variáveis do Supabase — ou com `?demo` no endereço — a partida acontece só naquele
navegador, entre abas. Serve para ensaiar a aula inteira offline; a tela de quem conduz diz
**LOCAL — SÓ ESTE NAVEGADOR** em vermelho para o engano não passar despercebido.

## Publicar

O projeto sobe inteiro na Vercel: a aplicação é estática, `/api` é função serverless do
mesmo projeto e o Supabase guarda as salas.

1. **Supabase** — crie o projeto, habilite *Anonymous sign-ins* e rode
   [`supabase/schema.sql`](supabase/schema.sql) no SQL Editor (tabelas, políticas de RLS e
   publicação do Realtime).
2. **Vercel** — importe o repositório e cadastre `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_ANON_KEY`. O `prebuild` baixa o Pyodide sozinho.
3. **Antes da aula** — leia o [runbook](docs/CONDUZIR.md). Tem um ajuste de limite de
   credenciais por IP que decide se a turma inteira consegue entrar.

## Documentação

| Documento | Para quê |
|---|---|
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | como cada peça funciona e por que ela é assim |
| [docs/CONDUZIR.md](docs/CONDUZIR.md) | runbook do dia: véspera, aula, e o que fazer quando algo falha |
| [docs/DESAFIOS.md](docs/DESAFIOS.md) | as seis ocorrências, a armadilha de cada uma, como criar outras |
| [docs/DECISOES.md](docs/DECISOES.md) | as decisões difíceis, com o que foi medido antes de decidir |
| [ROADMAP.md](ROADMAP.md) | estado atual e o que ficou de fora |

## Plano B

A versão v1, em arquivo único, está em [`legado/index.html`](legado/) e na tag
`v1-arquivo-unico`. Abre direto no navegador, sem build, sem rede. Se tudo mais falhar no
dia 28, a aula acontece com ela.

---

Feito para a turma de IA e Dados do Geração Caldeira. Os comentários do código estão em
português e explicam *por que* cada decisão existe — não o que a linha faz.
