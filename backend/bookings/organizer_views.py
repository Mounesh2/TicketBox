import csv
import io

from django.db.models import Count, Sum
from django.db.models.functions import Coalesce, TruncDate
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsOrganizerOrAdmin
from accounts.services import get_or_create_organizer_profile
from bookings.models import Booking
from bookings.serializers import BookingItemReadSerializer, BookingSeatReadSerializer
from events.models import Event, TicketType


class OrganizerBookingSerializer(serializers.ModelSerializer):
    """Serializer for bookings belonging to an organizer's own events."""

    event_title = serializers.CharField(source='event.title', read_only=True)
    customer_name = serializers.CharField(source='user.full_name', read_only=True)
    customer_email = serializers.EmailField(source='user.email', read_only=True)
    promo_code_text = serializers.SerializerMethodField()
    items = BookingItemReadSerializer(many=True, read_only=True)
    seats = BookingSeatReadSerializer(source='booking_seats', many=True, read_only=True)

    def get_promo_code_text(self, obj) -> str | None:
        return obj.promo_code.code if obj.promo_code_id else None

    class Meta:
        model = Booking
        fields = (
            'id',
            'booking_reference',
            'event',
            'event_title',
            'customer_name',
            'customer_email',
            'status',
            'total_quantity',
            'discount_paise',
            'promo_code_text',
            'total_amount_paise',
            'currency',
            'expires_at',
            'confirmed_at',
            'cancelled_at',
            'created_at',
            'items',
            'seats',
        )


class OrganizerBookingListView(APIView):
    """Organizer-only endpoint listing bookings scoped strictly to the organizer's events."""

    permission_classes = [IsOrganizerOrAdmin]

    def get(self, request):
        organizer = get_or_create_organizer_profile(request.user)
        qs = (
            Booking.objects.filter(event__organizer=organizer)
            .select_related('event', 'user')
            .prefetch_related('items__ticket_type', 'booking_seats__seat__section')
            .order_by('-created_at')
        )

        event_id = request.query_params.get('event_id', '').strip()
        if event_id.isdigit():
            target_event = get_object_or_404(Event, pk=int(event_id))
            if target_event.organizer_id != organizer.id:
                raise PermissionDenied('You can only view bookings for your own events.')
            qs = qs.filter(event_id=target_event.id)

        status_filter = request.query_params.get('status', '').strip().upper()
        if status_filter:
            qs = qs.filter(status=status_filter)

        return Response(OrganizerBookingSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class OrganizerAnalyticsView(APIView):
    """Organizer-only dashboard analytics, revenue breakdown, sales trend, and reports."""

    permission_classes = [IsOrganizerOrAdmin]

    def get(self, request):
        organizer = get_or_create_organizer_profile(request.user)
        events = list(
            Event.objects.filter(organizer=organizer)
            .prefetch_related('ticket_types')
            .order_by('start_datetime')
        )
        all_bookings = Booking.objects.filter(event__organizer=organizer)
        confirmed_bookings = all_bookings.filter(status=Booking.Status.CONFIRMED)

        confirmed_totals = confirmed_bookings.aggregate(
            total_revenue_paise=Coalesce(Sum('total_amount_paise'), 0),
            total_tickets_sold=Coalesce(Sum('total_quantity'), 0),
            confirmed_count=Count('id'),
        )

        summary = {
            'total_events': len(events),
            'published_events': sum(1 for e in events if e.is_published),
            'pending_events': sum(
                1 for e in events if e.approval_status == Event.ApprovalStatus.PENDING
            ),
            'rejected_events': sum(
                1 for e in events if e.approval_status == Event.ApprovalStatus.REJECTED
            ),
            'total_bookings': all_bookings.count(),
            'confirmed_bookings': confirmed_totals['confirmed_count'],
            'total_tickets_sold': confirmed_totals['total_tickets_sold'],
            'total_revenue_paise': confirmed_totals['total_revenue_paise'],
        }

        event_stats = {
            row['event_id']: row
            for row in confirmed_bookings.values('event_id').annotate(
                bookings_count=Count('id'),
                tickets_sold=Coalesce(Sum('total_quantity'), 0),
                revenue_paise=Coalesce(Sum('total_amount_paise'), 0),
            )
        }
        revenue_by_event = [
            {
                'event_id': ev.id,
                'event_title': ev.title,
                'is_published': ev.is_published,
                'approval_status': ev.approval_status,
                'bookings_count': event_stats.get(ev.id, {}).get('bookings_count', 0),
                'tickets_sold': event_stats.get(ev.id, {}).get('tickets_sold', 0),
                'revenue_paise': event_stats.get(ev.id, {}).get('revenue_paise', 0),
            }
            for ev in events
        ]

        trend_rows = (
            confirmed_bookings.annotate(day=TruncDate(Coalesce('confirmed_at', 'created_at')))
            .values('day')
            .annotate(
                bookings_count=Count('id'),
                tickets_sold=Coalesce(Sum('total_quantity'), 0),
                revenue_paise=Coalesce(Sum('total_amount_paise'), 0),
            )
            .order_by('day')
        )
        sales_trend = [
            {
                'date': row['day'].isoformat() if row['day'] else '',
                'bookings_count': row['bookings_count'],
                'tickets_sold': row['tickets_sold'],
                'revenue_paise': row['revenue_paise'],
            }
            for row in trend_rows
        ]

        ticket_types = (
            TicketType.objects.filter(event__organizer=organizer)
            .select_related('event')
            .order_by('event__start_datetime', 'id')
        )
        sales_report = [
            {
                'event_id': tt.event_id,
                'event_title': tt.event.title,
                'ticket_type_id': tt.id,
                'ticket_type_name': tt.name,
                'price_paise': tt.price_paise,
                'total_quantity': tt.total_quantity,
                'reserved_quantity': tt.reserved_quantity,
                'sold_quantity': tt.sold_quantity,
                'available_quantity': tt.available_quantity,
                'revenue_paise': tt.sold_quantity * tt.price_paise,
            }
            for tt in ticket_types
        ]

        return Response(
            {
                'summary': summary,
                'revenue_by_event': revenue_by_event,
                'sales_trend': sales_trend,
                'sales_report': sales_report,
            },
            status=status.HTTP_200_OK,
        )


class _CsvEcho:
    """File-like object passed to csv.writer for StreamingHttpResponse."""

    def write(self, value):
        return value


class OrganizerSalesReportCsvExportView(APIView):
    """Stream CSV bookings report strictly scoped to the authenticated organizer's events."""

    permission_classes = [IsOrganizerOrAdmin]

    def get(self, request):
        organizer = get_or_create_organizer_profile(request.user)
        qs = (
            Booking.objects.filter(event__organizer=organizer)
            .select_related('event', 'user')
            .prefetch_related('items__ticket_type', 'booking_seats__seat__section')
            .order_by('-created_at')
        )

        event_id = request.query_params.get('event_id', '').strip()
        if event_id.isdigit():
            target_event = get_object_or_404(Event, pk=int(event_id))
            if target_event.organizer_id != organizer.id:
                raise PermissionDenied('You can only export sales reports for your own events.')
            qs = qs.filter(event_id=target_event.id)

        status_filter = request.query_params.get('status', '').strip().upper()
        if status_filter:
            qs = qs.filter(status=status_filter)

        def row_iterator():
            writer = csv.writer(_CsvEcho())
            yield writer.writerow([
                'Booking Ref',
                'Event',
                'Customer Name',
                'Tier/Seats',
                'Quantity',
                'Subtotal INR',
                'Status',
                'Created At',
            ])
            for booking in qs.iterator(chunk_size=250):
                seats = list(booking.booking_seats.all())
                if seats:
                    tier_seats = '; '.join(
                        f'{bs.seat.section.name} - Row {bs.seat.row_label} Seat {bs.seat.seat_number}'
                        for bs in seats
                    )
                else:
                    tier_seats = '; '.join(
                        f'{item.ticket_type.name} x{item.quantity}' for item in booking.items.all()
                    )
                subtotal_paise = booking.subtotal_paise or booking.total_amount_paise
                created_iso = timezone.localtime(booking.created_at).strftime('%Y-%m-%d %H:%M:%S')
                yield writer.writerow([
                    booking.booking_reference,
                    booking.event.title,
                    booking.user.full_name or booking.user.email,
                    tier_seats,
                    booking.total_quantity,
                    f'{subtotal_paise / 100:.2f}',
                    booking.status,
                    created_iso,
                ])

        response = StreamingHttpResponse(row_iterator(), content_type='text/csv; charset=utf-8')
        response['Content-Disposition'] = 'attachment; filename="ticketbox-sales-report.csv"'
        return response
