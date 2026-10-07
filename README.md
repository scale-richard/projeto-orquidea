# Projeto Orquídea

Plataforma de desafio de API ao vivo para o Geração Caldeira — IA e Dados 2026.
O host libera ocorrências pelo telão, a turma conserta código Python que consome
uma API, e o validador confere **comportamento** (não texto) contra um gabarito
que fica escondido no navegador do host.

Aula alvo: **28/10/2026**. Leia o **[ROADMAP.md](ROADMAP.md)** para arquitetura,
decisões e o que falta.

## Rodar (Windows)

Precisa de **Node 20+** ([nodejs.org](https://nodejs.org)) e **Git**. Confira com
`node -v` no PowerShell; se der erro, o Node não está no PATH.

```powershell
git clone https://github.com/scale-richard/projeto-orquidea.git
cd projeto-orquidea
npm install
```

Dois terminais:

```powershell
npm run api     # API falsa da Ordem em :8899
npm run dev     # app em :8765
```

| URL | Quem usa |
|---|---|
| http://localhost:8765/diag | diagnóstico — roda o gabarito das 8 ocorrências e confere os exemplos |
| http://localhost:8765/ | aluno — dossiê, editor Python, testar e selar |
| http://localhost:8765/host | professor — libera ocorrências, lê os códigos enviados |
| http://localhost:8765/telao/CODIGO | projetor — sala 3D, ampulheta, quadro, ritual final |

As três últimas ainda são esqueleto: as cenas 3D entram na onda 2. O `/diag` é o
que prova a pilha inteira funcionando — Vite → worker de módulo → Pyodide →
`engine.py` → `/api` → `api/ordem.js`.

Em dev o `/api` é proxy para a 8899. Em produção é a função serverless do mesmo
projeto Vercel, na mesma URL: o código que o aluno escreve não muda.

## Suíte dos desafios

Valida que, para cada ocorrência, o código quebrado reprova, o gabarito passa,
uma solução escrita de outro jeito também passa, e a burla por `limite` alto é
barrada.

```powershell
pip install playwright
playwright install chromium

npm run api                                  # terminal 1
python -m http.server 8766 -d legado         # terminal 2
python scripts/test_api_bank.py              # terminal 3
python scripts/regen_examples.py             # regera os exemplos após mexer na API
```

## O dossiê

`src/dados/desafios.json` contém os **gabaritos**. Ele está neste repositório
(privado) mas **nunca entra no build**: mora em `src/` e só o `public/` é copiado
para `dist/`. Em produção o host carrega o arquivo pelo seletor na tela e ele
fica só no navegador dele.

## Contingência

A versão v1, em arquivo único, está em `legado/index.html` e na tag
`v1-arquivo-unico`. Abre direto no navegador, sem build. É o plano B do dia 28.
