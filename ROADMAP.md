# Projeto Orquídea — Roadmap

**Projeto:** plataforma de desafio de código ao vivo para o Geração Caldeira (IA e Dados 2026)
**Aula alvo:** Aula 15 — 28/10/2026, 13h40 às 17h30
**Estado:** funcional em modo local/demo. Falta publicar (Vercel + Supabase) e fechar o roteiro da aula.
**Última sessão:** 01/10/2026

---

## 1. O que é

Um "Mentimeter de código" com estética de RPG de terror. O host (Richard) libera ocorrências uma a uma pelo telão; cada aluno recebe um dossiê com código quebrado, conserta no navegador e sela um envio único. Um validador compara o comportamento do código contra um gabarito escondido, e o placar sobe em 3D no telão.

**Três telas, um arquivo:**

| Tela | Rota | Para quem |
|---|---|---|
| Host | `#/host` | Richard — libera ocorrências, vê respostas e códigos |
| Telão | `#/telao/CODIGO` | projetor — sala 3D, dossiê, ampulheta, quadro, ritual final |
| Agente | `#/` ou `#/entrar/CODIGO` | aluno — dossiê 3D, editor Python, testes, envio |

**Tema:** investigação paranormal (referência cultural para a turma, arte 100% autoral). Seis ocorrências = seis marcas do selo. Patentes Recruta (×1), Agente (×1,5), Investigador (×2). Vilão: Serafim Vermelho. No fim, as marcas seladas se ligam ao núcleo e abrem a orquídea.

> **Direitos:** todos os sigilos, a silhueta do Serafim e os elementos gráficos foram desenhados do zero, inspirados na simbologia, **sem copiar arte oficial**. Manter essa regra. Se for usar arte de terceiro, é decisão do Richard e fica fora do repositório.

---

## 2. Estrutura do repositório

```
projeto-orquidea/
├── README.md                  ← como rodar (Windows)
├── ROADMAP.md                 ← este documento
├── package.json · vite.config.ts · tsconfig.json · vercel.json
├── index.html                 ← entrada do Vite
├── src/
│   ├── main.tsx · rotas.tsx   ← React Router: /, /host, /telao/:codigo, /diag
│   ├── supabase.ts            ← cliente + entrarComoAgente (anônimo) / entrarComoHost (magic link)
│   ├── estado/sala.ts         ← store Zustand; ranking é derivado, nunca guardado
│   ├── dados/
│   │   ├── banco.ts           ← schema Zod + trilha() / reservas()
│   │   └── desafios.json      ← banco das ocorrências (GABARITOS — não vai para o build)
│   ├── runner/
│   │   ├── engine.py          ← FONTE: cliente HTTP + validador que roda no Pyodide
│   │   ├── worker.ts          ← worker de módulo; importa engine.py com ?raw
│   │   ├── index.ts           ← fila, timeout, restart do worker
│   │   └── tipos.ts
│   ├── fases/                 ← Jogador · Host · Telao (esqueleto) · Diagnostico
│   ├── cenas/                 ← cenas three.js, uma por arquivo (onda 2)
│   ├── componentes/
│   └── estilos/               ← tokens.css (paleta herdada da v1) + global.css
├── api/
│   ├── ordem.js               ← API "Arquivo da Ordem"; ESM, serve local e serverless
│   ├── server.js              ← sobe a API local em :8899
│   └── index.html             ← landing com a documentação dos endpoints
├── scripts/
│   ├── regen_examples.py      ← regera os `examples` rodando gabaritos na API
│   └── test_api_bank.py       ← suíte: quebrado reprova / gabarito passa / burla barrada
├── supabase/
│   └── schema-v1.sql          ← schema da v1; referência até o schema com auth.uid() entrar
├── legado/                    ← v1 em arquivo único (contingência do dia 28)
│   ├── index.html · app.template.html · desafios-python.json
└── docs/                      ← GIFs de referência das telas
```

**Não existe mais passo de build manual.** Na v1 o `index.html` era gerado por
`build.py` a partir de um template; agora o Vite resolve, e o `engine.py` entra
no worker por `import engine.py?raw`.

---

## 3. Arquitetura

### 3.0 Stack (v2 — 02/10/2026)

O projeto saiu do arquivo HTML único. O motivo é auth: sem sessão de verdade não existe `auth.uid()`, então o RLS não tinha como ser real — qualquer aba conseguia escrever como qualquer agente. Com ~30 alunos de tecnologia na mesma rede, alguém abre o DevTools.

| Camada | Escolha |
|---|---|
| Build | Vite 7 |
| UI | React 19 + TypeScript strict (`noUncheckedIndexedAccess`) |
| Rotas | React Router 7 — `/`, `/host`, `/telao/:codigo`, com lazy por tela |
| Estado | Zustand (`src/estado/sala.ts`); ranking é derivado, nunca guardado |
| Estilo | CSS Modules + `src/estilos/tokens.css` (paleta herdada da v1 sem alteração) |
| 3D | three.js puro, um módulo por cena, montado em `useEffect` — **sem React Three Fiber** |
| Python | Pyodide em Web Worker de módulo (`src/runner/`), `engine.py` importado com `?raw` |
| Banco / Auth / Realtime | Supabase |
| API falsa | função serverless no mesmo projeto Vercel |
| Dados | Zod valida `desafios.json` no load (`src/dados/banco.ts`) |
| Testes | Vitest + Playwright |

**Por que não React Three Fiber:** seria reescrever ~3.000 linhas de cena imperativa já afinadas (resolução por fase, layout calculado do quadro, blending aditivo das chamas). O ganho é declaratividade; o custo é refazer o que já foi debugado. Não antes do dia 28.

**Auth:**
- Aluno — `signInAnonymously()` + nick. JWT real, então o RLS vira `auth.uid() = agente_id`. Continua sendo "tipo um Gartic": só digita o nick.
- Host — magic link por e-mail + tabela `hosts`. Liberar ocorrência e ler código enviado viram policy, não segredo.
- Morrem as RPCs `SECURITY DEFINER` que existiam só para contornar a falta de identidade. O `supabase/schema-v1.sql` fica como referência até o schema novo entrar.

**Contingência:** a v1 está congelada na tag `v1-arquivo-unico` e em `legado/index.html`, funcionando. Se a migração escorregar depois de 22/10, o dia 28 roda nela — a dinâmica não depende da migração.

**Ondas:** scaffold + schema + desafios (até 07/10) · port das cenas 3D e das 5 fases do host (até 13/10) · realtime, reconexão, deploy (até 18/10) · ensaio na rede do Caldeira e teste de carga com 30 abas (até 22/10).


### 3.1 Validação (o coração do projeto)

O aluno escreve uma correção; outro aluno escreve outra, diferente e também correta. Comparar texto não funciona — o validador compara **comportamento**.

```
aluno envia código
      ↓
Supabase grava submissão com status 'pending'
      ↓
navegador do HOST busca pendentes (host_pending)
      ↓
roda no Pyodide: código do aluno × gabarito, nos mesmos cenários
      ↓
host_set_result grava passou/falhou + feedback + pontos
      ↓
aluno vê ✅ ou 🩸 com o caso exato que falhou
```

**O gabarito nunca vai para o navegador do aluno.** Ele vive no `desafios.json`, que só o host carrega. Por isso o `.vercelignore`.

O validador também conta chamadas HTTP: em "A página presa", quem pedir `limite=50` de uma vez é reprovado mesmo devolvendo a lista certa (`limites.max_chamadas`, `limites.limite_max`).

### 3.2 Cliente HTTP no navegador

`engine.py` expõe `api` e `TOKEN` com a mesma cara do `requests`:

```python
r = api.get("/ocorrencias", params={"limite": 10}, headers={"Authorization": "Bearer " + token})
r.status_code   # 200, 401, 422, 429
r.headers       # inclui retry-after
r.json()
```

O código que o aluno escreve na dinâmica é o mesmo que roda no Colab com `requests`. Internamente usa `XMLHttpRequest` síncrono dentro do Worker do Pyodide.

### 3.3 Camada 3D

`criarSala3D('sala'|'mesa')` — three.js r152, render em 1/4 da resolução ampliado com `image-rendering: pixelated` (o truque que dá o visual Pixel Art/3D do Enigma do Medo). Nas fases de quadro e final a escala sobe para 1/2, para o texto ficar legível.

Elementos: chão de pedra, selo hexagonal, 6 pilares com chama em 3 camadas aditivas, sigilos 48×48 por elemento, dossiê com pilha de folhas e perspectiva, ampulheta com areia que desce, quadro de agentes com barras e placas, núcleo com orquídea de 6 pétalas, feixes ligando pilares ao centro.

Fallback: se a tela do aluno der menos de 24 fps, a cena se desliga sozinha.

---

## 4. As 6 ocorrências da trilha

Base: `GET /api`, token `Bearer ORDO-2026`, dataset fixo de 57 ocorrências, 11 agentes, 4 cidades.

| # | Chave | Título | Patente | Elemento | Tempo | O que cobra |
|---|---|---|---|---|---|---|
| 1 | A1 | Credencial recusada | Recruta ×1 | Conhecimento | 6 min | header `Authorization`, tratar 401 |
| 2 | A2 | O agente fantasma | Recruta ×1 | Morte | 6 min | campo `null` em JSON aninhado |
| 3 | A3 | O filtro que não filtra | Recruta ×1 | Energia | 7 min | `params=`, encode, ler corpo do 422 |
| 4 | A4 | A página presa | Agente ×1,5 | Sangue | 12 min | paginação com `proxima_pagina` |
| 5 | A5 | O relatório por cidade | Agente ×1,5 | Medo | 12 min | agregar e tirar média por chave |
| 6 | A6 | O agente comprometido | Investigador ×2 | Orquídea | 14 min | cruzar dois endpoints, desempate, caso vazio |

**Regra que define a trilha:** toda ocorrência só usa o que a aula de **21/10 — "Fundamentos de APIs + Coleta de dados por APIs"** entrega. GET, header de autenticação, query params, status codes, JSON, paginação. Nada além disso.

### Por que A5 e A6 mudaram

A trilha antiga terminava em **429 + `Retry-After` + backoff** (A5) e **eventos de webhook com dedupe** (A6). Os dois dependiam da aula de automações e webhooks — que no cronograma vem **depois** do dia 28. Cobravam conteúdo que a turma não teria visto em lugar nenhum: isso não filtra quem está avançado, filtra quem já sabia de fora.

Os substitutos mantêm a dificuldade e trocam a fonte dela: **não é conceito novo, é combinação.**

**A5 — O relatório por cidade.** A paginação já vem pronta e correta no código quebrado (ela foi ensinada em A4; repetir não ensina nada). O bug está na agregação: o acumulador sobrescreve em vez de somar, e a média sai como soma. Exige `round(x, 2)` — a média de Caldeira é 3,0666…, então quem não arredondar reprova. Um dos casos filtra por `medo`, que só aparece em 3 das 4 cidades: quem fixar as quatro cidades na mão reprova.

**A6 — O agente comprometido.** É a armadilha que filtra de verdade. O `/agentes` expõe um campo `ocorrencias` já calculado — mas ele conta o arquivo inteiro, todos os elementos e níveis. Quem confia no campo pronto responde *Kauã Reis* (7 ocorrências no total) e erra. A resposta certa exige cruzar `/ocorrencias` filtrando `elemento` e `nivel_min`, contar por agente pulando os `agente: null`, desempatar por ordem alfabética e devolver `None` quando ninguém se enquadra (caso `nivel_min=6`). Usa só o que foi ensinado, e pune a leitura preguiçosa da documentação.

É a única `dificil` da trilha, e é de propósito: é ela que separa quem leu a resposta inteira de quem pegou o primeiro campo com o nome certo.

### Reservas

As duas antigas continuam no banco com `reserva: true` — o host pode liberar fora de ordem se a turma andar rápido ou se sobrar tempo:

| Chave | Título | Elemento | Cobra |
|---|---|---|---|
| R1 | Portas fechadas | Medo | 429 + `Retry-After` + backoff |
| R2 | Eventos envenenados | Orquídea | dedupe, normalizar, ordenar |

Elas voltam a ser trilha natural **depois** da aula de automações e webhooks.

### Andaime por ocorrência

- **A1–A3:** em aberto, conteúdo praticado direto na aula de 21/10.
- **A4:** o laço `while` já vem montado; o bug é `pagina = None` no fim.
- **A5:** paginação pronta e correta, com comentário dizendo para não mexer nela; o dossiê diz o formato exato da saída e que a média é por cidade, com 2 casas.
- **A6:** sem andaime no código — o andaime está no dossiê, que diz explicitamente que o campo `ocorrencias` do `/agentes` conta o arquivo inteiro. Quem ler, resolve; quem não ler, erra.

Validado para cada uma das 8 (6 da trilha + 2 reservas): quebrado reprova, gabarito passa, solução alternativa escrita de outro jeito passa, burla por `limite` alto barrada, exemplos batem com a API real.

---

## 5. Decisões tomadas (não revisitar sem motivo)

| Decisão | Por quê |
|---|---|
| **Envio único** por ocorrência | formato Menti; testar é livre, selar é uma vez |
| **Validação no navegador do host** | gabarito não vai para o aluno; não precisa de servidor Python |
| **API mock própria** (não API pública) | determinística, offline-friendly, sem rate limit nem chave real |
| **3D só no telão + fundo leve no agente** | o aluno precisa ler código, não admirar cenário |
| **Sem login** | "igual Gartic": código da sala + nick. Decidido após avaliar e-mail/OAuth |
| **Sem pontos por tentativa** | Richard preferiu manter dificuldade; errar vale 0 |
| **Sigilos autorais** | não copiar arte oficial de Ordem Paranormal |
| **Individual**, não em duplas | todos enviam |
| **Modo demo** (`?demo`) | backend falso em localStorage + BroadcastChannel, para testar sem servidor |

---

## 6. O que falta — roadmap

### 🔴 Bloqueante para o dia 28

**R1. Publicar a API no Vercel**
Os conectores de Vercel e Supabase recusaram as escritas nesta sessão ("No approval received"), então nada foi publicado.
```bash
cd api && npx vercel --prod
```
Verificar depois: `GET /api/status` responde 200, `GET /api/ocorrencias` sem token responde 401.

**R2. Apontar o app para a API publicada**
Dois lugares, mesma URL:
- `app/app.template.html`: `let API = { base: '...', token: 'ORDO-2026' }`
- `app/desafios.json`: campo `api.base`
Depois: `python3 app/build.py` e `python3 scripts/test_api_bank.py`.

**R3. Aplicar o schema no Supabase**
Projeto já criado: **caca-ao-bug-gc**, ref `gxvyoigggyglyxrfvcip`, região `sa-east-1`, org BLSM, plano gratuito.
Colar `supabase/schema.sql` inteiro no SQL Editor e rodar. O arquivo tem um bloco de limpeza comentado no fim, para o caso de já existirem tabelas de versões anteriores.
> O schema mudou três vezes (avatar, status `ranking`, coluna `element`). Usar **só** esta versão.

**R4. Publicar o app no Vercel**
Raiz = `app/`. Conferir que o `.vercelignore` está sendo respeitado: **`desafios.json` não pode ir para produção** (tem os gabaritos). Em produção o host carrega o JSON pela tela "Carregar dossiê" e ele fica no navegador dele.

**R5. Teste de carga real**
Com tudo publicado: 25–30 abas enviando quase ao mesmo tempo. Medir quanto o quadro leva para fechar. Na simulação local, uma validação levou ~2 s; o gargalo é o host validar em série.
Se passar de ~60 s, otimizações possíveis: validar em paralelo (2–3 workers), reduzir cenários por ocorrência, ou cachear o gabarito já compilado.

**R6. Ensaio geral na sala**
Abrir o site na rede do Caldeira e conferir: `cdn.jsdelivr.net` liberado (Pyodide e three.js), WebSocket do Supabase passando, fps do telão no projetor.

### 🟡 Importante antes da aula

**R7. Fechar o roteiro da Aula 15**
Desenho atual (210 min, dois blocos):
- 13h40–13h55 briefing e regras
- 13h55–14h20 reconhecimento guiado da API (todos rodam uma chamada antes de valer ponto)
- 14h20–15h12 ocorrências 1 a 3, com correção no telão depois de cada uma
- 15h12–15h25 quadro parcial
- 15h45–15h55 retomada
- 15h55–17h12 ocorrências 4 a 6
- 17h12–17h30 condecoração, checklist e ponte para o Desafio GC de 30/10

Pendências do roteiro: material do reconhecimento (slides ou roteiro falado), o que dizer em cada correção, e os 5 min de fechamento mostrando que a sala 3D é só código feito com IA.

**R8. Plano B**
Se a internet cair ou o Pyodide não carregar: ter o `desafios.json` impresso ou em slides, para a turma resolver no papel/Colab. A dinâmica sobrevive; o placar não.

**R9. Chave do host**
O host guarda a sala no navegador. Anotar a chave (botão "Chave do oficial") antes da aula, para conseguir retomar o controle se o navegador fechar.

### 🟢 Melhorias (se sobrar tempo)

| | Item | Observação |
|---|---|---|
| R10 | Pontos por tentativa | ~150 pts para quem envia e erra; mantém a sala no jogo. Richard preferiu não aplicar ainda |
| R11 | Pista no telão na metade do tempo | uma linha, tipo "a resposta traz `proxima_pagina`" |
| R12 | Exportar resultado da sessão | CSV com agente, ocorrência, status, pontos, código — vira registro do Desafio GC |
| R13 | Varredura de contraste | telas de resultado do agente ainda têm véu escuro demais |
| R14 | Som | um toque no selar e outro no ritual final mudariam muito a sala |
| R15 | Modo "sala de treino" | aluno pratica sozinho antes da aula |

---

## 7. Como rodar

```bash
./dev.sh                 # Linux/macOS
dev.cmd                  # Windows
```
- App: `http://127.0.0.1:8765/index.html?demo#/host`
- API: `http://localhost:8899/api`

**Modo demo (`?demo`)**: sem Supabase, backend falso no navegador. Cada aba é um agente diferente. O host ganha o botão "Adicionar 8 agentes-teste", que enviam código de verdade (certo e errado).

**Sequência de teste:** Abrir operação → Adicionar agentes-teste → Abrir telão → entrar como agente em outra aba → `→` no host libera a ocorrência → selar → `→` encerra tempo → `→` parecer → `→` quadro → repetir até a condecoração.

**Validação:**
```bash
node api/server.js &
(cd app && python3 -m http.server 8766) &
python3 scripts/test_api_bank.py     # suíte completa dos 6 desafios
python3 scripts/regen_examples.py    # regera os exemplos após mexer na API
```

---

## 8. Como mexer nos desafios

Tudo em `app/desafios.json`. Campos de cada ocorrência:

| Campo | Para que serve |
|---|---|
| `key` | identificador (A1…A6) |
| `level` | `facil` \| `medio` \| `dificil` → patente e multiplicador |
| `elemento` | cor do pilar e sigilo no telão |
| `time_min` | tempo da ocorrência |
| `fn` | nome da função que o aluno deve definir |
| `title`, `story` | dossiê. Aceita `**negrito**`, `` `código` `` e parágrafos com linha em branco |
| `broken_code` | o que aparece no editor |
| `gabarito` | **escondido.** Referência de comportamento do validador |
| `casos` | expressões Python avaliadas com `TOKEN`, `TOKEN_ERRADO`, `TOKEN_VAZIO` no escopo |
| `limites` | `max_chamadas`, `min_chamadas`, `limite_max` |
| `intervalo_s` | espera entre cenários (A5 usa 1,2 s por causa do 429) |
| `examples` | exemplos visíveis — **gerados** por `regen_examples.py`, não digitar à mão |

**Ao trocar um desafio:** editar o JSON → `python3 scripts/regen_examples.py` → `python3 scripts/test_api_bank.py`. Se criar um desafio novo, acrescentar a solução alternativa no dicionário `ALTERNATIVAS` do teste (e, quando fizer sentido, uma burla em `BURLAS`).

---

## 9. Contexto das aulas

| Data | Aula | Formato | Relação com o projeto |
|---|---|---|---|
| 14/10 | 13 — APIs | — | base de consumo de API |
| 17/10 | 13.5 — APIs com Python (Requests) | hands-on | **autenticação, paginação, tratamento de respostas** — o que sustenta A1–A4 |
| 21/10 | **Fundamentos de APIs + Coleta de dados por APIs** | aula única antes do desafio | **o cronograma mudou (ver 4.1)** — webhooks saiu; A5 e A6 ficaram órfãos |
| 23/10 | Desafio GC | — | |
| **28/10** | **Desafio de API — badge ordem paranormal** | **esta dinâmica** | 6 ocorrências liberadas; badge entra na loja de badges do GC |
| 30/10 | Desafio GC | — | A6 abre a ponte para webhooks |

**Perfil da turma:** desnivelada, cerca de 45% com baixa alfabetização digital. Todos usam MacBook. É por isso que o reconhecimento guiado de 25 min existe e que o código quebrado já vem pronto na tela — ninguém começa da folha em branco.

---

## 10. Dívidas e armadilhas conhecidas

| | Risco |
|---|---|
| **Nota do host** | se a aba do host fechar, as validações param. Os envios ficam na fila e são processados quando ela volta, mas o placar congela |
| **Dependência de CDN** | Pyodide (~10 MB) e three.js vêm do `cdn.jsdelivr.net`. Rede bloqueada = sem dinâmica |
| **Primeira execução** | o primeiro "Testar evidências" de cada aluno leva ~10 s carregando o Python |
| **Projeto gratuito pausa** | o Supabase pausa projetos ociosos por ~1 semana. Reativar antes do dia 28 |
| **`index.html` é gerado** | editar direto nele faz o próximo build apagar a mudança |
| **Dataset fixo** | a API é determinística de propósito; mudar o seed quebra todos os `examples` (rodar o regen) |
| **Teste visual sem GPU** | os prints desta sessão saíram de render por software, mais escuros que o real |

---

## 11. Histórico do projeto

1. **Pesquisa de plataformas** — Clash of Code, beecrowd, Codeforces. Nenhuma permite código quebrado próprio com sala ao vivo. Decidido construir.
2. **v1 — Caça ao Bug (Python)** — host cria rodada, aluno conserta, placar ao vivo. Supabase + Pyodide.
3. **Robustez** — reconexão, retry, limites no servidor, recuperação de sala.
4. **v2 — envio único + validador** — gabarito escondido, ~150 casos (fixos + aleatórios), feedback com o caso que falhou.
5. **Avatares e ranking animado** — estilo quiz leaderboard do Menti.
6. **Tema Orquídea** — patentes, elementos, selo, Serafim, dossiês de papel.
7. **Virada para API** — API própria publicável, cliente HTTP no Pyodide, 6 ocorrências novas, contagem de chamadas no validador.
8. **Calibragem de justiça** — A4–A6 ganharam andaime depois de cruzar os desafios com o cronograma real das aulas.
9. **3D Pixel** — sala isométrica, chamas, sigilos, dossiê manipulável, quadro e pódio 3D, ritual final da orquídea.

---

## 12. Primeiros passos no Claude Code

```bash
./dev.sh
# abrir http://127.0.0.1:8765/index.html?demo#/host e jogar uma partida inteira
python3 scripts/test_api_bank.py
```

Ordem sugerida: **R1 → R2 → R3 → R4 → R5 → R7**.
Os quatro primeiros são execução (comandos + painéis). O R5 e o R7 são os que exigem decisão.
