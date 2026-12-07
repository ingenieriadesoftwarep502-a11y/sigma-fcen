"""Routes of the administrative metrics (FASE-09), mounted under /api/v1/analytics/."""

from django.urls import path

from apps.analytics.metrics_views import (
    MetricsDashboardView,
    MetricsExportView,
    MonitorComplianceView,
    OwnComplianceView,
)

urlpatterns = [
    path("dashboard/", MetricsDashboardView.as_view(), name="metrics-dashboard"),
    path("compliance/", MonitorComplianceView.as_view(), name="metrics-compliance"),
    path("compliance/mine/", OwnComplianceView.as_view(), name="metrics-own-compliance"),
    path("export/", MetricsExportView.as_view(), name="metrics-export"),
]
