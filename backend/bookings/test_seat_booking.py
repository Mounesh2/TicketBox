from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
import hashlib
import hmac

import pytest
from django.contrib.auth import get_user_model
from django.db import connections
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingSeat, Payment
from bookings.services import release_expired_reservations
from events.models import Event, EventCategory, Seat, SeatSection, TicketType
from tickets.models import Ticket
from tickets.services import generate_ticket_pdf


TEST_RZP_SETTINGS = {
    'RAZORPAY_KEY_ID': 'rzp_test_seat_key123',
    'RAZORPAY_KEY_SECRET': 'rzp_test_seat_secret_456',
    'RAZORPAY_WEBHOOK_SECRET': 'rzp_test_seat_wh_789',
}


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


def _sign_checkout(order_id: str, payment_id: str, secret: str) -> str:
    msg = f'{order_id}|{payment_id}'.encode('utf-8')
    return hmac.new(secret.encode('utf-8'), msg, hashlib.sha256).hexdigest()


@pytest.fixture
def seated_booking_env(db):
    user_model = get_user_model()
    org_user = user_model.objects.create_user(
        email='sb-org@example.com',
        password='EventEase#2026',
        full_name='SB Organizer',
        role=user_model.Role.ORGANIZER,
    )
    buyer1 = user_model.objects.create_user(
        email='sb-buyer1@example.com',
        password='EventEase#2026',
        full_name='Buyer Alpha',
    )
    buyer2 = user_model.objects.create_user(
        email='sb-buyer2@example.com',
        password='EventEase#2026',
        full_name='Buyer Beta',
    )
    admin = user_model.objects.create_superuser(
        email='sb-admin@example.com',
        password='EventEase#2026',
        full_name='SB Admin',
    )
    org = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Arena Live',
        slug='arena-live-sb',
    )
    cat = EventCategory.objects.create(name='Shows', slug='shows-sb')
    start = timezone.now() + timedelta(days=10)
    event = Event.objects.create(
        organizer=org,
        category=cat,
        title='BookMyShow Live Gala',
        slug='bms-live-gala',
        description='Seated concert experience.',
        venue_name='Jio World Theatre',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=4),
        capacity=50,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    org_client = _auth_client(org_user.email)
    resp = org_client.post(
        f'/api/events/organizer/{event.id}/seating/',
        {
            'venue_type': 'concert',
            'stage_label': 'STAGE',
            'sections': [
                {
                    'name': 'VIP Section',
                    'category_name': 'VIP',
                    'price_paise': 299900,
                    'max_per_booking': 5,
                    'rows': ['A'],
                    'seats_per_row': 5,
                },
                {
                    'name': 'Economy Section',
                    'category_name': 'Economy',
                    'price_paise': 99900,
                    'max_per_booking': 6,
                    'rows': ['B'],
                    'seats_per_row': 5,
                },
            ],
        },
        format='json',
    )
    assert resp.status_code == status.HTTP_200_OK
    event.refresh_from_db()
    return {
        'org_user': org_user,
        'buyer1': buyer1,
        'buyer2': buyer2,
        'admin': admin,
        'event': event,
    }


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_seat_reservation_10_min_pricing_razorpay_and_pdf_tickets(seated_booking_env, monkeypatch):
    buyer_client = _auth_client(seated_booking_env['buyer1'].email)
    admin_client = _auth_client(seated_booking_env['admin'].email)
    event = seated_booking_env['event']

    seat_a1 = Seat.objects.get(event=event, seat_label='A1')
    seat_b2 = Seat.objects.get(event=event, seat_label='B2')
    seat_a3 = Seat.objects.get(event=event, seat_label='A3')
    seat_a3.status = Seat.Status.UNAVAILABLE
    seat_a3.save(update_fields=['status'])

    # Unavailable seat must be rejected
    bad_resp = buyer_client.post(
        '/api/bookings/',
        {'event_id': event.id, 'seat_ids': [seat_a3.id]},
        format='json',
    )
    assert bad_resp.status_code == status.HTTP_400_BAD_REQUEST

    # Reserve VIP A1 (₹2,999) + Economy B2 (₹999) -> backend ignores tampered price/total
    before = timezone.now()
    res_resp = buyer_client.post(
        '/api/bookings/',
        {
            'event_id': event.id,
            'seat_ids': [seat_a1.id, seat_b2.id],
            'total_amount_paise': 1,
            'idempotency_key': 'seat-idem-001',
        },
        format='json',
    )
    assert res_resp.status_code == status.HTTP_201_CREATED
    booking_data = res_resp.json()
    assert booking_data['status'] == Booking.Status.PENDING
    assert booking_data['total_quantity'] == 2
    assert booking_data['total_amount_paise'] == 299900 + 99900
    assert {s['seat_label'] for s in booking_data['seats']} == {'A1', 'B2'}

    booking = Booking.objects.get(pk=booking_data['id'])
    # Verify 10-minute reservation hold window
    hold_seconds = (booking.expires_at - before).total_seconds()
    assert 580 <= hold_seconds <= 620

    seat_a1.refresh_from_db()
    seat_b2.refresh_from_db()
    assert seat_a1.status == Seat.Status.RESERVED
    assert seat_b2.status == Seat.Status.RESERVED

    # Idempotent replay returns same 200 OK booking
    replay_resp = buyer_client.post(
        '/api/bookings/',
        {
            'event_id': event.id,
            'seat_ids': [seat_a1.id, seat_b2.id],
            'idempotency_key': 'seat-idem-001',
        },
        format='json',
    )
    assert replay_resp.status_code == status.HTTP_200_OK
    assert replay_resp.json()['id'] == booking.id

    # Razorpay order & verification confirms booking, marks seats BOOKED, issues seat PDFs
    class FakeOrderApi:
        def create(self, payload):
            return {'id': 'order_seat_test_001', 'amount': payload['amount'], 'currency': 'INR'}

    class FakeClient:
        order = FakeOrderApi()

    monkeypatch.setattr('bookings.payment_services.razorpay.Client', lambda auth: FakeClient())
    order_resp = buyer_client.post('/api/payments/orders/', {'booking_id': booking.id}, format='json')
    assert order_resp.status_code == status.HTTP_201_CREATED
    assert order_resp.json()['amount_paise'] == 399800

    pay_id = 'pay_seat_test_001'
    sig = _sign_checkout('order_seat_test_001', pay_id, TEST_RZP_SETTINGS['RAZORPAY_KEY_SECRET'])
    verify_resp = buyer_client.post(
        '/api/payments/verify/',
        {
            'razorpay_order_id': 'order_seat_test_001',
            'razorpay_payment_id': pay_id,
            'razorpay_signature': sig,
        },
        format='json',
    )
    assert verify_resp.status_code == status.HTTP_200_OK
    assert verify_resp.json()['status'] == Booking.Status.CONFIRMED

    seat_a1.refresh_from_db()
    seat_b2.refresh_from_db()
    assert seat_a1.status == Seat.Status.BOOKED
    assert seat_b2.status == Seat.Status.BOOKED

    tickets = list(Ticket.objects.filter(booking=booking).order_by('seat_label'))
    assert len(tickets) == 2
    assert tickets[0].seat_label == 'A1'
    assert tickets[0].section_name == 'VIP Section'
    assert tickets[0].row_label == 'A'
    assert tickets[0].seat_number == 1

    pdf_text = generate_ticket_pdf(tickets[0]).decode('latin-1', errors='ignore')
    assert 'VIP Section' in pdf_text
    assert 'A1' in pdf_text
    assert booking.booking_reference in pdf_text

    # Admin cancellation releases booked seats back to available
    cancel_resp = admin_client.post(f'/api/bookings/admin/{booking.id}/cancel/')
    assert cancel_resp.status_code == status.HTTP_200_OK
    seat_a1.refresh_from_db()
    seat_b2.refresh_from_db()
    assert seat_a1.status == Seat.Status.AVAILABLE
    assert seat_b2.status == Seat.Status.AVAILABLE
    assert not BookingSeat.objects.filter(booking=booking, is_active=True).exists()


@pytest.mark.django_db
def test_expired_seat_reservation_releases_seats(seated_booking_env):
    buyer1_client = _auth_client(seated_booking_env['buyer1'].email)
    buyer2_client = _auth_client(seated_booking_env['buyer2'].email)
    event = seated_booking_env['event']
    seat_a2 = Seat.objects.get(event=event, seat_label='A2')

    res_resp = buyer1_client.post(
        '/api/bookings/',
        {'event_id': event.id, 'seat_ids': [seat_a2.id]},
        format='json',
    )
    assert res_resp.status_code == status.HTTP_201_CREATED
    booking = Booking.objects.get(pk=res_resp.json()['id'])

    # Force expiry 1 minute into the past
    booking.expires_at = timezone.now() - timedelta(minutes=1)
    booking.save(update_fields=['expires_at'])

    released = release_expired_reservations(event_id=event.id)
    assert released == 1

    seat_a2.refresh_from_db()
    booking.refresh_from_db()
    assert booking.status == Booking.Status.EXPIRED
    assert seat_a2.status == Seat.Status.AVAILABLE

    # Buyer 2 can now reserve A2 cleanly
    res2 = buyer2_client.post(
        '/api/bookings/',
        {'event_id': event.id, 'seat_ids': [seat_a2.id]},
        format='json',
    )
    assert res2.status_code == status.HTTP_201_CREATED


@pytest.mark.django_db(transaction=True)
def test_concurrent_seat_reservations_prevent_double_booking(seated_booking_env):
    event = seated_booking_env['event']
    seat_a4 = Seat.objects.get(event=event, seat_label='A4')
    seat_a5 = Seat.objects.get(event=event, seat_label='A5')

    def reserve_for(email):
        connections.close_all()
        try:
            client = _auth_client(email)
            resp = client.post(
                '/api/bookings/',
                {'event_id': event.id, 'seat_ids': [seat_a4.id, seat_a5.id]},
                format='json',
            )
            return resp.status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(
            pool.map(
                reserve_for,
                [seated_booking_env['buyer1'].email, seated_booking_env['buyer2'].email],
            )
        )

    assert sorted(results) == [status.HTTP_201_CREATED, status.HTTP_400_BAD_REQUEST]
    assert BookingSeat.objects.filter(seat=seat_a4, is_active=True).count() == 1
    assert BookingSeat.objects.filter(seat=seat_a5, is_active=True).count() == 1


@pytest.mark.django_db
def test_seated_event_rejects_booking_without_seat_ids(seated_booking_env):
    buyer_client = _auth_client(seated_booking_env['buyer1'].email)
    event = seated_booking_env['event']
    vip_tier = TicketType.objects.get(event=event, name='VIP')

    # Unseated general-admission payload must be rejected when event has seat map
    resp = buyer_client.post(
        '/api/bookings/',
        {'event_id': event.id, 'items': [{'ticket_type_id': vip_tier.id, 'quantity': 1}]},
        format='json',
    )
    assert resp.status_code == status.HTTP_400_BAD_REQUEST
    assert 'seat_ids' in resp.json()
    assert Booking.objects.filter(event=event).count() == 0

    # Even if has_seat_map flag is stale/False in DB, active Seat/SeatSection rows enforce seat selection
    event.has_seat_map = False
    event.save(update_fields=['has_seat_map'])

    detail_resp = buyer_client.get(f'/api/events/{event.id}/')
    assert detail_resp.status_code == status.HTTP_200_OK
    assert detail_resp.json()['has_seat_map'] is True

    stale_flag_resp = buyer_client.post(
        '/api/bookings/',
        {'event_id': event.id, 'items': [{'ticket_type_id': vip_tier.id, 'quantity': 1}]},
        format='json',
    )
    assert stale_flag_resp.status_code == status.HTTP_400_BAD_REQUEST
    assert 'seat_ids' in stale_flag_resp.json()
    assert Booking.objects.filter(event=event).count() == 0
