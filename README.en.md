# Projeto Orquídea

**A live API-debugging arena for a whole classroom, dressed as a paranormal investigation.**

The instructor releases a *case* on the projector. Every student gets a broken Python
function that talks to a real API, a few minutes on the clock, and a terminal to fix it in.
They test against the live API, seal their file, and when time is up the code is executed
against hidden records they never saw. The verdicts go up on the big screen.

Built for **Geração Caldeira — AI & Data 2026**, a class of 50, taught on **2026-10-28**.
The interface, the code comments and the rest of the documentation are in Portuguese.

🔗 **[projeto-orquidea.vercel.app](https://projeto-orquidea.vercel.app)** · 📄 [Português](README.md)

![A student solving a case](docs/img/agente-resolve.gif)

## Why it exists

Consuming an API is the most everyday task in data work and the worst taught one: students
copy a snippet that works, never read what comes back, and find out about the wrong header
when the dashboard shows zero. This turns that into police work — every defect is a field
failure with a symptom, a brief and a deadline — and grades the thing a classroom usually
skips: **reading the API's answer**.

## Three screens

| Screen | Route | What it does |
|---|---|---|
| Instructor | `/host` | loads the dossier, opens the room, releases cases, publishes verdicts |
| Student | `/` | joins by link or 4-letter code, reads the brief, fixes the function, seals it |
| Projector | `/telao/CODE` | 3D ritual room, hourglass, the six seals, the leaderboard |

![The instructor's room](docs/img/host-saguao.png)

The **"máquinas da turma"** panel is an automatic pre-flight: while students type their
nickname, each browser downloads Python, hits the API and reports back. With fifty machines
that only exist on the day of the class, that is the only rehearsal available — and it runs
by itself, before the first case opens.

![A case in progress](docs/img/agente-evidencias.png)

The projector carries the room: the 3D ritual hall while the class arrives, the
hourglass and the sealed-files bar during a case, the leaderboard between cases,
and the final ritual once all six marks are sealed.

| | |
|---|---|
| ![Leaderboard](docs/img/telao-quadro.png) | ![Final ritual](docs/img/telao-ritual.png) |

## How grading works

No text comparison. When time is up, the instructor's browser runs **each student's code**
and the hidden reference against the same battery of unseen cases and compares behaviour:

- any correct solution passes — there is no "right way to write it";
- hardcoding the token passes the visible example and **fails** the hidden ones, which is
  precisely the security bug the case teaches;
- call counts are checked too, so skipping pagination by asking for `limit=999` fails
  without anyone reading the code;
- pasted code with non-breaking spaces, smart quotes or mixed tabs is normalised before
  compiling — and the student is told what was adjusted.

## Architecture in one minute

```mermaid
flowchart LR
  subgraph teacher["Instructor browser"]
    H["Host screen"] --> G[("dossier + answers<br>never leaves this machine")]
    H --> PY1["Pyodide<br>grades submissions"]
  end
  subgraph student["Student browser"]
    A["Student screen"] --> PY2["Pyodide<br>runs tests"]
  end
  T["Projector"]
  SB[("Supabase<br>Postgres + RLS + Realtime")]
  API["Deterministic fake API<br>serverless function"]
  H <--> SB
  A <--> SB
  T <--> SB
  PY1 --> API
  PY2 --> API
```

- **Python runs in the browser** — Pyodide in a module Web Worker, self-hosted (no CDN on
  venue wifi), with three load attempts and a deadline on each.
- **The transport layer speaks intentions**, not "publish this object": `abrirSala`,
  `entrarNaSala`, `mudarFase`, `selar`, `julgar`. That is what lets Postgres row-level
  security authorise each operation — a student can only insert their own submission, and
  can only read it back.
- **Two implementations of the same interface**: Supabase for the classroom, `localStorage`
  + `BroadcastChannel` for rehearsing offline across tabs (`?demo`).
- **The API is deterministic** — a seeded generator produces the same 57 records on every
  call, which is what makes both response caching and behaviour comparison possible.

## Run it

Node 20+. The first `npm run dev` downloads Pyodide (~12 MB).

```bash
npm install
cp .env.example .env.local    # optional — without it, runs in local mode
npm run api                   # fake API on :8899
npm run dev                   # app on :8765
```

Then open `/host`, `/`, `/telao/CODE`, or `/diag` (runs the reference solution for all six
cases and checks the examples).

Deploying takes a Supabase project with `supabase/schema.sql` applied and anonymous sign-ins
enabled, plus the two env vars on Vercel. One caveat worth reading before a class:
anonymous sign-ins are rate-limited to 30/hour **per IP**, and fifty students behind one
NAT will hit it — see [docs/CONDUZIR.md](docs/CONDUZIR.md#credenciais).

## Documentation (Portuguese)

| Document | For |
|---|---|
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | how each piece works and why it is like that |
| [docs/CONDUZIR.md](docs/CONDUZIR.md) | the runbook for teaching the class |
| [docs/DESAFIOS.md](docs/DESAFIOS.md) | the six cases, their traps, how to write new ones |
| [docs/DECISOES.md](docs/DECISOES.md) | the hard calls, with what was measured before deciding |
