from django.urls import path

from bookings.admin_views import (
    AdminAnalyticsView,
    AdminBookingCancelView,
    AdminBookingListView,
    AdminCancellationRequestApproveView,
    AdminCancellationRequestListView,
    AdminCancellationRequestRejectView,
)
from bookings.organizer_views import (
    OrganizerAnalyticsView,
    OrganizerBookingListView,
    OrganizerSalesReportCsvExportView,
)
from bookings.promo_views import (
    OrganizerPromoCodeDetailView,
    OrganizerPromoCodeListCreateView,
    PromoCodeValidateView,
)
from bookings.views import (
    BookingCancellationRequestCreateView,
    BookingCancellationRequestListView,
    BookingCancelView,
    BookingDetailView,
    BookingListCreateView,
)

urlpatterns = [
    path('admin/', AdminBookingListView.as_view(), name='admin-booking-list'),
    path('admin/analytics/', AdminAnalyticsView.as_view(), name='admin-analytics'),
    path(
        'admin/cancellation-requests/',
        AdminCancellationRequestListView.as_view(),
        name='admin-cancellation-request-list',
    ),
    path(
        'admin/cancellation-requests/<int:request_id>/approve/',
        AdminCancellationRequestApproveView.as_view(),
        name='admin-cancellation-request-approve',
    ),
    path(
        'admin/cancellation-requests/<int:request_id>/reject/',
        AdminCancellationRequestRejectView.as_view(),
        name='admin-cancellation-request-reject',
    ),
    path(
        'admin/<int:booking_id>/cancel/',
        AdminBookingCancelView.as_view(),
        name='admin-booking-cancel',
    ),
    path('organizer/', OrganizerBookingListView.as_view(), name='organizer-booking-list'),
    path(
        'organizer/analytics/',
        OrganizerAnalyticsView.as_view(),
        name='organizer-analytics',
    ),
    path(
        'organizer/reports/sales/export/',
        OrganizerSalesReportCsvExportView.as_view(),
        name='organizer-sales-report-export',
    ),
    path(
        'organizer/promo-codes/',
        OrganizerPromoCodeListCreateView.as_view(),
        name='organizer-promo-code-list-create',
    ),
    path(
        'organizer/promo-codes/<int:promo_id>/',
        OrganizerPromoCodeDetailView.as_view(),
        name='organizer-promo-code-detail',
    ),
    path(
        'promo-codes/validate/',
        PromoCodeValidateView.as_view(),
        name='promo-code-validate',
    ),
    path(
        'cancellation-requests/',
        BookingCancellationRequestListView.as_view(),
        name='booking-cancellation-request-list',
    ),
    path('', BookingListCreateView.as_view(), name='booking-list-create'),
    path('<int:booking_id>/', BookingDetailView.as_view(), name='booking-detail'),
    path('<int:booking_id>/cancel/', BookingCancelView.as_view(), name='booking-cancel'),
    path(
        '<int:booking_id>/cancellation-request/',
        BookingCancellationRequestCreateView.as_view(),
        name='booking-cancellation-request-create',
    ),
]
