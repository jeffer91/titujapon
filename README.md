# TituJapón — 0.3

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
Reglas públicas permiten a terceros leer metadatos, borrar o reemplazar respaldos y consumir cuota. El cifrado protege el contenido frente a lectura sin la frase, no disponibilidad ni control de acceso. No usar como sistema oficial sin autorización, autenticación y reglas restrictivas. Proteger también los respaldos JSON locales y el perfil del navegador. No hay service worker; la carga inicial y dependencias CDN requieren internet.

## Pruebas
Pruebas sintéticas del núcleo: formato matriculados, duplicados, identificación incompleta, cero inicial, nivel, nota decimal, saldo vacío, período, reimportación y conflicto; las tres secuencias JavaScript se comprobaron sintácticamente. Pendiente prueba end-to-end en navegador con IndexedDB, SheetJS, matrices completas y conexión Firebase. No se han subido archivos de estudiantes ni se han cambiado reglas remotas.
