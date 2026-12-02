=============
VOCES DE CINE
=============

Diseño y desarrollo de una plataforma web para el descubrimiento de películas a través del doblaje

Trabajo Final de Grado · Grado en Técnicas de Interacción Digital y Multimedia (UOC)
Área: Desarrollo Web · Autor: Eric Martos Garcia · Tutor: Mikel Zorrita Berasategui

Aplicación publicada: https://vocesdecine.alwaysdata.net
Código fuente: https://github.com/Martos77/voces-de-cine
Prototipo en Figma: prototipo navegable (https://www.figma.com/proto/xboMmiGp0zxygVRGUQ0Mbh/Untitled?node-id=4-183&starting-point-node-id=4%3A183&t=MWlqvwSxCgcomn5C-1) · diseño (https://www.figma.com/design/xboMmiGp0zxygVRGUQ0Mbh/Untitled?node-id=0-1&t=chH9tM9bxcPATUtU-1)

DESCRIPCIÓN
-----------

Voces de Cine es una aplicación web para descubrir películas a partir de su doblaje al castellano. Además de la información general de cada película, muestra qué profesional del doblaje pone voz a cada personaje y permite moverse entre películas, personajes, actores originales y actores de doblaje: si te gusta una voz, puedes encontrar todas las películas en las que la has oído.

La información cinematográfica general (títulos, sinopsis, pósteres, repartos) se obtiene de la API de TMDB, y los datos de doblaje se cargan desde archivos CSV elaborados a partir de eldoblaje.com.

FUNCIONALIDADES (ESTADO EN LA PEC 3)
------------------------------------

Descubrir películas y voces
  - Catálogo con búsqueda por título, filtros (género, años, duración, valoración, director, actor original, solo con doblaje), ordenación y paginación.
  - Búsqueda en TMDB de películas que no están en el catálogo e importación automática al abrirlas.
  - Ficha de película con el reparto presentado como un guion de doblaje (personaje · actor original · voz en castellano), fragmentos de audio para comparar la voz original con la doblada y la sección «Con las mismas voces».
  - Buscador de voces: profesionales del doblaje por nombre o por personaje.
  - Ficha del actor de doblaje: trayectoria, personajes destacados, actores a los que dobla habitualmente y filmografía.
  - Ficha del actor original con sus voces en castellano.
  - Conexiones: grafo interactivo (D3.js) que muestra cómo se relacionan voces, películas, actores y personajes, con buscador y exploración paso a paso.

Usuarios y recomendaciones
  - Registro e inicio de sesión con contraseña cifrada y sesiones guardadas en la base de datos.
  - Perfil: películas favoritas, pendientes y vistas, valoraciones (1–5), voces favoritas, cambio de datos y eliminación de la cuenta.
  - Recomendaciones personalizadas en el inicio y en el perfil, calculadas a partir de las voces, los actores y los géneros de lo que le gusta al usuario, con el motivo de cada recomendación.
  - Match: descubrir películas con cartas que se deslizan (ratón, dedo o teclado).
    - Tus gustos: primera ronda al crear la cuenta (👍 Me gusta · 👎 No me gusta · No la he visto) para que las recomendaciones funcionen desde el primer día.
    - Rondas de Match (todas las películas o solo las no vistas): ♥ Me apetece · ✓ La he visto · ✕ Paso. Con 20 «me apetece» (o antes, desde 5) muestra la película que mejor conecta con todas las elegidas y explica por qué.

CAMBIOS RESPECTO A LA PEC 2
---------------------------

  - Antes: Diseño visual provisional. Ahora: Diseño definitivo según el prototipo de Figma y la guía de estilo (tema oscuro, violeta, tipografía Inter), con una capa final de acabado (cabecera de cristal, brillos y animaciones suaves).
  - Antes: Sin usuarios. Ahora: Registro, inicio de sesión, perfil, favoritas, pendientes, vistas, valoraciones y voces favoritas.
  - Antes: Sin recomendaciones. Ahora: Recomendaciones personalizadas con su motivo.
  - Antes: Sin buscador de voces. Ahora: Página Voces.
  - Antes: Propuesta de visualización en grafo. Ahora: Conexiones: grafo interactivo con D3.js.
  - Antes: Solo texto en el reparto. Ahora: Audios de la voz original y la doblada en algunos personajes.
  - Nuevo: Match: descubrimiento con cartas y ronda inicial de gustos.
  - Antes: Funcionaba solo en local. Ahora: Desplegada en alwaysdata.
  - Nuevo: Revisión técnica: npm audit sin vulnerabilidades y Lighthouse con 100 en accesibilidad.

Durante la PEC 3 se descartó el análisis de «voces similares» (comparar timbres de voz) por su complejidad técnica; su papel de descubrimiento lo cubren las secciones «Con las mismas voces», Conexiones y Match.

TECNOLOGÍAS
-----------

  - Frontend: HTML, CSS y JavaScript (módulos ES, sin frameworks)
  - Visualización: D3.js (https://d3js.org/) 7.9.0 (cargado desde cdnjs)
  - Backend: Node.js + Express 5
  - Base de datos: MySQL / MariaDB (XAMPP en local, MariaDB en alwaysdata)
  - Datos externos: API de TMDB (v3)
  - Librerías de Node: mysql2, express-session, express-mysql-session, bcryptjs, dotenv, csv-parse

REQUISITOS PREVIOS
------------------

  - Node.js (https://nodejs.org/) 18 o superior (incluye npm).
  - XAMPP (https://www.apachefriends.org/) o cualquier servidor MySQL / MariaDB.
  - Una clave de la API de TMDB (gratuita): https://www.themoviedb.org/settings/api. Solo hace falta para buscar e importar películas nuevas; el catálogo incluido funciona sin ella.

INSTALACIÓN Y PUESTA EN MARCHA
------------------------------

1. Descargar el proyecto e instalar las dependencias

    git clone https://github.com/Martos77/voces-de-cine.git
    cd voces-de-cine
    npm install

2. Crear la base de datos

  a) Arranca MySQL desde el panel de XAMPP.
  b) Abre phpMyAdmin (http://localhost/phpmyadmin).
  c) Elige una de estas dos opciones:
     - Con datos (recomendado): crea una base de datos llamada voces_de_cine, selecciónala e importa database/voces_de_cine.sql. Incluye todas las tablas, el catálogo, los doblajes y los audios (sin ningún usuario). Con esta opción no hace falta el paso 3.
     - Vacía: importa, en este orden, database/schema.sql (crea la base de datos voces_de_cine y sus tablas), database/audios.sql y database/match.sql (con la base de datos voces_de_cine seleccionada).

La tabla de sesiones (sessions) no hace falta crearla: la aplicación la crea sola al arrancar.

3. Cargar los datos (solo si has creado la base de datos vacía)

Primero completa el paso 4 (el archivo .env con la clave de TMDB) y después:

    npm run importar-populares -- 50   # catálogo general: películas más conocidas de TMDB (50 páginas ≈ 1.000)
    npm run importar                   # doblajes de data/doblajes.csv
    npm run importar-audios            # audios de data/audios.csv (los .mp3 ya están en public/audio/)

Si una película del CSV ya estaba en la base de datos, npm run importar -- --actualizar completa su reparto.

4. Configurar las variables de entorno

Copia el archivo .env.example, renómbralo a .env y completa los valores:

    PORT=3000
    DB_HOST=127.0.0.1
    DB_PORT=3306
    DB_USER=root
    DB_PASSWORD=
    DB_NAME=voces_de_cine
    TMDB_API_KEY=tu_clave_de_tmdb
    SESSION_SECRET=una_cadena_larga_y_aleatoria

SESSION_SECRET firma las cookies de sesión y es obligatoria (sin ella el servidor no arranca). Se puede generar una con:

    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

NOTA: El archivo .env contiene datos privados y no se incluye en el repositorio.

5. Arrancar la aplicación

    npm start        # modo normal
    npm run dev      # modo desarrollo: se reinicia al guardar cambios

Abre http://localhost:3000 en el navegador. Para probar las funciones de usuario, crea una cuenta desde «Entrar»: te llevará directamente a la ronda «Tus gustos» de Match.

SCRIPTS DISPONIBLES
-------------------

  - npm start: Arranca el servidor.
  - npm run dev: Arranca el servidor y lo reinicia automáticamente al modificar el código.
  - npm run importar: Importa los doblajes de data/doblajes.csv, completando la información con TMDB.
  - npm run importar-populares -- N: Importa las películas más conocidas de TMDB (N páginas de 20; por defecto 20).
  - npm run importar-audios: Asocia los audios de data/audios.csv a sus personajes.

FORMATO DE LOS CSV
------------------

data/doblajes.csv (separado por comas o punto y coma; las líneas que empiezan por # son comentarios):

    tmdb_id,personaje,actor_original,actor_doblaje
    862,Woody,Tom Hanks,Óscar Barberán

  - tmdb_id: Identificador de la película en TMDB (aparece en la URL de la película en themoviedb.org).
  - personaje: Nombre del personaje en castellano (sin comas ni comillas).
  - actor_original: Nombre del actor original, tal como aparece en TMDB.
  - actor_doblaje: Nombre del actor o actriz de doblaje.

data/audios.csv:

    tmdb_id, personaje, actor_original, version, archivo
    862, Woody, Tom Hanks, original, toy-story_woody_original.mp3

version es original o castellano, y archivo es el nombre del .mp3 dentro de public/audio/.

ESTRUCTURA DEL PROYECTO
-----------------------

    voces-de-cine/
    ├── data/                       # Datos de doblaje y de audios (CSV)
    ├── database/
    │   ├── schema.sql              # Estructura: catálogo, doblajes y usuarios
    │   ├── audios.sql              # Tabla de audios
    │   ├── match.sql               # Columnas de Match (interes y gusto)
    │   └── voces_de_cine.sql       # Copia completa de la base de datos con datos
    ├── public/                     # Frontend (archivos estáticos)
    │   ├── index.html              # Inicio: recomendaciones, destacadas y voces
    │   ├── catalogo.html           # Catálogo con filtros
    │   ├── pelicula.html           # Ficha de película
    │   ├── voces.html              # Buscador de voces
    │   ├── actor-doblaje.html      # Ficha del actor de doblaje
    │   ├── actor-original.html     # Ficha del actor original
    │   ├── conexiones.html         # Grafo de conexiones
    │   ├── match.html              # Match
    │   ├── entrar.html             # Registro e inicio de sesión
    │   ├── perfil.html             # Perfil del usuario
    │   ├── audio/                  # Fragmentos de voz (.mp3)
    │   ├── css/estilos.css         # Estilos (organizados por secciones)
    │   └── js/                     # Un archivo por página + comun.js y sesion.js
    ├── scripts/                    # Scripts de importación de datos
    ├── src/                        # Backend
    │   ├── server.js               # Punto de entrada del servidor
    │   ├── config/                 # Conexión a MySQL y sesiones
    │   ├── middleware/             # requiereSesion (rutas solo para usuarios)
    │   ├── routes/                 # Rutas de la API
    │   ├── models/                 # Consultas a la base de datos
    │   ├── services/               # Conexión con TMDB e importación
    │   └── utils/                  # Validación y lectura de parámetros
    ├── .env.example
    ├── package.json
    ├── README.md
    └── README.txt

El backend se organiza en tres partes: las rutas reciben las peticiones y validan los datos, los modelos consultan la base de datos y los servicios se comunican con TMDB.

API
---

  - GET /api/peliculas · /api/peliculas/:id · /api/peliculas/:id/voces-compartidas: Catálogo, ficha y películas con las mismas voces
  - GET /api/generos: Géneros para los filtros
  - GET /api/actores-doblaje · /api/actores-doblaje/:id · /api/actores-originales/:id: Buscador de voces y fichas de actores
  - GET /api/tmdb/buscar · POST /api/tmdb/importar/:tmdbId: Búsqueda e importación desde TMDB
  - GET /api/conexiones · /api/conexiones/buscar: Datos del grafo y buscador de Conexiones
  - POST /api/auth/registro · /login · /logout · GET /api/auth/yo: Cuenta y sesión
  - /api/usuario/...: Estado de cada película y voz, perfil, recomendaciones, datos y cuenta (requiere sesión)
  - POST /api/match/cartas · /api/match/resultado: Cartas de cada ronda y resultado de Match (requiere sesión)

MODELO DE DATOS
---------------

  - Catálogo y doblaje: peliculas, generos, peliculas_generos, actores_originales, actores_doblaje, personajes (relaciona cada película con su actor original), doblajes (asocia cada personaje con su voz en castellano) y audios (fragmentos de voz de cada personaje).
  - Usuarios: usuarios, usuarios_peliculas (vista, favorita, pendiente, valoración y respuestas de Match) y usuarios_voces (voces favoritas).
  - Sesiones: sessions, creada y gestionada por express-mysql-session.

SEGURIDAD
---------

  - Consultas SQL parametrizadas y lista blanca para la ordenación (protección frente a inyección SQL).
  - Escapado del contenido antes de insertarlo en el HTML (protección frente a XSS).
  - Contraseñas cifradas con bcrypt; nunca se guardan ni se devuelven en claro.
  - Cookie de sesión httpOnly, sameSite=lax y secure en HTTPS, firmada con SESSION_SECRET.
  - Rutas de usuario protegidas en el servidor (requiereSesion) y validación de todos los datos que llegan a la API.
  - Claves y credenciales en variables de entorno, fuera del código.
  - Dependencias revisadas con npm audit (0 vulnerabilidades). La copia antigua de mysql2 que traía express-mysql-session se sustituye con overrides en package.json, sin usar --force, que habría bajado la librería de sesiones a una versión incompatible.

ACCESIBILIDAD Y ADAPTACIÓN AL MÓVIL
-----------------------------------

  - Lighthouse: 100 en accesibilidad en todas las páginas.
  - HTML semántico, textos alternativos, etiquetas en los formularios, aria-live en los contenidos que cambian y foco visible.
  - Todo se puede usar con el teclado, incluido Match (← ↑ → y Z para deshacer).
  - Se respeta la preferencia del sistema «reducir movimiento» (sin animaciones).
  - Diseño adaptado a móvil, tableta y ordenador, sin desplazamiento horizontal.

DESPLIEGUE
----------

La aplicación está publicada en alwaysdata (https://www.alwaysdata.com) (plan gratuito), que ofrece Node.js y MariaDB en el mismo servicio:

  - Servidor: sitio de tipo Node.js que ejecuta node src/server.js. La plataforma indica la IP y el puerto mediante las variables de entorno IP y PORT.
  - Base de datos: MariaDB, gestionada con phpMyAdmin.
  - Configuración: archivo .env en el servidor con los datos de la base de datos, la clave de TMDB y SESSION_SECRET (no se incluye en el repositorio).
  - Actualización:
      1. Subir los cambios a GitHub (git push).
      2. En el servidor, por SSH: git pull (y npm ci si han cambiado las dependencias; npm run importar o npm run importar-audios si hay datos nuevos).
      3. Si hay cambios en la base de datos, ejecutar el .sql correspondiente en phpMyAdmin antes de reiniciar.
      4. Reiniciar el sitio desde el panel de alwaysdata.

CRÉDITOS Y RECURSOS DE TERCEROS
-------------------------------

  - TMDB (https://www.themoviedb.org/)
      Uso: Datos de películas, repartos, pósteres y fotos.
      Licencia: Uso según sus condiciones de la API, con la atribución obligatoria.
  - eldoblaje.com (https://www.eldoblaje.com/)
      Uso: Fuente de los datos de doblaje (copiados a mano en los CSV).
      Licencia: Datos citados como fuente.
  - D3.js (https://d3js.org/) 7.9.0
      Uso: Grafo de Conexiones.
      Licencia: ISC.
  - Inter (https://rsms.me/inter/) (Google Fonts)
      Uso: Tipografía.
      Licencia: SIL Open Font License 1.1.
  - Fragmentos de audio
      Uso: Comparación de voz original y doblada.
      Licencia: Fragmentos breves de las películas citadas, propiedad de sus titulares, usados con fines educativos y de cita.
  - Express, mysql2, express-session, express-mysql-session, csv-parse
      Uso: Backend.
      Licencia: MIT.
  - bcryptjs · dotenv
      Uso: Cifrado de contraseñas · variables de entorno.
      Licencia: BSD-3-Clause · BSD-2-Clause.

Este producto utiliza la API de TMDB, pero no está respaldado ni certificado por TMDB.

Proyecto académico sin finalidad comercial.
