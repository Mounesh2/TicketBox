from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem
from events.models import Event, EventCategory, TicketType
from tickets.models import CheckIn, Ticket


def _setup_ticket_context():
    user_model = get_user_model()
    attendee = user_model.objects.create_user(
        email='ticketholder@example.com',
        password='StrongPassword123!',
        full_name='Neha Kapoor',
    )
    staff = user_model.objects.create_user(
        email='gate-staff@example.com',
        password='StrongPassword123!',
        full_name='Gate Staff',
        role=user_model.Role.ORGANIZER,
    )
    organizer = OrganizerProfile.objects.create(
        user=staff,
        organization_name='ArenaLive',
        slug='arenalive',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    category = EventCategory.objects.create(name='Sports', slug='sports')
    start = timezone.now() + timedelta(days=3)
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='City Marathon',
        slug='city-marathon',
        description='Annual 10K run.',
        venue_name='Central Park',
        city='Delhi',
        start_datetime=start,
        end_datetime=start + timedelta(hours=5),
        capacity=1000,
        approval_status=Event.ApprovalStatus.APPROVED,
    )
    ticket_type = TicketType.objects.create(
        event=event,
        name='10K Runner',
        price_paise=75000,
        total_quantity=500,
    )
    booking = Booking.objects.create(
        user=attendee,
        event=event,
        booking_reference='EVT-2026-9001',
        status=Booking.Status.CONFIRMED,
        total_quantity=1,
        total_amount_paise=75000,
    )
    booking_item = BookingItem.objects.create(
        booking=booking,
        ticket_type=ticket_type,
        quantity=1,
        unit_price_paise=75000,
        subtotal_paise=75000,
    )
    return attendee, staff, event, ticket_type, booking, booking_item


@pytest.mark.django_db
def test_ticket_prevents_duplicate_identifiers_and_checkin_is_unique():
    attendee, staff, event, ticket_type, booking, booking_item = _setup_ticket_context()

    ticket = Ticket.objects.create(
        booking=booking,
        booking_item=booking_item,
        event=event,
        ticket_type=ticket_type,
        holder=attendee,
        ticket_code='TCK-ABC-0001',
        attendee_name='Neha Kapoor',
        attendee_email='ticketholder@example.com',
    )
    assert ticket.qr_token is not None
    assert ticket.status == Ticket.Status.ACTIVE

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Ticket.objects.create(
                booking=booking,
                booking_item=booking_item,
                event=event,
                ticket_type=ticket_type,
                holder=attendee,
                ticket_code='TCK-ABC-0001',
                attendee_name='Duplicate Code',
                attendee_email='dup@example.com',
            )

    check_in = CheckIn.objects.create(
        ticket=ticket,
        event=event,
        checked_in_by=staff,
        gate_name='Gate A',
    )
    assert check_in.status == CheckIn.Status.CHECKED_IN
    assert ticket.check_in == check_in

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            CheckIn.objects.create(
                ticket=ticket,
                event=event,
                checked_in_by=staff,
                gate_name='Gate B',
            )
