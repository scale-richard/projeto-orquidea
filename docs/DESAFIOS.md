# As ocorrências

> **Aviso de spoiler.** Este documento conta o que cada ocorrência cobra e onde o agente
> costuma tropeçar. Os gabaritos não estão aqui — eles vivem em
> `src/dados/desafios.json`, que nunca entra no build.

Seis ocorrências, todas sobre a fila de webhooks. Cada uma é uma função que **já existe e
está quebrada de um jeito específico** — nunca uma função em branco. Consertar código alheio
é mais perto do trabalho real do que escrever do zero, e dá a todo mundo o mesmo ponto de
partida, independente de velocidade de digitação.

**A trilha segue o resumo da própria aula 15**, na ordem em que ele aparece no slide:

> Webhook avisa. API confirma. Status code responde. Segredo prova. Id evita repetir.

Cinco frases, cinco ocorrências fáceis, uma por ideia. A sexta junta as três regras de
processamento num lote só. Cinco fáceis e uma média, e não quatro e duas: o assunto é novo
e a turma vinha de uma trilha que pesou, então o degrau único no fim é mais seguro que dois.

| # | Ocorrência | Elemento | Tempo | Defeito | Ideia nova |
|---|---|---|---|---|---|
| A1 | Os avisos chegaram | Conhecimento | 5 min | devolve `dados.id` no lugar de `evento_id` | o aviso tem id próprio |
| A2 | O aviso está velho | Morte | 7 min | lê o nível de dentro do aviso | o webhook avisa, a API confirma |
| A3 | A assinatura não bate | Energia | 7 min | faz a conta e não compara | o segredo prova |
| A4 | O mesmo aviso duas vezes | Sangue | 6 min | aceita toda chegada | o id evita repetir |
| A5 | O serviço que diz não | Medo | 7 min | chama uma vez e desiste | 429 não é erro seu |
| A6 | O lote inteiro | Orquídea | 13 min | não deduplica e não limpa o campo | as três regras juntas |

45 minutos de relógio somados. O enunciado de cada uma traz a **cara do JSON** e o que fazer
em **passos numerados** — não por enfeite: enunciado que vira parágrafo corrido não é lido
sob relógio, e o agente já tem um bug para decifrar.

## A1 · Os avisos chegaram

**Sintoma:** a lista sai com números, mas são os números errados.
**Cobra:** separar o id **do aviso** do id **da ocorrência de que ele fala**.

Todo aviso tem `evento_id` e `dados.id`, e os dois são inteiros de quatro dígitos. É a
confusão que torna o resto da trilha impossível: sem distinguir os dois, não há como
deduplicar depois. Por isso vem primeiro, e por isso é a mais curta.

**Casos ocultos:** os dois tipos de evento. **Atalho fechado:** decorar a lista do exemplo
não passa — `min_chamadas: 1` exige falar com a API, e o outro tipo tem outra resposta.

## A2 · O aviso está velho

**Sintoma:** o nível devolvido não é o nível que está na ficha da ocorrência.
**Cobra:** ir confirmar na fonte em vez de confiar no que o aviso carrega.

Um aviso a cada três chega com o nível defasado — a ocorrência mudou depois que ele saiu.
Isso é comportamento, não texto de slide: quem lê de dentro do aviso **reprova de verdade**.
É a ocorrência que mais ensina da trilha, e a única com duas chamadas.

**Casos ocultos:** cinco, dois com aviso defasado, dois em dia, e um `evento_id` que não
existe na fila e precisa devolver `None`.

## A3 · A assinatura não bate

**Sintoma:** aviso forjado entra junto com os verdadeiros.
**Cobra:** refazer a conta com o segredo e comparar.

A linha do `hashlib` já vem escrita no código quebrado — o defeito é que `conta` é calculada
e nunca usada. A correção é um `if`. O segredo chega como **argumento da função**, nunca
escrito dentro do código, que é o que a aula chama de variável de ambiente.

**Casos ocultos:** três segredos. O segundo é `"segredo-errado"`, e com ele os únicos avisos
que "batem" são exatamente os quatro forjados — a resposta inverte, e quem decorou a lista do
exemplo reprova aqui.

## A4 · O mesmo aviso duas vezes

**Sintoma:** a lista sai maior do que a quantidade de avisos distintos.
**Cobra:** idempotência — guardar o que já passou e ignorar a repetição.

Seis avisos da fila chegam duas vezes, cópias exatas, como acontece quando quem envia não
recebeu o 200 e tentou de novo. A correção é uma condição a mais no `if` que já existe.

**A armadilha protegida:** resolver com `set`. Funciona para tirar repetido e **destrói a
ordem de chegada**, que é o que a ocorrência pede. A suíte verifica que essa solução reprova.

**Casos ocultos:** os dois tipos de evento.

## A5 · O serviço que diz não

**Sintoma:** a função devolve o corpo do 429 como se fosse a leitura.
**Cobra:** entender que 429 é um não temporário, e insistir.

O serviço recusa até o cliente insistir: só responde 200 de `tentativa: 2` em diante. O
degrau é **fixo de propósito** — ver a decisão 18, abaixo.

**A armadilha protegida:** pular direto para o número que funciona. `min_chamadas: 2` barra
a chamada única sem reprovar nenhum laço que de fato repete.

**O que a ocorrência não cobra:** esperar o tempo do `Retry-After`. Numa correção de trinta
agentes, três casos cada, dormir um segundo por tentativa custaria minutos de aula. O
enunciado diz isso em voz alta em vez de fingir que o cabeçalho não existe.

**Casos ocultos:** três elementos, cada um com uma leitura diferente.

## A6 · O lote inteiro

**Sintoma:** repetido passa e o elemento sai `" MORTE "`, com espaço e em maiúscula.
**Cobra:** as três regras de A3, A4 e um saneamento, na ordem certa, sobre o mesmo lote.

A conferência de assinatura e a ordenação já vêm prontas — faltam a deduplicação e a limpeza
do campo. Fecha a trilha porque é o formato do trabalho real: não um conceito novo, e sim
vários conceitos conhecidos aplicados juntos sobre dados sujos.

**Casos ocultos:** dois segredos. Com o errado, sobram só os quatro forjados — o que também
prova que a conferência de assinatura continua valendo dentro do lote.

## Criar uma ocorrência nova

Cada entrada de `src/dados/desafios.json` precisa de:

| Campo | O que é |
|---|---|
| `key`, `title` | identificador e nome na tela |
| `elemento`, `level`, `time_min` | estética, multiplicador de pontos e relógio |
| `fn` | nome da função que o agente deve entregar |
| `story` | o enunciado — é o que vai para o registro 3D e para o telão |
| `broken_code` | o código avariado que o agente recebe |
| `gabarito` | a versão correta, usada só para comparar comportamento |
| `examples` | os exemplos visíveis, com `call` e `expected` |
| `casos` | as chamadas ocultas do julgamento, como tuplas de argumentos em texto |
| `limites` | `max_chamadas`, `min_chamadas`, `limite_max` — o que impede a burla |

Os nomes `TOKEN`, `TOKEN_ERRADO` e `TOKEN_VAZIO` estão disponíveis dentro de `casos`; em
`examples`, só `TOKEN` e `TOKEN_ERRADO`. Depois de mexer na API, rode
`python scripts/regen_examples.py` para regerar os valores esperados.

**O markdown que o `story` aceita** é de bolso, e os dois renderizadores — o papel 3D em
`src/cenas/mesa.ts` e a tela em `src/componentes/ui.tsx` — entendem exatamente o mesmo
conjunto:

| Marcação | Vira |
|---|---|
| `**negrito**` | destaque com tarja dourada |
| `` `código` `` | trecho monoespaçado |
| linha em branco | parágrafo novo |
| ``` cercando linhas | bloco monoespaçado, sem reflow — para mostrar a cara do JSON |
| `1. ` / `- ` em todas as linhas de um bloco | lista numerada ou com marcador |

Duas regras que economizam uma rodada de tentativa e erro:

1. a lista precisa de **linha em branco antes** — sem ela, a frase que a introduz entra no
   mesmo bloco, a lista não é reconhecida e tudo vira um parágrafo corrido;
2. o bloco **não quebra linha**: no papel do registro, linha com mais de ~40 caracteres sai
   cortada na margem. Quebre o JSON em várias linhas em vez de deixá-lo numa só.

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

  Saída esperada: seis linhas verdes e `Todos os desafios passaram.`

**Três regras ao escrever uma ocorrência nova:**

1. O defeito precisa ter **sintoma visível** — zero no painel, lista cortada, nome errado.
   "Está errado" não ensina nada; "o contador diz zero e o arquivo não está vazio" ensina.
2. O enunciado diz **o que a função deve fazer**, nunca como. Se há mais de um jeito certo,
   todos passam — a validação é por comportamento.
3. Se existe um atalho que burla o exercício, **feche-o pelos limites**, não pelo texto.
   Pedir "por favor não use limite=999" é confiar no cliente.
