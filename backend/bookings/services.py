import secrets
from collections import defaultdict
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from bookings.models import Booking, BookingItem, BookingSeat, PromoCode
from events.models import Event, Seat, TicketType
from events.realtime import broadcast_seat_updates
from tickets.services import issue_tickets_for_booking

BOOKING_RESERVATION_MINUTES = getattr(settings, 'BOOKING_RESERVATION_MINUTES', 15)
SEAT_BOOKING_RESERVATION_MINUTES = getattr(settings, 'SEAT_BOOKING_RESERVATION_MINUTES', 10)


def _generate_booking_reference() -> str:
    date_part = timezone.now().strftime('%Y%m%d')
    random_part = secrets.token_hex(4).upper()
    return f'TBX-{date_part}-{random_part}'


def _release_items_for_bookings(bookings_qs) -> int:
    """Release reserved ticket inventory and held seats for locked bookings and mark EXPIRED."""
    expired_bookings = list(bookings_qs.prefetch_related('items'))
    if not expired_bookings:
        return 0

    booking_ids = [booking.id for booking in expired_bookings]
    qty_by_ticket_type: dict[int, int] = defaultdict(int)
    for booking in expired_bookings:
        for item in booking.items.all():
            qty_by_ticket_type[item.ticket_type_id] += item.quantity

    if qty_by_ticket_type:
        locked_types = (
            TicketType.objects.select_for_update()
            .filter(id__in=sorted(qty_by_ticket_type.keys()))
            .order_by('id')
        )
        for ticket_type in locked_types:
            release_qty = qty_by_ticket_type[ticket_type.id]
            ticket_type.reserved_quantity = max(0, ticket_type.reserved_quantity - release_qty)
            ticket_type.save(update_fields=['reserved_quantity', 'updated_at'])

    active_booking_seats = list(
        BookingSeat.objects.select_for_update()
        .filter(booking_id__in=booking_ids, is_active=True)
        .select_related('seat')
        .order_by('seat_id')
    )
    if active_booking_seats:
        now = timezone.now()
        seat_ids = sorted({bs.seat_id for bs in active_booking_seats})
        locked_seats = list(Seat.objects.select_for_update().filter(id__in=seat_ids).order_by('id'))
        seats_by_event: dict[int, list[Seat]] = defaultdict(list)

        BookingSeat.objects.filter(id__in=[bs.id for bs in active_booking_seats]).update(
            is_active=False,
            updated_at=now,
        )
        for seat in locked_seats:
            if seat.status in (Seat.Status.RESERVED, Seat.Status.BOOKED):
                seat.status = Seat.Status.AVAILABLE
                seat.save(update_fields=['status', 'updated_at'])
                seats_by_event[seat.event_id].append(seat)

        for ev_id, released in seats_by_event.items():
            ev_seats = list(released)
            transaction.on_commit(lambda e_id=ev_id, s_list=ev_seats: broadcast_seat_updates(e_id, s_list))

    promo_releases: dict[int, int] = defaultdict(int)
    for booking in expired_bookings:
        booking.status = Booking.Status.EXPIRED
        booking.save(update_fields=['status', 'updated_at'])
        if booking.promo_code_id:
            promo_releases[booking.promo_code_id] += 1

    if promo_releases:
        locked_promos = PromoCode.objects.select_for_update().filter(id__in=sorted(promo_releases.keys())).order_by('id')
        for promo in locked_promos:
            promo.used_count = max(0, promo.used_count - promo_releases[promo.id])
            promo.save(update_fields=['used_count', 'updated_at'])

    return len(expired_bookings)


def release_expired_reservations(*, event_id: int | None = None, user_id: int | None = None) -> int:
    """Find expired PENDING reservations, release inventory & seats, and mark EXPIRED."""
    now = timezone.now()
    with transaction.atomic():
        qs = Booking.objects.select_for_update(skip_locked=True).filter(
            status=Booking.Status.PENDING,
            expires_at__isnull=False,
            expires_at__lte=now,
        )
        if event_id is not None:
            qs = qs.filter(event_id=event_id)
        if user_id is not None:
            qs = qs.filter(user_id=user_id)
        return _release_items_for_bookings(qs)


def _normalize_requested_items(items_data: list[dict]) -> dict[int, int]:
    """Aggregate requested quantities per ticket_type_id and validate positivity."""
    if not items_data:
        raise ValidationError({'items': 'At least one ticket category must be selected.'})

    qty_by_type: dict[int, int] = defaultdict(int)
    for entry in items_data:
        ticket_type_id = entry.get('ticket_type_id')
        quantity = entry.get('quantity')
        if not isinstance(quantity, int) or isinstance(quantity, bool) or quantity <= 0:
            raise ValidationError({'items': 'Ticket quantity must be a positive integer.'})
        qty_by_type[int(ticket_type_id)] += quantity
    return dict(qty_by_type)


def _normalize_seat_ids(seat_ids: list[int]) -> list[int]:
    """Validate and deduplicate requested seat IDs in deterministic sorted order."""
    if not seat_ids:
        raise ValidationError({'seat_ids': 'Select at least one seat to continue booking.'})
    cleaned = []
    for sid in seat_ids:
        if not isinstance(sid, int) or isinstance(sid, bool) or sid <= 0:
            raise ValidationError({'seat_ids': 'All seat identifiers must be positive integers.'})
        cleaned.append(sid)
    unique_ids = sorted(set(cleaned))
    if len(unique_ids) != len(cleaned):
        raise ValidationError({'seat_ids': 'Duplicate seats selected.'})
    return unique_ids


def _get_existing_idempotent_booking(user, normalized_key: str) -> Booking | None:
    return (
        Booking.objects.select_related('event')
        .prefetch_related('items__ticket_type', 'booking_seats__seat__section', 'booking_seats__seat__ticket_type')
        .filter(user=user, idempotency_key=normalized_key)
        .first()
    )


def validate_and_calculate_promo_discount(
    *,
    event: Event,
    subtotal_paise: int,
    code: str,
    now=None,
    lock: bool = False,
) -> tuple[PromoCode | None, int]:
    """
    Validate a promo code against an event and compute the integer-paise discount.
    """
    normalized = (code or '').strip().upper()
    if not normalized:
        return None, 0

    now = now or timezone.now()
    qs = PromoCode.objects.all()
    if lock:
        qs = qs.select_for_update()

    promo = qs.filter(code__iexact=normalized).first()
    if promo is None or not promo.is_active:
        raise ValidationError({'promo_code': 'Invalid or inactive promo code.'})
    if promo.organizer_id != event.organizer_id:
        raise ValidationError({'promo_code': 'This promo code is not valid for this event.'})
    if promo.event_id is not None and promo.event_id != event.id:
        raise ValidationError({'promo_code': 'This promo code is not valid for the selected event.'})
    if promo.valid_until and promo.valid_until <= now:
        raise ValidationError({'promo_code': 'This promo code has expired.'})
    if promo.max_uses is not None and promo.used_count >= promo.max_uses:
        raise ValidationError({'promo_code': 'This promo code has reached its maximum usage limit.'})

    if promo.discount_type == PromoCode.DiscountType.PERCENT:
        discount_paise = (subtotal_paise * promo.discount_value) // 100
    else:
        discount_paise = promo.discount_value

    discount_paise = max(0, min(int(subtotal_paise), int(discount_paise)))
    return promo, discount_paise


def create_booking_reservation(
    *,
    user,
    event_id: int,
    items_data: list[dict] | None = None,
    seat_ids: list[int] | None = None,
    idempotency_key: str | None = None,
    promo_code: str = '',
    notes: str = '',
) -> tuple[Booking, bool]:
    """
    Create a PENDING booking reservation with PostgreSQL row-level locking on TicketType
    and (for seated events) Seat rows, enforcing backend-calculated totals.

    Returns `(booking, created)` where `created=False` indicates an idempotent replay.
    """
    normalized_key = (idempotency_key or '').strip() or None
    items_data = items_data or []
    seat_ids = seat_ids or []

    if normalized_key:
        existing = _get_existing_idempotent_booking(user, normalized_key)
        if existing is not None:
            return existing, False

    # Reclaim any expired holds for this event before checking inventory/seat availability.
    release_expired_reservations(event_id=event_id)

    now = timezone.now()
    try:
        with transaction.atomic():
            if normalized_key:
                existing = _get_existing_idempotent_booking(user, normalized_key)
                if existing is not None:
                    return existing, False

            event = Event.objects.filter(
                pk=event_id,
                approval_status=Event.ApprovalStatus.APPROVED,
                is_published=True,
            ).first()
            if event is None or event.status in (Event.Status.CANCELLED, Event.Status.COMPLETED):
                raise ValidationError({'event_id': 'Selected event is not available for booking.'})
            if event.end_datetime <= now:
                raise ValidationError({'event_id': 'Selected event has already ended.'})

            is_seated_event = bool(
                event.has_seat_map
                or event.seats.exists()
                or event.seat_sections.exists()
            )
            if is_seated_event:
                if not seat_ids:
                    raise ValidationError(
                        {
                            'seat_ids': (
                                'This event requires seat selection. '
                                'Select at least 1 seat on the map to continue.'
                            )
                        }
                    )
                sorted_seat_ids = _normalize_seat_ids(seat_ids)
                locked_seats = list(
                    Seat.objects.select_for_update()
                    .select_related('ticket_type', 'section')
                    .filter(id__in=sorted_seat_ids, event=event)
                    .order_by('id')
                )
                if len(locked_seats) != len(sorted_seat_ids):
                    raise ValidationError(
                        {'seat_ids': 'One or more selected seats do not belong to this event.'}
                    )

                active_holds = set(
                    BookingSeat.objects.filter(
                        seat_id__in=sorted_seat_ids,
                        is_active=True,
                    ).values_list('seat_id', flat=True)
                )
                unavailable = [
                    seat.seat_label
                    for seat in locked_seats
                    if seat.status != Seat.Status.AVAILABLE or seat.id in active_holds
                ]
                if unavailable:
                    raise ValidationError(
                        {
                            'seat_ids': (
                                f'Seat(s) {", ".join(unavailable)} are no longer available.'
                            )
                        }
                    )

                seats_by_type: dict[int, list[Seat]] = defaultdict(list)
                for seat in locked_seats:
                    seats_by_type[seat.ticket_type_id].append(seat)
                qty_by_type = {tt_id: len(seat_list) for tt_id, seat_list in seats_by_type.items()}
                hold_minutes = SEAT_BOOKING_RESERVATION_MINUTES
            else:
                if seat_ids:
                    raise ValidationError(
                        {'seat_ids': 'Selected event does not have a seat map enabled.'}
                    )
                qty_by_type = _normalize_requested_items(items_data)
                seats_by_type = {}
                locked_seats = []
                hold_minutes = BOOKING_RESERVATION_MINUTES

            sorted_ids = sorted(qty_by_type.keys())
            locked_types = list(
                TicketType.objects.select_for_update()
                .filter(id__in=sorted_ids, event=event, is_active=True)
                .order_by('id')
            )
            types_by_id = {tt.id: tt for tt in locked_types}
            if len(types_by_id) != len(sorted_ids):
                raise ValidationError(
                    {'items': 'One or more selected ticket categories are invalid or inactive.'}
                )

            total_quantity = 0
            booking_subtotal_paise = 0
            line_items = []

            for tt_id in sorted_ids:
                tt = types_by_id[tt_id]
                qty = qty_by_type[tt_id]

                if tt.sale_start and tt.sale_start > now:
                    raise ValidationError(
                        {'items': f'Ticket sales for {tt.name} have not started yet.'}
                    )
                if tt.sale_end and tt.sale_end < now:
                    raise ValidationError(
                        {'items': f'Ticket sales for {tt.name} have ended.'}
                    )
                if qty > tt.max_per_booking:
                    raise ValidationError(
                        {
                            'items': (
                                f'Maximum {tt.max_per_booking} tickets allowed per booking for {tt.name}.'
                            )
                        }
                    )
                if qty > tt.available_quantity:
                    raise ValidationError(
                        {
                            'items': (
                                f'Insufficient ticket inventory for {tt.name}. '
                                f'Only {tt.available_quantity} remaining.'
                            )
                        }
                    )

                unit_price_paise = tt.price_paise
                item_subtotal_paise = unit_price_paise * qty
                total_quantity += qty
                booking_subtotal_paise += item_subtotal_paise

                tt.reserved_quantity += qty
                tt.save(update_fields=['reserved_quantity', 'updated_at'])

                line_items.append((tt, qty, unit_price_paise, item_subtotal_paise))

            promo, discount_paise = validate_and_calculate_promo_discount(
                event=event,
                subtotal_paise=booking_subtotal_paise,
                code=promo_code,
                now=now,
                lock=True,
            )
            discounted_subtotal_paise = max(0, booking_subtotal_paise - discount_paise)

            fee_bps = max(0, int(getattr(settings, 'BOOKING_FEE_BPS', 0) or 0))
            tax_bps = max(0, int(getattr(settings, 'BOOKING_TAX_BPS', 0) or 0))
            convenience_fee_paise = (discounted_subtotal_paise * fee_bps) // 10000
            tax_paise = (discounted_subtotal_paise * tax_bps) // 10000
            total_amount_paise = discounted_subtotal_paise + convenience_fee_paise + tax_paise

            if promo is not None:
                promo.used_count += 1
                promo.save(update_fields=['used_count', 'updated_at'])

            booking = Booking.objects.create(
                user=user,
                event=event,
                promo_code=promo,
                booking_reference=_generate_booking_reference(),
                idempotency_key=normalized_key,
                status=Booking.Status.PENDING,
                total_quantity=total_quantity,
                subtotal_paise=booking_subtotal_paise,
                discount_paise=discount_paise,
                convenience_fee_paise=convenience_fee_paise,
                tax_paise=tax_paise,
                total_amount_paise=total_amount_paise,
                currency=locked_types[0].currency,
                expires_at=now + timedelta(minutes=hold_minutes),
                notes=notes.strip(),
            )

            created_items = BookingItem.objects.bulk_create(
                [
                    BookingItem(
                        booking=booking,
                        ticket_type=tt,
                        quantity=qty,
                        unit_price_paise=unit_price_paise,
                        subtotal_paise=subtotal_paise,
                    )
                    for tt, qty, unit_price_paise, subtotal_paise in line_items
                ]
            )

            if locked_seats:
                items_by_tt = {item.ticket_type_id: item for item in created_items}
                BookingSeat.objects.bulk_create(
                    [
                        BookingSeat(
                            booking=booking,
                            booking_item=items_by_tt[seat.ticket_type_id],
                            event=event,
                            seat=seat,
                            is_active=True,
                        )
                        for seat in locked_seats
                    ]
                )
                for seat in locked_seats:
                    seat.status = Seat.Status.BOOKED if total_amount_paise == 0 else Seat.Status.RESERVED
                    seat.save(update_fields=['status', 'updated_at'])

                seat_snapshot = list(locked_seats)
                transaction.on_commit(lambda: broadcast_seat_updates(event.id, seat_snapshot))

            # Free or 100%-promo-discounted bookings require no gateway payment:
            # confirm immediately and issue electronic QR tickets right away.
            if total_amount_paise == 0:
                for tt, qty, _, _ in line_items:
                    tt.reserved_quantity = max(0, tt.reserved_quantity - qty)
                    tt.sold_quantity += qty
                    tt.save(update_fields=['reserved_quantity', 'sold_quantity', 'updated_at'])

                booking.status = Booking.Status.CONFIRMED
                booking.confirmed_at = now
                booking.expires_at = None
                booking.save(update_fields=['status', 'confirmed_at', 'expires_at', 'updated_at'])
                issue_tickets_for_booking(booking)

            booking = (
                Booking.objects.select_related('event')
                .prefetch_related(
                    'items__ticket_type',
                    'booking_seats__seat__section',
                    'booking_seats__seat__ticket_type',
                )
                .get(pk=booking.pk)
            )
            return booking, True
    except IntegrityError as exc:
        if normalized_key:
            existing = _get_existing_idempotent_booking(user, normalized_key)
            if existing is not None:
                return existing, False
        if 'unique_active_booking_per_seat' in str(exc):
            raise ValidationError(
                {'seat_ids': 'One or more selected seats were just reserved by another buyer.'}
            ) from exc
        raise


def get_booking_for_user(*, user, booking_id: int) -> Booking:
    """Return a user's booking after releasing it if its hold has expired."""
    release_expired_reservations(user_id=user.id)
    return get_object_or_404(
        Booking.objects.select_related('event').prefetch_related(
            'items__ticket_type',
            'booking_seats__seat__section',
            'booking_seats__seat__ticket_type',
        ),
        pk=booking_id,
        user=user,
    )


def cancel_booking_reservation(*, user, booking_id: int) -> Booking:
    """Cancel a user's PENDING reservation and release its reserved inventory and seats."""
    now = timezone.now()
    with transaction.atomic():
        booking = get_object_or_404(
            Booking.objects.select_for_update().select_related('event').prefetch_related('items'),
            pk=booking_id,
            user=user,
        )

        if booking.status == Booking.Status.PENDING and booking.expires_at and booking.expires_at <= now:
            _release_items_for_bookings(Booking.objects.filter(pk=booking.pk))
            raise ValidationError({'detail': 'Booking reservation has already expired.'})

        if booking.status != Booking.Status.PENDING:
            raise ValidationError(
                {'detail': f'Cannot cancel a booking with status {booking.status}.'}
            )

        items = list(booking.items.all())
        if items:
            qty_by_type = {item.ticket_type_id: item.quantity for item in items}
            locked_types = (
                TicketType.objects.select_for_update()
                .filter(id__in=sorted(qty_by_type.keys()))
                .order_by('id')
            )
            for tt in locked_types:
                tt.reserved_quantity = max(0, tt.reserved_quantity - qty_by_type[tt.id])
                tt.save(update_fields=['reserved_quantity', 'updated_at'])

        active_seats = list(
            Seat.objects.select_for_update()
            .filter(booking_seats__booking=booking, booking_seats__is_active=True)
            .order_by('id')
        )
        if active_seats:
            BookingSeat.objects.filter(booking=booking, is_active=True).update(
                is_active=False,
                updated_at=now,
            )
            for seat in active_seats:
                if seat.status == Seat.Status.RESERVED:
                    seat.status = Seat.Status.AVAILABLE
                    seat.save(update_fields=['status', 'updated_at'])
            released = list(active_seats)
            event_id_val = booking.event_id
            transaction.on_commit(lambda: broadcast_seat_updates(event_id_val, released))

        booking.status = Booking.Status.CANCELLED
        booking.cancelled_at = now
        booking.save(update_fields=['status', 'cancelled_at', 'updated_at'])
        if booking.promo_code_id:
            promo = PromoCode.objects.select_for_update().filter(pk=booking.promo_code_id).first()
            if promo is not None:
                promo.used_count = max(0, promo.used_count - 1)
                promo.save(update_fields=['used_count', 'updated_at'])
        return booking
