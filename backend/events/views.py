from django.db.models import Case, Count, Exists, F, IntegerField, Min, OuterRef, Q, Sum, When
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin, IsOrganizer, IsOrganizerOrAdmin
from accounts.services import get_or_create_organizer_profile
from bookings.models import PromoCode
from core.cloudinary_utils import (
    is_cloudinary_configured,
    save_video_locally,
    upload_file_to_cloudinary,
)
from events.models import (
    Event,
    EventCategory,
    EventGalleryImage,
    EventHype,
    EventReport,
    SavedEvent,
    Seat,
    SeatSection,
    TicketType,
)
from events.permissions import IsEventOwner
from events.serializers import (
    AdminEventCreateSerializer,
    AdminEventSerializer,
    EventCategorySerializer,
    EventGalleryImageCreateSerializer,
    EventGalleryImageSerializer,
    EventPosterSerializer,
    EventPromoVideoSerializer,
    EventRejectionSerializer,
    EventReportCreateSerializer,
    EventReportSerializer,
    OrganizerEventSerializer,
    PublicEventDetailSerializer,
    PublicEventListSerializer,
    PublicOfferSerializer,
    TicketTypeSerializer,
)


def _saved_event_ids_for_request(request) -> set[int]:
    user = getattr(request, 'user', None)
    if user is not None and user.is_authenticated:
        return set(SavedEvent.objects.filter(user=user).values_list('event_id', flat=True))
    return set()


def _hyped_event_ids_for_request(request) -> set[int]:
    user = getattr(request, 'user', None)
    if user is not None and user.is_authenticated:
        return set(EventHype.objects.filter(user=user).values_list('event_id', flat=True))
    return set()


def _hype_counts_for_event_ids(event_ids: list[int]) -> dict[int, int]:
    if not event_ids:
        return {}
    rows = (
        EventHype.objects.filter(event_id__in=event_ids)
        .values('event_id')
        .annotate(total=Count('id'))
    )
    return {row['event_id']: row['total'] for row in rows}


def _published_events_queryset():
    return (
        Event.objects.select_related('category', 'organizer')
        .filter(
            approval_status=Event.ApprovalStatus.APPROVED,
            is_published=True,
        )
        .exclude(status=Event.Status.CANCELLED)
        .annotate(
            starting_price_paise=Min(
                'ticket_types__price_paise',
                filter=Q(ticket_types__is_active=True),
            ),
            available_tickets_count=Sum(
                F('ticket_types__total_quantity')
                - F('ticket_types__reserved_quantity')
                - F('ticket_types__sold_quantity'),
                filter=Q(ticket_types__is_active=True),
            ),
            has_configured_seats=Exists(SeatSection.objects.filter(event_id=OuterRef('pk')))
            | Exists(Seat.objects.filter(event_id=OuterRef('pk'))),
        )
    )


class EventCategoryListView(APIView):
    """Public endpoint listing active event categories."""

    permission_classes = [AllowAny]

    def get(self, request):
        categories = EventCategory.objects.filter(is_active=True).order_by('name')
        return Response(EventCategorySerializer(categories, many=True).data, status=status.HTTP_200_OK)


class PublicEventListView(APIView):
    """Public endpoint for listing, searching, and filtering published events."""

    permission_classes = [AllowAny]

    def get(self, request):
        qs = _published_events_queryset()

        search = request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(venue_name__icontains=search)
                | Q(city__icontains=search)
                | Q(organizer__organization_name__icontains=search)
            )

        category = request.query_params.get('category', '').strip()
        if category:
            if category.isdigit():
                qs = qs.filter(category_id=int(category))
            else:
                qs = qs.filter(category__slug=category)

        city = request.query_params.get('city', '').strip()
        if city:
            qs = qs.filter(city__iexact=city)

        date_str = request.query_params.get('date', '').strip()
        if date_str:
            target_date = parse_date(date_str)
            if target_date is None:
                raise ValidationError({'date': 'Use YYYY-MM-DD format.'})
            qs = qs.filter(
                start_datetime__date__lte=target_date,
                end_datetime__date__gte=target_date,
            )

        date_from_str = request.query_params.get('date_from', '').strip()
        if date_from_str:
            date_from = parse_date(date_from_str)
            if date_from is None:
                raise ValidationError({'date_from': 'Use YYYY-MM-DD format.'})
            qs = qs.filter(start_datetime__date__gte=date_from)

        date_to_str = request.query_params.get('date_to', '').strip()
        if date_to_str:
            date_to = parse_date(date_to_str)
            if date_to is None:
                raise ValidationError({'date_to': 'Use YYYY-MM-DD format.'})
            qs = qs.filter(start_datetime__date__lte=date_to)

        max_price_str = request.query_params.get('max_price_paise', '').strip()
        if max_price_str:
            try:
                max_price = int(max_price_str)
                if max_price < 0:
                    raise ValueError('negative')
            except ValueError as exc:
                raise ValidationError({'max_price_paise': 'Must be a non-negative integer.'}) from exc
            qs = qs.filter(starting_price_paise__lte=max_price)

        is_free_str = request.query_params.get('is_free', '').strip().lower()
        if is_free_str in ('1', 'true', 'yes'):
            qs = qs.filter(starting_price_paise=0)

        sort_by = request.query_params.get('sort', '').strip()
        if sort_by == 'price_asc':
            qs = qs.order_by(F('starting_price_paise').asc(nulls_last=True), 'start_datetime')
        elif sort_by == 'price_desc':
            qs = qs.order_by(F('starting_price_paise').desc(nulls_last=True), 'start_datetime')
        elif sort_by == 'upcoming' or sort_by == '':
            qs = qs.order_by('start_datetime', 'id')
        else:
            raise ValidationError({'sort': 'Use upcoming, price_asc, or price_desc.'})

        events = list(qs)
        event_ids = [ev.id for ev in events]
        saved_ids = _saved_event_ids_for_request(request)
        hyped_ids = _hyped_event_ids_for_request(request)
        hype_counts = _hype_counts_for_event_ids(event_ids)
        serializer = PublicEventListSerializer(
            events,
            many=True,
            context={
                'request': request,
                'saved_event_ids': saved_ids,
                'hyped_event_ids': hyped_ids,
                'hype_counts_by_event': hype_counts,
            },
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class PublicEventDetailView(APIView):
    """Public endpoint returning details for a single approved & published event by ID or slug."""

    permission_classes = [AllowAny]

    def get(self, request, event_id: int | None = None, event_slug: str | None = None):
        lookup = {'pk': event_id} if event_id is not None else {'slug': event_slug}
        event = get_object_or_404(
            _published_events_queryset().prefetch_related('ticket_types', 'gallery_images'),
            **lookup,
        )
        similar_qs = (
            _published_events_queryset()
            .filter(Q(category=event.category) | Q(city__iexact=event.city))
            .exclude(pk=event.pk)
            .annotate(
                match_priority=Case(
                    When(category=event.category, then=0),
                    default=1,
                    output_field=IntegerField(),
                )
            )
            .order_by('match_priority', 'start_datetime', 'id')[:4]
        )
        similar_list = list(similar_qs)
        event_ids = [event.id, *(ev.id for ev in similar_list)]
        saved_ids = _saved_event_ids_for_request(request)
        hyped_ids = _hyped_event_ids_for_request(request)
        hype_counts = _hype_counts_for_event_ids(event_ids)
        ctx = {
            'request': request,
            'saved_event_ids': saved_ids,
            'hyped_event_ids': hyped_ids,
            'hype_counts_by_event': hype_counts,
        }
        data = PublicEventDetailSerializer(event, context=ctx).data
        data['similar_events'] = PublicEventListSerializer(similar_list, many=True, context=ctx).data
        return Response(data, status=status.HTTP_200_OK)


class PublicOffersListView(APIView):
    """Public endpoint listing active, unexpired promo offers for discovery and checkout."""

    permission_classes = [AllowAny]

    def get(self, request):
        now = timezone.now()
        qs = (
            PromoCode.objects.filter(is_active=True)
            .select_related('event', 'organizer')
            .filter(Q(valid_until__isnull=True) | Q(valid_until__gt=now))
            .filter(Q(max_uses__isnull=True) | Q(used_count__lt=F('max_uses')))
            .filter(
                Q(event__isnull=True)
                | Q(
                    event__approval_status=Event.ApprovalStatus.APPROVED,
                    event__is_published=True,
                )
            )
            .order_by('-created_at')
        )

        event_id_raw = request.query_params.get('event_id', '').strip()
        if event_id_raw:
            if not event_id_raw.isdigit():
                raise ValidationError({'event_id': 'Use a numeric event_id.'})
            event = get_object_or_404(
                Event.objects.select_related('organizer'),
                pk=int(event_id_raw),
                approval_status=Event.ApprovalStatus.APPROVED,
                is_published=True,
            )
            qs = qs.filter(
                Q(event_id=event.id)
                | Q(event__isnull=True, organizer_id=event.organizer_id)
            )

        return Response(PublicOfferSerializer(qs[:12], many=True).data, status=status.HTTP_200_OK)


class SavedEventToggleView(APIView):
    """Authenticated endpoint toggling a published event in the customer's wishlist."""

    permission_classes = [IsAuthenticated]

    def post(self, request, event_id: int):
        event = get_object_or_404(_published_events_queryset(), pk=event_id)
        saved_obj, created = SavedEvent.objects.get_or_create(user=request.user, event=event)
        if not created:
            saved_obj.delete()
            return Response({'saved': False, 'event_id': event.id}, status=status.HTTP_200_OK)
        return Response({'saved': True, 'event_id': event.id}, status=status.HTTP_201_CREATED)


class EventHypeToggleView(APIView):
    """Authenticated endpoint toggling 'Join the Hype' social proof for a published event."""

    permission_classes = [IsAuthenticated]

    def post(self, request, event_id: int):
        event = get_object_or_404(_published_events_queryset(), pk=event_id)
        hype_obj, created = EventHype.objects.get_or_create(user=request.user, event=event)
        if not created:
            hype_obj.delete()
            is_hyped = False
            resp_status = status.HTTP_200_OK
        else:
            is_hyped = True
            resp_status = status.HTTP_201_CREATED
        hype_count = int(event.base_hype_count or 0) + EventHype.objects.filter(event=event).count()
        return Response(
            {'event_id': event.id, 'is_hyped': is_hyped, 'hype_count': hype_count},
            status=resp_status,
        )


class SavedEventListView(APIView):
    """Authenticated endpoint listing the current user's saved published events."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        saved_qs = (
            _published_events_queryset()
            .filter(saved_by__user=request.user)
            .order_by('-saved_by__created_at', 'start_datetime')
        )
        saved_events = list(saved_qs)
        event_ids = [ev.id for ev in saved_events]
        saved_ids = set(event_ids)
        hyped_ids = _hyped_event_ids_for_request(request)
        hype_counts = _hype_counts_for_event_ids(event_ids)
        serializer = PublicEventListSerializer(
            saved_events,
            many=True,
            context={
                'request': request,
                'saved_event_ids': saved_ids,
                'hyped_event_ids': hyped_ids,
                'hype_counts_by_event': hype_counts,
            },
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class OrganizerEventListCreateView(APIView):
    """Organizer (or Admin preview) endpoint to list and create events."""

    permission_classes = [IsOrganizerOrAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        organizer = get_or_create_organizer_profile(request.user)
        events = (
            Event.objects.filter(organizer=organizer)
            .select_related('category')
            .prefetch_related('ticket_types', 'gallery_images')
        )
        return Response(OrganizerEventSerializer(events, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        if (request.user.role == 'ADMIN' or request.user.is_superuser) and (
            'organizer_id' in request.data or 'publish_immediately' in request.data
        ):
            serializer = AdminEventCreateSerializer(data=request.data, context={'actor': request.user})
            serializer.is_valid(raise_exception=True)
            event = serializer.save()
            return Response(AdminEventSerializer(event).data, status=status.HTTP_201_CREATED)
        organizer = get_or_create_organizer_profile(request.user)
        serializer = OrganizerEventSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = serializer.save(organizer=organizer)
        return Response(OrganizerEventSerializer(event).data, status=status.HTTP_201_CREATED)


class OrganizerEventDetailView(APIView):
    """Organizer-only endpoint to view, edit, or delete an owned event."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_owned_event(self, request, event_id: int) -> Event:
        event = get_object_or_404(
            Event.objects.select_related('organizer', 'category').prefetch_related(
                'ticket_types', 'gallery_images'
            ),
            pk=event_id,
        )
        self.check_object_permissions(request, event)
        return event

    def get(self, request, event_id: int):
        event = self._get_owned_event(request, event_id)
        return Response(OrganizerEventSerializer(event).data, status=status.HTTP_200_OK)

    def patch(self, request, event_id: int):
        event = self._get_owned_event(request, event_id)
        serializer = OrganizerEventSerializer(event, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    def put(self, request, event_id: int):
        event = self._get_owned_event(request, event_id)
        serializer = OrganizerEventSerializer(event, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, event_id: int):
        event = self._get_owned_event(request, event_id)
        has_allocations = (
            event.bookings.exists()
            or event.tickets.exists()
            or event.ticket_types.filter(Q(reserved_quantity__gt=0) | Q(sold_quantity__gt=0)).exists()
        )
        if has_allocations:
            return Response(
                {'detail': 'Cannot delete an event with existing bookings or allocated tickets.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        event.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizerEventResubmitView(APIView):
    """Allow an organizer to resubmit a rejected event for admin approval."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]

    def post(self, request, event_id: int):
        event = get_object_or_404(
            Event.objects.select_related('organizer', 'category').prefetch_related(
                'ticket_types', 'gallery_images'
            ),
            pk=event_id,
        )
        self.check_object_permissions(request, event)
        if event.approval_status == Event.ApprovalStatus.APPROVED:
            return Response(
                {'detail': 'This event is already approved.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        event.approval_status = Event.ApprovalStatus.PENDING
        event.rejection_reason = ''
        event.is_published = False
        event.published_at = None
        event.save(
            update_fields=[
                'approval_status',
                'rejection_reason',
                'is_published',
                'published_at',
                'updated_at',
            ]
        )
        return Response(OrganizerEventSerializer(event).data, status=status.HTTP_200_OK)


class OrganizerEventPosterView(APIView):
    """Organizer-only endpoint to upload or replace an event poster image or URL."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, event_id: int):
        event = get_object_or_404(Event.objects.select_related('organizer'), pk=event_id)
        self.check_object_permissions(request, event)
        serializer = EventPosterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated_fields = ['updated_at']
        if serializer.validated_data.get('banner_image') is not None:
            banner_file = serializer.validated_data['banner_image']
            if is_cloudinary_configured():
                try:
                    cdn_url = upload_file_to_cloudinary(
                        banner_file,
                        folder='ticketbox/posters',
                        resource_type='image',
                    )
                except Exception as exc:
                    raise ValidationError({'detail': f'Cloudinary poster upload failed: {exc}'}) from exc
                event.poster_url = cdn_url
                event.banner_image = None
                updated_fields.extend(['poster_url', 'banner_image'])
            else:
                event.banner_image = banner_file
                updated_fields.append('banner_image')
        if 'poster_url' in serializer.validated_data and not (
            serializer.validated_data.get('banner_image') is not None and is_cloudinary_configured()
        ):
            event.poster_url = serializer.validated_data['poster_url']
            updated_fields.append('poster_url')
        event.save(update_fields=list(dict.fromkeys(updated_fields)))
        return Response(OrganizerEventSerializer(event).data, status=status.HTTP_200_OK)


class OrganizerEventPromoVideoView(APIView):
    """Organizer-only endpoint to upload a short promo video (.mp4/.webm/.mov) or save a URL."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, event_id: int):
        event = get_object_or_404(Event.objects.select_related('organizer'), pk=event_id)
        self.check_object_permissions(request, event)
        serializer = EventPromoVideoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        video_file = serializer.validated_data.get('promo_video')
        if video_file is not None:
            if is_cloudinary_configured():
                try:
                    event.promo_video_url = upload_file_to_cloudinary(
                        video_file,
                        folder='ticketbox/videos',
                        resource_type='video',
                    )
                except Exception as exc:
                    raise ValidationError({'detail': f'Cloudinary video upload failed: {exc}'}) from exc
            else:
                local_path = save_video_locally(video_file)
                event.promo_video_url = (
                    local_path if local_path.startswith('http') else f'/{local_path.lstrip("/")}'
                )
        elif 'promo_video_url' in serializer.validated_data:
            event.promo_video_url = serializer.validated_data['promo_video_url']

        event.save(update_fields=['promo_video_url', 'updated_at'])
        return Response(OrganizerEventSerializer(event).data, status=status.HTTP_200_OK)


class OrganizerEventGalleryListCreateView(APIView):
    """Organizer-only endpoint to list or add extra gallery photos (file upload or image URL)."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_owned_event(self, request, event_id: int) -> Event:
        event = get_object_or_404(Event.objects.select_related('organizer'), pk=event_id)
        self.check_object_permissions(request, event)
        return event

    def get(self, request, event_id: int):
        event = self._get_owned_event(request, event_id)
        return Response(
            EventGalleryImageSerializer(event.gallery_images.all(), many=True).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request, event_id: int):
        event = self._get_owned_event(request, event_id)
        serializer = EventGalleryImageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        image_file = data.get('image')
        image_url = data.get('image_url')
        if image_file is not None and is_cloudinary_configured():
            try:
                image_url = upload_file_to_cloudinary(
                    image_file,
                    folder='ticketbox/gallery',
                    resource_type='image',
                )
            except Exception as exc:
                raise ValidationError({'detail': f'Cloudinary gallery upload failed: {exc}'}) from exc
            image_file = None
        photo = EventGalleryImage.objects.create(
            event=event,
            image=image_file,
            image_url=image_url,
            caption=(data.get('caption') or '').strip(),
            sort_order=data.get('sort_order', 0),
        )
        return Response(EventGalleryImageSerializer(photo).data, status=status.HTTP_201_CREATED)


class OrganizerEventGalleryDetailView(APIView):
    """Organizer-only endpoint to remove an extra gallery photo from an owned event."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]

    def delete(self, request, event_id: int, image_id: int):
        photo = get_object_or_404(
            EventGalleryImage.objects.select_related('event__organizer'),
            pk=image_id,
            event_id=event_id,
        )
        self.check_object_permissions(request, photo.event)
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizerTicketTypeCreateView(APIView):
    """Organizer-only endpoint to add a ticket category to an owned event."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]

    def post(self, request, event_id: int):
        event = get_object_or_404(Event.objects.select_related('organizer'), pk=event_id)
        self.check_object_permissions(request, event)
        serializer = TicketTypeSerializer(data=request.data, context={'event': event})
        serializer.is_valid(raise_exception=True)
        ticket_type = serializer.save(event=event)
        return Response(TicketTypeSerializer(ticket_type).data, status=status.HTTP_201_CREATED)


class OrganizerTicketTypeDetailView(APIView):
    """Organizer-only endpoint to update or delete a ticket category on an owned event."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]

    def _get_ticket_type(self, request, event_id: int, ticket_type_id: int) -> TicketType:
        ticket_type = get_object_or_404(
            TicketType.objects.select_related('event__organizer'),
            pk=ticket_type_id,
            event_id=event_id,
        )
        self.check_object_permissions(request, ticket_type)
        return ticket_type

    def patch(self, request, event_id: int, ticket_type_id: int):
        ticket_type = self._get_ticket_type(request, event_id, ticket_type_id)
        serializer = TicketTypeSerializer(
            ticket_type,
            data=request.data,
            partial=True,
            context={'event': ticket_type.event},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, event_id: int, ticket_type_id: int):
        ticket_type = self._get_ticket_type(request, event_id, ticket_type_id)
        if (
            ticket_type.booking_items.exists()
            or ticket_type.tickets.exists()
            or ticket_type.reserved_quantity > 0
            or ticket_type.sold_quantity > 0
        ):
            return Response(
                {'detail': 'Cannot delete a ticket category with existing bookings or allocations.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ticket_type.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminCategoryListCreateView(APIView):
    """Admin-only endpoint to list all categories or create a new event category."""

    permission_classes = [IsAdmin]

    def get(self, request):
        categories = EventCategory.objects.all().order_by('name')
        return Response(EventCategorySerializer(categories, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = EventCategorySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = serializer.save()
        return Response(EventCategorySerializer(category).data, status=status.HTTP_201_CREATED)


class AdminCategoryDetailView(APIView):
    """Admin-only endpoint to update or delete an unused event category."""

    permission_classes = [IsAdmin]

    def patch(self, request, category_id: int):
        category = get_object_or_404(EventCategory, pk=category_id)
        serializer = EventCategorySerializer(category, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, category_id: int):
        category = get_object_or_404(EventCategory, pk=category_id)
        if category.events.exists():
            return Response(
                {'detail': 'Cannot delete a category that is assigned to existing events.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        category.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminEventListCreateView(APIView):
    """Admin-only endpoint listing all events and creating events on behalf of approved organizers."""

    permission_classes = [IsAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        qs = Event.objects.select_related('organizer', 'category').prefetch_related(
            'ticket_types', 'gallery_images'
        )
        approval_status = request.query_params.get('approval_status', '').strip()
        if approval_status:
            qs = qs.filter(approval_status=approval_status)
        is_published = request.query_params.get('is_published', '').strip().lower()
        if is_published in ('true', '1'):
            qs = qs.filter(is_published=True)
        elif is_published in ('false', '0'):
            qs = qs.filter(is_published=False)
        return Response(AdminEventSerializer(qs, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = AdminEventCreateSerializer(data=request.data, context={'actor': request.user})
        serializer.is_valid(raise_exception=True)
        event = serializer.save()
        return Response(AdminEventSerializer(event).data, status=status.HTTP_201_CREATED)


AdminEventListView = AdminEventListCreateView


class AdminEventApproveView(APIView):
    """Admin-only endpoint to approve an event."""

    permission_classes = [IsAdmin]

    def post(self, request, event_id: int):
        event = get_object_or_404(Event, pk=event_id)
        event.approval_status = Event.ApprovalStatus.APPROVED
        event.approved_by = request.user
        event.approved_at = timezone.now()
        event.rejection_reason = ''
        event.save(
            update_fields=[
                'approval_status',
                'approved_by',
                'approved_at',
                'rejection_reason',
                'updated_at',
            ]
        )
        return Response(AdminEventSerializer(event).data, status=status.HTTP_200_OK)


class AdminEventRejectView(APIView):
    """Admin-only endpoint to reject an event and ensure it is unpublished."""

    permission_classes = [IsAdmin]

    def post(self, request, event_id: int):
        event = get_object_or_404(Event, pk=event_id)
        serializer = EventRejectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event.approval_status = Event.ApprovalStatus.REJECTED
        event.is_published = False
        event.published_at = None
        event.rejection_reason = serializer.validated_data['rejection_reason']
        event.save(
            update_fields=[
                'approval_status',
                'is_published',
                'published_at',
                'rejection_reason',
                'updated_at',
            ]
        )
        return Response(AdminEventSerializer(event).data, status=status.HTTP_200_OK)


class AdminEventPublishView(APIView):
    """Admin-only endpoint to publish an already-approved event."""

    permission_classes = [IsAdmin]

    def post(self, request, event_id: int):
        event = get_object_or_404(Event, pk=event_id)
        if event.approval_status != Event.ApprovalStatus.APPROVED:
            return Response(
                {'detail': 'Only approved events can be published.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        event.is_published = True
        event.published_at = timezone.now()
        event.save(update_fields=['is_published', 'published_at', 'updated_at'])
        return Response(AdminEventSerializer(event).data, status=status.HTTP_200_OK)


class AdminEventUnpublishView(APIView):
    """Admin-only endpoint to unpublish an event."""

    permission_classes = [IsAdmin]

    def post(self, request, event_id: int):
        event = get_object_or_404(Event, pk=event_id)
        event.is_published = False
        event.published_at = None
        event.save(update_fields=['is_published', 'published_at', 'updated_at'])
        return Response(AdminEventSerializer(event).data, status=status.HTTP_200_OK)


class EventReportCreateView(APIView):
    """Authenticated endpoint for reporting a published event for moderation."""

    permission_classes = [IsAuthenticated]

    def post(self, request, event_id: int):
        event = get_object_or_404(_published_events_queryset(), pk=event_id)
        serializer = EventReportCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report = EventReport.objects.create(
            event=event,
            reported_by=request.user,
            reason=serializer.validated_data['reason'],
            details=serializer.validated_data.get('details', ''),
        )
        return Response(EventReportSerializer(report).data, status=status.HTTP_201_CREATED)


class AdminEventReportListView(APIView):
    """Admin-only queue of reported events for content moderation."""

    permission_classes = [IsAdmin]

    def get(self, request):
        qs = EventReport.objects.select_related('event', 'reported_by', 'reviewed_by').order_by(
            '-created_at'
        )
        status_filter = request.query_params.get('status', '').strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        return Response(EventReportSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class AdminEventReportResolveView(APIView):
    """Admin-only endpoint to resolve a report and optionally unpublish the event."""

    permission_classes = [IsAdmin]

    def post(self, request, report_id: int):
        report = get_object_or_404(
            EventReport.objects.select_related('event', 'reported_by'),
            pk=report_id,
        )
        unpublish = bool(request.data.get('unpublish', False))
        admin_notes = str(request.data.get('admin_notes', '')).strip()
        now = timezone.now()

        if unpublish and report.event.is_published:
            report.event.is_published = False
            report.event.published_at = None
            report.event.save(update_fields=['is_published', 'published_at', 'updated_at'])

        report.status = EventReport.Status.RESOLVED
        report.reviewed_by = request.user
        report.reviewed_at = now
        if admin_notes:
            report.admin_notes = admin_notes
        report.save(update_fields=['status', 'reviewed_by', 'reviewed_at', 'admin_notes', 'updated_at'])
        return Response(EventReportSerializer(report).data, status=status.HTTP_200_OK)


class AdminEventReportDismissView(APIView):
    """Admin-only endpoint to dismiss an unactionable event report."""

    permission_classes = [IsAdmin]

    def post(self, request, report_id: int):
        report = get_object_or_404(
            EventReport.objects.select_related('event', 'reported_by'),
            pk=report_id,
        )
        admin_notes = str(request.data.get('admin_notes', '')).strip()
        report.status = EventReport.Status.DISMISSED
        report.reviewed_by = request.user
        report.reviewed_at = timezone.now()
        if admin_notes:
            report.admin_notes = admin_notes
        report.save(update_fields=['status', 'reviewed_by', 'reviewed_at', 'admin_notes', 'updated_at'])
        return Response(EventReportSerializer(report).data, status=status.HTTP_200_OK)
