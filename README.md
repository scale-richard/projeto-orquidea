# Projeto Orquídea

Plataforma de desafio de código ao vivo para o Geração Caldeira — IA e Dados 2026.
Host libera ocorrências pelo telão, a turma conserta código Python que consome API, e o validador confere comportamento (não texto) contra um gabarito escondido.

Leia o **[ROADMAP.md](ROADMAP.md)** — arquitetura, decisões, pendências e como mexer nos desafios.

## Rodar

```bash
./dev.sh        # Linux/macOS
dev.cmd         # Windows
```

- App: http://127.0.0.1:8765/index.html?demo#/host
- API: http://localhost:8899/api

O `?demo` roda sem Supabase: backend falso no navegador, cada aba é um agente. No host, "Adicionar 8 agentes-teste" povoa a sala com envios reais.

## Telas

| Rota | Quem usa |
|---|---|
| `#/host` | professor — libera ocorrências, lê os códigos enviados |
| `#/telao/CODIGO` | projetor — sala 3D, dossiê, ampulheta, quadro, ritual final |
| `#/` | aluno — dossiê 3D, editor Python, testar e selar |

Atalho do host: `→` ou `Espaço` avança a fase (funciona com passador de slides).

## Build

`app/index.html` é **gerado**. Editar `app/app.template.html` ou `app/engine.py` e rodar:

```bash
python3 app/build.py
```

## Testes

```bash
node api/server.js &
(cd app && python3 -m http.server 8766) &
python3 scripts/test_api_bank.py      # quebrado reprova / gabarito passa / burla barrada
python3 scripts/regen_examples.py     # regera os exemplos após mexer na API
```

## Atenção

`app/desafios.json` contém os **gabaritos**. O `.vercelignore` impede que ele vá para produção — em produção o host carrega o arquivo pela tela "Carregar dossiê" e ele fica só no navegador dele.
