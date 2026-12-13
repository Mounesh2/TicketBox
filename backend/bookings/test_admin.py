from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem, Payment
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
def admin_bookings_env(db):
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='ab-cust@example.com',
        password='EventEase#2026',
        full_name='AB Customer',
    )
    org_user = user_model.objects.create_user(
        email='ab-org@example.com',
        password='EventEase#2026',
        full_name='AB Organizer',
        role=user_model.Role.ORGANIZER,
    )
    admin = user_model.objects.create_superuser(
        email='ab-admin@example.com',
        password='EventEase#2026',
        full_name='AB Admin',
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='AB Events',
        slug='ab-events',
    )
    cat = EventCategory.objects.create(name='Expo', slug='expo-ab')
    start = timezone.now() + timedelta(days=8)
    pub_event = Event.objects.create(
        organizer=organizer,
        category=cat,
        title='India Tech Expo',
        slug='india-tech-expo',
        description='Expo',
        venue_name='Pragati Maidan',
        city='Delhi',
        start_datetime=start,
        end_datetime=start + timedelta(hours=5),
        capacity=500,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    Event.objects.create(
        organizer=organizer,
        category=cat,
        title='Pending Expo',
        slug='pending-expo',
        description='Waiting approval',
        venue_name='Hall',
        city='Delhi',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.PENDING,
        is_published=False,
    )
    tt = TicketType.objects.create(
        event=pub_event,
        name='Pass',
        price_paise=150000,
        total_quantity=100,
        sold_quantity=2,
        reserved_quantity=1,
    )
    b_conf = Booking.objects.create(
        user=customer,
        event=pub_event,
        booking_reference='EVT-AB-001',
        status=Booking.Status.CONFIRMED,
        total_quantity=2,
        total_amount_paise=300000,
        confirmed_at=timezone.now(),
    )
    BookingItem.objects.create(
        booking=b_conf,
        ticket_type=tt,
        quantity=2,
        unit_price_paise=150000,
        subtotal_paise=300000,
    )
    Payment.objects.create(
        booking=b_conf,
        user=customer,
        amount_paise=300000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.SUCCEEDED,
        provider_order_id='order_ab_001',
        provider_payment_id='pay_ab_001',
        idempotency_key='idem_ab_001',
    )
    b_pend = Booking.objects.create(
        user=customer,
        event=pub_event,
        booking_reference='EVT-AB-002',
        status=Booking.Status.PENDING,
        total_quantity=1,
        total_amount_paise=150000,
        expires_at=timezone.now() + timedelta(minutes=15),
    )
    BookingItem.objects.create(
        booking=b_pend,
        ticket_type=tt,
        quantity=1,
        unit_price_paise=150000,
        subtotal_paise=150000,
    )
    Payment.objects.create(
        booking=b_pend,
        user=customer,
        amount_paise=150000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.FAILED,
        provider_order_id='order_ab_002',
        idempotency_key='idem_ab_002',
        failure_reason='Declined',
    )
    return {
        'customer': customer,
        'org_user': org_user,
        'admin': admin,
        'tt': tt,
        'b_pend': b_pend,
    }


@pytest.mark.django_db
def test_admin_analytics_and_booking_management_permissions(admin_bookings_env):
    anon = APIClient()
    cust = _auth_client(admin_bookings_env['customer'].email)
    org = _auth_client(admin_bookings_env['org_user'].email)
    admin = _auth_client(admin_bookings_env['admin'].email)

    for endpoint in ('/api/bookings/admin/analytics/', '/api/bookings/admin/'):
        assert anon.get(endpoint).status_code == status.HTTP_401_UNAUTHORIZED
        assert cust.get(endpoint).status_code == status.HTTP_403_FORBIDDEN
        assert org.get(endpoint).status_code == status.HTTP_403_FORBIDDEN

    b_pend_id = admin_bookings_env['b_pend'].id
    assert (
        cust.post(f'/api/bookings/admin/{b_pend_id}/cancel/').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        org.post(f'/api/bookings/admin/{b_pend_id}/cancel/').status_code
        == status.HTTP_403_FORBIDDEN
    )

    analytics = admin.get('/api/bookings/admin/analytics/')
    assert analytics.status_code == status.HTTP_200_OK
    data = analytics.json()
    assert data['summary']['total_customers'] == 1
    assert data['summary']['total_organizers'] == 1
    assert data['summary']['total_events'] == 2
    assert data['summary']['pending_approvals'] == 1
    assert data['summary']['total_bookings'] == 2
    assert data['summary']['total_revenue_paise'] == 300000
    assert data['payment_stats']['succeeded_count'] == 1
    assert data['payment_stats']['failed_count'] == 1
    assert data['payment_stats']['total_captured_paise'] == 300000

    bookings_list = admin.get('/api/bookings/admin/')
    assert bookings_list.status_code == status.HTTP_200_OK
    assert len(bookings_list.json()) == 2

    cancel_resp = admin.post(f'/api/bookings/admin/{b_pend_id}/cancel/')
    assert cancel_resp.status_code == status.HTTP_200_OK
    assert cancel_resp.json()['status'] == Booking.Status.CANCELLED
    admin_bookings_env['tt'].refresh_from_db()
    assert admin_bookings_env['tt'].reserved_quantity == 0
