# Registro de decisiones — SIGMA-FCEN

**Función:** este archivo es el **interruptor de arranque** del proyecto. Mientras un ADR esté abierto, todo lo que dependa de él está bloqueado para implementación.

**Cómo se usa:**

1. El agente busca aquí el ADR de lo que va a construir.
2. Si el estado no es `[CONFIRMADO]`, **no implementa**: presenta la propuesta y formula la pregunta.
3. El humano responde. El agente mueve el ADR a §2 (decisiones cerradas) con fecha y autor, y actualiza las etiquetas en TRD / SAD / DDD / ficha de fase.

**Quién confirma:** Alejandro Puerta Loaiza (Scrum Master) para decisiones de proceso y producto; el equipo de desarrollo en consenso para decisiones técnicas; el cliente académico (Decanatura / Dirección Académica) para reglas de negocio institucionales.

---

## 1. Decisiones abiertas

Ordenadas por urgencia. Las de tanda 1 bloquean el inicio del proyecto.

### Tanda 1 — Bloquean FASE-00 (infraestructura)

Cerrada el 2026-09-25. Los seis ADR (ADR-001 a ADR-006) están confirmados y registrados en [§2](#2-decisiones-cerradas).

---

### Tanda 2 — Bloquean FASE-01 (identidad y acceso)

Cerrada el 2026-09-27. ADR-007, ADR-008 y ADR-009 están confirmados y registrados en [§2](#2-decisiones-cerradas).

---

### Tanda 3 — Bloquean el núcleo funcional (FASE-03 a FASE-06)

---

ADR-010 cerrado el 2026-10-11 y ADR-011 cerrado el 2026-10-19; ambos registrados en [§2](#2-decisiones-cerradas).

---

ADR-013 cerrado el 2026-12-02 y registrado en [§2](#2-decisiones-cerradas).

---

### Tanda 4 — Bloquean el cierre (FASE-10)

---

ADR-014 y ADR-015 cerrados el 2026-12-02 y registrados en [§2](#2-decisiones-cerradas). No quedan decisiones abiertas.

---

## 2. Decisiones cerradas

Se registran aquí al confirmarse. Formato obligatorio:

| ID | Decisión | Estado | Confirmado por | Fecha | Documentos actualizados |
|---|---|---|---|---|---|
| ADR-001 | Gestión de dependencias del backend: **Opción B** — `pip` + `backend/requirements.txt` + `backend/requirements-dev.txt`, con versiones fijadas exactas (`==`). Sin `uv` ni `poetry`. La configuración de herramientas vive en `ruff.toml`, `mypy.ini`, `pytest.ini` y `.coveragerc`. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-09-25 | FASE-00, SAD §4.2, README, CONTRIBUTING |
| ADR-002 | Configuración por entorno y manejo de secretos: **Opción A** — `django-environ` + paquete `settings/` dividido por entorno (`base`, `development`, `production`, `test`). `DJANGO_ENV` selecciona el módulo. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-09-25 | FASE-00, SAD §7, TRD §5 |
| ADR-003 | Estructura definitiva de carpetas y renombrado: **Opción B** — se conservan los nombres actuales: `backend/mi_proyecto/` y `frontend/my-app/`. Se crean `backend/apps/` y `backend/shared/`. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-09-25 | FASE-00, SAD §4.2 y §5.2 |
| ADR-004 | Estrategia de pruebas: `pytest` + `pytest-django` + `factory-boy` + `pytest-cov` en backend; `vitest` + `@testing-library/react` + `jsdom` en frontend. Playwright queda fuera por ahora. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-09-25 | FASE-00, SAD §8 |
| ADR-005 | Entorno de base de datos local: **Opción B** — PostgreSQL instalado localmente por cada integrante, sin `docker-compose`. Django lee `DATABASE_URL`; SQLite queda fuera del proyecto. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-09-25 | FASE-00, SAD §3 y §9, TRD §5, README |
| ADR-006 | Integración continua: GitHub Actions en cada PR hacia `develop` (backend con servicio `postgres:16`, frontend en `frontend/my-app`). Protección de `develop`: CI en verde + 1 aprobación (regla documentada en `CONTRIBUTING.md`; su aplicación en GitHub la realiza un administrador del repositorio). | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-09-25 | FASE-00, TRD §5, CONTRIBUTING, `.github/workflows/ci.yml` |
| ADR-007 | Mecanismo de autenticación: **Opción A** — JWT (`djangorestframework-simplejwt`) en cookies `HttpOnly` + `SameSite`, con protección CSRF y renovación mediante token de refresco. El SSO institucional queda como integración futura (ADR-015). | `[CONFIRMADO]` | Nicolás García Orozco | 2026-09-27 | FASE-01, SAD §7, TRD §4.1 |
| ADR-008 | Modelo de usuario y roles: **Opción A** — `User` personalizado con `email` como identificador de acceso y relación N:M con `Role` mediante `UserRole` (`unique(user, role)`). Un usuario puede tener varios roles simultáneos. `AUTH_USER_MODEL` se define en la primera migración. | `[CONFIRMADO]` | Nicolás García Orozco | 2026-09-27 | FASE-01, DDD §4.1, §5 y §8, SAD §7, TRD §2, §4, §5 y §6 |
| ADR-009 | Política de registro: (1) registro restringido al dominio `@unal.edu.co`; (2) el auto-registro asigna únicamente el rol Estudiante; (3) sin verificación por correo — la cuenta queda activa al registrarse y no se requiere SMTP en v1; (4) los roles Monitor, Docente y Administrador los asigna un administrador. | `[CONFIRMADO]` | Nicolás García Orozco | 2026-09-27 | FASE-01, DDD §4.1 y §5, TRD §4.1 y §6 |
| ADR-010 | Granularidad de franjas: (1) sesión de 60 min; (2) bloques fijos de 60 min; (3) capacidad configurable, por defecto 1; (4) máximo 1 reserva activa por estudiante, asignatura y semana; (5) plantilla semanal recurrente que genera franjas concretas; (6) anticipación mínima de 2 h para reservar. Capacidad, límite y anticipación son parámetros configurables; cada franja guarda inicio y fin explícitos. **Ampliación 2026-10-15:** la capacidad de cada franja o plantilla la elige el monitor (1 = individual, >1 = grupal); semántica de cupos R1–R4 en el detalle. | `[CONFIRMADO]` | Nicolás García Orozco (2026-10-11) · Alejandro Puerta Loaiza (ampliación) | 2026-10-11 · 2026-10-15 | FASE-03, FASE-04, DDD §4.3, §4.4, §5 y §6.1, SAD §4.4, TRD §3 |
| ADR-011 | Política de cancelación: (1) el estudiante cancela con al menos 4 h de anticipación al inicio de la franja; (2) si cancela fuera de esa ventana, la reserva queda como inasistencia (`NO_SHOW`) en su historial y el cupo se libera igualmente; (3) el monitor puede cancelar una reserva con justificación obligatoria y queda registrado el autor (la notificación se documenta como evento de dominio, no se implementa en v1); (4) sin penalización por inasistencias reiteradas en v1: solo se miden y se reportan. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-10-19 | FASE-04, DDD §4.4, §5 (RN-005) y §6.2, TRD §3 (HU-04) |
| ADR-012 | Repositorio de materiales: (1) disco local tras Django storages; (2) cualquier documento salvo ejecutables, con verificación del contenido real en formatos conocidos; (3) videos solo como enlace de YouTube embebido; (4) 20 MB por documento, configurable; (5) suben el monitor asignado y el docente de la asignatura en el período actual, ven todos los autenticados; (6) sin antivirus en v1, como deuda técnica. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-10-20 | FASE-07, DDD §4.7 y §5 (RN-008), TRD §3 (HU-08), SAD |
| ADR-013 | Métricas administrativas: seis fórmulas explícitas (monitorías realizadas, estudiantes atendidos, demanda por asignatura, horarios de mayor demanda, valoración de monitores y cumplimiento del programa), `committed_hours` como total del período, horas cumplidas como suma de `duration_minutes` de las sesiones registradas, y exportación a Excel (RF-092). Detalle abajo. | `[CONFIRMADO]` | Alejandro Puerta Loaiza (escala 1–5 y mínimo de 2: dueño de producto, 2026-11-10) | 2026-12-02 | FASE-09, DDD §5 (RN-010), TRD §4.9 y HU-10 |
| ADR-014 | Despliegue: **Vercel** (frontend) + **Railway** (backend, gunicorn + WhiteNoise) + **Neon** (PostgreSQL). Vercel reenvía `/api/*` a Railway, de modo que el navegador ve un solo sitio y las cookies de sesión son de primera parte. Despliegue automático desde `main`; migraciones en el *pre-deploy* de Railway. Guía en `docs/DESPLIEGUE.md`. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-12-02 | FASE-10, TRD (RNF-OPS-001), `docs/DESPLIEGUE.md` |
| ADR-015 | Integración con sistemas institucionales: **fuera de alcance de la versión 1**. El acceso sigue siendo por correo `@unal.edu.co` y contraseña (ADR-009); la capa de autenticación queda desacoplada para integrarla en una versión futura. | `[CONFIRMADO]` | Alejandro Puerta Loaiza | 2026-12-02 | FASE-10, TRD (RNF-INT-001) |

---

### Detalle de las decisiones cerradas

Se conserva el contexto original de cada ADR para trazabilidad.

#### ADR-001 · Gestión de dependencias del backend

- **Estado:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-09-25
- **Decisión:** **Opción B** — `pip` + `backend/requirements.txt` + `backend/requirements-dev.txt`, con versiones fijadas exactas (`==`). Sin `uv` ni `poetry`. La configuración de herramientas vive en `ruff.toml`, `mypy.ini`, `pytest.ini` y `.coveragerc`.
- **Bloqueaba:** FASE-00, y por transitividad todo el backend
- **Contexto:** `backend/` no tiene `requirements.txt` ni `pyproject.toml`. Hoy no es posible reproducir el entorno en otra máquina.

| Opción | Ventaja | Costo |
|---|---|---|
| **A. `uv` + `pyproject.toml`** (recomendada) | Resolución e instalación muy rápidas, lockfile determinista, estándar moderno | Herramienta nueva para el equipo |
| B. `pip` + `requirements.txt` + `requirements-dev.txt` | Conocido por todos, cero curva de aprendizaje | Sin lockfile real; entornos divergentes entre integrantes |

- **Pregunta:** ¿Usamos `uv` con `pyproject.toml`, o nos quedamos con `pip` y `requirements.txt`?

---

#### ADR-002 · Configuración por entorno y manejo de secretos

- **Estado:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-09-25
- **Decisión:** **Opción A** — `django-environ` + paquete `settings/` dividido por entorno (`base`, `development`, `production`, `test`). `DJANGO_ENV` selecciona el módulo.
- **Bloqueaba:** FASE-00, RNF-SEC-001
- **Contexto:** `backend/mi_proyecto/settings.py` tiene `SECRET_KEY` hardcodeada y `DEBUG = True`. El archivo `.env` ya define `DJANGO_ENV`, `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `NEXT_PUBLIC_API_URL`, `COOKIE_SAMESITE`, pero `settings.py` **no los lee**. Es una vulnerabilidad activa, no una preferencia de estilo.

| Opción | Ventaja | Costo |
|---|---|---|
| **A. `django-environ` + `settings/` por entorno** (recomendada) | Idiomático en Django, lee `DATABASE_URL` directo | Sin validación de tipos estricta |
| B. `pydantic-settings` | Validación fuerte y tipada, falla temprano | Menos convencional en proyectos Django |

- **Nota:** la `SECRET_KEY` actual ya está expuesta en el repositorio y **debe rotarse** al cerrar este ADR.
- **Pregunta:** ¿`django-environ` con módulo `settings/` dividido por entorno (`base`, `dev`, `prod`, `test`)?

---

#### ADR-003 · Estructura definitiva de carpetas y renombrado

- **Estado:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-09-25
- **Decisión:** **Opción B** — se conservan los nombres actuales: `backend/mi_proyecto/` y `frontend/my-app/`. Se crean `backend/apps/` y `backend/shared/`.
- **Bloqueaba:** FASE-00, todas las fases posteriores
- **Contexto:** hoy existen `backend/mi_proyecto/` y `frontend/my-app/`, nombres de scaffold. La documentación base propone `backend/config/` + `backend/apps/*` y `frontend/app/...`. Renombrar después de tener código cuesta mucho más que ahora.

| Opción | Ventaja | Costo |
|---|---|---|
| **A. Renombrar ahora** (recomendada): `mi_proyecto` → `config`, `frontend/my-app` → `frontend` | Alineado con la arquitectura documentada; se hace con el repo vacío | Un PR de reestructura inicial |
| B. Conservar los nombres actuales | Cero trabajo inmediato | Documentación y código divergentes de forma permanente |

- **Pregunta:** ¿Renombramos a `backend/config/` y `frontend/` en el PR de FASE-00?

---

#### ADR-004 · Estrategia de pruebas

- **Estado:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-09-25
- **Decisión:** `pytest` + `pytest-django` + `factory-boy` + `pytest-cov` en backend; `vitest` + `@testing-library/react` + `jsdom` en frontend. Playwright queda fuera por ahora.
- **Bloqueaba:** FASE-00 y, por la Ley de la prueba primero, **absolutamente todo el desarrollo**
- **Contexto:** no hay suite de pruebas en ninguno de los dos proyectos. Sin runner definido, el gate G2 no se puede ejecutar.

| Capa | Opción recomendada | Alternativa |
|---|---|---|
| Backend unitario / integración | `pytest` + `pytest-django` + `factory-boy` | `unittest` nativo de Django |
| Cobertura backend | `pytest-cov`, umbral mínimo a definir | — |
| Frontend unitario / componentes | `vitest` + `@testing-library/react` | `jest` |
| End-to-end | `playwright` | `cypress` |

- **Pregunta:** ¿Confirmas `pytest` + `pytest-django` en backend y `vitest` + Testing Library en frontend, con Playwright para E2E a partir de FASE-04?

---

#### ADR-005 · Entorno de base de datos local

- **Estado:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-09-25
- **Decisión:** **Opción B** — PostgreSQL instalado localmente por cada integrante, sin `docker-compose`. Django lee `DATABASE_URL`; SQLite queda fuera del proyecto.
- **Bloqueaba:** FASE-00
- **Contexto:** la arquitectura exige PostgreSQL; Django usa SQLite por defecto. Desarrollar sobre SQLite y desplegar sobre PostgreSQL genera fallos que solo aparecen en producción.

| Opción | Ventaja | Costo |
|---|---|---|
| **A. `docker-compose` con PostgreSQL 16** (recomendada) | Paridad exacta dev/prod, arranque de un comando | Requiere Docker instalado en las tres máquinas |
| B. PostgreSQL instalado localmente | Sin Docker | Configuración manual repetida por integrante |

- **Pregunta:** ¿Todos los integrantes pueden usar Docker Desktop, o hay que ir por instalación local de PostgreSQL?

---

#### ADR-006 · Integración continua

- **Estado:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-09-25
- **Decisión:** GitHub Actions en cada PR hacia `develop` (backend con servicio `postgres:16`, frontend en `frontend/my-app`). Protección de `develop`: CI en verde + 1 aprobación (regla documentada en `CONTRIBUTING.md`; su aplicación en GitHub la realiza un administrador del repositorio).
- **Aplicación:** protección de `develop` activa desde el 2026-09-27. Para habilitarla, el repositorio se hizo público (en cuentas gratuitas GitHub no protege ramas de repositorios privados); antes se revisó el historial y no contiene secretos vigentes.
- **Bloqueaba:** FASE-00, gate G4 automatizado
- **Contexto:** el gate G4 exige suite verde antes del merge. Sin CI, la verificación depende de la memoria de cada persona.
- **Propuesta:** GitHub Actions con un workflow que corra, en cada PR hacia `develop`: `ruff` + `mypy` + `pytest` (backend) y `eslint` + `tsc --noEmit` + `vitest` (frontend). Rama `develop` protegida: sin CI en verde y sin una aprobación, no hay merge.
- **Pregunta:** ¿Activamos protección de rama en `develop` exigiendo CI verde + 1 aprobación?

---

#### ADR-007 · Mecanismo de autenticación

- **Estado:** `[CONFIRMADO]` — Nicolás García Orozco, 2026-09-27
- **Decisión:** **Opción A** — JWT (`simplejwt`) en cookies `HttpOnly` + `SameSite`, con CSRF y refresh. SSO institucional como integración futura.
- **Bloqueaba:** FASE-01, HU-01, y todo endpoint protegido
- **Contexto:** el documento base menciona "integración con autenticación institucional" sin especificar mecanismo. Next.js y Django viven en orígenes distintos.

| Opción | Ventaja | Costo |
|---|---|---|
| **A. JWT en cookies `HttpOnly` + `SameSite`** (recomendada) | Inmune a robo por XSS, funciona con SSR de Next.js, `COOKIE_SAMESITE` ya está en `.env` | Requiere manejo de CSRF y de refresh |
| B. JWT en `localStorage` (`djangorestframework-simplejwt`) | Implementación más simple | Vulnerable a XSS; inaceptable con datos académicos |
| C. Sesiones de Django | Nativo, probado | Acoplamiento fuerte entre frontend y backend |

- **Pregunta:** ¿Confirmas JWT en cookies `HttpOnly` con `simplejwt`, dejando el SSO institucional como integración futura?

---

#### ADR-013 · Definición exacta de las métricas administrativas

- **Estado:** `[CONFIRMADO]` 2026-12-02 · Alejandro Puerta Loaiza. La escala 1–5 y el mínimo de 2 evaluaciones ya estaban confirmados desde el 2026-11-10 (gate de FASE-06).
- **Contexto:** HU-10 vale 13 puntos y es la historia más grande del backlog. Sin fórmulas explícitas, cada número del panel sería una interpretación del implementador.

**Alcance de una consulta.** Se consulta un período académico (por defecto, el actual), opcionalmente una asignatura y opcionalmente un rango de días completos en hora de Bogotá. Una sesión o una reserva entra en el alcance según su franja: la asignatura, el período y la fecha de inicio de la franja (`slot.starts_at`).

| # | Métrica | Fórmula confirmada |
|---|---|---|
| M1 | Monitorías realizadas | Número de `TutoringSession` registradas en el alcance. Se desglosa en sesiones **con asistencia** (al menos un `ATTENDED`) y sesiones **solo con inasistencia** (todas `NO_SHOW`). |
| M2 | Estudiantes atendidos | Número de estudiantes distintos con al menos un `SessionAttendance = ATTENDED` en el alcance. |
| M3 | Demanda por asignatura | Reservas del alcance cuyo estado **no** es `CANCELLED` (es decir, `CONFIRMED` + `COMPLETED` + `NO_SHOW`; la cancelación tardía ya queda como `NO_SHOW` según ADR-011), agrupadas por asignatura. Se informa aparte el desglose por estado, incluidas las canceladas, que no suman a la demanda. |
| M4 | Horarios de mayor demanda | La misma base de M3, agrupada por día de la semana y hora local de inicio de la franja. |
| M5 | Valoración de monitores | Promedio de `Evaluation.rating` (escala entera 1–5) redondeado a 2 decimales; con menos de 2 evaluaciones se muestra "sin datos suficientes". |
| M6 | Cumplimiento del programa | Por asignación (monitor, asignatura, período), siempre sobre el **período completo**; el rango de fechas no lo modifica. Ver tabla siguiente. |

| Indicador de M6 | Fórmula |
|---|---|
| Horas comprometidas | `MonitorAssignment.committed_hours`: **total del período**, no horas por semana. |
| Horas cumplidas | Σ `duration_minutes` / 60 de las sesiones que el monitor registró en franjas de esa asignatura y período. Cuenta aunque ningún estudiante haya asistido: el monitor estuvo disponible. |
| Horas faltantes | máx(comprometidas − cumplidas, 0). |
| % de cumplimiento | cumplidas / comprometidas × 100, con 1 decimal; puede superar 100. |
| Avance del período | días transcurridos (incluido hoy) / días del período, acotado entre 0 y 1. |
| Horas esperadas a la fecha | comprometidas × avance del período. |
| Estado | `COMPLETED` (cumplido) si cumplidas ≥ comprometidas; `ON_TRACK` (al día) si cumplidas ≥ esperadas; `BEHIND` (atrasado) en otro caso. |
| Horas programadas | Horas de franjas futuras no canceladas del monitor en esa asignatura y período: lo que ya tiene agendado para cerrar la brecha. |
| Franjas por registrar | Franjas ya terminadas, no canceladas, con reservas `CONFIRMED` y sin sesión registrada: horas que pueden estar cumplidas pero aún no constan. |

**Exportación (RF-092):** archivo `.xlsx` con una hoja por bloque (Resumen, Cumplimiento por monitor, Demanda por asignatura, Horarios de mayor demanda), con el mismo alcance que el panel.

---

#### ADR-012 · Repositorio de materiales: almacenamiento y límites

- **Estado:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-10-20
- **Decisión:** (1) los archivos se guardan en el disco del servidor (`MEDIA_ROOT`) detrás de la abstracción de *storages* de Django, para migrar a S3 sin tocar el código de negocio; (2) se acepta **cualquier formato de documento** salvo los ejecutables y los que el navegador puede ejecutar (`exe`, `msi`, `bat`, `cmd`, `sh`, `ps1`, `js`, `html`, `svg`, `jar`, `apk`…), y se verifica que el contenido real coincida con la extensión en los formatos conocidos; (3) **los videos no se suben**: se agregan como enlace de YouTube y se ven embebidos en la plataforma, separados de los documentos; (4) tamaño máximo por documento de 20 MB (`MATERIAL_MAX_FILE_BYTES`, configurable); (5) suben material el monitor asignado a la asignatura y el docente con un curso de la asignatura, ambos en el período actual; lo ven todos los usuarios autenticados; (6) sin antivirus en v1: se registra como deuda técnica.
- **Bloqueaba:** FASE-07, HU-08, RN-008
- **Contexto:** el documento base no define formatos, tamaños ni destino de almacenamiento.

| # | Pregunta | Propuesta a validar | Respuesta |
|---|---|---|---|
| 1 | ¿Dónde se guardan los archivos? | Sistema de archivos local en v1, con abstracción de Django storages para migrar a S3 | Aprobada |
| 2 | Formatos permitidos | `pdf`, `docx`, `pptx`, `png`, `jpg`, `zip` | Cualquier formato, bloqueando ejecutables |
| 3 | Tamaño máximo por archivo | 20 MB | Aprobada; los videos van por YouTube |
| 4 | ¿Quién puede subir? ¿Quién puede ver? | Suben monitores y docentes; ven todos los usuarios autenticados | Aprobada, limitada a la asignatura propia |
| 5 | ¿Se validan los archivos contra malware? | No en v1; se registra como deuda técnica | Aprobada |

- **Pregunta:** ¿Se aprueban las cinco propuestas de la tabla? — Sí, con los cambios de la columna «Respuesta» (2026-10-20).

---

#### ADR-011 · Política de cancelación

- **Estado:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-10-19
- **Decisión:** se aprueban las cuatro propuestas de la tabla. La ventana es un parámetro configurable (`RESERVATION_CANCEL_WINDOW_HOURS = 4`). Una cancelación tardía del estudiante libera el cupo igual que una cancelación a tiempo, pero la reserva queda en `NO_SHOW` con autor y fecha. El monitor (o un administrador) cancela con justificación obligatoria, que se guarda junto al autor. El evento `ReservationCancelled` queda documentado (DDD §7) y no se implementa en v1.
- **Bloqueaba:** FASE-04, HU-04, RN-005
- **Contexto:** HU-04 exige cancelar "con suficiente anticipación". El documento base delega explícitamente esa definición al equipo.

| # | Pregunta | Propuesta a validar |
|---|---|---|
| 1 | Ventana mínima de cancelación para el estudiante | 4 horas antes del inicio |
| 2 | ¿Qué pasa si cancela fuera de la ventana? | Se registra como inasistencia en su historial |
| 3 | ¿El monitor puede cancelar? ¿Con qué condiciones? | Sí, con justificación obligatoria y notificación |
| 4 | ¿Hay penalización por inasistencias reiteradas? | No en la versión 1; se mide y se reporta |

- **Pregunta:** ¿Se aprueban las cuatro propuestas de la tabla? — Sí, las cuatro (2026-10-19).

---

#### ADR-010 · Granularidad de franjas y reglas de conflicto

- **Estado:** `[CONFIRMADO]` — Nicolás García Orozco, 2026-10-11
- **Decisión:** se aprueban las seis propuestas de la tabla, con tres condiciones de diseño para que las reglas 1, 3, 4 y 6 se puedan ajustar sin rehacer el modelo: (a) capacidad, límite de reservas y anticipación mínima son parámetros configurables; (b) cada franja guarda `starts_at` y `ends_at` explícitos, sin asumir la duración; (c) la plantilla semanal solo genera franjas concretas con fecha, que son las que se reservan.
- **Bloqueaba:** FASE-03, FASE-04, RN-003, RN-004
- **Contexto:** "prevenir conflictos de horario" no es implementable sin números concretos.

| # | Pregunta | Propuesta a validar |
|---|---|---|
| 1 | Duración de una sesión de monitoría | 60 minutos fijos |
| 2 | ¿Las franjas se dividen en bloques fijos o el monitor define rangos libres? | Bloques fijos de 60 min |
| 3 | ¿Una franja admite un estudiante o varios (monitoría grupal)? | Capacidad configurable, por defecto 1 |
| 4 | ¿Un estudiante puede tener varias reservas activas simultáneas? | Máximo 1 por asignatura y semana |
| 5 | ¿Las franjas se repiten semanalmente o se publican fecha a fecha? | Plantilla semanal recurrente |
| 6 | ¿Con cuánta anticipación mínima se puede reservar? | 2 horas antes del inicio |

- **Pregunta:** ¿Se aprueban las seis propuestas de la tabla, o cuáles cambian?
- **Ampliación de la regla 3:** `[CONFIRMADO]` — Alejandro Puerta Loaiza, 2026-10-15. Las monitorías grupales están permitidas y la decisión es del monitor: elige la capacidad (número de cupos) de cada franja o plantilla semanal; capacidad 1 es una sesión individual y mayor que 1, una sesión grupal. Semántica acordada de cupos:

| # | Regla |
|---|---|
| R1 | Una franja sigue `AVAILABLE` (visible en la búsqueda y reservable) mientras las reservas `CONFIRMED` sean menos que su capacidad; pasa a `RESERVED` (llena) solo cuando las reservas `CONFIRMED` igualan la capacidad. Si se cancela una reserva de una franja llena, vuelve de `RESERVED` a `AVAILABLE`. |
| R2 | El monitor no puede retirar una franja, mover su hora de inicio ni desactivar las franjas futuras de una plantilla mientras la franja tenga al menos una reserva `CONFIRMED`: CA-HU05-4 y RN-003.4 se aplican por conteo de reservas, no solo por el estado `RESERVED`. Tampoco puede bajar la capacidad por debajo del número de reservas `CONFIRMED`. |
| R3 | Un estudiante tiene como máximo una reserva por franja. Las reglas vigentes ya lo implican y se conservan: RN-004.4 (sin reservas `CONFIRMED` solapadas) y RN-004.7 (una reserva activa por asignatura y semana). |
| R4 | La búsqueda expone los cupos restantes (capacidad − reservas `CONFIRMED`). Se implementa en FASE-04, cuando exista `Reservation`. |

  Las validaciones de FASE-03 (`update_slot`, `cancel_slot`, `deactivate_template`) comprueban solo el estado, lo cual es correcto mientras no exista `Reservation`; FASE-04 las cambia a un conteo de reservas `CONFIRMED` bajo bloqueo de fila.
- **Costo de revertir:** bajo para 1, 3, 4 y 6 gracias a las condiciones (a) y (b); alto para 2 (algoritmo de solapamiento y pantalla del monitor) y moderado para 5 (gracias a la condición (c)). Cualquier cambio es más barato antes de FASE-04, cuando aún no hay reservas guardadas.

---

#### ADR-008 · Modelo de usuario y representación de roles

- **Estado:** `[CONFIRMADO]` — Nicolás García Orozco, 2026-09-27
- **Decisión:** **Opción A** — `User` custom + `UserRole` (N:M). Un mismo usuario puede tener varios roles a la vez (p. ej. estudiante y monitor).
- **Bloqueaba:** FASE-01, FASE-02, modelo de datos completo
- **Contexto:** hay cuatro roles (Estudiante, Monitor, Docente, Administrador). Una persona puede ser simultáneamente estudiante y monitor — caso real y frecuente en monitorías. El modelo debe decidirse **antes** de la primera migración, porque cambiar `AUTH_USER_MODEL` después es extremadamente costoso.

| Opción | Ventaja | Costo |
|---|---|---|
| **A. `User` custom + tabla `UserRole` (N:M)** (recomendada) | Soporta roles múltiples y simultáneos; refleja la realidad | Comprobaciones de permiso algo más elaboradas |
| B. `User` custom con campo `role` único | Simple de consultar | No representa al estudiante que además es monitor |
| C. Grupos nativos de Django | Cero modelo propio | Semántica de negocio diluida en infraestructura |

- **Pregunta clave adicional:** ¿un mismo usuario puede tener varios roles al mismo tiempo? De esta respuesta depende todo el modelo de dominio.
- **Pregunta:** ¿`User` custom con relación N:M a `Role`, definido en la primera migración?

---

#### ADR-009 · Política de registro y verificación institucional

- **Estado:** `[CONFIRMADO]` — Nicolás García Orozco, 2026-09-27
- **Decisión:** (1) solo `@unal.edu.co`; (2) el auto-registro asigna el rol Estudiante; (3) sin verificación por correo, sin SMTP en v1; (4) Monitor, Docente y Administrador los asigna el administrador.
- **Bloqueaba:** HU-01
- **Contexto:** HU-01 dice "registrarme con mis datos institucionales" sin definir qué valida el sistema ni quién asigna el rol.

Preguntas encadenadas que deben resolverse juntas:

| # | Pregunta | Impacto |
|---|---|---|
| 1 | ¿Se restringe el registro a un dominio de correo institucional? ¿Cuál? | Validación en el serializer |
| 2 | ¿El usuario elige su rol al registrarse, o el administrador lo asigna? | Flujo completo de alta |
| 3 | ¿La cuenta requiere verificación por correo antes de activarse? | Se necesita servicio SMTP en FASE-00 |
| 4 | ¿Quién crea a los monitores: se auto-registran o los da de alta el administrador? | Regla de negocio de HU-05 |

- **Pregunta:** ¿Cuál es el flujo de alta aprobado, respondiendo las cuatro preguntas de la tabla?

---

## 3. Decisiones heredadas del documento base

Provienen de la definición original del proyecto y se consideran confirmadas por el cliente académico.

| ID | Decisión | Estado | Fuente |
|---|---|---|---|
| ADR-000-a | Backend en Python + Django + Django REST Framework | `[CONFIRMADO]` | Documentación base §7 |
| ADR-000-b | Frontend en Next.js + React + TypeScript | `[CONFIRMADO]` | Documentación base §7 |
| ADR-000-c | Base de datos PostgreSQL | `[CONFIRMADO]` | Documentación base §7 |
| ADR-000-d | Comunicación por API REST sobre JSON | `[CONFIRMADO]` | Documentación base §8 |
| ADR-000-e | Git Flow (`main` / `develop` / `feature/*`) con PR obligatoria hacia `develop` | `[CONFIRMADO]` | Documentación base §7, §14 |
| ADR-000-f | Scrum como marco de trabajo; Jira como gestor del backlog | `[CONFIRMADO]` | Documentación base §14 |
| ADR-000-g | Una historia no está terminada sin pruebas que verifiquen sus criterios de aceptación | `[CONFIRMADO]` | Documentación base §15 |
| ADR-000-h | La deuda técnica se registra explícitamente en Jira | `[CONFIRMADO]` | Documentación base §15 |

---

## 4. Resumen de bloqueo por fase

| Fase | ADR que debe cerrarse antes de iniciar |
|---|---|
| FASE-00 | Ninguno (ADR-001 a ADR-006 confirmados el 2026-09-25) |
| FASE-01 | Ninguno (ADR-007 a ADR-009 confirmados el 2026-09-27) |
| FASE-02 | Ninguno (ADR-008 confirmado el 2026-09-27) |
| FASE-03 | Ninguno (ADR-010 confirmado el 2026-10-11) |
| FASE-04 | Ninguno (ADR-010 confirmado el 2026-10-11 y ADR-011 el 2026-10-19) |
| FASE-05 | Ninguno por ADR (ADR-010 confirmado) |
| FASE-06 | Ninguno (escala 1–5 y mínimo de 2 evaluaciones de ADR-013, y anonimato frente al monitor de RF-062, confirmados el 2026-11-10) |
| FASE-07 | Ninguno (ADR-012 confirmado el 2026-10-20) |
| FASE-08 | Ninguno (ADR-008 confirmado; RF-083 confirmado el 2026-11-10 por el dueño de producto: "dificultades frecuentes" son los `Topic` más repetidos en las sesiones de los cursos del docente, ordenados por frecuencia, sin migraciones nuevas) |
| FASE-09 | Ninguno (ADR-013 confirmado el 2026-12-02) |
| FASE-10 | Ninguno (ADR-014 y ADR-015 confirmados el 2026-12-02) |

> **0 decisiones abiertas. 15 cerradas. FASE-01 ya no tiene ADR bloqueantes; su inicio depende del DoD de FASE-00 y de confirmar sus contratos y criterios (gate G1).**
