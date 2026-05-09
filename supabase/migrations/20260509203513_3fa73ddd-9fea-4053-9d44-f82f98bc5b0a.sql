DO $merge$
DECLARE
  r RECORD;
  v_match_count INT;
  v_match_ids UUID[];
  v_match_id UUID;
  v_subtipo TEXT;
BEGIN
  FOR r IN SELECT * FROM public.fin_pdf_424_staging ORDER BY seq LOOP
    SELECT array_agg(id), count(*) INTO v_match_ids, v_match_count
    FROM public.fin_lancamentos
    WHERE origem = 'advbox'
      AND tipo = r.tipo
      AND data_vencimento = r.data_vencimento
      AND valor = r.valor
      AND similarity(
        lower(unaccent(coalesce(descricao,''))),
        lower(unaccent(r.descricao))
      ) >= 0.4;

    IF v_match_count = 1 THEN
      v_match_id := v_match_ids[1];
      v_subtipo := public.fin_inferir_subtipo(r.tipo, r.categoria, r.descricao);

      UPDATE public.fin_lancamentos f SET
        subtipo_receita = CASE WHEN r.tipo='receita' AND f.subtipo_receita IS NULL THEN v_subtipo ELSE f.subtipo_receita END,
        subtipo_despesa = CASE WHEN r.tipo='despesa' AND f.subtipo_despesa IS NULL THEN v_subtipo ELSE f.subtipo_despesa END,
        sigilo = CASE WHEN r.sigilo THEN true ELSE COALESCE(f.sigilo,false) END,
        categoria = CASE WHEN (f.categoria IS NULL OR lower(f.categoria) IN ('outros','outro','')) AND r.categoria IS NOT NULL THEN r.categoria ELSE f.categoria END,
        forma_pagamento = COALESCE(f.forma_pagamento, r.forma_pagamento),
        updated_at = now()
      WHERE f.id = v_match_id;

      INSERT INTO public.fin_import_audit_2026_04 (pdf_seq,pdf_data,pdf_tipo,pdf_valor,pdf_descricao,advbox_lancamento_id,acao,detalhes)
      VALUES (r.seq,r.data_vencimento,r.tipo,r.valor,r.descricao,v_match_id,'enriqueceu',
        jsonb_build_object('subtipo_aplicado',v_subtipo,'sigilo_pdf',r.sigilo,'categoria_pdf',r.categoria));

    ELSIF v_match_count = 0 OR v_match_count IS NULL THEN
      WITH ins AS (
        INSERT INTO public.fin_lancamentos
          (data_vencimento,data_pagamento,tipo,categoria,descricao,valor,forma_pagamento,status,origem,competencia,sigilo,subtipo_receita,subtipo_despesa)
        VALUES
          (r.data_vencimento,r.data_pagamento,r.tipo,r.categoria,r.descricao,r.valor,r.forma_pagamento,r.status,'import_planilha_2026_04_completo',r.competencia,r.sigilo,
           CASE WHEN r.tipo='receita' THEN public.fin_inferir_subtipo('receita',r.categoria,r.descricao) ELSE NULL END,
           CASE WHEN r.tipo='despesa' THEN public.fin_inferir_subtipo('despesa',r.categoria,r.descricao) ELSE NULL END)
        RETURNING id
      )
      INSERT INTO public.fin_import_audit_2026_04 (pdf_seq,pdf_data,pdf_tipo,pdf_valor,pdf_descricao,advbox_lancamento_id,acao,detalhes)
      SELECT r.seq,r.data_vencimento,r.tipo,r.valor,r.descricao,id,'inseriu',
        jsonb_build_object('origem','import_planilha_2026_04_completo') FROM ins;

    ELSE
      INSERT INTO public.fin_import_audit_2026_04 (pdf_seq,pdf_data,pdf_tipo,pdf_valor,pdf_descricao,advbox_lancamento_id,acao,detalhes)
      VALUES (r.seq,r.data_vencimento,r.tipo,r.valor,r.descricao,NULL,'ignorou',
        jsonb_build_object('match_count',v_match_count,'candidate_ids',to_jsonb(v_match_ids)));
    END IF;
  END LOOP;
END
$merge$;

DROP TABLE public.fin_pdf_424_staging;