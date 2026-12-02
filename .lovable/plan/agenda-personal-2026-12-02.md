# Agenda personal

## Experiencia
- Reemplazar la portada de plantilla por una agenda personal en español, con navegación compacta, panel principal, calendario, tareas, perfil y notificaciones.
- Añadir vistas de agenda diaria/semanal/mensual, creación y edición de eventos y tareas, prioridades, recordatorios y filtros funcionales.
- Incorporar temas claro, oscuro y accesible para daltonismo, respetando la paleta indicada y guardando la preferencia.
- Diseñar acceso y registro con correo/contraseña y Google, opción de recordar sesión, confirmación de contraseña, recuperación y actualización de perfil.
- Mantener navegación móvil usable, incluido un control flotante discreto para abrir el menú, y permitir avisos en la aplicación y notificaciones del navegador con permiso explícito.

## Datos y seguridad
- Habilitar Lovable Cloud para autenticación y almacenamiento persistente de agenda y perfil.
- Proteger los datos por cuenta y usar los mecanismos de acceso y permisos que genera la plataforma.
- Validar el flujo de alta, acceso, recuperación, lectura y edición antes de finalizar.

## Verificación
- Probar navegación, interacciones principales y visualización móvil/escritorio; ejecutar pruebas existentes y revisar errores del proyecto.
- Añadir metadatos propios a cada página creada.

## Decisiones técnicas
- Mantener TanStack Start y la estructura de rutas existente; usar la biblioteca de componentes y tokens de diseño del proyecto.
- Usar Lovable Cloud para identidad y persistencia porque el usuario solicitó cuentas, perfil y agenda guardada.
