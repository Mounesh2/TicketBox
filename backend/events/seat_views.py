from collections import defaultdict

from django.db import transaction
from django.db.models import Q, Sum
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsOrganizerOrAdmin
from bookings.models import BookingSeat
from events.models import Event, Seat, SeatSection, TicketType
from events.permissions import IsEventOwner
from events.realtime import broadcast_seat_updates


class SeatSectionInputSerializer(serializers.Serializer):
    """Input specification for configuring one venue seating section and its seats."""

    name = serializers.CharField(max_length=100)
    category_name = serializers.CharField(max_length=100)
    price_paise = serializers.IntegerField(min_value=0)
    max_per_booking = serializers.IntegerField(min_value=1, default=10)
    rows = serializers.ListField(
        child=serializers.CharField(max_length=10),
        allow_empty=False,
    )
    seats_per_row = serializers.IntegerField(min_value=1, max_value=100)


class SeatingConfigSerializer(serializers.Serializer):
    """Input serializer for generating an event's full seated venue layout."""

    venue_type = serializers.ChoiceField(
        choices=Event.VenueType.choices,
        default=Event.VenueType.AUDITORIUM,
    )
    stage_label = serializers.CharField(
        max_length=80,
        required=False,
        allow_blank=True,
        default='STAGE',
    )
    sections = SeatSectionInputSerializer(many=True, allow_empty=False)


class SeatStatusUpdateSerializer(serializers.Serializer):
    """Input serializer for toggling an unallocated seat available or unavailable."""

    status = serializers.ChoiceField(
        choices=[
            (Seat.Status.AVAILABLE, 'Available'),
            (Seat.Status.UNAVAILABLE, 'Unavailable'),
        ]
    )


def build_seat_map_payload(event: Event) -> dict:
    """Serialize an event's sections, rows, seats, and live counts for API consumers."""
    sections = list(
        event.seat_sections.select_related('ticket_type').order_by('display_order', 'id')
    )
    seats = list(
        event.seats.select_related('section', 'ticket_type').order_by(
            'section__display_order', 'row_label', 'seat_number'
        )
    )

    seats_by_sec_row: dict[int, dict[str, list[dict]]] = defaultdict(lambda: defaultdict(list))
    counts = {
        Seat.Status.AVAILABLE: 0,
        Seat.Status.RESERVED: 0,
        Seat.Status.BOOKED: 0,
        Seat.Status.UNAVAILABLE: 0,
        'total': len(seats),
    }

    for seat in seats:
        if seat.status in counts:
            counts[seat.status] += 1
        seats_by_sec_row[seat.section_id][seat.row_label].append(
            {
                'id': seat.id,
                'seat_label': seat.seat_label,
                'row_label': seat.row_label,
                'seat_number': seat.seat_number,
                'status': seat.status,
                'ticket_type': seat.ticket_type_id,
                'ticket_type_name': seat.ticket_type.name,
                'price_paise': seat.ticket_type.price_paise,
                'currency': seat.ticket_type.currency,
            }
        )

    serialized_sections = []
    for sec in sections:
        row_map = seats_by_sec_row.get(sec.id, {})
        rows_list = [
            {'row_label': row_label, 'seats': row_seats}
            for row_label, row_seats in row_map.items()
        ]
        serialized_sections.append(
            {
                'id': sec.id,
                'name': sec.name,
                'display_order': sec.display_order,
                'ticket_type': sec.ticket_type_id,
                'ticket_type_name': sec.ticket_type.name,
                'price_paise': sec.ticket_type.price_paise,
                'currency': sec.ticket_type.currency,
                'max_per_booking': sec.ticket_type.max_per_booking,
                'rows': rows_list,
            }
        )

    return {
        'event_id': event.id,
        'event_title': event.title,
        'venue_type': event.venue_type,
        'has_seat_map': bool(event.has_seat_map or serialized_sections),
        'stage_label': event.stage_label or 'STAGE',
        'counts': counts,
        'sections': serialized_sections,
    }


class OrganizerEventSeatingView(APIView):
    """Organizer-only endpoint to inspect and configure a seated venue layout."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]

    def _get_owned_event(self, request, event_id: int) -> Event:
        event = get_object_or_404(Event.objects.select_related('organizer'), pk=event_id)
        self.check_object_permissions(request, event)
        return event

    def get(self, request, event_id: int):
        event = self._get_owned_event(request, event_id)
        return Response(build_seat_map_payload(event), status=status.HTTP_200_OK)

    def post(self, request, event_id: int):
        event = self._get_owned_event(request, event_id)
        serializer = SeatingConfigSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if (
            event.booking_seats.exists()
            or event.bookings.filter(status__in=['PENDING', 'CONFIRMED']).exists()
            or event.ticket_types.filter(Q(reserved_quantity__gt=0) | Q(sold_quantity__gt=0)).exists()
        ):
            raise ValidationError(
                {'detail': 'Cannot reconfigure seating once bookings or seat holds exist.'}
            )

        sections_input = data['sections']
        seen_section_names = set()
        seen_seat_labels = set()
        seen_row_nums = set()
        qty_by_category: dict[str, int] = defaultdict(int)
        category_meta: dict[str, dict] = {}
        total_seats = 0

        normalized_sections = []
        for idx, sec in enumerate(sections_input, start=1):
            sec_name = sec['name'].strip()
            cat_name = sec['category_name'].strip()
            if not sec_name or not cat_name:
                raise ValidationError({'sections': 'Section and category names cannot be blank.'})
            if sec_name.lower() in seen_section_names:
                raise ValidationError({'sections': f'Duplicate section name: {sec_name}.'})
            seen_section_names.add(sec_name.lower())

            rows_cleaned = [r.strip().upper() for r in sec['rows'] if r.strip()]
            if not rows_cleaned:
                raise ValidationError({'sections': f'Section {sec_name} must define at least one row.'})
            if len(set(rows_cleaned)) != len(rows_cleaned):
                raise ValidationError({'sections': f'Duplicate row labels inside section {sec_name}.'})

            seats_per_row = sec['seats_per_row']
            for row_label in rows_cleaned:
                for num in range(1, seats_per_row + 1):
                    label = f'{row_label}{num}'
                    if label in seen_seat_labels or (row_label, num) in seen_row_nums:
                        raise ValidationError(
                            {'sections': f'Duplicate seat coordinate {label} across sections.'}
                        )
                    seen_seat_labels.add(label)
                    seen_row_nums.add((row_label, num))

            sec_seat_count = len(rows_cleaned) * seats_per_row
            total_seats += sec_seat_count
            qty_by_category[cat_name] += sec_seat_count
            if cat_name in category_meta:
                if category_meta[cat_name]['price_paise'] != sec['price_paise']:
                    raise ValidationError(
                        {'sections': f'Conflicting prices supplied for category {cat_name}.'}
                    )
            else:
                category_meta[cat_name] = {
                    'price_paise': sec['price_paise'],
                    'max_per_booking': sec['max_per_booking'],
                }

            normalized_sections.append(
                {
                    'name': sec_name,
                    'category_name': cat_name,
                    'display_order': idx,
                    'rows': rows_cleaned,
                    'seats_per_row': seats_per_row,
                }
            )

        if total_seats > event.capacity:
            raise ValidationError(
                {
                    'sections': (
                        f'Total configured seats ({total_seats}) exceed event capacity ({event.capacity}).'
                    )
                }
            )

        with transaction.atomic():
            event.seats.all().delete()
            event.seat_sections.all().delete()

            # Preserve unused ticket types only if not in new layout? Replace unused tiers cleanly.
            TicketType.objects.filter(
                event=event,
                reserved_quantity=0,
                sold_quantity=0,
                booking_items__isnull=True,
                tickets__isnull=True,
            ).delete()

            ticket_types_by_name = {}
            for cat_name, qty in qty_by_category.items():
                meta = category_meta[cat_name]
                tt = TicketType.objects.filter(event=event, name__iexact=cat_name).first()
                if tt is not None:
                    tt.price_paise = meta['price_paise']
                    tt.total_quantity = qty
                    tt.max_per_booking = min(meta['max_per_booking'], qty)
                    tt.is_active = True
                    tt.save()
                else:
                    tt = TicketType.objects.create(
                        event=event,
                        name=cat_name,
                        price_paise=meta['price_paise'],
                        total_quantity=qty,
                        max_per_booking=min(meta['max_per_booking'], qty),
                        is_active=True,
                    )
                ticket_types_by_name[cat_name] = tt

            TicketType.objects.filter(event=event).exclude(
                id__in=[t.id for t in ticket_types_by_name.values()]
            ).update(is_active=False)

            seats_to_create = []
            for sec_spec in normalized_sections:
                tt = ticket_types_by_name[sec_spec['category_name']]
                section = SeatSection.objects.create(
                    event=event,
                    ticket_type=tt,
                    name=sec_spec['name'],
                    display_order=sec_spec['display_order'],
                )
                for row_label in sec_spec['rows']:
                    for num in range(1, sec_spec['seats_per_row'] + 1):
                        seats_to_create.append(
                            Seat(
                                event=event,
                                section=section,
                                ticket_type=tt,
                                row_label=row_label,
                                seat_number=num,
                                seat_label=f'{row_label}{num}',
                                status=Seat.Status.AVAILABLE,
                            )
                        )
            Seat.objects.bulk_create(seats_to_create)

            event.venue_type = data['venue_type']
            event.stage_label = (data.get('stage_label') or 'STAGE').strip() or 'STAGE'
            event.has_seat_map = True
            event.save(update_fields=['venue_type', 'stage_label', 'has_seat_map', 'updated_at'])

        return Response(build_seat_map_payload(event), status=status.HTTP_200_OK)


class OrganizerSeatStatusUpdateView(APIView):
    """Organizer-only endpoint to mark an unallocated seat available or unavailable."""

    permission_classes = [IsOrganizerOrAdmin, IsEventOwner]

    def patch(self, request, event_id: int, seat_id: int):
        event = get_object_or_404(Event.objects.select_related('organizer'), pk=event_id)
        self.check_object_permissions(request, event)

        serializer = SeatStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_status = serializer.validated_data['status']

        with transaction.atomic():
            seat = get_object_or_404(
                Seat.objects.select_for_update().select_related('ticket_type', 'section'),
                pk=seat_id,
                event=event,
            )
            if seat.status in (Seat.Status.RESERVED, Seat.Status.BOOKED) or BookingSeat.objects.filter(
                seat=seat, is_active=True
            ).exists():
                raise ValidationError(
                    {'detail': 'Cannot modify a seat that is currently reserved or booked.'}
                )

            if seat.status != next_status:
                tt = TicketType.objects.select_for_update().get(pk=seat.ticket_type_id)
                if next_status == Seat.Status.UNAVAILABLE:
                    allocated = tt.reserved_quantity + tt.sold_quantity
                    if tt.total_quantity - 1 < max(1, allocated):
                        if tt.total_quantity - 1 < allocated:
                            raise ValidationError(
                                {'detail': 'Cannot reduce category inventory below allocated tickets.'}
                            )
                        raise ValidationError(
                            {'detail': 'At least one bookable seat must remain active in this category.'}
                        )
                    tt.total_quantity -= 1
                    tt.save(update_fields=['total_quantity', 'updated_at'])
                else:
                    total_all = event.ticket_types.aggregate(total=Sum('total_quantity'))['total'] or 0
                    if total_all + 1 > event.capacity:
                        raise ValidationError(
                            {'detail': 'Enabling this seat would exceed total event capacity.'}
                        )
                    tt.total_quantity += 1
                    tt.save(update_fields=['total_quantity', 'updated_at'])

                seat.status = next_status
                seat.save(update_fields=['status', 'updated_at'])
                transaction.on_commit(lambda: broadcast_seat_updates(event.id, [seat]))

        return Response(
            {
                'id': seat.id,
                'seat_label': seat.seat_label,
                'row_label': seat.row_label,
                'seat_number': seat.seat_number,
                'status': seat.status,
                'ticket_type': seat.ticket_type_id,
            },
            status=status.HTTP_200_OK,
        )


class PublicEventSeatMapView(APIView):
    """Public endpoint returning the real-time seat map for an approved/published event."""

    permission_classes = [AllowAny]

    def get(self, request, event_id: int):
        from bookings.services import release_expired_reservations

        event = get_object_or_404(
            Event.objects.select_related('organizer', 'category'),
            pk=event_id,
            approval_status=Event.ApprovalStatus.APPROVED,
            is_published=True,
        )
        release_expired_reservations(event_id=event.id)
        return Response(build_seat_map_payload(event), status=status.HTTP_200_OK)
