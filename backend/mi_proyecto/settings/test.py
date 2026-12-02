"""Settings used by the automated test suite (pytest-django)."""

from .base import *  # noqa: F403

DEBUG = False

# Fast hashing keeps tests quick; never use this hasher outside tests.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Messages stay in django.core.mail.outbox; nothing leaves the machine.
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# Tests never run collectstatic: WhiteNoise looks files up per request instead of scanning the
# (missing) STATIC_ROOT at start-up, which would warn on every request.
WHITENOISE_AUTOREFRESH = True
