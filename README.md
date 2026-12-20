# Nexo CRM — Primera versión (modo demostración local)

## ¿Qué es este proyecto?

Nexo CRM es una aplicación web tipo CRM (Customer Relationship Management,
en español: gestión de relaciones con clientes) construida desde cero.

Su propósito es ayudar a una empresa a **centralizar** en un solo lugar:

- La información de sus clientes y prospectos (**contactos**).
- Las **conversaciones** que mantiene con ellos por distintos canales.
- Las **oportunidades comerciales** (ventas en curso) y su etapa.
- **Indicadores básicos** del estado del negocio (panel general).

Los datos viven en **Supabase** (proyecto `nexo-ci`, tablas relacionales
contactos/conversaciones/mensajes/oportunidades) cuando están configuradas
las variables de entorno; sin ellas, la app usa LocalStorage como respaldo.
El encabezado muestra siempre el modo activo (“Demo · datos en Supabase” o
“Modo demostración local”).

Los canales (WhatsApp, Instagram, Facebook, Telegram, web, n8n) y la IA
los implementa el **servidor** de la carpeta `server/` (webhooks firmados,
API REST con permisos, MCP y asistente que solo responde con datos del
CRM). En el sitio estático publicado esos canales siguen simulados hasta
desplegar el servidor y poner tus credenciales — el panel
**Integraciones** muestra el estado real de cada uno, sin botones falsos.

---

**Repositorio en GitHub:** https://github.com/drvicare-crypto/nexo-crm

**Sitio en vivo (GitHub Pages):** https://drvicare-crypto.github.io/nexo-crm/
— cualquier persona puede abrirlo en su navegador sin instalar nada; los
datos se comparten desde Supabase (los cambios de una visita los ven las
demás al recargar). La aplicación también se puede ejecutar localmente con
`npm.cmd run dev`, como se explica más abajo.

---

## ¿Qué problema resuelve?

Sin un CRM, la información de clientes queda repartida entre teléfonos,
libretas, correos y memoria de cada vendedor: se pierden seguimientos, nadie
sabe quién respondió un mensaje o en qué etapa está una venta.

Nexo CRM, aun en su versión local, ya permite ver todo junto, dar seguimiento
a conversaciones y mover oportunidades comerciales entre etapas, con
indicadores que se actualizan solos a partir de los datos reales guardados.

---

## Tecnologías utilizadas

| Tecnología | Para qué se usa aquí |
| --- | --- |
| **React 19** | Construir la interfaz por componentes |
| **TypeScript** | Validar la forma de los datos (modelos con tipos) |
| **Vite 8** | Ejecutar y compilar la aplicación rápidamente |
| **CSS** (sin librerías externas) | Diseño sobrio azul oscuro + acento, adaptable a móvil y escritorio |
| **LocalStorage** | Guardar los datos en el navegador entre visitas |

No se instalaron librerías adicionales: solo lo indispensable.

---

## Cómo está organizado

```
nexo-crm/
├── index.html                  ← Página principal (título en español)
├── package.json                ← Dependencias y comandos del proyecto
└── src/
    ├── main.tsx                ← Punto de entrada (monta la app)
    ├── App.tsx                 ← Orquesta los módulos y los mensajes "toast"
    ├── styles.css              ← Todos los estilos visuales
    ├── types/
    │   └── models.ts           ← Modelos: Contact, Conversation, Message, Opportunity
    ├── data/
    │   └── seed.ts             ← Datos ficticios iniciales (12 / 10 / 8)
    ├── services/
    │   ├── storage.ts          ← Persistencia en LocalStorage (con respaldo ante errores)
    │   ├── validation.ts       ← Reglas de validación (campos obligatorios, correo duplicado…)
    │   └── statistics.ts       ← Cálculo de indicadores del panel (sin números inventados)
    ├── hooks/
    │   └── useCrmData.ts       ← Lógica del negocio: crear, editar, responder, mover…
    ├── utils/
    │   └── format.ts           ← Formato de fechas y pesos mexicanos, generar ids
    └── components/
        ├── Layout.tsx          ← Menú lateral + encabezado + insignia de demostración
        ├── Dashboard.tsx       ← Módulo 1: Panel general
        ├── Contacts.tsx        ← Módulo 2: Gestión de contactos
        ├── Conversations.tsx   ← Módulo 3: Bandeja de conversaciones (3 columnas)
        ├── Pipeline.tsx        ← Módulo 4: Tablero de oportunidades por etapa
        ├── Badges.tsx          ← Etiquetas de estado / prioridad / canal
        └── Toast.tsx           ← Mensajes temporales de éxito o error
```

**Idea importante:** la interfaz (componentes) nunca habla directamente con
`localStorage`. Pasa por el servicio `storage.ts`. En una etapa futura se
puede sustituir ese servicio por una base de datos real sin reescribir las
pantallas.

### Relaciones entre datos

- Un **contacto** puede tener varias **conversaciones** y varias **oportunidades**
  (se enlazan con `contactId`).
- Una **conversación** tiene varios **mensajes** (enviados por el contacto o por “tú”).
- Ninguna entidad copia los datos de otra: todo se enlaza por identificador único.

---

## Cómo iniciar la aplicación

### Requisitos

- **Node.js LTS** instalado (verifica con `node -v` y `npm -v`).
  - Nota para esta máquina (Windows / PowerShell): tras instalar Node.js con
    winget, PowerShell puede bloquear `npm.ps1`. En ese caso usa **`npm.cmd`**
    en lugar de `npm` (ejemplo: `npm.cmd run dev`). No requiere permisos de
    administrador.

### Comandos exactos

Desde la carpeta del proyecto (`nexo-crm`), en PowerShell:

```powershell
npm.cmd install     # solo la primera vez: descarga las dependencias
npm.cmd run dev     # inicia la aplicación en modo desarrollo
```

Luego abre en tu navegador:

```
http://localhost:5173/
```

> Si la terminal muestra otra dirección (por ejemplo el puerto 5173 ocupado),
> usa la dirección exacta que imprima Vite.

### Otros comandos útiles

```powershell
npm.cmd run build   # compila la versión final (verifica que no haya errores)
npm.cmd run lint    # revisa el código en busca de problemas comunes
npm.cmd run preview # sirve la versión compilada para revisarla
```

---

## Cómo conservar y consultar la información

- Todo se guarda automáticamente en el **LocalStorage** del navegador, en la
  clave `nexo-crm-data-v1`, cada vez que creas, editas, respondes o mueves
  algo. Al recargar o cerrar y volver a abrir, tus cambios siguen ahí.
- Los **datos de demostración** (12 contactos, 10 conversaciones y 8
  oportunidades ficticias) se cargan **solo la primera vez**. Nunca reemplazan
  tus registros.
- Si leer los datos guardados fallara, la app **no los borra**: guarda una
  copia de respaldo en la clave `nexo-crm-data-v1-respaldo-error` y muestra un
  aviso en pantalla.
- Para volver a empezar de cero: borra los datos del sitio en tu navegador
  (o ejecuta `localStorage.removeItem('nexo-crm-data-v1')` en la consola del
  navegador) y recarga; se sembrarán nuevamente los datos de ejemplo.
- Los datos son **por navegador y por equipo**: no se comparten con otras
  personas ni se sincronizan en la nube.

---

## Modo Supabase (opcional): datos compartidos en la nube

Estado de la conexión: proyecto de Supabase `nexo-ci` con la integración
de GitHub habilitada (repositorio `drvicare-crypto/nexo-crm`, rama de
producción `main`, directorio de trabajo `.`); cada cambio en `main`
despliega sus migraciones a Supabase. La aplicación ya está conectada:
en local mediante `.env.local` y en el sitio publicado mediante variables
del repositorio; un cambio hecho en un origen se refleja en el otro al
recargar (verificado).

Por defecto la app usa LocalStorage (cada navegador con su copia). Si se
definen las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`, los
datos se guardan en **Supabase** y son los mismos para todas las visitas
(al recargar se ven los cambios de otras personas; no hay actualización en
tiempo real todavía).

La base de datos es **relacional**, con las tablas `contacts`,
`conversations`, `messages` y `opportunities` (creadas por la migración
`supabase/migrations/20261220171401_tablas_crm.sql`, generada con
Supabase CLI; copia de referencia en `supabase/schema.sql`).

Pasos con la terminal (requieren tu cuenta de Supabase):

1. Crea el proyecto en https://supabase.com/dashboard (gratis) y espera a
   que termine de aprovisionarse.
2. Inicia sesión del CLI en TU terminal: `npx supabase login` (se abre el
   navegador; pegas el token solo en tu terminal, nunca en un chat).
3. Con el proyecto enlazado, aplica la migración:
   `npx supabase migration up --remote` (o `npx supabase db query --remote -f supabase/schema.sql`).
4. Copia la URL del proyecto y la clave **pública** (anon/publishable) en
   `.env.local` — ver `.env.example`. Nunca se usa la clave
   `service_role`/secreta en el navegador.

- En local: valores en `.env.local` (ignorado por Git) y reiniciar `npm.cmd run dev`.
- En el sitio publicado (GitHub Pages): mismos valores como variables del
  repositorio en GitHub → Settings → Secrets and variables → Actions →
  Variables; el despliegue automático las inyecta al compilar.

> Nota de seguridad: en esta fase las tablas permiten acceso anónimo porque la
> app aún no tiene usuarios. Es para aprender/compartir la demo, no para
> datos reales de clientes.

---

## Cómo comprobar que funciona

1. **Panel general:** deben verse 6 indicadores calculados desde los datos
   (con los datos iniciales: 12 contactos, 4 conversaciones abiertas, 3
   pendientes, 3 resueltas, 6 oportunidades activas y $303,500 MXN).
2. **Contactos:** crea uno nuevo (prueba también un correo ya existente: debe
   mostrar el error de duplicado) y edita un campo, por ejemplo el teléfono.
3. **Conversaciones:** abre una conversación, escribe una respuesta y pulsa
   “Guardar respuesta simulada”. Debe aparecer en el historial con su fecha y
   hora. Cambia también el estado y la prioridad.
4. **Nueva conversación:** créala asociada a un contacto existente.
5. **Pipeline:** crea una oportunidad y muévela de etapa con su selector
   (p. ej. de “Nuevo prospecto” a “Ganado”).
6. **Panel general:** los indicadores deben haber cambiado solos.
7. **Persistencia:** recarga la página (F5) y verifica que todo sigue igual.

---

## Limitaciones de esta versión

- En el sitio publicado (estático), los canales siguen **simulados**:
  ningún mensaje sale al exterior desde el navegador. Los webhooks y
  envíos reales viven en `server/` y se activan desplegando ese servidor
  (HTTPS pública) con tus credenciales de cada plataforma.
- No hay usuarios ni contraseñas ni pagos; las tablas tienen políticas
  RLS de demostración (acceso anónimo de lectura/escritura solo a las
  tablas del CRM). No usar con datos reales de clientes todavía.
- Sin variables de Supabase, los datos son locales por navegador; con
  ellas, son compartidos en la nube (sin actualización en tiempo real:
  se ven al recargar).
- No hay eliminación de registros (a propósito, en esta fase de aprendizaje
  se prefirió conservar todo; se puede evaluar después).

---

## Qué se agregará posteriormente (etapas futuras)

- Desplegar `server/` en un servicio con HTTPS (Render/Fly/VPS) y poner
  las credenciales reales de Telegram, Meta y un proveedor de IA.
- Usuarios con acceso (autenticación) y permisos por usuario en la API.
- Envío de correo por SMTP y recepción con un proveedor de correo.
- Actualización en tiempo real (Supabase Realtime) y adjuntos.
- Mejoras del pipeline (arrastrar tarjetas, historial de cambios) y reportes.

Hoy **no** existe ningún botón que pretenda conectarse a esos servicios sin
tenerlos configurados: cada panel muestra su estado real y qué falta.

---

## Verificaciones realizadas al entregar esta versión

- `npm run build` ✅ compilación sin errores.
- `npm run lint` ✅ sin advertencias.
- Prueba en navegador real (automatizada): navegación por los 4 módulos,
  alta y edición de contacto, bloqueo de correo duplicado, respuesta simulada
  guardada, conversación nueva, oportunidad creada y movida a “Ganado”,
  indicadores del panel actualizados y persistencia tras recargar ✅.
  Los datos de prueba usados en esa verificación se limpiaron después.
- **Supabase real:** cambio en local visible en el sitio publicado tras
  recargar (y reversión verificada) ✅.
- **Servidor (`server/`):** compilación ✅; API con claves por permiso
  (401 sin clave, 403 solo-lectura, 503 honesto sin Supabase/IA) ✅;
  lectura real contra Supabase (estadísticas) ✅; normalización de
  Telegram/WhatsApp/Messenger ✅; handshake MCP con 11 herramientas ✅.
  Pendiente de credenciales tuyas: envío real por cada canal y
  respuestas de IA de proveedores (sin claves devuelve 503).
