
"""
URL configuration for config project.
"""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from accounts.admin_views import (
    AdminOrganizerListView,
    AdminUserDetailUpdateView,
    AdminUserListCreateView,
)
from bookings.organizer_views import OrganizerSalesReportCsvExportView
from core.views import api_root
from events.views import (
    AdminEventListCreateView,
    OrganizerEventDetailView,
    OrganizerEventListCreateView,
)

urlpatterns = [
    path('', api_root, name='site-root'),
    path('admin/', admin.site.urls),
    path('api/', include('core.urls')),
    path('api/admin/users/', AdminUserListCreateView.as_view(), name='api-admin-users'),
    path(
        'api/admin/users/<int:user_id>/',
        AdminUserDetailUpdateView.as_view(),
        name='api-admin-user-detail',
    ),
    path('api/admin/organizers/', AdminOrganizerListView.as_view(), name='api-admin-organizers'),
    path('api/admin/events/', AdminEventListCreateView.as_view(), name='api-admin-events'),
    path('api/organizer/events/', OrganizerEventListCreateView.as_view(), name='api-organizer-events'),
    path(
        'api/organizer/events/<int:event_id>/',
        OrganizerEventDetailView.as_view(),
        name='api-organizer-event-detail',
    ),
    path('api/auth/', include('accounts.urls')),
    path('api/events/', include('events.urls')),
    path('api/bookings/', include('bookings.urls')),
    path(
        'api/organizer/reports/sales/export/',
        OrganizerSalesReportCsvExportView.as_view(),
        name='api-organizer-sales-report-export',
    ),
    path('api/payments/', include('bookings.payment_urls')),
    path('api/tickets/', include('tickets.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
