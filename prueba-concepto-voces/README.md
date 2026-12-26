# Prueba de concepto: similitud entre voces de doblaje

Experimento aparte de la web (la aplicación no lo usa). Comprueba si un modelo
de reconocimiento de hablante es capaz de **reconocer a un mismo actor de
doblaje en personajes distintos**, como primer paso hacia una función futura de
Voces de Cine: descubrir películas por **voces parecidas**, y no solo por la misma voz.

## Qué hace

1. Lee los fragmentos de audio de la web (`public/audio`) a partir de
   `data/audios.csv`, y averigua quién dobla cada uno con `data/doblajes.csv`.
2. Convierte cada fragmento en una **huella de voz** (un vector de 256 números)
   con [Resemblyzer](https://github.com/resemble-ai/Resemblyzer), un modelo
   preentrenado de verificación de hablante (GE2E).
3. Compara todas las huellas entre sí con la **similitud del coseno** (de 0 a 1:
   cuanto más alta, más parecidas son las voces).
4. Genera en `resultados/`:
   - `resultados.md`: tablas y cifras.
   - `matriz_similitud.csv`: la matriz completa entre las voces en castellano.
   - `figura_matriz_similitud.png` y `figura_distribucion.png`: las figuras.

## Cómo ejecutarlo

Hace falta **Python 3.10, 3.11 o 3.12** (`python --version`). Desde la raíz del
repositorio, en Windows (PowerShell):

```
python -m venv .venv-voces
.venv-voces\Scripts\python -m pip install -r prueba-concepto-voces\requirements.txt
.venv-voces\Scripts\python -m pip install --no-deps resemblyzer==0.1.4
.venv-voces\Scripts\python prueba-concepto-voces\similitud_voces.py
```

En macOS o Linux, lo mismo con `.venv-voces/bin/python` y barras `/`.

- El entorno virtual (`.venv-voces`) deja las librerías dentro del proyecto, sin
  tocar el resto del ordenador. Está en `.gitignore`.
- Resemblyzer se instala con `--no-deps` porque depende de `webrtcvad`, que en
  Windows hay que compilar; `webrtcvad-wheels` es la misma librería ya compilada.
- La primera instalación descarga PyTorch (unos cientos de MB). El análisis
  tarda menos de un minuto en un ordenador normal, sin tarjeta gráfica.
- El resultado se escribe en la consola y en la carpeta `resultados/`.

## Resultados principales

Con 16 personajes (32 fragmentos):

- Las 5 parejas de personajes doblados por la misma persona tienen una similitud
  media de **0,83**, frente a **0,69** de las 115 parejas con voces distintas.
- En **6 de los 7** personajes que comparten actor de doblaje con otro, el
  personaje más parecido es justamente el de la misma voz. Por ejemplo, Alfred
  (*The Batman*), el chef Slowik (*El menú*) y Tony Stark (*Vengadores*), los
  tres de Juan Antonio Bernal, se reconocen entre sí, aunque sean papeles muy
  distintos.
- El único fallo es el Sr. Patata, más parecido a Woody que a Nick Furia. Los dos
  fragmentos son de la misma película y tienen un sonido de fondo parecido.

## Limitaciones

- La muestra es pequeña: 16 personajes y solo 3 actores de doblaje repetidos.
- Los fragmentos tienen música y efectos de fondo, que también influyen en la
  huella. Por eso la versión original y la doblada de una misma escena se parecen
  algo más entre sí (0,74 de media) que dos escenas distintas (0,63), aunque
  sean voces de personas diferentes.
- El modelo se entrenó sobre todo con voces en inglés y no con voces actuadas.

Detalle completo en el capítulo de conclusiones y trabajo futuro de la memoria.
