-- ============ TABLAS ============
create table configuracion (
  id int primary key default 1 check (id = 1),
  nombre text, titulo text, bio text, especialidades text, contacto text,
  foto_url text, whatsapp text
);
create table materias (
  id uuid primary key default gen_random_uuid(),
  nivel text not null check (nivel in ('Secundaria','Bachillerato')),
  nombre text not null
);
create table cursos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null, descripcion text, imagen_url text,
  precio numeric(10,2) default 0, cupo_max int default 10,
  cupo_disponible int default 10, activo boolean default true,
  creado_en timestamptz default now()
);
create table tickets (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null,
  tipo text not null check (tipo in ('asesoria','curso')),
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Confirmado','Cancelado')),
  nivel text, materia text, fecha date, hora text,
  duracion int not null default 1 check (duracion in (1,2)),
  precio numeric(10,2),
  curso_id uuid references cursos(id) on delete set null, curso_titulo text,
  alumno text not null, telefono text not null, correo text, nota text,
  creado_en timestamptz default now()
);
create table bloqueos_horarios (
  id uuid primary key default gen_random_uuid(),
  fecha date not null, hora text,            -- hora null = todo el día
  motivo text
);
-- Un horario (bloque) confirmado no puede duplicarse
create unique index if not exists un_horario_confirmado on tickets (fecha, hora)
  where tipo = 'asesoria' and estado = 'Confirmado';

-- ============ DATOS INICIALES ============
insert into configuracion values (1,'Tu Nombre','Asesor académico',
 'Cuéntales tu experiencia y cómo ayudas a tus alumnos.','Matemáticas · Física · Química',
 'tu@correo.com', null, '521XXXXXXXXXX');
insert into materias (nivel,nombre) values
 ('Bachillerato','Matemáticas'),('Bachillerato','Física'),
 ('Secundaria','Español'),('Secundaria','Química'),('Secundaria','Historia'),
 ('Secundaria','Geografía'),('Secundaria','Matemáticas'),('Secundaria','Física');

-- ============ FUNCIONES ============
-- Horarios ocupados sin exponer datos de alumnos (hora 'ALL' = día bloqueado).
create or replace function horarios_ocupados(p_fecha date)
returns table(hora text) language sql security definer set search_path = public as $$
  select t.hora from tickets t where t.tipo='asesoria' and t.estado='Confirmado' and t.fecha=p_fecha
  union
  select coalesce(b.hora,'ALL') from bloqueos_horarios b where b.fecha=p_fecha;
$$;
grant execute on function horarios_ocupados(date) to anon, authenticated;

-- Confirmar ticket (invoker: solo funciona con RLS de admin).
-- Asesoría: rechaza si el bloque ya está confirmado. Curso: descuenta 1 lugar.
create or replace function confirmar_ticket(p_id uuid) returns void
language plpgsql as $$
declare t tickets;
begin
  select * into t from tickets where id = p_id for update;
  if t.estado = 'Confirmado' then return; end if;
  if t.tipo = 'asesoria' then
    if exists (select 1 from tickets o where o.tipo='asesoria' and o.estado='Confirmado'
        and o.fecha=t.fecha and o.hora=t.hora and o.id<>t.id) then
      raise exception 'Ese horario ya está confirmado para otra asesoría';
    end if;
  elsif t.tipo = 'curso' then
    update cursos set cupo_disponible = cupo_disponible - 1
      where id = t.curso_id and cupo_disponible > 0;
    if not found then raise exception 'Sin cupo disponible'; end if;
  end if;
  update tickets set estado = 'Confirmado' where id = p_id;
end $$;

-- ============ RLS ============
alter table configuracion enable row level security;
alter table materias enable row level security;
alter table cursos enable row level security;
alter table tickets enable row level security;
alter table bloqueos_horarios enable row level security;

create policy "lee config" on configuracion for select using (true);
create policy "lee materias" on materias for select using (true);
create policy "lee cursos activos" on cursos for select using (activo or auth.role()='authenticated');
create policy "crea ticket" on tickets for insert to anon, authenticated
  with check (estado = 'Pendiente');
-- Admin (cualquier usuario autenticado): todo
create policy "admin config" on configuracion for all to authenticated using (true) with check (true);
create policy "admin materias" on materias for all to authenticated using (true) with check (true);
create policy "admin cursos" on cursos for all to authenticated using (true) with check (true);
create policy "admin tickets" on tickets for all to authenticated using (true) with check (true);
create policy "admin bloqueos" on bloqueos_horarios for all to authenticated using (true) with check (true);

-- ============ STORAGE ============
insert into storage.buckets (id, name, public) values ('flyers','flyers',true) on conflict do nothing;
create policy "flyers lectura" on storage.objects for select using (bucket_id='flyers');
create policy "flyers admin" on storage.objects for all to authenticated
  using (bucket_id='flyers') with check (bucket_id='flyers');
-- IMPORTANTE: crea tu usuario admin en Authentication → Users y
-- desactiva "Allow new users to sign up" para que nadie más sea administrador.
