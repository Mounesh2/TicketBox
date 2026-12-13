from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsOrganizerOrAdmin
from accounts.services import get_or_create_organizer_profile
from bookings.models import Booking
from events.models import Event
from tickets.checkin_services import perform_ticket_check_in
from tickets.models import CheckIn, Ticket


class OrganizerTicketSerializer(serializers.ModelSerializer):
    """Authorized attendee ticket information scoped to the owning organizer."""

    event_title = serializers.CharField(source='event.title', read_only=True)
    ticket_type_name = serializers.CharField(source='ticket_type.name', read_only=True)
    booking_reference = serializers.CharField(source='booking.booking_reference', read_only=True)
    checked_in = serializers.SerializerMethodField()
    checked_in_at = serializers.SerializerMethodField()
    gate_name = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = (
            'id',
            'ticket_code',
            'event',
            'event_title',
            'ticket_type',
            'ticket_type_name',
            'section_name',
            'row_label',
            'seat_number',
            'seat_label',
            'booking',
            'booking_reference',
            'attendee_name',
            'attendee_email',
            'status',
            'issued_at',
            'checked_in',
            'checked_in_at',
            'gate_name',
        )

    def get_checked_in(self, obj) -> bool:
        return hasattr(obj, 'check_in') and obj.check_in.status == CheckIn.Status.CHECKED_IN

    def get_checked_in_at(self, obj):
        return obj.check_in.checked_in_at if hasattr(obj, 'check_in') else None

    def get_gate_name(self, obj) -> str:
        return obj.check_in.gate_name if hasattr(obj, 'check_in') else ''


class CheckInInputSerializer(serializers.Serializer):
    """Validate ticket_code or qr_token for venue check-in."""

    ticket_code = serializers.CharField(max_length=64, required=False, allow_blank=True, default='')
    qr_token = serializers.CharField(max_length=128, required=False, allow_blank=True, default='')
    gate_name = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    notes = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, attrs):
        if not attrs.get('ticket_code', '').strip() and not attrs.get('qr_token', '').strip():
            raise ValidationError({'detail': 'Provide ticket_code or qr_token to check in.'})
        return attrs


class CheckInSerializer(serializers.ModelSerializer):
    """Serializer for completed venue check-in records."""

    ticket_code = serializers.CharField(source='ticket.ticket_code', read_only=True)
    ticket_type_name = serializers.CharField(source='ticket.ticket_type.name', read_only=True)
    attendee_name = serializers.CharField(source='ticket.attendee_name', read_only=True)
    event_title = serializers.CharField(source='event.title', read_only=True)

    class Meta:
        model = CheckIn
        fields = (
            'id',
            'ticket',
            'ticket_code',
            'ticket_type_name',
            'attendee_name',
            'event',
            'event_title',
            'checked_in_at',
            'gate_name',
            'status',
            'notes',
        )


def _verify_organizer_event_filter(organizer, event_id_str: str) -> int | None:
    if not event_id_str or not event_id_str.isdigit():
        return None
    target_event = get_object_or_404(Event, pk=int(event_id_str))
    if target_event.organizer_id != organizer.id:
        raise PermissionDenied('You can only access tickets for your own events.')
    return target_event.id


class OrganizerTicketListView(APIView):
    """Organizer-only endpoint listing issued attendee tickets for their own events."""

    permission_classes = [IsOrganizerOrAdmin]

    def get(self, request):
        organizer = get_or_create_organizer_profile(request.user)
        qs = (
            Ticket.objects.filter(
                event__organizer=organizer,
                booking__status=Booking.Status.CONFIRMED,
            )
            .select_related('event', 'ticket_type', 'booking', 'check_in')
            .order_by('-issued_at', 'id')
        )

        event_id = _verify_organizer_event_filter(
            organizer,
            request.query_params.get('event_id', '').strip(),
        )
        if event_id is not None:
            qs = qs.filter(event_id=event_id)

        search = request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(ticket_code__icontains=search)
                | Q(attendee_name__icontains=search)
                | Q(attendee_email__icontains=search)
                | Q(booking__booking_reference__icontains=search)
            )

        return Response(OrganizerTicketSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class OrganizerCheckInListView(APIView):
    """Organizer-only endpoint listing check-ins for the organizer's own events."""

    permission_classes = [IsOrganizerOrAdmin]

    def get(self, request):
        organizer = get_or_create_organizer_profile(request.user)
        qs = (
            CheckIn.objects.filter(event__organizer=organizer)
            .select_related('ticket__ticket_type', 'event')
            .order_by('-checked_in_at')
        )
        event_id = _verify_organizer_event_filter(
            organizer,
            request.query_params.get('event_id', '').strip(),
        )
        if event_id is not None:
            qs = qs.filter(event_id=event_id)
        return Response(CheckInSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class OrganizerCheckInInputSerializer(CheckInInputSerializer):
    """Extend CheckInInputSerializer with optional event_id scope."""

    event_id = serializers.IntegerField(required=False, allow_null=True, default=None)


class OrganizerCheckInView(APIView):
    """Organizer-only endpoint validating and recording a single-entry ticket check-in."""

    permission_classes = [IsOrganizerOrAdmin]
    throttle_scope = 'checkin'

    def post(self, request):
        serializer = OrganizerCheckInInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        check_in = perform_ticket_check_in(
            user=request.user,
            ticket_code=data['ticket_code'],
            qr_token=data['qr_token'],
            expected_event_id=data.get('event_id'),
            gate_name=data['gate_name'],
            notes=data['notes'],
        )
        return Response(CheckInSerializer(check_in).data, status=status.HTTP_201_CREATED)
