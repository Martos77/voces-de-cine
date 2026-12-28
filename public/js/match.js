// =====================================================================
// MATCH (match.html)
// =====================================================================
// Dos tipos de ronda, con las mismas cartas pero distintos botones:
//
//   match.html?ronda=gustos → "Afina tus gustos": la ronda corta que
//     sigue al cuestionario "Tus gustos" (gustos.html), al crear la
//     cuenta: 👎 No me gusta · No la he visto · 👍 Me gusta.
//     Termina con 5 respuestas con opinión (👍 o 👎). Antes eran 20, y en
//     las pruebas con usuarios se hacía largo.
//
//   match.html → rondas de Match ("todas" o "sin-ver"):
//     ✕ Paso · ✓ La he visto · ♥ Me apetece.
//     Termina con 20 "me apetece" y muestra "¡Es un match!".
//
// La ronda la lleva el navegador (qué ha salido, qué se ha elegido).
// Cada respuesta se guarda al momento en el perfil del usuario.
// Las cartas se responden con los botones, arrastrándolas (ratón o
// dedo) o con el teclado (← ↑ →).
// =====================================================================

import {
  pedirApi, enviarApi, escapar, poster, parametroUrl, mostrarError,
  botonOnda, activarAudios, tarjetaRecomendada,
} from './comun.js';
import { obtenerUsuario, enlaceEntrar } from './sesion.js';

// Respuestas que hacen falta para terminar una ronda
const OBJETIVO_MATCH = 20;
const OBJETIVO_GUSTOS = 5;

/** Respuestas que hacen falta para terminar la ronda actual. */
function objetivo() {
  return ronda.tipo === 'gustos' ? OBJETIVO_GUSTOS : OBJETIVO_MATCH;
}

// A partir de cuántos "me apetece" se puede pedir el match antes de tiempo
const MINIMO_PARA_MATCH = 5;

// Distancia (en píxeles) que hay que arrastrar una carta para responder
const UMBRAL_ARRASTRE = 100;

// Los botones de cada tipo de ronda. Para cada dirección: el texto, el
// icono, lo que se guarda en el perfil y si cuenta para el objetivo.
const RONDAS = {
  gustos: {
    titulo: 'Afina tus gustos',
    progreso: (n) => `${n} de ${OBJETIVO_GUSTOS} valoradas`,
    acciones: {
      izquierda: { texto: 'No me gusta', icono: '👎', cambios: { gusto: false }, cuenta: true },
      arriba: { texto: 'No la he visto', icono: '?', cambios: null, cuenta: false },
      derecha: { texto: 'Me gusta', icono: '👍', cambios: { gusto: true }, cuenta: true },
    },
  },
  match: {
    titulo: 'Match',
    progreso: (n) => `${n} de ${OBJETIVO_MATCH} que te apetecen`,
    acciones: {
      izquierda: { texto: 'Paso', icono: '✕', cambios: { interes: false }, cuenta: false, pasa: true },
      // pasa: true → tampoco sale como resultado (en las pruebas con usuarios,
      // en el modo «todas» el match podía ser una película marcada como vista)
      arriba: { texto: 'La he visto', icono: '✓', cambios: { vista: true }, cuenta: false, pasa: true },
      derecha: { texto: 'Me apetece', icono: '♥', cambios: { interes: true }, cuenta: true, elige: true },
    },
  },
};

// Teclas → dirección
const TECLAS = { ArrowLeft: 'izquierda', ArrowUp: 'arriba', ArrowRight: 'derecha' };

// --- Estado de la ronda -------------------------------------------------

const ronda = {
  tipo: 'match',        // 'gustos' o 'match'
  modo: 'sin-ver',      // para el servidor: 'gustos', 'todas' o 'sin-ver'
  cola: [],             // cartas que faltan por enseñar
  mostradas: [],        // ids que ya han salido en esta ronda
  elegidas: [],         // ids que cuentan para el resultado (♥ o 👍)
  pasadas: [],          // ids con ✕ (nunca salen como resultado)
  cuenta: 0,            // respuestas que cuentan para el objetivo
  historial: [],        // para deshacer: { carta, accion, antes }
  cartas: new Map(),    // id → datos de cada carta que ha salido (para el final)
  actual: null,         // carta que se está viendo
  estadoActual: null,   // promesa con su estado en el perfil (para deshacer)
  ocupada: false,       // mientras se guarda o se anima una carta
  pidiendo: null,       // petición de cartas en curso
  terminada: false,
};

const mazo = document.getElementById('mazo');
const botones = document.getElementById('botones');
const final = document.getElementById('final');
const fondo = document.getElementById('fondo');

const config = () => RONDAS[ronda.tipo];

// --- Decoración: fondo desenfocado y abanico de la portada ---------------

/**
 * Pone de fondo el póster de una película (el CSS lo desenfoca y lo
 * oscurece). Así toda la pantalla toma los colores de la carta.
 */
function ponerFondo(rutaPoster) {
  fondo.style.backgroundImage = rutaPoster
    ? `url("https://image.tmdb.org/t/p/w342${rutaPoster}")`
    : '';
}

/**
 * Abanico de tres pósters populares encima del título de la portada.
 * Solo decora: si falla, no se enseña nada.
 */
async function cargarAbanico() {
  try {
    const { peliculas } = await pedirApi('/api/peliculas');
    const conPoster = peliculas.filter((p) => p.poster_path).slice(0, 3);
    if (conPoster.length < 3) return;
    document.getElementById('abanico').innerHTML = conPoster
      .map((p) => poster(p.poster_path, p.titulo, 'w185'))
      .join('') + '<span class="match-abanico__corazon">♥</span>';
  } catch {
    // Sin abanico: la portada se ve igual de bien sin él
  }
}

// --- Pedir cartas al servidor --------------------------------------------

/**
 * Pide más cartas si quedan pocas en la cola. Se envían las que ya han
 * salido (para que no se repitan) y las elegidas (para que las
 * siguientes se parezcan a ellas).
 */
async function rellenarCola() {
  if (ronda.cola.length >= 3) return;
  if (!ronda.pidiendo) {
    ronda.pidiendo = enviarApi('/api/match/cartas', 'POST', {
      modo: ronda.modo,
      vistas: [...ronda.mostradas, ...ronda.cola.map((c) => c.id)],
      elegidas: ronda.elegidas,
    }).then((nuevas) => {
      ronda.cola.push(...nuevas);
    }).finally(() => {
      ronda.pidiendo = null;
    });
  }
  await ronda.pidiendo;
}

// --- Dibujar las cartas --------------------------------------------------

/**
 * HTML de una carta: póster, título, año, géneros, director y voces.
 * Si la película tiene un fragmento de audio, la onda para escucharlo.
 */
function htmlCarta(c) {
  const voces = c.voces.length > 0
    ? `<p class="carta__voces"><span class="carta__etiqueta">Con las voces de</span>
         ${c.voces.map((v) => `${escapar(v.voz)} <span class="carta__personaje">(${escapar(v.personaje)})</span>`).join(', ')}</p>`
    : '<p class="carta__voces carta__voces--vacio">Aún no tenemos datos de su doblaje.</p>';

  const audio = c.audio?.castellano
    ? `<div class="carta__audio">
         ${botonOnda(c.audio.castellano, 'castellano', `a ${c.audio.personaje} en castellano`)}
         <span>Escucha a ${escapar(c.audio.personaje)}</span>
       </div>`
    : '';

  const datos = [c.anio, c.director && `Dirigida por ${c.director}`].filter(Boolean).map(escapar).join(' · ');
  const generos = c.generos
    ? `<ul class="carta__generos">${c.generos.split(', ').map((g) => `<li>${escapar(g)}</li>`).join('')}</ul>`
    : '';

  return `
    <article class="carta" aria-labelledby="carta-${c.id}">
      <div class="carta__poster">${poster(c.poster_path, c.titulo, 'w500')}</div>
      <div class="carta__textos">
        ${generos}
        <h2 class="carta__titulo" id="carta-${c.id}">${escapar(c.titulo)}</h2>
        <p class="carta__datos">${datos}</p>
        ${c.sinopsis ? `<p class="carta__sinopsis">${escapar(c.sinopsis)}</p>` : ''}
        ${voces}
        ${audio}
      </div>
      <!-- Sellos que aparecen al arrastrar hacia cada lado -->
      <span class="carta__sello carta__sello--izquierda" aria-hidden="true">${config().acciones.izquierda.icono}</span>
      <span class="carta__sello carta__sello--arriba" aria-hidden="true">${config().acciones.arriba.icono}</span>
      <span class="carta__sello carta__sello--derecha" aria-hidden="true">${config().acciones.derecha.icono}</span>
    </article>`;
}

/**
 * Enseña la siguiente carta (y la de después, detrás, para que se vea
 * el "mazo"). Si no quedan, pide más.
 */
async function siguienteCarta() {
  await rellenarCola();

  if (ronda.cola.length === 0) {
    // No quedan películas que enseñar (catálogo agotado)
    if (ronda.elegidas.length > 0 && ronda.tipo === 'match') {
      terminar();
    } else {
      mazo.innerHTML = '<p class="aviso">No quedan más películas para esta ronda.</p>';
    }
    return;
  }

  ronda.actual = ronda.cola.shift();
  ronda.mostradas.push(ronda.actual.id);
  ronda.cartas.set(ronda.actual.id, ronda.actual);
  ponerFondo(ronda.actual.poster_path);

  // Su estado en el perfil, para poder deshacer (se pide ya, sin esperar)
  ronda.estadoActual = pedirApi(`/api/usuario/peliculas/${ronda.actual.id}`);

  const detras = ronda.cola[0];
  mazo.innerHTML = `
    ${detras ? `<div class="mazo__detras" aria-hidden="true">${htmlCarta(detras)}</div>` : ''}
    <div class="mazo__actual">${htmlCarta(ronda.actual)}</div>`;

  activarArrastre(mazo.querySelector('.mazo__actual .carta'));
  rellenarCola();   // se van pidiendo más mientras tanto
}

/**
 * Botones de la ronda (cambian según el tipo) y la barra de progreso.
 */
function dibujarBotones() {
  botones.innerHTML = ['izquierda', 'arriba', 'derecha'].map((direccion) => {
    const a = config().acciones[direccion];
    return `
      <button type="button" class="boton-match boton-match--${direccion}" data-direccion="${direccion}">
        <span class="boton-match__icono" aria-hidden="true">${a.icono}</span>
        ${a.texto}
      </button>`;
  }).join('');
}

function actualizarProgreso() {
  document.getElementById('barra').style.width = `${(ronda.cuenta / objetivo()) * 100}%`;
  document.getElementById('progreso-texto').textContent = config().progreso(ronda.cuenta);
  document.getElementById('deshacer').disabled = ronda.historial.length === 0;
  // "Ver mi match ya": solo en Match y a partir de 5 "me apetece"
  document.getElementById('ya').hidden = ronda.tipo !== 'match' || ronda.elegidas.length < MINIMO_PARA_MATCH;

  // Pista de cuándo llega el resultado (en las pruebas con usuarios
  // no se sabía cuándo aparecía el match)
  const faltan = MINIMO_PARA_MATCH - ronda.elegidas.length;
  document.getElementById('pista').textContent = ronda.tipo !== 'match' ? ''
    : faltan > 0
      ? `Elige ${faltan === 1 ? '1 película más' : `${faltan} películas más`} que te apetezca${faltan === 1 ? '' : 'n'} y podrás ver tu match.`
      : `Ya puedes ver tu match, o seguir eligiendo hasta ${OBJETIVO_MATCH} para afinarlo.`;
}

// --- Responder una carta -------------------------------------------------

/**
 * Responde la carta actual: la guarda en el perfil, actualiza la ronda,
 * la hace salir volando hacia su lado y enseña la siguiente.
 * @param {string} direccion - 'izquierda', 'arriba' o 'derecha'
 */
async function responder(direccion) {
  if (ronda.ocupada || !ronda.actual || ronda.terminada) return;
  ronda.ocupada = true;

  const carta = ronda.actual;
  const accion = config().acciones[direccion];

  try {
    // 1. Guardar en el perfil (y recordar cómo estaba, para deshacer)
    const antes = await ronda.estadoActual;
    if (accion.cambios) {
      await enviarApi(`/api/usuario/peliculas/${carta.id}`, 'PUT', accion.cambios);
    }

    // 2. Actualizar la ronda
    if (accion.cuenta) ronda.cuenta++;
    if (accion.elige || (ronda.tipo === 'gustos' && direccion === 'derecha')) ronda.elegidas.push(carta.id);
    if (accion.pasa) ronda.pasadas.push(carta.id);
    ronda.historial.push({ carta, accion, direccion, antes });

    // 3. La carta sale hacia su lado
    await animarSalida(direccion);
    actualizarProgreso();

    // 4. ¿Ronda terminada? Si no, la siguiente carta
    if (ronda.cuenta >= objetivo()) {
      terminar();
    } else {
      await siguienteCarta();
    }
  } catch (error) {
    mostrarError(mazo, error.message);
  } finally {
    ronda.ocupada = false;
  }
}

/**
 * Deshace la última respuesta: devuelve el perfil a como estaba y
 * vuelve a enseñar esa carta.
 */
async function deshacer() {
  const ultima = ronda.historial.pop();
  if (!ultima || ronda.ocupada) return;
  ronda.ocupada = true;

  try {
    const { carta, accion, direccion, antes } = ultima;

    // El perfil vuelve a estar como antes (solo los campos que cambiaron)
    if (accion.cambios) {
      const restaurar = {};
      for (const campo of Object.keys(accion.cambios)) restaurar[campo] = antes[campo];
      // Marcar como vista quita "pendiente": también se restaura
      if ('vista' in accion.cambios) restaurar.pendiente = antes.pendiente;
      await enviarApi(`/api/usuario/peliculas/${carta.id}`, 'PUT', restaurar);
    }

    // La ronda también vuelve atrás
    if (accion.cuenta) ronda.cuenta--;
    ronda.elegidas = ronda.elegidas.filter((id) => id !== carta.id);
    ronda.pasadas = ronda.pasadas.filter((id) => id !== carta.id);
    if (direccion) {
      // La carta actual vuelve a la cola y la deshecha pasa a ser la actual
      if (ronda.actual) {
        ronda.cola.unshift(ronda.actual);
        ronda.mostradas = ronda.mostradas.filter((id) => id !== ronda.actual.id);
      }
      ronda.cola.unshift(carta);
      ronda.mostradas = ronda.mostradas.filter((id) => id !== carta.id);
    }
    actualizarProgreso();
    await siguienteCarta();
  } finally {
    ronda.ocupada = false;
  }
}

/**
 * Hace salir la carta actual volando hacia su lado (si se puede animar).
 */
function animarSalida(direccion) {
  const carta = mazo.querySelector('.mazo__actual .carta');
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!carta || reducir) return Promise.resolve();

  const destinos = {
    izquierda: 'translate(-150%, 0) rotate(-20deg)',
    derecha: 'translate(150%, 0) rotate(20deg)',
    arriba: 'translate(0, -150%)',
  };
  carta.classList.add('carta--saliendo', `carta--${direccion}`);
  carta.style.transform = destinos[direccion];
  // Esperamos a que termine la animación (0,3 s, como en el CSS)
  return new Promise((resolver) => setTimeout(resolver, 300));
}

// --- Arrastrar la carta (ratón o dedo) -----------------------------------

/**
 * Permite arrastrar la carta. Mientras se arrastra, gira un poco y
 * aparece el sello del lado hacia el que va. Al soltarla:
 *   - si se ha movido lo suficiente, se responde hacia ese lado;
 *   - si no, vuelve a su sitio.
 * Los "pointer events" sirven a la vez para el ratón y para el dedo.
 */
function activarArrastre(carta) {
  if (!carta) return;
  let inicio = null;
  let dx = 0;
  let dy = 0;

  // Hacia dónde va según lo que se ha movido (o null si no basta)
  const direccionDe = () => {
    if (dx > UMBRAL_ARRASTRE) return 'derecha';
    if (dx < -UMBRAL_ARRASTRE) return 'izquierda';
    if (dy < -UMBRAL_ARRASTRE && Math.abs(dx) < UMBRAL_ARRASTRE) return 'arriba';
    return null;
  };

  carta.addEventListener('pointerdown', (evento) => {
    // Los botones de dentro (la onda de audio) no arrastran la carta
    if (evento.target.closest('button, a') || ronda.ocupada) return;
    inicio = { x: evento.clientX, y: evento.clientY };
    carta.setPointerCapture(evento.pointerId);
    carta.classList.add('carta--arrastrando');
  });

  carta.addEventListener('pointermove', (evento) => {
    if (!inicio) return;
    dx = evento.clientX - inicio.x;
    dy = evento.clientY - inicio.y;
    carta.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 20}deg)`;
    // Marca el sello del lado hacia el que va
    carta.dataset.hacia = direccionDe() || '';
  });

  const soltar = () => {
    if (!inicio) return;
    inicio = null;
    carta.classList.remove('carta--arrastrando');
    const direccion = direccionDe();
    dx = 0;
    dy = 0;
    if (direccion) {
      responder(direccion);
    } else {
      carta.style.transform = '';   // vuelve a su sitio
      carta.dataset.hacia = '';
    }
  };
  carta.addEventListener('pointerup', soltar);
  carta.addEventListener('pointercancel', soltar);
  // Evita que el navegador "arrastre" la imagen del póster por su cuenta
  carta.addEventListener('dragstart', (evento) => evento.preventDefault());
}

// --- Final de la ronda ---------------------------------------------------

/**
 * Termina la ronda: en "Tus gustos", un mensaje y los siguientes
 * pasos; en Match, pide el resultado y lo muestra.
 */
async function terminar() {
  ronda.terminada = true;
  document.getElementById('ronda').hidden = true;
  final.hidden = false;
  window.scrollTo(0, 0);

  if (ronda.tipo === 'gustos') {
    final.innerHTML = `
      <div class="match-listo">
        <p class="match-listo__icono" aria-hidden="true">🎬</p>
        <h1>¡Listo! Ya sabemos lo que te gusta</h1>
        <p class="match-portada__texto">Con tus respuestas ya podemos recomendarte películas por sus géneros, sus actores y sus voces.</p>
        <div class="match-final__acciones">
          <a class="boton boton--grande" href="index.html">Ver mis recomendaciones</a>
          <a class="boton boton--secundario boton--grande" href="match.html">Hacer un Match</a>
        </div>
      </div>
      ${htmlTira('Las que te gustan', ronda.elegidas)}`;
    return;
  }

  final.innerHTML = '<p class="resumen">Buscando tu match…</p>';
  try {
    const { principal, otras } = await enviarApi('/api/match/resultado', 'POST', {
      modo: ronda.modo,
      elegidas: ronda.elegidas,
      pasadas: ronda.pasadas,
    });
    final.innerHTML = htmlResultado(principal, otras);
    ponerFondo(principal.poster_path);
    activarResultado(principal);
  } catch (error) {
    mostrarError(final, error.message);
  }
}

/**
 * Corazones que suben detrás de "¡Es un match!" (solo decoran). Cada
 * uno sale de un sitio, con un tamaño y un retraso al azar; el CSS los
 * anima con esas variables.
 */
function htmlCorazones(cuantos = 16) {
  return Array.from({ length: cuantos }, () => {
    const x = Math.round(Math.random() * 100);
    const retraso = (Math.random() * 1.2).toFixed(2);
    const tamano = (0.75 + Math.random() * 1.25).toFixed(2);
    return `<span style="--x: ${x}%; --retraso: ${retraso}s; --tamano: ${tamano}rem">♥</span>`;
  }).join('');
}

/**
 * Tira de pósters pequeños de las películas de la ronda (las que te
 * apetecían o te gustan), enlazadas a su ficha.
 * @param {string} titulo
 * @param {number[]} ids
 * @param {number} [destacada] - id que se resalta (el match, si está)
 */
function htmlTira(titulo, ids, destacada) {
  const cartas = ids.map((id) => ronda.cartas.get(id)).filter(Boolean);
  if (cartas.length === 0) return '';
  return `
    <section class="bloque match-tira">
      <h2>${escapar(titulo)} <span class="match-tira__numero">${cartas.length}</span></h2>
      <ul class="match-tira__lista">
        ${cartas.map((c) => `
          <li class="${c.id === destacada ? 'match-tira__destacada' : ''}">
            <a href="pelicula.html?id=${c.id}" title="${escapar(c.titulo)}">${poster(c.poster_path, c.titulo, 'w185')}</a>
          </li>`).join('')}
      </ul>
    </section>`;
}

/**
 * La saga, en orden, cuando el match es la primera parte que falta por
 * ver: "Dune (2021) → Dune: Parte dos (2024) → Dune: Parte tres (2026)".
 * Las vistas llevan ✓ y la propuesta va resaltada.
 */
function htmlSaga(saga, actual) {
  const partes = saga.map((p) => {
    const texto = `${p.vista ? '✓ ' : ''}${escapar(p.titulo)} (${p.anio})`;
    return p.id === actual
      ? `<strong>${texto}</strong>`
      : `<a href="pelicula.html?id=${p.id}">${texto}</a>`;
  });
  return `<p class="match-resultado__saga"><span>La saga:</span> ${partes.join(' <span aria-hidden="true">→</span> ')}</p>`;
}

/**
 * Pantalla "¡Es un match!": la película principal, en grande, con su
 * motivo y sus botones; debajo, la ronda y otras que también encajan.
 */
function htmlResultado(p, otras) {
  return `
    <div class="match-celebracion">
      <div class="match-corazones" aria-hidden="true">${htmlCorazones()}</div>
      <p class="match-final__aviso">¡Es un match!</p>
    </div>
    <div class="match-resultado">
      <div class="match-resultado__poster">${poster(p.poster_path, p.titulo, 'w500')}</div>
      <div class="match-resultado__textos">
        <p class="match-resultado__antetitulo">Hoy deberías ver</p>
        <h1 class="match-resultado__titulo">${escapar(p.titulo)}</h1>
        <p class="carta__datos">${[p.anio, p.director && `Dirigida por ${p.director}`].filter(Boolean).map(escapar).join(' · ')}</p>
        ${p.generos ? `<ul class="carta__generos">${p.generos.split(', ').map((g) => `<li>${escapar(g)}</li>`).join('')}</ul>` : ''}
        ${p.elegida ? '<p class="match-resultado__elegida">♥ Es una de las que te apetecían</p>' : ''}
        <p class="match-resultado__motivo">${escapar(p.motivo)}.</p>
        ${p.saga ? htmlSaga(p.saga, p.id) : ''}
        <div class="match-final__acciones">
          <button type="button" class="boton boton--grande" id="guardar-pendiente">Guardar en pendientes</button>
          <a class="boton boton--secundario boton--grande" href="pelicula.html?id=${p.id}">Ver ficha</a>
          <a class="boton boton--secundario boton--grande" href="match.html">Otra ronda</a>
        </div>
        <p class="match-final__mensaje" id="mensaje-pendiente" role="status"></p>
      </div>
    </div>
    ${otras.length > 0
      ? `<section class="bloque">
           <h2>También encajan contigo</h2>
           <ul class="rejilla rejilla--pequena">${otras.map(tarjetaRecomendada).join('')}</ul>
         </section>`
      : ''}
    ${htmlTira('Tu ronda', ronda.elegidas, p.id)}`;
}

function activarResultado(principal) {
  document.getElementById('guardar-pendiente').addEventListener('click', async (evento) => {
    const boton = evento.currentTarget;
    boton.disabled = true;
    try {
      await enviarApi(`/api/usuario/peliculas/${principal.id}`, 'PUT', { pendiente: true });
      document.getElementById('mensaje-pendiente').textContent = 'Guardada en tus pendientes.';
    } catch (error) {
      boton.disabled = false;
      document.getElementById('mensaje-pendiente').textContent = error.message;
    }
  });
}

// --- Empezar -------------------------------------------------------------

async function empezar() {
  document.getElementById('portada').hidden = true;
  document.getElementById('ronda').hidden = false;
  document.getElementById('titulo-ronda').textContent = config().titulo;
  document.getElementById('saltar').hidden = ronda.tipo !== 'gustos';
  window.scrollTo(0, 0);   // la portada es larga: la ronda empieza arriba

  dibujarBotones();
  actualizarProgreso();
  mazo.innerHTML = '<p class="resumen">Cargando películas…</p>';
  try {
    await siguienteCarta();
  } catch (error) {
    mostrarError(mazo, error.message);
  }
}

async function iniciar() {
  cargarAbanico();

  const usuario = await obtenerUsuario();
  if (!usuario) {
    // Sin sesión: la misma portada, pero con "Entrar" en lugar de los modos
    document.getElementById('portada-texto').textContent =
      'Pasa películas, elige las que te apetecen y te diremos cuál deberías ver. '
      + 'Para guardar tus respuestas necesitas una cuenta.';
    document.getElementById('modos').hidden = true;
    document.getElementById('empezar').outerHTML =
      `<a class="boton boton--grande" href="${enlaceEntrar()}">Entrar o crear una cuenta</a>`;
    return;
  }

  // Botones de la ronda, deshacer, "ver mi match ya" y la onda de audio
  botones.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-direccion]');
    if (boton) responder(boton.dataset.direccion);
  });
  document.getElementById('deshacer').addEventListener('click', deshacer);
  document.getElementById('ya').addEventListener('click', () => {
    if (!ronda.ocupada) terminar();
  });
  activarAudios(mazo);

  // Teclado: flechas para responder y Z para deshacer
  document.addEventListener('keydown', (evento) => {
    if (document.getElementById('ronda').hidden || evento.target.closest('input, textarea')) return;
    if (TECLAS[evento.key]) {
      evento.preventDefault();
      responder(TECLAS[evento.key]);
    } else if (evento.key.toLowerCase() === 'z') {
      deshacer();
    }
  });

  // Primera ronda ("Tus gustos"): empieza directamente
  if (parametroUrl('ronda') === 'gustos') {
    ronda.tipo = 'gustos';
    ronda.modo = 'gustos';
    empezar();
    return;
  }

  // Rondas de Match: primero se elige el modo
  document.getElementById('empezar').addEventListener('click', () => {
    ronda.modo = document.querySelector('input[name="modo"]:checked').value;
    empezar();
  });
}

iniciar();
