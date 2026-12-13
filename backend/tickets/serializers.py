from rest_framework import serializers

from tickets.models import Ticket


class TicketSerializer(serializers.ModelSerializer):
    """Serializer for customer-owned electronic event tickets."""

    event_title = serializers.CharField(source='event.title', read_only=True)
    event_venue = serializers.CharField(source='event.venue_name', read_only=True)
    event_city = serializers.CharField(source='event.city', read_only=True)
    event_start_datetime = serializers.DateTimeField(source='event.start_datetime', read_only=True)
    ticket_type_name = serializers.CharField(source='ticket_type.name', read_only=True)
    booking_reference = serializers.CharField(source='booking.booking_reference', read_only=True)
    booking_status = serializers.CharField(source='booking.status', read_only=True)

    class Meta:
        model = Ticket
        fields = (
            'id',
            'ticket_code',
            'event',
            'event_title',
            'event_venue',
            'event_city',
            'event_start_datetime',
            'ticket_type',
            'ticket_type_name',
            'section_name',
            'row_label',
            'seat_number',
            'seat_label',
            'booking',
            'booking_reference',
            'booking_status',
            'status',
            'issued_at',
        )
        read_only_fields = fields
