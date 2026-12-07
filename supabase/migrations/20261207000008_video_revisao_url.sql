-- Vídeo para revisão: o agente sobe o vídeo final no YouTube como Não listado e grava o link em video_revisao_url.
-- Sem esse link, nenhum vídeo entra em Revisão humana (etapa 8). Aplicado como patch nas funções existentes.
do $mig$
declare d text;
begin
  select pg_get_functiondef('public.abacaxi_upsert_video(text,jsonb)'::regprocedure) into d;
  d := replace(d, $a$'responsavel','numero']$a$, $a$'responsavel','numero','video_revisao_url']$a$);
  d := replace(d, $a$if k = 'thumb_url' and$a$, $a$if k in ('thumb_url','video_revisao_url') and$a$);
  d := replace(d, $a$raise exception 'thumb_url precisa ser https'$a$, $a$raise exception '% precisa ser https', k$a$);
  execute d;
  select pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'::regprocedure) into d;
  d := replace(d, $a$  if v_para = 9 then$a$, $a$  if v_para = 8 and v_de < 8 and coalesce(v_ep->>'video_revisao_url','') = '' then
    raise exception 'sem vídeo para revisar: suba o vídeo final no YouTube como Não listado e grave o link em video_revisao_url (abacaxy_add_video) antes de mandar para Revisão humana';
  end if;
  if v_para = 9 then$a$);
  execute d;
end $mig$;
