# Pase a productivo: venta proyectada del SIM y homologación de centros de costo

**Para:** Jean · **Fecha:** 11-dic-2026 · **Estado:** pendiente de aplicar
**Repo:** `JeanCaOLO/gyp_mayoreo_QA`, rama `main`
**Desde:** `1f1eb5d` (lo que hoy está en productivo; todavía no tiene etiqueta `prod-*`) · **Hasta:** `45c45db`
**Supabase productivo:** `laiiyfjxfvilupiccosf`

## Resumen

| Commit | Qué es |
|---|---|
| `d1ab81c` | La Venta del escenario **Proyectado** sale del SIM (`Gold.SIM.ventas`). Trae 1 migración, la función `corrida-programada` y la pantalla Proyección GyP. |
| `682eee9` | **Homologación de centros de costo**: departamento y descripción de cada centro por compañía. Trae 1 migración con carga inicial, la pestaña nueva en Configuración y cambios en el Catálogo. |
| `45c45db` | **Catálogo:** los filtros también se aplican con texto en el buscador. Solo front. |

- **¿Mueve cifras?** **Sí, en el Proyectado (escenario 1).**
  - La Venta de Beval, Febeca, Sillaca, Cofersa y Mundial pasa a ser la del SIM.
  - Se recalcula todo lo que depende de ella: Merma %, % sobre venta, `ratio_venta`, Semi Neto/ISLR y la Colocación derivada de Prisma.
  - En QA cambiaron 38 de las 95 filas del escenario 1. Por ejemplo, la Venta de Cofersa pasó de −5.725.313,06 a −5.781.693,50.
  - El **Causado** (escenario 2) no cambia: 0 filas distintas en QA.
  - La homologación **no** mueve cifras: el catálogo queda igual y la llave Combinada no se toca. Sí agrega centros nuevos a `centros_costos` (34 en QA).
- **¿Hay cambios en Supabase?** Sí: 2 migraciones, 1 carga de datos (`carga_inicial.sql`) y 1 Edge Function (`corrida-programada`).
- **Pasos:**
  0. comprobaciones previas;
  1. migración de la venta del SIM;
  2. **puerta** y después `corrida-programada`;
  3. migración de la homologación y después `carga_inicial.sql`;
  4. verificaciones;
  5. frontend generado desde `45c45db`.

> **Ya aplicado en productivo:** nada. Se comprobó por la API que en productivo todavía
> faltan las 3 columnas de `proyeccion_parametro` y las 2 tablas nuevas. En QA está todo
> aplicado.

> **Ojo, riesgo de Venta en 0.** Después de la migración 1, las columnas nuevas quedan
> **vacías** (NULL) hasta que el notebook de Fabric escriba la venta del SIM. Mientras
> estén vacías, la función nueva y el frontend nuevo publican la **Venta en 0** en las 5
> empresas, y en 0 todo lo que depende de ella. Pasa lo mismo con cualquier mes que el
> notebook no haya escrito, por ejemplo si se vuelve a publicar noviembre. Lee la
> **Puerta** en el Orden del pase.

## Qué cambió para el usuario

**Proyección GyP**
- En el Proyectado, la Venta de cada empresa es la del SIM y lo demás se calcula sobre ella. El Causado no cambia.
- La cabecera tiene una insignia nueva:
  - **«Venta: SIM»** en verde cuando todo vino del SIM y está al día;
  - en ámbar cuando falta algo, por ejemplo «SIM 4/5 · Mundial en 0».
- Si el SIM viene atrasado, se usa la última venta buena del mes y aparece un aviso.
- Al publicar, la confirmación repite esos avisos.

**Corrida de las 06:50**
- Calcula igual que la pantalla.
- En `proyeccion_corrida`, el `mensaje` del paso `calculo` dice qué empresas usaron el SIM, cuáles quedaron en 0 y cuáles usaron la fórmula.

**Configuración → Ubicación → pestaña nueva «Homologación»**
- Lista Compañía, Código, Departamento y Descripción.
- Filtros: compañía, departamento, texto y «solo No definido».
- Se puede agregar y editar, pero no borrar.
- Se puede exportar a Excel e importar un Excel, que actualiza o agrega por empresa y código, con confirmación previa. Acepta también el Excel original de negocio.
- La escritura está atada al permiso de edición. Hoy todos lo tienen: `AuthContext` fija `canEdit = true`.
- Si la tabla no existe, sale un aviso ámbar y el resto del aplicativo sigue funcionando.

**Configuración → Centros de Costo (importador)**
- Ya no toma la columna «Descripción» como nombre del centro; solo acepta «Nombre».
- Así se evita cambiar la Combinada por error.

**Catálogo**
- **Los filtros ahora se aplican también con texto en el buscador** («Búsqueda completa en BD»). Antes la tabla los ignoraba todos. El contador dice «N de M resultados … con los filtros». La búsqueda trae como máximo 500 filas: si llega al tope, la pantalla pide afinar el texto.
- Columnas nuevas **Departamento** y **Descripción CC**, y un filtro por departamento.
- La exportación trae dos columnas más: «Departamento CC» y «Descripcion CC».
- En el alta o edición de una cuenta, el selector de centro muestra «código — descripción · departamento» de la compañía elegida.
- Si la tabla no existe, esas columnas muestran «—», nunca un «No definido» falso.

**Lista de centros de costo**
- Aparecen los centros que crea la carga inicial (34 en QA), con `nombre = código`.

## Supabase

### Migraciones

#### 1. `supabase/migrations/20261204141429_venta_proyectada_sim.sql` (commit `d1ab81c`)

- **Qué hace:** agrega a `public.proyeccion_parametro` 3 columnas que aceptan vacío: `venta_proyectada_sim`, `venta_sim_corte` y `venta_sim_actualizada`. No toca políticas, vistas ni datos.
- **¿Mueve cifras?** La migración sola no escribe nada. Pero cuando la función y el frontend nuevos ven las columnas, la Venta del Proyectado sale de ellas: del SIM si tienen valor, **0 si están vacías**.
- **¿Se puede correr dos veces?** Sí (`add column if not exists`).
- **Estado:** QA aplicado (2026-12-11 11:56 UTC). Productivo: **no aplicado**.
- **Transacción:** sí, ya trae `begin`/`commit`.

```sql
-- Migración 20261204141429_venta_proyectada_sim
-- Agrega a proyeccion_parametro la venta proyectada del SIM (USD), su corte y cuándo se escribió.
-- Paquete completo (rollback, verificación, bitácora de QA, nota para Jean): supabase/paquetes/20261204141429_venta_proyectada_sim/
begin;

alter table public.proyeccion_parametro
  add column if not exists venta_proyectada_sim  numeric,
  add column if not exists venta_sim_corte       date,
  add column if not exists venta_sim_actualizada timestamptz;

comment on column public.proyeccion_parametro.venta_proyectada_sim is
  'Venta proyectada del SIM en USD positivo (Gold.SIM.ventas.Ventas_DolarProyectado). Si es nula, la venta proyectada se publica en 0 (refleja el fallo del SIM). Solo escenario Proyectado.';
comment on column public.proyeccion_parametro.venta_sim_corte is
  'Ultima fecha con datos en Gold.SIM.ventas para el mes';
comment on column public.proyeccion_parametro.venta_sim_actualizada is
  'Cuando escribio Fabric la venta del SIM';

-- PostgREST recarga el esquema al confirmar, para que la API vea las columnas.
notify pgrst, 'reload schema';

commit;
```

Paquete: `supabase/paquetes/20261204141429_venta_proyectada_sim/`. Su LEEME se llama `LEEME-YAM.md` porque así lo exige el revisor de paquetes, pero es para ti.

#### 2. `supabase/migrations/20261211151421_centro_costo_homologacion.sql` (commit `682eee9`)

- **Qué hace:** crea dos tablas.
  - `public.centro_costo_homologacion`: una fila por (centro, compañía), con `departamento` y `descripcion`. Tiene:
    - llave única (`centro_costo_id`, `compania_id`);
    - FK con `on delete cascade` a `centros_costos` y a `companias`;
    - un índice por compañía;
    - RLS con las mismas reglas que `catalogo_gyp`: lectura para todos y escritura para cualquier usuario con sesión.
  - `public.centros_costos_carga_homologacion`: auditoría de los centros que crea la carga, para el rollback. Tiene RLS y ninguna política, así que no se ve por la API.
- **No toca** `centros_costos`, `catalogo_gyp` ni la Combinada.
- **¿Mueve cifras?** No.
- **¿Se puede correr dos veces?** Sí (`if not exists` y `drop policy if exists`).
- **Estado:** QA aplicado a las 15:24 UTC; el rollback se probó a las 15:44 y se reaplicó. Productivo: **no aplicado**.
- **Transacción:** sí.

```sql
-- Migración 20261211151421_centro_costo_homologacion
-- Tabla de homologación: departamento y descripción de cada centro de costo POR compañía
-- (Excel Homologacion_Departamentos_Centros_Costo). No toca centros_costos ni catalogo_gyp,
-- y no forma parte de la llave Combinada.
-- Paquete completo (carga inicial, rollback, verificación, nota para Jean):
--   supabase/paquetes/20261211151421_centro_costo_homologacion/
begin;

create table if not exists public.centro_costo_homologacion (
  id              uuid primary key default gen_random_uuid(),
  centro_costo_id uuid not null references public.centros_costos(id) on delete cascade,
  compania_id     uuid not null references public.companias(id)      on delete cascade,
  departamento    text not null,
  descripcion     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint centro_costo_homologacion_centro_compania_uk unique (centro_costo_id, compania_id)
);
create index if not exists centro_costo_homologacion_compania_idx
  on public.centro_costo_homologacion (compania_id);

comment on table public.centro_costo_homologacion is
  'Departamento y descripción del centro de costo por compañía (Excel Homologacion_Departamentos_Centros_Costo). No forma parte de la llave Combinada.';
comment on column public.centro_costo_homologacion.departamento is
  'Ej.: 080 — Administración. "No definido" si no se ha homologado.';
comment on column public.centro_costo_homologacion.descripcion is
  'Descripción del centro para esa compañía, en tipo título y sin el código.';

-- Auditoría de la carga inicial: centros que creó (para que el rollback borre solo esos).
create table if not exists public.centros_costos_carga_homologacion (
  centro_costo_id uuid primary key,
  creado_en       timestamptz not null default now()
);
alter table public.centros_costos_carga_homologacion enable row level security;  -- sin políticas: no se expone por la API

-- RLS: las mismas reglas que catalogo_gyp (lectura pública, todo para el usuario con sesión).
-- No las de centros_costos: allá no hay UPDATE ni DELETE y no se podría editar una descripción.
alter table public.centro_costo_homologacion enable row level security;
drop policy if exists "Lectura para todos" on public.centro_costo_homologacion;
create policy "Lectura para todos" on public.centro_costo_homologacion
  for select using (true);
drop policy if exists "Escritura para usuarios con sesion" on public.centro_costo_homologacion;
create policy "Escritura para usuarios con sesion" on public.centro_costo_homologacion
  for all using (auth.uid() is not null) with check (auth.uid() is not null);

notify pgrst, 'reload schema';

commit;
```

#### 2b. Carga inicial: `supabase/paquetes/20261211151421_centro_costo_homologacion/carga_inicial.sql`

- **Qué hace:**
  - carga las 300 filas del Excel de homologación, sin OLO: BEVAL 59, COFERSA 61, FEBECA 47, MUNDIAL DE PARTES 16, PRISMA 94 y SILLACA 23;
  - crea los centros que no existen, con `nombre = código`;
  - pone «No definido» a cada (centro, compañía) del catálogo que no está en el Excel.
- **Cómo cruza:** por **nombre de compañía y código de centro**, nunca por id. El mismo archivo sirve para QA y para productivo.
  - El comentario de su línea 9 dice que los ids son distintos. Hoy coinciden, pero eso no afecta a la carga.
  - El archivo no se editó para que siga siendo idéntico al que se corrió en QA.
- **¿Mueve cifras?** No.
  - Inserta filas en `centros_costos` (34 en QA). Ninguna cuenta las usa.
  - La aserción A5 aborta si cambia el catálogo o algún centro que ya existía.
- **¿Se puede correr dos veces?** **No.**
  - La aserción A0 aborta si la tabla ya tiene filas o si falta la migración.
  - Abortar no deja nada a medias.
- **Estado:** QA aplicado, con 335 homologaciones, 35 «No definido», 34 centros nuevos y el catálogo sin diferencias. Productivo: no aplicado.
- **Cómo se corre:**
  - el archivo **completo**, de 417 líneas, sacado del commit: `git show 45c45db:supabase/paquetes/20261211151421_centro_costo_homologacion/carga_inicial.sql`;
  - SHA-256 `ebb951084c25dedc2cb64f8d64b41ddcdb21fde4ad23a0b4fe332aada45577b1`;
  - ya trae `begin`/`commit`;
  - en productivo los conteos pueden salir distintos a los de QA.
- **Estructura clave**, literal. Se omiten aquí las 300 filas de datos (líneas 27 a 326):

```sql
begin;

-- A0 · se corre una sola vez: si ya hay homologaciones, pisaría lo editado en Configuración.
do $$ begin
  if to_regclass('public.centro_costo_homologacion') is null then
    raise exception 'Falta la migración 20261211151421_centro_costo_homologacion';
  end if;
  if exists (select 1 from public.centro_costo_homologacion) then
    raise exception 'centro_costo_homologacion ya tiene filas: la carga inicial ya se corrió';
  end if;
end $$;

create temp table tmp_hom (compania text, codigo text, departamento text, descripcion text) on commit drop;
insert into tmp_hom (compania, codigo, departamento, descripcion) values
  ('BEVAL', '01.01.001.01', '101 — Inteligencia Comercial', 'Inteligencia Comercial'),
  -- … 300 filas en total (ver el archivo) …
  ('SILLACA', '99.01.090.01', '090 — Compras', 'Compras');

-- A1 · llegaron las 300 filas y cada una cruza con su compañía
do $$ begin
  if (select count(*) from tmp_hom) <> 300 then
    raise exception 'tmp_hom no tiene 300 filas';
  end if;
  if exists (select 1 from tmp_hom h
             left join public.companias c on upper(trim(c.nombre)) = h.compania
             where c.id is null) then
    raise exception 'Hay compañías del Excel que no existen en companias';
  end if;
end $$;

-- foto del catálogo y de los centros antes de cargar
create temp table tmp_cat_antes on commit drop as
  select id, cuenta, centro_costo_id, compania_id from public.catalogo_gyp;
create temp table tmp_cc_antes on commit drop as
  select id, codigo, nombre, pais_id, compania_id from public.centros_costos;

-- A2 · un código que hay que crear no puede venir de dos países (no sabríamos su pais_id)
do $$ begin
  if exists (select h.codigo from tmp_hom h
             join public.companias c on upper(trim(c.nombre)) = h.compania
             where not exists (select 1 from public.centros_costos cc where upper(trim(cc.codigo)) = h.codigo)
             group by h.codigo having count(distinct c.pais_id) > 1) then
    raise exception 'Un código nuevo viene de compañías de países distintos';
  end if;
end $$;

-- 1 · centros que no existen (nombre = código: es lo que usa la llave Combinada y lo que trae el mayor)
with nuevos as (
  insert into public.centros_costos (pais_id, compania_id, codigo, nombre)
  select distinct on (h.codigo) c.pais_id, c.id, h.codigo, h.codigo
  from tmp_hom h join public.companias c on upper(trim(c.nombre)) = h.compania
  where not exists (select 1 from public.centros_costos cc where upper(trim(cc.codigo)) = h.codigo)
  order by h.codigo, c.nombre
  returning id
)
insert into public.centros_costos_carga_homologacion (centro_costo_id) select id from nuevos;

-- A3 · ahora cada fila del Excel tiene al menos un centro con su código
do $$ begin
  if exists (select 1 from tmp_hom h
             where not exists (select 1 from public.centros_costos cc where upper(trim(cc.codigo)) = h.codigo)) then
    raise exception 'Quedaron filas del Excel sin centro de costo';
  end if;
end $$;

-- 2 · homologación del Excel: cada centro con ese código × la compañía de la fila
--     (si un código está repetido en centros_costos, ambos ids reciben la homologación)
insert into public.centro_costo_homologacion (centro_costo_id, compania_id, departamento, descripcion)
select cc.id, c.id, h.departamento, h.descripcion
from tmp_hom h
join public.companias c       on upper(trim(c.nombre)) = h.compania
join public.centros_costos cc on upper(trim(cc.codigo)) = h.codigo;

-- 3 · "No definido" para las cuentas cuyo (centro, compañía) no está en el Excel
insert into public.centro_costo_homologacion (centro_costo_id, compania_id, departamento, descripcion)
select distinct cat.centro_costo_id, cat.compania_id, 'No definido', null
from public.catalogo_gyp cat
where cat.centro_costo_id is not null and cat.compania_id is not null
on conflict (centro_costo_id, compania_id) do nothing;

-- A4 · toda cuenta con centro y compañía tiene homologación
do $$ begin
  if exists (select 1 from public.catalogo_gyp cat
             left join public.centro_costo_homologacion h
               on h.centro_costo_id = cat.centro_costo_id and h.compania_id = cat.compania_id
             where cat.centro_costo_id is not null and cat.compania_id is not null and h.id is null) then
    raise exception 'Quedaron cuentas sin homologación';
  end if;
end $$;

-- A5 · el catálogo NO cambió y los centros que ya existían tampoco (código, nombre, país, compañía)
do $$ begin
  if (select count(*) from tmp_cat_antes) <> (select count(*) from public.catalogo_gyp)
     or exists (select * from tmp_cat_antes
                except select id, cuenta, centro_costo_id, compania_id from public.catalogo_gyp) then
    raise exception 'El catálogo cambió durante la carga';
  end if;
  if exists (select * from tmp_cc_antes
             except select id, codigo, nombre, pais_id, compania_id from public.centros_costos) then
    raise exception 'Un centro de costo existente cambió durante la carga';
  end if;
  if (select count(*) from public.centros_costos)
     <> (select count(*) from tmp_cc_antes) + (select count(*) from public.centros_costos_carga_homologacion) then
    raise exception 'El número de centros no cuadra con los creados por la carga';
  end if;
end $$;

commit;
```

### Edge Functions

**`corrida-programada`: sí cambia.**
- **Por qué:** usa el mismo motor que la pantalla. Lee `proyeccion_parametro` con `select('*')`, toma la venta del SIM y deja escrito en `mensaje` de dónde salió la venta.
- **Archivo a pegar** en Dashboard → Edge Functions → `corrida-programada`:
  - `git show 45c45db:supabase/dashboard/corrida-programada.ts`;
  - SHA-256 `496bfd63a39a600edaacde8a4d075d93cd7eb08c450be5f11c5b64061190affd`;
  - es el mismo archivo que se desplegó en QA como v10. Regenerado con `rolldown`, sale idéntico, así que el bundle está al día;
  - mantén `verify_jwt` y los secretos que ya tiene.
- **Si no se actualiza:** la corrida de las 06:50 sigue con la fórmula vieja, mientras la pantalla nueva calcula con el SIM. Lo publicado no cuadraría con lo que se ve.
- **Si se actualiza con las columnas vacías:** publica la Venta en 0. Ver la **Puerta**.

**No cambian:** `publicar-proyeccion`, `refrescar-proyeccion-fabric`, `cargar-asientos-mayoreo-excel`, `cargar-montos-excel`, `cargar-premisas-mayoreo-excel`, `cargar-presupuesto-excel`, `cargar-presupuesto-mayoreo-excel`, `crear-usuarios-mayoreo`, `fix-gerencial-unique-index`, `fix-unique-index` y `test-excel-download`. Solo `corrida-programada` importa `_shared`.

## Frontend

- **Build desde `45c45db`**, en un clon limpio o con `git checkout 45c45db`. Comando: `npm run build`, que escribe en `out/`. Usa las variables `VITE_SUPABASE_*` de **productivo**.
- **El `out/` que está en `main` está viejo:** se tocó por última vez en `092e8f1` (27-nov). No publiques ese `out/`.
- El frontend nuevo tolera dos cosas:
  - que la tabla de homologación no exista: muestra un aviso ámbar y el catálogo sin departamento;
  - que falten las columnas del SIM: usa la fórmula de siempre.
- **No tolera** las columnas del SIM **vacías**: en ese caso la Venta del Proyectado sale en 0.

## Orden del pase

0. **Comprobaciones previas** (solo lectura, en el SQL Editor de productivo):
   ```sql
   -- a) políticas: si catalogo_gyp no tiene "lectura pública + todo para authenticated", parar y hablarlo
   select tablename, policyname, cmd, roles, qual, with_check
   from pg_policies where schemaname = 'public' and tablename in ('centros_costos', 'catalogo_gyp')
   order by 1, 2;
   -- b) FKs hacia centros_costos (confdeltype 'a' = NO ACTION): el rollback depende de esto
   select conrelid::regclass, confdeltype from pg_constraint where contype='f' and confrelid='public.centros_costos'::regclass;
   -- c) mes de trabajo de la corrida: tiene que ser el mes que escribe el notebook (el de ayer, hoy 2026-12)
   select periodo_trabajo from public.proyeccion_config;
   ```
1. **Migración** `20261204141429_venta_proyectada_sim.sql`, en su transacción. Después, las consultas 1 y 2 de su `verificacion.sql`.
2. **Puerta.** No pegues la función ni publiques el frontend mientras `venta_proyectada_sim` siga en NULL para Beval, Febeca, Sillaca, Cofersa o Mundial en el mes de trabajo (consulta 2).
   - Esas columnas las llena el notebook `Gold_a_Supabase_proyeccion` de Fabric, ya importado.
   - Solo las llena cuando corre con datos nuevos del día. Si se vuelve a correr el mismo día, no escribe.
   - Lo práctico es aplicar el paso 1, esperar la siguiente corrida diaria de Fabric y, cuando la consulta 2 muestre valores, pegar `corrida-programada` (bundle de `45c45db`) y darle Deploy.
   - Si quieres hacerlo todo seguido, avísale a Eric. Él dispara la escritura antes de que sigas, y nadie publica desde la pantalla mientras tanto.
3. **Migración** `20261211151421_centro_costo_homologacion.sql`, en su transacción.
   - **Después**, `carga_inicial.sql` completo, en su propia transacción.
   - Nunca al revés: la carga aborta si falta la migración o si la tabla ya tiene filas.
4. **Verificaciones** (sección siguiente).
5. **Frontend** generado desde `45c45db`, después de la puerta del paso 2.

Las partes de venta del SIM (pasos 1 y 2) y de homologación (paso 3) no dependen una de la otra.

**Después, en Fabric (lo hace el equipo de Eric, no tú):**
- el copy job de `centro_costo_homologacion` a `Bronze.supabase.brz_centro_costo_homologacion`;
- importar Silver y Gold del catálogo (`Departamento`, `Descripcion_CC`);
- el TMDL.

**Mientras no termine:**
- nadie publica la Proyección desde la pantalla nueva;
- nadie edita ni importa la homologación antes de que corra `carga_inicial.sql`;
- nadie vuelve a publicar un mes pasado con la versión nueva: esos meses no tienen venta del SIM y saldrían con la Venta en 0.

## Verificación

**Venta del SIM** (`supabase/paquetes/20261204141429_venta_proyectada_sim/verificacion.sql`):
```sql
-- 1. Las tres columnas existen. Debe devolver 3 filas:
--    venta_proyectada_sim numeric · venta_sim_actualizada timestamp with time zone · venta_sim_corte date
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'proyeccion_parametro'
  and column_name in ('venta_proyectada_sim', 'venta_sim_corte', 'venta_sim_actualizada')
order by column_name;

-- 2. Nada más cambió: las filas del mes siguen iguales. Debe devolver las 6 empresas
--    del periodo con sus días, factor y tasa de antes; las columnas nuevas en NULL
--    hasta que Fabric (o el script de prueba) escriba la venta del SIM.
select periodo, empresa, dias_habiles_mes, dias_transcurridos, factor_correccion, tasa_local, corte,
       venta_proyectada_sim, venta_sim_corte, venta_sim_actualizada
from public.proyeccion_parametro
where periodo = to_char(current_date - 1, 'YYYY-MM')
order by empresa;

-- 3. Después de que Fabric escriba la venta del SIM y se publique: la Ventas del
--    escenario 1 de cada empresa = -venta_proyectada_sim. Debe devolver diferencia ~0
--    (|dif| < 1 USD) en Beval, Febeca, Sillaca, Cofersa y Mundial.
select p.empresa,
       p.venta_proyectada_sim,
       v.venta_publicada,
       round(coalesce(v.venta_publicada, 0) + p.venta_proyectada_sim, 2) as dif
from public.proyeccion_parametro p
left join (
  select "Empresa" as empresa, periodo, sum("Monto_USD") as venta_publicada
  from public.v_proyeccion_final
  where "Proyeccion" = 1
    and "CUENTA_CONTABLE" in ('4.1.1.01.2.001', '4-01-01-01-00', '4-1-35-06-01')
  group by 1, 2
) v on v.empresa = p.empresa and v.periodo = p.periodo
where p.periodo = to_char(current_date - 1, 'YYYY-MM')
  and p.venta_proyectada_sim is not null
order by p.empresa;
```
- **Consulta 2, antes del paso 2:** las 5 empresas tienen `venta_proyectada_sim` con valor. Prisma va en NULL, y es normal.
- **Siguiente corrida de las 06:50:**
  - en `proyeccion_corrida`, el `mensaje` del paso `calculo` debe decir «SIM en Beval, Febeca, Sillaca, Cofersa, Mundial; en 0 (SIM vacío) en ninguna»;
  - si alguna empresa sale «en 0», avisa a Eric.
- **En la app:** la insignia de Proyección GyP dice «Venta: SIM» en verde.

**Homologación** (`supabase/paquetes/20261211151421_centro_costo_homologacion/verificacion.sql`):
```sql
-- 1. Las dos tablas existen. Debe devolver: centro_costo_homologacion | centros_costos_carga_homologacion
select to_regclass('public.centro_costo_homologacion') as homologacion,
       to_regclass('public.centros_costos_carga_homologacion') as auditoria;

-- 2. Políticas de la tabla nueva. Debe devolver 2 filas: "Lectura para todos" (SELECT) y
--    "Escritura para usuarios con sesion" (ALL).
select policyname, cmd, qual, with_check
from pg_policies where schemaname = 'public' and tablename = 'centro_costo_homologacion'
order by 1;

-- 3. (después de carga_inicial.sql) Homologaciones por compañía y cuántas son "No definido".
--    QA 2026-12-11: ver BITACORA-QA.md.
select c.nombre, count(*) as total,
       count(*) filter (where h.departamento = 'No definido') as no_definido
from public.centro_costo_homologacion h join public.companias c on c.id = h.compania_id
group by 1 order by 1;

-- 4. (después de la carga) Centros creados por la carga. QA: 34 códigos distintos.
select count(*) as centros_creados from public.centros_costos_carga_homologacion;

-- 5. (después de la carga) Cuentas del catálogo SIN homologación. Debe devolver 0.
select count(*) as cuentas_sin_homologacion
from public.catalogo_gyp cat
left join public.centro_costo_homologacion h
  on h.centro_costo_id = cat.centro_costo_id and h.compania_id = cat.compania_id
where cat.centro_costo_id is not null and cat.compania_id is not null and h.id is null;

-- 6. Muestra: 10 cuentas con su departamento y descripción.
select cat.cuenta, c.nombre as compania, cc.codigo, h.departamento, h.descripcion
from public.catalogo_gyp cat
join public.companias c       on c.id = cat.compania_id
join public.centros_costos cc on cc.id = cat.centro_costo_id
join public.centro_costo_homologacion h
  on h.centro_costo_id = cat.centro_costo_id and h.compania_id = cat.compania_id
where h.departamento <> 'No definido'
order by random() limit 10;
```
- **Referencia de QA:** 335 homologaciones (35 «No definido»), 34 centros creados y 0 cuentas sin homologación.
- En productivo los números pueden ser otros. Repórtalos tal cual salgan.
- **En la app:**
  - el Catálogo muestra Departamento y Descripción CC;
  - Configuración → Ubicación → Homologación lista las filas.

## Rollback

**Venta del SIM**
- Corre `supabase/paquetes/20261204141429_venta_proyectada_sim/rollback.sql`.
- La función y el frontend nuevos pueden quedarse: sin las columnas, usan la fórmula de siempre.
- **Se pierde** la venta del SIM guardada.

```sql
-- Rollback de 20261204141429_venta_proyectada_sim
-- Quita las tres columnas. El aplicativo y la corrida siguen funcionando: leen
-- proyeccion_parametro con select('*') y, sin las columnas, vuelven a la formula
-- de venta del aplicativo. Se pierde el dato de la venta del SIM guardado.
begin;

alter table public.proyeccion_parametro
  drop column if exists venta_proyectada_sim,
  drop column if exists venta_sim_corte,
  drop column if exists venta_sim_actualizada;

notify pgrst, 'reload schema';

commit;
```

**`corrida-programada`:** pega el bundle anterior, `git show 1f1eb5d:supabase/dashboard/corrida-programada.ts`.

**Homologación** (migración y carga juntas)
- Corre `supabase/paquetes/20261211151421_centro_costo_homologacion/rollback.sql`.
- Se probó en QA: dejó la base idéntica a la de antes de la migración.
- **Se pierde todo lo editado en la pestaña Homologación** después del pase.
- Si alguno de los centros creados por la carga ya se usó en una cuenta, la FK lo impide y el rollback entero se deshace. Primero hay que reasignar esas cuentas.

```sql
-- Rollback de 20261211151421_centro_costo_homologacion (migración + carga inicial juntas)
-- Borra la tabla de homologación y SOLO los centros que creó la carga inicial.
-- Si alguno de esos centros ya se usó en una cuenta, la FK lo impide y TODO el rollback
-- aborta (no queda a medias): primero hay que reasignar esas cuentas.
begin;

drop table if exists public.centro_costo_homologacion;

do $$ begin
  if to_regclass('public.centros_costos_carga_homologacion') is not null then
    delete from public.centros_costos
    where id in (select centro_costo_id from public.centros_costos_carga_homologacion);
  end if;
end $$;

drop table if exists public.centros_costos_carga_homologacion;

notify pgrst, 'reload schema';

commit;
```

**Frontend:** vuelve a publicar el build anterior, el de `1f1eb5d`.

## Qué NO entra

Despliega **desde el commit `45c45db`**, nunca desde una carpeta de trabajo.

**La carpeta `gyp_mayoreo_QA`** está en el `main` viejo (`1f1eb5d`) y tiene cambios sin commit que no entran. Su estado en QA y en productivo **no está comprobado**.
- Copias viejas del trabajo de la venta del SIM. Lo bueno es lo que está en `45c45db`.
- Migración `20261202145932_catalogo_llave_unica.sql`: índice único en `catalogo_gyp` por cuenta + centro + compañía, con su paquete.
- Migración `20261202152247_solicitud_actualizacion_reporte.sql`: el botón «Actualizar reporte». Van con ella:
  - las Edge Functions `disparar-actualizacion` y `estado-actualizacion`;
  - `_shared/fabricJobs.ts`;
  - `BotonActualizarReporte.tsx` y `src/lib/actualizarReporte*`.
- `src/pages/catalogo/validarCombinadas*`, `CLAUDE.md` y `PARA-JEAN-pase-a-productivo-reglas-condicionales.md` (la nota del pase anterior).

**Fuera de alcance, ya conocido:**
- En QA, `public.proyeccion_disparar_corrida()` tiene fija la URL de productivo. Hoy no se usa.
- En QA, `centros_costos` solo tiene políticas de `SELECT` e `INSERT`: editar o borrar un centro desde Configuración no hace nada. En productivo no está comprobado.
- `centros_costos` tiene la empresa y el país mal asignados en muchos centros, y dos códigos repetidos. Se limpia en otra tarea.
- `AuthContext` da permiso de edición a todos los usuarios («sin restricción de roles»).

## Pendientes y contradicciones abiertas

Ya se corrigieron en este mismo commit:
- `APLICAR-EN-PRODUCTIVO.md`: las dos migraciones de este pase, la puerta y la migración del 24-nov;
- la puerta en `LEEME-YAM.md`;
- la ruta de la pantalla en `LEEME-JEAN.md`;
- el estado y la base del documento de diseño.

Ya probado: el frontend de homologación contra QA, el 11-dic de 19:19 a 19:22 UTC (sección 11 de su `BITACORA-QA.md`). Se revirtió con 0 diferencias.

Siguen abiertas:
1. **Productivo no tiene etiqueta.** No existe ninguna `prod-*`, tampoco `prod-2026-11-27`. Falta confirmar que productivo esté en `1f1eb5d`, incluidas `regla_condicional` y `catalogo_conversion`. Esta última tampoco figura en `APLICAR-EN-PRODUCTIVO.md`.
2. **Un comentario en `src/pages/proyeccion-gyp/page.tsx:1020`** dice «el proyectado ya usó nuestra fórmula donde faltó», pero el código pone la venta en 0. Solo afecta al comentario, no a lo que se calcula.
3. **El comentario de la línea 9 de `carga_inicial.sql`** dice que los ids son distintos. Hoy coinciden, y no afecta porque la carga cruza por nombre y código.
4. **`LEEME-YAM.md` lleva el nombre de Yam** porque lo impone el revisor de paquetes. Su paso 5, importar el notebook en Fabric, ya está hecho.
5. **El `out/` de `main`** no se regenera en el repo. El build se hace desde `45c45db`.
6. **El documento de diseño** (`2026-12-venta-sim-y-homologacion-cc.md`) conserva su SQL de diseño, que no es el que se corre. El SQL bueno es el de los paquetes.

## Al terminar

Avísale a Eric. Se etiqueta como `prod-AAAA-MM-DD` el commit desplegado y esta nota pasa a «aplicado».
