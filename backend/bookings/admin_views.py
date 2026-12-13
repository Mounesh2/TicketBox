from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.db.models.functions import Coalesce, TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import OrganizerProfile
from accounts.permissions import IsAdmin
from bookings.models import Booking, BookingSeat, CancellationRequest, Payment
from bookings.organizer_views import OrganizerBookingSerializer
from bookings.serializers import CancellationRequestSerializer
from events.models import Event, Seat, TicketType
from events.realtime import broadcast_seat_updates
from tickets.models import Ticket

User = get_user_model()


class AdminAnalyticsView(APIView):
    """Admin-only platform KPIs, payment statistics, and revenue reports."""

    permission_classes = [IsAdmin]

    def get(self, request):
        total_customers = User.objects.filter(role=User.Role.CUSTOMER).count()
        total_organizers = OrganizerProfile.objects.count()
        total_events = Event.objects.count()
        pending_approvals = Event.objects.filter(
            approval_status=Event.ApprovalStatus.PENDING
        ).count()
        published_events = Event.objects.filter(
            approval_status=Event.ApprovalStatus.APPROVED,
            is_published=True,
        ).count()

        all_bookings = Booking.objects.all()
        confirmed_bookings = all_bookings.filter(status=Booking.Status.CONFIRMED)
        confirmed_agg = confirmed_bookings.aggregate(
            total_revenue_paise=Coalesce(Sum('total_amount_paise'), 0),
            confirmed_count=Count('id'),
        )

        summary = {
            'total_customers': total_customers,
            'total_organizers': total_organizers,
            'total_events': total_events,
            'pending_approvals': pending_approvals,
            'published_events': published_events,
            'total_bookings': all_bookings.count(),
            'confirmed_bookings': confirmed_agg['confirmed_count'],
            'total_revenue_paise': confirmed_agg['total_revenue_paise'],
        }

        payments = Payment.objects.all()
        payment_stats = {
            'total_payments': payments.count(),
            'succeeded_count': payments.filter(status=Payment.Status.SUCCEEDED).count(),
            'failed_count': payments.filter(status=Payment.Status.FAILED).count(),
            'pending_count': payments.filter(status=Payment.Status.PENDING).count(),
            'refunded_count': payments.filter(status=Payment.Status.REFUNDED).count(),
            'total_captured_paise': payments.filter(status=Payment.Status.SUCCEEDED).aggregate(
                total=Coalesce(Sum('amount_paise'), 0)
            )['total'],
        }

        revenue_by_event = [
            {
                'event_id': row['event_id'],
                'event_title': row['event__title'],
                'organizer_name': row['event__organizer__organization_name'],
                'bookings_count': row['bookings_count'],
                'tickets_sold': row['tickets_sold'],
                'revenue_paise': row['revenue_paise'],
            }
            for row in confirmed_bookings.values(
                'event_id',
                'event__title',
                'event__organizer__organization_name',
            )
            .annotate(
                bookings_count=Count('id'),
                tickets_sold=Coalesce(Sum('total_quantity'), 0),
                revenue_paise=Coalesce(Sum('total_amount_paise'), 0),
            )
            .order_by('-revenue_paise')
        ]

        revenue_by_organizer = [
            {
                'organizer_id': row['event__organizer_id'],
                'organization_name': row['event__organizer__organization_name'],
                'bookings_count': row['bookings_count'],
                'tickets_sold': row['tickets_sold'],
                'revenue_paise': row['revenue_paise'],
            }
            for row in confirmed_bookings.values(
                'event__organizer_id',
                'event__organizer__organization_name',
            )
            .annotate(
                bookings_count=Count('id'),
                tickets_sold=Coalesce(Sum('total_quantity'), 0),
                revenue_paise=Coalesce(Sum('total_amount_paise'), 0),
            )
            .order_by('-revenue_paise')
        ]

        revenue_trend = [
            {
                'date': row['day'].isoformat() if row['day'] else '',
                'bookings_count': row['bookings_count'],
                'revenue_paise': row['revenue_paise'],
            }
            for row in confirmed_bookings.annotate(
                day=TruncDate(Coalesce('confirmed_at', 'created_at'))
            )
            .values('day')
            .annotate(
                bookings_count=Count('id'),
                revenue_paise=Coalesce(Sum('total_amount_paise'), 0),
            )
            .order_by('day')
        ]

        return Response(
            {
                'summary': summary,
                'payment_stats': payment_stats,
                'revenue_by_event': revenue_by_event,
                'revenue_by_organizer': revenue_by_organizer,
                'revenue_trend': revenue_trend,
            },
            status=status.HTTP_200_OK,
        )


class AdminBookingListView(APIView):
    """Admin-only endpoint listing all bookings platform-wide."""

    permission_classes = [IsAdmin]

    def get(self, request):
        qs = (
            Booking.objects.select_related('event', 'user')
            .prefetch_related('items__ticket_type')
            .order_by('-created_at')
        )
        status_filter = request.query_params.get('status', '').strip().upper()
        if status_filter:
            qs = qs.filter(status=status_filter)

        event_id = request.query_params.get('event_id', '').strip()
        if event_id.isdigit():
            qs = qs.filter(event_id=int(event_id))

        search = request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(booking_reference__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(event__title__icontains=search)
            )

        return Response(OrganizerBookingSerializer(qs, many=True).data, status=status.HTTP_200_OK)


def _cancel_booking_atomic(booking: Booking, now) -> None:
    """Release ticket inventory, seats, and issued tickets for a locked booking."""
    items = list(booking.items.all())
    if items:
        qty_by_type = {item.ticket_type_id: item.quantity for item in items}
        locked_types = TicketType.objects.select_for_update().filter(
            id__in=sorted(qty_by_type.keys())
        ).order_by('id')
        for tt in locked_types:
            qty = qty_by_type[tt.id]
            if booking.status == Booking.Status.PENDING:
                tt.reserved_quantity = max(0, tt.reserved_quantity - qty)
                tt.save(update_fields=['reserved_quantity', 'updated_at'])
            else:
                tt.sold_quantity = max(0, tt.sold_quantity - qty)
                tt.save(update_fields=['sold_quantity', 'updated_at'])

    if booking.status == Booking.Status.CONFIRMED:
        Ticket.objects.filter(booking=booking).update(
            status=Ticket.Status.CANCELLED,
            updated_at=now,
        )

    active_seats = list(
        Seat.objects.select_for_update()
        .filter(booking_seats__booking=booking, booking_seats__is_active=True)
        .order_by('id')
    )
    if active_seats:
        BookingSeat.objects.filter(booking=booking, is_active=True).update(
            is_active=False,
            updated_at=now,
        )
        for seat in active_seats:
            if seat.status in (Seat.Status.RESERVED, Seat.Status.BOOKED):
                seat.status = Seat.Status.AVAILABLE
                seat.save(update_fields=['status', 'updated_at'])
        released_seats = list(active_seats)
        event_id_val = booking.event_id
        transaction.on_commit(lambda: broadcast_seat_updates(event_id_val, released_seats))

    booking.status = Booking.Status.CANCELLED
    booking.cancelled_at = now
    booking.save(update_fields=['status', 'cancelled_at', 'updated_at'])


class AdminBookingCancelView(APIView):
    """Admin-only endpoint to cancel a PENDING or CONFIRMED booking and release inventory."""

    permission_classes = [IsAdmin]

    def post(self, request, booking_id: int):
        now = timezone.now()
        with transaction.atomic():
            booking = get_object_or_404(
                Booking.objects.select_for_update().select_related('event', 'user').prefetch_related('items'),
                pk=booking_id,
            )
            if booking.status not in (Booking.Status.PENDING, Booking.Status.CONFIRMED):
                raise ValidationError(
                    {'detail': f'Cannot cancel booking with status {booking.status}.'}
                )
            _cancel_booking_atomic(booking, now)

        return Response(OrganizerBookingSerializer(booking).data, status=status.HTTP_200_OK)


class AdminCancellationRequestListView(APIView):
    """Admin-only endpoint listing customer cancellation & refund requests."""

    permission_classes = [IsAdmin]

    def get(self, request):
        qs = (
            CancellationRequest.objects.select_related('booking__event', 'requested_by', 'reviewed_by')
            .order_by('-created_at')
        )
        status_filter = request.query_params.get('status', '').strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        return Response(CancellationRequestSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class AdminCancellationRequestApproveView(APIView):
    """Admin-only endpoint to approve a pending cancellation request and cancel the booking."""

    permission_classes = [IsAdmin]

    def post(self, request, request_id: int):
        now = timezone.now()
        admin_notes = str(request.data.get('admin_notes', '')).strip()
        with transaction.atomic():
            cancel_req = get_object_or_404(
                CancellationRequest.objects.select_for_update().select_related(
                    'booking__event', 'requested_by'
                ),
                pk=request_id,
            )
            if cancel_req.status != CancellationRequest.Status.PENDING:
                raise ValidationError(
                    {'detail': f'Cannot approve cancellation request with status {cancel_req.status}.'}
                )

            booking = Booking.objects.select_for_update().prefetch_related('items').get(
                pk=cancel_req.booking_id
            )
            if Ticket.objects.filter(booking=booking, status=Ticket.Status.USED).exists():
                raise ValidationError(
                    {'detail': 'Cannot approve cancellation after tickets have been checked in.'}
                )
            if booking.status in (Booking.Status.PENDING, Booking.Status.CONFIRMED):
                _cancel_booking_atomic(booking, now)

            cancel_req.status = CancellationRequest.Status.APPROVED
            cancel_req.reviewed_by = request.user
            cancel_req.reviewed_at = now
            if admin_notes:
                cancel_req.admin_notes = admin_notes
            cancel_req.save(
                update_fields=['status', 'reviewed_by', 'reviewed_at', 'admin_notes', 'updated_at']
            )

        return Response(CancellationRequestSerializer(cancel_req).data, status=status.HTTP_200_OK)


class AdminCancellationRequestRejectView(APIView):
    """Admin-only endpoint to reject a pending cancellation request."""

    permission_classes = [IsAdmin]

    def post(self, request, request_id: int):
        now = timezone.now()
        admin_notes = str(request.data.get('admin_notes', '')).strip()
        with transaction.atomic():
            cancel_req = get_object_or_404(
                CancellationRequest.objects.select_for_update().select_related(
                    'booking__event', 'requested_by'
                ),
                pk=request_id,
            )
            if cancel_req.status != CancellationRequest.Status.PENDING:
                raise ValidationError(
                    {'detail': f'Cannot reject cancellation request with status {cancel_req.status}.'}
                )
            cancel_req.status = CancellationRequest.Status.REJECTED
            cancel_req.reviewed_by = request.user
            cancel_req.reviewed_at = now
            if admin_notes:
                cancel_req.admin_notes = admin_notes
            cancel_req.save(
                update_fields=['status', 'reviewed_by', 'reviewed_at', 'admin_notes', 'updated_at']
            )

        return Response(CancellationRequestSerializer(cancel_req).data, status=status.HTTP_200_OK)
