# Nexo — Frontend del foro

Aplicación Angular 21 con Bootstrap 5.3 con un panel administrativo conectado a Spring Boot. Las cuentas y los perfiles usan el servicio Usuarios. La portada, los temas, los comentarios y la moderación consumen los servicios Spring.

## Ejecutar

```powershell
npm ci
npm start
```

Abrir `http://localhost:4200`. `npm run build` genera la compilación de producción y `npm test` ejecuta las pruebas del frontend con Jasmine y Karma.

## Rutas

| Ruta                     | Función                                                |
| ------------------------ | ------------------------------------------------------ |
| `/`                      | Categorías, búsqueda y conversaciones de la base       |
| `/ingresar`              | Inicio de sesión                                       |
| `/registro`              | Registro de usuario                                    |
| `/recuperar`             | Recuperación mediante código de respaldo                     |
| `/restablecer` | Redirección al formulario de recuperación              |
| `/perfil`                | Edición de nombre, correo y biografía; requiere sesión |
| `/temas/nuevo`           | Publicación de temas; requiere sesión                  |
| `/temas/:id`             | Detalle público y comentarios                          |
| `/temas/:id/editar`      | Edición exclusiva del autor                            |
| `/moderacion`            | Bloqueo y restauración; requiere ADMIN                 |
| `/administracion` | Gestión de usuarios y categorías mediante las APIs de Spring Boot |

## Comprobar el panel administrativo

1. Para un esquema Oracle de la entrega anterior, aplicar `microservicio_usuarios/migraciones/s8_perfil_recuperacion.sql` en DUOC_USUARIOS. Agrega dos columnas opcionales. Para una instalación nueva, el script base ya incluye ambas.
2. Arrancar Usuarios en 8081 y Foro en 8082. Con `npm start`, ingresar desde el menú general con una cuenta ADMIN y abrir **Administración del foro** en la cabecera.
3. Crear una categoría de prueba. Volver a cargar la página e ingresar otra vez. La categoría debe reaparecer con los datos devueltos por `GET /api/categorias`. La pestaña Red del navegador permite comprobar el código 201 al crear y 200 al consultar.
4. Probar la edición sobre esa categoría o sobre una cuenta de prueba. El panel muestra la respuesta de error si la API rechaza un cambio. Las eliminaciones piden confirmación.
5. Para seguir el recorrido en el código, abrir `features/admin/admin-page.ts` (formulario y estado), `features/admin/admin-api.ts` (peticiones HTTP) y `proxy.conf.json` (servicio de destino). Ambos archivos TypeScript están bajo `src/app/`.

## Comprobar cuenta, perfil y recuperación

Registrar una cuenta desde Angular, editar nombre, correo y biografía, cerrar sesión y volver a ingresar usando el nuevo correo. El perfil debe recuperar los valores guardados. La sesión HTTP Basic permanece en memoria mientras la aplicación está abierta. Una recarga requiere autenticarse nuevamente.

Desde el perfil, generar y guardar un código de respaldo antes de perder acceso. Una nueva emisión reemplaza el código previo. En **Olvidé mi contraseña**, introducir correo, código y nueva contraseña. El cambio consume el código. Al ingresar otra vez, se puede generar el siguiente. La base conserva únicamente el hash del código. Las cuentas existentes pueden habilitar su código desde el perfil.

## Validaciones

Nombre de 3 a 100 caracteres, correo válido de hasta 150 caracteres y comprobación de correo duplicado. Las contraseñas de registro y recuperación requieren de 10 a 64 caracteres, mayúscula, minúscula, número, símbolo y ausencia de espacios. La confirmación debe coincidir. La biografía es opcional y admite hasta 280 caracteres.

Los formularios usan Reactive Forms y atributos HTML. Los errores aparecen al abandonar el campo o enviar el formulario. Las contraseñas pueden mostrarse u ocultarse. Se bloquea el envío repetido mientras una operación está en curso.

## Estructura

- `core/services/auth.service.ts`: consumo de la API de usuarios y sesión compartida.
- `core/services/forum.service.ts`: lectura y escritura de conversaciones mediante HTTP.
- `core/guards/session.guard.ts`: acceso al perfil.
- `shared/forms`: campos compartidos y validadores.
- `features/account`: formularios de cuenta cargados bajo demanda.
- `features/forum`: portada, búsqueda y filtros.
- `src/app/**/*.spec.ts`: pruebas de servicios, formularios y navegación. Con `npm run test:coverage` se genera el informe local en `coverage/index.html` y el archivo `coverage/lcov.info` que importa SonarQube.

## Diseño responsive

Grid Bootstrap de 12 columnas. En la portada, móvil usa una columna; tablet, distribución 4+8; escritorio, 3+9. Los formularios apilan introducción y campos en móvil y los distribuyen en columnas desde tablet. Anchos de revisión: 390, 768 y 1440 píxeles.

## Operaciones del foro

Los temas admiten título de 3 a 150 caracteres, categoría existente y contenido de hasta 10000 caracteres. Los comentarios admiten hasta 5000 caracteres. Los campos obligatorios no aceptan solo espacios. El texto se muestra mediante interpolación, sin interpretar HTML.

Los visitantes pueden buscar y leer contenido público. Una sesión activa permite publicar y comentar. Solo el autor puede editar o eliminar su contenido disponible. No se elimina un tema que tenga comentarios, incluidos los bloqueados.

ADMIN puede bloquear y restaurar temas y comentarios con un motivo de 1 a 500 caracteres. La moderación conserva la autoría y el contenido. Un tema bloqueado oculta también sus comentarios; restaurarlo conserva los bloqueos individuales de esos comentarios. El panel permite filtrar por estado y tipo, y revisar el último motivo. Los contadores reflejan los comentarios visibles.

Las reglas se verifican tanto al mostrar acciones y navegar como en los métodos de ForumService. Las pruebas cubren permisos, autoría, bloqueo, restauración, contadores y validaciones.

## Alcance

El frontend funciona separado de las APIs. Los temas, comentarios y decisiones de moderación se mantienen en memoria y se reinician al recargar, junto con las cuentas. Cerrar sesión y volver a ingresar no elimina ese contenido. Los roles del navegador controlan la simulación; la autorización real pertenece a los microservicios.

## Comprobar conversaciones y moderación (semana 8)

Con Usuarios en 8081, Foro en 8082 y Moderación en 8083, iniciar Angular con `npm start`. Para actualizar un esquema de Foro de la entrega anterior, usar `microservicio_foro/migraciones/003_nombre_autor.sql` después de la migración 002. El nombre del autor se guarda al crear el contenido. Los registros anteriores conservan su ID de autor.

1. El autor publica y vuelve a abrir el tema desde la portada. El ID de la URL procede del servicio Foro.
2. Otra cuenta comenta. La búsqueda y la categoría filtran el listado público; el contador refleja los comentarios visibles.
3. Una cuenta ADMIN abre Moderación, selecciona el comentario, indica el motivo y lo bloquea. Una nueva consulta pública del tema ya no muestra ese comentario.
4. Bloquear también el tema. Desaparece de la portada; en su perfil, el autor puede leer el motivo. Restaurar el tema conserva el bloqueo individual del comentario. Restaurar el comentario lo vuelve a mostrar.
5. En la pestaña Red se pueden seguir las lecturas públicas en `/api/vistas/portada`, el CRUD en `/api/temas` y `/api/comentarios`, y las decisiones enviadas a `/api/moderacion`. Los permisos se comprueban en Spring.
