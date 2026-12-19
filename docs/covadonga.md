# Seguimiento de citas en Covadonga

En Proyecto, elige **Covadonga · Encuesta e indicadores**. También puedes abrir
`/manual/covadonga/index.html` en el servidor de la app. El modo de prueba usa
solo ejemplos en memoria y descarta los cambios al salir.

## Recepción

1. Entra con la clave de recepción. En **Agenda** elige día, código estable del
   box o agenda y especialidad. Usa códigos distintos para agendas simultáneas.
2. Pega con Ctrl+V una captura de la tabla de Medilink desde Hora hasta Situación.
   Usa una tabla por vez, alineada, con las líneas horizontales y las cinco columnas,
   sin encabezados del navegador ni márgenes laterales. Divide las agendas largas.
3. Comprueba que coincidan la cantidad de filas, la hora, el nombre y el estado.
   El lector se guía por las proporciones, colores y separadores de esta vista.
   Un cambio de zoom, tema o columnas puede causar errores. Corrige el texto,
   una fila por cita con el formato `09:15 Nombre de prueba | No asiste`.
4. Pulsa **Agregar a la lista**. Se omiten estados atendidos reconocidos.
   Selecciona la persona. Revisa edad, especialidad y estado. Un aviso al inicio
   se cuenta con las anulaciones de menos de 24 h. Si solo aparece «Anulada»,
   verifica el momento con recepción. No deduzcas la causa a partir del horario.
5. Registra una opción principal y si se verificó que otra persona ocupó el cupo.
   En **Otro** usa una categoría breve sin datos personales, clínicos ni contacto.
   Guarda y espera la confirmación. Una llamada sin respuesta se cuenta una vez.
6. Regresa a Agenda y continúa. Cierra sesión al terminar. Los nombres son
   temporales en la pestaña. Recargar, cerrar o salir descarta la lista. La app
   no importa fichas clínicas ni carga capturas en Supabase.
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
catálogo. `npm run db:migrate` instala el esquema inicial si está libre y verifica
el resultado. La migración exige que el nombre y la referencia coincidan.
Se conserva cualquier esquema parcial o incompatible para revisión. El archivo SQL
está separado del historial del aula y no se ejecuta al iniciar la aplicación.

El `.env` ignorado contiene `APPGRD_DB_PROJECT=appcmst`, `APPGRD_DB_PREFIX=appgrd_`,
`APPGRD_DB_REF` con la referencia del proyecto y `COVADONGA_DB=cli`.
En `.local/appcmst/.env` se guardan `COVADONGA_PASSWORD` (clave de recepción de
al menos 12 caracteres) y `COVADONGA_CITA_KEY` (32 bytes aleatorios en hexadecimal).
Conserva la segunda clave estable y privada. Para cambiar la primera, reinicia
el servidor después de editarla. No compartas el archivo. La sesión dura ocho
horas. La revocación en memoria dura mientras vive el proceso.

La CLI ejecuta consultas fijas desde el equipo de desarrollo con la autoridad de
la sesión del operador. No se entrega su token al navegador. Este perfil se
desactiva en Vercel y en interfaces públicas. No es un despliegue de producción
ni un sistema de cuentas individuales. No se activan trabajos automáticos.
Los datos provienen de la encuesta y del cierre manual, sin sincronización
automática con Medilink.

Se guarda un HMAC del identificador de cita. En modo manual se usa el código de
Medilink. En agenda se genera con día, box y hora. Usa siempre el mismo método
para la misma cita. Mezclar métodos o cambiar el código de agenda puede duplicar
el evento. Se rechaza una segunda encuesta con el mismo identificador. No se
sobrescribe una encuesta individual desde la interfaz.

## Evidencia reproducible

`npm run ocr:setup` comprueba el modelo local de español y solo lo descarga si
falta. La ejecución de OCR usa Tesseract.js en el navegador con recursos del
mismo servidor. `node --test tests/covadonga*.test.mjs` verifica los cálculos,
la API HTTP y los permisos en PostgreSQL en memoria. En Edge se pega una
imagen sintética de tres filas. Se recupera un nombre partido en dos líneas,
se excluye una fila atendida y se selecciona una inasistencia. La prueba verifica
que las solicitudes no incluyan la imagen ni el nombre ficticio. Se comprueban
también la vista de prueba, el cierre mensual y el ancho móvil de 375 píxeles.
Los datos de ejemplo no se escriben en la base remota.
