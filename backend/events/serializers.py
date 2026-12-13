import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urlparse

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import serializers

from accounts.models import OrganizerProfile
from accounts.services import get_or_create_organizer_profile
from bookings.models import PromoCode
from core.cloudinary_utils import is_cloudinary_configured, upload_file_to_cloudinary
from events.models import (
    Event,
    EventCategory,
    EventGalleryImage,
    EventHype,
    EventReport,
    SavedEvent,
    TicketType,
)

ALLOWED_POSTER_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp'}
ALLOWED_POSTER_CONTENT_TYPES = {'image/jpeg', 'image/png', 'image/webp'}
MAX_POSTER_SIZE_BYTES = 5 * 1024 * 1024

ALLOWED_VIDEO_EXTENSIONS = {'.mp4', '.webm', '.mov'}
ALLOWED_VIDEO_CONTENT_TYPES = {'video/mp4', 'video/webm', 'video/quicktime'}
MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024

ALLOWED_YOUTUBE_HOSTS = {
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtube-nocookie.com',
    'www.youtube-nocookie.com',
    'youtu.be',
}
YOUTUBE_VIDEO_ID_RE = re.compile(r'^[A-Za-z0-9_-]{6,20}$')


def _validate_uploaded_image_file(file_obj):
    """Validate uploaded image file size, extension, and content type."""
    if file_obj.size == 0:
        raise serializers.ValidationError('Uploaded image file cannot be empty.')
    if file_obj.size > MAX_POSTER_SIZE_BYTES:
        raise serializers.ValidationError('Uploaded image file exceeds the 5 MB limit.')

    ext = Path(file_obj.name or '').suffix.lower()
    if ext not in ALLOWED_POSTER_EXTENSIONS:
        raise serializers.ValidationError(
            'Unsupported image format. Allowed types: JPG, JPEG, PNG, WEBP.'
        )

    content_type = (getattr(file_obj, 'content_type', '') or '').lower()
    if content_type and content_type not in ALLOWED_POSTER_CONTENT_TYPES:
        raise serializers.ValidationError('Invalid image content type.')

    return file_obj


def _validate_uploaded_video_file(file_obj):
    """Validate uploaded promo video file size, extension, and content type."""
    if file_obj.size == 0:
        raise serializers.ValidationError('Uploaded video file cannot be empty.')
    if file_obj.size > MAX_VIDEO_SIZE_BYTES:
        raise serializers.ValidationError('Uploaded video file exceeds the 50 MB limit.')

    ext = Path(file_obj.name or '').suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise serializers.ValidationError(
            'Unsupported video format. Allowed types: MP4, WEBM, MOV.'
        )

    content_type = (getattr(file_obj, 'content_type', '') or '').lower()
    if content_type and content_type not in ALLOWED_VIDEO_CONTENT_TYPES:
        raise serializers.ValidationError('Invalid video content type.')

    return file_obj


def validate_youtube_url(value: str | None) -> str | None:
    """Restrict YouTube URLs strictly to valid YouTube hostnames with a video ID."""
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    host = (parsed.hostname or '').lower()
    if parsed.scheme not in ('http', 'https') or host not in ALLOWED_YOUTUBE_HOSTS:
        raise serializers.ValidationError(
            'Provide a valid YouTube link (youtube.com or youtu.be).'
        )

    parts = [seg for seg in parsed.path.split('/') if seg]
    video_id = None
    if host == 'youtu.be':
        video_id = parts[0] if parts else None
    elif len(parts) >= 2 and parts[0] in ('embed', 'shorts', 'live'):
        video_id = parts[1]
    elif parsed.path in ('/watch', '/watch/', ''):
        video_id = parse_qs(parsed.query).get('v', [None])[0]

    if not video_id or not YOUTUBE_VIDEO_ID_RE.match(video_id):
        raise serializers.ValidationError(
            'YouTube link must point to a valid video (watch, share, shorts, or embed URL).'
        )
    return cleaned


def _generate_unique_slug(model_cls, title: str, instance_id=None) -> str:
    """Build a unique slug from title with numeric suffix on collisions."""
    base = slugify(title)[:240] or 'item'
    candidate = base
    counter = 1
    qs = model_cls.objects.all()
    if instance_id is not None:
        qs = qs.exclude(pk=instance_id)
    while qs.filter(slug=candidate).exists():
        candidate = f'{base}-{counter}'
        counter += 1
    return candidate


class EventCategorySerializer(serializers.ModelSerializer):
    """Serializer for event categories."""

    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = EventCategory
        fields = ('id', 'name', 'slug', 'description', 'is_active')

    def create(self, validated_data):
        if not validated_data.get('slug'):
            validated_data['slug'] = _generate_unique_slug(EventCategory, validated_data['name'])
        return super().create(validated_data)


class TicketTypeSerializer(serializers.ModelSerializer):
    """Serializer for event ticket tiers with price (paise) and inventory validation."""

    price_paise = serializers.IntegerField(min_value=0)
    total_quantity = serializers.IntegerField(min_value=1)
    max_per_booking = serializers.IntegerField(min_value=1, default=10)
    available_quantity = serializers.IntegerField(read_only=True)

    class Meta:
        model = TicketType
        fields = (
            'id',
            'name',
            'description',
            'price_paise',
            'currency',
            'total_quantity',
            'reserved_quantity',
            'sold_quantity',
            'available_quantity',
            'max_per_booking',
            'sale_start',
            'sale_end',
            'is_active',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'id',
            'reserved_quantity',
            'sold_quantity',
            'available_quantity',
            'created_at',
            'updated_at',
        )

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Ticket tier name cannot be blank.')
        return cleaned

    def validate_promo_video_url(self, value):
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    def validate(self, attrs):
        event: Event = self.context['event']
        instance: TicketType | None = self.instance

        total_quantity = attrs.get(
            'total_quantity',
            instance.total_quantity if instance else None,
        )
        max_per_booking = attrs.get(
            'max_per_booking',
            instance.max_per_booking if instance else 10,
        )
        sale_start = attrs.get('sale_start', instance.sale_start if instance else None)
        sale_end = attrs.get('sale_end', instance.sale_end if instance else None)
        name = attrs.get('name', instance.name if instance else '')

        if max_per_booking > total_quantity:
            raise serializers.ValidationError(
                {'max_per_booking': 'max_per_booking cannot exceed total_quantity.'}
            )

        if sale_start and sale_end and sale_end <= sale_start:
            raise serializers.ValidationError(
                {'sale_end': 'sale_end must be after sale_start.'}
            )

        if sale_end and sale_end > event.end_datetime:
            raise serializers.ValidationError(
                {'sale_end': 'Ticket sale_end cannot be after the event ends.'}
            )

        if instance is not None:
            allocated = instance.reserved_quantity + instance.sold_quantity
            if total_quantity < allocated:
                raise serializers.ValidationError(
                    {
                        'total_quantity': (
                            f'Cannot reduce total_quantity below allocated tickets ({allocated}).'
                        )
                    }
                )

        existing_qs = event.ticket_types.all()
        if instance is not None:
            existing_qs = existing_qs.exclude(pk=instance.pk)
        if name and existing_qs.filter(name__iexact=name).exists():
            raise serializers.ValidationError(
                {'name': 'A ticket category with this name already exists for this event.'}
            )

        other_total = existing_qs.aggregate(total=Sum('total_quantity'))['total'] or 0
        if other_total + total_quantity > event.capacity:
            raise serializers.ValidationError(
                {
                    'total_quantity': (
                        f'Combined ticket quantities ({other_total + total_quantity}) '
                        f'exceed event capacity ({event.capacity}).'
                    )
                }
            )

        return attrs


class PublicEventListSerializer(serializers.ModelSerializer):
    """Public-facing summary serializer for published events."""

    category_name = serializers.CharField(source='category.name', read_only=True)
    category_slug = serializers.CharField(source='category.slug', read_only=True)
    organizer_name = serializers.CharField(source='organizer.organization_name', read_only=True)
    starting_price_paise = serializers.SerializerMethodField()
    available_tickets_count = serializers.SerializerMethodField()
    available_tickets = serializers.SerializerMethodField()
    is_filling_fast = serializers.SerializerMethodField()
    promo_video_url = serializers.SerializerMethodField()
    poster_url = serializers.SerializerMethodField()
    effective_poster_url = serializers.SerializerMethodField()
    has_seat_map = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    hype_count = serializers.SerializerMethodField()
    is_hyped = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = (
            'id',
            'title',
            'slug',
            'category',
            'category_name',
            'category_slug',
            'organizer_name',
            'venue_name',
            'city',
            'state',
            'country',
            'is_online',
            'venue_type',
            'has_seat_map',
            'stage_label',
            'banner_image',
            'poster_url',
            'effective_poster_url',
            'promo_video_url',
            'start_datetime',
            'end_datetime',
            'capacity',
            'starting_price_paise',
            'available_tickets_count',
            'available_tickets',
            'is_filling_fast',
            'is_saved',
            'hype_count',
            'is_hyped',
            'buzz_highlights',
            'status',
            'published_at',
        )

    def get_starting_price_paise(self, obj):
        annotated = getattr(obj, 'starting_price_paise', None)
        if annotated is not None:
            return annotated
        first_tier = obj.ticket_types.filter(is_active=True).order_by('price_paise').first()
        return first_tier.price_paise if first_tier else None

    def get_available_tickets_count(self, obj):
        annotated = getattr(obj, 'available_tickets_count', None)
        if annotated is not None:
            return max(0, int(annotated))
        active_tiers = obj.ticket_types.filter(is_active=True)
        if not active_tiers.exists():
            return 0
        return sum(max(0, t.available_quantity) for t in active_tiers)

    def get_available_tickets(self, obj):
        return self.get_available_tickets_count(obj)

    def get_is_filling_fast(self, obj):
        available = self.get_available_tickets_count(obj)
        if available <= 0:
            return False
        capacity = obj.capacity or 0
        return available <= 10 or (capacity > 0 and available * 4 <= capacity)

    def get_promo_video_url(self, obj):
        return obj.promo_video_url or None

    def get_poster_url(self, obj):
        return obj.poster_url or None

    def get_effective_poster_url(self, obj):
        return obj.effective_poster_url

    def get_has_seat_map(self, obj):
        if obj.has_seat_map:
            return True
        annotated = getattr(obj, 'has_configured_seats', None)
        if annotated is not None:
            return bool(annotated)
        return obj.seat_sections.exists() or obj.seats.exists()

    def get_is_saved(self, obj):
        saved_ids = self.context.get('saved_event_ids')
        if saved_ids is not None:
            return obj.id in saved_ids
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is not None and user.is_authenticated:
            return SavedEvent.objects.filter(user=user, event=obj).exists()
        return False

    def get_hype_count(self, obj):
        base_count = int(getattr(obj, 'base_hype_count', 0) or 0)
        hype_counts_map = self.context.get('hype_counts_by_event')
        if hype_counts_map is not None:
            return base_count + int(hype_counts_map.get(obj.id, 0))
        return base_count + obj.hype_records.count()

    def get_is_hyped(self, obj):
        hyped_ids = self.context.get('hyped_event_ids')
        if hyped_ids is not None:
            return obj.id in hyped_ids
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is not None and user.is_authenticated:
            return EventHype.objects.filter(user=user, event=obj).exists()
        return False


class PublicOfferSerializer(serializers.ModelSerializer):
    """Public-facing promo offer card serializer derived from active PromoCode rules."""

    title = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    discount_summary = serializers.SerializerMethodField()
    event_id = serializers.IntegerField(source='event.id', read_only=True, allow_null=True)
    event_title = serializers.CharField(source='event.title', read_only=True, default='')
    event_slug = serializers.CharField(source='event.slug', read_only=True, default='')
    organizer_name = serializers.CharField(source='organizer.organization_name', read_only=True)
    min_order_paise = serializers.SerializerMethodField()

    class Meta:
        model = PromoCode
        fields = (
            'id',
            'code',
            'title',
            'description',
            'discount_summary',
            'discount_type',
            'discount_value',
            'event_id',
            'event_title',
            'event_slug',
            'organizer_name',
            'valid_until',
            'min_order_paise',
        )

    def _format_discount_badge(self, obj) -> str:
        if obj.discount_type == PromoCode.DiscountType.PERCENT:
            return f'{obj.discount_value}% OFF'
        if obj.discount_value % 100 == 0:
            return f'₹{obj.discount_value // 100:,} OFF'
        return f'₹{obj.discount_value / 100:,.2f} OFF'

    def get_discount_summary(self, obj) -> str:
        return self._format_discount_badge(obj)

    def get_title(self, obj) -> str:
        badge = self._format_discount_badge(obj)
        if obj.event_id and obj.event:
            return f'{badge} on {obj.event.title}'
        return f'{badge} · {obj.organizer.organization_name}'

    def get_description(self, obj) -> str:
        badge = self._format_discount_badge(obj).lower()
        if obj.event_id and obj.event:
            return f'Apply code {obj.code} at checkout for {badge} on tickets to {obj.event.title}.'
        return f'Apply code {obj.code} on any {obj.organizer.organization_name} event at checkout.'

    def get_min_order_paise(self, obj) -> int:
        return 0


class EventGalleryImageSerializer(serializers.ModelSerializer):
    """Serializer for extra event gallery images (uploaded file or external URL)."""

    resolved_url = serializers.SerializerMethodField()

    class Meta:
        model = EventGalleryImage
        fields = (
            'id',
            'image',
            'image_url',
            'resolved_url',
            'caption',
            'sort_order',
            'created_at',
        )
        read_only_fields = ('id', 'resolved_url', 'created_at')

    def get_resolved_url(self, obj):
        return obj.resolved_url


class EventGalleryImageCreateSerializer(serializers.Serializer):
    """Input validator for adding an extra gallery photo via upload or image URL."""

    image = serializers.FileField(required=False, allow_null=True)
    image_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    caption = serializers.CharField(max_length=140, required=False, allow_blank=True, default='')
    sort_order = serializers.IntegerField(min_value=0, required=False, default=0)

    def validate_image(self, file_obj):
        if file_obj is None:
            return None
        return _validate_uploaded_image_file(file_obj)

    def validate_image_url(self, value):
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        parsed = urlparse(cleaned)
        if parsed.scheme not in ('http', 'https') or not parsed.netloc:
            raise serializers.ValidationError('Image URL must start with http:// or https://.')
        return cleaned

    def validate(self, attrs):
        image = attrs.get('image')
        image_url = attrs.get('image_url')
        if not image and not image_url:
            raise serializers.ValidationError(
                {'detail': 'Provide either an uploaded image file or an image_url.'}
            )
        return attrs


class PublicEventDetailSerializer(PublicEventListSerializer):
    """Public-facing detail serializer including active ticket categories and organizer metadata."""

    ticket_types = serializers.SerializerMethodField()
    gallery_images = EventGalleryImageSerializer(many=True, read_only=True)
    youtube_video_url = serializers.SerializerMethodField()
    organizer_description = serializers.CharField(source='organizer.description', read_only=True)
    organizer_website = serializers.CharField(source='organizer.website', read_only=True)
    organizer_verified = serializers.SerializerMethodField()

    class Meta(PublicEventListSerializer.Meta):
        fields = PublicEventListSerializer.Meta.fields + (
            'description',
            'address',
            'online_url',
            'youtube_video_url',
            'gallery_images',
            'organizer_description',
            'organizer_website',
            'organizer_verified',
            'ticket_types',
            'created_at',
            'updated_at',
        )

    def get_youtube_video_url(self, obj):
        return obj.youtube_video_url or None

    def get_organizer_verified(self, obj):
        return obj.organizer.verification_status == 'verified'

    def get_ticket_types(self, obj):
        active_types = obj.ticket_types.filter(is_active=True).order_by('price_paise', 'id')
        return TicketTypeSerializer(active_types, many=True).data


class OrganizerEventSerializer(serializers.ModelSerializer):
    """Organizer serializer for creating and managing events without self-approval."""

    slug = serializers.SlugField(required=False, allow_blank=True)
    capacity = serializers.IntegerField(min_value=1)
    poster_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    effective_poster_url = serializers.SerializerMethodField()
    promo_video_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    youtube_video_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    ticket_types = TicketTypeSerializer(many=True, read_only=True)
    gallery_images = EventGalleryImageSerializer(many=True, read_only=True)

    class Meta:
        model = Event
        fields = (
            'id',
            'organizer',
            'category',
            'title',
            'slug',
            'description',
            'venue_name',
            'address',
            'city',
            'state',
            'country',
            'is_online',
            'online_url',
            'venue_type',
            'has_seat_map',
            'stage_label',
            'banner_image',
            'poster_url',
            'effective_poster_url',
            'promo_video_url',
            'youtube_video_url',
            'gallery_images',
            'start_datetime',
            'end_datetime',
            'capacity',
            'approval_status',
            'rejection_reason',
            'is_published',
            'published_at',
            'status',
            'ticket_types',
            'created_at',
            'updated_at',
        )
        read_only_fields = (
            'id',
            'organizer',
            'effective_poster_url',
            'gallery_images',
            'approval_status',
            'rejection_reason',
            'is_published',
            'published_at',
            'created_at',
            'updated_at',
        )

    def get_effective_poster_url(self, obj):
        return obj.effective_poster_url

    def validate_banner_image(self, file_obj):
        if file_obj is None:
            return None
        return _validate_uploaded_image_file(file_obj)

    def validate_poster_url(self, value):
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    def validate_promo_video_url(self, value):
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    def validate_youtube_video_url(self, value):
        return validate_youtube_url(value)

    def validate(self, attrs):
        instance: Event | None = self.instance
        start = attrs.get('start_datetime', instance.start_datetime if instance else None)
        end = attrs.get('end_datetime', instance.end_datetime if instance else None)
        capacity = attrs.get('capacity', instance.capacity if instance else None)
        is_online = attrs.get('is_online', instance.is_online if instance else False)
        online_url = attrs.get('online_url', instance.online_url if instance else '')

        if start and end and end <= start:
            raise serializers.ValidationError(
                {'end_datetime': 'end_datetime must be after start_datetime.'}
            )

        start_changed = (
            instance is None
            or ('start_datetime' in attrs and attrs['start_datetime'] != instance.start_datetime)
        )
        if start_changed and start and start <= timezone.now():
            raise serializers.ValidationError(
                {'start_datetime': 'start_datetime must be in the future.'}
            )

        if is_online and not online_url:
            raise serializers.ValidationError(
                {'online_url': 'online_url is required for online events.'}
            )

        if instance is not None and capacity is not None:
            allocated = instance.ticket_types.aggregate(total=Sum('total_quantity'))['total'] or 0
            if capacity < allocated:
                raise serializers.ValidationError(
                    {
                        'capacity': (
                            f'Capacity cannot be less than total allocated ticket quantities ({allocated}).'
                        )
                    }
                )

        return attrs

    def create(self, validated_data):
        if validated_data.get('banner_image') and is_cloudinary_configured():
            file_obj = validated_data.pop('banner_image')
            validated_data['poster_url'] = upload_file_to_cloudinary(
                file_obj,
                folder='ticketbox/posters',
                resource_type='image',
            )
        if not validated_data.get('slug'):
            validated_data['slug'] = _generate_unique_slug(Event, validated_data['title'])
        validated_data['approval_status'] = Event.ApprovalStatus.PENDING
        validated_data['is_published'] = False
        return super().create(validated_data)

    def update(self, instance, validated_data):
        if validated_data.get('banner_image') and is_cloudinary_configured():
            file_obj = validated_data.pop('banner_image')
            validated_data['poster_url'] = upload_file_to_cloudinary(
                file_obj,
                folder='ticketbox/posters',
                resource_type='image',
            )
            instance.banner_image = None
        if 'slug' in validated_data and not validated_data['slug']:
            validated_data['slug'] = _generate_unique_slug(
                Event,
                validated_data.get('title', instance.title),
                instance_id=instance.pk,
            )
        return super().update(instance, validated_data)


class EventPosterSerializer(serializers.Serializer):
    """Validate uploaded event poster file type/size or fallback poster_url."""

    banner_image = serializers.FileField(required=False, allow_null=True)
    poster_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)

    def validate_banner_image(self, file_obj):
        if file_obj is None:
            return None
        return _validate_uploaded_image_file(file_obj)

    def validate_poster_url(self, value):
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    def validate(self, attrs):
        if not attrs.get('banner_image') and not attrs.get('poster_url'):
            raise serializers.ValidationError(
                {'detail': 'Provide an uploaded banner_image file or a poster_url.'}
            )
        return attrs


class EventPromoVideoSerializer(serializers.Serializer):
    """Validate uploaded short promo video file or fallback promo_video_url."""

    promo_video = serializers.FileField(required=False, allow_null=True)
    promo_video_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)

    def validate_promo_video(self, file_obj):
        if file_obj is None:
            return None
        return _validate_uploaded_video_file(file_obj)

    def validate_promo_video_url(self, value):
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    def validate(self, attrs):
        if not attrs.get('promo_video') and not attrs.get('promo_video_url'):
            raise serializers.ValidationError(
                {'detail': 'Provide an uploaded promo_video file or a promo_video_url.'}
            )
        return attrs


class AdminEventSerializer(OrganizerEventSerializer):
    """Admin moderation serializer exposing approval metadata."""

    organizer_name = serializers.CharField(source='organizer.organization_name', read_only=True)

    class Meta(OrganizerEventSerializer.Meta):
        fields = OrganizerEventSerializer.Meta.fields + ('organizer_name', 'approved_by', 'approved_at')


class AdminEventTicketTierInputSerializer(serializers.Serializer):
    """Validate nested ticket tier definitions submitted when Admin lists an event."""

    name = serializers.CharField(max_length=100)
    description = serializers.CharField(required=False, allow_blank=True, default='')
    price_paise = serializers.IntegerField(min_value=0)
    total_quantity = serializers.IntegerField(min_value=1)
    max_per_booking = serializers.IntegerField(min_value=1, default=10)

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Ticket category name cannot be blank.')
        return cleaned

    def validate(self, attrs):
        if attrs['max_per_booking'] > attrs['total_quantity']:
            raise serializers.ValidationError(
                {'max_per_booking': 'max_per_booking cannot exceed total_quantity.'}
            )
        return attrs


class AdminEventCreateSerializer(serializers.Serializer):
    """Validate and create an event on behalf of an approved organizer (optionally published immediately)."""

    organizer_id = serializers.IntegerField(required=False, allow_null=True)
    category = serializers.PrimaryKeyRelatedField(queryset=EventCategory.objects.all())
    title = serializers.CharField(max_length=255)
    slug = serializers.SlugField(max_length=280, required=False, allow_blank=True, default='')
    description = serializers.CharField()
    venue_name = serializers.CharField(max_length=255)
    address = serializers.CharField(required=False, allow_blank=True, default='')
    city = serializers.CharField(max_length=100)
    state = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')
    country = serializers.CharField(max_length=100, required=False, default='India')
    is_online = serializers.BooleanField(required=False, default=False)
    online_url = serializers.URLField(required=False, allow_blank=True, default='')
    venue_type = serializers.ChoiceField(
        choices=Event.VenueType.choices,
        required=False,
        default=Event.VenueType.GENERAL,
    )
    stage_label = serializers.CharField(max_length=80, required=False, allow_blank=True, default='STAGE')
    banner_image = serializers.FileField(required=False, allow_null=True)
    poster_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    promo_video_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    youtube_video_url = serializers.URLField(required=False, allow_blank=True, allow_null=True)
    start_datetime = serializers.DateTimeField()
    end_datetime = serializers.DateTimeField()
    capacity = serializers.IntegerField(min_value=1)
    publish_immediately = serializers.BooleanField(required=False, default=False)
    initial_status = serializers.CharField(required=False, allow_blank=True, default='')
    ticket_types = AdminEventTicketTierInputSerializer(many=True, required=False, default=list)

    def to_internal_value(self, data):
        mutable = data.copy() if hasattr(data, 'copy') else dict(data)
        raw_tiers = mutable.get('ticket_types')
        if isinstance(raw_tiers, str):
            raw_tiers = raw_tiers.strip()
            if raw_tiers:
                try:
                    mutable['ticket_types'] = json.loads(raw_tiers)
                except ValueError as exc:
                    raise serializers.ValidationError(
                        {'ticket_types': 'ticket_types must be valid JSON.'}
                    ) from exc
            else:
                mutable['ticket_types'] = []
        return super().to_internal_value(mutable)

    def validate_banner_image(self, file_obj):
        if file_obj is None:
            return None
        return _validate_uploaded_image_file(file_obj)

    def validate_banner_image(self, file_obj):
        if file_obj is None:
            return None
        return _validate_uploaded_image_file(file_obj)

    def validate_poster_url(self, value):
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    def validate_promo_video_url(self, value):
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    def validate_youtube_video_url(self, value):
        return validate_youtube_url(value)

    def validate_organizer_id(self, value):
        if value is None:
            return None
        organizer = OrganizerProfile.objects.filter(pk=value).first()
        if organizer is None:
            raise serializers.ValidationError('Selected organizer profile does not exist.')
        if organizer.verification_status != OrganizerProfile.VerificationStatus.VERIFIED:
            raise serializers.ValidationError(
                'Selected organizer must be approved/verified before listing events on their behalf.'
            )
        return organizer

    def validate(self, attrs):
        start = attrs['start_datetime']
        end = attrs['end_datetime']
        if end <= start:
            raise serializers.ValidationError({'end_datetime': 'end_datetime must be after start_datetime.'})
        if start <= timezone.now():
            raise serializers.ValidationError({'start_datetime': 'start_datetime must be in the future.'})
        if attrs.get('is_online') and not attrs.get('online_url'):
            raise serializers.ValidationError({'online_url': 'online_url is required for online events.'})

        tiers = attrs.get('ticket_types') or []
        seen_names = set()
        total_tier_qty = 0
        for tier in tiers:
            lowered = tier['name'].lower()
            if lowered in seen_names:
                raise serializers.ValidationError(
                    {'ticket_types': f'Duplicate ticket tier name: {tier["name"]}.'}
                )
            seen_names.add(lowered)
            total_tier_qty += tier['total_quantity']

        if total_tier_qty > attrs['capacity']:
            raise serializers.ValidationError(
                {
                    'ticket_types': (
                        f'Combined ticket quantities ({total_tier_qty}) exceed event capacity ({attrs["capacity"]}).'
                    )
                }
            )
        return attrs

    def create(self, validated_data):
        actor = self.context['actor']
        organizer = validated_data.pop('organizer_id', None)
        if organizer is None:
            organizer = get_or_create_organizer_profile(actor)
            if organizer.verification_status != OrganizerProfile.VerificationStatus.VERIFIED:
                organizer.verification_status = OrganizerProfile.VerificationStatus.VERIFIED
                organizer.verified_at = timezone.now()
                organizer.verified_by = actor
                organizer.save(
                    update_fields=['verification_status', 'verified_at', 'verified_by', 'updated_at']
                )

        tiers = validated_data.pop('ticket_types', [])
        publish_immediately = validated_data.pop('publish_immediately', False)
        initial_status = (validated_data.pop('initial_status', '') or '').strip().upper()
        should_publish = bool(publish_immediately or initial_status == 'PUBLISHED')
        slug = (validated_data.pop('slug', '') or '').strip()
        if not slug:
            slug = _generate_unique_slug(Event, validated_data['title'])

        now = timezone.now()
        approval_status = (
            Event.ApprovalStatus.PENDING
            if (initial_status == 'PENDING' and not should_publish)
            else Event.ApprovalStatus.APPROVED
        )

        with transaction.atomic():
            event = Event.objects.create(
                organizer=organizer,
                slug=slug,
                approval_status=approval_status,
                approved_by=actor if approval_status == Event.ApprovalStatus.APPROVED else None,
                approved_at=now if approval_status == Event.ApprovalStatus.APPROVED else None,
                is_published=should_publish,
                published_at=now if should_publish else None,
                **validated_data,
            )
            for tier in tiers:
                TicketType.objects.create(
                    event=event,
                    name=tier['name'],
                    description=tier.get('description', ''),
                    price_paise=tier['price_paise'],
                    total_quantity=tier['total_quantity'],
                    max_per_booking=tier['max_per_booking'],
                )
        return event


class EventRejectionSerializer(serializers.Serializer):
    """Validate optional/required rejection reason when rejecting an event."""

    rejection_reason = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_rejection_reason(self, value: str) -> str:
        return value.strip()


class EventReportCreateSerializer(serializers.Serializer):
    """Input payload for submitting an event report."""

    reason = serializers.ChoiceField(choices=EventReport.Reason.choices, default=EventReport.Reason.OTHER)
    details = serializers.CharField(required=False, allow_blank=True, default='', max_length=2000)

    def validate_details(self, value: str) -> str:
        return value.strip()


class EventReportSerializer(serializers.ModelSerializer):
    """Serializer for admin moderation and reporter confirmation of EventReport records."""

    event_title = serializers.CharField(source='event.title', read_only=True)
    event_slug = serializers.CharField(source='event.slug', read_only=True)
    event_is_published = serializers.BooleanField(source='event.is_published', read_only=True)
    reporter_email = serializers.EmailField(source='reported_by.email', read_only=True)

    class Meta:
        model = EventReport
        fields = (
            'id',
            'event',
            'event_title',
            'event_slug',
            'event_is_published',
            'reporter_email',
            'reason',
            'details',
            'status',
            'admin_notes',
            'reviewed_at',
            'created_at',
        )
