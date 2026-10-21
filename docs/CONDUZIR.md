# Runbook — conduzir a aula

Escrito para ser lido de pé, com a turma entrando. Para entender *por que* cada coisa é
assim, [ARQUITETURA.md](ARQUITETURA.md).

- [Antes do dia](#antes-do-dia)
- [Credenciais](#credenciais)
- [Dez minutos antes](#dez-minutos-antes)
- [O ciclo de cada ocorrência](#o-ciclo-de-cada-ocorrência)
- [Quando algo falha](#quando-algo-falha)
- [Plano B](#plano-b)
- [Depois da aula](#depois-da-aula)

## Antes do dia

**Ensaie com os computadores da turma, em qualquer aula anterior.** Peça só para abrirem o
link e digitarem o nick. Isso resolve duas coisas de uma vez:

1. Você vê o painel **máquinas da turma** dizer *"50 de 50 prontas"* — é o único teste real
   com os PCs reais, e ele revela a máquina com navegador velho ou rede bloqueada enquanto
   ainda dá tempo.
2. Cada navegador guarda a credencial dele. No dia 28, aqueles navegadores entram **sem
   consumir nada** do limite por IP. É a diferença entre a turma entrar em cinco segundos ou
   entrar em fila.

Confira também:

- [ ] O projetor abre `/telao/CODIGO` e a tela cabe sem rolagem.
- [ ] O som do telão está audível (o telão nasce com som; a tela do agente nasce muda).
- [ ] O `legado/index.html` está num pendrive ou na sua pasta local.
- [ ] O limite de credenciais está ajustado — a seção seguinte.

## Credenciais

> **Isto decide se a turma inteira consegue entrar.**

O Supabase limita `signInAnonymously` a **30 por hora, por IP**. Os cinquenta agentes da
Caldeira saem todos pelo mesmo IP. Sem ajuste, os primeiros trinta entram e os outros ficam
em fila de minutos.

No painel do Supabase: **Authentication → Rate Limits → Anonymous sign-ins** → suba para
`1800` por hora.

A aplicação já cobre o que resta: se o 429 acontecer, o agente entra numa fila com espera
crescente e sorteada — ele lê *"Fila de credenciais da Ordem. Sua vez em 9s…"* em vez de
encarar um botão parado — e a sessão guardada é reaproveitada, então recarregar a página não
custa outra vaga.

## Dez minutos antes

1. Abra **`/host`** e carregue o `desafios.json`. A sala nasce com um código de quatro letras.

   ![Carregar o dossiê e a sala abrir](img/host-abre-sala.gif)
2. Abra o **telão** no projetor pelo botão *abrir* — ou copie o endereço e abra na máquina do
   projetor. Ele acompanha a sala pelo código, de qualquer computador.
3. Mande o **link da turma** no chat. Ele já leva o código; o agente só escolhe o nick.
4. Enquanto eles entram, olhe o painel **máquinas da turma**. Espere ele parar de dizer
   *checando*.
   ![3 de 3 máquinas prontas](img/host-saguao.png)
5. Resolva os vermelhos antes de liberar a primeira ocorrência. O agente com problema já está
   vendo uma tarja na tela dele dizendo o que houve — ele não precisa adivinhar, e você não
   precisa perguntar de carteira em carteira.

   ![A tarja na tela do agente](img/agente-tarja.png)

## O ciclo de cada ocorrência

O botão grande sempre mostra o próximo passo. Também funciona com `→` ou `espaço`.

| Passo | Botão | O que acontece |
|---|---|---|
| 1 | **Liberar ocorrência N** | o enunciado e o código quebrado são publicados agora — antes disso eles não existem fora do seu navegador; a ampulheta começa |
| 2 | **Encerrar o tempo** | a ocorrência fecha, os envios param de ser aceitos e o julgamento começa no seu navegador |
| 3 | **Mostrar o quadro** | os pareceres são publicados; cada agente lê o laudo dele, a turma vê o quadro no telão |
| 4 | **Seguir** | abre a próxima ocorrência |

Enquanto o tempo corre, a sua tela mostra quantos selaram. Depois do passo 2, aparece o
andamento da apuração: cada agente é rodado contra os casos ocultos da ocorrência, uma
chamada à API por caso — na trilha atual são de três a cinco casos, e as respostas repetidas
dentro de um mesmo julgamento vêm do cache.

![A apuração correndo](img/host-apuracao.gif)

Os códigos e os pareceres ficam na sua tela, por agente:

![Os pareceres](img/host-pareceres.png)

Entre uma ocorrência e outra, o quadro sobe no telão com as patentes de cada um:

![O quadro de agentes](img/telao-quadro.png)

E, depois da sexta, o ritual fecha a operação:

![O ritual final](img/telao-ritual.png)

**O tempo não trava o envio; você trava.** Enquanto você não clicar em *encerrar o tempo*, o
agente ainda consegue selar, mesmo com a ampulheta zerada. Isso é de propósito: dar os
trinta segundos de misericórdia é uma decisão sua, não do relógio.

## Quando algo falha

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| A sala não abre, o código fica `----` | rede ou sessão | a tela escreve o motivo e oferece **tentar de novo** — clique |
| Um agente não entra, o botão diz *na fila* | limite de credenciais por IP | é a fila funcionando; se passar de um minuto, veja [Credenciais](#credenciais) |
| Agente aparece vermelho no saguão | Python ou API não alcançados naquela máquina | peça para recarregar a página; se insistir, é rede ou navegador antigo — coloque em dupla |
| Alunos caem numa sala antiga | link velho no histórico | *nova sala* apaga as anteriores; mande o link novo |
| "Testar evidências" fica carregando | primeiro carregamento do Python | a tela conta em que tentativa está; se as três falharem, ele clica de novo |
| Selou e não apareceu | recusa do banco | o agente vê o motivo escrito em vermelho na tela dele |
| O telão não acompanha | aberto sem código | o endereço precisa ser `/telao/CODIGO` |
| Tela do telão cortada | resolução do projetor | já é adaptativa; se cortar, reduza o zoom do navegador |
| Supabase fora do ar | — | [plano B](#plano-b) |

**Trocar dossiê** volta ao seletor de arquivo e esquece a trilha deste navegador.
**Nova sala** apaga a sala atual com os pontos dentro — por isso pede dois cliques quando já
há agentes em campo.

## Plano B

Em ordem de preferência:

1. **`?demo`** — a mesma aplicação sem servidor, com a partida vivendo no navegador. Serve
   se o Supabase cair: você projeta a sua tela e a turma acompanha, resolvendo no papel ou
   em duplas na sua máquina.
2. **`legado/index.html`** — a versão v1, arquivo único, abre com clique duplo, sem build e
   sem rede. É a aula acontecendo de qualquer jeito.

## Depois da aula

- Os códigos selados ficam na sua tela, por ocorrência e por agente, com o parecer de cada
  um. Bom material de debrief: mostre no telão um que passou e um que falhou pelo mesmo
  motivo.
- Para limpar o projeto, no SQL Editor do Supabase:

  ```sql
  delete from auth.users where is_anonymous is true;
  ```

  Isso remove as credenciais anônimas e, em cascata, as salas, os agentes e os envios.
