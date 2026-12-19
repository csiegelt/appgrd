# Seguimiento de citas en Covadonga

En Proyecto, elige **Covadonga · Encuesta e indicadores**. También puedes abrir
`/manual/covadonga/index.html` en el servidor de la app. El modo de prueba usa
solo ejemplos en memoria y descarta los cambios al salir.

## Recepción

La app abre en **Agenda**. El menú tiene cuatro pestañas: **Agenda**,
**Indicadores**, **Consolidado mensual** y **Configuración**. La encuesta no tiene pestaña propia:
se completa en la tarjeta de cada paciente. El trabajo del día tiene tres pasos:
ingresar a los pacientes, confirmar las citas y registrar la encuesta de quienes
no asisten.
La agenda guarda solo los datos del paciente y la cita. El estado final se
registra únicamente en la encuesta.

1. Al abrir la página, la app se conecta sola a Supabase (no pide clave) y
   carga la lista del día. Mientras espera la respuesta, la lista y los
   indicadores muestran bloques grises animados (skeleton) en lugar de los datos.
   Si aparece «Sin conexión con Supabase», revisa la
   red y la sesión de la CLI y pulsa **Reintentar**. Elige el día de las citas
   (por omisión, hoy en Chile), un código estable de agenda o box, una
   especialidad y, si quieres, el **profesional** de esa agenda. La lista de
   profesionales se filtra por la especialidad; al elegir uno, la especialidad
   se ajusta a la suya. **Abrir día** vuelve a consultar la lista.
   Revisa la fecha porque la tabla de Medilink puede venir sin ella.
2. Al iniciar el día, en Medilink selecciona la tabla de Hora a Situación y copia
   con Ctrl+C. Pega en **Pegar tabla o texto** con Ctrl+V. Se admiten tablas del
   navegador, texto tabulado, líneas partidas y tablas Markdown con enlaces. Si
   escribes manualmente, pulsa **Leer texto**. Cada registro empieza con la hora.
   Por ejemplo, `09:15 Nombre de prueba | No asiste`. Máximo 100 citas por
   pegado. Cada pegado se suma a las filas en revisión y nunca reemplaza las
   anteriores. **Descartar lectura** las quita todas.
3. También puedes pegar o subir una captura de hasta 50 filas. Recorta la tabla
   alineada, con las líneas horizontales y las cinco columnas, sin márgenes.
   El lector usa proporciones y colores de esa vista. El texto copiado conserva
   mejor los dígitos. La lectura ocurre en el navegador. No se suben
   las imágenes, los enlaces ni el texto original.
4. Comprueba las filas y corrige nombres, hora, RUT y teléfonos con Medilink.
   Puedes dejar en blanco los contactos que no puedas verificar. El control del
   dígito verificador y del formato de hasta tres teléfonos chilenos no demuestra
   que pertenezcan al paciente. Se quitan teléfonos repetidos. Todas las filas
   quedan marcadas, incluidas las atendidas; desmarca las que no quieras guardar.
   La situación de Medilink se conserva solo como referencia.
5. Pulsa **Guardar en Supabase** y confirma la fecha y los contactos. Las citas
   se agregan a la lista del día. Un paciente puede repetirse, incluso a la misma
   hora: la revisión marca en amarillo esas filas, pero se guardan si quedan
   marcadas. Cada cita recibe un código propio, por lo que pegar de nuevo la
   misma tabla la agrega otra vez.
6. Durante el día, usa **Agregar un paciente** para quien llega o agenda: hora
   (por omisión, la actual), nombre y, si los tienes, RUT y teléfono. Se agrega
   al día y box elegidos arriba. El RUT se escribe sin puntos ni guion: la app
   pone el guion antes del dígito verificador (`12345678-5`) y comprueba el
   dígito con el módulo 11. Si no corresponde, avisa y no deja guardar. El
   teléfono tiene el prefijo fijo **+56**: escribe los nueve dígitos
   (`9 1234 5678`). Si pegas un número con +56, el prefijo se quita solo.
7. En **Pacientes del día** cada cita es una tarjeta. Puedes buscar por nombre,
   hora, RUT o teléfono. Al desplegar la tarjeta ves el RUT y los teléfonos (con
   enlace para llamar) para confirmar la cita. Si el mismo paciente (mismo RUT o,
   sin RUT, mismo nombre) ya tiene faltas registradas en otras citas, la tarjeta
   muestra «↻ Reincidente · N faltas previas». Las anulaciones con 24 h o más no
   cuentan como faltas.
8. Si el paciente no asiste o anula, completa la encuesta en la misma tarjeta.
   El estado final («No asistió», «Anuló con menos de 24 h», etc.) va en la
   encuesta. Revisa edad y especialidad. Un aviso al inicio cuenta entre las
   anulaciones con menos de 24 h. Si solo aparece «Anulada», verifica el momento.
   Registra una opción principal y si otra persona ocupó el cupo. En **Otro**
   usa una categoría breve sin datos personales, clínicos ni contacto. Guarda y
   espera la confirmación: la tarjeta muestra el estado final registrado y no
   admite una segunda encuesta. Una llamada sin respuesta se cuenta una vez.
   Para corregirla, despliega la tarjeta y usa **Editar encuesta**: el formulario
   se abre con los datos guardados y **Guardar cambios** la actualiza. **Eliminar
   encuesta** la borra y la cita queda sin encuesta. En ambos casos los
   indicadores y las faltas previas se recalculan.
   Si el paciente **asistió**, pulsa **✓ Asistió** en la tarjeta: queda registrado
   sin llenar la encuesta (edad «Sin dato», con la especialidad y el profesional
   de la agenda). Con la tarjeta desplegada, el botón guarda «Asistió» con lo ya
   elegido en ella. Si hay una pregunta obligatoria para quienes asisten, la
   tarjeta se despliega con «Asistió» elegido para responderla. Si no se pudo
   guardar con la tarjeta cerrada, el aviso queda en la misma tarjeta, junto al
   botón. También puedes
   elegir «Asistió» en Estado final (viene marcado si Medilink dice «Atendido»):
   no se piden motivo ni recuperación del cupo y no cuenta como falta ni para la
   reincidencia.
   En cualquier estado puedes registrar el **profesional**, la **prestación** y
   su **valor** en pesos (opcionales). El profesional viene de la agenda y se
   elige entre los de la especialidad. La lista de prestaciones se agrupa según
   la especialidad elegida: primero las suyas, luego las que se ofrecen en todas
   y las escritas antes en esa especialidad, cada una con su categoría y valor.
   Se abre completa al hacer clic o con la flecha, aunque ya haya una elegida, y
   se filtra al escribir (↑ ↓ recorren, Enter elige, Escape cierra). Con
   especialidad «Sin dato» se muestran todas agrupadas por especialidad, y la
   prestación elegida fija la especialidad. Al elegir una se propone su valor
   configurado o, si no tiene, el promedio registrado. Una prestación escrita a
   mano se acepta, pero queda sin categoría. El valor se
   agrupa con puntos al escribir. No escribas datos del paciente en la prestación.
9. **Limpiar pantalla** solo descarta los datos de la pestaña; lo guardado se conserva.

## Configuración

Cinco secciones, con flechas del teclado para pasar entre ellas:

- **Prestaciones**: nombre, categoría (**consulta**, **procedimiento** o
  **examen**), especialidad y valor en pesos. Sin especialidad, la prestación se
  ofrece en todas. La migración 005 crea 45 prestaciones base (21 consultas,
  9 procedimientos y 15 exámenes) **sin valor**: fija los precios del centro
  escribiéndolos en la columna **Valor** de la lista. Cada valor se guarda solo
  al dejar de escribir (o al salir del campo) y la fila muestra «Guardando…»,
  «✓ Guardado» o el error; Enter guarda y pasa a la fila siguiente (Mayús+Enter a
  la anterior) y Escape descarta lo escrito. Los guardados van en orden, uno a la
  vez, y mientras uno termina se puede seguir escribiendo en otra fila sin perder
  el foco ni lo escrito. Vacío deja la prestación sin valor. **Editar** cambia el
  resto de los datos. La lista se filtra por nombre, categoría y especialidad, y
  muestra cuántas prestaciones no tienen valor.
- **Especialidades**: las de la agenda, la encuesta y los indicadores. Se cargan
  las que ya usaba la app; «Sin dato» siempre está disponible. Una especialidad
  con profesionales o prestaciones no se elimina: desactívala o reasígnalos antes.
- **Profesionales**: nombre y especialidad. Se eligen en la agenda del día y en
  la encuesta. No se cargan profesionales base.
- **Preguntas de la encuesta**: la encuesta completa en el orden en que aparece
  en la tarjeta. **Estado final** y **¿Se recuperó el cupo?** son fijas porque
  definen las tasas; especialidad, profesional y prestación vienen de sus
  catálogos. **Edad** y **Motivo** son preguntas base: se cambia su texto y sus
  opciones (en el motivo, también la descripción para recepción y la acción
  sugerida del consolidado), pero no su tipo, cuándo se pregunta ni su estado.
  Las opciones que usan los cálculos (contacto, no contesta, confirmó, otro,
  no quiso responder y «Sin dato») se pueden renombrar, pero no quitar.
  Las **preguntas adicionales** se crean, editan, ordenan (Subir y Bajar),
  desactivan y eliminan. Cada una tiene tipo (**selección única**, **sí o no**,
  **texto breve** o **número**), cuándo se pregunta (**en todas las encuestas**,
  **si no asistió o anuló** o **solo si asistió**), ayuda opcional y si es
  obligatoria. Una pregunta con respuestas no se elimina ni cambia de tipo, y
  una opción ya respondida no se quita: desactívalas, y las encuestas anteriores
  las conservan. El texto breve acepta solo letras, sin números ni datos personales.
- **Encuestas registradas**: las encuestas del mes con día, hora y nombre del
  paciente (sin RUT ni teléfono), estado final, especialidad, profesional,
  prestación y valor. **Abrir en agenda** lleva a la tarjeta de la cita con la
  encuesta lista para corregir. **Eliminar** la borra. Las encuestas antiguas
  sin cita en la agenda solo se pueden eliminar.

Los nombres son únicos sin distinguir mayúsculas. Lo desactivado deja de
ofrecerse, pero se conserva. Las encuestas guardan el nombre vigente al
registrarlas: renombrar o eliminar una prestación, especialidad o profesional
no cambia las encuestas anteriores (corrígelas desde la tarjeta si hace falta).
La categoría de cada encuesta la asigna el servidor según la prestación
configurada con ese nombre.

## Lectura del panel

El Pareto cuenta un motivo por encuesta y ordena por frecuencia. Usa un solo eje
de 0 a 100 %: las barras muestran la frecuencia, la línea el porcentaje
acumulado y la línea punteada la referencia de 80 %. Al pasar el cursor o con
Tab se ve el detalle, y la tabla repite los datos. Los motivos se nombran con
las opciones vigentes de Configuración. El interruptor incluye o excluye rechazos y llamadas sin
respuesta. Una característica verificable de la agenda no demuestra por sí sola
por qué faltó una persona. Las tablas por edad y especialidad cuentan eventos
de la muestra, con su valor no percibido. El CSV omite nombres, códigos y texto libre.

Las tarjetas de Indicadores son seis:
- **Faltas registradas**: NSP y anulaciones tardías o posteriores, o el evento
  elegido en el filtro. Debajo dice cuántas encuestas hay con esos filtros y
  cuántas son «Asistió», para que cuadre con lo ingresado.
- **Inasistencias**: los NSP.
- **Valor no percibido**: se calcula igual que en el consolidado, con los filtros.
- **Sin respuesta**, **Cupos recuperados** y **Pacientes reincidentes**.

**Pacientes reincidentes** cuenta a quienes tienen una falta en el período y
suman dos o más faltas hasta ese mes. Se reconoce al paciente por RUT o, si
falta, por el nombre sin tildes. Solo cuentan las citas guardadas en la agenda
con encuesta. El servidor descifra la agenda y entrega al navegador solo un
identificador opaco, distinto en cada consulta, sin nombre ni RUT.

**Pacientes reincidentes** (calculado) no es lo mismo que el motivo «Paciente
reincidente», que recepción elige a mano en la encuesta. El motivo aparece en el
Pareto y en el motivo principal aunque el cálculo dé 0 reincidentes. Por eso el
formulario avisa si se elige ese motivo para un paciente sin faltas previas en la
agenda, y el reporte de motivos lo marca.

## Consolidado mensual

Reemplaza el ingreso manual de totales de Medilink y se calcula solo. Elige el
mes (por omisión, el actual o el último con datos). **Actualizar** vuelve a
consultar Supabase.

- **Citas agendadas**: citas cargadas en la agenda del mes. Se cuentan con los
  índices HMAC de cada día, sin descifrar la agenda, en una ventana de 24 meses
  atrás hasta el fin del mes siguiente.
- **Atendidas (estimadas)**: citas con «Asistió» más las citas sin encuesta,
  que se suponen atendidas porque el estado final solo existe en la encuesta.
  La tarjeta muestra ambas partes, por ejemplo «21 atendidas: 2 con «Asistió» y
  19 sin encuesta». Registrar «Asistió» hace exacto el estimado.
- **Tasa NSP** y **tasa combinada**: mismas fórmulas de abajo, con atendidas
  estimadas. La combinada se compara con la meta preliminar de 12 %.
- **Cupos perdidos** = faltas − cupos que otra persona ocupó.
  **Cupos recuperados** = cupos ocupados / faltas.
- **Reincidencia** = pacientes reincidentes / pacientes con faltas del mes.
- **Contactabilidad** = faltas en que se habló con el paciente (excluye
  «No contesta» y «Teléfono erróneo»).
- **Motivo principal**: primer motivo del Pareto del mes, con una acción sugerida.
- **Valor no percibido**: lo que se dejó de cobrar por las faltas (NSP y
  anulaciones con menos de 24 h o después del inicio) cuyo cupo no se recuperó.
  Se usa el valor registrado en la encuesta. Si no lo tiene, se estima y se marca
  con «≈», en este orden:
  - **Con prestación**: su valor en Configuración o, si no tiene, el promedio
    cobrado por ella en «Asistió».
  - **Sin prestación**: el valor de la consulta de su especialidad en
    Configuración. Si falta, el promedio cobrado en consultas de esa especialidad
    en «Asistió» y, por último, el de las consultas para todas las especialidades
    (por ejemplo, «Control médico»).

  Nunca se usa el precio de otra especialidad. La tarjeta separa lo registrado,
  lo estimado y las faltas sin ninguna referencia. **Lectura para decidir** nombra
  las prestaciones a las que conviene agregar valor en Configuración para
  estimarlas.
- **Atenciones registradas**: encuestas «Asistió» y el valor de esas prestaciones.
- **Prestaciones del mes**: tabla con la categoría, asistencias, faltas, valor
  atendido y valor no percibido por prestación, ordenada por valor no percibido.
- **Por categoría** y **Por profesional**: los mismos totales agrupados.
  **Lectura para decidir** indica qué categoría concentra el valor no percibido.
- **Motivos y pacientes del mes**: un desplegable por motivo, ordenado por
  cantidad, con la acción sugerida y la tabla de pacientes. Cada fila muestra
  nombre, día y hora, box, especialidad, profesional, prestación, estado, si se
  ocupó el cupo y el valor (registrado o estimado). Si el paciente faltó antes, la
  fila lo marca con «↻ N faltas previas»; se reconoce por RUT o por nombre, con el
  mismo criterio que la agenda. Si el motivo es «Paciente reincidente» y no hay
  faltas previas, la fila lo advierte. **Abrir** lleva a la tarjeta del paciente en
  la agenda, donde están el RUT y el teléfono. Los nombres se piden al servidor
  solo al abrir el consolidado y se borran al salir de la página. El reporte no
  muestra RUT ni teléfono, y el CSV sigue sin nombres.
- **Imprimir reporte**: imprime el consolidado del mes con todos los motivos
  desplegados, sin navegación ni botones, con el mes y la fecha de impresión. El
  papel lleva nombres de pacientes: trátalo como un documento clínico.
- **Totales**: cada tabla termina en una fila **Total** igual a las tarjetas.
  Las encuestas sin prestación o sin profesional van en su propia fila, «Sin
  prestación» o «Sin profesional».
- **Preguntas adicionales**: por cada opción, encuestas, faltas (NSP y
  anulaciones con menos de 24 h o después del inicio) y porcentaje de faltas,
  con una barra que separa las faltas del resto. Las preguntas de número
  muestran el promedio general, en las faltas y en las asistencias. El texto
  breve solo se cuenta: se lee en la tarjeta de cada paciente y no sale del
  servidor en el panel ni en el CSV.

Cada indicador muestra la variación frente al mes anterior con flecha (▲ ▼) y
texto, en verde si mejora y en rojo si empeora. **Lectura para decidir** resume
los hallazgos del mes en frases. El gráfico muestra la tasa combinada por mes
con la meta como línea punteada; el mes elegido va en color más intenso.
Los colores de los gráficos (verde azulado `#008c7e` y naranja `#d9622f`)
están validados para daltonismo y contraste, y el texto nunca usa el color de
la serie. Al
pasar el cursor o con Tab se ve el detalle, y la tabla **Evolución mensual**
repite los datos y permite elegir otro mes. Si la agenda del mes tiene menos
citas que encuestas, las tasas se muestran con guion y se pide cargarla completa.

## Tasas

Las tasas se calculan con las citas cargadas en la agenda y las encuestas.
En **Indicadores** solo se aplica el filtro de mes a las tasas; los otros
filtros solo afectan encuestas. Los totales mensuales ingresados antes en
Medilink se conservan en la base, pero ya no se usan.

- NSP = 100 × NSP / (atendidas + NSP).
- Combinada = 100 × (NSP + anulaciones incluidas) / (atendidas + NSP + anulaciones incluidas).
- Las anulaciones con aviso de 24 h o más se consultan aparte. Se excluyen
  reprogramaciones y demás estados. Con denominador cero se muestra un guion.
- El porcentaje de referencia interno es preliminar. La pérdida real de un cupo
  requiere verificación. Un registro sin verificar queda fuera del conteo verificado.

## Operación de desarrollo

Servidor Node local en 127.0.0.1 y base remota Supabase. Usa `npm start`.
La CLI oficial de Supabase instalada en el proyecto necesita una sesión con acceso
al proyecto. `npx supabase login` la inicia. `npm run db:check` solo consulta el
catálogo. `npm run db:migrate` comprueba el nombre y la referencia de destino.
Instala el esquema de encuestas 001 si está libre y agrega, si faltan, la
agenda 002, el usuario limitado 003, la asistencia con prestación y valor 004 y
la configuración 005 (especialidades, profesionales y prestaciones base, y
profesional y categoría en la encuesta) y las preguntas 006 (preguntas de la
encuesta con edad y motivo base, y respuestas adicionales en la encuesta).
La 004, la 005 y la 006 son compatibles con la versión anterior de la app: sus
columnas son opcionales y el panel solo agrega campos. Aplícalas antes de
publicar la versión que las usa: la 006 debe ir antes, porque la app nueva lee
la tabla de preguntas. Con la 005 aplicada y sin la 006, `npm run db:check`
informa «preguntas pendiente». Verifica cada paso y conserva esquemas incompatibles para revisión.
Los scripts están separados del historial del aula. Iniciar la app no migra la base.

El `.env` ignorado contiene `APPGRD_DB_PROJECT=appcmst`, `APPGRD_DB_PREFIX=appgrd_`,
`APPGRD_DB_REF` con la referencia del proyecto y `COVADONGA_DB=cli`.
En `.local/appcmst/.env` se guarda `COVADONGA_CITA_KEY` (32 bytes aleatorios en
hexadecimal). Consérvala estable y privada. Sin ella se pierde el acceso a los
contactos cifrados y a la vinculación de encuestas con citas. No compartas el archivo.

En el equipo local no hay clave de recepción: cualquiera que abra la app en este
equipo ve y edita la agenda. Ese modo solo se activa con `COVADONGA_DB=cli`,
`HOST` 127.0.0.1 y fuera de Vercel. El servidor rechaza otros nombres de host y
toda escritura cuyo origen no sea la propia app. Bloquea la sesión de Windows
cuando dejes el equipo.

## App publicada en Vercel

En Vercel la app no usa la CLI. La instancia conserva la conexión entre
solicitudes; si el pooler la cerró por inactividad, se abre otra y la operación
se reintenta una vez (también ante `XX000` o `53300` del pooler). Los registros de Vercel anotan la operación y el código de
un error de base de datos, sin datos ni la consulta. El aviso «No se pudo
confirmar la operación en Supabase» muestra el mismo código, por ejemplo
`(código encuestas XX000)`, para diagnosticarlo sin acceso a los registros.
Nunca muestra el texto del error de la base, que puede traer datos de la fila.
En el servidor local el código viene de la CLI de Supabase: el SQLSTATE de
Postgres, `TIEMPO` si no respondió a tiempo o `CLI`. El servidor local
conserva el código con que se inició: después de aplicar una migración o de
actualizar la rama, reinícialo. Uno iniciado antes de la migración 006 no
envía `respuestas` y cada encuesta falla con `23502`. Se conecta al pooler de Supabase con un usuario
limitado, `appgrd_covadonga_app` (migración 003). Ese usuario lee y agrega
filas en las tablas de Covadonga, no borra ni modifica citas de la agenda y no
ve otras tablas del proyecto. Desde la migración 005 también corrige y elimina
encuestas y administra Configuración, y desde la 006, las preguntas de la encuesta. Además se pide la **clave de recepción**. La sesión
dura 8 horas en una cookie firmada, protegida y limitada a la API de Covadonga.
Cambiar la clave cierra todas las sesiones. Diez intentos fallidos en cinco
minutos bloquean el ingreso por un rato.

Pasos, una sola vez:

1. En este equipo, `npm run db:migrate` crea el usuario limitado (sin
   contraseña). Luego `npm run db:acceso` le fija una contraseña aleatoria, busca
   el pooler que la acepta y deja `COVADONGA_DATABASE_URL` en
   `.local/appcmst/.env`. A Supabase solo viaja un verificador SCRAM, nunca la
   contraseña. Repetir `db:acceso` cambia la contraseña: actualiza Vercel después.
2. En Vercel > Settings > Environment Variables, entorno *Production*:

   | Variable | Tipo | Valor |
   |---|---|---|
   | `APPGRD_DB_PROJECT` | Config | `appcmst` |
   | `APPGRD_DB_PREFIX` | Config | `appgrd_` |
   | `COVADONGA_DATABASE_URL` | Secret | la de `.local/appcmst/.env` |
   | `COVADONGA_CITA_KEY` | Secret | **la misma** de `.local/appcmst/.env`; con otra no se leen los contactos guardados |
   | `COVADONGA_PASSWORD` | Secret | la clave de recepción que elijas, de 12 caracteres o más |

   `APPGRD_DB_REF` y `COVADONGA_DB` no hacen falta en Vercel: la referencia va dentro
   de la URL del usuario limitado y el modo se deduce. Si defines `APPGRD_DB_REF`,
   debe coincidir con la de la URL.
3. Vuelve a desplegar: los cambios de variables se aplican en el siguiente
   despliegue. Si falta algo, la página indica qué variable revisar (solo el
   nombre, nunca el valor).

La lectura de capturas con OCR necesita el modelo local de `.local/ocr`, que no
se publica: en Vercel usa el pegado de texto.

La CLI ejecuta consultas fijas desde el equipo de desarrollo con la autoridad de
la sesión del operador. No se entrega su token al navegador. Este perfil se
desactiva en Vercel y en interfaces públicas. No es un despliegue de producción
ni un sistema de cuentas individuales. No se activan trabajos automáticos.
Se importa desde el portapapeles o una captura local, sin sincronización
automática con Medilink.

`appgrd_covadonga_agenda` guarda únicamente índices HMAC de día y cita, y
una carga cifrada con AES-256-GCM que incluye nombre, RUT, teléfonos, fecha,
hora, estado, box y especialidad. Se deriva una clave para agenda y se autentican
los índices junto con la carga. La CLI recibe el contenido ya cifrado. La consulta
por día solo responde al servidor local. Los informes y el CSV no exponen contactos.
La tabla usa RLS y revoca acceso directo a los roles API. No hay borrado automático.

Se guarda un HMAC del identificador de cita. En modo manual se usa el código de
Medilink. En agenda se genera con día, box, hora y un sufijo aleatorio, para que
un mismo paciente pueda repetirse. Las citas guardadas antes, sin sufijo, siguen
válidas. Un reintento usa el mismo código y no duplica la cita. Usa siempre el
mismo método para la misma cita. Mezclar métodos puede duplicar el evento. Se rechaza una segunda encuesta con el mismo identificador. Una
encuesta se corrige o elimina solo de forma explícita, desde su tarjeta o desde
Configuración; el mes de la cita no se cambia.

## Evidencia reproducible

`npm run ocr:setup` comprueba el modelo local de español y solo lo descarga si
falta. La ejecución de OCR usa Tesseract.js en el navegador con recursos del
mismo servidor. `node --test tests/covadonga*.test.mjs` verifica los cálculos,
la API HTTP, las migraciones y los permisos en PostgreSQL en memoria.
Comprueba el rechazo de otros orígenes y hosts, la desactivación fuera del
equipo local, la migración 003 y los permisos del usuario limitado (lee y agrega,
sin borrar, modificar ni ver otras tablas), el verificador SCRAM, la clave de
recepción con sesión firmada (alterada, de otra dirección o de otra clave se
rechaza) y que los avisos de configuración no muestren valores, reintentos sin duplicar, pacientes repetidos, citas
atendidas, recuperación por día con el estado final de la encuesta, vinculación
de la encuesta, reincidencia por RUT entre citas, conteo de citas por mes con
índices de día, consolidado mensual, formato de RUT y teléfono, la encuesta «Asistió» sin motivo ni recuperación,
la prestación con valor (validación, restricciones de la migración 004 y totales
del panel), la migración 005 (prestaciones base iguales a las del modo de prueba,
nombres únicos, especialidad existente y en uso, permisos del usuario limitado),
las rutas de Configuración y de encuestas registradas (lista sin RUT ni teléfono,
corrección con categoría recalculada, eliminación por cita o índice), y rechazo de
filas con índices alterados o contenido cifrado intercambiado. La migración 006
se verifica con preguntas base iguales a las del modo de prueba, restricciones
que rechazan preguntas mal formadas, opciones protegidas, nombres únicos,
respuestas validadas por tipo y por estado final, el resumen del panel sin el
texto breve, el orden, la eliminación bloqueada con respuestas y el guardado que
falla si otra persona cambió la pregunta mientras tanto.

En Edge se comprueba que la página se conecta sola, sin clave, y que pegar una
tabla HTML no guarda nada hasta confirmar. Se procesa una imagen sintética reducida de tres filas con
nombre partido y luego se pega texto ficticio, que se suma a las filas en revisión.
Se desmarcan las filas de la imagen y la atendida, se guarda el resto y se
recupera por día y RUT. La encuesta se registra dentro de la tarjeta desplegada,
que luego muestra el estado final. También se agrega un paciente de a uno, con
RUT inválido rechazado, RUT con guion automático y teléfono con +56, y se
repite otro a la misma hora, que aparece como reincidente. La prueba comprueba que ningún contacto viaja antes
de la confirmación, que las solicitudes con contactos son solo los guardados al
servidor local y que la imagen y las filas desmarcadas nunca se envían. También
verifica la salida, el consolidado mensual (indicadores, hallazgos, gráfico con
detalle accesible y tabla), los skeleton de carga del panel y de la lista, el ingreso con clave de la app
publicada (clave incorrecta, entrada y salida) con respuestas simuladas, y un
ancho móvil de 375 píxeles con la tarjeta desplegada. En Configuración edita el
valor de una prestación base; escribe valores en la lista con el guardado de
otra fila detenido y comprueba que el borrador y el foco se conservan, que se
guardan en orden con su categoría, que baja el conteo «sin valor», que Enter
pasa a la fila siguiente y que Escape descarta sin guardar (en prueba local,
también un clic en otra fila justo cuando se guarda la anterior); crea una especialidad (y rechaza el duplicado), un
profesional y una prestación, impide eliminar una especialidad en uso, elimina
la prestación, lista las encuestas del mes, abre una en la agenda para
corregirla con profesional y luego la elimina desde la tarjeta. En Preguntas de la
encuesta crea una pregunta de sí o no y otra de selección (agrega, quita y
ordena opciones), las reordena, agrega una opción al motivo base sin poder
quitar las protegidas y elimina una sin respuestas. La pregunta aparece en la
tarjeta, se responde y su resultado se ve en el consolidado. En el modo de
prueba revisa el Pareto con línea acumulada y las preguntas adicionales de
ejemplo, y a 375 píxeles las preguntas y las tablas apiladas de Configuración.
También elige prestaciones agrupadas por especialidad, cambia la elegida con el
mouse y el teclado, filtra al escribir, fija la especialidad desde la prestación
y marca «Asistió» de un clic con la tarjeta cerrada, desplegada y con una
pregunta obligatoria pendiente. Una prueba unitaria comprueba que una conexión
cerrada por el pooler se reintenta una sola vez con otra conexión y que los
errores de la consulta no se repiten; otra, que el aviso trae la operación y el
código, sin el texto de la base. La prueba de interfaz simula una falla de
Supabase al pulsar «✓ Asistió» y comprueba el aviso en la tarjeta. Otra prueba unitaria comprueba el valor no percibido:
registrado y estimado en cada orden de referencia, sin valorizar los cupos
recuperados, las anulaciones anticipadas ni «Asistió». También comprueba que las
filas de cada tabla sumen lo mismo que las tarjetas y qué valor pide configurar
cuando no hay referencia. La prueba de interfaz revisa la fila Total de las tablas
y las tarjetas de Indicadores. La prueba de interfaz también revisa el reporte de motivos: el primer motivo
desplegado, la marca de faltas previas, el estado del cupo y el botón Abrir. Revisa
además que los nombres no aparezcan al recargar la página y el aviso al elegir
«Paciente reincidente» sin faltas previas. La API devuelve las faltas previas en la
lista del mes.
Las pruebas usan datos ficticios y base en memoria. Las pruebas de interfaz se
ejecutan desde `D:\` en mayúscula: con la ruta en minúscula el servidor local
rechaza los archivos estáticos.
