from django.conf import settings
from django.db import models
from django.db.models import F, Q

from core.models import TimeStampedModel


class PromoCode(TimeStampedModel):
    """Organizer-managed discount coupon optionally scoped to a specific event."""

    class DiscountType(models.TextChoices):
        PERCENT = 'PERCENT', 'Percent'
        FLAT_PAISE = 'FLAT_PAISE', 'Flat (Paise)'

    organizer = models.ForeignKey(
        'accounts.OrganizerProfile',
        on_delete=models.CASCADE,
        related_name='promo_codes',
    )
    event = models.ForeignKey(
        'events.Event',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='promo_codes',
    )
    code = models.CharField(max_length=40, unique=True)
    discount_type = models.CharField(
        max_length=20,
        choices=DiscountType.choices,
        default=DiscountType.PERCENT,
    )
    discount_value = models.PositiveIntegerField()
    max_uses = models.PositiveIntegerField(null=True, blank=True)
    used_count = models.PositiveIntegerField(default=0)
    valid_until = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(
                condition=Q(discount_value__gt=0),
                name='promo_discount_value_gt_zero',
            ),
            models.CheckConstraint(
                condition=Q(discount_type='FLAT_PAISE') | Q(discount_value__lte=100),
                name='promo_percent_lte_100',
            ),
            models.CheckConstraint(
                condition=Q(max_uses__isnull=True) | Q(used_count__lte=F('max_uses')),
                name='promo_used_lte_max',
            ),
        ]
        indexes = [
            models.Index(fields=['code', 'is_active'], name='bookings_promo_code_act_idx'),
            models.Index(fields=['organizer', 'is_active'], name='bookings_promo_org_act_idx'),
        ]

    def save(self, *args, **kwargs):
        self.code = (self.code or '').strip().upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.code


class Booking(TimeStampedModel):
    """Customer reservation for one or more ticket types of an event."""

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        CONFIRMED = 'CONFIRMED', 'Confirmed'
        CANCELLED = 'CANCELLED', 'Cancelled'
        EXPIRED = 'EXPIRED', 'Expired'
        REFUNDED = 'REFUNDED', 'Refunded'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='bookings',
    )
    event = models.ForeignKey(
        'events.Event',
        on_delete=models.PROTECT,
        related_name='bookings',
    )
    promo_code = models.ForeignKey(
        PromoCode,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='bookings',
    )
    booking_reference = models.CharField(max_length=32, unique=True)
    idempotency_key = models.CharField(max_length=128, null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    total_quantity = models.PositiveIntegerField()
    subtotal_paise = models.PositiveBigIntegerField(default=0)
    discount_paise = models.PositiveBigIntegerField(default=0)
    convenience_fee_paise = models.PositiveBigIntegerField(default=0)
    tax_paise = models.PositiveBigIntegerField(default=0)
    total_amount_paise = models.PositiveBigIntegerField()
    currency = models.CharField(max_length=3, default='INR')
    expires_at = models.DateTimeField(null=True, blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(
                condition=Q(total_quantity__gt=0),
                name='booking_total_quantity_gt_zero',
            ),
            models.UniqueConstraint(
                fields=['user', 'idempotency_key'],
                condition=Q(idempotency_key__isnull=False) & ~Q(idempotency_key=''),
                name='unique_booking_idempotency_per_user',
            ),
        ]
        indexes = [
            models.Index(fields=['user', 'status'], name='bookings_user_status_idx'),
            models.Index(fields=['event', 'status'], name='bookings_event_status_idx'),
            models.Index(fields=['status', 'expires_at'], name='bookings_status_expires_idx'),
            models.Index(fields=['created_at'], name='bookings_created_at_idx'),
        ]

    def __str__(self):
        return self.booking_reference


class BookingItem(TimeStampedModel):
    """Line item linking a booking to a ticket type with price snapshot in paise."""

    booking = models.ForeignKey(
        Booking,
        on_delete=models.CASCADE,
        related_name='items',
    )
    ticket_type = models.ForeignKey(
        'events.TicketType',
        on_delete=models.PROTECT,
        related_name='booking_items',
    )
    quantity = models.PositiveIntegerField()
    unit_price_paise = models.PositiveIntegerField()
    subtotal_paise = models.PositiveBigIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['booking', 'ticket_type'],
                name='unique_ticket_type_per_booking',
            ),
            models.CheckConstraint(
                condition=Q(quantity__gt=0),
                name='booking_item_quantity_gt_zero',
            ),
            models.CheckConstraint(
                condition=Q(subtotal_paise=F('unit_price_paise') * F('quantity')),
                name='booking_item_subtotal_matches_qty_price',
            ),
        ]
        indexes = [
            models.Index(fields=['booking', 'ticket_type'], name='bookings_item_bk_tt_idx'),
        ]

    def __str__(self):
        return f'{self.booking.booking_reference} - {self.ticket_type.name} x{self.quantity}'


class Payment(TimeStampedModel):
    """Payment transaction record storing amounts in integer paise."""

    class Provider(models.TextChoices):
        RAZORPAY = 'razorpay', 'Razorpay'
        STRIPE = 'stripe', 'Stripe'
        MOCK = 'mock', 'Mock'

    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        AUTHORIZED = 'authorized', 'Authorized'
        SUCCEEDED = 'succeeded', 'Succeeded'
        FAILED = 'failed', 'Failed'
        REFUNDED = 'refunded', 'Refunded'

    booking = models.ForeignKey(
        Booking,
        on_delete=models.PROTECT,
        related_name='payments',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='payments',
    )
    amount_paise = models.PositiveBigIntegerField()
    currency = models.CharField(max_length=3, default='INR')
    provider = models.CharField(
        max_length=30,
        choices=Provider.choices,
        default=Provider.RAZORPAY,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    provider_order_id = models.CharField(max_length=128, blank=True)
    provider_payment_id = models.CharField(max_length=128, null=True, blank=True, unique=True)
    idempotency_key = models.CharField(max_length=128, unique=True)
    failure_reason = models.TextField(blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    raw_response = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(
                condition=Q(amount_paise__gt=0),
                name='payment_amount_paise_gt_zero',
            ),
            models.UniqueConstraint(
                fields=['booking'],
                condition=Q(status='succeeded'),
                name='unique_succeeded_payment_per_booking',
            ),
            models.UniqueConstraint(
                fields=['provider_order_id'],
                condition=~Q(provider_order_id=''),
                name='unique_non_empty_provider_order_id',
            ),
        ]
        indexes = [
            models.Index(fields=['booking', 'status'], name='bookings_pay_bk_status_idx'),
            models.Index(fields=['user', 'status'], name='bookings_pay_user_status_idx'),
            models.Index(fields=['provider_order_id'], name='bookings_pay_order_idx'),
        ]

    def __str__(self):
        return f'{self.booking.booking_reference} ({self.status} - {self.amount_paise} paise)'


class CancellationRequest(TimeStampedModel):
    """Attendee request to cancel a booking and process a refund in paise."""

    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'
        REFUNDED = 'refunded', 'Refunded'

    booking = models.ForeignKey(
        Booking,
        on_delete=models.PROTECT,
        related_name='cancellation_requests',
    )
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='cancellation_requests',
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_cancellations',
    )
    payment = models.ForeignKey(
        Payment,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='cancellation_requests',
    )
    reason = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    refund_amount_paise = models.PositiveBigIntegerField(default=0)
    admin_notes = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['booking'],
                condition=Q(status='pending'),
                name='unique_pending_cancellation_per_booking',
            ),
            models.UniqueConstraint(
                fields=['booking'],
                condition=Q(status='approved'),
                name='unique_approved_cancellation_per_booking',
            ),
        ]
        indexes = [
            models.Index(fields=['status', 'created_at'], name='bookings_cancel_st_dt_idx'),
            models.Index(fields=['requested_by', 'status'], name='bookings_cancel_user_st_idx'),
        ]

    def __str__(self):
        return f'Cancellation for {self.booking.booking_reference} ({self.status})'


class PaymentWebhookEvent(TimeStampedModel):
    """Idempotency ledger for processed payment gateway webhooks."""

    provider = models.CharField(
        max_length=30,
        choices=Payment.Provider.choices,
        default=Payment.Provider.RAZORPAY,
    )
    event_id = models.CharField(max_length=128, unique=True)
    event_type = models.CharField(max_length=100)
    provider_order_id = models.CharField(max_length=128, blank=True)
    provider_payment_id = models.CharField(max_length=128, blank=True)
    status = models.CharField(max_length=30, default='processed')
    payload = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['event_type', 'created_at'], name='bookings_wh_type_dt_idx'),
        ]

    def __str__(self):
        return f'{self.provider}:{self.event_type} ({self.event_id})'


class BookingSeat(TimeStampedModel):
    """Links a booking line item to a specific seat with active exclusivity."""

    booking = models.ForeignKey(
        Booking,
        on_delete=models.CASCADE,
        related_name='booking_seats',
    )
    booking_item = models.ForeignKey(
        BookingItem,
        on_delete=models.CASCADE,
        related_name='booking_seats',
    )
    event = models.ForeignKey(
        'events.Event',
        on_delete=models.PROTECT,
        related_name='booking_seats',
    )
    seat = models.ForeignKey(
        'events.Seat',
        on_delete=models.PROTECT,
        related_name='booking_seats',
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['seat__row_label', 'seat__seat_number']
        constraints = [
            models.UniqueConstraint(
                fields=['seat'],
                condition=Q(is_active=True),
                name='unique_active_booking_per_seat',
            ),
        ]
        indexes = [
            models.Index(fields=['booking', 'is_active'], name='bookings_seat_bk_act_idx'),
            models.Index(fields=['event', 'is_active'], name='bookings_seat_ev_act_idx'),
        ]

    def __str__(self):
        return f'{self.booking.booking_reference} - {self.seat.seat_label}'
