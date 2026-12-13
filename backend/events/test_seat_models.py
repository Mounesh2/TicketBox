from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem, BookingSeat
from events.models import Event, EventCategory, Seat, SeatSection, TicketType
from tickets.models import Ticket


def _create_seated_event_fixture():
    user_model = get_user_model()
    org_user = user_model.objects.create_user(
        email='seat-org@example.com',
        password='EventEase#2026',
        full_name='Seat Organizer',
        role=user_model.Role.ORGANIZER,
    )
    customer1 = user_model.objects.create_user(
        email='seat-cust1@example.com',
        password='EventEase#2026',
        full_name='Buyer One',
    )
    customer2 = user_model.objects.create_user(
        email='seat-cust2@example.com',
        password='EventEase#2026',
        full_name='Buyer Two',
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Grand Theatre',
        slug='grand-theatre-models',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    category = EventCategory.objects.create(name='Theatre', slug='theatre-models')
    start = timezone.now() + timedelta(days=5)
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='Symphony Live',
        slug='symphony-live-models',
        description='Orchestra with full venue seating.',
        venue_name='Royal Auditorium',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
        venue_type=Event.VenueType.AUDITORIUM,
        has_seat_map=True,
        stage_label='MAIN STAGE',
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    vip_type = TicketType.objects.create(
        event=event,
        name='VIP',
        price_paise=299900,
        total_quantity=10,
    )
    return {
        'customer1': customer1,
        'customer2': customer2,
        'event': event,
        'vip_type': vip_type,
    }


@pytest.mark.django_db
def test_seat_section_and_seat_constraints():
    env = _create_seated_event_fixture()
    event = env['event']
    vip_type = env['vip_type']

    assert event.venue_type == Event.VenueType.AUDITORIUM
    assert event.has_seat_map is True
    assert event.stage_label == 'MAIN STAGE'

    section = SeatSection.objects.create(
        event=event,
        ticket_type=vip_type,
        name='VIP Section',
        display_order=1,
    )
    assert section.created_at is not None

    # Duplicate section name per event rejected
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            SeatSection.objects.create(
                event=event,
                ticket_type=vip_type,
                name='VIP Section',
                display_order=2,
            )

    seat_a1 = Seat.objects.create(
        event=event,
        section=section,
        ticket_type=vip_type,
        row_label='A',
        seat_number=1,
        seat_label='A1',
    )
    assert seat_a1.status == Seat.Status.AVAILABLE

    # Duplicate seat_label per event rejected
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Seat.objects.create(
                event=event,
                section=section,
                ticket_type=vip_type,
                row_label='B',
                seat_number=1,
                seat_label='A1',
            )

    # Duplicate (event, row_label, seat_number) rejected
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Seat.objects.create(
                event=event,
                section=section,
                ticket_type=vip_type,
                row_label='A',
                seat_number=1,
                seat_label='A1-DUP',
            )

    # seat_number must be > 0
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Seat.objects.create(
                event=event,
                section=section,
                ticket_type=vip_type,
                row_label='Z',
                seat_number=0,
                seat_label='Z0',
            )


@pytest.mark.django_db
def test_booking_seat_exclusivity_constraint_and_ticket_seat_snapshot():
    env = _create_seated_event_fixture()
    event = env['event']
    vip_type = env['vip_type']
    section = SeatSection.objects.create(
        event=event,
        ticket_type=vip_type,
        name='VIP Section',
        display_order=1,
    )
    seat = Seat.objects.create(
        event=event,
        section=section,
        ticket_type=vip_type,
        row_label='A',
        seat_number=1,
        seat_label='A1',
    )

    b1 = Booking.objects.create(
        user=env['customer1'],
        event=event,
        booking_reference='TBX-SEAT-1001',
        status=Booking.Status.PENDING,
        total_quantity=1,
        total_amount_paise=vip_type.price_paise,
    )
    bi1 = BookingItem.objects.create(
        booking=b1,
        ticket_type=vip_type,
        quantity=1,
        unit_price_paise=vip_type.price_paise,
        subtotal_paise=vip_type.price_paise,
    )
    bs1 = BookingSeat.objects.create(
        booking=b1,
        booking_item=bi1,
        event=event,
        seat=seat,
        is_active=True,
    )

    b2 = Booking.objects.create(
        user=env['customer2'],
        event=event,
        booking_reference='TBX-SEAT-1002',
        status=Booking.Status.PENDING,
        total_quantity=1,
        total_amount_paise=vip_type.price_paise,
    )
    bi2 = BookingItem.objects.create(
        booking=b2,
        ticket_type=vip_type,
        quantity=1,
        unit_price_paise=vip_type.price_paise,
        subtotal_paise=vip_type.price_paise,
    )

    # Two active holds for the same seat must fail at DB constraint level
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            BookingSeat.objects.create(
                booking=b2,
                booking_item=bi2,
                event=event,
                seat=seat,
                is_active=True,
            )

    # Releasing bs1 allows b2 to claim the seat
    bs1.is_active = False
    bs1.save(update_fields=['is_active'])
    bs2 = BookingSeat.objects.create(
        booking=b2,
        booking_item=bi2,
        event=event,
        seat=seat,
        is_active=True,
    )
    assert bs2.is_active is True

    # Ticket links cleanly to seat with snapshot fields
    ticket = Ticket.objects.create(
        booking=b2,
        booking_item=bi2,
        event=event,
        ticket_type=vip_type,
        holder=env['customer2'],
        seat=seat,
        section_name=section.name,
        row_label=seat.row_label,
        seat_number=seat.seat_number,
        seat_label=seat.seat_label,
        ticket_code='TCK-SEAT-0001',
        attendee_name=env['customer2'].full_name,
        attendee_email=env['customer2'].email,
    )
    assert ticket.seat == seat
    assert ticket.section_name == 'VIP Section'
    assert ticket.row_label == 'A'
    assert ticket.seat_number == 1
    assert ticket.seat_label == 'A1'
