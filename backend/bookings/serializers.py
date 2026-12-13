from rest_framework import serializers

from bookings.models import Booking, BookingItem, BookingSeat, CancellationRequest, PromoCode


class BookingItemInputSerializer(serializers.Serializer):
    """Input line item for reserving a ticket category quantity."""

    ticket_type_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1)


class CreateBookingSerializer(serializers.Serializer):
    """Input serializer for reserving general admission items or specific seats."""

    event_id = serializers.IntegerField(min_value=1)
    items = BookingItemInputSerializer(many=True, required=False, default=list)
    seat_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        default=list,
    )
    idempotency_key = serializers.CharField(
        max_length=128,
        required=False,
        allow_blank=True,
        default='',
    )
    promo_code = serializers.CharField(
        max_length=40,
        required=False,
        allow_blank=True,
        default='',
    )
    notes = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, attrs):
        if not attrs.get('items') and not attrs.get('seat_ids'):
            raise serializers.ValidationError(
                {'detail': 'Provide either ticket items or seat_ids to reserve tickets.'}
            )
        return attrs


class BookingItemReadSerializer(serializers.ModelSerializer):
    """Read-only serializer for individual ticket tiers inside a booking."""

    ticket_type_name = serializers.CharField(source='ticket_type.name', read_only=True)

    class Meta:
        model = BookingItem
        fields = (
            'id',
            'ticket_type',
            'ticket_type_name',
            'quantity',
            'unit_price_paise',
            'subtotal_paise',
        )


class BookingSeatReadSerializer(serializers.ModelSerializer):
    """Read-only serializer for individual seats attached to a booking."""

    seat_id = serializers.IntegerField(source='seat.id', read_only=True)
    seat_label = serializers.CharField(source='seat.seat_label', read_only=True)
    row_label = serializers.CharField(source='seat.row_label', read_only=True)
    seat_number = serializers.IntegerField(source='seat.seat_number', read_only=True)
    section_name = serializers.CharField(source='seat.section.name', read_only=True)
    ticket_type_name = serializers.CharField(source='seat.ticket_type.name', read_only=True)
    price_paise = serializers.IntegerField(source='seat.ticket_type.price_paise', read_only=True)

    class Meta:
        model = BookingSeat
        fields = (
            'id',
            'seat_id',
            'seat_label',
            'row_label',
            'seat_number',
            'section_name',
            'ticket_type_name',
            'price_paise',
            'is_active',
        )


class CancellationRequestCreateSerializer(serializers.Serializer):
    """Input payload for submitting a booking cancellation request."""

    reason = serializers.CharField(max_length=1500)

    def validate_reason(self, value):
        cleaned = value.strip()
        if len(cleaned) < 4:
            raise serializers.ValidationError('Please provide a clear reason for cancellation.')
        return cleaned


class CancellationRequestSerializer(serializers.ModelSerializer):
    """Serializer for customer and admin views of booking cancellation requests."""

    booking_reference = serializers.CharField(source='booking.booking_reference', read_only=True)
    event_id = serializers.IntegerField(source='booking.event_id', read_only=True)
    event_title = serializers.CharField(source='booking.event.title', read_only=True)
    customer_email = serializers.EmailField(source='requested_by.email', read_only=True)
    customer_name = serializers.CharField(source='requested_by.full_name', read_only=True)
    booking_status = serializers.CharField(source='booking.status', read_only=True)

    class Meta:
        model = CancellationRequest
        fields = (
            'id',
            'booking',
            'booking_reference',
            'booking_status',
            'event_id',
            'event_title',
            'customer_email',
            'customer_name',
            'reason',
            'status',
            'refund_amount_paise',
            'admin_notes',
            'reviewed_at',
            'created_at',
        )


class BookingHistorySerializer(serializers.ModelSerializer):
    """Read-only serializer for a customer's booking details and history."""

    event_title = serializers.CharField(source='event.title', read_only=True)
    event_city = serializers.CharField(source='event.city', read_only=True)
    event_venue = serializers.CharField(source='event.venue_name', read_only=True)
    event_start_datetime = serializers.DateTimeField(source='event.start_datetime', read_only=True)
    subtotal_paise = serializers.SerializerMethodField()
    discount_paise = serializers.IntegerField(read_only=True)
    promo_code_text = serializers.SerializerMethodField()
    cancellation_status = serializers.SerializerMethodField()
    items = BookingItemReadSerializer(many=True, read_only=True)
    seats = BookingSeatReadSerializer(source='booking_seats', many=True, read_only=True)

    def get_subtotal_paise(self, obj) -> int:
        if obj.subtotal_paise:
            return obj.subtotal_paise
        return max(0, obj.total_amount_paise + obj.discount_paise - obj.convenience_fee_paise - obj.tax_paise)

    def get_promo_code_text(self, obj) -> str | None:
        return obj.promo_code.code if obj.promo_code_id else None

    def get_cancellation_status(self, obj) -> str | None:
        latest = obj.cancellation_requests.order_by('-created_at').first()
        return latest.status if latest else None

    class Meta:
        model = Booking
        fields = (
            'id',
            'booking_reference',
            'event',
            'event_title',
            'event_city',
            'event_venue',
            'event_start_datetime',
            'status',
            'total_quantity',
            'subtotal_paise',
            'discount_paise',
            'promo_code_text',
            'convenience_fee_paise',
            'tax_paise',
            'total_amount_paise',
            'cancellation_status',
            'currency',
            'expires_at',
            'confirmed_at',
            'cancelled_at',
            'created_at',
            'items',
            'seats',
        )


class PromoCodeSerializer(serializers.ModelSerializer):
    """Organizer CRUD serializer for promo codes."""

    event_title = serializers.CharField(source='event.title', read_only=True, default=None)
    code = serializers.CharField(max_length=40)

    class Meta:
        model = PromoCode
        fields = (
            'id',
            'event',
            'event_title',
            'code',
            'discount_type',
            'discount_value',
            'max_uses',
            'used_count',
            'valid_until',
            'is_active',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'used_count', 'created_at', 'updated_at')

    def validate_code(self, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned or len(cleaned) < 3:
            raise serializers.ValidationError('Promo code must be at least 3 characters.')
        if ' ' in cleaned:
            raise serializers.ValidationError('Promo code cannot contain spaces.')
        return cleaned

    def validate(self, attrs):
        discount_type = attrs.get(
            'discount_type',
            self.instance.discount_type if self.instance else PromoCode.DiscountType.PERCENT,
        )
        discount_value = attrs.get(
            'discount_value',
            self.instance.discount_value if self.instance else None,
        )
        max_uses = attrs.get('max_uses', self.instance.max_uses if self.instance else None)

        if discount_value is None or discount_value <= 0:
            raise serializers.ValidationError({'discount_value': 'Discount value must be greater than zero.'})
        if discount_type == PromoCode.DiscountType.PERCENT and discount_value > 100:
            raise serializers.ValidationError({'discount_value': 'Percentage discount cannot exceed 100.'})
        if max_uses is not None and max_uses <= 0:
            raise serializers.ValidationError({'max_uses': 'Max uses must be greater than zero.'})
        if self.instance is not None and max_uses is not None and max_uses < self.instance.used_count:
            raise serializers.ValidationError(
                {'max_uses': f'Max uses cannot be less than already redeemed count ({self.instance.used_count}).'}
            )
        return attrs


class PromoCodeValidateSerializer(serializers.Serializer):
    """Validate and preview a promo code against an event and subtotal in paise."""

    event_id = serializers.IntegerField(min_value=1)
    code = serializers.CharField(max_length=40)
    subtotal_paise = serializers.IntegerField(min_value=0)
