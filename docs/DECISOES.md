# Decisões

As escolhas que custaram medição, e o que foi medido antes de decidir. Cada uma está no
código com o comentário correspondente; aqui está o raciocínio inteiro.

---

## 1. O gabarito nunca sai do navegador de quem conduz

**Contexto.** Requisito do professor desde o primeiro dia: nenhum aluno encontra resposta no
código-fonte ou nos diretórios. Uma turma de cinquenta tem sempre alguém que abre o DevTools.

**Decisão.** O dossiê com os gabaritos não entra no build. Fica em `src/dados/`, e quem
conduz o carrega por um seletor de arquivo. A sala nasce com as ocorrências em forma de
talão; o enunciado de cada uma só é publicado quando ela abre. O julgamento roda no
navegador de quem conduz, que é o único lugar onde o gabarito existe.

**Medição.** Em produção: nenhuma string de gabarito, nenhum `desafios.json`, nenhum
`legado/` e nenhum sourcemap chegam ao cliente. Com dois agentes na mesma sala, cada um lê
exatamente um envio — o dele.

**Consequência aceita.** Quem conduz precisa carregar o arquivo uma vez por navegador, e a
tela de carregamento do dossiê é a primeira coisa que ele vê. É o preço do requisito, e ele
é cobrado de uma pessoa, não de cinquenta.

---

## 2. Validação por comportamento, nunca por texto

**Contexto.** Comparar o código do aluno com o gabarito reprova quem resolveu de outro jeito
— e o objetivo da aula é justamente que existam outros jeitos.

**Decisão.** O código do agente e o gabarito rodam contra a mesma bateria de casos ocultos e
os resultados são comparados. Além do resultado, o julgamento olha o meio: conta as chamadas
à API e reprova quem fez menos que o mínimo ou mais que o máximo.

**Medição.** As seis ocorrências foram jogadas de ponta a ponta, com o gabarito e com o
código quebrado original: todas selaram e falharam como deviam, sem erro de JavaScript.
Soluções escritas de outro jeito passam; a burla de A4 (`limite=999`) reprova.

---

## 3. Transporte por intenção, não por publicação

**Contexto.** A primeira versão publicava o estado inteiro da partida num canal. Funciona em
abas do mesmo navegador e é indefensável entre máquinas: qualquer cliente pode escrever
qualquer coisa.

**Decisão.** A interface do transporte tem verbos — `abrirSala`, `entrarNaSala`,
`mudarFase`, `selar`, `julgar` — e não um `publique este objeto`. Cada verbo vira uma escrita
que o banco autoriza por política: o agente só insere o próprio envio, com zero ponto; só
quem conduz muda a fase e grava parecer.

**Consequência.** Se este código tiver um defeito, o pior que acontece é a tela errar. O
banco não deixa passar.

---

## 4. O Python vem do nosso domínio — e com três tentativas

**Contexto.** O Pyodide era buscado no `cdn.jsdelivr.net` ao vivo: 12 MB por agente,
cinquenta ao mesmo tempo, e uma rede corporativa que bloqueie o CDN derruba a aula sem nada
do nosso lado estar errado.

**Decisão.** O `prebuild` baixa os cinco arquivos do núcleo e o worker carrega do mesmo
domínio. A dependência externa passa a existir só na publicação: se o download falhar, falha
o deploy, não a aula.

**O que a publicação revelou.** A borda da Vercel devolveu **502 num arquivo frio**
(`python_stdlib.zip`), a biblioteca padrão não instalou e o runtime abortou **sem rejeitar
promessa nenhuma** — o agente ficava noventa segundos olhando uma tela parada antes de
qualquer aviso, sem como recuperar além de recarregar a página.

**Decisão corrigida.** Três tentativas: nosso domínio, nosso domínio de novo (a borda
esquenta na segunda) e o CDN como plano B. O CDN volta como plano B e não como plano A
porque as duas formas de falhar são opostas — a rede do evento pode bloquear o jsdelivr, a
nossa borda pode falhar num arquivo frio, e nenhuma das duas acontece nas duas ao mesmo
tempo. Cada tentativa importa o módulo com consulta própria, porque `import()` guarda módulo
por URL e reaproveitar o módulo de um runtime que abortou é tentar a mesma falha de novo.
Prazo de 60 s em cada uma, porque abortar não rejeita promessa.

**Medição** (com 502 injetado só no navegador do agente):

| Cenário | Antes | Depois |
|---|---|---|
| um 502 | morria em silêncio | recupera em 6 s |
| dois 502 | morria em silêncio | cai no CDN, 4 s |
| tudo falha | 90 s de silêncio | avisa em 3 s, com instrução |

---

## 5. Os 12 MB baixam no saguão, não no primeiro clique

**Contexto.** O primeiro *testar evidências* gastava meio minuto do tempo da ocorrência, com
o cronômetro correndo e a tela parada.

**Decisão.** O download começa quando o agente se identifica, ainda no saguão, onde ninguém
está sendo cronometrado.

**Medição.** Primeiro teste: ~30 s → **0,8 s** local, **1,3 s** em produção. Com brotli, cada
agente baixa ~5,5 MB (a Vercel comprime o wasm de 8,6 para 2,8 MB) — cerca de 275 MB para a
turma inteira, agora concentrados no saguão.

---

## 6. Cache determinístico das respostas da API

**Contexto.** A4 com 50 agentes significa o navegador de quem conduz fazendo ~30 chamadas por
agente. Em produção, cada chamada leva 0,29 s.

**Decisão.** A API é determinística por construção (gerador de semente fixa), então
`engine.py` guarda `(url, auth) → resposta` dentro de uma validação.

**Medição.** 0,29 s por chamada contra 0,0006 s em cache. O julgamento de A4 para 50 agentes
caiu de **~9 minutos de silêncio para 18 segundos**.

---

## 7. O código do agente tolera o formato, não só a lógica

**Contexto.** Um colega testou o projeto escrevendo código com espaçamentos diferentes e o
projeto não rodou. Linha em branco a mais não quebra — isso foi verificado no Python puro e
no navegador. **Colar** quebra.

**Decisão.** Antes de compilar, o código passa por camadas, cada uma só aplicada se a
anterior não compilou: original → caracteres invisíveis (espaço não separável, espaço fino,
BOM) → aspas e traços tipográficos → tabulação normalizada. E o que foi ajustado é contado ao
agente, senão ele não entende por que o arquivo "passou a funcionar sozinho" e repete a
colagem na ocorrência seguinte.

**Armadilha encontrada no caminho.** A primeira correção passou nos testes e falhou no
julgamento: o ramo de API do `validar` tinha indentação diferente e não recebeu o
tratamento. Código colado passava no teste e reprovava na hora que valia.

---

## 8. O telão escala por uma unidade própria

**Contexto.** Tudo era dimensionado em `vw`. Num monitor largo e baixo, a tela do telão não
cabia — e ninguém descobre isso antes de ligar o projetor.

**Decisão.** Uma unidade só, `--u: min(1vw, 1.78vh)`, e 37 valores convertidos para
`calc(var(--u) * N)`.

**Medição.** Conferido em seis resoluções, de 1366×768 a 3440×1440, sem rolagem.

---

## 9. A fila de credenciais, e o limite que quase derrubou a aula

**Contexto.** Descoberto testando a checagem do saguão: o Supabase limita
`signInAnonymously` a **30 por hora, por IP**, e os cinquenta agentes saem todos pelo mesmo
IP da Caldeira. Do trigésimo em diante, o clique em "entrar na operação" simplesmente não
funcionava, sem nada na tela.

**Por que nenhum teste pegaria.** As requisições deste ambiente saem por um proxy que troca
de IP. O limite só apareceu porque a cota foi queimada criando 50 agentes de teste.

**Decisão.** Três camadas: o limite sobe no painel do Supabase (1800/hora); o cliente entra
numa fila com espera crescente e **sorteada** — cinquenta navegadores tentando de novo no
mesmo segundo refazem a rajada que causou o problema; e a sessão guardada passa a ser
reaproveitada.

**Medição.** Com 429 injetado, o agente entra na segunda tentativa em 18 s e lê *"sua vez em
9s"* enquanto espera. Depois de ~110 s de paciência, recebe uma instrução clara em vez de um
botão parado. E um ensaio prévio custa **1 credencial por navegador** e, no dia, **zero** —
verificado abrindo duas salas diferentes no mesmo navegador.

---

## 10. O saguão é o ensaio que não dava para fazer

**Contexto.** *"Não tem como eu fazer teste real com os PCs de todo mundo se não na versão
final."* Verdade: os cinquenta computadores só existem na aula.

**Decisão.** A checagem mora na versão final e roda sozinha enquanto a turma digita o nick.
Cada máquina baixa o Python, bate na API e anuncia o resultado por presença do Realtime —
que morre com a aba, não suja o banco e não exige política de escrita nova.

**Medição.** 50 agentes reais entraram no banco e anunciaram no canal (mediana 2,7 s, último
5,1 s); o painel fechou a conta em 47/50 com os três problemáticos nomeados; liberar a
ocorrência com 50 linhas na tela levou 2,6 s.

---

## 11. O rascunho do agente sobrevive ao F5

**Contexto.** Um teste de recuperação mostrou que recarregar a página no meio da ocorrência
devolvia o agente ao código quebrado original — com o cronômetro correndo e cinco minutos de
raciocínio perdidos.

**Decisão.** O código digitado é guardado por ocorrência, com escrita adiada em 400 ms, e
rascunho de sala encerrada é varrido — numa máquina de laboratório, aula após aula, isso
acumularia.

---

## 12. Quem fecha a ocorrência é quem conduz, não o relógio

**Contexto.** O banco recusava o envio um segundo depois do fim do tempo, com a ocorrência
ainda aberta na tela do agente.

**Decisão.** A trava passou a ser a fase, que só quem conduz muda. Enquanto a fase for
`ocorrencia`, o envio entra — dar trinta segundos de misericórdia vira uma decisão de sala
de aula, não do cronômetro. E o selo que falha passou a dizer **por que**: uma recusa
engolida fazia o agente clicar sem entender se tinha enviado.

---

## 13. Colar sai, digitar fica

**Contexto.** A resposta pronta circulando no chat da turma.

**Decisão.** O terminal recusa colar, copiar, recortar e arrastar. É um limite de sala de
aula, não uma garantia: quem souber abrir o DevTools contorna em dez segundos. Serve para
que a resposta não circule por acidente e para que o esforço de colar seja maior que o de
pensar.

---

## 14. Sem e-mail, sem cadastro, sem senha

**Contexto.** *"Não é mais fácil só fazermos que nem o Mentimeter? Eu crio a sala e mando o
link, os agentes só colocam o nick."*

**Decisão.** Sessão anônima para todo mundo. Ela não existe para "logar": existe para dar a
cada aba um `auth.uid()` próprio, que é o que separa um agente do outro no banco. O link já
leva o código da sala; o agente escolhe um nick e entra.

**Consequência conhecida.** A condução vive naquela sessão — limpar os dados do navegador no
meio da aula custa a sala. Por isso *nova sala* pede dois cliques quando já há agentes em
campo.

---

## 15. A marca que dizia "falhou" numa ocorrência resolvida

**Contexto.** Entre gravar os pareceres no banco e recebê-los de volta pelo
Realtime passam algumas centenas de milissegundos. Quem conduz avançando nesse
intervalo lia a turma inteira como não julgada.

**O que acontecia.** `avance()` calculava a marca a partir dos envios que
estavam na memória naquele instante: nenhum aprovado ainda, logo `'falhou'`. Em
três das seis ocorrências de um ensaio automatizado — que clica mais rápido que
gente — o telão carimbou ✕ numa ocorrência que a turma tinha resolvido.

**Decisão.** Duas camadas. A tela de quem conduz trava o botão enquanto houver
envio sem parecer, e mostra "Apurando…" — a trava fica na função que o botão e o
teclado chamam, porque o passador de slides manda espaço sem olhar para a tela.
E `avance()` só carimba `'falhou'` quando todos os envios já foram julgados;
com algum pendente, mantém a marca como está.

**Medição.** Antes: 3 de 6 marcas erradas. Depois: as seis seladas, com o telão
escrevendo "O selo está completo".

---

## 16. O telão era cego

**Contexto.** O RLS fecha os envios para todo mundo que não seja o dono ou quem
conduz — é o que impede a cola. O telão não é nenhum dos dois.

**O que acontecia.** Na máquina de quem conduz o telão funcionava, porque ali a
sessão é a mesma. Em qualquer outra máquina — que é justamente o caso que o
`/telao/CODIGO` existe para resolver — ele lia zero agentes e zero envios:

- a barra de arquivos selados ficava em **"0 de 0"** a ocorrência inteira;
- a tela de parecer dizia **0 selaram, 0 falharam**;
- o quadro de agentes subia **vazio**, sem nomes nem pontos;
- o ritual final mostrava a sala sem ninguém.

Três causas somadas: `agentes_visiveis` exigia estar na sala; `envios_proprio`
fecha os envios; e o Realtime também passa pelo RLS, então nem o aviso de que
algo mudou chegava.

**Decisão.** Uma por causa. `agentes` passa a ser legível por qualquer sessão,
como `salas` já era — nick, avatar e pontos são exatamente o que vai para o
telão na frente da turma. Uma função `resumo_envios` devolve só o esqueleto dos
envios (quem selou, em qual ocorrência, se passou), deixando código e parecer
fechados, que é o que precisa ficar fechado. E o telão relê a sala de três em
três segundos durante a ocorrência, já que o evento nunca chega.

**Medição.** Antes: "ARQUIVOS SELADOS 0 de 0" com seis agentes selando. Depois:
"6 de 6", com os nomes aparecendo conforme entregam, o parecer somando 3 e 3, e
o quadro com as seis placas e barras.

**O que isso diz sobre o teste.** Nenhum dos ensaios anteriores pegou porque
todos abriam o telão na mesma sessão do host ou olhavam só se a tela desenhava.
Só uma partida inteira, com o telão numa sessão de verdade e com gente
pontuando, mostrou que os números eram todos zero.

## 17. A trilha estava uma aula à frente da turma

**Problema.** A primeira trilha (`versão 4`) cobrava, nas três ocorrências
marcadas como *fáceis*, cabeçalho `Bearer`, campo nulo e disciplina de `params=`;
nas médias, paginação e agregação entre páginas; na difícil, cruzamento de dois
endpoints com critério de desempate. Lida contra o material que a turma recebeu
— a aula 14, *IA e Dados · API* —, essa trilha cobrava quatro coisas que a aula
nunca mostrou: paginação, agregação entre páginas, cruzamento de endpoints e
repetição de tentativa. O resultado era previsível: as "fáceis" já pesavam.

**Decisão.** Reescrever o dossiê com a aula como teto, não como piso. A aula
mostrou `requests.get()`, a resposta virando dicionário com `.json()`, anatomia
da URL, parâmetro de rota contra parâmetro de consulta, a tabela de status e
`try/except` — e a turma escreveu, em FastAPI, exatamente `/itens`,
`/itens/{id}` com 404 e `?categoria=`. A trilha nova (`versão 5`) percorre esse
mesmo caminho na ordem inversa, consumindo em vez de servir: `.json()` → rota →
consulta → status → autenticação → percorrer a lista. Quatro fáceis e duas
médias, 45 minutos de relógio, e **uma única chamada HTTP resolve qualquer uma
delas**.

**O que isso custou.** As três ocorrências mais bonitas do dossiê antigo — a
paginação que não avança, o relatório por cidade, o agente comprometido — saíram.
Elas continuam certas para uma turma que já viu paginação; estão no histórico do
repositório para quando essa turma existir.

**O atalho que apareceu junto.** Com uma só chamada e respostas determinísticas,
decorar o número passou a ser um caminho viável — `return 57` resolve a primeira.
Por isso toda ocorrência ganhou `min_chamadas: 1`: não é possível acertar sem
falar com a API. O limite superior caiu de 12 para 2, folga suficiente para uma
tentativa extra e estreita demais para improvisar um laço.

**Medição.** `scripts/test_api_bank.py` nas oito (seis da trilha e duas de
reserva): o código quebrado reprova, o gabarito passa, uma solução escrita de
outro jeito passa, a burla do número decorado é barrada pelo `min_chamadas`, e
os exemplos visíveis batem com o que a API devolve.

## 18. O degrau do serviço instável virou fixo

**Problema.** O endpoint `/instavel` sorteava a recusa no relógio: respondia 200 quando
`floor(agora/1000) % 3 == 0` e 429 no resto. A intenção era simular um serviço
sobrecarregado de verdade. O efeito na correção era outro.

Numa ocorrência cujo código quebrado chama **uma vez só**, as três chamadas do julgamento
caem no mesmo segundo — mesma marca, mesmo resultado para as três. Então o código que não
repete passava inteiro em uma de cada três correções. Foi assim que a suíte pegou: `A5`
reprovou com "quebrado reprova" falhando, e o parecer do código quebrado dizia "Passou em 3
cenários contra a API".

A consequência real é pior que um teste instável. Dois agentes com o mesmo código errado
receberiam notas diferentes conforme o segundo em que a apuração rodou, e o laudo de um
deles diria que está certo.

**Decisão.** O degrau passa a ser fixo: `/instavel` recusa até `tentativa` chegar a 2.
Quem não insiste reprova sempre; quem insiste passa sempre. A ocorrência ganhou
`min_chamadas: 2`, que barra pular direto para o número que funciona sem reprovar nenhum
laço que de fato repete — um laço que começa em 0 faz três chamadas, um que começa em 1 faz
duas, e os dois passam.

**O que se perde.** O endpoint deixa de imitar a aleatoriedade de um serviço real. É uma
troca consciente: a aula precisa que a mesma resposta receba sempre o mesmo parecer, e um
mock que ensina a repetir já ensinou o que tinha para ensinar.

**O que isso diz sobre o teste.** Nenhuma rodada manual pegaria isso com confiança — em dois
terços das tentativas o comportamento parecia correto. Quem pegou foi a suíte, que afirma
explicitamente *o código quebrado reprova* em vez de só conferir se o gabarito passa.

## 19. A trilha virou webhooks, e o enunciado ganhou lista e bloco

**Problema.** A aula 15 (*APIs e Webhooks*) trocou o assunto: saiu consumir endpoint, entrou
receber aviso automático. E trouxe quatro ideias que a trilha da aula 14 não cobria —
idempotência, assinatura com segredo, status como recibo, e a diferença entre o que o aviso
carrega e o que a API confirma.

Dois endpoints que já existiam no `api/ordem.js` desde a v1 cobriam quase tudo:
`/webhooks/eventos`, com fila fora de ordem e duplicados exatos, e `/instavel`, com 429 e
`Retry-After`. Eles tinham sido cortados da trilha da aula 14 por serem avançados demais —
e a aula 15 os tornou exatamente o programa do dia.

**O que faltava na API.** Duas coisas, e as duas eram as que transformam slide em
comportamento:

- **assinatura.** Sem um campo que confira contra um segredo, a lição de autenticação de
  webhook não tem como ser cobrada. Cada evento ganhou `assinatura`, e um a cada cinco chega
  com uma que não bate.
- **nível defasado.** "O webhook avisa, a API confirma" só vira exercício se o que o aviso
  carrega **puder estar errado**. Um aviso a cada três passou a carregar o nível de quando
  foi disparado, diferente do nível atual da ocorrência. Sem isso, ler de dentro do aviso
  daria a mesma resposta que consultar a ficha, e a ocorrência não ensinaria nada.

**Decisão sobre o formato.** Os enunciados passaram a trazer a cara do JSON e os passos
numerados, o que exigiu ensinar os dois renderizadores — o papel 3D (`src/cenas/mesa.ts`) e
a tela (`src/componentes/ui.tsx`) — a entender bloco cercado e lista. Trinta linhas em cada,
em vez de um analisador de markdown de verdade com a dependência e o bundle que ele traz.

**Medição.** Partida de demonstração aberta de ponta a ponta com host, agente e telão:
registro 3D com o JSON inteiro e os três passos alinhados, telão com o mesmo bloco legível,
nenhum erro de página nas três telas. Na primeira tentativa a lista saiu como parágrafo
corrido (faltava linha em branco antes dela) e o JSON cortava na margem do papel — as duas
regras estão escritas em `docs/DESAFIOS.md` para a próxima ocorrência nascer certa.

**Cinco fáceis e uma média, não quatro e duas.** O assunto é novo e a turma vinha de uma
trilha que pesou. A trilha segue o resumo da própria aula — *webhook avisa, API confirma,
status code responde, segredo prova, id evita repetir* —, uma ocorrência fácil por frase, e
a média junta as três regras de processamento num lote só.
