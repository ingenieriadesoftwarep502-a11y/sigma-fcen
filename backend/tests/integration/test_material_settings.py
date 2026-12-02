"""The material module switch: a single row, enabled unless an administrator turns it off."""

import pytest
from django.db import IntegrityError, transaction

from apps.accounts.models import Role
from apps.materials.models import MaterialSettings
from apps.materials.selectors import material_module_enabled
from apps.materials.services import set_material_module_enabled
from tests.catalog_data import make_user

pytestmark = pytest.mark.django_db


def test_the_module_is_enabled_while_nobody_has_touched_the_switch() -> None:
    MaterialSettings.objects.all().delete()

    assert material_module_enabled() is True


def test_setting_the_switch_keeps_a_single_row_with_who_changed_it() -> None:
    admin = make_user("admin@unal.edu.co", Role.Code.ADMIN)

    set_material_module_enabled(actor=admin, enabled=False)
    set_material_module_enabled(actor=admin, enabled=False)

    stored = MaterialSettings.objects.get()
    assert stored.is_enabled is False
    assert stored.updated_by == admin
    assert stored.updated_at is not None
    assert material_module_enabled() is False


def test_the_database_refuses_a_second_row() -> None:
    MaterialSettings.objects.get_or_create(pk=MaterialSettings.SINGLETON_ID)

    with pytest.raises(IntegrityError), transaction.atomic():
        MaterialSettings.objects.create(pk=MaterialSettings.SINGLETON_ID + 1)
