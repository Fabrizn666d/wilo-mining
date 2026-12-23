# Wilo Mining · 1.0

ERP de Wilo Studio para dos unidades de una empresa minera por instalación. La demostración privada de Cerro Ámbar usa datos ficticios; la versión 1.0 es la base técnica para un piloto controlado, no una certificación de cumplimiento ni una instalación comercial validada.

## Inicio rápido en tu PC

Usa Node.js 24. Abre una terminal en la carpeta que contiene `package.json`.

- **En Windows**, extrae el ZIP completo y ejecuta `INICIAR-WINDOWS.cmd`. El ZIP de entrega trae la demo compilada. Si la carpeta viene de GitHub y falta esa compilación, el iniciador utilizará npm y necesitará internet la primera vez.
- **En la terminal**, para instalar y compilar desde el código fuente, ejecuta los tres comandos de abajo. En PowerShell puedes usar `npm.cmd` en lugar de `npm`.

```sh
npm ci
npm run build
npm run dev
```

1. Abre [Wilo Mining en tu PC](http://127.0.0.1:4173/) cuando la consola indique que la vista previa está disponible. Mantén abierta la consola. Usa Ctrl+C para detenerla.
2. Elige **Veta Sur** y pulsa **Ingresar** para probar Administración con una identidad ficticia. Busca **NA-048** para comparar los dos pesajes. El servidor de prueba usa una base en memoria. Sus cambios y adjuntos se pierden al cerrar el proceso.
3. Para comparar perfiles, elige **Abrir demo local** en el acceso. Elige Administración, Campo o Gerencia. El PIN de prueba se completa automáticamente. Este modo guarda sus datos aparte en el navegador. Ninguna de estas opciones sincroniza con el sitio privado.
4. Al editar archivos, detén la vista previa, ejecuta `npm run build` de nuevo y luego `npm run dev`. Recarga la página. Puedes ejecutar `npm test` para comprobar la lógica.
5. Si el puerto está ocupado, ejecuta `npm run dev -- --port 4174` y abre http://127.0.0.1:4174/. Cambiar el puerto también cambia el almacenamiento del navegador.

Utiliza siempre datos ficticios en la vista previa. No la expongas a internet. La instalación persistente con PostgreSQL se describe más abajo. Esta copia de desarrollo omite el identificador privado de alojamiento y las credenciales de despliegue.

## Acceso

- El enlace privado usa la identidad de ChatGPT y una base D1. El primer visitante autenticado crea el administrador principal. Abrir primero con la cuenta propietaria, antes de otorgar acceso al sitio a terceros.
- En **Usuarios y permisos**, Administración registra colaboradores por correo, elige su perfil y asigna una o ambas unidades. Registrar un correo no comparte el sitio ni envía una invitación. Cada colaborador necesita además acceso al sitio y debe utilizar la cuenta autorizada. El primer acceso vincula el identificador estable de esa cuenta.
- La opción Volver al acceso mantiene la identidad del sitio. Para salir por completo usa Cerrar sesión del sitio en la pantalla de acceso. En el VPS se inicia y se cierra sesión con las credenciales de empresa.
- **Abrir demo local** conserva los tres perfiles de prueba de la 0.2 y los registros del mismo navegador y origen. No importa registros al servidor. Los PIN de demostración no otorgan acceso a la empresa.

## Permisos y cambios

Administración controla ambas unidades, usuarios, identidad visual y finanzas. Campo registra producción, despachos, pesajes, trabajadores y marcaciones en las unidades autorizadas. El servidor omite los importes de liquidación y pagos de sus respuestas. Gerencia consulta producción y finanzas sin modificar registros ni acceder al personal. Las solicitudes se verifican nuevamente al guardar.

La consulta automática se ejecuta cada 30 segundos con el panel visible y sin formularios abiertos. También se puede sincronizar desde el perfil. Dos ediciones sobre la misma versión no se sobrescriben. Si hay conflicto, revisar los datos actualizados y volver a introducir el cambio que corresponda. La web principal requiere conexión. La libreta de campo cifrada permite capturas offline de los flujos habilitados.

## Instalación dedicada para piloto

1. Preparar un VPS por empresa con Docker Compose, un dominio y un proxy inverso HTTPS hacia 127.0.0.1 en el puerto 3000. Restringir el tráfico de acceso y limitar intentos en el proxy.
2. Copiar `deploy.env.example` a `.env` con permisos 600. Configurar WILO_ORIGIN con el dominio HTTPS, WILO_DB_PASSWORD con una clave aleatoria hexadecimal larga, WILO_ADMIN_EMAIL y una contraseña exclusiva de 14 a 100 caracteres en WILO_ADMIN_PASSWORD. No subir secretos al repositorio.
3. Ejecutar `docker compose up -d --build` y revisar `docker compose logs web`. Se crea el esquema en PostgreSQL 17 y el administrador al inicializar una base vacía. Confirmar el acceso. Después, quitar WILO_ADMIN_PASSWORD de .env y recrear web con `docker compose up -d --force-recreate web`. La variable de inicio no restablece una cuenta existente.
4. Probar con un usuario de Campo restringido y otro de Gerencia. Conservar el volumen dedicado. Realizar copias cifradas de PostgreSQL y probar su restauración en un entorno aislado antes de cualquier piloto. Puede habilitarse el servicio opcional de mantenimiento de la 1.0; la copia externa y el ensayo de restauración son responsabilidades operativas.

El VPS utiliza sesiones de ocho horas en cookies HttpOnly y Secure. Una modificación de permisos invalida las sesiones anteriores del colaborador. Los entornos PostgreSQL, D1 y demo local son independientes.

## Desarrollo

Con Node.js 24 ejecutar `npm ci`, `npm run build` y `npm test`. La vista previa `npm run dev` usa SQLite en memoria y una identidad ficticia en loopback. Nunca publicar ese proceso. Para la prueba de integración, configurar PGHOST, PGPORT, PGUSER, PGPASSWORD y PGDATABASE en una base desechable y ejecutar `node --test tests/postgres.integration.js`. El test crea y retira un esquema aislado.

La interfaz está en `public/`, las reglas compartidas en `public/domain.js` y la autorización en `server/service.js`. La versión alojada compila un Worker en `dist/server/index.js` y usa migraciones de `drizzle/`. En VPS, `npm start` usa DATABASE_URL y las variables WILO indicadas arriba. El archivo `db/postgres.sql` contiene el esquema. Licencias de iconos, tipografía y QR en `public/assets/`.

## Límites de la versión 1.0

La empresa se almacena en una sola fila versionada con un límite de 1,7 MB por instalación, incluido el logotipo. Se conservan las últimas 200 operaciones y se muestran 100. Este historial no es una auditoría inmutable. El centro de operación avisa al 80% del límite. Hay recuperación local de la credencial del titular y copia periódica opcional. Faltan almacenamiento de alto volumen, pruebas de carga representativas de producción, comprobación de continuidad externa y validación con una minera real. Los documentos y reportes son internos. No hay integraciones con entidades del Estado ni emisión oficial.

## Prueba de asistencia

1. Abre Asistencia y selecciona Día o Noche.
2. En Nuevo trabajador, escribe un nombre y un cargo ficticios. Descarga el QR o imprime el fotocheck.
3. En Escanear QR, elige Leer imagen de QR y selecciona el archivo PNG original. En navegadores compatibles también puedes usar la cámara en un contexto seguro. Un lector USB que funcione como teclado puede ingresar el código en la casilla.
4. Revisa la persona y la guardia antes de confirmar. Una segunda lectura ofrece cerrar la guardia. Exportar CSV descarga las marcaciones de la unidad.

La credencial contiene un identificador que puede copiarse. La persona que controla el ingreso debe cotejar la identidad. Se admite una entrada y una salida por persona, fecha operativa y guardia. Las entradas nocturnas anteriores a las 06:00, hora de Lima, se atribuyen a la fecha previa. Una guardia pendiente sigue abierta hasta registrar la salida.

## Prueba de un lote

1. En Veta Sur, busca NA-048 o abre Comparar tickets. Revisa 20,00 t de salida frente a 19,55 t de recepción.
2. En Rectificar pesaje, registra B-811-R con 20,00 t e indica el motivo. Comprueba que B-811 se conserva en el historial.
3. En Registrar liquidación, abre la sección opcional de humedad e ingresa 5 % y LAB-048. Se calculan 19,00 t secas. Introduce un importe de 38500 y deducciones de 3200 junto con el criterio de valorización. El neto es S/ 35 300.
4. Registra un abono de 20000 con referencia OP-0032. El saldo pasa a S/ 15 300. Un reintento con la misma referencia se rechaza dentro de esa liquidación.
5. Para empezar desde producción, crea un lote nuevo de 20 t húmedas. Despáchalo con guía, placa y ticket ficticios. Si completas los campos opcionales de balanza, usa bruto 32,40 y tara 12,40. La aplicación admite el despacho del lote completo.

## Novedades de la 0.4

- Almacén por unidad. La entrada registra cantidad y costo unitario; la salida disminuye las existencias y valora el consumo por costo promedio ponderado. El servidor rechaza saldos negativos, referencias repetidas y piezas fraccionarias. Las salidas pueden asociarse a un lote existente.
- Maquinaria. Cada equipo registra lectura inicial, intervalo preventivo y lecturas ascendentes. Las alertas se basan en el horómetro y se recalculan al registrar un servicio preventivo. Un correctivo no reinicia el intervalo. El recordatorio no certifica la seguridad u operatividad del equipo.
- Costos. El periodo suma salidas de almacén, servicios de mantenimiento y costos directos registrados en la unidad. Las entradas de almacén aumentan existencias sin duplicar el consumo. El costo por tonelada usa producción húmeda registrada por fecha de guardia; los lotes anteriores conservan su fecha original. El resultado es referencial y no sustituye un sistema contable.
- Producción y personal. Los nuevos lotes conservan guardia y fecha operativa. El detalle del lote muestra los consumos asociados. El historial de personal incluye duración de guardias cerradas y CSV individual.
- Acceso. Campo puede registrar consumos y lecturas de horómetro, sin precios. Administración mantiene catálogos, entradas, servicios y costos. Gerencia consulta los recursos y resultados sin modificarlos.
- Las instalaciones beta anteriores incorporan catálogos y movimientos ficticios de ejemplo al abrirse por primera vez con esta versión. Los lotes, el personal, las cuentas y las configuraciones existentes se conservan. El nuevo contenido se guarda junto con el siguiente cambio. No hay una migración de SQL ni se restablece la base.
- Aún faltan correcciones y reversión controlada de movimientos, compras, inventario físico, telemetría, contabilidad completa y validación de procesos con una minera. No se han conectado sensores ni portales de gobierno. No usar los avisos como autorización para operar equipos.

Para probar el flujo, abre Almacén, selecciona Diésel B5 y registra una salida ficticia. Revisa Costos, el saldo del artículo y, si lo vinculaste a un lote, su detalle. En Maquinaria, registra una lectura mayor que el siguiente servicio de un equipo de prueba y después un mantenimiento preventivo. En Asistencia, usa Historial junto al fotocheck. Los registros de demostración local y los del servidor siguen separados.

## Novedades de la 0.5

- Expediente independiente por unidad: clasificación manual de la situación, historial de consultas, documentos categorizados y versionados, revisiones con sustento y archivo/restauración sin perder versiones anteriores.
- Agenda: fechas iniciales y límites ingresados por administración, recordatorios internos, responsable, referencias y historial de cambios. Calculadora orientativa de días calendario o hábiles con exclusiones explícitas; no calcula automáticamente plazos legales.
- Declaraciones: cortes de producción, despacho y recepción según sus fechas, con lotes y referencias. Los borradores mensuales y anuales son fotografías guardadas, exportables a CSV. Los nombres ESTAMIN y DAC identifican espacios de preparación, no formularios oficiales. La constancia exige revisión interna, documento adjunto y referencia del cargo ingresada por administración. No acredita automáticamente cumplimiento ni presentación ante una entidad.
- Administración registra y revisa; gerencia puede consultar y descargar los adjuntos de su unidad; campo no recibe datos del expediente ni puede descargar sus archivos. Se conserva el esquema de permisos de 0.4.
- Adjuntos opcionales en PDF, PNG y JPG de hasta 600 000 bytes (600 KB). La descarga se autoriza en el servidor, la firma inicial del formato se valida y se registra un SHA-256. No se realiza escaneo de malware ni se valida el contenido legal del documento. En el modo local de demostración no se adjuntan archivos.
- En alojamiento gestionado los binarios se guardan en R2 privado (binding BUCKET) y los metadatos en D1. En VPS PostgreSQL incorpora la tabla `evidence_files` de forma idempotente. El respaldo debe abarcar la base y los objetos de R2 cuando corresponda. No hay borrado de versiones documentales ni política automática de retención en esta beta.
- Actualización conservadora: se añaden ejemplos ficticios únicamente en unidades sin expediente. Se respetan los registros y usuarios previos. La primera modificación persiste el nuevo contenido junto con el estado anterior.

Prueba recomendada: abra Expediente, registre un documento de prueba con un vencimiento y revise su ficha; añada una nueva versión, compruebe el historial y cree una tarea vinculada en Agenda. En Declaraciones prepare un corte mensual; compare las tres magnitudes, exporte el borrador y registre únicamente una constancia ficticia de prueba. Las fechas y referencias deben validarse por un responsable competente antes de utilizar el producto en operación real.

## Novedades de la 0.6 — Libreta de campo

- Administración y Campo pueden abrir Libreta de campo desde el ERP o la entrada. PWA instalable cuando el navegador lo admite. No es una app nativa ni .exe.
- Activar con Internet y la cuenta autorizada. Solo se cachean recursos estáticos. El catálogo mínimo autorizado y los borradores se cifran en IndexedDB con AES-GCM, PBKDF2-SHA256 (600 000 iteraciones), sal e IV aleatorios; no se almacenan contraseñas ERP, tokens, documentos, QR o finanzas. La frase local no se puede recuperar. Bloqueo al recargar y tras cinco minutos de inactividad. Capturas hasta 24 horas desde verificación de acceso, según reloj local. La revocación no es inmediata desconectado; se verifica al sincronizar.
- Producción y despacho completo se capturan en hora de Lima; la hora del dispositivo tiene tolerancia de cinco minutos futuros y siete días de antigüedad, y la hora de confirmación se guarda aparte. No certifica el evento. Revalida cuenta, rol, unidad, peso, estado y revisión. Cada captura recibe una clave única cuyo recibo se guarda en la misma mutación de la base. Las repeticiones idénticas devuelven el recibo, nunca duplican el registro. Si hay conflicto, se conserva el borrador para revisión.
- Capacidad: 150 capturas/recibos por dispositivo, 1200 recibos persistentes por instalación sin purga automática, límite global 1,7 MB. No hay fotos offline, sincronización con app cerrada ni respaldo independiente de borradores. El navegador puede borrar almacenamiento; no eliminar los datos del navegador con capturas pendientes. Usar equipo dedicado y frase exclusiva. Si falla el dispositivo, conservar parte físico y conciliar con administración.
- Prueba local: activar la libreta, crear el archivo vacío `.wilo-preview-offline` en el checkout de vista previa (simula caída solo del servidor local), recargar y desbloquear, crear producción y despacho. Eliminar la bandera y sincronizar. Verificar recibos, lotes y fechas en el ERP. La bandera no se incluye en producción.

## Beta 0.7 · Implementación por empresa

- En una nueva instalación PostgreSQL, `WILO_SEED_MODE=empty` es el valor predeterminado en Docker y el servidor Node. Solo se usa al crear la primera fila de la base; nunca reinicializa una base existente. `WILO_SEED_MODE=demo` es una opción explícita para pruebas.
- Accede como Administración → Implementación: identifica la empresa, configura los nombres y ubicaciones de las dos unidades actuales, personaliza la marca y gestiona cuentas. El RUC es informativo, no se consulta a SUNAT.
- Importa inventario y personal desde plantillas CSV UTF-8, con separador punto y coma (ideal para decimales con coma) o coma (escapar celdas según CSV). Máximo 100 filas y 60 000 caracteres por archivo. Revisión previa en el navegador, validación completa en el servidor, persistencia atómica por revisión y rechazo de duplicados. No se importan movimientos históricos de mineral.
- Los saldos iniciales se valorizan según el costo unitario indicado. Cantidades de artículos en unidades/pares deben ser enteras. Stock cero exige costo cero. Los trabajadores reciben credenciales QR individuales. No mezclar datos reales con la demo.
- Cada carga queda en el historial por unidad, con actor, hora, cantidad y revisión. Se permite revertir únicamente si sigue siendo la última modificación de la instalación, con confirmación; cualquier cambio posterior bloquea la reversión automática. Revertir personal invalida las credenciales recién creadas. En esta beta hay un máximo de 100 lotes de importación por instalación.
- Se mantiene el aislamiento por instalación; no hay portal central ni aprovisionamiento automático de VPS. HTTPS, puesta en marcha de cada servidor, revisión del respaldo y restauración, configuración de almacenamiento, dominios y pruebas con operadores reales siguen siendo tareas de despliegue.

## Beta 0.8 · Respaldo y recuperación

### Administración → Respaldos

- Descarga una copia operativa cifrada `.wmbak` de ambas unidades. Incluye la información confirmada, todos los documentos y sus versiones adjuntas, importaciones, historial disponible y recibos de sincronización. Incluye datos identificativos de cuentas y credenciales QR de trabajadores, pero no hashes de contraseñas, identidades del proveedor de acceso ni sesiones web.
- Cifrado autenticado AES-256-GCM, clave derivada con PBKDF2-SHA-256 (600 000 iteraciones), sal y nonce aleatorios. Frase exclusiva de 16–128 caracteres. El navegador cifra y descifra en memoria; no envía la frase al servidor. HTTPS es obligatorio en el VPS. Cada archivo documental se coteja con SHA-256 y tamaño almacenados.
- La verificación comprueba identificadores, relaciones, cobros, movimientos, saldos, personal, documentos y recibos, y muestra una conciliación por unidad. No certifica vigencia normativa ni integridad frente a modificaciones autorizadas del operador.
- Se exige administración con alcance completo. No se produce una copia parcial si falta un adjunto, si cambió la revisión durante la lectura, o si la carga supera 6 MiB de binarios. Las observaciones contables se informan; la copia puede conservarse para diagnóstico.
- El archivo operativo no es un respaldo completo del sistema de autenticación ni puede escribirse encima de la base activa. Su verificador local no modifica la instalación. Las capturas pendientes en equipos no forman parte de la copia.

### Recuperación completa en PostgreSQL

La herramienta `node scripts/recovery.mjs create|verify|restore /ruta/archivo.wmbak` se incluye en la imagen Docker. Utiliza una transacción consistente, todos los documentos vinculados y el estado de la aplicación, incluidos hashes de contraseñas y permisos. Nunca exporta sesiones ni intentos de acceso; tampoco copia claves TLS, roles del motor, variables de entorno, DNS ni archivos del sistema. Los hashes y los datos completos se guardan solo en el contenedor cifrado. Límite de la beta: 20 MiB en adjuntos vinculados y 32 MiB de archivo cifrado.

Ejemplo de respaldo manual desde el directorio del despliegue (Bash, terminal privada; no incluir la frase en argumentos, historial, logs ni archivos de configuración):

```bash
read -rsp 'Frase exclusiva de respaldo: ' WILO_PHRASE; echo
printf '%s\n' "$WILO_PHRASE" | docker compose exec -T web node scripts/recovery.mjs create /backups/empresa-2026-12-21.wmbak
printf '%s\n' "$WILO_PHRASE" | docker compose exec -T web node scripts/recovery.mjs verify /backups/empresa-2026-12-21.wmbak
unset WILO_PHRASE
```

El nombre de archivo es un ejemplo; utiliza uno único por fecha/hora. El volumen `respaldos` reside en el mismo VPS, por lo que **debe copiarse a almacenamiento externo aislado del cliente**. Por ejemplo, exporta el archivo cifrado con `docker compose cp web:/backups/empresa-2026-12-21.wmbak ./empresa-2026-12-21.wmbak` y guárdalo fuera del servidor con acceso restringido. Conserva la frase en un gestor de secretos independiente. El archivo se crea con modo 0600 y sin sobrescribir existentes. Un código de salida 2 significa que hay observaciones de integridad; cualquier otro error no cero exige atención.

Para ensayar una recuperación, crea una **base PostgreSQL nueva, sin tablas**, en un entorno aislado. Configura `WILO_RECOVERY_DATABASE_URL` en el entorno seguro del proceso y coloca el archivo cifrado en una ruta accesible. Con Node y las dependencias del repositorio instaladas, ejecuta:

```bash
read -rsp 'Frase de recuperación: ' WILO_PHRASE; echo
printf '%s\n' "$WILO_PHRASE" | node scripts/recovery.mjs restore /ruta/empresa-2026-12-21.wmbak
unset WILO_PHRASE
```

La herramienta rechaza bases no vacías, archivos operativos sin credenciales, copias con errores de integridad y destinos con la misma URL que la fuente. Escribe en una única transacción, relee y compara registros y adjuntos antes del commit. Conserva revision, identificadores y recibos para que un reintento offline confirmado no duplique producción. Los usuarios deben iniciar sesión nuevamente. Tras comprobar acceso, saldos, documentos y reconcilación, configura la app de prueba con el nuevo DATABASE_URL. No cambia automáticamente producción.

**Prueba:** `node --test tests/postgres.integration.js` requiere una instancia PostgreSQL de QA con permiso de crear y borrar bases/esquemas de prueba. Incluye recuperación real a una base nueva, rechazo de destino con datos y comprobación de acceso, archivos, saldos y repetición de una captura offline. No equivale a un SLA en un VPS de cliente. La versión 1.0 admite programación local opcional; la copia externa, rotación y pruebas periódicas deben configurarse y comprobarse con el cliente. Antes del piloto, acordar RPO/RTO, monitoreo, retención y respuesta a incidentes.

## Beta 0.9 · Piloto y validación

En Administración → Piloto, inicia una prueba paralela bajo un responsable. El objetivo son diez lotes distintos de la instalación, con mediciones del proceso habitual y de Wilo Mining (minutos enteros), fallos de sincronización, consultas de soporte y referencia de evidencia. Cada lote debe tener despacho y recepción; cualquier rectificación posterior obliga a revisar su medición. Las correcciones, controles e incidencias conservan su historial. Los seis controles de implementación son declaraciones manuales del responsable; no representan certificaciones de Wilo ni de una autoridad.

La revisión se calcula en el servidor sobre los registros y huellas de los adjuntos. Incidencias abiertas, controles incompletos, mediciones pendientes e integridad no comprobada impiden pasar a revisión humana. Un cambio de revisión vuelve obsoleto el resultado anterior. La instalación de demostración nunca se presenta como lista para una operación real. Una instalación PostgreSQL limpia también exige identidad configurada y cuenta de Campo habilitada. La evaluación comercial es informativa y no otorga ni reemplaza autorizaciones. El informe CSV incluye las referencias y resultados de validación; los respaldos incluyen el piloto completo.

Validar la instalación real con el cliente en paralelo, verificar individualmente las evidencias (incluida restauración externa) y acordar condiciones de soporte antes de una entrega comercial. No introducir datos reales en la demo privada alojada.

## 1.0 · Entrega, mantenimiento y diagnóstico

**Administración → Estado técnico (Centro de operación).** El servidor devuelve versión real, revisión, modo, capacidad medida de los datos y adjuntos, estado del piloto y comprobación del último respaldo local completo. El diagnóstico JSON excluye nombres, correos, registros de lotes, claves, expedientes y contenido documental. Contiene cantidades y datos técnicos de la instalación; revisar y compartir únicamente con soporte autorizado. Los perfiles de Campo y Gerencia no reciben estos datos. La pantalla de cliente PostgreSQL no ofrece abrir la demo local.

La evaluación informa condiciones pendientes; un resultado favorable solo significa **lista para revisión humana**, no que se haya autorizado la operación, cumplido la ley o terminado un contrato. Se exige piloto vigente, identidad y acceso de Campo, margen preventivo del 20% de los límites, copia completa del mismo estado verificada en las últimas 24 horas y evidencias declaradas de recuperación y soporte. El sistema no inspecciona infraestructura externa. Los límites actuales (1,7 MB de estado JSON, 6 MiB de adjuntos para copia operativa, 20 MiB para recuperación completa) siguen vigentes y deben revisarse con datos representativos; no se recomienda un despliegue de alta volumetría sin migrar y probar el almacenamiento.

### Preparación del servidor

- Un proyecto y VPS por cliente. Mantener redes, volumen PostgreSQL, almacenamiento de respaldos y credenciales separados. Nunca usar la base de demostración como plantilla de datos.
- Utilizar el archivo de ejemplo deploy/nginx.conf.example adaptado al dominio y rutas de certificados reales. Es una plantilla, no una configuración instalada. Validar con el administrador del VPS: DNS, HTTPS, red privada, acceso desde equipos del cliente, límites por IP (ajustar para usuarios detrás de NAT) y acceso al puerto 3000 solo desde loopback. No exponer la base PostgreSQL.
- El servicio web tiene una comprobación de salud en /healthz que confirma acceso a la fila de la instalación, sin entregar registros. El proxy de ejemplo restringe esa ruta a loopback. La comprobación no sustituye supervisión de espacio, certificados, red y base de datos.
- Al confirmar el acceso inicial, retirar la clave de bootstrap del entorno y recrear el contenedor, como indica el procedimiento anterior. No copiar el archivo .env ni las claves a nuevas instalaciones.
- Revisar que el cliente pueda iniciar sesión, cambiar de unidad, practicar un despacho y recepción, registrar un trabajador, consultar un informe y validar un respaldo. Realizar las pruebas de permisos y la muestra de 10 lotes.

### Respaldo completo automático opcional

El proceso ejecuta un respaldo transaccional en PostgreSQL, cifra con AES-256-GCM, escribe un archivo temporal con permiso 0600, sincroniza y vuelve a abrir/descifrar/verificar el archivo desde el volumen. Solo entonces crea el nombre definitivo sin sobrescribir anteriores. Un bloqueo de PostgreSQL impide dos trabajos simultáneos del nuevo proceso de mantenimiento. Conserva metadatos de la última ejecución y última copia que superó la verificación, sin cambiar la revisión de empresa. Una copia con hallazgos no se considera verificada; una falla conserva el recibo de la última copia buena. Los recibos no se restauran en otra base porque la copia local pertenece al servidor anterior. El recibo no prueba que siga existiendo un archivo ni que se haya enviado fuera del VPS.

Para una copia manual con registro en Centro de operación, desde el VPS:

    read -rsp 'Frase de respaldo: ' WILO_PHRASE; echo
    printf '%s\n' "$WILO_PHRASE" | docker compose exec -T web node scripts/maintenance.mjs backup /backups
    unset WILO_PHRASE

Para activar el proceso periódico, preparar un archivo de una sola línea con una frase exclusiva de 16–128 caracteres, fuera del repositorio, accesible únicamente al operador autorizado y al usuario interno node (UID 1000 de la imagen). Verificar los permisos efectivos de montaje del secreto en Docker Compose; no hacerlo legible públicamente. Guardar la frase en custodia separada. No enviarla por correo/chat. Definir en .env la ruta absoluta WILO_BACKUP_SECRET_FILE y, si se desea, WILO_BACKUP_INTERVAL_MINUTES (15–1440, predeterminado 360; acordar según el piloto). Iniciar:

    docker compose -f compose.yaml -f compose.maintenance.yaml up -d --build
    docker compose -f compose.yaml -f compose.maintenance.yaml logs maintenance

El servicio separado no publica puertos; lee el secreto como archivo montado y comparte solo el volumen de copias cifradas de esta empresa. Si no se configura el archivo de secreto, no habilitar este servicio. Si no hay copias válidas en Centro de operación, revisar logs y permisos. Acordar exportación cifrada a un destino externo realmente independiente, alertas y política de retención. No se borran copias automáticamente: controlar el espacio de /backups; conservar copias verificadas externas antes de eliminar las locales. Para demostrar recuperación, usar el procedimiento aislado de la 0.8. Las copias del servidor excluyen las capturas no sincronizadas.

### Recuperación excepcional de la cuenta titular

Solo el operador autorizado del VPS puede recuperar la contraseña del titular, desde terminal privada. No existe endpoint web para ello. La herramienta exige el correo exacto del titular activo y la nueva contraseña de 14–100 caracteres por stdin. Cambia la credencial, revoca todas las sesiones del titular, conserva sus datos, registra el evento y aumenta la revisión. Coordinar y documentar el incidente con el cliente antes de ejecutarla.

    read -rsp 'Nueva contraseña del titular: ' WILO_NEW_PASSWORD; echo
    printf '%s\n' "$WILO_NEW_PASSWORD" | docker compose exec -T web node scripts/maintenance.mjs reset-owner titular@minera.example.test
    unset WILO_NEW_PASSWORD

El correo mostrado es ficticio. Después, el titular inicia sesión con su nueva clave y vuelve a ejecutar la revisión del piloto. La herramienta no habilita un usuario suspendido ni cambia otros usuarios.

### Actualización y aceptación de cliente

1. Probar la nueva versión sobre un entorno aislado y revisar las pruebas. Mantener una referencia a la imagen y versión anterior, no sobrescribir la única copia buena.
2. Crear y releer una copia completa cifrada antes del cambio; copiarla externamente. Pausar las capturas de cambio y conciliar borradores pendientes de los dispositivos.
3. Actualizar primero el VPS piloto mediante Docker Compose desde el código de versión revisado. El esquema utiliza creación idempotente de tablas. No ejecutar una inicialización con datos ficticios sobre la base existente. Comprobar salud, acceso por perfil, revisión, saldos, documentos, integridad y respaldo.
4. Si se detecta una regresión, detener escrituras, verificar compatibilidad de la imagen anterior y recuperar solo en una base nueva si corresponde. Nunca restaurar sobre la base activa. Documentar la decisión con el cliente.
5. Registrar versión por instalación, dominio, proveedor, vencimientos, acuerdos de soporte, responsable de datos, copia externa y último ensayo de recuperación. Las claves van en custodia separada. Acordar criterios de aceptación y costos después de la prueba; no se promete un SLA por el resultado de las pruebas sintéticas.

## Historial del ZIP de entrega

Si tienes el archivo `Wilo-Mining.bundle` junto a este documento, puedes recuperar una copia con historial en otra carpeta. Desde esta carpeta, con Git instalado, ejecuta lo siguiente.

```sh
git clone Wilo-Mining.bundle ../wilo-mining-git
cd ../wilo-mining-git
git remote remove origin
git tag --list
```

Las diez etiquetas van de `v0.1.0` a `v1.0.0`. Se reconstruyeron desde las diez entregas, omitiendo el identificador del sitio. Los identificadores de los commits son propios de esta copia. La rama `main` añade el iniciador de Windows, las instrucciones y una corrección de rutas para compilar los recursos en Windows. El clon del historial requiere la compilación inicial. Para usar la demo directamente puedes quedarte en la carpeta descomprimida.
