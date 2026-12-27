-- Crimson Arena: Solo non-cash reward points RPC update
-- Only CREATE OR REPLACE FUNCTION statements (no CREATE TABLE / DROP TABLE).
-- Permissions strictly restricted to service_role.

CREATE OR REPLACE FUNCTION public.calc_solo_rank_prizes(
  p_collection NUMERIC,
  p_player_count INTEGER
)
RETURNS TABLE (
  rank_pos INTEGER,
  weight INTEGER,
  prize_amt NUMERIC
)
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_shares CONSTANT INTEGER[] := ARRAY[200, 100, 50, 7, 7, 7, 7, 7, 7, 7];
  v_base CONSTANT NUMERIC := 600;
  v_used_count INTEGER;
  v_i INTEGER;
BEGIN
  v_used_count := LEAST(10, GREATEST(COALESCE(p_player_count, 0), 0));

  IF v_used_count <= 0 OR COALESCE(p_collection, 0) <= 0 THEN
    RETURN;
  END IF;

  FOR v_i IN 1..v_used_count LOOP
    rank_pos := v_i;
    weight := v_shares[v_i];
    prize_amt := FLOOR((p_collection * v_shares[v_i]) / v_base);
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.calc_solo_rank_prizes(NUMERIC, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calc_solo_rank_prizes(NUMERIC, INTEGER)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_solo_rank_points(
  p_total_points NUMERIC,
  p_player_count INTEGER,
  p_rank INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_shares CONSTANT INTEGER[] := ARRAY[200, 100, 50, 7, 7, 7, 7, 7, 7, 7];
  v_base CONSTANT NUMERIC := 600;
  v_used_count INTEGER;
  v_total NUMERIC;
BEGIN
  IF p_rank IS NULL OR p_rank < 1 OR p_rank > 10 THEN
    RETURN 0;
  END IF;

  v_used_count := LEAST(10, GREATEST(COALESCE(p_player_count, 0), 0));
  v_total := GREATEST(0, COALESCE(p_total_points, 0));

  IF p_rank > v_used_count OR v_total <= 0 THEN
    RETURN 0;
  END IF;

  RETURN FLOOR((v_total * v_shares[p_rank]) / v_base)::INTEGER;
END;
$$;

REVOKE ALL ON FUNCTION public.get_solo_rank_points(NUMERIC, INTEGER, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_solo_rank_points(NUMERIC, INTEGER, INTEGER)
  TO service_role;

CREATE OR REPLACE FUNCTION public.calc_solo_reward_points(
  p_total_points NUMERIC,
  p_player_count INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_shares CONSTANT INTEGER[] := ARRAY[200, 100, 50, 7, 7, 7, 7, 7, 7, 7];
  v_base CONSTANT NUMERIC := 600;
  v_used_count INTEGER;
  v_total NUMERIC;
  v_ranks JSONB := '[]'::JSONB;
  v_sum_points NUMERIC := 0;
  v_points NUMERIC;
  v_rank INTEGER;
BEGIN
  v_used_count := LEAST(10, GREATEST(COALESCE(p_player_count, 0), 0));
  v_total := GREATEST(0, COALESCE(p_total_points, 0));

  IF v_used_count <= 0 OR v_total <= 0 THEN
    RETURN jsonb_build_object(
      'playerCount', GREATEST(0, COALESCE(p_player_count, 0)),
      'usedCount', v_used_count,
      'shareBase', v_base,
      'totalPoints', v_total,
      'rewards', '[]'::JSONB,
      'sumPoints', 0,
      'remaining', v_total
    );
  END IF;

  FOR v_rank IN 1..v_used_count LOOP
    v_points := FLOOR((v_total * v_shares[v_rank]) / v_base);
    v_sum_points := v_sum_points + v_points;
    v_ranks := v_ranks || jsonb_build_array(
      jsonb_build_object(
        'rank', v_rank,
        'share', v_shares[v_rank],
        'points', v_points
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'playerCount', GREATEST(0, COALESCE(p_player_count, 0)),
    'usedCount', v_used_count,
    'shareBase', v_base,
    'totalPoints', v_total,
    'rewards', v_ranks,
    'sumPoints', v_sum_points,
    'remaining', v_total - v_sum_points
  );
END;
$$;

REVOKE ALL ON FUNCTION public.calc_solo_reward_points(NUMERIC, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calc_solo_reward_points(NUMERIC, INTEGER)
  TO service_role;
