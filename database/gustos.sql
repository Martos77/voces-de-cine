-- =====================================================================
-- TUS GUSTOS (entrega final)
-- Tras las pruebas con usuarios, la ronda "Tus gustos" pasa a ser un
-- cuestionario: géneros que gustan y que no, películas favoritas y
-- actores o actrices favoritos (y después una ronda corta de 5 tarjetas).
-- Las películas favoritas se guardan en usuarios_peliculas (favorita);
-- para lo demás hacen falta estas dos tablas.
-- =====================================================================

-- Géneros que le gustan (gusta = 1) o que no le gustan (gusta = 0)
CREATE TABLE IF NOT EXISTS usuarios_generos (
  usuario_id INT NOT NULL,
  genero_id  INT NOT NULL,
  gusta      TINYINT NOT NULL CHECK (gusta IN (0, 1)),
  PRIMARY KEY (usuario_id, genero_id),             -- un género, una sola respuesta
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  FOREIGN KEY (genero_id)  REFERENCES generos(id)  ON DELETE CASCADE
);

-- Actores y actrices originales favoritos
CREATE TABLE IF NOT EXISTS usuarios_actores (
  usuario_id        INT NOT NULL,
  actor_original_id INT NOT NULL,
  PRIMARY KEY (usuario_id, actor_original_id),
  FOREIGN KEY (usuario_id)        REFERENCES usuarios(id)           ON DELETE CASCADE,
  FOREIGN KEY (actor_original_id) REFERENCES actores_originales(id) ON DELETE CASCADE
);
