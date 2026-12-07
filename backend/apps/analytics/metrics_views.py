"""HTTP endpoints of the administrative metrics (FASE-09 §5, HU-10, RF-090 to RF-093).

Read-only. ADMIN role only (CA-HU10-4, RN-010.3), except a monitor's own compliance (RF-093).
Errors follow SAD §6.3.
"""

from typing import Any, cast

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.academics.selectors import current_term
from apps.accounts.exports import XLSX_CONTENT_TYPE
from apps.accounts.models import User
from apps.analytics.domain.metrics import ComplianceStatus
from apps.analytics.domain.rules import TeachingRuleError, local_day_bounds
from apps.analytics.exports import build_metrics_workbook, export_filename
from apps.analytics.metrics import Dashboard, MetricsScope, dashboard, monitor_compliance
from apps.analytics.metrics_serializers import (
    ComplianceFilterSerializer,
    DashboardSerializer,
    MetricsFilterSerializer,
    MonitorComplianceSerializer,
    OwnComplianceFilterSerializer,
    OwnComplianceSerializer,
)
from shared.permissions import IsAdmin, IsMonitor
from shared.problems import ProblemDetailsMixin

PROBLEM = OpenApiResponse(description="Error en el formato de SAD §6.3 (type, title, detail…).")


def _params(request: Request, filters: type[serializers.Serializer[Any]]) -> dict[str, Any]:
    params = filters(data=request.query_params)
    params.is_valid(raise_exception=True)
    return dict(params.validated_data)


def _scope(params: dict[str, Any]) -> MetricsScope:
    """The requested term (default: the current one), subject and validated date range."""
    date_from, date_to = params.get("date_from"), params.get("date_to")
    try:
        local_day_bounds(date_from, date_to)
    except TeachingRuleError as error:
        raise serializers.ValidationError({error.field: [error.message]}) from error
    return MetricsScope(
        term=params.get("term") or current_term(),
        subject=params.get("subject"),
        date_from=date_from,
        date_to=date_to,
    )


def _dashboard(request: Request) -> Dashboard:
    return dashboard(_scope(_params(request, MetricsFilterSerializer)))


class MetricsDashboardView(ProblemDetailsMixin, APIView):
    """CA-HU10-1 to CA-HU10-3: the six metrics of ADR-013 for a term, subject and dates."""

    permission_classes = (IsAdmin,)

    @extend_schema(
        parameters=[MetricsFilterSerializer],
        responses={200: DashboardSerializer, 400: PROBLEM, 403: PROBLEM},
    )
    def get(self, request: Request) -> Response:
        return Response(DashboardSerializer(_dashboard(request)).data)


class MonitorComplianceView(ProblemDetailsMixin, APIView):
    """M6: committed, fulfilled and remaining hours of every monitor, lowest first."""

    permission_classes = (IsAdmin,)

    @extend_schema(
        parameters=[ComplianceFilterSerializer],
        responses={200: MonitorComplianceSerializer(many=True), 400: PROBLEM, 403: PROBLEM},
    )
    def get(self, request: Request) -> Response:
        params = _params(request, ComplianceFilterSerializer)
        status = params.pop("status", None)
        rows = monitor_compliance(
            _scope(params), status=ComplianceStatus(status) if status else None
        )
        return Response(MonitorComplianceSerializer(rows, many=True).data)


class OwnComplianceView(ProblemDetailsMixin, APIView):
    """RF-093: the signed-in monitor's own hours, per assignment of a term (default: current)."""

    permission_classes = (IsMonitor,)

    @extend_schema(
        parameters=[OwnComplianceFilterSerializer],
        responses={200: OwnComplianceSerializer(many=True), 400: PROBLEM, 403: PROBLEM},
    )
    def get(self, request: Request) -> Response:
        params = _params(request, OwnComplianceFilterSerializer)
        scope = MetricsScope(term=params.get("term") or current_term())
        rows = monitor_compliance(scope, monitor=cast(User, request.user))
        return Response(OwnComplianceSerializer(rows, many=True).data)


class MetricsExportView(ProblemDetailsMixin, APIView):
    """RF-092: the panel as an .xlsx workbook with one sheet per block."""

    permission_classes = (IsAdmin,)

    @extend_schema(
        parameters=[MetricsFilterSerializer],
        responses={
            (200, XLSX_CONTENT_TYPE): OpenApiResponse(
                response=OpenApiTypes.BINARY, description="Excel workbook"
            ),
            400: PROBLEM,
            403: PROBLEM,
        },
    )
    def get(self, request: Request) -> HttpResponse:
        data = _dashboard(request)
        response = HttpResponse(build_metrics_workbook(data), content_type=XLSX_CONTENT_TYPE)
        response["Content-Disposition"] = f'attachment; filename="{export_filename(data)}"'
        return response
