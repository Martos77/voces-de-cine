// =====================================================================
// FICHA DE ACTOR O ACTRIZ DE DOBLAJE (actor-doblaje.html?id=...)
// =====================================================================
// Se organiza así:
//   1. Cabecera: retrato (iniciales), nombre y un panel con su
//      trayectoria, sus películas y los actores a los que da voz.
//   2. Personajes destacados: sus 4 papeles más conocidos, en tarjetas
//      cuadradas con una imagen de la película.
//   3. Más personajes: el resto, en una cuadrícula. Si ha doblado al
//      mismo personaje en varias películas, sale una sola vez con todas.
//   4. Escucha su voz: sus fragmentos de audio.
//   5. Voz habitual de: a quién ha doblado más veces, sin la animación.
//
// Tras las pruebas con usuarios, todos sus personajes van justo después
// de los destacados (antes estaban al final, en un carrusel, y parecía
// que no había más).
// =====================================================================

import {
  pedirApi, enviarApi, escapar, poster, parametroUrl, mostrarError,
  iniciales, botonOnda, activarAudios,
} from './comun.js';
import { obtenerUsuario, enlaceEntrar } from './sesion.js';

const ficha = document.getElementById('ficha');

// Dirección del servidor de imágenes de TMDB
const IMAGENES_TMDB = 'https://image.tmdb.org/t/p/';

// Iconos del panel de datos (dibujados con líneas, como el logotipo)
const ICONOS = {
  calendario: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  claqueta: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M4 9l2-5 14 3-1 2M9 5l2 3M14 6l2 3"/>',
  microfono: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  conexiones: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8"/>',
};

/**
 * HTML de un icono SVG a partir de su nombre en ICONOS.
 */
function icono(nombre, clase) {
  return `<svg class="${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
               aria-hidden="true">${ICONOS[nombre]}</svg>`;
}

/**
 * Calcula los datos del panel a partir de sus trabajos:
 * años de la primera y la última película, número de películas y
 * número de actores originales distintos a los que ha doblado.
 */
function calcularDatos(trabajos) {
  const anios = trabajos.map((t) => t.anio).filter(Boolean);
  const desde = Math.min(...anios);
  const hasta = Math.max(...anios);

  // Set: colección sin repetidos. Su "size" es cuántos elementos distintos hay.
  const peliculas = new Set(trabajos.map((t) => t.pelicula_id)).size;
  const actores = new Set(trabajos.map((t) => t.actor_original).filter(Boolean)).size;

  return {
    trayectoria: anios.length === 0 ? '—' : (desde === hasta ? `${desde}` : `${desde} – ${hasta}`),
    peliculas,
    actores,
  };
}

/**
 * Cabecera: retrato con las iniciales, nombre, botón de conexiones
 * (todavía no disponible) y panel de datos.
 */
function htmlCabecera(actor) {
  const datos = calcularDatos(actor.trabajos);

  // Cada fila del panel: [icono, valor, descripción]
  const filas = [
    ['calendario', datos.trayectoria, 'Trayectoria en el catálogo'],
    ['claqueta', datos.peliculas, datos.peliculas === 1 ? 'Película doblada' : 'Películas dobladas'],
    ['microfono', datos.actores, datos.actores === 1 ? 'Actor al que da voz' : 'Actores a los que da voz'],
  ].map(([nombreIcono, valor, texto]) => `
    <div class="panel-datos__fila">
      ${icono(nombreIcono, 'panel-datos__icono')}
      <dt>${texto}</dt>
      <dd>${escapar(valor)}</dd>
    </div>`).join('');

  return `
    <header class="perfil">
      <span class="perfil__retrato" aria-hidden="true">${escapar(iniciales(actor.nombre))}</span>
      <div class="perfil__principal">
        <h1>${escapar(actor.nombre)}</h1>
        <p class="ficha__secundario">Actor o actriz de doblaje</p>
        ${actor.biografia ? `<p class="ficha__sinopsis">${escapar(actor.biografia)}</p>` : ''}
                <div class="perfil__acciones">
          <!-- Aquí se pondrá el botón de voz favorita -->
          <span id="voz-favorita"></span>
                    <a class="boton boton--secundario" href="conexiones.html?tipo=voz&id=${actor.id}">
            ${icono('conexiones', 'boton__icono')} Ver en conexiones
          </a>
        </div>
      </div>
      <!-- <dl>: lista de datos con su descripción (dt) y su valor (dd) -->
      <dl class="panel-datos">${filas}</dl>
    </header>`;
}

/**
 * "Voz habitual de": los actores originales a los que más veces ha
 * doblado (sin contar la animación), en filas con su foto, nombre y
 * número de películas. Si no hay foto, se muestran sus iniciales.
 */
function htmlHabituales(habituales) {
  if (habituales.length === 0) return '';

  const filas = habituales.map((a) => {
    const foto = a.foto_path
      ? `<img src="${IMAGENES_TMDB}w185${escapar(a.foto_path)}" alt="" loading="lazy">`
      : escapar(iniciales(a.nombre));
    return `
      <li>
        <a class="fila-persona" href="actor-original.html?id=${a.id}">
          <span class="fila-persona__foto" aria-hidden="true">${foto}</span>
          <span class="fila-persona__texto">
            <span class="fila-persona__nombre">${escapar(a.nombre)}</span>
            <span class="fila-persona__dato">${a.veces === 1 ? '1 película' : `${a.veces} películas`}</span>
          </span>
        </a>
      </li>`;
  }).join('');

  return `
    <section class="bloque">
      <h2>Voz habitual de</h2>
      <ul class="filas-personas">${filas}</ul>
    </section>`;
}

/**
 * "Escucha su voz": los fragmentos en castellano de sus personajes,
 * para oír cómo cambia de un papel a otro. Junto a cada uno, si lo
 * hay, el fragmento original para compararlo.
 * Solo se muestra si tiene algún fragmento.
 * @param {Array} trabajos - todos sus trabajos (con audio_castellano y audio_original)
 * @param {string} nombre - nombre de la voz
 */
function htmlEscuchar(trabajos, nombre) {
  const conAudio = trabajos.filter((t) => t.audio_castellano);
  if (conAudio.length === 0) return '';

  const tarjetas = conAudio.map((t) => {
    // Debajo del personaje: la película y, fuera de la animación, el actor original
    const detalle = [
      `${t.titulo}${t.anio ? ` (${t.anio})` : ''}`,
      !t.es_animacion && t.actor_original ? `voz de ${t.actor_original}` : null,
    ].filter(Boolean).map(escapar).join(' · ');

    return `
      <li class="escucha">
        ${botonOnda(t.audio_castellano, 'castellano', `a ${t.personaje} en castellano (${nombre})`)}
        <span class="escucha__textos">
          <a class="escucha__personaje" href="pelicula.html?id=${t.pelicula_id}">${escapar(t.personaje)}</a>
          <span class="escucha__detalle">${detalle}</span>
        </span>
        ${t.audio_original
        ? `<span class="escucha__original">
               ${botonOnda(t.audio_original, 'original', `a ${t.personaje} en versión original${t.actor_original ? ` (${t.actor_original})` : ''}`)}
               <span aria-hidden="true">Original</span>
             </span>`
        : ''}
      </li>`;
  }).join('');

  return `
    <section class="bloque">
      <h2>Escucha su voz</h2>
      <p class="ficha__secundario">Fragmentos de sus personajes en castellano. Pulsa la onda gris para escuchar la versión original.</p>
      <ul class="escuchas">${tarjetas}</ul>
    </section>`;
}

// Cuántos personajes van en "Personajes destacados"
const NUM_DESTACADOS = 4;

/** "Los Vengadores (2012)" */
function tituloAnio(p) {
  return `${escapar(p.titulo)}${p.anio ? ` (${p.anio})` : ''}`;
}

/**
 * Fuera de la animación, a quién dobla; en animación, nada (el público
 * reconoce al personaje, no al actor original).
 */
function textoOriginal(p) {
  return !p.es_animacion && p.actor_original ? `Voz de ${escapar(p.actor_original)}` : '';
}

/**
 * Personajes destacados: tarjetas cuadradas con una imagen de la
 * película (el fondo, o el póster si no hay fondo), el personaje en
 * grande y, debajo, a quién dobla y en cuántas películas.
 */
function htmlDestacados(destacados) {
  if (destacados.length === 0) return '';

  const tarjetas = destacados.map((p) => {
    const imagen = p.fondo_path
      ? `https://image.tmdb.org/t/p/w780${p.fondo_path}`
      : (p.poster_path ? `https://image.tmdb.org/t/p/w500${p.poster_path}` : null);
    const detalle = [
      textoOriginal(p) || tituloAnio(p),
      p.num_peliculas > 1 ? `${p.num_peliculas} películas` : (textoOriginal(p) ? tituloAnio(p) : ''),
    ].filter(Boolean).join(' · ');
    return `
      <li>
        <a class="destacada" href="pelicula.html?id=${p.pelicula_id}">
          ${imagen ? `<img class="destacada__imagen" src="${escapar(imagen)}" alt="" loading="lazy">` : ''}
          <span class="destacada__textos">
            <span class="destacada__personaje">${escapar(p.personaje)}</span>
            <span class="destacada__detalle">${detalle}</span>
          </span>
        </a>
      </li>`;
  }).join('');

  return `
    <section class="bloque">
      <h2>Personajes destacados</h2>
      <ul class="destacadas">${tarjetas}</ul>
    </section>`;
}

/**
 * El resto de sus personajes, en una cuadrícula de tarjetas con el
 * póster pequeño. Cada personaje sale una vez, con todas las películas
 * en las que le ha puesto voz.
 * @param {Array} personajes - los que no están en los destacados
 * @param {number} total - número total de personajes (para el título)
 */
function htmlMasPersonajes(personajes, total) {
  if (personajes.length === 0) return '';

  const tarjetas = personajes.map((p) => {
    const peliculas = p.peliculas
      .map((pel) => `<a href="pelicula.html?id=${pel.id}">${tituloAnio(pel)}</a>`)
      .join(', ');
    const original = textoOriginal(p);
    return `
      <li class="mini-personaje">
        <a class="mini-personaje__poster" href="pelicula.html?id=${p.pelicula_id}" tabindex="-1" aria-hidden="true">
          ${poster(p.poster_path, p.titulo, 'w185')}
        </a>
        <span class="mini-personaje__textos">
          <span class="mini-personaje__nombre">${escapar(p.personaje)}</span>
          ${original ? `<span class="mini-personaje__original">${original}</span>` : ''}
          <span class="mini-personaje__peliculas">${peliculas}</span>
        </span>
      </li>`;
  }).join('');

  return `
    <section class="bloque" id="todos-personajes">
      <h2>Más personajes <span class="titulo-numero">${personajes.length}</span></h2>
      <p class="ficha__secundario">Ha puesto voz a ${total} personajes del catálogo. Estos son los demás, de los más conocidos a los menos.</p>
      <ul class="mini-personajes">${tarjetas}</ul>
    </section>`;
}

// Dibujo del corazón (el mismo de la ficha de película)
const CORAZON = `
  <svg class="accion__icono" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>
  </svg>`;

/**
 * Botón para guardar al profesional en las voces favoritas.
 * - Sin sesión: un enlace a la página de acceso.
 * - Con sesión: un botón que se activa y desactiva (aria-pressed).
 * @param {number} actorId
 */
async function cargarVozFavorita(actorId) {
  const hueco = document.getElementById('voz-favorita');
  const usuario = await obtenerUsuario();

  if (!usuario) {
    hueco.innerHTML = `<a class="accion" href="${enlaceEntrar()}">${CORAZON} Añadir a favoritas</a>`;
    return;
  }

  const ruta = `/api/usuario/voces/${actorId}`;
  const { favorita } = await pedirApi(ruta);
  hueco.innerHTML = `
    <button type="button" class="accion" data-campo="favorita" aria-pressed="${favorita}">
      ${CORAZON} Voz favorita
    </button>`;

  const boton = hueco.querySelector('button');
  boton.addEventListener('click', async () => {
    const activar = boton.getAttribute('aria-pressed') !== 'true';
    // PUT la añade y DELETE la quita; la API devuelve { favorita }
    const respuesta = await enviarApi(ruta, activar ? 'PUT' : 'DELETE');
    boton.setAttribute('aria-pressed', respuesta.favorita);
  });
}

async function iniciar() {
  const id = parametroUrl('id');
  if (!id) {
    mostrarError(ficha, 'No se ha indicado ningún profesional del doblaje.');
    return;
  }

  try {
    const actor = await pedirApi(`/api/actores-doblaje/${encodeURIComponent(id)}`);
    document.title = `${actor.nombre} · Voces de Cine`;

    ficha.innerHTML =
      htmlCabecera(actor) +
      htmlDestacados(actor.personajes.slice(0, NUM_DESTACADOS)) +
      htmlMasPersonajes(actor.personajes.slice(NUM_DESTACADOS), actor.personajes.length) +
      htmlEscuchar(actor.trabajos, actor.nombre) +
      htmlHabituales(actor.habituales);

    activarAudios(ficha);

    // Botón de voz favorita (depende de si hay sesión)
    cargarVozFavorita(actor.id);
  } catch (error) {
    mostrarError(ficha, error.message);
  }
}

iniciar();