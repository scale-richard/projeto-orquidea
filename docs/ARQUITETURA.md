# Arquitetura

Como cada peça funciona e, principalmente, **por que ela é assim**. As decisões que
custaram medição própria estão em [DECISOES.md](DECISOES.md); aqui está o mapa.

- [A pilha](#a-pilha)
- [As quatro rotas](#as-quatro-rotas)
- [O transporte](#o-transporte)
- [O banco e as políticas](#o-banco-e-as-políticas)
- [O executor de Python](#o-executor-de-python)
- [A validação por comportamento](#a-validação-por-comportamento)
- [O Arquivo da Ordem (a API)](#o-arquivo-da-ordem-a-api)
- [O segredo](#o-segredo)
- [A checagem do saguão](#a-checagem-do-saguão)
- [A máquina de fases](#a-máquina-de-fases)
- [Pontuação](#pontuação)
- [As cenas 3D](#as-cenas-3d)
- [O som](#o-som)
- [O que roda onde](#o-que-roda-onde)

## A pilha

| Camada | Escolha | Por quê |
|---|---|---|
| Build e dev | Vite 7 | worker de módulo nativo e build estático que a Vercel serve sem configuração |
| Interface | React 19 + TypeScript estrito | `noUncheckedIndexedAccess` ligado: índice de array é tratado como possivelmente ausente |
| Estado | Zustand | uma loja pequena, sem contexto aninhado, com `getState()` acessível de dentro de efeitos |
| Rotas | React Router 7, lazy | cada tela carrega a própria cena 3D; sem split o agente baixaria o telão à toa |
| Python | Pyodide 0.28.3 em Web Worker | executar no navegador tira o servidor do caminho e torna o julgamento local |
| Tempo real | Supabase (Postgres + RLS + Realtime) | o RLS é o que impede o agente de ler o código do colega |
| 3D | three.js imperativo | cenas montadas à mão, com resolução interna baixa e `image-rendering: pixelated` |
| Som | Web Audio sintetizado | nenhum arquivo licenciado, nenhum download, nenhum atraso na primeira nota |

## As quatro rotas

| Rota | Tela | Observação |
|---|---|---|
| `/` | agente | aceita `?sala=CODIGO`; com o código no endereço, o campo de sala some |
| `/host` | quem conduz | carrega o dossiê e conduz a partida |
| `/telao/:codigo` | projetor | acompanha a sala **pelo código**, de qualquer máquina |
| `/diag` | diagnóstico | roda o gabarito das seis ocorrências e confere os exemplos |
| `*` | perdido | endereço errado cai numa tela com caminho de volta, não no stack trace do React Router |

O telão receber o código pelo endereço não é detalhe: enquanto ele dependia da sala
guardada no navegador, só funcionava na máquina de quem conduz — e o projetor da sala
costuma ser outro computador.

## O transporte

O jogo não sabe por onde a partida trafega. A interface
([`src/estado/transporte.ts`](../src/estado/transporte.ts)) é **por intenção**:

```ts
abrirSala(vitrine, api)        // quem conduz cria a sala
entrarNaSala(codigo, nick, …)  // o agente entra
retomar(codigoPedido?)         // a aba volta para a sala que acompanhava
espelhar(codigo)               // o telão acompanha sem entrar como agente
mudarFase({ fase, indice, terminaEm, marcas, revelar? })
selar(desafioKey, codigo, s)   // envio único → { ok, motivo? }
julgar(desafioKey, vereditos)  // grava parecer e soma pontos
anunciar(estado)               // a máquina do agente se declara pronta
ouvir / ouvirPresenca          // assinaturas
```

Não existe um `publique este objeto`. Essa é a razão de o desenho inteiro funcionar: como
cada operação é uma intenção nomeada, o banco consegue autorizar uma a uma. Um publicador
genérico exigiria confiar no cliente — e o cliente é o navegador de um aluno.

Duas implementações:

- **`transporte-supabase.ts`** — Postgres com RLS e Realtime. É o que faz a sala existir
  entre máquinas. Junta rajadas de eventos numa leitura só (espera de 120 ms, teto de
  600 ms) e carrega um selo de sequência para que uma leitura antiga que chegue atrasada
  não reescreva a tela com um estado anterior.
- **`transporte-local.ts`** — `localStorage` + `BroadcastChannel`. Abas do mesmo navegador,
  sem servidor. É o que permite ensaiar a aula inteira offline.

`src/estado/partida.ts` escolhe um dos dois e nunca mais pensa no assunto.

## O banco e as políticas

Três tabelas — `salas`, `agentes`, `envios` — e RLS em todas
([`supabase/schema.sql`](../supabase/schema.sql)). As políticas que importam:

| Política | O que garante |
|---|---|
| `salas_host_conduz` | só quem criou a sala muda a fase |
| `agentes_entram` | o agente insere a própria linha, **com zero ponto** — a pontuação não vem do cliente |
| `agentes_veem_a_si` | necessária porque `esta_na_sala()` é `stable` e não enxerga a linha sendo inserida |
| `envios_proprio` | o agente lê **só o próprio envio** |
| `envios_sela` | um envio por agente por ocorrência, e só enquanto a fase for `ocorrencia` |
| `envios_host_julga` | o parecer e os pontos só podem ser gravados por quem conduz |

Quem conduz e quem joga entram com **sessão anônima**. Ela não existe para "logar": existe
para dar a cada aba um `auth.uid()` próprio, que é o que o RLS usa para separar um agente do
outro. A sessão fica guardada no navegador e é reaproveitada — isso economiza vaga no limite
de credenciais por IP, que é assunto do [runbook](CONDUZIR.md#credenciais).

A checagem do saguão **não** passa por tabela: é presença de Realtime, que morre com a aba.
Estado de máquina não deveria sobrar no banco depois da aula, nem exigir política de escrita
nova só para o agente dizer "estou de pé".

## O executor de Python

[`src/runner/`](../src/runner/) tem três peças: `worker.ts` (o worker de módulo que sobe o
Pyodide), `index.ts` (a fila e os prazos) e `engine.py` (o que roda dentro).

**Carregamento em três tentativas.** O Python vem do nosso próprio domínio — o `prebuild`
baixa os cinco arquivos do núcleo para `public/pyodide/`. São doze megabytes por agente, e
uma rede corporativa que bloqueie o CDN derrubaria a aula sem nada do nosso lado estar
errado. As tentativas são: nosso domínio, nosso domínio de novo (a borda esquenta na
segunda), e o `cdn.jsdelivr.net` como plano B. Cada uma importa o módulo com consulta
própria — `import()` guarda módulo por URL, e reaproveitar o módulo de um runtime que
abortou é tentar a mesma falha de novo — e tem prazo de 60 s, porque um WebAssembly que
aborta não rejeita promessa nenhuma.

**Aquecimento no saguão.** O download começa quando o agente se identifica, não no primeiro
clique em *testar evidências*. O primeiro teste caiu de ~30 s para menos de 2 s, com o
cronômetro já correndo.

**Reiniciar é a única forma de matar um laço infinito.** O `while True:` de um aluno não é
interrompível de fora; o prazo derruba o worker e sobe outro, e a tela diz que o código
demorou demais.

**Tolerância a formato.** Antes de compilar, `_preparar()` tenta o código original; depois
troca caracteres invisíveis (espaço não separável, espaço fino, BOM); depois aspas e traços
tipográficos; por fim normaliza tabulação. Cada passo só é aplicado se o anterior não
compilou — e o que foi ajustado é **contado ao agente**, senão ele não entende por que o
arquivo "passou a funcionar sozinho" e repete a colagem com caractere invisível na
ocorrência seguinte.

## A validação por comportamento

O gabarito nunca é comparado como texto. `validar()` executa o código do agente e o
gabarito contra a mesma bateria de casos ocultos e compara os resultados:

```
         ┌─ código do agente ─┐
casos ──►│                    ├──► resultados iguais? ──► selo
         └─ gabarito ─────────┘
```

Além do resultado, a validação olha o **meio**: `_limites()` conta as chamadas à API e
reprova quem fez menos que o mínimo (não paginou de verdade) ou mais que o máximo (laço
descontrolado). É assim que a burla de A4 — pedir `limite=999` para trazer tudo numa
chamada — é barrada sem precisar ler o código.

**Cache determinístico de respostas.** A API devolve sempre o mesmo corpo para a mesma URL,
então `engine.py` guarda `(url, auth) → (status, texto, cabeçalhos)` dentro de uma
validação. Sem isso, A4 com 50 agentes era um julgamento de nove minutos de silêncio;
com cache, dezoito segundos.

**Rastro das chamadas.** `_tracado()` devolve ao agente as chamadas que a função dele fez,
com status e corpo podado e formatado. É o que aparece em *testar evidências* — e é a
diferença entre "deu errado" e "a API respondeu 401 dizendo o que falta".

## O Arquivo da Ordem (a API)

[`api/ordem.js`](../api/ordem.js) é uma função serverless do mesmo projeto Vercel. Gera 57
ocorrências e os agentes delas com um gerador de semente fixa: **a mesma resposta em
qualquer chamada, em qualquer máquina, hoje e no dia 28**. Isso é o que torna possível
tanto o cache quanto comparar o comportamento de dois códigos.

Exige `Authorization: Bearer <token>` e responde 401 com o motivo escrito no corpo. Tem
paginação, filtros por elemento e cidade, uma fila de webhooks com avisos assinados,
repetidos e sujos, e um endpoint instável que recusa até o cliente insistir.

Em desenvolvimento, `npm run api` sobe o mesmo arquivo em `:8899` e o Vite faz proxy de
`/api` para lá — **o código que o agente escreve não muda** entre a sua máquina e a produção.

## O segredo

O requisito é do professor: nenhum aluno encontra resposta no código-fonte nem nos
diretórios. As quatro barreiras:

1. **O dossiê não entra no build.** `src/dados/desafios.json` mora em `src/`, e só `public/`
   é copiado para `dist/`. Em produção, quem conduz carrega o arquivo por um seletor; ele
   vive na memória daquele navegador e no `localStorage` dele.
2. **A sala nasce em talão.** As seis ocorrências são publicadas sem enunciado, sem código
   quebrado e sem exemplos — só número, elemento, nível e tempo, o bastante para o telão
   desenhar o selo. O conteúdo de cada uma é publicado no instante em que ela abre.
3. **O RLS fecha a leitura.** `envios_proprio` garante que o agente leia exatamente um
   envio: o dele. Verificado em produção com dois agentes na mesma sala.
4. **Sem sourcemap.** Publicá-lo entregaria 4,9 MB de TypeScript original, incluindo a tela
   de quem conduz e o executor.

## A checagem do saguão

Não há como ensaiar com cinquenta computadores antes do dia: eles só existem na aula. Então
a checagem mora na versão final e acontece sozinha enquanto a turma digita o nick.

```
agente se identifica
      │
      ├─► baixa o Pyodide ──── falhou? ──► anuncia "falhou: o Python não carregou"
      │                                      └─► tarja vermelha na tela dele
      └─► GET /ocorrencias ─── falhou? ──► anuncia "falhou: a API respondeu 503"
                   │
                   └─ tudo certo ──► anuncia "pronto"
```

Quem conduz lê *"47 de 50 máquinas prontas"* com os nomes e motivos das que falharam, e o
painel some quando a primeira ocorrência é liberada — depois disso não há mais o que fazer
com a informação. O agente só é incomodado quando o problema é dele.

## A máquina de fases

```
lobby ──► ocorrência ──► parecer ──► quadro ──┐
            ▲                                 │
            └──────── próxima ocorrência ─────┘
                                              │
                                 depois da 6ª └──► fim (ritual)
```

Só quem conduz avança, e a fase é a trava de tudo: o envio é aceito **enquanto a fase for
`ocorrencia`**, não enquanto o cronômetro tiver número. Foi uma troca deliberada — o banco
recusava envios um segundo depois do fim do tempo, com a ocorrência ainda aberta na tela.

## Pontuação

```
(1000 + 500 × fração de tempo restante) × multiplicador do nível
```

com multiplicador `fácil 1`, `médio 1,5`, `difícil 2`. Quem resolve rápido ganha mais, mas o
piso de 1000 mantém no jogo quem levou o tempo todo. O ranking é **derivado**, nunca
guardado: recalculado a cada mudança, para não dessincronizar.

## As cenas 3D

[`src/cenas/`](../src/cenas/) tem três arquivos: a sala do ritual (telão), a mesa com o
registro e a ampulheta (agente), e o gancho que liga as cenas ao React. São cenas three.js
imperativas, com `@ts-nocheck` — o acoplamento com a API do three não ganha nada sendo
tipado aqui.

A abertura é outra coisa: um canvas de 72 pixels de lado, desenhado pequeno e
ampliado, onde o selo fecha uma marca por linha do terminal — o progresso é o
selo, não uma barra.

![A abertura](img/abertura.png)

A estética de pixel vem de renderizar numa resolução interna baixa e deixar o navegador
ampliar com `image-rendering: pixelated`. A ampulheta substituiu o cronômetro em anel
porque o brilho do anel vazava para fora; a areia é derivada de três constantes
(`FUNDO`, `GARGALO`, `TOPO`), e não de números soltos, para o monte nunca furar a base.

O telão escala por uma unidade própria, `--u: min(1vw, 1.78vh)`. Enquanto tudo era `vw`, um
monitor largo e baixo cortava a tela — e ninguém descobre isso antes de ligar o projetor.

## O som

[`src/som.ts`](../src/som.ts) sintetiza tudo com Web Audio: selo, aprovação, reprovação,
marca, abertura e um ambiente de tensão que acompanha a ampulheta. Nenhum arquivo
licenciado, nenhum download, e o navegador só libera áudio dentro de um gesto — por isso a
permissão é pedida no clique de entrar na operação, o único gesto garantido antes do jogo
começar. O telão nasce com som; a tela do agente nasce muda.

## O que roda onde

| Peça | Máquina | Observação |
|---|---|---|
| Interface | navegador de cada um | estático, servido pela Vercel |
| Pyodide (teste) | navegador do agente | 12 MB, baixados no saguão |
| Pyodide (julgamento) | navegador de quem conduz | é lá que o gabarito existe |
| Gabaritos | navegador de quem conduz | nunca sobem para o banco |
| Salas, agentes, envios | Supabase | com RLS |
| Presença das máquinas | Realtime | efêmera, morre com a aba |
| Arquivo da Ordem | função serverless | determinística |
