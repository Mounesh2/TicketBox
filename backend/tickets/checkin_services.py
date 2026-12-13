import uuid

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from accounts.models import User
from bookings.models import Booking, Payment
from events.models import Event
from tickets.models import CheckIn, CheckInStaff, Ticket


def is_user_authorized_for_event_checkin(user, event: Event) -> bool:
    """Return True if user is an ADMIN, the event's ORGANIZER, or active CheckInStaff."""
    if not user or not user.is_authenticated or not user.is_active:
        return False
    if user.role == User.Role.ADMIN or user.is_superuser:
        return True
    if user.role == User.Role.ORGANIZER and event.organizer.user_id == user.id:
        return True
    return CheckInStaff.objects.filter(event=event, user=user, is_active=True).exists()


def authorize_event_scanner(user, event: Event) -> None:
    """Raise PermissionDenied if user is not authorized to validate tickets for this event."""
    if not is_user_authorized_for_event_checkin(user, event):
        raise PermissionDenied(
            {'detail': 'Only authorized event organizers or check-in staff can validate tickets.'}
        )


def _resolve_ticket_filters(ticket_code: str, raw_qr: str) -> dict:
    """Parse and validate ticket_code or qr_token into Ticket queryset filters."""
    cleaned_code = (ticket_code or '').strip()
    cleaned_qr = (raw_qr or '').strip()

    if cleaned_qr and not cleaned_code:
        token_str = cleaned_qr
        for prefix in ('ticketbox://ticket/', 'eventease://ticket/'):
            if token_str.startswith(prefix):
                token_str = token_str.removeprefix(prefix)
                break
        token_str = token_str.strip()
        try:
            token_uuid = uuid.UUID(token_str)
        except ValueError as exc:
            raise ValidationError(
                {'detail': 'Invalid QR token format.', 'code': 'invalid_qr_token'}
            ) from exc
        return {'qr_token': token_uuid}

    if cleaned_code:
        return {'ticket_code': cleaned_code}

    raise ValidationError(
        {'detail': 'Provide ticket_code or qr_token to validate.', 'code': 'missing_identifier'}
    )


def _validate_ticket_state(ticket: Ticket, *, expected_event_id: int | None = None) -> str | None:
    """
    Validate ticket token state, event validity, booking/payment status, and ownership.
    Returns the matched Payment status (or None for zero-amount tickets).
    """
    if expected_event_id is not None and ticket.event_id != expected_event_id:
        raise ValidationError(
            {
                'detail': 'Ticket does not belong to the selected event.',
                'code': 'event_mismatch',
            }
        )

    event = ticket.event
    if event.approval_status != Event.ApprovalStatus.APPROVED or not event.is_published:
        raise ValidationError(
            {
                'detail': 'Event is not approved or published for check-in.',
                'code': 'event_not_published',
            }
        )
    if event.status == Event.Status.CANCELLED:
        raise ValidationError(
            {'detail': 'Event has been cancelled.', 'code': 'event_cancelled'}
        )
    if event.status == Event.Status.COMPLETED or event.end_datetime < timezone.now():
        raise ValidationError(
            {'detail': 'Event has already ended.', 'code': 'event_ended'}
        )

    if ticket.status == Ticket.Status.CANCELLED:
        raise ValidationError(
            {'detail': 'Cancelled tickets cannot be checked in.', 'code': 'ticket_cancelled'}
        )
    if ticket.status == Ticket.Status.EXPIRED:
        raise ValidationError(
            {'detail': 'Expired tickets cannot be checked in.', 'code': 'ticket_expired'}
        )
    if ticket.status == Ticket.Status.USED or CheckIn.objects.filter(ticket=ticket).exists():
        raise ValidationError(
            {'detail': 'Ticket has already been checked in.', 'code': 'already_checked_in'}
        )

    booking = ticket.booking
    if booking.status != Booking.Status.CONFIRMED:
        raise ValidationError(
            {
                'detail': 'Unpaid or unconfirmed booking cannot be checked in.',
                'code': 'booking_not_confirmed',
            }
        )

    payment_status = None
    if booking.total_amount_paise > 0:
        succeeded_payment = booking.payments.filter(status=Payment.Status.SUCCEEDED).first()
        has_refund = booking.payments.filter(status=Payment.Status.REFUNDED).exists()
        if succeeded_payment is None or has_refund:
            raise ValidationError(
                {
                    'detail': 'Unpaid ticket rejected: no successful payment found.',
                    'code': 'payment_required',
                }
            )
        payment_status = succeeded_payment.status

    if (
        ticket.holder_id != booking.user_id
        or ticket.event_id != booking.event_id
        or ticket.ticket_type.event_id != ticket.event_id
    ):
        raise ValidationError(
            {
                'detail': 'Ticket ownership or event association is invalid.',
                'code': 'ownership_mismatch',
            }
        )

    return payment_status


def validate_ticket_preview(
    *,
    user,
    ticket_code: str = '',
    qr_token: str = '',
    expected_event_id: int | None = None,
) -> dict:
    """Validate a ticket without mutating state and return attendee/event verification details."""
    if expected_event_id is not None:
        expected_event = Event.objects.select_related('organizer').filter(pk=expected_event_id).first()
        if expected_event is None:
            raise NotFound({'detail': 'Selected event was not found.', 'code': 'event_not_found'})
        authorize_event_scanner(user, expected_event)

    filters = _resolve_ticket_filters(ticket_code, qr_token)
    ticket = (
        Ticket.objects.select_related('event__organizer', 'booking', 'ticket_type', 'holder')
        .filter(**filters)
        .first()
    )
    if ticket is None:
        raise NotFound({'detail': 'Invalid ticket: ticket not found.', 'code': 'ticket_not_found'})

    authorize_event_scanner(user, ticket.event)
    payment_status = _validate_ticket_state(ticket, expected_event_id=expected_event_id)

    return {
        'valid': True,
        'ticket_id': ticket.id,
        'ticket_code': ticket.ticket_code,
        'event': ticket.event_id,
        'event_title': ticket.event.title,
        'venue_name': ticket.event.venue_name,
        'city': ticket.event.city,
        'ticket_type_name': ticket.ticket_type.name,
        'booking_reference': ticket.booking.booking_reference,
        'booking_status': ticket.booking.status,
        'payment_status': payment_status or 'free',
        'attendee_name': ticket.attendee_name,
        'attendee_email': ticket.attendee_email,
        'ticket_status': ticket.status,
    }


def perform_ticket_check_in(
    *,
    user,
    ticket_code: str = '',
    qr_token: str = '',
    expected_event_id: int | None = None,
    gate_name: str = '',
    notes: str = '',
) -> CheckIn:
    """
    Validate all security checks inside a PostgreSQL transaction with row-level locking
    on the Ticket record, create the CheckIn record, and mark the ticket as USED.
    """
    if expected_event_id is not None:
        expected_event = Event.objects.select_related('organizer').filter(pk=expected_event_id).first()
        if expected_event is None:
            raise NotFound({'detail': 'Selected event was not found.', 'code': 'event_not_found'})
        authorize_event_scanner(user, expected_event)

    filters = _resolve_ticket_filters(ticket_code, qr_token)

    with transaction.atomic():
        ticket = (
            Ticket.objects.select_for_update()
            .select_related('event__organizer', 'booking', 'ticket_type', 'holder')
            .filter(**filters)
            .first()
        )
        if ticket is None:
            raise NotFound(
                {'detail': 'Invalid ticket: ticket not found.', 'code': 'ticket_not_found'}
            )

        authorize_event_scanner(user, ticket.event)
        _validate_ticket_state(ticket, expected_event_id=expected_event_id)

        try:
            check_in = CheckIn.objects.create(
                ticket=ticket,
                event=ticket.event,
                checked_in_by=user,
                checked_in_at=timezone.now(),
                gate_name=(gate_name or '').strip(),
                status=CheckIn.Status.CHECKED_IN,
                notes=(notes or '').strip(),
            )
        except IntegrityError as exc:
            raise ValidationError(
                {'detail': 'Ticket has already been checked in.', 'code': 'already_checked_in'}
            ) from exc

        ticket.status = Ticket.Status.USED
        ticket.save(update_fields=['status', 'updated_at'])
        return check_in
