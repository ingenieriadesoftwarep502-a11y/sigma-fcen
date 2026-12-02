"""Session payloads follow the global material switch.

While an administrator keeps the material module off, students, monitors and teachers get
sessions with an empty `materials` list (the key stays) and cannot link material to them;
administrators keep seeing it. Turning it back on shows the stored links again.
"""

from typing import Any, cast

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.materials.models import MaterialSettings
from apps.tutoring_sessions.models import TutoringSession
from tests.availability_data import make_assigned_monitor
from tests.catalog_data import client_for, make_course, make_user
from tests.material_data import make_document
from tests.reservation_data import make_reservation, make_student
from tests.session_data import make_attendance, make_session, make_started_slot, make_topic

pytestmark = pytest.mark.django_db

SESSIONS_URL = "/api/v1/tutoring-sessions/"
MINE_URL = "/api/v1/tutoring-sessions/mine/"
DISABLED_TYPE = "material_disabled"
DISABLED_DETAIL = "El material está deshabilitado por la administración."


@pytest.fixture
def world() -> dict[str, Any]:
    sofia, calculo, term = make_assigned_monitor("sofia.diaz@unal.edu.co")
    teacher = make_user("marta.ruiz@unal.edu.co", Role.Code.TEACHER)
    make_course(calculo, term, teacher=teacher)
    ana = make_student("ana.perez@unal.edu.co")
    slot = make_started_slot(sofia, calculo, term)
    session = make_session(slot)
    make_attendance(session, make_reservation(slot, ana))
    taller = make_document(calculo, sofia, "Taller 3")
    session.materials.set([taller])
    return {
        "sofia": sofia,
        "calculo": calculo,
        "term": term,
        "teacher": teacher,
        "ana": ana,
        "admin": make_user("admin@unal.edu.co", Role.Code.ADMIN),
        "session": session,
        "taller": taller,
        "cadena": make_topic(calculo, "Regla de la cadena"),
    }


def disable() -> None:
    MaterialSettings.objects.update_or_create(
        pk=MaterialSettings.SINGLETON_ID, defaults={"is_enabled": False}
    )


def detail(user: User, session: TutoringSession) -> Any:
    return client_for(user).get(f"{SESSIONS_URL}{session.pk}/")


def linked(world: dict[str, Any]) -> list[dict[str, Any]]:
    return [{"id": str(world["taller"].pk), "title": "Taller 3", "kind": "DOCUMENT"}]


def assert_disabled(response: Any) -> None:
    data = cast(dict[str, Any], response.json())
    assert response.status_code == 403, data
    assert data["type"] == DISABLED_TYPE
    assert data["detail"] == DISABLED_DETAIL


# --- Reading sessions --------------------------------------------------------------------------


@pytest.mark.parametrize("who", ["ana", "sofia", "teacher", "admin"])
def test_enabled_session_detail_shows_its_material(world: dict[str, Any], who: str) -> None:
    response = detail(world[who], world["session"])

    assert response.status_code == 200, response.json()
    assert response.json()["materials"] == linked(world)


@pytest.mark.parametrize("who", ["ana", "sofia", "teacher"])
def test_disabled_session_detail_hides_its_material(world: dict[str, Any], who: str) -> None:
    disable()

    response = detail(world[who], world["session"])

    assert response.status_code == 200, response.json()
    assert response.json()["materials"] == []


def test_disabled_session_detail_still_shows_material_to_administrators(
    world: dict[str, Any],
) -> None:
    disable()

    response = detail(world["admin"], world["session"])

    assert response.status_code == 200
    assert response.json()["materials"] == linked(world)


def test_disabled_monitor_listing_hides_the_material(world: dict[str, Any]) -> None:
    disable()

    response = client_for(world["sofia"]).get(MINE_URL)

    assert response.status_code == 200
    assert [item["materials"] for item in response.json()["results"]] == [[]]


def test_enabled_monitor_listing_shows_the_material(world: dict[str, Any]) -> None:
    response = client_for(world["sofia"]).get(MINE_URL)

    assert [item["materials"] for item in response.json()["results"]] == [linked(world)]


def test_listing_reads_the_switch_once_per_request(world: dict[str, Any]) -> None:
    for hours_ago in (5, 8, 11):
        slot = make_started_slot(world["sofia"], world["calculo"], world["term"], hours_ago)
        make_session(slot).materials.set([world["taller"]])
    disable()
    client = client_for(world["sofia"])

    with CaptureQueriesContext(connection) as queries:
        response = client.get(MINE_URL)

    assert response.json()["count"] == 4
    switch_reads = [q for q in queries if "materials_materialsettings" in q["sql"]]
    assert len(switch_reads) == 1, [q["sql"] for q in queries]


def test_turning_it_back_on_shows_the_stored_links(world: dict[str, Any]) -> None:
    disable()
    MaterialSettings.objects.filter(pk=MaterialSettings.SINGLETON_ID).update(is_enabled=True)

    assert detail(world["ana"], world["session"]).json()["materials"] == linked(world)


# --- Recording and correcting sessions ---------------------------------------------------------


def new_slot_body(world: dict[str, Any], **overrides: Any) -> dict[str, Any]:
    slot = make_started_slot(world["sofia"], world["calculo"], world["term"], hours_ago=5)
    reservation = make_reservation(slot, world["ana"])
    data: dict[str, Any] = {
        "slot_id": slot.pk,
        "attendance": [{"reservation_id": str(reservation.pk), "attendance": "ATTENDED"}],
        "topic_ids": [str(world["cadena"].pk)],
    }
    data.update(overrides)
    return data


def test_disabled_recording_with_material_is_rejected(world: dict[str, Any]) -> None:
    disable()
    data = new_slot_body(world, material_ids=[str(world["taller"].pk)])

    assert_disabled(client_for(world["sofia"]).post(SESSIONS_URL, data, format="json"))
    assert TutoringSession.objects.count() == 1


@pytest.mark.parametrize("extra", [{}, {"material_ids": []}])
def test_disabled_recording_without_material_succeeds(
    world: dict[str, Any], extra: dict[str, Any]
) -> None:
    disable()

    response = client_for(world["sofia"]).post(
        SESSIONS_URL, new_slot_body(world, **extra), format="json"
    )

    assert response.status_code == 201, response.json()
    assert response.json()["materials"] == []


def test_disabled_correction_that_links_material_is_rejected(world: dict[str, Any]) -> None:
    other = make_document(world["calculo"], world["sofia"], "Taller 4")
    disable()

    response = client_for(world["sofia"]).patch(
        f"{SESSIONS_URL}{world['session'].pk}/",
        {"material_ids": [str(other.pk)]},
        format="json",
    )

    assert_disabled(response)
    assert list(world["session"].materials.all()) == [world["taller"]]


def test_disabled_correction_cannot_unlink_hidden_material(world: dict[str, Any]) -> None:
    disable()

    response = client_for(world["sofia"]).patch(
        f"{SESSIONS_URL}{world['session'].pk}/", {"material_ids": []}, format="json"
    )

    assert_disabled(response)
    assert list(world["session"].materials.all()) == [world["taller"]]


def test_disabled_correction_without_material_keeps_the_links(world: dict[str, Any]) -> None:
    disable()

    response = client_for(world["sofia"]).patch(
        f"{SESSIONS_URL}{world['session'].pk}/", {"notes": "Corregido"}, format="json"
    )

    assert response.status_code == 200, response.json()
    assert response.json()["materials"] == []
    assert list(world["session"].materials.all()) == [world["taller"]]


def test_anonymous_still_gets_401_while_disabled(world: dict[str, Any]) -> None:
    disable()

    assert APIClient().get(f"{SESSIONS_URL}{world['session'].pk}/").status_code == 401
