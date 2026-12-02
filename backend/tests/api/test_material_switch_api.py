"""The global switch of the study material module, controlled by administrators.

When it is off, every material endpoint rejects students, monitors and teachers with a 403
of type `material_disabled` in the SAD §6.3 format; administrators keep full access.
"""

from pathlib import Path
from typing import Any, cast

import pytest
from pytest_django.fixtures import Settings
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.materials.models import Material, MaterialSettings
from tests.availability_data import make_assigned_monitor
from tests.catalog_data import client_for, make_course, make_user
from tests.material_data import VIDEO_URL, make_document, pdf_file
from tests.reservation_data import make_student

pytestmark = pytest.mark.django_db

SETTINGS_URL = "/api/v1/materials/settings/"
MATERIALS_URL = "/api/v1/materials/"
UPLOADABLE_URL = "/api/v1/materials/subjects/"
DISABLED_TYPE = "material_disabled"
DISABLED_DETAIL = "El material está deshabilitado por la administración."
PROBLEM_KEYS = {"type", "title", "status", "detail", "instance"}


@pytest.fixture(autouse=True)
def _media(settings: Settings, tmp_path: Path) -> None:
    settings.MEDIA_ROOT = tmp_path / "media"


@pytest.fixture
def world() -> dict[str, Any]:
    sofia, calculo, term = make_assigned_monitor("sofia.diaz@unal.edu.co")
    teacher = make_user("marta.ruiz@unal.edu.co", Role.Code.TEACHER, first_name="Marta")
    make_course(calculo, term, teacher=teacher)
    return {
        "sofia": sofia,
        "calculo": calculo,
        "teacher": teacher,
        "ana": make_student("ana.perez@unal.edu.co"),
        "admin": make_user("admin@unal.edu.co", Role.Code.ADMIN),
    }


def switch(user: User, enabled: Any) -> Any:
    return client_for(user).put(SETTINGS_URL, {"enabled": enabled}, format="json")


def disable(world: dict[str, Any]) -> None:
    assert switch(world["admin"], False).status_code == 200


def assert_disabled(response: Any) -> None:
    data = cast(dict[str, Any], response.json())
    assert response.status_code == 403, data
    assert data.keys() >= PROBLEM_KEYS
    assert data["type"] == DISABLED_TYPE
    assert data["detail"] == DISABLED_DETAIL


# --- GET/PUT /materials/settings/ ----------------------------------------------------------


def test_the_module_is_enabled_by_default(world: dict[str, Any]) -> None:
    response = client_for(world["ana"]).get(SETTINGS_URL)

    assert response.status_code == 200, response.json()
    assert response.json()["enabled"] is True


def test_anonymous_cannot_read_the_switch() -> None:
    assert APIClient().get(SETTINGS_URL).status_code == 401


@pytest.mark.parametrize("who", ["ana", "sofia", "teacher", "admin"])
def test_anyone_signed_in_reads_the_switch(world: dict[str, Any], who: str) -> None:
    assert client_for(world[who]).get(SETTINGS_URL).status_code == 200


def test_administrator_turns_the_module_off_and_on(world: dict[str, Any]) -> None:
    off = switch(world["admin"], False)

    assert off.status_code == 200, off.json()
    assert off.json()["enabled"] is False
    assert client_for(world["ana"]).get(SETTINGS_URL).json()["enabled"] is False
    stored = MaterialSettings.objects.get()
    assert stored.is_enabled is False
    assert stored.updated_by == world["admin"]

    on = switch(world["admin"], True)

    assert on.status_code == 200
    assert on.json()["enabled"] is True
    assert MaterialSettings.objects.count() == 1


@pytest.mark.parametrize("who", ["ana", "sofia", "teacher"])
def test_only_administrators_change_the_switch(world: dict[str, Any], who: str) -> None:
    response = switch(world[who], False)

    assert response.status_code == 403
    assert response.json().keys() >= PROBLEM_KEYS
    assert client_for(world["ana"]).get(SETTINGS_URL).json()["enabled"] is True


def test_the_switch_needs_a_boolean(world: dict[str, Any]) -> None:
    response = client_for(world["admin"]).put(SETTINGS_URL, {}, format="json")

    assert response.status_code == 400
    assert response.json()["type"] == "validation_error"
    assert "enabled" in response.json()["errors"]


def test_the_switch_stays_readable_while_disabled(world: dict[str, Any]) -> None:
    disable(world)

    response = client_for(world["ana"]).get(SETTINGS_URL)

    assert response.status_code == 200
    assert response.json()["enabled"] is False


# --- Material endpoints while disabled -------------------------------------------------------


NON_ADMINS = ["ana", "sofia", "teacher"]


@pytest.mark.parametrize("who", NON_ADMINS)
def test_disabled_listing_is_rejected(world: dict[str, Any], who: str) -> None:
    make_document(world["calculo"], world["sofia"])
    disable(world)

    assert_disabled(client_for(world[who]).get(MATERIALS_URL, {"subject": world["calculo"].pk}))


@pytest.mark.parametrize("who", NON_ADMINS)
def test_disabled_download_is_rejected(world: dict[str, Any], who: str) -> None:
    document = make_document(world["calculo"], world["sofia"])
    disable(world)

    assert_disabled(client_for(world[who]).get(f"{MATERIALS_URL}{document.pk}/download/"))


@pytest.mark.parametrize("who", ["sofia", "teacher"])
def test_disabled_upload_is_rejected(world: dict[str, Any], who: str) -> None:
    disable(world)
    data = {
        "subject_id": world["calculo"].pk,
        "kind": "DOCUMENT",
        "title": "Taller 1",
        "file": pdf_file(),
    }

    assert_disabled(client_for(world[who]).post(MATERIALS_URL, data, format="multipart"))
    video = {**data, "kind": "VIDEO", "video_url": VIDEO_URL}
    video.pop("file")
    assert_disabled(client_for(world[who]).post(MATERIALS_URL, video, format="json"))
    assert not Material.objects.exists()


def test_disabled_upload_by_a_student_is_rejected(world: dict[str, Any]) -> None:
    disable(world)

    assert_disabled(client_for(world["ana"]).post(MATERIALS_URL, {}, format="json"))


def test_disabled_removal_is_rejected_even_for_the_author(world: dict[str, Any]) -> None:
    document = make_document(world["calculo"], world["sofia"])
    disable(world)

    assert_disabled(client_for(world["sofia"]).delete(f"{MATERIALS_URL}{document.pk}/"))
    document.refresh_from_db()
    assert document.is_active is True


@pytest.mark.parametrize("who", NON_ADMINS)
def test_disabled_uploadable_subjects_are_rejected(world: dict[str, Any], who: str) -> None:
    disable(world)

    assert_disabled(client_for(world[who]).get(UPLOADABLE_URL))


def test_anonymous_still_gets_401_while_disabled(world: dict[str, Any]) -> None:
    disable(world)

    assert APIClient().get(MATERIALS_URL, {"subject": world["calculo"].pk}).status_code == 401


# --- Administrators keep full access ---------------------------------------------------------


def test_administrator_keeps_reading_and_downloading_while_disabled(
    world: dict[str, Any],
) -> None:
    document = make_document(world["calculo"], world["sofia"])
    disable(world)
    admin = client_for(world["admin"])

    listing = admin.get(MATERIALS_URL, {"subject": world["calculo"].pk})
    download = admin.get(f"{MATERIALS_URL}{document.pk}/download/")
    uploadable = admin.get(UPLOADABLE_URL)

    assert listing.status_code == 200
    assert [item["id"] for item in listing.json()["results"]] == [str(document.pk)]
    assert download.status_code == 200
    assert uploadable.status_code == 200


def test_administrator_keeps_removing_while_disabled(world: dict[str, Any]) -> None:
    document = make_document(world["calculo"], world["sofia"])
    disable(world)

    response = client_for(world["admin"]).delete(f"{MATERIALS_URL}{document.pk}/")

    assert response.status_code == 204
    document.refresh_from_db()
    assert document.is_active is False


def test_administrator_upload_follows_the_usual_rules_while_disabled(
    world: dict[str, Any],
) -> None:
    disable(world)
    data = {"subject_id": world["calculo"].pk, "kind": "VIDEO", "title": "Clase 1"}

    response = client_for(world["admin"]).post(
        MATERIALS_URL, {**data, "video_url": VIDEO_URL}, format="json"
    )

    # The switch never blocks an administrator; the upload rule (ADR-012 item 5) still does.
    assert response.status_code == 403
    assert response.json()["type"] != DISABLED_TYPE


# --- Turning it back on ----------------------------------------------------------------------


def test_re_enabling_restores_access(world: dict[str, Any]) -> None:
    document = make_document(world["calculo"], world["sofia"])
    disable(world)
    assert switch(world["admin"], True).status_code == 200

    ana = client_for(world["ana"])
    assert ana.get(MATERIALS_URL, {"subject": world["calculo"].pk}).status_code == 200
    assert ana.get(f"{MATERIALS_URL}{document.pk}/download/").status_code == 200
    assert client_for(world["sofia"]).get(UPLOADABLE_URL).status_code == 200
    upload = client_for(world["sofia"]).post(
        MATERIALS_URL,
        {"subject_id": world["calculo"].pk, "kind": "VIDEO", "title": "C", "video_url": VIDEO_URL},
        format="json",
    )
    assert upload.status_code == 201
