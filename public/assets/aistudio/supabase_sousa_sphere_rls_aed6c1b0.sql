-- ============================================================================
-- SOUSA SPHERE — BLINDAGEM TIER-1 V3 (PostgreSQL / Supabase)
-- Padrão: OWASP ASVS L3 | Zero-Trust | LGPD Audit Trail | Keyset Pagination
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. TABELA DE PERFIS PÚBLICOS
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL CHECK (username ~ '^[a-zA-Z0-9_]{3,30}$'),
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 60),
  avatar_url TEXT CHECK (avatar_url IS NULL OR avatar_url ~ '^https://([a-z0-9.-]+\.r2\.dev|cdn\.sousasphere\.com)/[a-zA-Z0-9/_-]+\.webp$'),
  account_type TEXT NOT NULL DEFAULT 'personal' CHECK (account_type IN ('personal', 'commercial')),
  followers_count INTEGER NOT NULL DEFAULT 0 CHECK (followers_count >= 0),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. TABELA DE DADOS PRIVADOS (LGPD + TRAVA ETÁRIA 13 A 120 ANOS NA RAIZ)
CREATE TABLE IF NOT EXISTS public.user_private_data (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  birth_date DATE NOT NULL CHECK (
    birth_date <= (CURRENT_DATE - INTERVAL '13 years')
    AND birth_date >= (CURRENT_DATE - INTERVAL '120 years')
  ),
  recovery_email TEXT NOT NULL CHECK (position('@' in recovery_email) > 1 AND char_length(trim(recovery_email)) BETWEEN 5 AND 254),
  accepted_lgpd_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. TABELA DE POSTS (IDEMPOTÊNCIA + ETIQUETA IA + MÍDIA R2 <= 150 KB)
CREATE TABLE IF NOT EXISTS public.posts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  idempotency_key UUID NOT NULL,
  content TEXT NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 5000),
  media_url TEXT CHECK (media_url IS NULL OR media_url ~ '^https://([a-z0-9.-]+\.r2\.dev|cdn\.sousasphere\.com)/[a-zA-Z0-9/_-]+\.webp$'),
  media_size_bytes INTEGER CHECK (media_size_bytes IS NULL OR (media_size_bytes > 0 AND media_size_bytes <= 153600)),
  is_ai_generated BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_posts_author_idempotency UNIQUE (author_id, idempotency_key)
);

-- 4. TABELAS DO DNA 10 PLATAFORMAS (COMUNIDADES, COMENTÁRIOS URL, SEGUIDORES)
CREATE TABLE IF NOT EXISTS public.communities (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9-]{3,50}$'),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 80),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.url_comments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_url TEXT NOT NULL CHECK (target_url ~ '^https://'),
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.follows (
  follower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

-- 5. AUDITORIA APPEND-ONLY (LGPD)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id UUID,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_posts_keyset ON public.posts (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author_rate ON public.posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_url_comments_url ON public.url_comments (target_url, created_at DESC);

-- 6. TRIGGER DE CRIAÇÃO AUTOMÁTICA DE PERFIL NO AUTH SIGNUP
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, display_name, is_verified)
  VALUES (
    NEW.id,
    'user_' || substr(replace(NEW.id::text, '-', ''), 1, 12),
    COALESCE(NEW.raw_user_meta_data->>'display_name', 'Membro SOUSA'),
    FALSE
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();

-- 7. BLOQUEIO DE ESCALADA DE PRIVILÉGIO & CONVERSÃO COMERCIAL 5K
CREATE OR REPLACE FUNCTION public.prevent_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF v_role <> 'service_role' THEN
      NEW.is_verified := FALSE;
      NEW.followers_count := 0;
      NEW.account_type := 'personal';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.is_verified IS DISTINCT FROM OLD.is_verified AND v_role <> 'service_role' THEN
    INSERT INTO public.audit_logs(actor_id, action, target_table, metadata)
    VALUES (auth.uid(), 'BLOCKED_PRIVILEGE_ESCALATION', 'profiles', jsonb_build_object('attempted_verified', NEW.is_verified));
    RAISE EXCEPTION 'Operação não autorizada: apenas governança SOUSA altera is_verified.';
  END IF;
  IF NEW.followers_count IS DISTINCT FROM OLD.followers_count AND v_role <> 'service_role' THEN
    INSERT INTO public.audit_logs(actor_id, action, target_table, metadata)
    VALUES (auth.uid(), 'BLOCKED_FOLLOWERS_TAMPERING', 'profiles', jsonb_build_object('attempted_followers', NEW.followers_count));
    RAISE EXCEPTION 'Operação não autorizada: contagem de seguidores é gerenciada pelo sistema.';
  END IF;
  IF NEW.account_type = 'commercial' AND OLD.account_type = 'personal' AND OLD.followers_count < 5000 THEN
    RAISE EXCEPTION 'Conversão comercial gratuita requer mínimo de 5.000 seguidores orgânicos.';
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_privilege_escalation
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_privilege_escalation();

-- 8. RATE LIMIT ATÔMICO COM ADVISORY LOCK
CREATE OR REPLACE FUNCTION public.enforce_atomic_post_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('post_rate_' || NEW.author_id::text));
  IF EXISTS (
    SELECT 1 FROM public.posts WHERE author_id = NEW.author_id AND created_at > NOW() - INTERVAL '10 seconds'
  ) THEN
    RAISE EXCEPTION 'Rate limit excedido: aguarde 10 segundos entre publicações.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_posts_rate_limit ON public.posts;
CREATE TRIGGER trg_posts_rate_limit
  BEFORE INSERT ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_atomic_post_rate_limit();

-- 9. RPC KEYSET PAGINATION (NULL-SAFE)
CREATE OR REPLACE FUNCTION public.get_feed_keyset(
  p_cursor_time TIMESTAMPTZ DEFAULT NULL,
  p_cursor_id BIGINT DEFAULT NULL,
  p_limit INTEGER DEFAULT 20
)
RETURNS TABLE (
  id BIGINT, content TEXT, media_url TEXT, is_ai_generated BOOLEAN, created_at TIMESTAMPTZ,
  username TEXT, display_name TEXT, avatar_url TEXT, is_verified BOOLEAN
) AS $$
BEGIN
  p_limit := LEAST(GREATEST(p_limit, 1), 50);
  RETURN QUERY
  SELECT p.id, p.content, p.media_url, p.is_ai_generated, p.created_at,
         pr.username, pr.display_name, pr.avatar_url, pr.is_verified
  FROM public.posts p
  INNER JOIN public.profiles pr ON pr.id = p.author_id
  WHERE (p_cursor_time IS NULL OR p_cursor_id IS NULL OR (p.created_at, p.id) < (p_cursor_time, p_cursor_id))
  ORDER BY p.created_at DESC, p.id DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE SECURITY INVOKER;

-- 10. RLS RIGOROSO EM TODAS AS TABELAS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_private_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.url_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Perfis públicos visíveis" ON public.profiles FOR SELECT USING (TRUE);
CREATE POLICY "Usuário cria próprio perfil" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Usuário edita próprio perfil" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "LGPD leitura titular" ON public.user_private_data FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "LGPD inserção titular" ON public.user_private_data FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "LGPD atualização titular" ON public.user_private_data FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Posts públicos visíveis" ON public.posts FOR SELECT USING (TRUE);
CREATE POLICY "Autor cria próprio post" ON public.posts FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY "Autor apaga próprio post" ON public.posts FOR DELETE USING (auth.uid() = author_id);

CREATE POLICY "Comunidades visíveis" ON public.communities FOR SELECT USING (TRUE);
CREATE POLICY "Membro cria comunidade" ON public.communities FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Comentários URL visíveis" ON public.url_comments FOR SELECT USING (TRUE);
CREATE POLICY "Membro comenta URL" ON public.url_comments FOR INSERT WITH CHECK (auth.uid() = author_id);

CREATE POLICY "Follows visíveis" ON public.follows FOR SELECT USING (TRUE);
CREATE POLICY "Membro segue" ON public.follows FOR INSERT WITH CHECK (auth.uid() = follower_id);
CREATE POLICY "Membro deixa de seguir" ON public.follows FOR DELETE USING (auth.uid() = follower_id);

CREATE POLICY "Audit logs bloqueados cliente" ON public.audit_logs FOR SELECT USING (FALSE);
