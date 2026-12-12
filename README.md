# TituJapón

Prototipo inicial de una aplicación de gestión de titulación para el Instituto Japón. No constituye un sistema oficial ni está autorizado para procesar expedientes reales.

## Ejecución
Abrir mediante GitHub Pages o un servidor HTTP local (no mediante file://). Requiere internet para el SDK de Firebase. No requiere npm ni inicio de sesión.

## Estado 0.2
- Navegación responsive de diez módulos.
- Panel de indicadores calculados a partir de seis registros ficticios.
- Filtros por carrera, período y código ficticio.
- Estudiantes y reportes: consulta demostrativa; restantes módulos: marcadores de posición.
- Conexión configurada a Cloud Firestore mediante SDK modular CDN. Prueba manual de lectura y escritura sobre pruebas_titujapon/conexion, solo datos ficticios. No existe persistencia de estudiantes, importación, autenticación ni exportación.

## Alcance propuesto
1. Estudiantes e importación con validación de datos y duplicados.
2. Catálogos configurables de carreras, sedes, períodos y cohortes.
3. Requisitos, responsables y evidencias.
4. Modalidades, rúbricas, evaluaciones y reglas versionadas.
5. Tutorías, tribunales, defensas y cronogramas.
6. Actas, expedientes y reportes de eficiencia terminal.
7. Accesos por rol, auditoría y copias de seguridad.

## Pendiente de confirmar
Flujo institucional real, modalidades, requisitos, reglas de aprobación, responsables, plantillas, fuentes de datos y usuarios. No trasladar reglas ni datos de otra institución sin validación.

## Seguridad y privacidad
Este repositorio es público. No incluir nombres de estudiantes, identificaciones, notas, expedientes, contraseñas, tokens ni documentos internos. Antes de utilizar datos reales, contar con autorización institucional, backend con autenticación y permisos en servidor, almacenamiento protegido, controles de acceso, auditoría y pruebas de seguridad. No almacenar expedientes en localStorage ni en GitHub Pages. Las decisiones de infraestructura y tratamiento de datos requieren aprobación institucional.

## Verificación
Revisar navegación, filtros, búsqueda por código (confirmar con Enter o al salir del campo), estados vacíos, recuentos y diseño móvil. La ejecución del navegador y la conexión efectiva todavía no se han validado. Pulsar Probar lectura y escritura y comprobar el resultado en pantalla.
