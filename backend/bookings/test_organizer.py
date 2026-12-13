from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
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
def org_analytics_env(db):
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='oa-cust@example.com',
        password='EventEase#2026',
        full_name='Cust One',
        role=user_model.Role.CUSTOMER,
    )
    org1_user = user_model.objects.create_user(
        email='oa-org1@example.com',
        password='EventEase#2026',
        full_name='Org One',
        role=user_model.Role.ORGANIZER,
    )
    org2_user = user_model.objects.create_user(
        email='oa-org2@example.com',
        password='EventEase#2026',
        full_name='Org Two',
        role=user_model.Role.ORGANIZER,
    )
    org1 = OrganizerProfile.objects.create(
        user=org1_user,
        organization_name='Org1 Live',
        slug='org1-live',
    )
    org2 = OrganizerProfile.objects.create(
        user=org2_user,
        organization_name='Org2 Live',
        slug='org2-live',
    )
    cat = EventCategory.objects.create(name='Music', slug='music-oa')
    start = timezone.now() + timedelta(days=10)

    ev1_pub = Event.objects.create(
        organizer=org1,
        category=cat,
        title='Org1 Published Concert',
        slug='org1-pub-concert',
        description='Published event.',
        venue_name='Arena',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    ev1_pend = Event.objects.create(
        organizer=org1,
        category=cat,
        title='Org1 Pending Meetup',
        slug='org1-pend-meetup',
        description='Pending event.',
        venue_name='Hub',
        city='Pune',
        start_datetime=start + timedelta(days=2),
        end_datetime=start + timedelta(days=2, hours=3),
        capacity=50,
        approval_status=Event.ApprovalStatus.PENDING,
        is_published=False,
    )
    ev2_pub = Event.objects.create(
        organizer=org2,
        category=cat,
        title='Org2 Secret Concert',
        slug='org2-secret-concert',
        description='Another organizer event.',
        venue_name='Dome',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=200,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )

    tt1 = TicketType.objects.create(
        event=ev1_pub,
        name='VIP',
        price_paise=200000,
        total_quantity=50,
        sold_quantity=2,
        reserved_quantity=1,
    )
    tt2 = TicketType.objects.create(
        event=ev2_pub,
        name='Gold',
        price_paise=500000,
        total_quantity=100,
        sold_quantity=5,
    )

    b1_conf = Booking.objects.create(
        user=customer,
        event=ev1_pub,
        booking_reference='EVT-OA-001',
        status=Booking.Status.CONFIRMED,
        total_quantity=2,
        total_amount_paise=400000,
        confirmed_at=timezone.now(),
    )
    BookingItem.objects.create(
        booking=b1_conf,
        ticket_type=tt1,
        quantity=2,
        unit_price_paise=200000,
        subtotal_paise=400000,
    )
    b1_pend = Booking.objects.create(
        user=customer,
        event=ev1_pub,
        booking_reference='EVT-OA-002',
        status=Booking.Status.PENDING,
        total_quantity=1,
        total_amount_paise=200000,
        expires_at=timezone.now() + timedelta(minutes=10),
    )
    BookingItem.objects.create(
        booking=b1_pend,
        ticket_type=tt1,
        quantity=1,
        unit_price_paise=200000,
        subtotal_paise=200000,
    )
    b2_conf = Booking.objects.create(
        user=customer,
        event=ev2_pub,
        booking_reference='EVT-OA-999',
        status=Booking.Status.CONFIRMED,
        total_quantity=5,
        total_amount_paise=2500000,
        confirmed_at=timezone.now(),
    )
    BookingItem.objects.create(
        booking=b2_conf,
        ticket_type=tt2,
        quantity=5,
        unit_price_paise=500000,
        subtotal_paise=2500000,
    )

    return {
        'customer': customer,
        'org1_user': org1_user,
        'org2_user': org2_user,
        'ev1_pub': ev1_pub,
        'ev1_pend': ev1_pend,
        'ev2_pub': ev2_pub,
        'b1_conf': b1_conf,
        'b2_conf': b2_conf,
    }


@pytest.mark.django_db
def test_organizer_analytics_and_booking_list_permissions_and_isolation(org_analytics_env):
    anon = APIClient()
    assert anon.get('/api/bookings/organizer/analytics/').status_code == status.HTTP_401_UNAUTHORIZED
    assert anon.get('/api/bookings/organizer/').status_code == status.HTTP_401_UNAUTHORIZED

    cust_client = _auth_client(org_analytics_env['customer'].email)
    assert (
        cust_client.get('/api/bookings/organizer/analytics/').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert cust_client.get('/api/bookings/organizer/').status_code == status.HTTP_403_FORBIDDEN

    org1_client = _auth_client(org_analytics_env['org1_user'].email)
    analytics_resp = org1_client.get('/api/bookings/organizer/analytics/')
    assert analytics_resp.status_code == status.HTTP_200_OK
    data = analytics_resp.json()

    assert data['summary']['total_events'] == 2
    assert data['summary']['published_events'] == 1
    assert data['summary']['pending_events'] == 1
    assert data['summary']['total_bookings'] == 2
    assert data['summary']['confirmed_bookings'] == 1
    assert data['summary']['total_tickets_sold'] == 2
    assert data['summary']['total_revenue_paise'] == 400000
    assert len(data['revenue_by_event']) == 2
    assert len(data['sales_report']) == 1
    assert data['sales_report'][0]['ticket_type_name'] == 'VIP'

    bookings_resp = org1_client.get('/api/bookings/organizer/')
    assert bookings_resp.status_code == status.HTTP_200_OK
    refs = {b['booking_reference'] for b in bookings_resp.json()}
    assert refs == {'EVT-OA-001', 'EVT-OA-002'}
    assert 'EVT-OA-999' not in refs

    # Filtering by another organizer's event must be forbidden
    forbidden_filter = org1_client.get(
        f"/api/bookings/organizer/?event_id={org_analytics_env['ev2_pub'].id}"
    )
    assert forbidden_filter.status_code == status.HTTP_403_FORBIDDEN
