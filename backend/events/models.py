from django.conf import settings
from django.db import models
from django.db.models import F, Q

from core.models import TimeStampedModel


class EventCategory(TimeStampedModel):
    """Category used to organize and filter events."""

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = 'Event categories'
        ordering = ['name']
        indexes = [
            models.Index(fields=['is_active'], name='events_cat_active_idx'),
        ]

    def __str__(self):
        return self.name


class Event(TimeStampedModel):
    """Event listing with venue, schedule, capacity, and approval workflow."""

    class ApprovalStatus(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    class Status(models.TextChoices):
        UPCOMING = 'upcoming', 'Upcoming'
        ONGOING = 'ongoing', 'Ongoing'
        COMPLETED = 'completed', 'Completed'
        CANCELLED = 'cancelled', 'Cancelled'

    class VenueType(models.TextChoices):
        GENERAL = 'general', 'General Admission'
        AUDITORIUM = 'auditorium', 'Auditorium'
        THEATRE = 'theatre', 'Theatre'
        CONCERT = 'concert', 'Concert'
        STADIUM = 'stadium', 'Stadium'
        CONFERENCE = 'conference', 'Conference'

    organizer = models.ForeignKey(
        'accounts.OrganizerProfile',
        on_delete=models.PROTECT,
        related_name='events',
    )
    category = models.ForeignKey(
        EventCategory,
        on_delete=models.PROTECT,
        related_name='events',
    )
    title = models.CharField(max_length=255)
    slug = models.SlugField(max_length=280, unique=True)
    description = models.TextField()
    venue_name = models.CharField(max_length=255)
    address = models.TextField(blank=True)
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100, blank=True)
    country = models.CharField(max_length=100, default='India')
    is_online = models.BooleanField(default=False)
    online_url = models.URLField(blank=True)
    banner_image = models.FileField(upload_to='events/banners/', blank=True, null=True)
    poster_url = models.URLField(blank=True, null=True)
    promo_video_url = models.URLField(blank=True, null=True)
    youtube_video_url = models.URLField(blank=True, null=True)
    start_datetime = models.DateTimeField()
    end_datetime = models.DateTimeField()
    capacity = models.PositiveIntegerField()
    approval_status = models.CharField(
        max_length=20,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.PENDING,
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_events',
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    is_published = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.UPCOMING,
    )
    venue_type = models.CharField(
        max_length=20,
        choices=VenueType.choices,
        default=VenueType.GENERAL,
    )
    has_seat_map = models.BooleanField(default=False)
    stage_label = models.CharField(max_length=80, blank=True, default='STAGE')
    base_hype_count = models.PositiveIntegerField(default=0)
    buzz_highlights = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ['start_datetime']
        constraints = [
            models.CheckConstraint(
                condition=Q(end_datetime__gt=F('start_datetime')),
                name='event_end_after_start',
            ),
            models.CheckConstraint(
                condition=Q(capacity__gt=0),
                name='event_capacity_gt_zero',
            ),
            models.CheckConstraint(
                condition=Q(is_published=False) | Q(approval_status='approved'),
                name='event_published_must_be_approved',
            ),
        ]
        indexes = [
            models.Index(fields=['approval_status', 'status'], name='events_approval_status_idx'),
            models.Index(fields=['is_published', 'approval_status'], name='events_pub_approval_idx'),
            models.Index(fields=['start_datetime'], name='events_start_dt_idx'),
            models.Index(fields=['city'], name='events_city_idx'),
            models.Index(fields=['organizer', 'status'], name='events_org_status_idx'),
        ]

    @property
    def effective_poster_url(self) -> str | None:
        if self.banner_image:
            try:
                return self.banner_image.url
            except ValueError:
                pass
        return self.poster_url or None

    def __str__(self):
        return self.title


class TicketType(TimeStampedModel):
    """Ticket tier with pricing in integer paise and inventory counters."""

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='ticket_types',
    )
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    price_paise = models.PositiveIntegerField()
    currency = models.CharField(max_length=3, default='INR')
    total_quantity = models.PositiveIntegerField()
    reserved_quantity = models.PositiveIntegerField(default=0)
    sold_quantity = models.PositiveIntegerField(default=0)
    max_per_booking = models.PositiveIntegerField(default=10)
    sale_start = models.DateTimeField(null=True, blank=True)
    sale_end = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['event', 'name'],
                name='unique_ticket_type_per_event',
            ),
            models.CheckConstraint(
                condition=Q(total_quantity__gt=0),
                name='ticket_type_total_qty_gt_zero',
            ),
            models.CheckConstraint(
                condition=Q(max_per_booking__gt=0),
                name='ticket_type_max_per_booking_gt_zero',
            ),
            models.CheckConstraint(
                condition=Q(reserved_quantity__lte=F('total_quantity')),
                name='ticket_type_reserved_lte_total',
            ),
            models.CheckConstraint(
                condition=Q(sold_quantity__lte=F('total_quantity')),
                name='ticket_type_sold_lte_total',
            ),
            models.CheckConstraint(
                condition=Q(reserved_quantity__lte=F('total_quantity') - F('sold_quantity')),
                name='ticket_type_allocated_lte_total',
            ),
            models.CheckConstraint(
                condition=Q(sale_end__isnull=True)
                | Q(sale_start__isnull=True)
                | Q(sale_end__gt=F('sale_start')),
                name='ticket_type_sale_end_after_start',
            ),
        ]
        indexes = [
            models.Index(fields=['event', 'is_active'], name='events_tt_event_active_idx'),
        ]

    @property
    def available_quantity(self) -> int:
        return max(0, self.total_quantity - self.reserved_quantity - self.sold_quantity)

    def __str__(self):
        return f'{self.event.title} - {self.name}'


class SeatSection(TimeStampedModel):
    """Named venue seating zone linked to a ticket category and price tier."""

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='seat_sections',
    )
    ticket_type = models.ForeignKey(
        TicketType,
        on_delete=models.PROTECT,
        related_name='seat_sections',
    )
    name = models.CharField(max_length=100)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['display_order', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['event', 'name'],
                name='unique_seat_section_per_event',
            ),
        ]
        indexes = [
            models.Index(fields=['event', 'display_order'], name='events_sec_ev_order_idx'),
        ]

    def __str__(self):
        return f'{self.event.title} - {self.name}'


class Seat(TimeStampedModel):
    """Individual bookable seat belonging to an event section and ticket tier."""

    class Status(models.TextChoices):
        AVAILABLE = 'available', 'Available'
        RESERVED = 'reserved', 'Reserved'
        BOOKED = 'booked', 'Booked'
        UNAVAILABLE = 'unavailable', 'Unavailable'

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='seats',
    )
    section = models.ForeignKey(
        SeatSection,
        on_delete=models.CASCADE,
        related_name='seats',
    )
    ticket_type = models.ForeignKey(
        TicketType,
        on_delete=models.PROTECT,
        related_name='seats',
    )
    row_label = models.CharField(max_length=10)
    seat_number = models.PositiveIntegerField()
    seat_label = models.CharField(max_length=20)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.AVAILABLE,
    )

    class Meta:
        ordering = ['section__display_order', 'row_label', 'seat_number']
        constraints = [
            models.UniqueConstraint(
                fields=['event', 'seat_label'],
                name='unique_seat_label_per_event',
            ),
            models.UniqueConstraint(
                fields=['event', 'row_label', 'seat_number'],
                name='unique_seat_row_num_per_event',
            ),
            models.CheckConstraint(
                condition=Q(seat_number__gt=0),
                name='seat_number_gt_zero',
            ),
        ]
        indexes = [
            models.Index(fields=['event', 'status'], name='events_seat_ev_status_idx'),
            models.Index(fields=['section', 'row_label', 'seat_number'], name='events_seat_sec_pos_idx'),
        ]

    def __str__(self):
        return f'{self.event.title} - {self.seat_label}'


class EventReport(TimeStampedModel):
    """Customer report flagging an event for admin moderation."""

    class Reason(models.TextChoices):
        MISLEADING = 'misleading', 'Misleading Information'
        SCAM = 'scam', 'Suspected Fraud or Scam'
        INAPPROPRIATE = 'inappropriate', 'Inappropriate Content'
        CANCELLED_UNLISTED = 'cancelled_unlisted', 'Event Cancelled or Rescheduled'
        OTHER = 'other', 'Other'

    class Status(models.TextChoices):
        OPEN = 'open', 'Open'
        RESOLVED = 'resolved', 'Resolved'
        DISMISSED = 'dismissed', 'Dismissed'

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='reports',
    )
    reported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='event_reports',
    )
    reason = models.CharField(
        max_length=30,
        choices=Reason.choices,
        default=Reason.OTHER,
    )
    details = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
    )
    admin_notes = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_event_reports',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'created_at'], name='events_rep_status_dt_idx'),
            models.Index(fields=['event', 'status'], name='events_rep_ev_status_idx'),
        ]

    def __str__(self):
        return f'Report on {self.event.title} ({self.status})'


class SavedEvent(TimeStampedModel):
    """Customer wishlist entry saving a published event for quick access."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='saved_events',
    )
    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='saved_by',
    )

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'event'],
                name='unique_saved_event_per_user',
            ),
        ]
        indexes = [
            models.Index(fields=['user', 'created_at'], name='events_saved_usr_dt_idx'),
        ]

    def __str__(self):
        return f'{self.user_id} saved {self.event_id}'


class EventHype(TimeStampedModel):
    """Stores a user's hype vote ('Join the Hype') for a published event."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='hyped_events',
    )
    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='hype_records',
    )

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'event'],
                name='events_hype_user_event_uniq',
            ),
        ]
        indexes = [
            models.Index(fields=['event', 'created_at'], name='events_hype_ev_dt_idx'),
        ]

    def __str__(self):
        return f'{self.user_id} hyped {self.event_id}'


class EventGalleryImage(TimeStampedModel):
    """Extra event gallery photograph uploaded or linked by the event organizer."""

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name='gallery_images',
    )
    image = models.FileField(upload_to='events/gallery/', blank=True, null=True)
    image_url = models.URLField(blank=True, null=True)
    caption = models.CharField(max_length=140, blank=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['sort_order', 'id']
        indexes = [
            models.Index(fields=['event', 'sort_order'], name='events_gal_ev_sort_idx'),
        ]

    @property
    def resolved_url(self) -> str | None:
        if self.image:
            try:
                return self.image.url
            except ValueError:
                pass
        return self.image_url or None

    def __str__(self):
        return f'{self.event.title} gallery #{self.id}'
