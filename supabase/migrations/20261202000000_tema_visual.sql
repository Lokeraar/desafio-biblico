-- El tema visual comparte el registro del lema y la portada.
alter table public.branding
  add column if not exists tema_visual text not null default 'original'
  check (tema_visual in ('original', 'noche', 'bosque', 'terracota', 'portada'));

-- Calcular al escribir, no en cada sondeo. Se identifican los bytes, no su
-- representación en base64 ni la fecha compartida con el lema y el tema.
alter table public.branding
  add column if not exists portada_revision text generated always as
    (encode(sha256(decode(portada, 'base64')), 'hex')) stored;

create or replace function public.branding_get_tema_visual()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'tema_visual',      b.tema_visual,
           'portada_revision', b.portada_revision
         )
    from public.branding b
   where b.id = true;
$$;

grant execute on function public.branding_get_tema_visual() to anon, authenticated;

create or replace function public.branding_get()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'lema',             b.lema,
           'portada',          b.portada,
           'portada_bytes',    b.portada_bytes,
           'tema_visual',      b.tema_visual,
           'portada_revision', b.portada_revision
         )
    from public.branding b
   where b.id = true;
$$;

create or replace function public.branding_set_tema_visual(p_key text, p_modo text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tema_visual text;
begin
  perform public.assert_master_key(p_key);

  if p_modo is null or p_modo not in ('original', 'noche', 'bosque', 'terracota', 'portada') then
    raise exception 'tema_visual_invalido' using errcode = 'P0001';
  end if;

  update public.branding as b
     set tema_visual = p_modo,
         updated_at = clock_timestamp()
   where b.id = true
   returning b.tema_visual into strict v_tema_visual;

  return jsonb_build_object('ok', true, 'tema_visual', v_tema_visual);
end;
$$;

grant execute on function public.branding_set_tema_visual(text, text) to anon, authenticated;
