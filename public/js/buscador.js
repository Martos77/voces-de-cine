// =====================================================================
// BUSCADOR GENERAL DE LA CABECERA (la lupa)
// =====================================================================
// Se carga en todas las páginas (lo importa sesion.js). Añade una lupa
// a la cabecera que abre un panel para buscar a la vez películas,
// personajes, voces en castellano y actores originales
// (GET /api/buscar). Cada resultado lleva a su ficha.
//
// Se añadió tras las pruebas con usuarios: desde una ficha había que
// volver atrás para encontrar un buscador.
// =====================================================================

import { pedirApi, escapar } from './comun.js';

// Espera tras la última tecla antes de buscar (para no pedir en cada letra)
const ESPERA_MS = 250;

// Nombre de cada tipo de resultado (el color lo pone el CSS, como en Conexiones)
const TIPOS = { pelicula: 'Película', personaje: 'Personaje', voz: 'Voz', actor: 'Actor original' };

function crearBuscador() {
  const cabecera = document.querySelector('.cabecera');
  const sesion = document.getElementById('sesion');
  if (!cabecera || !sesion) return;

  // Botón de la lupa, dentro del hueco de la sesión (a la izquierda)
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'cabecera__buscar';
  boton.setAttribute('aria-label', 'Buscar');
  boton.setAttribute('aria-expanded', 'false');
  boton.setAttribute('aria-controls', 'buscador-global');
  boton.title = 'Buscar películas, personajes y voces';
  boton.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>`;
  sesion.prepend(boton);

  // Panel con el campo y los resultados
  const panel = document.createElement('div');
  panel.className = 'buscador-global';
  panel.id = 'buscador-global';
  panel.hidden = true;
  panel.innerHTML = `
    <form class="buscador-global__form" role="search">
      <label class="visualmente-oculto" for="buscador-global-texto">Buscar en Voces de Cine</label>
      <input id="buscador-global-texto" type="search" autocomplete="off"
             placeholder="Película, personaje, voz o actor…">
    </form>
    <p class="buscador-global__estado" aria-live="polite"></p>
    <ul class="buscador-global__lista"></ul>
    <a class="buscador-global__catalogo" hidden></a>`;
  cabecera.appendChild(panel);

  const campo = panel.querySelector('input');
  const estado = panel.querySelector('.buscador-global__estado');
  const lista = panel.querySelector('.buscador-global__lista');
  const enlaceCatalogo = panel.querySelector('.buscador-global__catalogo');
  let temporizador = null;
  let ultima = '';

  function abrir() {
    panel.hidden = false;
    boton.setAttribute('aria-expanded', 'true');
    campo.focus();
  }

  function cerrar(devolverFoco = false) {
    panel.hidden = true;
    boton.setAttribute('aria-expanded', 'false');
    if (devolverFoco) boton.focus();
  }

  async function buscar() {
    const texto = campo.value.trim();
    ultima = texto;

    if (texto.length < 2) {
      lista.innerHTML = '';
      estado.textContent = texto ? 'Escribe al menos dos letras.' : '';
      enlaceCatalogo.hidden = true;
      return;
    }

    estado.textContent = 'Buscando…';
    try {
      const resultados = await pedirApi(`/api/buscar?texto=${encodeURIComponent(texto)}`);
      if (texto !== ultima) return;   // ya se ha escrito otra cosa

      estado.textContent = resultados.length === 0
        ? `No hay resultados para «${texto}».`
        : `${resultados.length} resultado${resultados.length === 1 ? '' : 's'}`;
      lista.innerHTML = resultados.map((r) => `
        <li>
          <a class="buscador-global__resultado" href="${r.enlace}">
            <span class="buscador-global__tipo buscador-global__tipo--${r.tipo}">${TIPOS[r.tipo]}</span>
            <span class="buscador-global__nombre">${escapar(r.nombre)}</span>
            <span class="buscador-global__detalle">${escapar(r.detalle)}</span>
          </a>
        </li>`).join('');

      // Siempre se puede seguir en el catálogo, con sus filtros
      enlaceCatalogo.href = `catalogo.html?texto=${encodeURIComponent(texto)}`;
      enlaceCatalogo.textContent = `Ver todas las películas con «${texto}» en el catálogo →`;
      enlaceCatalogo.hidden = false;
    } catch (error) {
      estado.textContent = error.message;
    }
  }

  boton.addEventListener('click', () => (panel.hidden ? abrir() : cerrar()));

  campo.addEventListener('input', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(buscar, ESPERA_MS);
  });

  // Intro: abre el primer resultado (o el catálogo si no hay)
  panel.querySelector('form').addEventListener('submit', (evento) => {
    evento.preventDefault();
    const primero = lista.querySelector('a');
    if (primero) window.location.href = primero.href;
    else if (campo.value.trim()) window.location.href = `catalogo.html?texto=${encodeURIComponent(campo.value.trim())}`;
  });

  // Escape cierra; un clic fuera del panel, también
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && !panel.hidden) cerrar(true);
  });
  document.addEventListener('click', (evento) => {
    if (!panel.hidden && !panel.contains(evento.target) && !boton.contains(evento.target)) cerrar();
  });
}

crearBuscador();
