from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import OrganizerProfile
from events.models import Event, EventCategory, TicketType


def _create_organizer():
    user_model = get_user_model()
    user = user_model.objects.create_user(
        email='events-org@example.com',
        password='StrongPassword123!',
        full_name='Event Organizer',
        role=user_model.Role.ORGANIZER,
    )
    return OrganizerProfile.objects.create(
        user=user,
        organization_name='StageCraft',
        slug='stagecraft',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )


@pytest.mark.django_db
def test_event_approval_and_time_constraints():
    organizer = _create_organizer()
    category = EventCategory.objects.create(name='Music', slug='music')
    start = timezone.now() + timedelta(days=7)
    end = start + timedelta(hours=3)

    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='Indie Nights',
        slug='indie-nights',
        description='Live indie music concert.',
        venue_name='Open Air Arena',
        city='Pune',
        start_datetime=start,
        end_datetime=end,
        capacity=500,
    )
    assert event.approval_status == Event.ApprovalStatus.PENDING
    assert event.status == Event.Status.UPCOMING
    assert event.created_at is not None
    assert event.updated_at is not None

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Event.objects.create(
                organizer=organizer,
                category=category,
                title='Invalid Time Event',
                slug='invalid-time-event',
                description='End before start.',
                venue_name='Open Air Arena',
                city='Pune',
                start_datetime=end,
                end_datetime=start,
                capacity=100,
            )

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Event.objects.create(
                organizer=organizer,
                category=category,
                title='Zero Capacity Event',
                slug='zero-capacity-event',
                description='Capacity must be > 0.',
                venue_name='Open Air Arena',
                city='Pune',
                start_datetime=start,
                end_datetime=end,
                capacity=0,
            )


@pytest.mark.django_db
def test_ticket_type_inventory_and_constraints():
    organizer = _create_organizer()
    category = EventCategory.objects.create(name='Tech', slug='tech')
    start = timezone.now() + timedelta(days=10)
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='PyCon India Meetup',
        slug='pycon-india-meetup',
        description='Developer conference.',
        venue_name='Convention Center',
        city='Hyderabad',
        start_datetime=start,
        end_datetime=start + timedelta(hours=6),
        capacity=200,
        approval_status=Event.ApprovalStatus.APPROVED,
    )

    vip = TicketType.objects.create(
        event=event,
        name='VIP Pass',
        price_paise=199900,
        total_quantity=50,
        reserved_quantity=5,
        sold_quantity=10,
    )
    assert vip.price_paise == 199900
    assert vip.currency == 'INR'
    assert vip.available_quantity == 35

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            TicketType.objects.create(
                event=event,
                name='VIP Pass',
                price_paise=99900,
                total_quantity=20,
            )

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            TicketType.objects.create(
                event=event,
                name='Oversold Pass',
                price_paise=50000,
                total_quantity=10,
                reserved_quantity=6,
                sold_quantity=5,
            )
