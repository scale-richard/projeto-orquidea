# Estado e roadmap

Onde o projeto está, o que ficou de fora e por quê. A arquitetura mora em
[docs/ARQUITETURA.md](docs/ARQUITETURA.md) e as decisões difíceis em
[docs/DECISOES.md](docs/DECISOES.md).

**Última atualização:** 20/10/2026 · **Aula alvo:** 28/10/2026

## Pronto

| Área | Situação |
|---|---|
| Trilha | seis ocorrências + duas reservas, jogadas de ponta a ponta com gabarito e com o código quebrado |
| Julgamento | por comportamento, com contagem de chamadas; 50 agentes em A4 em 18 s |
| Online | Supabase com RLS, Realtime, sessão anônima; sala por código de quatro letras |
| Publicação | Vercel, com `/api` como função serverless do mesmo projeto |
| Python | Pyodide no nosso domínio, três tentativas, aquecido no saguão |
| Telão | de qualquer máquina, pelo código, adaptado de 1366×768 a 3440×1440 |
| Saguão | checagem automática das máquinas da turma, com nome e motivo das que falham |
| Recuperação | F5 preserva sala, ocorrência e rascunho, dos dois lados |
| Segredo | gabarito só no navegador de quem conduz; sem sourcemap; leitura de envio fechada por RLS |
| 3D e som | registro manipulável, ampulheta, sala do ritual, trilha sintetizada |

## Antes do dia 28

- [ ] **Subir o limite de *anonymous sign-ins*** no painel do Supabase para 1800/hora.
      É o único item que pode impedir a turma inteira de entrar — detalhes em
      [CONDUZIR.md](docs/CONDUZIR.md#credenciais).
- [ ] **Ensaiar com os computadores da turma** numa aula anterior: valida as máquinas e
      pré-aquece as credenciais.
- [ ] Limpar os dados de teste do Supabase
      (`delete from auth.users where is_anonymous is true;`).

## Ficou de fora, de propósito

| Ideia | Por que não |
|---|---|
| Tela dedicada de apuração no telão | a publicação caiu para ~3,6 s; o silêncio que ela resolveria deixou de existir |
| Julgamento no servidor | mudaria o modelo de segredo inteiro — hoje o gabarito nunca sai do navegador de quem conduz |
| Mais ocorrências na trilha | 45 minutos de relógio, mais os pareceres e o quadro, já ocupam a aula |
| Persistir presença no banco | estado de máquina morre com a aba; tabela só criaria lixo e política nova |
| Bloquear o DevTools | impossível e desonesto; o que dá para fazer é não publicar o segredo |

## Riscos conhecidos

| Risco | Mitigação |
|---|---|
| A aba de quem conduz fecha no meio | ela reabre na mesma sala, com dossiê e fase; o julgamento recomeça |
| Rede do evento muito lenta | os 12 MB do Python baixam no saguão, antes do cronômetro |
| Supabase pausa projeto ocioso | reativar no painel antes do dia; plano B em [CONDUZIR.md](docs/CONDUZIR.md#plano-b) |
| Máquina da turma com navegador antigo | aparece vermelha no saguão, com o motivo, antes de a aula começar |
| Mudar a semente da API | quebra todos os `examples` — rodar `python scripts/regen_examples.py` |
| `index.html` é gerado pelo build | editar direto ali é perdido no build seguinte |

## Depois da aula

Ideias que só fazem sentido com a turma já tendo jogado:

- Exportar o relatório da partida (quem selou o quê, em quanto tempo, com qual parecer) para
  o debrief e para a avaliação.
- Um modo assíncrono: a mesma trilha sem host, para quem faltou.
- Banco de ocorrências por tema (SQL, pandas, regex), com a mesma mecânica.

## Histórico

1. **Pesquisa de plataformas** — Clash of Code, beecrowd, Codeforces. Nenhuma permite código
   quebrado próprio com sala ao vivo. Decidido construir.
2. **v1 — Caça ao Bug** — host cria rodada, aluno conserta, placar ao vivo. Arquivo único.
3. **Robustez** — reconexão, limites no servidor, recuperação de sala.
4. **v2 — envio único + validador** — gabarito escondido, casos ocultos, parecer com o caso
   que falhou.
5. **Tema Orquídea** — patentes, elementos, selos, dossiês de papel.
6. **Virada para API** — API própria publicável, cliente HTTP dentro do Pyodide, as seis
   ocorrências atuais, contagem de chamadas no julgamento.
7. **Calibragem** — A4 a A6 ganharam andaime depois de cruzar a dificuldade com o cronograma
   real das aulas.
8. **3D pixelado** — sala isométrica, registro manipulável, ampulheta, ritual final.
9. **Online** — Supabase, RLS, Realtime, publicação na Vercel, sala por código.
10. **Endurecimento** — Pyodide próprio, fila de credenciais, checagem do saguão, tolerância
    a formato, mensagens de falha em todas as telas.
