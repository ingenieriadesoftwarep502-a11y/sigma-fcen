"""Production settings: Railway behind the Vercel proxy, Neon PostgreSQL (FASE-10, ADR-014)."""

from .base import *  # noqa: F403
from .base import DATABASES, env

# DEBUG is never taken from the environment in production.
DEBUG = False

# Must be set explicitly; an empty host list is a misconfiguration.
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS")

# --- HTTPS (T-10.2) -------------------------------------------------------------------------

# Railway terminates TLS and forwards the original scheme.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)
# Railway's health probe reaches the container over plain HTTP.
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/$"]
SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=60 * 60 * 24 * 30)
# The API lives on *.up.railway.app, a domain we do not own: HSTS cannot be promised for every
# subdomain of it, nor submitted to the browsers' preload list.
SILENCED_SYSTEM_CHECKS = ["security.W005", "security.W021"]
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"

SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

# --- Database: Neon -------------------------------------------------------------------------

# Reuse connections between requests; Neon suspends idle computes, so check before reuse.
DATABASES["default"]["CONN_MAX_AGE"] = env.int("CONN_MAX_AGE", default=60)
DATABASES["default"]["CONN_HEALTH_CHECKS"] = True

# --- Static files ---------------------------------------------------------------------------

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

# --- Email ----------------------------------------------------------------------------------

# Reservation emails go out through an SMTP relay (Gmail, Resend…); both values are required.
EMAIL_BACKEND = env.str("EMAIL_BACKEND", default="django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST_PASSWORD = env.str("EMAIL_HOST_PASSWORD", default="") or env.str("RESEND_API_KEY")
DEFAULT_FROM_EMAIL = env.str("DEFAULT_FROM_EMAIL")
