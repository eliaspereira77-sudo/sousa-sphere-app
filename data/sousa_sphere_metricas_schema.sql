-- SOUSA SPHERE (sousasphere.com) — Schema Modular de Métricas do Anunciante (SSOT <= 350 linhas)
-- Conformidade estrita: LGPD (Lei 13.709/2018) + ECA Digital (Lei 15.211/2025)
-- Proibição absoluta de segmentação ou exibição de métricas de menores de 18 anos.

CREATE TABLE IF NOT EXISTS anuncios (
  id TEXT PRIMARY KEY,
  anunciante_uid TEXT NOT NULL,
  titulo VARCHAR(120) NOT NULL,
  nome_estabelecimento VARCHAR(100) DEFAULT '',
  categoria VARCHAR(80) NOT NULL DEFAULT 'Oferta Aberta',
  tipo_anuncio VARCHAR(24) NOT NULL DEFAULT 'GRATUITO'
    CHECK (tipo_anuncio IN ('GRATUITO', 'IMPULSIONADO_PIX')),
  status VARCHAR(24) NOT NULL DEFAULT 'ativo'
    CHECK (status IN ('rascunho', 'ativo', 'pausado', 'bloqueado_guardian', 'expirado')),
  selo_patrocinado BOOLEAN NOT NULL DEFAULT FALSE,
  validade_impulsionamento_ate TIMESTAMPTZ NULL,
  gateway_pagamento VARCHAR(32) NOT NULL DEFAULT 'Mercado Pago',
  cidade VARCHAR(90) NOT NULL DEFAULT 'Itinga do Pará',
  uf CHAR(2) NOT NULL DEFAULT 'PA',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS anuncios_eventos (
  id BIGSERIAL PRIMARY KEY,
  anuncio_id TEXT NOT NULL REFERENCES anuncios(id) ON DELETE CASCADE,
  tipo_evento VARCHAR(16) NOT NULL
    CHECK (tipo_evento IN ('IMPRESSAO', 'CLIQUE', 'LEAD_CHAT')),
  -- Trava rígida LGPD + ECA Digital (Lei 15.211/2025): somente faixas etárias adultas (18+)
  faixa_etaria VARCHAR(8) NOT NULL
    CHECK (faixa_etaria IN ('18-24', '25-34', '35-44', '45-54', '55-64', '65+')),
  sexo VARCHAR(20) NOT NULL DEFAULT 'Não informado'
    CHECK (sexo IN ('Feminino', 'Masculino', 'Não informado')),
  cidade VARCHAR(90) NOT NULL DEFAULT 'Itinga do Pará',
  uf CHAR(2) NOT NULL DEFAULT 'PA',
  hora_local SMALLINT NOT NULL CHECK (hora_local >= 0 AND hora_local <= 23),
  anonimizado BOOLEAN NOT NULL DEFAULT TRUE CHECK (anonimizado = TRUE),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_anuncios_anunciante ON anuncios (anunciante_uid);
CREATE INDEX IF NOT EXISTS idx_anuncios_eventos_anuncio_tipo ON anuncios_eventos (anuncio_id, tipo_evento);
CREATE INDEX IF NOT EXISTS idx_anuncios_eventos_cidade_uf ON anuncios_eventos (anuncio_id, cidade, uf);
CREATE INDEX IF NOT EXISTS idx_anuncios_eventos_hora ON anuncios_eventos (anuncio_id, hora_local);

-- View agregada e anonimizada: Impressões, Cliques, Conversas Iniciadas (LEAD_CHAT) e CTR
CREATE OR REPLACE VIEW vw_resumo_anunciante AS
SELECT
  a.id AS anuncio_id,
  a.anunciante_uid,
  a.titulo,
  a.tipo_anuncio,
  a.selo_patrocinado,
  a.validade_impulsionamento_ate,
  COUNT(*) FILTER (WHERE e.tipo_evento = 'IMPRESSAO') AS impressoes,
  COUNT(*) FILTER (WHERE e.tipo_evento = 'CLIQUE') AS cliques,
  COUNT(*) FILTER (WHERE e.tipo_evento = 'LEAD_CHAT') AS conversas_iniciadas,
  CASE
    WHEN COUNT(*) FILTER (WHERE e.tipo_evento = 'IMPRESSAO') = 0 THEN 0.00
    ELSE ROUND(
      (COUNT(*) FILTER (WHERE e.tipo_evento = 'CLIQUE')::NUMERIC * 100.0) /
      NULLIF(COUNT(*) FILTER (WHERE e.tipo_evento = 'IMPRESSAO'), 0),
      2
    )
  END AS ctr_percentual
FROM anuncios a
LEFT JOIN anuncios_eventos e
  ON e.anuncio_id = a.id
  AND e.faixa_etaria IN ('18-24', '25-34', '35-44', '45-54', '55-64', '65+')
  AND e.anonimizado = TRUE
GROUP BY a.id, a.anunciante_uid, a.titulo, a.tipo_anuncio, a.selo_patrocinado, a.validade_impulsionamento_ate;

-- View de distribuição demográfica estritamente adulta (18+) e anonimizada
CREATE OR REPLACE VIEW vw_anunciante_audiencia_adulta AS
SELECT
  e.anuncio_id,
  e.faixa_etaria,
  e.sexo,
  e.cidade,
  e.uf,
  e.hora_local,
  COUNT(*) FILTER (WHERE e.tipo_evento = 'IMPRESSAO') AS impressoes,
  COUNT(*) FILTER (WHERE e.tipo_evento = 'CLIQUE') AS cliques,
  COUNT(*) FILTER (WHERE e.tipo_evento = 'LEAD_CHAT') AS leads_chat
FROM anuncios_eventos e
WHERE e.faixa_etaria IN ('18-24', '25-34', '35-44', '45-54', '55-64', '65+')
  AND e.anonimizado = TRUE
GROUP BY e.anuncio_id, e.faixa_etaria, e.sexo, e.cidade, e.uf, e.hora_local;

-- Blindagem RLS (Row Level Security) — apenas proprietário autenticado gerencia seus anúncios
ALTER TABLE anuncios ENABLE ROW LEVEL SECURITY;
ALTER TABLE anuncios_eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS anuncios_owner_select ON anuncios;
CREATE POLICY anuncios_owner_select ON anuncios
  FOR SELECT USING (status = 'ativo' OR anunciante_uid = current_setting('app.current_uid', true));

DROP POLICY IF EXISTS anuncios_owner_insert ON anuncios;
CREATE POLICY anuncios_owner_insert ON anuncios
  FOR INSERT WITH CHECK (anunciante_uid = current_setting('app.current_uid', true));

DROP POLICY IF EXISTS anuncios_owner_update ON anuncios;
CREATE POLICY anuncios_owner_update ON anuncios
  FOR UPDATE USING (anunciante_uid = current_setting('app.current_uid', true))
  WITH CHECK (anunciante_uid = current_setting('app.current_uid', true));

DROP POLICY IF EXISTS anuncios_eventos_insert_guard ON anuncios_eventos;
CREATE POLICY anuncios_eventos_insert_guard ON anuncios_eventos
  FOR INSERT WITH CHECK (
    anonimizado = TRUE
    AND faixa_etaria IN ('18-24', '25-34', '35-44', '45-54', '55-64', '65+')
  );
