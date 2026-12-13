from django.urls import path

from tickets.checkin_views import (
    CheckInAuthorizedEventsView,
    CheckInHistoryView,
    CheckInPerformView,
    CheckInStaffDeleteView,
    CheckInStaffListCreateView,
    CheckInValidateView,
)
from tickets.organizer_views import (
    OrganizerCheckInListView,
    OrganizerCheckInView,
    OrganizerTicketListView,
)
from tickets.views import (
    TicketDetailView,
    TicketListView,
    TicketPDFDownloadView,
    TicketQRView,
)

urlpatterns = [
    path('check-in/', CheckInPerformView.as_view(), name='checkin-perform'),
    path('check-in/validate/', CheckInValidateView.as_view(), name='checkin-validate'),
    path('check-in/events/', CheckInAuthorizedEventsView.as_view(), name='checkin-events'),
    path('check-in/history/', CheckInHistoryView.as_view(), name='checkin-history'),
    path('check-in/staff/', CheckInStaffListCreateView.as_view(), name='checkin-staff-list-create'),
    path('check-in/staff/<int:staff_id>/', CheckInStaffDeleteView.as_view(), name='checkin-staff-delete'),
    path('organizer/', OrganizerTicketListView.as_view(), name='organizer-ticket-list'),
    path('organizer/check-in/', OrganizerCheckInView.as_view(), name='organizer-check-in'),
    path('organizer/check-ins/', OrganizerCheckInListView.as_view(), name='organizer-check-in-list'),
    path('', TicketListView.as_view(), name='ticket-list'),
    path('<int:ticket_id>/', TicketDetailView.as_view(), name='ticket-detail'),
    path('<int:ticket_id>/qr/', TicketQRView.as_view(), name='ticket-qr'),
    path('<int:ticket_id>/download/', TicketPDFDownloadView.as_view(), name='ticket-pdf-download'),
]
