import hashlib
import hmac
import json
from datetime import timedelta
from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem, Payment
from events.models import Event, EventCategory, TicketType
from tickets.models import Ticket

TEST_RZP_SETTINGS = {
    'RAZORPAY_KEY_ID': 'rzp_test_eventease123',
    'RAZORPAY_KEY_SECRET': 'rzp_test_secret_abc123456',
    'RAZORPAY_WEBHOOK_SECRET': 'rzp_webhook_secret_xyz987',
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


def _sign_webhook(raw_body: bytes, secret: str) -> str:
    return hmac.new(secret.encode('utf-8'), raw_body, hashlib.sha256).hexdigest()


@pytest.fixture
def payment_env(db):
    user_model = get_user_model()
    buyer = user_model.objects.create_user(
        email='pay-buyer@example.com',
        password='EventEase#2026',
        full_name='Pay Buyer',
    )
    other_user = user_model.objects.create_user(
        email='pay-other@example.com',
        password='EventEase#2026',
        full_name='Other Buyer',
    )
    org_user = user_model.objects.create_user(
        email='pay-org@example.com',
        password='EventEase#2026',
        full_name='Pay Org',
        role=user_model.Role.ORGANIZER,
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='TicketWave',
        slug='ticketwave',
    )
    category = EventCategory.objects.create(name='Festivals', slug='festivals')
    start = timezone.now() + timedelta(days=7)
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='SoundWave Fest',
        slug='soundwave-fest',
        description='Music fest.',
        venue_name='Bay Grounds',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=5),
        capacity=200,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    vip = TicketType.objects.create(
        event=event,
        name='VIP',
        price_paise=250000,
        total_quantity=10,
        reserved_quantity=2,
        max_per_booking=5,
    )
    booking = Booking.objects.create(
        user=buyer,
        event=event,
        booking_reference='EVT-PAY-0001',
        status=Booking.Status.PENDING,
        total_quantity=2,
        total_amount_paise=500000,
        expires_at=timezone.now() + timedelta(minutes=15),
    )
    BookingItem.objects.create(
        booking=booking,
        ticket_type=vip,
        quantity=2,
        unit_price_paise=250000,
        subtotal_paise=500000,
    )
    return {
        'buyer': buyer,
        'other_user': other_user,
        'event': event,
        'vip': vip,
        'booking': booking,
    }


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_create_order_uses_trusted_booking_amount_and_hides_secret(payment_env):
    client = _auth_client(payment_env['buyer'].email)

    with patch('bookings.payment_services.razorpay.Client') as mock_client_cls:
        mock_client = mock_client_cls.return_value
        mock_client.order.create.return_value = {
            'id': 'order_rzp_test_001',
            'amount': 500000,
            'currency': 'INR',
            'status': 'created',
        }

        resp = client.post(
            '/api/payments/orders/',
            {'booking_id': payment_env['booking'].id, 'amount_paise': 100},
            format='json',
        )

    assert resp.status_code == status.HTTP_201_CREATED
    data = resp.json()
    assert data['razorpay_key_id'] == TEST_RZP_SETTINGS['RAZORPAY_KEY_ID']
    assert data['razorpay_order_id'] == 'order_rzp_test_001'
    assert data['amount_paise'] == 500000
    assert TEST_RZP_SETTINGS['RAZORPAY_KEY_SECRET'] not in json.dumps(data)

    mock_client.order.create.assert_called_once()
    call_payload = mock_client.order.create.call_args.args[0]
    assert call_payload['amount'] == 500000
    assert call_payload['currency'] == 'INR'

    other_client = _auth_client(payment_env['other_user'].email)
    other_resp = other_client.post(
        '/api/payments/orders/',
        {'booking_id': payment_env['booking'].id},
        format='json',
    )
    assert other_resp.status_code == status.HTTP_404_NOT_FOUND


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_verify_checkout_signature_confirms_booking_and_issues_tickets(payment_env):
    payment = Payment.objects.create(
        booking=payment_env['booking'],
        user=payment_env['buyer'],
        amount_paise=500000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id='order_verify_001',
        idempotency_key='idem_order_verify_001',
    )
    payment_id = 'pay_verify_001'
    sig = _sign_checkout(
        'order_verify_001',
        payment_id,
        TEST_RZP_SETTINGS['RAZORPAY_KEY_SECRET'],
    )

    client = _auth_client(payment_env['buyer'].email)
    resp = client.post(
        '/api/payments/verify/',
        {
            'razorpay_order_id': 'order_verify_001',
            'razorpay_payment_id': payment_id,
            'razorpay_signature': sig,
        },
        format='json',
    )
    assert resp.status_code == status.HTTP_200_OK
    assert resp.json()['status'] == Booking.Status.CONFIRMED

    payment.refresh_from_db()
    payment_env['booking'].refresh_from_db()
    payment_env['vip'].refresh_from_db()

    assert payment.status == Payment.Status.SUCCEEDED
    assert payment.provider_payment_id == payment_id
    assert payment_env['booking'].status == Booking.Status.CONFIRMED
    assert payment_env['booking'].confirmed_at is not None
    assert payment_env['vip'].reserved_quantity == 0
    assert payment_env['vip'].sold_quantity == 2
    assert Ticket.objects.filter(booking=payment_env['booking']).count() == 2


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_verify_invalid_signature_rejects_and_leaves_booking_pending(payment_env):
    payment = Payment.objects.create(
        booking=payment_env['booking'],
        user=payment_env['buyer'],
        amount_paise=500000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id='order_badsig_001',
        idempotency_key='idem_order_badsig_001',
    )

    client = _auth_client(payment_env['buyer'].email)
    resp = client.post(
        '/api/payments/verify/',
        {
            'razorpay_order_id': 'order_badsig_001',
            'razorpay_payment_id': 'pay_fake_001',
            'razorpay_signature': 'invalid_signature_hex',
        },
        format='json',
    )
    assert resp.status_code == status.HTTP_400_BAD_REQUEST

    payment.refresh_from_db()
    payment_env['booking'].refresh_from_db()
    payment_env['vip'].refresh_from_db()
    assert payment.status == Payment.Status.PENDING
    assert payment_env['booking'].status == Booking.Status.PENDING
    assert payment_env['vip'].sold_quantity == 0
    assert Ticket.objects.filter(booking=payment_env['booking']).count() == 0


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_failed_payment_records_failure_without_confirming_booking(payment_env):
    payment = Payment.objects.create(
        booking=payment_env['booking'],
        user=payment_env['buyer'],
        amount_paise=500000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id='order_fail_001',
        idempotency_key='idem_order_fail_001',
    )

    client = _auth_client(payment_env['buyer'].email)
    resp = client.post(
        '/api/payments/failed/',
        {
            'razorpay_order_id': 'order_fail_001',
            'razorpay_payment_id': 'pay_failed_001',
            'error_description': 'Payment declined by bank',
        },
        format='json',
    )
    assert resp.status_code == status.HTTP_200_OK

    payment.refresh_from_db()
    payment_env['booking'].refresh_from_db()
    assert payment.status == Payment.Status.FAILED
    assert 'declined' in payment.failure_reason.lower()
    assert payment_env['booking'].status == Booking.Status.PENDING
    assert Ticket.objects.filter(booking=payment_env['booking']).count() == 0


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_webhook_captured_confirms_booking_and_ignores_duplicate_events(payment_env):
    Payment.objects.create(
        booking=payment_env['booking'],
        user=payment_env['buyer'],
        amount_paise=500000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id='order_wh_001',
        idempotency_key='idem_wh_001',
    )
    payload = {
        'event': 'payment.captured',
        'payload': {
            'payment': {
                'entity': {
                    'id': 'pay_wh_001',
                    'order_id': 'order_wh_001',
                    'amount': 500000,
                    'currency': 'INR',
                    'status': 'captured',
                }
            }
        },
    }
    raw_body = json.dumps(payload).encode('utf-8')
    signature = _sign_webhook(raw_body, TEST_RZP_SETTINGS['RAZORPAY_WEBHOOK_SECRET'])

    anon = APIClient()
    first = anon.post(
        '/api/payments/webhook/',
        data=raw_body,
        content_type='application/json',
        HTTP_X_RAZORPAY_SIGNATURE=signature,
        HTTP_X_RAZORPAY_EVENT_ID='evt_wh_unique_001',
    )
    assert first.status_code == status.HTTP_200_OK

    payment_env['booking'].refresh_from_db()
    payment_env['vip'].refresh_from_db()
    assert payment_env['booking'].status == Booking.Status.CONFIRMED
    assert payment_env['vip'].reserved_quantity == 0
    assert payment_env['vip'].sold_quantity == 2
    assert Ticket.objects.filter(booking=payment_env['booking']).count() == 2

    # Duplicate webhook delivery must be ignored idempotently
    duplicate = anon.post(
        '/api/payments/webhook/',
        data=raw_body,
        content_type='application/json',
        HTTP_X_RAZORPAY_SIGNATURE=signature,
        HTTP_X_RAZORPAY_EVENT_ID='evt_wh_unique_001',
    )
    assert duplicate.status_code == status.HTTP_200_OK
    assert duplicate.json()['status'] == 'duplicate_ignored'
    assert Ticket.objects.filter(booking=payment_env['booking']).count() == 2
    payment_env['vip'].refresh_from_db()
    assert payment_env['vip'].sold_quantity == 2


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_webhook_invalid_signature_is_rejected(payment_env):
    Payment.objects.create(
        booking=payment_env['booking'],
        user=payment_env['buyer'],
        amount_paise=500000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id='order_wh_bad_001',
        idempotency_key='idem_wh_bad_001',
    )
    raw_body = json.dumps({'event': 'payment.captured'}).encode('utf-8')

    anon = APIClient()
    resp = anon.post(
        '/api/payments/webhook/',
        data=raw_body,
        content_type='application/json',
        HTTP_X_RAZORPAY_SIGNATURE='wrong_sig',
        HTTP_X_RAZORPAY_EVENT_ID='evt_wh_bad_001',
    )
    assert resp.status_code == status.HTTP_400_BAD_REQUEST
    payment_env['booking'].refresh_from_db()
    assert payment_env['booking'].status == Booking.Status.PENDING


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_webhook_payment_failed_and_late_reconciliation(payment_env):
    # Case 1: payment.failed webhook
    p1 = Payment.objects.create(
        booking=payment_env['booking'],
        user=payment_env['buyer'],
        amount_paise=500000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id='order_wh_fail_001',
        idempotency_key='idem_wh_fail_001',
    )
    fail_payload = {
        'event': 'payment.failed',
        'payload': {
            'payment': {
                'entity': {
                    'id': 'pay_wh_fail_001',
                    'order_id': 'order_wh_fail_001',
                    'error_description': 'Insufficient funds',
                }
            }
        },
    }
    fail_body = json.dumps(fail_payload).encode('utf-8')
    fail_sig = _sign_webhook(fail_body, TEST_RZP_SETTINGS['RAZORPAY_WEBHOOK_SECRET'])

    anon = APIClient()
    fail_resp = anon.post(
        '/api/payments/webhook/',
        data=fail_body,
        content_type='application/json',
        HTTP_X_RAZORPAY_SIGNATURE=fail_sig,
        HTTP_X_RAZORPAY_EVENT_ID='evt_wh_fail_001',
    )
    assert fail_resp.status_code == status.HTTP_200_OK
    p1.refresh_from_db()
    payment_env['booking'].refresh_from_db()
    assert p1.status == Payment.Status.FAILED
    assert payment_env['booking'].status == Booking.Status.PENDING

    # Case 2: Late payment reconciliation after booking expired (inventory still available)
    payment_env['booking'].status = Booking.Status.EXPIRED
    payment_env['booking'].save(update_fields=['status'])
    payment_env['vip'].reserved_quantity = 0
    payment_env['vip'].save(update_fields=['reserved_quantity'])

    Payment.objects.create(
        booking=payment_env['booking'],
        user=payment_env['buyer'],
        amount_paise=500000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id='order_wh_late_001',
        idempotency_key='idem_wh_late_001',
    )
    late_payload = {
        'event': 'payment.captured',
        'payload': {
            'payment': {
                'entity': {
                    'id': 'pay_wh_late_001',
                    'order_id': 'order_wh_late_001',
                    'amount': 500000,
                    'currency': 'INR',
                }
            }
        },
    }
    late_body = json.dumps(late_payload).encode('utf-8')
    late_sig = _sign_webhook(late_body, TEST_RZP_SETTINGS['RAZORPAY_WEBHOOK_SECRET'])

    late_resp = anon.post(
        '/api/payments/webhook/',
        data=late_body,
        content_type='application/json',
        HTTP_X_RAZORPAY_SIGNATURE=late_sig,
        HTTP_X_RAZORPAY_EVENT_ID='evt_wh_late_001',
    )
    assert late_resp.status_code == status.HTTP_200_OK
    payment_env['booking'].refresh_from_db()
    payment_env['vip'].refresh_from_db()
    assert payment_env['booking'].status == Booking.Status.CONFIRMED
    assert payment_env['vip'].sold_quantity == 2
    assert Ticket.objects.filter(booking=payment_env['booking']).count() == 2


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_webhook_rejects_underpaid_amount_mismatch_without_confirming(payment_env):
    Payment.objects.create(
        booking=payment_env['booking'],
        user=payment_env['buyer'],
        amount_paise=500000,
        currency='INR',
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id='order_wh_mismatch_001',
        idempotency_key='idem_wh_mismatch_001',
    )
    mismatch_payload = {
        'event': 'payment.captured',
        'payload': {
            'payment': {
                'entity': {
                    'id': 'pay_wh_mismatch_001',
                    'order_id': 'order_wh_mismatch_001',
                    'amount': 100,
                    'currency': 'INR',
                }
            }
        },
    }
    raw_body = json.dumps(mismatch_payload).encode('utf-8')
    sig = _sign_webhook(raw_body, TEST_RZP_SETTINGS['RAZORPAY_WEBHOOK_SECRET'])

    anon = APIClient()
    resp = anon.post(
        '/api/payments/webhook/',
        data=raw_body,
        content_type='application/json',
        HTTP_X_RAZORPAY_SIGNATURE=sig,
        HTTP_X_RAZORPAY_EVENT_ID='evt_wh_mismatch_001',
    )
    assert resp.status_code == status.HTTP_200_OK
    assert resp.json()['status'] == 'amount_mismatch'
    payment_env['booking'].refresh_from_db()
    assert payment_env['booking'].status == Booking.Status.PENDING
    assert Ticket.objects.filter(booking=payment_env['booking']).count() == 0


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_create_order_handles_razorpay_auth_failure_gracefully(payment_env, monkeypatch):
    import razorpay.errors

    class FailingOrderApi:
        def create(self, payload):
            raise razorpay.errors.BadRequestError('Authentication failed')

    class FailingClient:
        order = FailingOrderApi()

    monkeypatch.setattr('bookings.payment_services.razorpay.Client', lambda auth: FailingClient())

    client = _auth_client(payment_env['buyer'].email)
    resp = client.post(
        '/api/payments/orders/',
        {'booking_id': payment_env['booking'].id},
        format='json',
    )
    assert resp.status_code == status.HTTP_400_BAD_REQUEST
    assert 'RAZORPAY_KEY_ID' in resp.json()['detail']


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_zero_total_booking_auto_confirms_and_issues_tickets(payment_env):
    from bookings.models import PromoCode

    PromoCode.objects.create(
        organizer=payment_env['event'].organizer,
        event=payment_env['event'],
        code='FREE100',
        discount_type=PromoCode.DiscountType.PERCENT,
        discount_value=100,
    )
    client = _auth_client(payment_env['buyer'].email)
    resp = client.post(
        '/api/bookings/',
        {
            'event_id': payment_env['event'].id,
            'items': [{'ticket_type_id': payment_env['vip'].id, 'quantity': 1}],
            'promo_code': 'FREE100',
            'idempotency_key': 'free-100-instant-confirm',
        },
        format='json',
    )
    assert resp.status_code == status.HTTP_201_CREATED
    data = resp.json()
    assert data['total_amount_paise'] == 0
    assert data['status'] == Booking.Status.CONFIRMED
    assert data['confirmed_at'] is not None
    assert data['expires_at'] is None
    assert Ticket.objects.filter(booking_id=data['id']).count() == 1


@override_settings(**TEST_RZP_SETTINGS)
@pytest.mark.django_db
def test_create_order_accepts_discounted_booking_total(payment_env, monkeypatch):
    from bookings.models import PromoCode

    captured_payloads = []

    class FakeOrderApi:
        def create(self, payload):
            captured_payloads.append(payload)
            return {'id': 'order_disc_001', 'amount': payload['amount'], 'currency': 'INR'}

    class FakeClient:
        order = FakeOrderApi()

    monkeypatch.setattr('bookings.payment_services.razorpay.Client', lambda auth: FakeClient())

    PromoCode.objects.create(
        organizer=payment_env['event'].organizer,
        event=payment_env['event'],
        code='SAVE20',
        discount_type=PromoCode.DiscountType.PERCENT,
        discount_value=20,
    )
    client = _auth_client(payment_env['buyer'].email)
    bk_resp = client.post(
        '/api/bookings/',
        {
            'event_id': payment_env['event'].id,
            'items': [{'ticket_type_id': payment_env['vip'].id, 'quantity': 1}],
            'promo_code': 'SAVE20',
            'idempotency_key': 'disc-20-razorpay-order',
        },
        format='json',
    )
    assert bk_resp.status_code == status.HTTP_201_CREATED
    bk = bk_resp.json()
    assert bk['status'] == Booking.Status.PENDING
    assert bk['discount_paise'] == 50000
    assert bk['total_amount_paise'] == 200000

    order_resp = client.post('/api/payments/orders/', {'booking_id': bk['id']}, format='json')
    assert order_resp.status_code == status.HTTP_201_CREATED
    assert order_resp.json()['amount_paise'] == 200000
    assert captured_payloads[0]['amount'] == 200000
