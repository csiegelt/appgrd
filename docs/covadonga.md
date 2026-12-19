# Seguimiento de citas en Covadonga

En Proyecto, elige **Covadonga · Encuesta e indicadores**. También puedes abrir
`/manual/covadonga/index.html` en el servidor de la app. El modo de prueba usa
solo ejemplos en memoria y descarta los cambios al salir.

## Recepción

1. Abre **Agenda** y elige el día de las citas. El valor inicial es hoy en Chile.
   Revisa la fecha porque la tabla puede venir sin ella. Elige un código estable
   de agenda o box y una especialidad. Para profesionales con citas simultáneas
   importa cada agenda con su propio código. Si hay varias especialidades,
   comprueba la correspondiente al registrar cada encuesta.
2. En Medilink selecciona la tabla de Hora a Situación y copia con Ctrl+C.
   Pega en **Pegar tabla o texto** con Ctrl+V. Se admiten tablas del navegador,
   texto tabulado, líneas partidas y tablas Markdown con enlaces. Si escribes
   manualmente, pulsa **Leer texto**. Cada registro empieza con la hora.
   Por ejemplo, `09:15 Nombre de prueba | No asiste`. Máximo 100 citas.
3. También puedes pegar o subir una captura de hasta 50 filas. Recorta la tabla
   alineada, con las líneas horizontales y las cinco columnas, sin márgenes.
   El lector usa proporciones y colores de esa vista. El texto copiado conserva
   mejor los dígitos. La lectura en el navegador no requiere clave. No se suben
   las imágenes, los enlaces ni el texto original.
4. Comprueba las filas y corrige nombres, hora, estado, RUT y teléfonos con
   Medilink. Puedes dejar en blanco los contactos que no puedas verificar. El
   control del dígito verificador y del formato de hasta tres teléfonos chilenos
   no demuestra que pertenezcan al paciente. Se quitan teléfonos repetidos.
   Quedan marcadas «No asiste» y «Anulada». Puedes ajustar la selección.
   **Mostrar atendidas** permite verificar la lectura. No se guardan las atendidas.
5. Para guardar o consultar citas ingresa con la clave de recepción. Pulsa
   **Guardar en Supabase** y confirma la fecha y los contactos. Reimportar
   conserva la primera cita guardada para ese día, box y hora. **Abrir día**
   recupera las citas guardadas. Puedes buscar por nombre, hora, RUT o teléfono.
   Usa **Ver contacto** para llamar y selecciona la cita para encuestar.
6. Revisa edad, especialidad y estado. Un aviso al inicio cuenta entre las
   anulaciones con menos de 24 h. Si solo aparece «Anulada», verifica el momento.
   Registra una opción principal y si otra persona ocupó el cupo. En **Otro**
   usa una categoría breve sin datos personales, clínicos ni contacto.
   Guarda y espera la confirmación. Una llamada sin respuesta se cuenta una vez.
   Cierra sesión al terminar. **Limpiar pantalla** solo descarta los datos de la pestaña.
7. En **Medilink** ingresa el total de atendidas, NSP y anulaciones tardías
   o posteriores del mes, conservando el último estado de cada cita. Si hay
   cambios simultáneos, actualiza los indicadores y verifica antes de corregir.

## Lectura del panel

El Pareto cuenta un motivo por encuesta y ordena por frecuencia. La línea muestra
el porcentaje acumulado. El interruptor incluye o excluye rechazos y llamadas sin
respuesta. Una característica verificable de la agenda no demuestra por sí sola
por qué faltó una persona. Las tablas por edad y especialidad cuentan eventos
de la muestra. El CSV omite nombres, códigos y texto libre.

Las tasas se calculan con los totales de los meses informados en Medilink.
El filtro de mes afecta ambas fuentes. Los otros filtros solo afectan encuestas.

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
Instala el esquema de encuestas 001 si está libre y agrega la agenda 002 si
falta. Verifica cada paso y conserva esquemas incompatibles para revisión.
Los scripts están separados del historial del aula. Iniciar la app no migra la base.

El `.env` ignorado contiene `APPGRD_DB_PROJECT=appcmst`, `APPGRD_DB_PREFIX=appgrd_`,
`APPGRD_DB_REF` con la referencia del proyecto y `COVADONGA_DB=cli`.
En `.local/appcmst/.env` se guardan `COVADONGA_PASSWORD` (clave de recepción de
al menos 12 caracteres) y `COVADONGA_CITA_KEY` (32 bytes aleatorios en hexadecimal).
Conserva la segunda clave estable y privada. Sin ella se pierde el acceso a
los contactos cifrados y a la vinculación de encuestas con citas. Para cambiar la primera, reinicia
el servidor después de editarla. No compartas el archivo. La sesión dura ocho
horas. La revocación en memoria dura mientras vive el proceso.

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
por día requiere sesión de recepción. Los informes y el CSV no exponen contactos.
La tabla usa RLS y revoca acceso directo a los roles API. No hay borrado automático.

Se guarda un HMAC del identificador de cita. En modo manual se usa el código de
Medilink. En agenda se genera con día, box y hora. Usa siempre el mismo método
para la misma cita. Mezclar métodos o cambiar el código de agenda puede duplicar
el evento. Se rechaza una segunda encuesta con el mismo identificador. No se
sobrescribe una encuesta individual desde la interfaz.

## Evidencia reproducible

`npm run ocr:setup` comprueba el modelo local de español y solo lo descarga si
falta. La ejecución de OCR usa Tesseract.js en el navegador con recursos del
mismo servidor. `node --test tests/covadonga*.test.mjs` verifica los cálculos,
la API HTTP, las dos migraciones y los permisos en PostgreSQL en memoria.
Comprueba autenticación, duplicados, recuperación por día, vinculación de la
encuesta y rechazo de filas con índices alterados.

En Edge se pega una tabla HTML antes de ingresar y se comprueba que no permite
guardar sin sesión. Se procesa una imagen sintética reducida de tres filas con
nombre partido, una atendida y dos seleccionadas. Se sustituye por texto ficticio,
se guarda la selección y se recupera por día y RUT para registrar una encuesta.
La prueba comprueba que ningún contacto viaja antes de la confirmación, que la
única solicitud con contactos es el guardado al servidor local y que la imagen
y la fila atendida nunca se envían. También verifica la salida, el cierre mensual
y un ancho móvil de 375 píxeles. Las pruebas usan datos ficticios y base en memoria.
