# As ocorrências

> **Aviso de spoiler.** Este documento conta o que cada ocorrência cobra e onde o agente
> costuma tropeçar. Os gabaritos não estão aqui — eles vivem em
> `src/dados/desafios.json`, que nunca entra no build.

Seis ocorrências na trilha, duas de reserva. Cada uma é uma função que **já existe e está
quebrada de um jeito específico** — nunca uma função em branco. Consertar código alheio é
mais perto do trabalho real do que escrever do zero, e dá a todo mundo o mesmo ponto de
partida, independente de velocidade de digitação.

**A trilha é calibrada pela aula 14** (*IA e Dados — API*), e não vai um passo além dela. A
aula cobriu: anatomia da URL, rota e parâmetro, parâmetro de consulta (`?chave=valor`) e de
rota (`/itens/1`), verbos, códigos de status, JSON como dicionário Python, `requests.get()` e
`try/except`. Não cobriu paginação, agregação entre páginas, cruzamento de endpoints nem
repetição de tentativa — e por isso **nada disso é cobrado**. A trilha anterior pedia as
quatro coisas e afundava a turma já nas "fáceis"; esta pede uma ideia nova por ocorrência.

| # | Ocorrência | Elemento | Nível | Tempo | Defeito | Ideia nova |
|---|---|---|---|---|---|---|
| A1 | O painel mudo | Conhecimento | recruta | 5 min | lê a resposta sem `.json()` | resposta ≠ conteúdo |
| A2 | A ficha que não abre | Morte | recruta | 6 min | id mandado como `?id=` | parâmetro de rota |
| A3 | O filtro que não filtra | Energia | recruta | 6 min | URL na mão, parâmetro errado | `params=` |
| A4 | A ocorrência que não existe | Sangue | recruta | 7 min | assume 200 e quebra no 404 | `status_code` |
| A5 | Credencial recusada | Medo | agente | 9 min | cabeçalho sem `Bearer` | autenticação + 401 |
| A6 | O mapa do elemento | Orquídea | agente | 12 min | sobrescreve em vez de somar | percorrer a lista do JSON |

Toda ocorrência resolve-se com **uma única chamada** `api.get(...)`. O limite é
`max_chamadas: 2` (folga para uma tentativa extra) e `min_chamadas: 1` — que existe para
barrar o atalho de devolver o número decorado.

## A1 · O painel mudo

**Sintoma:** a API responde 200 e a tela quebra mesmo assim.
**Cobra:** entender que `api.get(...)` devolve a *resposta*, e o conteúdo vem de `.json()`.

O código quebrado faz `r["total"]` direto na resposta e levanta `TypeError`. É a ocorrência
de aquecimento: uma linha, um conceito — o que a aula chamou de "JSON vira dicionário".

**Casos ocultos:** um, com o token válido. **Limite:** 1 a 2 chamadas.

## A2 · A ficha que não abre

**Sintoma:** 422 ao abrir uma ocorrência pelo id.
**Cobra:** distinguir parâmetro de rota de parâmetro de consulta.

O código manda `params={"id": 1002}`; a rota `/ocorrencias` não conhece `id` e devolve 422
dizendo quais parâmetros aceita. O id dessa busca entra no caminho: `/ocorrencias/1002` — o
mesmo `/itens/{id}` que a turma escreveu em FastAPI na aula.

**Casos ocultos:** quatro ids que existem, incluindo as pontas do arquivo (1001 e 1055).

## A3 · O filtro que não filtra

**Sintoma:** 422 e quebra logo em seguida.
**Cobra:** usar `params=` em vez de concatenar a URL na mão.

O código monta `"/ocorrencias?element=" + elemento`: nome de parâmetro errado (a API aceita
`elemento`). O corpo do 422 **lista os parâmetros aceitos** — a correção está na própria
mensagem de erro, e a aba *testar evidências* mostra esse corpo inteiro. É a ocorrência que
ensina a ler o erro antes de adivinhar.

**Casos ocultos:** os cinco elementos. **Atalho fechado:** decorar as cinco contagens não
passa, porque `min_chamadas: 1` exige falar com a API.

## A4 · A ocorrência que não existe

**Sintoma:** funciona com id bom, derruba o programa com id inexistente.
**Cobra:** olhar `r.status_code` antes de ler o conteúdo.

Metade da aula 14 é a tabela de status. Aqui ela vira comportamento: 404 devolve `None`, não
uma exceção. Serve tanto `if r.status_code == 404` quanto `if not r.ok` — a validação é por
comportamento, não por forma.

**Casos ocultos:** cinco ids, três deles fora do arquivo (9999, 1058 e 1).

## A5 · Credencial recusada

**Sintoma:** tudo volta 401, mesmo com o token certo em mãos.
**Cobra:** `Authorization: Bearer <token>` e tratar o 401 em vez de quebrar.

A autenticação apareceu de relance na aula (um slide de `HTTPBasicAuth`), então o enunciado
entrega o formato exato do cabeçalho — a ocorrência cobra aplicá-lo, não descobri-lo. É o
primeiro "médio" porque pede **duas coisas**: consertar o cabeçalho e tratar a recusa.

**O tropeço clássico, visto em sala:** o agente implementa só a metade fácil
(`if status == 401: return None`) e não corrige o cabeçalho. A função passa a devolver `None`
para tudo, e o tratamento de erro que ele acabou de escrever é justamente o que esconde a
pista.

**A armadilha protegida:** quem escreve `"Bearer ORDO-2026"` na mão passa no exemplo visível
e reprova nos casos ocultos `TOKEN_ERRADO` e `TOKEN_VAZIO`, que precisam devolver `None`.

**Casos ocultos:** token válido, token errado, token vazio.

## A6 · O mapa do elemento

**Sintoma:** o relatório sai com `1` em toda cidade.
**Cobra:** percorrer a lista de dentro do JSON e acumular por chave.

A busca e o laço já estão prontos e corretos; a linha errada é `mapa[cidade] = 1`, que
escreve em vez de somar. É o primeiro exercício em que a resposta da API vira **estrutura de
dados** — a ponte natural para a aula de Pandas que vem depois.

**Detalhe proposital:** nem todo elemento aparece nas quatro cidades. Quem inicializa o
dicionário com as quatro na mão passa num caso e reprova em outro.

**Casos ocultos:** os cinco elementos. Cada um cabe em uma página só (`limite=50`), então
paginação não entra aqui.

## As reservas

Entram quando a turma anda mais rápido que o previsto, ou substituem uma ocorrência que já
foi gasta na explicação. Estão no mesmo nível da trilha — reserva não é castigo.

**R1 · A chamada da patente** (Conhecimento, 6 min, fácil) — `/agentes?patente=` responde 200
e o código quebra com `KeyError`, porque lê `["agentes"]` e o envelope se chama `itens`. Cobra
olhar a forma real do JSON em vez de supor o nome do campo. É também o único contato com um
segundo endpoint.

**R2 · A conta que parou no dez** (Sangue, 8 min, médio) — a contagem devolve 10 para qualquer
nível, porque conta `len(itens)` em vez de ler `total`. O filtro está certo; o erro é confundir
*a página* com *o resultado*. Mostra que existe paginação sem exigir que ninguém a resolva.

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
