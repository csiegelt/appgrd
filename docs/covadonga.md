# Seguimiento de citas en Covadonga

En Proyecto, elige **Covadonga · Encuesta e indicadores**. También puedes abrir
`/manual/covadonga/index.html` en el servidor de la app. El modo de prueba usa
solo ejemplos en memoria y descarta los cambios al salir.

## Recepción

La app abre en **Agenda**. El trabajo del día tiene tres pasos: ingresar a los
pacientes, confirmar las citas y registrar la encuesta de quienes no asisten.
La agenda guarda solo los datos del paciente y la cita. El estado final se
registra únicamente en la encuesta.

1. Al abrir la página, la app se conecta sola a Supabase (no pide clave) y
   carga la lista del día. Si aparece «Sin conexión con Supabase», revisa la
   red y la sesión de la CLI y pulsa **Reintentar**. Elige el día de las citas
   (por omisión, hoy en Chile), un código estable de agenda o box y una
   especialidad. **Abrir día** vuelve a consultar la lista.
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
   al día y box elegidos arriba.
7. En **Pacientes del día** cada cita es una tarjeta. Puedes buscar por nombre,
   hora, RUT o teléfono. Al desplegar la tarjeta ves el RUT y los teléfonos (con
   enlace para llamar) para confirmar la cita.
8. Si el paciente no asiste o anula, completa la encuesta en la misma tarjeta.
   El estado final («No asistió», «Anuló con menos de 24 h», etc.) va en la
   encuesta. Revisa edad y especialidad. Un aviso al inicio cuenta entre las
   anulaciones con menos de 24 h. Si solo aparece «Anulada», verifica el momento.
   Registra una opción principal y si otra persona ocupó el cupo. En **Otro**
   usa una categoría breve sin datos personales, clínicos ni contacto. Guarda y
   espera la confirmación: la tarjeta muestra el estado final registrado y no
   admite una segunda encuesta. Una llamada sin respuesta se cuenta una vez.
   La pestaña **Encuesta** queda para el registro manual con el código de Medilink.
9. **Limpiar pantalla** solo descarta los datos de la pestaña; lo guardado se conserva.
10. En **Medilink** ingresa el total de atendidas, NSP y anulaciones tardías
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
En `.local/appcmst/.env` se guarda `COVADONGA_CITA_KEY` (32 bytes aleatorios en
hexadecimal). Consérvala estable y privada. Sin ella se pierde el acceso a los
contactos cifrados y a la vinculación de encuestas con citas. No compartas el archivo.

No hay clave de recepción: cualquiera que abra la app en este equipo ve y edita
la agenda. El acceso se limita al servidor local. La API de Covadonga solo se
activa con `HOST` 127.0.0.1 y fuera de Vercel. El servidor rechaza otros
nombres de host y toda escritura cuyo origen no sea la propia app. Bloquea la
sesión de Windows cuando dejes el equipo. Si `COVADONGA_PASSWORD` sigue en el
archivo, ya no se usa.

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
mismo método para la misma cita. Mezclar métodos puede duplicar el evento. Se rechaza una segunda encuesta con el mismo identificador. No se
sobrescribe una encuesta individual desde la interfaz.

## Evidencia reproducible

`npm run ocr:setup` comprueba el modelo local de español y solo lo descarga si
falta. La ejecución de OCR usa Tesseract.js en el navegador con recursos del
mismo servidor. `node --test tests/covadonga*.test.mjs` verifica los cálculos,
la API HTTP, las dos migraciones y los permisos en PostgreSQL en memoria.
Comprueba el rechazo de otros orígenes y hosts, la desactivación fuera del
equipo local, reintentos sin duplicar, pacientes repetidos, citas
atendidas, recuperación por día con el estado final de la encuesta, vinculación
de la encuesta y rechazo de filas con índices alterados.

En Edge se comprueba que la página se conecta sola, sin clave, y que pegar una
tabla HTML no guarda nada hasta confirmar. Se procesa una imagen sintética reducida de tres filas con
nombre partido y luego se pega texto ficticio, que se suma a las filas en revisión.
Se desmarcan las filas de la imagen y la atendida, se guarda el resto y se
recupera por día y RUT. La encuesta se registra dentro de la tarjeta desplegada,
que luego muestra el estado final. También se agrega un paciente de a uno y se
repite otro a la misma hora. La prueba comprueba que ningún contacto viaja antes
de la confirmación, que las solicitudes con contactos son solo los guardados al
servidor local y que la imagen y las filas desmarcadas nunca se envían. También
verifica la salida, el cierre mensual y un ancho móvil de 375 píxeles con la
tarjeta desplegada. Las pruebas usan datos ficticios y base en memoria.
