# DDD — Diseño Dirigido por el Dominio · SIGMA-FCEN

| Campo | Valor |
|---|---|
| Sistema | SIGMA-FCEN |
| Versión | 1.0 |
| Fecha | 2026-09-24 |
| Estado global | `[PROPUESTA]` — ADR-008 cerrado (2026-09-27); el resto del modelo de dominio no se implementa hasta cerrar ADR-010 |
| Documentos relacionados | [`TRD.md`](TRD.md) · [`SAD.md`](SAD.md) · [`DECISIONES-ABIERTAS.md`](DECISIONES-ABIERTAS.md) |

> **Advertencia crítica:** cambiar `AUTH_USER_MODEL` o el modelo de agregados después de la primera migración es una de las operaciones más caras en Django. ADR-008 quedó cerrado el 2026-09-27: `AUTH_USER_MODEL` va en la **primera** migración de `apps/accounts`. Riesgo R-04 del TRD.

---

## 1. Para qué sirve este documento

Fija el **lenguaje ubicuo**: el vocabulario único que usan la conversación con el cliente, la documentación, el código, las pruebas y la interfaz. Si un término no está aquí, no existe en el código.

También define **dónde vive cada regla de negocio** y **qué no puede ser falso nunca** (invariantes). El SAD dice cómo se estructura el software; este documento dice qué significa el negocio.

---

## 2. Lenguaje ubicuo

Tabla normativa. La columna "Código" es obligatoria: los identificadores en inglés se escriben exactamente así.

| Español (negocio) | Código (inglés) | Definición precisa |
|---|---|---|
| Usuario | `User` | Persona con acceso al sistema, identificada por su correo institucional |
| Rol | `Role` | Conjunto de capacidades: `STUDENT`, `MONITOR`, `TEACHER`, `ADMIN` |
| Departamento | `Department` | Unidad académica de la facultad (por ejemplo, Matemáticas, `MAT`) a la que pertenece cada asignatura |
| Asignatura | `Subject` | Materia del plan de estudios (código y nombre), independiente del período |
| Curso | `Course` | Instancia de una asignatura en un período académico, con docente asignado |
| Asignación de monitoría | `MonitorAssignment` | Autorización de un monitor para atender una asignatura |
| Franja de disponibilidad | `AvailabilitySlot` | Bloque de tiempo concreto que un monitor publica como atendible |
| Reserva | `Reservation` | Compromiso de un estudiante sobre una franja específica |
| Sesión de monitoría | `TutoringSession` | Registro de lo ocurrido en una monitoría efectivamente realizada |
| Asistencia | `attendance` | Atributo de la sesión: asistió, no asistió |
| Tema trabajado | `Topic` | Asunto académico abordado durante una sesión |
| Evaluación | `Evaluation` | Calificación y comentario del estudiante sobre una sesión |
| Material académico | `Material` | Recurso de apoyo asociado a una asignatura |
| Período académico | `AcademicTerm` | Semestre o ciclo en el que existen los cursos |

### 2.1 Términos prohibidos

Palabras que generan ambigüedad. No aparecen en código, documentación ni interfaz.

| Prohibido | Por qué | Usar en su lugar |
|---|---|---|
| "Clase" | Se confunde con clase magistral y con clase de programación | `TutoringSession` |
| "Cita" / "Appointment" | No distingue el compromiso del registro posterior | `Reservation` o `TutoringSession` |
| "Profesor" | Ambiguo entre docente titular y monitor | `Teacher` o `Monitor`, según corresponda |
| "Horario" a secas | Confunde la plantilla con la franja concreta | `AvailabilitySlot` |
| "Nota" | Se confunde con calificación académica del estudiante | `Evaluation` (del servicio, no del estudiante) |

### 2.2 La distinción que más errores evita

**Reserva ≠ Sesión.**

- La **reserva** es un compromiso futuro. Puede cancelarse. Vive antes del hecho.
- La **sesión** es el registro de lo que ocurrió. No se cancela: se registra, con asistencia o sin ella.

Una reserva cancelada **nunca** produce una sesión. Una sesión siempre proviene de exactamente una reserva confirmada.

---

## 3. Contextos delimitados

Cinco contextos. Cada uno corresponde a un grupo de apps del backend (SAD §4.2).

```text
┌───────────────────────┐        ┌────────────────────────┐
│   IDENTIDAD Y ACCESO  │        │   CATÁLOGO ACADÉMICO   │
│  User · Role          │───────▶│  Subject · Course      │
│  Autenticación        │        │  MonitorAssignment     │
└───────────┬───────────┘        └───────────┬────────────┘
            │                                │
            ▼                                ▼
┌──────────────────────────────────────────────────────────┐
│                    AGENDAMIENTO (núcleo)                  │
│  AvailabilitySlot · Reservation                           │
│  Reglas de conflicto y cancelación                        │
└───────────────────────────┬──────────────────────────────┘
                            ▼
┌──────────────────────────────────────────────────────────┐
│                  REGISTRO ACADÉMICO                       │
│  TutoringSession · Topic · Evaluation · Material          │
└───────────────────────────┬──────────────────────────────┘
                            ▼
┌──────────────────────────────────────────────────────────┐
│              ANÁLISIS (solo lectura)                      │
│  Métricas agregadas. No escribe en otros contextos.       │
└──────────────────────────────────────────────────────────┘
```

| Contexto | Núcleo del negocio | Apps | Fases |
|---|---|---|---|
| Identidad y acceso | Quién es y qué puede hacer | `accounts` | 01 |
| Catálogo académico | Qué se enseña y quién lo atiende | `academics` | 02 |
| **Agendamiento** | **Corazón del sistema** | `availability`, `reservations` | 03, 04 |
| Registro académico | Qué ocurrió y qué valor tuvo | `tutoring_sessions`, `evaluations`, `materials` | 05, 06, 07 |
| Análisis | Qué dicen los datos | `analytics` | 08, 09 |

> **Agendamiento es el subdominio principal.** Ahí se concentra la complejidad real (concurrencia, solapamientos, cancelaciones) y ahí debe ir el mayor esfuerzo de diseño y pruebas. El resto es CRUD con permisos.

---

## 4. Agregados y entidades

Un **agregado** es la frontera de consistencia: todo lo que dentro de él debe ser verdad al mismo tiempo, en la misma transacción.

### 4.1 Agregado `User` · raíz · `[IMPLEMENTADO]` FASE-01

Modelo final en `backend/apps/accounts/models.py` (migraciones `0001` a `0009`). `AUTH_USER_MODEL = "accounts.User"` desde la migración inicial.

**`User`** — hereda de `AbstractBaseUser` y `PermissionsMixin` de Django.

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID (clave primaria) | Generado con `uuid4`, no editable: no revela volumen ni permite enumeración |
| `email` | `EmailField` único | Identificador de acceso (`USERNAME_FIELD`); se guarda en minúsculas y tiene además un índice único sobre `Lower(email)` (RN-001.1). Dominio `@unal.edu.co` validado en la API — `[CONFIRMADO]` ADR-009 |
| `first_name`, `last_name` | Texto, máximo 150 | Opcionales en el modelo; obligatorios en registro y alta administrativa |
| ~~`institutional_id`~~ | — | `[OBSOLETO]` — descartado: el correo `@unal.edu.co` es el único identificador (Nicolás García Orozco, 2026-09-27) |
| `is_active` | Booleano, por defecto verdadero | Desactivación lógica; nunca se borra físicamente (RF-025) |
| `is_staff` | Booleano, por defecto falso | Solo da acceso al sitio de administración de Django; **no** es un rol de negocio (ADR-008) |
| `date_joined` | Marca de tiempo | UTC (`USE_TZ = True`) |
| `password`, `last_login`, `is_superuser`, `groups`, `user_permissions` | Heredados de Django | Contraseña con hash; los permisos y grupos de Django no se usan para la autorización de negocio |
| `roles` | N:M con `Role` a través de `UserRole` | Roles de negocio simultáneos (ADR-008) |

**`Role`** — catálogo fijo de cuatro roles, sembrado por la migración `0003_seed_roles`.

| Campo | Tipo | Notas |
|---|---|---|
| `code` | Texto único, máximo 16 | Valores: `STUDENT` (Estudiante), `MONITOR` (Monitor), `TEACHER` (Docente), `ADMIN` (Administrador). Una restricción `CHECK` (`accounts_role_code_valid`) impide valores fuera de esa lista |

**`UserRole`** — tabla intermedia `[CONFIRMADO]` ADR-008.

| Campo | Tipo | Notas |
|---|---|---|
| `user` | FK a `User`, `PROTECT` | `PROTECT` respalda RF-025 también en el ORM |
| `role` | FK a `Role`, `PROTECT` | — |

Restricción única `(user, role)` (`accounts_userrole_unique`, RN-002): un rol se asigna a un usuario como máximo una vez.

**Protección contra borrado (RF-025):** `User.delete()` y `User.objects.all().delete()` lanzan `AccountDeletionError`; las claves foráneas hacia `User` son `PROTECT`.

**Superusuario:** `create_superuser` exige `is_staff` e `is_superuser` y además asigna el rol `ADMIN`; sin ese rol, `IsAdmin` lo rechazaría.

**Invariantes implementadas:**

- Un usuario inactivo no puede autenticarse ni renovar su sesión (RN-002.4, CA-HU11-2). *Que no pueda ser destinatario de reservas nuevas se implementa en FASE-04.*
- El auto-registro crea una cuenta activa con el rol `STUDENT` y ningún otro (RN-001.4).
- Siempre queda al menos un administrador activo: un administrador no puede desactivarse ni quitarse el rol `ADMIN` a sí mismo, y nadie puede desactivar o degradar al último administrador activo (`domain/rules.py::ensure_admin_remains`; respuesta `400`). Los servicios bloquean con `select_for_update` la cuenta afectada y a los administradores activos para evitar carreras.
- La desactivación informa su impacto antes de confirmarse (CA-HU11-3). `future_reservations` cuenta las reservas `CONFIRMED` futuras de la cuenta, como estudiante o como monitor de la franja (T-01.12 completada en FASE-04, T-04.18).

#### 4.1.1 Registro de auditoría `AuditLog` · `[IMPLEMENTADO]` FASE-01

Toda operación administrativa sobre cuentas deja una entrada (CA-HU11-5, driver D-6 del SAD). La escriben los servicios de `apps/accounts/services.py` en la misma transacción que el cambio.

| Campo | Tipo | Notas |
|---|---|---|
| `id` | Entero autoincremental (`BigAutoField`) | — |
| `actor` | FK a `User`, `PROTECT` | Quién ejecutó la operación |
| `target` | FK a `User`, `PROTECT` | Cuenta afectada |
| `action` | Texto, máximo 32 | `USER_CREATED`, `USER_UPDATED`, `USER_ACTIVATED`, `USER_DEACTIVATED`, `ROLES_CHANGED`; restricción `CHECK` `accounts_auditlog_action_valid` |
| `changes` | JSON | Siempre `campo → [antes, después]`; en una creación el valor anterior es `null` (o `[]` para roles) |
| `context` | JSON | Hechos que no son cambios de campos; por ejemplo, el impacto de una desactivación |
| `created_at` | Marca de tiempo | Asignada al insertar |

- Índices: `(target, -created_at)` para el historial de una cuenta y `(-created_at)` para el listado global. Orden por defecto: más reciente primero.
- **Solo inserción:** el ORM rechaza `save()` sobre entradas existentes, `update()` y `delete()` con `AuditLogImmutableError`; la migración `0006_audit_log_append_only` añade un *trigger* de PostgreSQL que rechaza `UPDATE` y `DELETE` incluso desde SQL directo.
- Nunca almacena contraseñas ni credenciales.
- En FASE-01 no existe endpoint de consulta del registro; se consulta en base de datos.

---

### 4.2 Agregado `Course` · raíz, con `Subject` y `MonitorAssignment` · `[CONFIRMADO]` 2026-09-29

Contratos y modelo confirmados el 2026-09-29 (ficha de [FASE-02](fases/FASE-02-catalogo-academico.md) §4). Vive en `backend/apps/academics/models.py`.

| Entidad | Campos clave | Notas |
|---|---|---|
| `Department` | `code` único, `name` único, `is_active` | Unidad académica (por ejemplo `MAT`, Matemáticas). El código se guarda en mayúsculas |
| `Subject` | `code` único, `name`, `credits`, `department`, `is_active` | Existe independientemente del período. `department` es FK `PROTECT` a `Department`; el código se guarda en mayúsculas |
| `AcademicTerm` | `code` único, `start_date`, `end_date` | Código con formato `AAAA-S`, semestre `1` o `2` (por ejemplo `2026-1`) |
| `Course` | `subject`, `term`, `teacher`, `group` | Instancia en un período; `teacher` es opcional hasta que el administrador lo asigna |
| `MonitorAssignment` | `monitor`, `subject`, `term`, `committed_hours` | Autoriza a un monitor sobre una asignatura en un período |

**Invariantes:**

- `Department.code`, `Department.name`, `Subject.code` y `AcademicTerm.code` son únicos en base de datos.
- `Subject.credits > 0` y `MonitorAssignment.committed_hours > 0` (restricciones `CHECK`).
- `AcademicTerm.end_date > start_date` y el código cumple `^\d{4}-[12]$` (restricciones `CHECK`).
- Un `Course` pertenece a exactamente un `Subject` y un `AcademicTerm`, y es único por `(subject, term, group)`.
- `MonitorAssignment` es única por `(monitor, subject, term)`.
- El docente de un curso tiene el rol `TEACHER`, y el monitor de una asignación el rol `MONITOR` (RN-002).
- Una asignatura inactiva no admite franjas nuevas (T-02.7; la franja llega en FASE-03).
- Borrar un departamento, asignatura o período con datos asociados está bloqueado (`PROTECT`); se desactivan.
- `committed_hours` alimenta la métrica de cumplimiento (ADR-013).

**Período actual:** el que contiene la fecha de hoy; si ninguno la contiene, el más reciente ya terminado; si no hay ninguno pasado, el próximo en empezar.

---

### 4.3 Agregado `AvailabilitySlot` · raíz, con `SlotTemplate` · `[CONFIRMADO]` 2026-10-11

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID | — |
| `monitor` | FK a `User` | Debe tener rol `MONITOR` |
| `subject` | FK a `Subject` | Activa; debe existir `MonitorAssignment` en el período |
| `term` | FK a `AcademicTerm` | La franja cae dentro de las fechas del período |
| `template` | FK a `SlotTemplate`, nulo | Plantilla semanal que la generó |
| `starts_at`, `ends_at` | Marca de tiempo UTC | RNF-DAT-001; bloque de 60 min que empieza en punto o a la media (hora de Bogotá) |
| `capacity` | Entero | `[CONFIRMADO]` ADR-010; la elige el monitor, por defecto 1 (1 = individual, >1 = grupal; ampliación 2026-10-15) |
| `status` | `AVAILABLE` · `RESERVED` · `CANCELLED` · `EXPIRED` | `RESERVED` significa llena: reservas `CONFIRMED` = capacidad (§6.1) |
| `modality` | `IN_PERSON` · `VIRTUAL` | `[CONFIRMADO]` 2026-10-11 |
| `location` | Texto | Aula o enlace; obligatorio |

**Invariantes:**

- `ends_at > starts_at`.
- Dos franjas del mismo monitor no se solapan (RN-003).
- Una franja con al menos una reserva confirmada no se elimina ni cambia su hora de inicio, y su capacidad no baja del número de reservas confirmadas (RN-003.4).
- `starts_at` está en el futuro al crearse.
- Retirar una franja la pasa a `CANCELLED`; la fila no se borra.

**`SlotTemplate`** (plantilla semanal, ADR-010): `monitor`, `subject`, `term`, `weekday`, `start_time` local, `capacity`, `modality`, `location`, `is_active`. Al crearse genera las franjas concretas de cada semana hasta el fin del período, en una transacción; si alguna se solapa no se crea ninguna. Desactivarla cancela sus franjas futuras sin reservas confirmadas. Detalle en `fases/FASE-03-disponibilidad.md` §4.

---

### 4.4 Agregado `Reservation` · raíz · **el más crítico**

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID | — |
| `slot` | FK a `AvailabilitySlot` | — |
| `student` | FK a `User` | Debe tener rol `STUDENT` |
| `status` | `CONFIRMED` · `CANCELLED` · `COMPLETED` · `NO_SHOW` | Máquina de estados §6.2 |
| `student_note` | Texto, máximo 500 caracteres, vacío por defecto | Nota opcional del estudiante al reservar (RF-047). Inmutable; visible solo para el estudiante, el monitor de la franja y los administradores |
| `created_at` | Marca de tiempo UTC | — |
| `cancelled_at` | Marca de tiempo UTC nulable | — |
| `cancellation_reason` | Texto nulable | Obligatorio si cancela el monitor — ADR-011 |
| `cancelled_by` | FK a `User` nulable | Quién ejecutó la cancelación |

**Invariantes — las más importantes del sistema:**

1. Una franja admite **como máximo tantas** reservas `CONFIRMED` como su capacidad (exactamente una si la capacidad es 1). Garantizada por conteo bajo bloqueo de fila de la franja, más una restricción única en base de datos sobre `(slot, student)` para reservas `CONFIRMED` (SAD §4.4), no por validación en Python sin bloqueo.
2. No se crean reservas sobre franjas pasadas.
3. Un estudiante no tiene dos reservas `CONFIRMED` que se solapen en el tiempo.
4. Cancelar libera la franja de forma atómica: ambos cambios ocurren en la misma transacción o ninguno.

---

### 4.5 Agregado `TutoringSession` · raíz, con `SessionAttendance` y `Topic`

> **Cambio confirmado 2026-10-22 (Nicolás García Orozco):** con las monitorías grupales (ADR-010, ampliación 2026-10-15) la sesión es **una por franja**, no una por reserva. Cada reserva recibe su propio registro de asistencia. Detalle en [FASE-05 §4](fases/FASE-05-sesiones.md).

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID | — |
| `slot` | OneToOne a `AvailabilitySlot` | Una franja, a lo sumo una sesión |
| `recorded_by` | FK a `User` | El monitor de la franja |
| `topics` | M:N a `Topic` | Alimenta "dificultades frecuentes" (RF-083) |
| `notes` | Texto ≤ 2000 | Observaciones del monitor; no las ve el estudiante |
| `materials` | M:N a `Material` | Material de la asignatura usado en la sesión |
| `duration_minutes` | Entero 1–180 | Duración real |
| `recorded_at` | Marca de tiempo UTC | Inicio del plazo de edición de 48 h |
| `updated_at` | Marca de tiempo UTC | — |

**`SessionAttendance`** (entidad del agregado): `session` FK, `reservation` OneToOne a `Reservation`, `attendance` `ATTENDED` · `NO_SHOW`.

**`Topic`**: `subject` FK, `name` ≤ 80 único por asignatura sin distinguir mayúsculas, `created_by`, `created_at`. El monitor asignado crea temas nuevos al registrar.

**Invariantes:**

- La sesión solo se registra si la franja ya empezó y tiene reservas `CONFIRMED`, y marca todas ellas (RN-006).
- Uno a uno estricto con la franja y entre asistencia y reserva, garantizado en base de datos.
- Una sesión con `NO_SHOW` no admite evaluación (RN-007.3).

> **Decisión de modelado:** los temas son una entidad `Topic`, no texto libre. Con texto libre, la métrica de "dificultades frecuentes" (RF-083, HU-09) sería imposible de calcular sin procesamiento de lenguaje natural. Un catálogo de temas por asignatura, con opción de agregar nuevos, resuelve el problema desde el modelo.

---

### 4.6 Agregado `Evaluation` · raíz

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID | — |
| `session` | FK a `TutoringSession` | — |
| `student` | FK a `User` | Autor |
| `rating` | Entero | Escala `[PENDIENTE]` ADR-013; propuesta 1–5 |
| `comment` | Texto | Opcional |
| `created_at` | Marca de tiempo UTC | — |

**Invariantes:**

- Única por `(session, student)` (RF-061).
- `rating` dentro de la escala confirmada.
- Solo evalúa el estudiante que participó en la sesión.
- El monitor no accede a la autoría individual — `[PENDIENTE]` RF-062.

---

### 4.7 Agregado `Material` · raíz

| Campo | Tipo | Notas |
|---|---|---|
| `id` | UUID | — |
| `subject` | FK a `Subject` | — |
| `uploaded_by` | FK a `User` | Monitor o docente |
| `title`, `description` | Texto | — |
| `kind` | `DOCUMENT` · `VIDEO` | ADR-012: un documento lleva archivo; un video, solo `youtube_id` (restricción en base de datos) |
| `file`, `original_name` | Archivo, texto | Nombre en disco generado; el original se sanitiza y se guarda aparte |
| `youtube_id` | Texto (11) | Solo `VIDEO` |
| `content_type`, `size_bytes` | Texto, entero | Validados al subir |
| `is_active`, `removed_at`, `removed_by` | Booleano, fecha, FK a `User` | Borrado lógico con autor y fecha |

---

## 5. Reglas de negocio

Catálogo normativo. **Cada regla exige al menos dos pruebas: camino feliz y violación** (RNF-CAL-002).

### RN-001 · Registro e identidad · `[CONFIRMADO]`

| # | Regla | Estado |
|---|---|---|
| 001.1 | El correo es único en todo el sistema | `[CONFIRMADO]` |
| 001.2 | El correo debe pertenecer al dominio `@unal.edu.co` | `[CONFIRMADO]` ADR-009 |
| 001.3 | La contraseña cumple la política mínima de Django | `[CONFIRMADO]` |
| 001.4 | El auto-registro asigna únicamente el rol Estudiante; Monitor, Docente y Administrador los asigna un administrador. La cuenta queda activa sin verificación por correo | `[CONFIRMADO]` ADR-009 |

### RN-002 · Autorización · `[CONFIRMADO]`

| # | Regla | Estado |
|---|---|---|
| 002.1 | Toda operación verifica el rol en el servidor, nunca solo en la interfaz | `[CONFIRMADO]` |
| 002.2 | Un usuario solo accede a sus propios recursos, salvo rol administrativo | `[CONFIRMADO]` |
| 002.3 | Un docente accede únicamente a información de sus cursos | `[CONFIRMADO]` |
| 002.4 | Un usuario inactivo no puede autenticarse | `[CONFIRMADO]` |

### RN-003 · Disponibilidad · ADR-010 `[CONFIRMADO]` 2026-10-11

| # | Regla | Estado |
|---|---|---|
| 003.1 | `ends_at > starts_at` | `[CONFIRMADO]` 2026-10-11 |
| 003.2 | Una franja no se crea en el pasado | `[CONFIRMADO]` 2026-10-11 |
| 003.3 | Dos franjas del mismo monitor no se solapan | `[CONFIRMADO]` 2026-10-11 |
| 003.4 | Una franja con al menos una reserva `CONFIRMED` no se retira ni se modifica en su horario, y su capacidad no baja del número de reservas `CONFIRMED`; se evalúa por conteo de reservas, no solo por el estado `RESERVED` | `[CONFIRMADO]` 2026-10-11 · conteo 2026-10-15 |
| 003.5 | El monitor solo publica franjas de asignaturas que tiene asignadas | `[CONFIRMADO]` 2026-10-11 |
| 003.6 | Duración estándar: bloques fijos de 60 min; la franja guarda `starts_at` y `ends_at` explícitos | `[CONFIRMADO]` ADR-010 |
| 003.7 | Las franjas se publican desde una plantilla semanal que genera franjas concretas con fecha | `[CONFIRMADO]` ADR-010 |

### RN-004 · Reserva · ADR-010 `[CONFIRMADO]` 2026-10-11

| # | Regla | Estado |
|---|---|---|
| 004.1 | Solo se reservan franjas en estado `AVAILABLE`, es decir, con cupos restantes (reservas `CONFIRMED` < capacidad) | `[CONFIRMADO]` 2026-10-15 |
| 004.2 | Solo se reservan franjas futuras | `[PROPUESTA]` |
| 004.3 | Una franja no supera su capacidad en reservas `CONFIRMED`, incluso bajo concurrencia; un estudiante tiene como máximo una reserva por franja | `[PROPUESTA]` |
| 004.4 | Un estudiante no tiene dos reservas `CONFIRMED` solapadas | `[PROPUESTA]` |
| 004.5 | La franja cambia a `RESERVED` en la misma transacción que crea la reserva que completa su capacidad; con cupos restantes sigue `AVAILABLE` | `[CONFIRMADO]` 2026-10-15 |
| 004.6 | Anticipación mínima para reservar: 2 h, configurable | `[CONFIRMADO]` ADR-010 |
| 004.7 | Límite de reservas activas: 1 por estudiante, asignatura y semana, configurable | `[CONFIRMADO]` ADR-010 |

### RN-005 · Cancelación · ADR-011 `[CONFIRMADO]` 2026-10-19

| # | Regla | Estado |
|---|---|---|
| 005.1 | El estudiante cancela con al menos 4 h de anticipación al inicio (configurable: `RESERVATION_CANCEL_WINDOW_HOURS`); una vez iniciada la sesión ya no se cancela | `[CONFIRMADO]` ADR-011 |
| 005.2 | Al cancelar una reserva de una franja llena, la franja vuelve de `RESERVED` a `AVAILABLE` de forma atómica | `[PROPUESTA]` |
| 005.3 | Una reserva `CANCELLED` no se cancela de nuevo | `[PROPUESTA]` |
| 005.4 | Solo el estudiante propietario, el monitor o un administrador cancelan | `[PROPUESTA]` |
| 005.5 | La cancelación del monitor (o de un administrador) exige justificación; se registran autor y fecha | `[CONFIRMADO]` ADR-011 |
| 005.6 | Si el estudiante cancela fuera de la ventana, la reserva queda `NO_SHOW` (inasistencia en su historial) y el cupo se libera igual; sin penalización en v1, solo se mide y reporta | `[CONFIRMADO]` ADR-011 |

### RN-006 · Sesiones

| # | Regla | Estado |
|---|---|---|
| 006.1 | Solo se registra sesión sobre una franja con al menos una reserva `CONFIRMED`; las canceladas y las cancelaciones tardías no se marcan | `[CONFIRMADO]` 2026-10-22 |
| 006.2 | Solo se registra sesión después de la hora de inicio de la franja | `[CONFIRMADO]` 2026-10-22 |
| 006.3 | Una franja admite a lo sumo una sesión, y una reserva a lo sumo un registro de asistencia | `[CONFIRMADO]` 2026-10-22 |
| 006.4 | Solo el monitor de la franja registra y edita la sesión | `[CONFIRMADO]` 2026-10-22 |
| 006.5 | El registro marca todas las reservas `CONFIRMED` de la franja: cada una pasa a `COMPLETED` (asistió) o `NO_SHOW` en la misma transacción | `[CONFIRMADO]` 2026-10-22 |
| 006.6 | La sesión se edita hasta 48 h después de registrada (`SESSION_EDIT_WINDOW_HOURS`) | `[CONFIRMADO]` 2026-10-22 RF-052 |
| 006.7 | Si al menos un estudiante asistió, la sesión lleva al menos un tema | `[CONFIRMADO]` 2026-10-22 |
| 006.8 | La asistencia no se edita; dentro del plazo se corrigen temas, observaciones, material y duración | `[CONFIRMADO]` 2026-10-22 |
| 006.9 | El estudiante ve de la sesión solo su propia asistencia, sin las observaciones del monitor | `[CONFIRMADO]` 2026-10-22 |

### RN-007 · Evaluación · `[PENDIENTE]` ADR-013

| # | Regla | Estado |
|---|---|---|
| 007.1 | Solo se evalúan sesiones `COMPLETED` | `[PROPUESTA]` |
| 007.2 | Una evaluación por sesión y estudiante | `[PROPUESTA]` |
| 007.3 | Una sesión `NO_SHOW` no se evalúa | `[PROPUESTA]` |
| 007.4 | La calificación está dentro de la escala confirmada | `[PENDIENTE]` |
| 007.5 | Mínimo de evaluaciones para publicar el promedio de un monitor | `[PENDIENTE]` |

### RN-008 · Materiales · `[CONFIRMADO]` ADR-012

| # | Regla | Estado |
|---|---|---|
| 008.1 | Solo el monitor asignado a la asignatura y el docente de uno de sus cursos, en el período actual, suben material | `[CONFIRMADO]` |
| 008.2 | Se acepta cualquier documento salvo ejecutables; el contenido real de los formatos conocidos coincide con su extensión; los videos son enlaces de YouTube | `[CONFIRMADO]` |
| 008.3 | Un documento no excede 20 MB (`MATERIAL_MAX_FILE_BYTES`) | `[CONFIRMADO]` |
| 008.4 | Todo material se asocia a una asignatura existente | `[CONFIRMADO]` |
| 008.5 | Solo el autor o un administrador elimina material (borrado lógico) | `[CONFIRMADO]` |

### RN-009 · Seguimiento docente

| # | Regla | Estado |
|---|---|---|
| 009.1 | El docente solo ve información de sus propios cursos; una sesión es de un curso cuando su franja tiene la asignatura y el período del curso | `[CONFIRMADO]` 2026-11-10 (FASE-08) |
| 009.2 | Las dificultades frecuentes se calculan agrupando `Topic` por frecuencia (número de sesiones descendente; empate por nombre y luego id) | `[CONFIRMADO]` 2026-11-10 (RF-083, opción A) |

### RN-010 · Métricas · `[CONFIRMADO]` ADR-013 (2026-12-02)

| # | Regla | Estado |
|---|---|---|
| 010.1 | Una sesión o reserva entra en una métrica según su franja (asignatura, período y fecha de inicio en hora de Bogotá). La demanda excluye las reservas `CANCELLED`; las monitorías realizadas cuentan toda sesión registrada, con desglose de asistencia | `[CONFIRMADO]` 2026-12-02 |
| 010.2 | Un período sin datos devuelve cero, no error ni nulos (salvo la valoración, que devuelve "sin datos suficientes") | `[CONFIRMADO]` 2026-12-02 |
| 010.3 | Las métricas son de solo lectura: no modifican datos operativos | `[CONFIRMADO]` 2026-12-02 |
| 010.4 | Fórmulas exactas de las seis métricas: ADR-013 | `[CONFIRMADO]` 2026-12-02 |
| 010.5 | `committed_hours` es el total del período; el cumplimiento se mide siempre sobre el período completo | `[CONFIRMADO]` 2026-12-02 |
| 010.6 | Un monitor solo ve el cumplimiento de sus propias asignaciones, calculado con la misma fórmula que ve el administrador; nunca ve valoraciones por asignatura (RF-062) | `[CONFIRMADO]` 2026-12-06 (RF-093) |

---

## 6. Máquinas de estado

Los estados no cambian por asignación directa: cambian por transiciones explícitas y validadas.

### 6.1 `AvailabilitySlot`

```text
                 ┌──────────────┐
  crear ────────▶│  AVAILABLE   │◀──────── cancelar una reserva de la franja llena
                 └───┬──────┬───┘
  reservar el        │      │       el monitor la retira
  último cupo        ▼      ▼       (sin reservas CONFIRMED)
              ┌──────────┐  ┌───────────┐
              │ RESERVED │  │ CANCELLED │
              └────┬─────┘  └───────────┘
                   │ pasa la hora sin sesión
                   ▼
              ┌──────────┐
              │ EXPIRED  │
              └──────────┘
```

`RESERVED` significa **llena**: la franja tiene tantas reservas `CONFIRMED` como su capacidad (ADR-010, ampliación 2026-10-15). Mientras queden cupos sigue `AVAILABLE`, visible en la búsqueda y reservable; con capacidad 1 la primera reserva la llena. Las restricciones del monitor (retirar, mover la hora de inicio, desactivar la plantilla, bajar la capacidad) se evalúan por el conteo de reservas `CONFIRMED`, no por el estado (RN-003.4).

### 6.2 `Reservation`

```text
                 ┌─────────────┐
  reservar ─────▶│  CONFIRMED  │
                 └──┬───┬───┬──┘
        cancelar    │   │   │   registrar sesión con asistencia
              ┌─────┘   │   └──────────────┐
              ▼         │                  ▼
       ┌───────────┐    │           ┌────────────┐
       │ CANCELLED │    │           │ COMPLETED  │
       └───────────┘    │           └────────────┘
                        │ registrar sesión con inasistencia
                        ▼
                  ┌───────────┐
                  │  NO_SHOW  │
                  └───────────┘
```

**Transiciones prohibidas** (cada una necesita una prueba que confirme el rechazo):

| Desde | Hacia | Por qué |
|---|---|---|
| `CANCELLED` | `CONFIRMED` | Una cancelación es definitiva; se crea una reserva nueva |
| `COMPLETED` | `CANCELLED` | No se cancela lo que ya ocurrió |
| `NO_SHOW` | `COMPLETED` | El registro de la sesión es la fuente de verdad |
| `CONFIRMED` | `COMPLETED` sin sesión | El estado lo produce el registro, nunca una edición directa |

---

## 7. Eventos de dominio · `[PROPUESTA]`

Se documentan ahora porque revelan acoplamientos. **No se implementa un bus de eventos en la versión 1** (contradice D-3, la simplicidad exigida por la capacidad del equipo); son puntos de extensión conocidos.

| Evento | Se dispara cuando | Consumidor futuro |
|---|---|---|
| `ReservationConfirmed` | Se crea una reserva | Notificación al monitor |
| `ReservationCancelled` | Se cancela una reserva (también la cancelación tardía registrada como `NO_SHOW`) | Notificación al estudiante o al monitor (ADR-011; no implementada en v1) |
| `SessionRecorded` | El monitor registra la sesión | Invitación a evaluar, métricas |
| `EvaluationSubmitted` | El estudiante evalúa | Recálculo del promedio del monitor |
| `UserDeactivated` | Se desactiva una cuenta | Revisión de reservas futuras afectadas |

---

## 8. Modelo entidad-relación propuesto · `[PROPUESTA]`

```text
  User ──┬──< UserRole >── Role          (N:M — [IMPLEMENTADO] FASE-01, ADR-008)
         │
         ├──< AuditLog (actor, target)       ([IMPLEMENTADO] FASE-01, §4.1.1)
         │
         ├──< MonitorAssignment >── Subject
         │
         ├──< AvailabilitySlot ──1:1── TutoringSession ──< SessionTopic >── Topic >── Subject
         │         │                       │    │
         │         └──< Reservation        │    └──< SessionAttendance
         │                  │              │              │
         │                  └──────────────┼──── 1:1 ─────┘
         │                                 │
         ├──< Evaluation >─────────────────┘
         │
         └──< Material >── Subject

  Department ──< Subject
  Subject ──< Course >── AcademicTerm
  Course  ── teacher ──> User
```

**Índices necesarios** (rendimiento, RNF-PER-001):

| Tabla | Índice | Motivo |
|---|---|---|
| `AvailabilitySlot` | `(subject, starts_at, status)` | Consulta principal de HU-02 |
| `AvailabilitySlot` | `(monitor, starts_at)` | Detección de solapamientos |
| `Reservation` | `(student, status)` | Historial del estudiante |
| `Reservation` | única parcial sobre `(slot, student)` donde `status = CONFIRMED`; el tope de capacidad se verifica por conteo bajo bloqueo | **Invariante RN-004.3** |
| `TutoringSession` | `(recorded_at)` | Agregados de métricas |
| `Evaluation` | única sobre `(session, student)` | Invariante RN-007.2 |

---

## 9. Qué queda bloqueado hasta cerrar decisiones

| Elemento del dominio | Bloqueado por | Consecuencia de implementarlo antes |
|---|---|---|
| `User` + `Role` | ADR-008 — cerrado; implementado en FASE-01 (§4.1) | Migración de `AUTH_USER_MODEL` prácticamente irreversible |
| ~~`AvailabilitySlot.capacity` y duración~~ | ADR-010 `[CONFIRMADO]` 2026-10-11 | — |
| Ventana de cancelación | ADR-011 | Regla de negocio inventada por el implementador |
| `Evaluation.rating` | ADR-013 | Escala arbitraria que invalida las métricas históricas |
| `Material.file` | ADR-012 | Almacenamiento y validaciones a rehacer |
| Fórmulas de métricas | ADR-013 | Panel con números que nadie puede defender |

> **Resumen:** hoy, ningún agregado de este documento puede convertirse en migración. El trabajo habilitado es documental y de infraestructura (FASE-00).
