"""
Prueba de concepto: similitud entre voces de doblaje.

Convierte cada fragmento de audio de la web (public/audio) en una «huella de
voz» con un modelo de reconocimiento de hablante (Resemblyzer, GE2E) y compara
todas las huellas entre sí con la similitud del coseno.

Preguntas que responde:
  1. ¿Reconoce el modelo a un mismo actor de doblaje en personajes distintos?
  2. ¿Se parecen más entre sí un personaje original y su doblaje que dos
     personajes cualesquiera?

Uso: ver prueba-concepto-voces/README.md

Es un experimento aparte: la web no lo usa.
"""
import csv
import itertools
import os

import numpy as np
import torch

# Resemblyzer guarda su modelo con un formato antiguo de PyTorch; desde la
# versión 2.6 hay que permitir cargarlo de forma explícita.
_cargar = torch.load
torch.load = lambda *a, **k: _cargar(*a, **{**k, "weights_only": False})

from resemblyzer import VoiceEncoder, preprocess_wav  # noqa: E402

import logging  # noqa: E402
import matplotlib  # noqa: E402
matplotlib.use("Agg")
logging.getLogger("matplotlib.font_manager").setLevel(logging.ERROR)  # sin avisos si falta la letra Inter
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.colors import LinearSegmentedColormap  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARPETA_AUDIO = os.path.join(RAIZ, "public", "audio")
SALIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "resultados")
VIOLETA = "#5B3FA8"
GRIS = "#8A8698"
TEXTO = "#1F1B2E"


def leer_csv(ruta):
    """Lee los CSV del proyecto (separados por comas, con líneas # de comentario)."""
    with open(ruta, encoding="utf-8") as f:
        lineas = [l for l in f if l.strip() and not l.lstrip().startswith("#")]
    filas = list(csv.reader(lineas, skipinitialspace=True))
    cabecera = [c.strip() for c in filas[0]]
    return [dict(zip(cabecera, [c.strip() for c in fila])) for fila in filas[1:]]


def cargar_fragmentos():
    """Une audios.csv con doblajes.csv para saber quién dobla cada fragmento."""
    doblajes = leer_csv(os.path.join(RAIZ, "data", "doblajes.csv"))
    voz = {(d["tmdb_id"], d["actor_original"]): d["actor_doblaje"] for d in doblajes}
    fragmentos = {}
    for a in leer_csv(os.path.join(RAIZ, "data", "audios.csv")):
        clave = (a["tmdb_id"], a["personaje"])
        f = fragmentos.setdefault(clave, {
            "personaje": a["personaje"].split(" / ")[0],
            "actor_original": a["actor_original"],
            "voz": voz.get((a["tmdb_id"], a["actor_original"]), "?"),
        })
        f[a["version"]] = os.path.join(CARPETA_AUDIO, a["archivo"])
    return list(fragmentos.values())


def main():
    os.makedirs(SALIDA, exist_ok=True)
    fragmentos = cargar_fragmentos()
    modelo = VoiceEncoder("cpu")
    for f in fragmentos:
        for version in ("original", "castellano"):
            f["huella_" + version] = modelo.embed_utterance(preprocess_wav(f[version]))

    # Agrupa las voces repetidas para que salgan juntas en la matriz.
    cuenta = {}
    for f in fragmentos:
        cuenta[f["voz"]] = cuenta.get(f["voz"], 0) + 1
    fragmentos.sort(key=lambda f: (-cuenta[f["voz"]], f["voz"], f["personaje"]))

    cas = np.array([f["huella_castellano"] for f in fragmentos])
    ori = np.array([f["huella_original"] for f in fragmentos])
    sim = cas @ cas.T                       # las huellas ya están normalizadas
    n = len(fragmentos)
    etiquetas = [f'{f["personaje"]} ({f["voz"]})' for f in fragmentos]

    # 1. Misma voz en personajes distintos
    misma, distinta = [], []
    for i, j in itertools.combinations(range(n), 2):
        par = (sim[i, j], i, j)
        (misma if fragmentos[i]["voz"] == fragmentos[j]["voz"] else distinta).append(par)
    aciertos, total = 0, 0
    vecino = {}
    for i in range(n):
        if cuenta[fragmentos[i]["voz"]] < 2:
            continue
        orden = [j for j in np.argsort(-sim[i]) if j != i]
        vecino[i] = orden[0]
        total += 1
        aciertos += fragmentos[orden[0]]["voz"] == fragmentos[i]["voz"]

    # 2. Original frente a su doblaje
    cruzada = ori @ cas.T
    mismo_personaje = np.diag(cruzada)
    otro_personaje = cruzada[~np.eye(n, dtype=bool)]

    # --- Resultados en texto -------------------------------------------------
    r = ["# Resultados de la prueba de concepto", ""]
    r.append(f"Fragmentos analizados: {n} personajes, {2 * n} audios.")
    r += ["", "## 1. Misma voz de doblaje en personajes distintos", ""]
    r.append("| Pareja | Voz | Similitud |")
    r.append("|---|---|---|")
    for s, i, j in sorted(misma, reverse=True):
        r.append(f'| {fragmentos[i]["personaje"]} – {fragmentos[j]["personaje"]} '
                 f'| {fragmentos[i]["voz"]} | {s:.3f} |')
    d = np.array([p[0] for p in distinta])
    r += ["",
          f"- Media de las parejas con la misma voz: **{np.mean([p[0] for p in misma]):.3f}**",
          f"- Media de las parejas con voces distintas: **{d.mean():.3f}** "
          f"(máximo {d.max():.3f}, n = {len(d)})",
          f"- Personajes cuyo vecino más parecido tiene la misma voz: **{aciertos} de {total}**",
          ""]
    for i, j in vecino.items():
        ok = "✓" if fragmentos[i]["voz"] == fragmentos[j]["voz"] else "✗"
        r.append(f'  - {ok} {etiquetas[i]} → {etiquetas[j]} ({sim[i, j]:.3f})')
    r += ["", "## 2. Voz original frente a su doblaje", ""]
    r.append(f"- Mismo personaje (original ↔ castellano): media **{mismo_personaje.mean():.3f}**")
    r.append(f"- Personajes distintos (original ↔ castellano): media **{otro_personaje.mean():.3f}**")
    r += ["", "| Personaje | Actor original | Voz | Similitud |", "|---|---|---|---|"]
    for k in np.argsort(-mismo_personaje):
        f = fragmentos[k]
        r.append(f'| {f["personaje"]} | {f["actor_original"]} | {f["voz"]} | {mismo_personaje[k]:.3f} |')
    with open(os.path.join(SALIDA, "resultados.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(r) + "\n")
    with open(os.path.join(SALIDA, "matriz_similitud.csv"), "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow([""] + etiquetas)
        for e, fila in zip(etiquetas, sim):
            w.writerow([e] + [f"{x:.3f}" for x in fila])

    # --- Figuras -------------------------------------------------------------
    plt.rcParams.update({"font.family": ["Inter", "DejaVu Sans"], "font.size": 9,
                         "text.color": TEXTO, "axes.labelcolor": TEXTO,
                         "xtick.color": TEXTO, "ytick.color": TEXTO})
    coma = FuncFormatter(lambda v, _: f"{v:.2f}".replace(".", ","))
    mapa = LinearSegmentedColormap.from_list("violeta", ["#FFFFFF", "#E4DAF7", "#A56BEE", VIOLETA, "#2A1B57"])

    # Figura 1: matriz de similitud entre las voces en castellano
    fig, ax = plt.subplots(figsize=(9.2, 7.6), dpi=200)
    m = sim.copy()
    np.fill_diagonal(m, np.nan)
    im = ax.imshow(m, cmap=mapa, vmin=0.5, vmax=0.9)
    ax.set_xticks(range(n), etiquetas, rotation=55, ha="right", rotation_mode="anchor")
    ax.set_yticks(range(n), etiquetas)
    ax.tick_params(length=0)
    for s in ax.spines.values():
        s.set_visible(False)
    for _, i, j in misma:  # marca las parejas que comparten voz
        for a, b in ((i, j), (j, i)):
            ax.add_patch(plt.Rectangle((b - .5, a - .5), 1, 1, fill=False, ec=TEXTO, lw=1.6))
            ax.text(b, a, f"{sim[a, b]:.2f}".replace(".", ","), ha="center", va="center", fontsize=7,
                    color="white" if sim[a, b] > .75 else TEXTO)
    cb = fig.colorbar(im, ax=ax, fraction=.035, pad=.02)
    cb.outline.set_visible(False)
    cb.ax.yaxis.set_major_formatter(coma)
    cb.set_label("Similitud del coseno entre huellas de voz")
    ax.set_title("Similitud entre las voces en castellano\n"
                 "Recuadradas: parejas de personajes que dobla la misma persona",
                 loc="left", fontsize=10.5)
    fig.tight_layout()
    fig.savefig(os.path.join(SALIDA, "figura_matriz_similitud.png"))
    plt.close(fig)

    # Figura 2: distribución de las parejas (misma voz frente a voces distintas)
    fig, ax = plt.subplots(figsize=(8.4, 4.2), dpi=200)
    rng = np.random.default_rng(1)
    ax.scatter(d, 0 + rng.uniform(-.13, .13, len(d)), s=22, color=GRIS, alpha=.55,
               ec="white", lw=.6, zorder=2)
    mv = sorted(misma, reverse=True)
    ys = np.linspace(1.6, 1.0, len(mv))
    for (s, i, j), y in zip(mv, ys):
        ax.scatter(s, y, s=46, color=VIOLETA, ec="white", lw=1.2, zorder=3)
        ax.annotate(f'{fragmentos[i]["personaje"]} – {fragmentos[j]["personaje"]}',
                    (s, y), xytext=(-8, 0), textcoords="offset points",
                    ha="right", va="center", fontsize=8, color=TEXTO)
    ax.set_yticks([0, 1.3], [f"Voces distintas\n({len(d)} parejas)", f"Misma voz\n({len(misma)} parejas)"])
    ax.set_ylim(-.4, 1.8)
    ax.xaxis.set_major_formatter(coma)
    ax.set_xlabel("Similitud del coseno entre huellas de voz (castellano)")
    ax.grid(axis="x", color="#E6E3EE", lw=.8, zorder=0)
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)
    ax.spines["bottom"].set_color("#C9C5D4")
    ax.tick_params(axis="y", length=0)
    ax.set_title("Las parejas con la misma voz están entre las más parecidas", loc="left", fontsize=10.5)
    fig.tight_layout()
    fig.savefig(os.path.join(SALIDA, "figura_distribucion.png"))
    plt.close(fig)
    print("\n".join(r))


if __name__ == "__main__":
    main()
