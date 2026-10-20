-- Projeto Orquídea — schema
--
-- Diferença central para a v1: aqui existe identidade. Agente e host entram
-- com signInAnonymously() — ninguém digita e-mail —, e toda política é escrita
-- em cima de auth.uid(). Na v1 não havia sessão, e por isso as escritas
-- passavam por RPCs SECURITY DEFINER que confiavam num token no corpo:
-- qualquer aba conseguia escrever como qualquer agente. Isso acabou.
--
-- Aplicar no SQL Editor do projeto. É idempotente.
--
-- Nota para o projeto que já está no ar: ele foi migrado em pedaços e carrega
-- políticas vestigiais que este arquivo não recria — uma tabela `hosts` com
-- lista de permissão (de quando conduzir exigia cadastro), um `salas_host_cria`
-- que a consultava, e um `envios_sela` com trava de relógio. Todas foram
-- neutralizadas por políticas permissivas ao lado, porque política de INSERT
-- soma com OR; o comportamento é o deste arquivo. Instalação nova sai limpa.

-- ───────────────────────────── tabelas ─────────────────────────────

create table if not exists public.salas (
  id            uuid primary key default gen_random_uuid(),
  codigo        text not null unique,
  host_id       uuid not null references auth.users on delete cascade,
  fase          text not null default 'lobby'
                check (fase in ('lobby','ocorrencia','parecer','quadro','fim')),
  indice        int not null default -1,
  termina_em    timestamptz,
  -- A parte pública das ocorrências (título, elemento, enunciado, código
  -- quebrado, exemplos) e o estado das seis marcas. Gabarito e cenários de
  -- teste nunca sobem: ficam no navegador do host.
  vitrine       jsonb not null default '[]'::jsonb,
  marcas        jsonb not null default '[]'::jsonb,
  api           jsonb,
  criada_em     timestamptz not null default now()
);

-- Um agente por usuário por sala. O id do usuário é a chave: não dá para
-- forjar outro agente sem forjar o JWT.
create table if not exists public.agentes (
  id         uuid not null references auth.users on delete cascade,
  sala_id    uuid not null references public.salas on delete cascade,
  nick       text not null check (length(trim(nick)) between 1 and 24),
  avatar     text not null default 'recruta',
  pontos     int  not null default 0,
  entrou_em  timestamptz not null default now(),
  primary key (sala_id, id)
);

-- Envio único por ocorrência: a trava é a primary key, não a UI.
create table if not exists public.envios (
  sala_id      uuid not null references public.salas on delete cascade,
  agente_id    uuid not null references auth.users on delete cascade,
  desafio_key  text not null,
  codigo       text not null,
  segundos     int  not null,
  aprovado     boolean,          -- null = ainda não validado pelo host
  pontos       int,
  parecer      text,
  enviado_em   timestamptz not null default now(),
  primary key (sala_id, agente_id, desafio_key),
  foreign key (sala_id, agente_id) references public.agentes (sala_id, id) on delete cascade
);

create index if not exists envios_por_sala on public.envios (sala_id, desafio_key);

-- ───────────────────────────── helpers ─────────────────────────────

-- SECURITY DEFINER só para quebrar recursão de política (a política de salas
-- consultaria salas). Não concede escrita a ninguém.
create or replace function public.e_host_da_sala(p_sala uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from salas where id = p_sala and host_id = auth.uid());
$$;

create or replace function public.esta_na_sala(p_sala uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from agentes where sala_id = p_sala and id = auth.uid());
$$;

-- ───────────────────────────── RLS ─────────────────────────────

alter table public.salas   enable row level security;
alter table public.agentes enable row level security;
alter table public.envios  enable row level security;

-- Qualquer autenticado enxerga a sala (precisa, para entrar pelo código).
drop policy if exists salas_visiveis on public.salas;
create policy salas_visiveis on public.salas
  for select using (auth.uid() is not null);

-- Abrir sala não exige credencial: quem conduz entra anônimo, como o aluno.
-- O que protege a condução é `host_id = auth.uid()` na política de update —
-- quem criou a sala é o único que avança fase e lança pontos nela. Um aluno que
-- abrisse /host criaria uma sala própria e vazia, sem tocar na do professor, e
-- sem o dossiê, que nunca sai do navegador de quem conduz.
drop policy if exists salas_host_cria on public.salas;
create policy salas_host_cria on public.salas
  for insert with check (host_id = auth.uid());

-- Só o host muda a fase e libera ocorrência. Era isto que a v1 não conseguia garantir.
-- Quem conduz pode apagar as salas que criou, e só essas. É o que permite
-- abrir uma operação nova encerrando as anteriores de verdade: sem apagar, a
-- sala antiga continua no ar e o aluno que guardou o endereço volta para ela.
drop policy if exists salas_host_encerra on public.salas;
create policy salas_host_encerra on public.salas
  for delete using (host_id = auth.uid());

drop policy if exists salas_host_conduz on public.salas;
create policy salas_host_conduz on public.salas
  for update using (host_id = auth.uid()) with check (host_id = auth.uid());

-- Sem política de delete, sala nenhuma era apagável pela API: as antigas
-- ficavam de pé para sempre, e o aluno com o link velho continuava entrando
-- numa operação que o professor já tinha abandonado. Agentes e envios caem
-- junto, por cascade.
drop policy if exists salas_host_apaga on public.salas;
create policy salas_host_apaga on public.salas
  for delete using (host_id = auth.uid());

-- Todo mundo na sala vê os agentes: é o que alimenta o quadro e o pódio.
drop policy if exists agentes_visiveis on public.agentes;
-- O telão é uma terceira sessão: não é agente nem host. Enquanto esta política
-- exigia estar na sala, ele lia zero agentes e o projetor subia o quadro vazio
-- em qualquer máquina que não fosse a de quem conduz — na máquina dele a sessão
-- é a mesma, e por isso passou despercebido. Nick, avatar e pontos são o que
-- vai para o telão na frente da turma: a regra é a mesma de `salas`.
create policy agentes_visiveis on public.agentes
  for select using (auth.uid() is not null);

-- O agente enxerga a própria linha sem consultar nada. Parece redundante com a
-- política acima, e não é: `esta_na_sala()` é stable, roda no snapshot do início
-- do comando e não vê a linha que o próprio INSERT está criando. Como o
-- PostgREST faz INSERT ... RETURNING, a entrada inteira era recusada com 42501 —
-- o aluno clicava em "Entrar na operação" e o formulário não reagia.
drop policy if exists agentes_veem_a_si on public.agentes;
create policy agentes_veem_a_si on public.agentes
  for select using (id = auth.uid());

-- `pontos = 0` no insert não é detalhe: sem ele o aluno entra na sala já
-- declarando a própria pontuação, e o `using (id = auth.uid())` da política de
-- update não impediria nada, porque a fraude aconteceria na entrada.
drop policy if exists agentes_entram on public.agentes;
create policy agentes_entram on public.agentes
  for insert with check (id = auth.uid() and pontos = 0);

-- O agente mexe no próprio nick/avatar; os pontos quem escreve é o host,
-- porque é no navegador dele que o validador roda.
drop policy if exists agentes_editam_a_si on public.agentes;
create policy agentes_editam_a_si on public.agentes
  for update using (id = auth.uid()) with check (id = auth.uid() and pontos = 0);

drop policy if exists agentes_host_pontua on public.agentes;
create policy agentes_host_pontua on public.agentes
  for update using (e_host_da_sala(sala_id)) with check (e_host_da_sala(sala_id));

-- O aluno lê só o próprio envio. Sem isso, a aba ao lado é cola.
drop policy if exists envios_proprio on public.envios;
create policy envios_proprio on public.envios
  for select using (agente_id = auth.uid() or e_host_da_sala(sala_id));

-- Envia só o seu, só da ocorrência aberta, e só enquanto o tempo corre.
drop policy if exists envios_sela on public.envios;
-- Quem fecha a ocorrência é quem conduz, não o relógio.
--
-- A versão anterior desta política exigia `now() <= termina_em + 3s`, e o banco
-- recusava o envio um segundo depois do fim do tempo — com a ocorrência ainda
-- aberta na tela do agente e quem conduz querendo dar os trinta segundos de
-- misericórdia. A trava passou a ser a fase, que só o host muda.
create policy envios_sela on public.envios
  for insert with check (
    agente_id = auth.uid()
    and exists (
      select 1 from salas s
      where s.id = sala_id
        and s.fase = 'ocorrencia'
        and s.vitrine -> s.indice ->> 'key' = envios.desafio_key
    )
  );

-- Envio é único: o aluno não reescreve. Só o host grava o parecer.
drop policy if exists envios_host_julga on public.envios;
create policy envios_host_julga on public.envios
  for update using (e_host_da_sala(sala_id)) with check (e_host_da_sala(sala_id));

-- ───────────────────────────── realtime ─────────────────────────────

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

-- `add table` não é idempotente: na segunda vez estoura com "already member of
-- publication" e aborta o resto do arquivo. Como o schema é feito para rodar de
-- novo, cada tabela entra só se ainda não estiver lá.
do $$
declare t text;
begin
  foreach t in array array['salas','agentes','envios'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Realtime respeita RLS: o aluno não recebe o código dos outros no WebSocket.
-- ───────────────────────── resumo para o telão ─────────────────────────
--
-- O telão não é agente nem host, então o RLS esconde os envios dele e o
-- contador do projetor ficava em "0 de 0" com a turma inteira selando — a
-- barra que cria a tensão da ocorrência ficava morta a aula toda.
--
-- Esta função devolve só o esqueleto: quem selou, em qual ocorrência e se
-- passou. Código e parecer continuam fechados, que é o que precisa ficar.
create or replace function public.resumo_envios(p_sala uuid)
returns table (agente_id uuid, desafio_key text, aprovado boolean)
language sql
stable
security definer
set search_path = public
as $$
  select e.agente_id, e.desafio_key, e.aprovado
  from public.envios e
  where e.sala_id = p_sala;
$$;

grant execute on function public.resumo_envios(uuid) to anon, authenticated;

alter table public.salas   replica identity full;
alter table public.agentes replica identity full;
alter table public.envios  replica identity full;
