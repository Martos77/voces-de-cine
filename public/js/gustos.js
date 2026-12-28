// =====================================================================
// TUS GUSTOS (gustos.html)
// =====================================================================
// Cuestionario corto que aparece al crear la cuenta (y que se puede
// cambiar desde el perfil, con gustos.html?desde=perfil):
//   1. Géneros que le gustan (hasta 3).
//   2. Géneros que no le gustan (hasta 3).
//   3. Sus 3 películas favoritas (con un buscador).
//   4. Sus 3 actores o actrices favoritos (con un buscador).
// Al guardar (PUT /api/usuario/gustos) sigue una ronda corta de 5
// tarjetas para afinar (match.html?ronda=gustos); desde el perfil,
// vuelve al perfil.
//
// Sustituye a la antigua ronda de 20 tarjetas: en las pruebas con
// usuarios se hacía larga, y uno de ellos propuso este formato.
// =====================================================================

import { pedirApi, enviarApi, escapar, parametroUrl } from './comun.js';
import { obtenerUsuario, enlaceEntrar } from './sesion.js';

const MAXIMO = 3;                     // elementos por pregunta
const ESPERA_MS = 250;                // espera tras teclear antes de buscar
const IMAGENES_TMDB = 'https://image.tmdb.org/t/p/w92';
const desdePerfil = parametroUrl('desde') === 'perfil';

// --- Géneros (casillas con aspecto de etiqueta) -----------------------------

/**
 * Dibuja una casilla por género en el contenedor.
 * @param {HTMLElement} contenedor
 * @param {Array} generos - [{ id, nombre }]
 * @param {string} nombre - nombre del grupo de casillas ('si' o 'no')
 * @param {number[]} marcados - ids que ya estaban elegidos
 */
function dibujarGeneros(contenedor, generos, nombre, marcados) {
  contenedor.innerHTML = generos.map((g) => `
    <label class="chip">
      <input type="checkbox" name="${nombre}" value="${g.id}" ${marcados.includes(g.id) ? 'checked' : ''}>
      <span>${escapar(g.nombre)}</span>
    </label>`).join('');
}

/**
 * Aplica los límites: como mucho 3 en cada lista, y un género elegido en
 * una lista no se puede elegir en la otra.
 */
function actualizarGeneros() {
  const si = [...document.querySelectorAll('input[name="si"]')];
  const no = [...document.querySelectorAll('input[name="no"]')];
  const marcadosSi = new Set(si.filter((c) => c.checked).map((c) => c.value));
  const marcadosNo = new Set(no.filter((c) => c.checked).map((c) => c.value));

  for (const c of si) c.disabled = !c.checked && (marcadosSi.size >= MAXIMO || marcadosNo.has(c.value));
  for (const c of no) c.disabled = !c.checked && (marcadosNo.size >= MAXIMO || marcadosSi.has(c.value));
}

// --- Selectores con buscador (películas y actores) -----------------------

/**
 * Convierte un bloque .selector en un buscador con sugerencias del que
 * se pueden elegir hasta 3 elementos.
 * @param {HTMLElement} raiz - el .selector
 * @param {(texto: string) => Promise<Array>} buscar - devuelve [{ id, nombre, detalle, imagen }]
 * @param {Array} iniciales - elementos ya elegidos
 * @returns {{ ids: () => number[] }}
 */
function crearSelector(raiz, buscar, iniciales) {
  const campo = raiz.querySelector('.selector__campo');
  const sugerencias = raiz.querySelector('.selector__sugerencias');
  const lista = raiz.querySelector('.selector__elegidos');
  const elegidos = [...iniciales];
  let temporizador = null;
  let ultima = '';

  function imagen(ruta, nombre) {
    return ruta
      ? `<img src="${IMAGENES_TMDB}${escapar(ruta)}" alt="" loading="lazy">`
      : `<span aria-hidden="true">${escapar(nombre.charAt(0))}</span>`;
  }

  function dibujarElegidos() {
    lista.innerHTML = elegidos.map((e) => `
      <li class="selector__elegido">
        <span class="selector__imagen">${imagen(e.imagen, e.nombre)}</span>
        <span>${escapar(e.nombre)}</span>
        <button type="button" data-quitar="${e.id}" aria-label="Quitar ${escapar(e.nombre)}">×</button>
      </li>`).join('');
    const lleno = elegidos.length >= MAXIMO;
    campo.disabled = lleno;
    campo.placeholder = lleno ? `Ya has elegido ${MAXIMO}` : campo.dataset.placeholder;
  }

  async function sugerir() {
    const texto = campo.value.trim();
    ultima = texto;
    if (texto.length < 2) {
      sugerencias.hidden = true;
      return;
    }
    const resultados = (await buscar(texto)).filter((r) => !elegidos.some((e) => e.id === r.id));
    if (texto !== ultima) return;   // ya se ha escrito otra cosa
    sugerencias.innerHTML = resultados.length === 0
      ? '<li class="selector__vacio">No hay resultados.</li>'
      : resultados.map((r, i) => `
          <li>
            <button type="button" class="selector__sugerencia" data-indice="${i}">
              <span class="selector__imagen">${imagen(r.imagen, r.nombre)}</span>
              <span class="selector__textos">
                <span class="selector__nombre">${escapar(r.nombre)}</span>
                <span class="selector__detalle">${escapar(r.detalle ?? '')}</span>
              </span>
            </button>
          </li>`).join('');
    sugerencias.hidden = false;
    sugerencias.resultados = resultados;
  }

  campo.dataset.placeholder = campo.placeholder;
  campo.addEventListener('input', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(sugerir, ESPERA_MS);
  });
  // Intro en el campo: elige la primera sugerencia (y no envía el formulario)
  campo.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Enter') return;
    evento.preventDefault();
    sugerencias.querySelector('.selector__sugerencia')?.click();
  });

  sugerencias.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-indice]');
    if (!boton || elegidos.length >= MAXIMO) return;
    elegidos.push(sugerencias.resultados[Number(boton.dataset.indice)]);
    campo.value = '';
    sugerencias.hidden = true;
    dibujarElegidos();
    if (!campo.disabled) campo.focus();
  });

  lista.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-quitar]');
    if (!boton) return;
    const indice = elegidos.findIndex((e) => e.id === Number(boton.dataset.quitar));
    elegidos.splice(indice, 1);
    dibujarElegidos();
    campo.focus();
  });

  // Al salir del bloque, se cierran las sugerencias
  raiz.addEventListener('focusout', () => {
    setTimeout(() => { if (!raiz.contains(document.activeElement)) sugerencias.hidden = true; }, 150);
  });

  dibujarElegidos();
  return { ids: () => elegidos.map((e) => e.id) };
}

// --- Inicio --------------------------------------------------------------

async function iniciar() {
  const usuario = await obtenerUsuario();
  if (!usuario) {
    window.location.href = enlaceEntrar();
    return;
  }

  const [generos, gustos] = await Promise.all([pedirApi('/api/generos'), pedirApi('/api/usuario/gustos')]);
  // De la A a la Z
  generos.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  dibujarGeneros(document.getElementById('generos-si'), generos, 'si', gustos.generosSi.map((g) => g.id));
  dibujarGeneros(document.getElementById('generos-no'), generos, 'no', gustos.generosNo.map((g) => g.id));
  actualizarGeneros();
  document.getElementById('formulario-gustos').addEventListener('change', (evento) => {
    if (evento.target.matches('input[type="checkbox"]')) actualizarGeneros();
  });

  const peliculas = crearSelector(
    document.getElementById('selector-peliculas'),
    async (texto) => {
      const { peliculas: lista } = await pedirApi(`/api/peliculas?texto=${encodeURIComponent(texto)}`);
      return lista.slice(0, 6).map((p) => ({ id: p.id, nombre: p.titulo, detalle: p.anio, imagen: p.poster_path }));
    },
    gustos.peliculas.map((p) => ({ id: p.id, nombre: p.titulo, detalle: p.anio, imagen: p.poster_path })),
  );

  const actores = crearSelector(
    document.getElementById('selector-actores'),
    async (texto) => (await pedirApi(`/api/actores-originales?texto=${encodeURIComponent(texto)}`))
      .map((a) => ({
        id: a.id, nombre: a.nombre, imagen: a.foto_path,
        detalle: a.num_peliculas === 1 ? '1 película en el catálogo' : `${a.num_peliculas} películas en el catálogo`,
      })),
    gustos.actores.map((a) => ({ id: a.id, nombre: a.nombre, imagen: a.foto_path })),
  );

  // Desde el perfil: se vuelve al perfil, sin la ronda corta
  if (desdePerfil) {
    document.getElementById('guardar-gustos').textContent = 'Guardar';
    const saltar = document.getElementById('saltar-gustos');
    saltar.textContent = 'Cancelar';
    saltar.href = 'perfil.html';
  }

  document.getElementById('formulario-gustos').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const error = document.getElementById('error-gustos');
    error.hidden = true;
    const marcados = (nombre) => [...document.querySelectorAll(`input[name="${nombre}"]:checked`)].map((c) => Number(c.value));

    try {
      await enviarApi('/api/usuario/gustos', 'PUT', {
        generosSi: marcados('si'),
        generosNo: marcados('no'),
        peliculas: peliculas.ids(),
        actores: actores.ids(),
      });
      window.location.href = desdePerfil ? 'perfil.html' : 'match.html?ronda=gustos';
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
    }
  });
}

iniciar();
