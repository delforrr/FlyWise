# Registro de decisiones de arquitectura

Cada archivo documenta una decisión que no se deduce leyendo el código: el contexto en que se tomó, la alternativa elegida y lo que implica. El código conserva una línea que apunta al documento.

| N.º | Decisión | Estado |
| --- | --- | --- |
| [0001](0001-proceso-unico.md) | API y worker en un solo proceso en producción (`FLYWISE_ROL=todo`) | Aceptada |
| [0002](0002-prisma-8-rc.md) | Prisma 8 fijado a versiones RC | Aceptada |
| [0003](0003-muestreo-oag.md) | Carga mensual de OAG por muestreo de rutas | Aceptada |
| [0004](0004-publicacion-otp.md) | Publicación de OTP-15 por población, con autoridad de fuente | Aceptada |

Para agregar una: copiar la estructura (Estado, Contexto, Decisión, Consecuencias, Dónde está en el código), numerar en orden y sumarla a esta tabla. Una decisión que se reemplaza no se borra: pasa a «Reemplazada por NNNN».
