-- =====================================================================
-- MATCH (paso 33.1)
-- Respuestas del usuario en Match, en la tabla usuarios_peliculas:
--   gusto:   1 = me gusta, 0 = no me gusta (primera ronda, "Tus gustos")
--   interes: 1 = me apetece, 0 = paso     (rondas de Match)
--   null = no ha dicho nada
-- =====================================================================

ALTER TABLE usuarios_peliculas
  ADD COLUMN interes TINYINT NULL CHECK (interes IN (0, 1)),
  ADD COLUMN gusto   TINYINT NULL CHECK (gusto IN (0, 1));