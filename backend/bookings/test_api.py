from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import connections
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem
from events.models import Event, EventCategory, TicketType


def _auth_client(email, password='EventEase#2026'):
    client = APIClient()
    resp = client.post(
        '/api/auth/login/',
        {'email': email, 'password': password},
        format='json',
    )
    assert resp.status_code == status.HTTP_200_OK
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.json()['tokens']['access']}")
    return client


@pytest.fixture
def booking_env(db):
    user_model = get_user_model()
    user1 = user_model.objects.create_user(
        email='booker1@example.com',
        password='EventEase#2026',
        full_name='Booker One',
    )
    user2 = user_model.objects.create_user(
        email='booker2@example.com',
        password='EventEase#2026',
        full_name='Booker Two',
    )
    org_user = user_model.objects.create_user(
        email='bk-org@example.com',
        password='EventEase#2026',
        full_name='Booking Org',
        role=user_model.Role.ORGANIZER,
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='LiveNation India',
        slug='livenation-india',
    )
    category = EventCategory.objects.create(name='Concerts', slug='concerts')
    start = timezone.now() + timedelta(days=7)
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='Arena Live 2026',
        slug='arena-live-2026',
        description='Grand concert.',
        venue_name='DY Patil Stadium',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=4),
        capacity=500,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    vip = TicketType.objects.create(
        event=event,
        name='VIP',
        price_paise=250000,
        total_quantity=10,
        max_per_booking=5,
    )
    general = TicketType.objects.create(
        event=event,
        name='General',
        price_paise=100000,
        total_quantity=20,
        max_per_booking=10,
    )
    return {
        'user1': user1,
        'user2': user2,
        'event': event,
        'vip': vip,
        'general': general,
    }


@pytest.mark.django_db
def test_booking_history_requires_auth_and_scopes_to_current_user(booking_env):
    anon = APIClient()
    assert anon.get('/api/bookings/').status_code == status.HTTP_401_UNAUTHORIZED

    booking1 = Booking.objects.create(
        user=booking_env['user1'],
        event=booking_env['event'],
        booking_reference='EVT-HIST-001',
        status=Booking.Status.CONFIRMED,
        total_quantity=2,
        total_amount_paise=500000,
    )
    BookingItem.objects.create(
        booking=booking1,
        ticket_type=booking_env['vip'],
        quantity=2,
        unit_price_paise=250000,
        subtotal_paise=500000,
    )
    Booking.objects.create(
        user=booking_env['user2'],
        event=booking_env['event'],
        booking_reference='EVT-HIST-002',
        status=Booking.Status.PENDING,
        total_quantity=1,
        total_amount_paise=100000,
    )

    client = _auth_client(booking_env['user1'].email)
    resp = client.get('/api/bookings/')
    assert resp.status_code == status.HTTP_200_OK
    data = resp.json()
    assert len(data) == 1
    assert data[0]['booking_reference'] == 'EVT-HIST-001'
    assert data[0]['items'][0]['ticket_type_name'] == 'VIP'


@pytest.mark.django_db
def test_successful_reservation_calculates_backend_price_and_reserves_inventory(booking_env):
    client = _auth_client(booking_env['user1'].email)
    payload = {
        'event_id': booking_env['event'].id,
        'status': 'CONFIRMED',
        'total_amount_paise': 1,
        'items': [
            {
                'ticket_type_id': booking_env['vip'].id,
                'quantity': 2,
                'unit_price_paise': 1,
            },
            {
                'ticket_type_id': booking_env['general'].id,
                'quantity': 3,
                'unit_price_paise': 1,
            },
        ],
    }

    resp = client.post('/api/bookings/', payload, format='json')
    assert resp.status_code == status.HTTP_201_CREATED
    data = resp.json()
    assert data['status'] == Booking.Status.PENDING
    assert data['total_quantity'] == 5
    # 2 * 250000 + 3 * 100000 = 800000 paise
    assert data['total_amount_paise'] == 800000
    assert data['expires_at'] is not None

    booking_env['vip'].refresh_from_db()
    booking_env['general'].refresh_from_db()
    assert booking_env['vip'].reserved_quantity == 2
    assert booking_env['vip'].available_quantity == 8
    assert booking_env['general'].reserved_quantity == 3
    assert booking_env['general'].available_quantity == 17


@pytest.mark.django_db
def test_insufficient_ticket_inventory_rejects_booking_without_mutation(booking_env):
    booking_env['vip'].total_quantity = 2
    booking_env['vip'].save()

    client = _auth_client(booking_env['user1'].email)
    resp = client.post(
        '/api/bookings/',
        {
            'event_id': booking_env['event'].id,
            'items': [{'ticket_type_id': booking_env['vip'].id, 'quantity': 3}],
        },
        format='json',
    )
    assert resp.status_code == status.HTTP_400_BAD_REQUEST
    booking_env['vip'].refresh_from_db()
    assert booking_env['vip'].reserved_quantity == 0
    assert Booking.objects.count() == 0


@pytest.mark.django_db(transaction=True)
def test_concurrent_users_booking_simultaneously_prevents_overselling(db):
    user_model = get_user_model()
    u1 = user_model.objects.create_user(
        email='conc1@example.com',
        password='EventEase#2026',
        full_name='Conc 1',
    )
    u2 = user_model.objects.create_user(
        email='conc2@example.com',
        password='EventEase#2026',
        full_name='Conc 2',
    )
    org_user = user_model.objects.create_user(
        email='conc-org@example.com',
        password='EventEase#2026',
        full_name='Conc Org',
        role=user_model.Role.ORGANIZER,
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Conc Events',
        slug='conc-events',
    )
    category = EventCategory.objects.create(name='Shows', slug='shows')
    start = timezone.now() + timedelta(days=5)
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='Limited Seats',
        slug='limited-seats',
        description='Only 3 seats.',
        venue_name='Small Hall',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=2),
        capacity=10,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    vip = TicketType.objects.create(
        event=event,
        name='Front Row',
        price_paise=150000,
        total_quantity=3,
        max_per_booking=2,
    )

    def _book(email):
        connections.close_all()
        try:
            client = _auth_client(email)
            return client.post(
                '/api/bookings/',
                {
                    'event_id': event.id,
                    'items': [{'ticket_type_id': vip.id, 'quantity': 2}],
                },
                format='json',
            ).status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(_book, [u1.email, u2.email]))

    assert sorted(statuses) == [status.HTTP_201_CREATED, status.HTTP_400_BAD_REQUEST]
    vip.refresh_from_db()
    assert vip.reserved_quantity == 2
    assert vip.available_quantity == 1
    assert Booking.objects.filter(event=event).count() == 1


@pytest.mark.django_db
def test_expired_reservation_releases_inventory(booking_env):
    booking_env['vip'].total_quantity = 2
    booking_env['vip'].reserved_quantity = 2
    booking_env['vip'].save()

    expired_booking = Booking.objects.create(
        user=booking_env['user1'],
        event=booking_env['event'],
        booking_reference='EVT-EXP-001',
        status=Booking.Status.PENDING,
        total_quantity=2,
        total_amount_paise=500000,
        expires_at=timezone.now() - timedelta(minutes=5),
    )
    BookingItem.objects.create(
        booking=expired_booking,
        ticket_type=booking_env['vip'],
        quantity=2,
        unit_price_paise=250000,
        subtotal_paise=500000,
    )

    # Another user books after expiry — expired hold must be released automatically
    client2 = _auth_client(booking_env['user2'].email)
    resp = client2.post(
        '/api/bookings/',
        {
            'event_id': booking_env['event'].id,
            'items': [{'ticket_type_id': booking_env['vip'].id, 'quantity': 2}],
        },
        format='json',
    )
    assert resp.status_code == status.HTTP_201_CREATED

    expired_booking.refresh_from_db()
    assert expired_booking.status == Booking.Status.EXPIRED
    booking_env['vip'].refresh_from_db()
    assert booking_env['vip'].reserved_quantity == 2
    assert booking_env['vip'].available_quantity == 0


@pytest.mark.django_db
def test_duplicate_booking_requests_with_idempotency_key(booking_env):
    client = _auth_client(booking_env['user1'].email)
    payload = {
        'event_id': booking_env['event'].id,
        'idempotency_key': 'req-dup-001',
        'items': [{'ticket_type_id': booking_env['vip'].id, 'quantity': 2}],
    }

    first = client.post('/api/bookings/', payload, format='json')
    second = client.post('/api/bookings/', payload, format='json')

    assert first.status_code == status.HTTP_201_CREATED
    assert second.status_code == status.HTTP_200_OK
    assert first.json()['id'] == second.json()['id']
    assert Booking.objects.count() == 1
    booking_env['vip'].refresh_from_db()
    assert booking_env['vip'].reserved_quantity == 2


@pytest.mark.django_db
def test_invalid_quantities_and_cancel_reservation(booking_env):
    client = _auth_client(booking_env['user1'].email)

    for bad_qty in (0, -2, 6):  # 6 > max_per_booking (5)
        resp = client.post(
            '/api/bookings/',
            {
                'event_id': booking_env['event'].id,
                'items': [{'ticket_type_id': booking_env['vip'].id, 'quantity': bad_qty}],
            },
            format='json',
        )
        assert resp.status_code == status.HTTP_400_BAD_REQUEST

    empty_items = client.post(
        '/api/bookings/',
        {'event_id': booking_env['event'].id, 'items': []},
        format='json',
    )
    assert empty_items.status_code == status.HTTP_400_BAD_REQUEST

    created = client.post(
        '/api/bookings/',
        {
            'event_id': booking_env['event'].id,
            'items': [{'ticket_type_id': booking_env['vip'].id, 'quantity': 2}],
        },
        format='json',
    )
    assert created.status_code == status.HTTP_201_CREATED
    booking_id = created.json()['id']

    cancel_resp = client.post(f'/api/bookings/{booking_id}/cancel/')
    assert cancel_resp.status_code == status.HTTP_200_OK
    assert cancel_resp.json()['status'] == Booking.Status.CANCELLED
    booking_env['vip'].refresh_from_db()
    assert booking_env['vip'].reserved_quantity == 0
