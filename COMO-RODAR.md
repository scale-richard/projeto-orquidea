# Como rodar

```bash
npm install
```

Dois terminais:

```bash
npm run api     # API falsa da Ordem em :8899
npm run dev     # app em :8765
```

| URL | O que é |
|---|---|
| http://localhost:8765/diag | diagnóstico: roda o gabarito das 8 ocorrências contra a API e confere os exemplos |
| http://localhost:8765/ | tela do aluno |
| http://localhost:8765/host | tela do host |
| http://localhost:8765/telao/CODIGO | projetor |

As três últimas ainda são esqueleto — as cenas 3D entram na onda 2. O `/diag` é o
que prova a pilha inteira: Vite → worker de módulo → Pyodide → `engine.py` →
`/api` → `api/ordem.js`.

Em dev o `/api` é proxy para a 8899. Em produção é a função serverless do mesmo
projeto Vercel, mesma URL — nada muda no código do aluno.

## Suíte dos desafios

Precisa de Python com Playwright e dos dois servidores no ar:

```bash
python3 scripts/regen_examples.py    # regera os exemplos a partir da API real
python3 scripts/test_api_bank.py     # quebrado reprova / gabarito passa / burla barrada
```

## O dossiê

`src/dados/desafios.json` contém os **gabaritos**. Ele fica no repositório (privado)
mas nunca entra no build: mora em `src/` e só o `public/` é copiado para `dist/`.
Em produção o host carrega o arquivo pelo seletor na tela, e ele fica só no
navegador dele.

## Versão de contingência

A v1 em arquivo único está em `legado/index.html` e na tag `v1-arquivo-unico`.
Abre direto no navegador, sem build. É o plano B do dia 28.
