# Despliegue en producción · Vercel + Railway + Neon

**Decisión:** ADR-014, confirmado el 2026-12-02.
**Audiencia:** quien despliega u opera SIGMA-FCEN.

---

## 1. Arquitectura

```text
Navegador ──HTTPS──▶ Vercel (Next.js)  ──/api/*──▶ Railway (Django + gunicorn) ──TLS──▶ Neon (PostgreSQL)
             https://<app>.vercel.app        https://<api>.up.railway.app
```

- **Vercel** sirve el frontend y **reenvía todo `/api/*` a Railway** (`rewrites` en `next.config.ts`). El navegador solo habla con el dominio de Vercel. Así las cookies de sesión (JWT `HttpOnly`) son de primera parte y funcionan en todos los navegadores, incluido Safari.
- **Railway** ejecuta el backend:
  - antes de cada despliegue aplica las migraciones (`preDeployCommand`);
  - al arrancar recoge los estáticos, que sirve WhiteNoise, y lanza gunicorn;
  - comprueba `/api/v1/health/`, que también verifica la base de datos.
- **Neon** aloja PostgreSQL.
- **Ambos servicios se despliegan solos con cada push a `main`.**

La configuración versionada está en:

| Archivo | Qué define |
|---|---|
| `backend/railway.json` | Builder, migraciones, comando de arranque, health check, política de reinicio |
| `backend/.python-version` | Python 3.12 |
| `backend/mi_proyecto/settings/production.py` | HTTPS, HSTS, cookies seguras, conexiones a Neon, estáticos, correo |
| `frontend/my-app/next.config.ts` | Proxy `/api/*` → Railway (`API_PROXY_TARGET`) |

---

## 2. Neon (base de datos)

1. Crea un proyecto en <https://console.neon.tech>. Elige una región cercana a la de Railway (por ejemplo, *US East*).
2. En **Connection Details** copia la cadena de conexión **directa**, la que **no** lleva `-pooler` en el host. Debe terminar en `?sslmode=require`.
   - La conexión con *pooler* (PgBouncer en modo transacción) no admite los cursores del lado del servidor que usa la exportación de usuarios a Excel.
3. No hace falta crear tablas: las migraciones de Railway lo hacen todo, incluida la extensión `btree_gist`.

---

## 3. Railway (backend)

1. **New Project → Deploy from GitHub repo** y elige `sigma-fcen`.
2. En el servicio, **Settings**:
   - **Root Directory:** `/backend`
   - **Config-as-code path:** `/backend/railway.json`. La ruta del archivo de configuración no sigue al *Root Directory*: escríbela completa.
   - **Branch:** `main`
   - **Watch paths:** `/backend/**`, para que un cambio solo del frontend no redespliegue la API.
3. **Networking → Generate Domain.** Anota el dominio, por ejemplo `sigma-api.up.railway.app`.
4. **Variables** (puedes pegarlas en el *Raw Editor*):

| Variable | Valor |
|---|---|
| `DJANGO_ENV` | `production` |
| `SECRET_KEY` | Una clave **nueva**, nunca la de desarrollo: `python -c "import secrets; print(secrets.token_urlsafe(50))"` |
| `ALLOWED_HOSTS` | `sigma-api.up.railway.app,healthcheck.railway.app`. El segundo es el host con el que Railway hace la verificación de salud. |
| `DATABASE_URL` | La cadena directa de Neon (paso 2) |
| `CORS_ALLOWED_ORIGINS` | `https://<app>.vercel.app`, el dominio de Vercel del paso 4. También es el origen de confianza para CSRF. |
| `COOKIE_SAMESITE` | `Lax` |
| `EMAIL_HOST` | `smtp.gmail.com` |
| `EMAIL_PORT` | `465` |
| `EMAIL_USE_SSL` | `True` |
| `EMAIL_USE_TLS` | `False` |
| `EMAIL_HOST_USER` | La cuenta de Gmail que envía |
| `EMAIL_HOST_PASSWORD` | La **contraseña de aplicación** de Gmail (no la contraseña normal). `RESEND_API_KEY` sigue aceptándose por compatibilidad. |
| `DEFAULT_FROM_EMAIL` | `SIGMA-FCEN <cuenta@gmail.com>` |
| `MEDIA_ROOT` | `/data/media`, solo si montas el volumen del paso 5 |

> `DEBUG` no hace falta: en producción siempre es `False`. No copies `NEXT_PUBLIC_API_URL` en Railway: es del frontend.

5. **Volumen para el material de estudio (recomendado).** El disco del contenedor de Railway se **borra en cada despliegue**, no solo en el primero, así que los PDF y documentos subidos se perderían con cada push a `main`. Para evitarlo:
   - en el servicio, **New → Volume**, con punto de montaje `/data`;
   - define `MEDIA_ROOT=/data/media`.
6. Despliega. En los logs deberías ver, en orden:
   - el *pre-deploy* con `migrate`;
   - `collectstatic`;
   - gunicorn escuchando;
   - el *healthcheck* en verde.
7. Comprueba en el navegador `https://sigma-api.up.railway.app/api/v1/health/`. Debe responder `{"status": "ok", "database": "ok"}`.

### Primer administrador

Las cuentas de administrador no se crean desde el registro público (ADR-009). Con la [CLI de Railway](https://docs.railway.com/guides/cli) instalada y enlazada al proyecto (`railway login` y `railway link`):

```bash
cd backend
railway ssh -- python manage.py createsuperuser
```

`createsuperuser` crea la cuenta con el rol de negocio **Administrador** (ADR-008). Desde el panel `/admin/usuarios` ya se pueden crear los demás usuarios y roles.

Opcional, para tener un catálogo inicial: `railway ssh -- python manage.py seed_catalog`.

---

## 4. Vercel (frontend)

1. **Add New → Project** e importa `sigma-fcen`.
2. **Root Directory:** `frontend/my-app`. Vercel detecta Next.js.
3. **Environment Variables** (entorno *Production*):

| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_API_URL` | `/api/v1`, relativo: el navegador llama al propio dominio de Vercel |
| `API_PROXY_TARGET` | `https://sigma-api.up.railway.app`, el dominio de Railway, sin `/api` |

4. **Settings → Git → Production Branch:** `main`.
5. Despliega y anota el dominio, por ejemplo `sigma-fcen.vercel.app`. **Vuelve a Railway** y pon ese dominio en `CORS_ALLOWED_ORIGINS`: `https://sigma-fcen.vercel.app`, sin barra final.

> Los *preview deployments* de Vercel tienen otros dominios. Su login falla por CSRF hasta que añadas ese origen a `CORS_ALLOWED_ORIGINS`, separado por comas. Es intencional: solo los orígenes declarados pueden iniciar sesión.

---

## 5. Verificación

| # | Prueba | Resultado esperado |
|---|---|---|
| 1 | `https://<api>.up.railway.app/api/v1/health/` | `{"status":"ok","database":"ok"}` |
| 2 | `https://<app>.vercel.app/api/v1/health/` (a través del proxy) | La misma respuesta |
| 3 | Iniciar sesión con el administrador | Entra al panel; al recargar sigue con la sesión iniciada |
| 4 | Registrar un estudiante `@unal.edu.co` y reservar | La reserva aparece; llega el correo de confirmación |
| 5 | Subir un material de más de 5 MB | Se sube. Si falla con 413, ver §7. |
| 6 | `https://<api>.up.railway.app/admin/` | Carga con estilos (estáticos de WhiteNoise) |

---

## 6. Operación

- **Desplegar:** fusiona a `main`. Railway (si cambió `backend/`) y Vercel despliegan solos.
- **Migraciones:** se aplican en el *pre-deploy*. Si una falla, Railway **no** cambia la versión en marcha.
- **Revertir:**
  - Railway → *Deployments* → la versión anterior → **Redeploy**;
  - Vercel → *Deployments* → **Promote to Production**.
  - Si la versión que se revierte traía una migración, revierte también la migración con `railway ssh -- python manage.py migrate <app> <migración_anterior>`, o restaura la base (siguiente punto).
- **Respaldo de la base:** Neon guarda historial y permite restaurar a un momento anterior (*Branches → Restore*). La prueba de restauración (T-10.13) sigue pendiente en FASE-10.
- **Logs:** Railway → servicio → *Logs*. gunicorn escribe el acceso, y Django las advertencias y errores, en la salida estándar.

---

## 7. Riesgos conocidos

| Riesgo | Qué hacer |
|---|---|
| **SMTP bloqueado en Railway.** Railway restringe el SMTP saliente en algunos planes. | Si los correos no llegan y el log muestra `could not be sent` o un *timeout*, revisa el plan de Railway. Las reservas **no** fallan: el envío es "best effort" y solo se registra el error. |
| **Límite de tamaño del proxy de Vercel** al subir material (ADR-012 permite hasta 20 MB) | Prueba la verificación 5. Si Vercel corta las subidas grandes, baja `MATERIAL_MAX_FILE_BYTES` (en `settings/base.py`) o habilita un dominio propio con subdominios (`app.` y `api.`) para subir directo a Railway. |
| **Material subido sin volumen** | Sin el volumen del §3.5, los archivos se pierden en cada despliegue. |
| **Neon en reposo** | El primer request tras un rato sin uso puede tardar unos segundos mientras Neon despierta. `CONN_HEALTH_CHECKS` evita errores por conexiones caducadas. |
