"""The global switch of the material module, enforced in one place for every material view."""

from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView

from apps.materials.selectors import material_hidden_from

MATERIAL_DISABLED_CODE = "material_disabled"
MATERIAL_DISABLED_MESSAGE = "El material está deshabilitado por la administración."


class MaterialModuleEnabled(BasePermission):
    """While an administrator keeps the module off, only administrators get through.

    Its 403 carries the code `material_disabled`, which becomes the problem `type`
    (SAD §6.3), so clients can tell it apart from any other refusal.
    """

    message = MATERIAL_DISABLED_MESSAGE
    code = MATERIAL_DISABLED_CODE

    def has_permission(self, request: Request, view: APIView) -> bool:
        return not material_hidden_from(request.user)


def material_disabled() -> PermissionDenied:
    """The same refusal as `MaterialModuleEnabled`, for endpoints outside the module that
    would otherwise link material (e.g. recording a tutoring session)."""
    return PermissionDenied(MATERIAL_DISABLED_MESSAGE, MATERIAL_DISABLED_CODE)
