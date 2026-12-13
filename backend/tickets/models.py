import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from core.models import TimeStampedModel


class Ticket(TimeStampedModel):
    """Issued attendee ticket with unique identifiers for entry verification."""

    class Status(models.TextChoices):
        ACTIVE = 'active', 'Active'
        USED = 'used', 'Used'
        CANCELLED = 'cancelled', 'Cancelled'
        EXPIRED = 'expired', 'Expired'

    booking = models.ForeignKey(
        'bookings.Booking',
        on_delete=models.CASCADE,
        related_name='tickets',
    )
    booking_item = models.ForeignKey(
        'bookings.BookingItem',
        on_delete=models.CASCADE,
        related_name='tickets',
    )
    event = models.ForeignKey(
        'events.Event',
        on_delete=models.PROTECT,
        related_name='tickets',
    )
    ticket_type = models.ForeignKey(
        'events.TicketType',
        on_delete=models.PROTECT,
        related_name='tickets',
    )
    holder = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='tickets',
    )
    seat = models.ForeignKey(
        'events.Seat',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='tickets',
    )
    section_name = models.CharField(max_length=100, blank=True)
    row_label = models.CharField(max_length=10, blank=True)
    seat_number = models.PositiveIntegerField(null=True, blank=True)
    seat_label = models.CharField(max_length=20, blank=True)
    ticket_code = models.CharField(max_length=64, unique=True)
    qr_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    attendee_name = models.CharField(max_length=150)
    attendee_email = models.EmailField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
    )
    issued_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-issued_at']
        constraints = [
            models.CheckConstraint(
                condition=~Q(ticket_code=''),
                name='ticket_code_not_empty',
            ),
        ]
        indexes = [
            models.Index(fields=['event', 'status'], name='tickets_event_status_idx'),
            models.Index(fields=['holder', 'status'], name='tickets_holder_status_idx'),
            models.Index(fields=['booking'], name='tickets_booking_idx'),
        ]

    def __str__(self):
        return f'{self.ticket_code} ({self.event.title})'


class CheckIn(TimeStampedModel):
    """Venue check-in record enforcing one check-in per ticket."""

    class Status(models.TextChoices):
        CHECKED_IN = 'checked_in', 'Checked In'
        REVERTED = 'reverted', 'Reverted'

    ticket = models.OneToOneField(
        Ticket,
        on_delete=models.CASCADE,
        related_name='check_in',
    )
    event = models.ForeignKey(
        'events.Event',
        on_delete=models.PROTECT,
        related_name='check_ins',
    )
    checked_in_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='performed_check_ins',
    )
    checked_in_at = models.DateTimeField(default=timezone.now)
    gate_name = models.CharField(max_length=100, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.CHECKED_IN,
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ['-checked_in_at']
        indexes = [
            models.Index(fields=['event', 'checked_in_at'], name='tickets_checkin_ev_dt_idx'),
            models.Index(fields=['status'], name='tickets_checkin_status_idx'),
        ]

    def __str__(self):
        return f'CheckIn: {self.ticket.ticket_code}'


class CheckInStaff(TimeStampedModel):
    """Authorized gate check-in staff assignment scoped to a specific event."""

    event = models.ForeignKey(
        'events.Event',
        on_delete=models.CASCADE,
        related_name='check_in_staff',
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='check_in_assignments',
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_check_in_staff',
    )
    is_active = models.BooleanField(default=True)
    notes = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['event', 'user'],
                name='unique_checkin_staff_per_event',
            ),
        ]
        indexes = [
            models.Index(fields=['user', 'is_active'], name='tickets_staff_user_act_idx'),
        ]

    def __str__(self):
        return f'{self.user.email} -> {self.event.title}'
