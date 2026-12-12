# TituJapón — 0.8

## Modo escritorio (Windows, macOS, Linux)
Requisitos: Git y Node.js 22.13 o superior, con npm. Desde la terminal:
```sh
git clone https://github.com/jeffer91/titujapon.git
cd titujapon
npm install
npm start
```
Abrir la carpeta en VS Code con `code .`. Para actualizar: `git pull origin main`, `npm install`, `npm start`. Para comprobación sintáctica: `npm run check`.

Electron 45.7.0 usa una ventana de escritorio aislada y un servidor HTTP interno en 127.0.0.1:43187. Se instala SheetJS localmente; las matrices, consulta, edición y exportación funcionan sin internet una vez instaladas las dependencias. Firebase requiere internet. La base de escritorio es SQLite, en titujapon.sqlite dentro de app.getPath('userData') (normalmente %APPDATA%/TituJapón o titujapon en Windows; la pantalla muestra la ruta exacta). Al abrir por primera vez, migra automáticamente la IndexedDB del mismo perfil Electron y no la elimina. La versión web conserva su propia IndexedDB; para mover datos entre web y escritorio, usa respaldo JSON y combinar. No cambiar el puerto ni la partición antes de la migración. No se ha generado instalador .exe ni se ha ejecutado Electron de extremo a extremo. npm install generará package-lock.json; se recomienda versionarlo después de comprobarlo. No guardar datos personales ni respaldos dentro del repositorio.

## Modo web
Se conserva GitHub Pages; los archivos de la aplicación web no necesitan Electron. En web SheetJS se carga desde CDN.

Aplicación preliminar de gestión académica para titulación. Código en main, sin expedientes reales en el repositorio. Abrir por HTTPS mediante GitHub Pages (si está habilitado) o servidor HTTP local.

## Pantallas
- Carga: varios archivos XLSX/XLS, arrastrar y soltar, portapapeles tabulado, vista previa, informe JSON de incidencias, confirmación de guardado e historial.
- Base de datos: SQLite en Electron / IndexedDB en web, estudiantes agrupados por identificación, matrículas, notas, financiero sin sumar saldos repetidos, filtros, paginación, ficha, edición de campos no identificadores con historial y exportación XLSX.
- Sincronización: respaldo JSON local, combinación con validación, prueba Firestore ficticia y respaldo remoto cifrado por espacio y frase (sin cuenta ni login). No es sincronización automática por registro.

## Formatos
Matriculados: encabezado con IDENTIFICACION, APELLIDOS, NOMBRES, NIVEL, CARRERA, JORNADA, MODALIDAD, SEDE, las dos columnas de reprobadas y COORDINACIÓN.
Calificaciones: fila PERIODO antes de encabezados, NOMBRE DEL ESTUDIANTE, CEDULA, CORREO INSTITUCIONAL, TELÉFONO CELULAR, CARRERA, MODALIDAD, JORNADA, NIVEL, ASIGNATURA, DOCENTE, NOTA FINAL, ASISTENCIA, ESTADO y SALDO FINANCIERO. El período de matrículas queda vacío si no consta. No se infieren cédulas de nueve dígitos ni se aceptan identificaciones de otros formatos en esta versión. Las notas observadas se validan 0–10 y asistencia 0–100; no se infiere aprobación.
Se preservan ceros iniciales, fuentes y valores originales. Claves académicas compuestas; coincidencias exactas se consolidan, vacíos no borran valores, contradicciones se retienen. Una corrección dudosa debe revisarse y reimportarse o editarse manualmente si existe el registro. La ficha agrupa por identificación, sin resolver automáticamente variaciones de nombres.

## Firebase
Proyecto japon-49890. Configuración web pública. No enviar expedientes en claro. El respaldo remoto se comprime si el navegador lo permite y se cifra AES-256-GCM con clave PBKDF2-SHA256, sal aleatoria, 600000 iteraciones; se divide en fragmentos y guarda mediante transacción. La frase no se almacena. Antes de modificar un respaldo existente se requiere haberlo descargado/combinarlo en la sesión, y la revisión remota debe coincidir. Los conflictos bloquean la subida posterior. Límite aproximado de 6 MB cifrados en base64. Revisiones antiguas se conservan y pueden consumir cuota.
Reglas públicas permiten a terceros leer metadatos, borrar o reemplazar respaldos y consumir cuota. El cifrado protege el contenido frente a lectura sin la frase, no disponibilidad ni control de acceso. No usar como sistema oficial sin autorización, autenticación y reglas restrictivas. Proteger también los respaldos JSON locales y el perfil del navegador. No hay service worker; la carga inicial en modo web requiere internet. En Electron el procesamiento local no depende del CDN de SheetJS.

## Pruebas
Pruebas sintéticas del núcleo: formato matriculados, duplicados, identificación incompleta, cero inicial, nivel, nota decimal, saldo vacío, período, reimportación y conflicto; las tres secuencias JavaScript se comprobaron sintácticamente. Pendiente prueba end-to-end en navegador con IndexedDB, SheetJS, matrices completas y conexión Firebase. No se han subido archivos de estudiantes ni se han cambiado reglas remotas.

## Motor SQLite de escritorio (0.5)
- Usa node:sqlite del proceso principal de Electron, sin módulo nativo de terceros. El renderer solo tiene IPC de operaciones permitidas; no tiene SQL arbitrario ni acceso Node.
- Tablas físicas: estudiantes, matriculas, calificaciones, carreras, periodos, sedes, modalidades, jornadas, asignaturas, docentes, importaciones, incidencias, metadata. Vistas registros y financiero. La identidad es una clave de texto única; las claves académicas compuestas actuales se conservan. Nombres/contactos, originales y revisiones permanecen en el registro JSON compatible para no perder variantes. No se inventan intentos de evaluación ni IDs académicos no disponibles. No hay tablas independientes de contactos, auditoría o cola de sincronización.
- 20 índices B-tree explícitos: identidad, nombre normalizado, carrera, periodo, carrera+periodo, identidad+periodo, sede, estado, asignatura y saldo, en cada tabla académica. Dos índices FTS5 trigram opcionales para nombres de tres caracteres o más (fallback a búsqueda directa si el motor carece de FTS5). Búsqueda numérica por prefijo de identificación. Claves foráneas activadas, modo WAL, synchronous FULL, transacciones y sentencias preparadas.
- Las consultas, fichas y paginación de escritorio usan SQL. El importador y respaldo mantienen una copia de trabajo en memoria; los guardados envían únicamente registros nuevos/cambiados y no borran registros existentes. El historial se conserva por orden; el saldo financiero se agrupa sin sumar duplicados y se señalan discrepancias.
- Migración transaccional e idempotente de IndexedDB; si falla, no se marca como migrada ni se elimina la fuente. Respaldo JSON compatible con la versión previa. El botón de integridad ejecuta PRAGMA integrity_check y foreign_key_check.
- No copiar el archivo SQLite abierto sin el WAL; usa el respaldo JSON o cierra completamente la aplicación antes de copiar la base. El archivo local no está cifrado, protege la cuenta de Windows y el disco. El respaldo Firebase sigue cifrado y manual; no se modificaron reglas ni se implementó sincronización incremental remota.

## Pruebas reproducibles
`npm run check` comprueba sintaxis; `npm test` crea una base temporal ficticia, verifica migración, rollback, búsqueda, paginación, integridad y persistencia; `npm run bench` añade una prueba sintética de 100.000 registros. Los datos de prueba se eliminan al terminar y no se conectan a Firebase. Pendiente ejecutar el conjunto completo y la migración de Electron en Windows con el perfil real. Se verificó localmente un esquema SQL representativo con FTS5, actualización de índices, consulta agrupada, plan de índice compuesto e integridad.

## Versión 0.6
Carga compacta, registro de períodos desde el campo de carga y catálogo persistente. Se conserva el período del encabezado de cada matriz; cuando no consta, debe elegirse uno común para esos archivos (si corresponden a períodos diferentes, cargar por separado). La vista previa identifica el origen del período por hoja. Los registros históricos sin período conservan sus claves; se pueden localizar con el filtro Sin período, y no se reasignan ni eliminan automáticamente. Registrar un período no crea estudiantes. La pantalla Estadísticas combina período, carrera, sede, modalidad, jornada y nivel, con agregaciones SQLite en Electron y alternativa en memoria en web. La sede solo filtra datos explícitos, no se infiere para calificaciones. Indicadores de asignaturas, no de titulación; los saldos se cuentan por estudiante y período sin duplicarlos. Pruebas sintéticas de interpretación de períodos y estadísticas web superadas; pruebas SQLite ampliadas en npm test, pendientes de ejecución integral en escritorio.

## Versión 0.7: ficha estudiantil
Nueva pantalla con búsqueda por identificación o nombre, resultados paginados, ficha única por identificación y acceso desde Base de datos. SQLite utiliza sus consultas indexadas; web conserva la alternativa IndexedDB. Datos personales y variantes, filtros por período y carrera, matrículas, calificaciones, estados, saldo agrupado sin sumar repetidos, conflictos, referencias a archivos y filas, incidencias por identificación, edición de registros e impresión. Las incidencias y contactos abarcan toda la ficha; las tablas académicas y financieras se filtran. Los datos sin período se mantienen separados. La matriz de cursos todavía no se importa y la sección de cursos informa esa limitación; no se certifican requisitos de titulación. No hay cambios de esquema ni nuevas dependencias. Cinco pruebas sintéticas de consolidación y filtros superadas; falta comprobar la interfaz y la impresión en Electron.

## Versión 0.8 — importador universal
Los tres formatos reconocidos son matriculados y materias reprobadas, calificaciones/saldos (cualquier período compatible) y matriculados en cursos/escuela. Los cuatro Excel de referencia suman 14.965 filas originales: 2.173 matrículas, 2.899 calificaciones 2026, 332 calificaciones 2027 y 9.561 inscripciones en cursos. Se comprobó que los cuatro declaran erróneamente la dimensión A1; la lectura usa nodim y reconstruye el rango a partir de las celdas. Los datos no se incluyen en el repositorio.

Cursos: nuevo catálogo y tabla relacional de inscripciones con 13 índices B-tree adicionales y FTS5 opcional. Identidad compartida por cédula; clave de inscripción compuesta por identificación, curso, paralelo y fechas. Se conserva la nota original (incluido cero), el estado institucional, retiro, fechas, género, sede, contacto, coordinación, jornada original, registro, actividad, cierre y fuente. Nivel vacío permitido; identificación inválida y conflictos se retienen para revisión. Categorías sugeridas por reglas, no certifican requisitos. La columna JORNADA de cursos se conserva como jornada original, sin inferir modalidad.

El período de calificaciones se toma de su encabezado; las matrículas sin período requieren asignación manual. La matriz de cursos contiene varios grupos y no declara período general: referencias del nombre son orientativas; confirma por grupo curso/paralelo/fechas o conserva sin confirmar. El período general no se aplica automáticamente a cursos. Las confirmaciones no cambian la clave de la inscripción. Si se reimporta con un período contradictorio, se retiene para revisión. Los períodos históricos sin dato no se alteran automáticamente.

La vista previa coteja identificaciones válidas de cursos con registros previos y matrículas/calificaciones de la misma carga. Base de datos, ficha, estadísticas y respaldos incorporan cursos. Se separan los estados de cursos y asignaturas, y se preserva el cálculo financiero exclusivo de notas. SQLite migra la estructura de forma transaccional; la versión web sigue usando IndexedDB. No se cambian reglas ni sincronización remota de Firebase; el respaldo cifrado usa el formato compatible ampliado. No hay certificación automática de requisitos.

Pruebas: `npm.cmd run check`, `npm.cmd test` y `npm.cmd run test:excel -- "ruta1.xlsx" "ruta2.xlsx" "ruta3.xlsx" "ruta4.xlsx"` (PowerShell). La última prueba procesa en memoria, muestra conteos por archivo y prueba reimportación, sin guardar ni sincronizar expedientes. Se verificaron encabezados, dimensiones y cantidades de los cuatro archivos originales y 11 comprobaciones sintéticas del importador. Queda pendiente ejecutar la prueba integral de lectura con SheetJS, migración SQLite y la interfaz en Electron/Windows.
