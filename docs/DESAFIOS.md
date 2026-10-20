# As ocorrências

> **Aviso de spoiler.** Este documento conta o que cada ocorrência cobra e onde o agente
> costuma tropeçar. Os gabaritos não estão aqui — eles vivem em
> `src/dados/desafios.json`, que nunca entra no build.

Seis ocorrências na trilha, duas de reserva. Cada uma é uma função que **já existe e está
quebrada de um jeito específico** — nunca uma função em branco. Consertar código alheio é
mais perto do trabalho real do que escrever do zero, e dá a todo mundo o mesmo ponto de
partida, independente de velocidade de digitação.

| # | Ocorrência | Elemento | Nível | Tempo | Defeito |
|---|---|---|---|---|---|
| A1 | Credencial recusada | Conhecimento | recruta | 6 min | cabeçalho de autorização sem `Bearer` |
| A2 | O agente fantasma | Morte | recruta | 6 min | campo que vem `null` |
| A3 | O filtro que não filtra | Energia | recruta | 7 min | URL montada na mão, parâmetros errados |
| A4 | A página presa | Sangue | agente | 12 min | paginação que não avança |
| A5 | O relatório por cidade | Medo | agente | 12 min | acumulação e média erradas |
| A6 | O agente comprometido | Orquídea | investigador | 14 min | cruzar dois endpoints, critério de desempate |

## A1 · Credencial recusada

**Sintoma:** o painel mostra zero ocorrências e o arquivo parece vazio, mas a API está no ar.
**Cobra:** `Authorization: Bearer <token>` e tratar o 401 em vez de quebrar.

O código quebrado manda o token cru no cabeçalho. A API responde **401 com o motivo escrito
no corpo** — `"Envie o cabeçalho Authorization: Bearer <token>"` —, e esse corpo aparece
inteiro em *testar evidências*. A ocorrência inteira é uma lição sobre ler a resposta.

**O tropeço clássico, visto em sala:** o agente implementa a metade fácil do enunciado
(`if status == 401: return None`) e não corrige o cabeçalho. Resultado: a API recusa, a
função devolve `None` para todos os casos, e o tratamento de erro que ele acabou de escrever
é justamente o que esconde a pista. Sem ele, o código quebrava com `KeyError: 'total'` —
barulhento e apontando para a resposta.

**A armadilha protegida:** quem escreve `"Bearer ORDO-2026"` na mão passa no exemplo visível
e reprova nos casos ocultos `TOKEN_ERRADO` e `TOKEN_VAZIO`, que precisam devolver `None`.
É exatamente a falha de segurança que a ocorrência ensina a não cometer.

**Casos ocultos:** token válido, token errado, token vazio. **Limite:** 3 chamadas.

## A2 · O agente fantasma

**Sintoma:** a lista quebra com `TypeError` no meio da página.
**Cobra:** perceber que `agente` vem `null` quando ninguém assumiu a ocorrência.

Não é sobre `try/except`: é sobre entender que o contrato da API admite ausência, e que o
código precisa decidir o que fazer com ela. A ordem de saída importa, então quem filtra
depois de ordenar erra.

**Casos ocultos:** páginas 1, 2, 4 e 6 — algumas com mais fantasmas que outras.
**Limite:** 3 chamadas.

## A3 · O filtro que não filtra

**Sintoma:** 422 e quebra logo em seguida.
**Cobra:** usar `params=` em vez de concatenar a URL na mão.

O código quebrado monta `"/ocorrencias?element=" + elemento + "&city=" + cidade`: nomes de
parâmetro errados (a API aceita `elemento` e `cidade`) e, de quebra, nenhuma codificação —
`"Vilarejo do Sino"` e `"Porto Velho das Chaves"` têm espaços, e um dos casos ocultos usa
cada um deles. É a ocorrência que ensina por que bibliotecas têm `params`.

**Casos ocultos:** quatro combinações de elemento e cidade, duas com espaço no nome.
**Limite:** 3 chamadas.

## A4 · A página presa

**Sintoma:** o relatório sai com 10 linhas quando o arquivo tem dezenas.
**Cobra:** paginação de verdade — ler `proxima_pagina` e parar quando vier `null`.

O laço já está montado; a linha que avança a página é `pagina = None`. A correção é de um
caractere conceitual e de um conceito inteiro: **quem controla o fim do laço é a resposta da
API**, não o código.

**A armadilha protegida:** pedir `limite=999` e trazer tudo numa chamada. O julgamento conta
as chamadas (`max_chamadas: 12`) e verifica `limite_max: 10` — burlar a paginação reprova,
sem ninguém precisar ler o código.

**Casos ocultos:** sem filtro, filtrado por `sangue`, filtrado por `morte`.

## A5 · O relatório por cidade

**Sintoma:** sai uma cidade só, e o nível médio vem com a soma no lugar da média.
**Cobra:** acumular por chave e dividir pelo número certo.

A paginação já está pronta e correta — o enunciado diz para não mexer nela. O erro é
`por_cidade[cidade] = {...}` dentro do laço, que **sobrescreve** em vez de somar. Depois,
`nivel_medio` recebe a soma. Dois erros clássicos de agregação, um de estrutura e um de
aritmética, com `round(x, 2)` cobrado no resultado.

**Detalhe cruel e proposital:** nem todo filtro traz as quatro cidades. Quem inicializa o
dicionário com as quatro na mão passa num caso e reprova em outro.

**Casos ocultos:** sem filtro, `sangue`, `medo`. **Limite:** 12 chamadas, página de 10.

## A6 · O agente comprometido

**Sintoma:** o código pergunta ao `/agentes` quem tem mais ocorrências e responde o nome errado.
**Cobra:** entender que o número pronto responde outra pergunta.

O campo `ocorrencias` do `/agentes` conta o arquivo inteiro — todos os elementos, todos os
níveis. A Ordem perguntou por *um elemento, acima de um nível*. Não há atalho: é preciso
percorrer `/ocorrencias` com os filtros e contar.

Fecha a trilha porque junta tudo: autorização, nulos, parâmetros, paginação e agregação,
mais duas regras de decisão — empate resolvido pela ordem alfabética e `None` quando
ninguém se enquadra. Um dos casos ocultos (`sangue`, `nivel_min=6`) existe só para checar o
`None`.

**Casos ocultos:** quatro, incluindo um vazio e um com empate.

## As reservas

Entram quando a turma anda mais rápido que o previsto, ou substituem uma ocorrência que já
foi gasta na explicação.

**R1 · Portas fechadas** (Medo, 12 min) — o endpoint `/instavel` responde 429 com
`Retry-After`. Cobra repetir a tentativa respeitando o cabeçalho, até seis vezes. O laço já
está pronto; falta olhar o status antes de devolver e dormir o tempo indicado. É a lição de
que erro transitório não é erro de código.

**R2 · Eventos envenenados** (Orquídea, 14 min) — a fila de webhooks chega fora de ordem,
com repetidos e com `" SANGUE "` sujo de espaço e caixa. Três regras em ordem: deduplicar
por `evento_id` mantendo a primeira aparição, normalizar o elemento, ordenar. É higiene de
dados, que é metade do trabalho real.

## Criar uma ocorrência nova

Cada entrada de `src/dados/desafios.json` precisa de:

| Campo | O que é |
|---|---|
| `key`, `title` | identificador e nome na tela |
| `elemento`, `level`, `time_min` | estética, multiplicador de pontos e relógio |
| `fn` | nome da função que o agente deve entregar |
| `story` | o enunciado, em markdown — é o que vai para o registro 3D e para o telão |
| `broken_code` | o código avariado que o agente recebe |
| `gabarito` | a versão correta, usada só para comparar comportamento |
| `examples` | os exemplos visíveis, com `call` e `expected` |
| `casos` | as chamadas ocultas do julgamento, como tuplas de argumentos em texto |
| `limites` | `max_chamadas`, `min_chamadas`, `limite_max` — o que impede a burla |

Os nomes `TOKEN`, `TOKEN_ERRADO` e `TOKEN_VAZIO` estão disponíveis dentro de `casos` e
`examples`. Depois de mexer na API, rode `python scripts/regen_examples.py` para regerar os
valores esperados.

## Conferir a trilha

Duas ferramentas, com propósitos diferentes:

- **`/diag`** — na própria aplicação: roda o gabarito das seis e confere os exemplos. É o
  teste rápido, e prova a pilha inteira funcionando (Vite → worker → Pyodide → `engine.py` →
  `/api`).
- **`scripts/test_api_bank.py`** — a suíte completa. Para cada ocorrência verifica que o
  código quebrado **reprova**, que o gabarito **passa**, que uma solução escrita de outro
  jeito **também passa**, que as burlas conhecidas são **barradas** e que os exemplos batem.

  ```bash
  node scripts/api-local.js &                # Arquivo da Ordem em :8899
  python3 -m http.server 8766 -d legado &    # o motor da v1 em :8766
  python3 scripts/test_api_bank.py
  ```

  Saída esperada: oito linhas verdes e `Todos os desafios passaram.`

**Três regras ao escrever uma ocorrência nova:**

1. O defeito precisa ter **sintoma visível** — zero no painel, lista cortada, nome errado.
   "Está errado" não ensina nada; "o contador diz zero e o arquivo não está vazio" ensina.
2. O enunciado diz **o que a função deve fazer**, nunca como. Se há mais de um jeito certo,
   todos passam — a validação é por comportamento.
3. Se existe um atalho que burla o exercício, **feche-o pelos limites**, não pelo texto.
   Pedir "por favor não use limite=999" é confiar no cliente.
