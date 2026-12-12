# TituJapón — 0.4

## Modo escritorio (Windows, macOS, Linux)
Requisitos: Git y Node.js 22 o superior, con npm. Desde la terminal:
```sh
git clone https://github.com/jeffer91/titujapon.git
cd titujapon
npm install
npm start
```
Abrir la carpeta en VS Code con `code .`. Para actualizar: `git pull origin main`, `npm install`, `npm start`. Para comprobación sintáctica: `npm run check`.

Electron 45.7.0 usa una ventana de escritorio aislada y un servidor HTTP interno en 127.0.0.1:43187. Se instala SheetJS localmente; las matrices, consulta, edición y exportación funcionan sin internet una vez instaladas las dependencias. Firebase requiere internet. La base IndexedDB persiste en el perfil de Electron y es independiente de la del navegador; para migrar usa respaldo JSON y combinar. No cambiar el puerto ni la partición si se quiere conservar el mismo origen local. No se ha generado instalador .exe ni se ha ejecutado Electron de extremo a extremo. npm install generará package-lock.json; se recomienda versionarlo después de comprobarlo. No guardar datos personales ni respaldos dentro del repositorio.

## Modo web
Se conserva GitHub Pages; los archivos de la aplicación web no necesitan Electron. En web SheetJS se carga desde CDN.

Aplicación preliminar de gestión académica para titulación. Código en main, sin expedientes reales en el repositorio. Abrir por HTTPS mediante GitHub Pages (si está habilitado) o servidor HTTP local.

## Pantallas
- Carga: varios archivos XLSX/XLS, arrastrar y soltar, portapapeles tabulado, vista previa, informe JSON de incidencias, confirmación de guardado e historial.
- Base de datos: IndexedDB, estudiantes agrupados por identificación, matrículas, notas, financiero sin sumar saldos repetidos, filtros, paginación, ficha, edición de campos no identificadores con historial y exportación XLSX.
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
