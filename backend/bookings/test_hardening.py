from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import connections
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, PromoCode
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
def promo_csv_env(db):
    user_model = get_user_model()
    org1_user = user_model.objects.create_user(
        email='promo-org1@example.com',
        password='EventEase#2026',
        full_name='Org One',
        role=user_model.Role.ORGANIZER,
    )
    org2_user = user_model.objects.create_user(
        email='promo-org2@example.com',
        password='EventEase#2026',
        full_name='Org Two',
        role=user_model.Role.ORGANIZER,
    )
    buyer1 = user_model.objects.create_user(
        email='promo-buyer1@example.com',
        password='EventEase#2026',
        full_name='Buyer One',
    )
    buyer2 = user_model.objects.create_user(
        email='promo-buyer2@example.com',
        password='EventEase#2026',
        full_name='Buyer Two',
    )
    org1 = OrganizerProfile.objects.create(user=org1_user, organization_name='Org One Live', slug='org-one-live')
    org2 = OrganizerProfile.objects.create(user=org2_user, organization_name='Org Two Live', slug='org-two-live')
    cat = EventCategory.objects.create(name='Festivals', slug='festivals-promo')
    start = timezone.now() + timedelta(days=7)

    ev1 = Event.objects.create(
        organizer=org1,
        category=cat,
        title='Sonic Fest Mumbai',
        slug='sonic-fest-mumbai',
        description='Music festival.',
        venue_name='Mahalaxmi',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=5),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    tt1 = TicketType.objects.create(event=ev1, name='GA Pass', price_paise=100000, total_quantity=100)

    ev2 = Event.objects.create(
        organizer=org2,
        category=cat,
        title='Rival Expo Delhi',
        slug='rival-expo-delhi',
        description='Other org event.',
        venue_name='Pragati Maidan',
        city='Delhi',
        start_datetime=start,
        end_datetime=start + timedelta(hours=5),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    tt2 = TicketType.objects.create(event=ev2, name='Entry', price_paise=50000, total_quantity=100)

    return {
        'org1_user': org1_user,
        'org2_user': org2_user,
        'buyer1': buyer1,
        'buyer2': buyer2,
        'org1': org1,
        'org2': org2,
        'ev1': ev1,
        'tt1': tt1,
        'ev2': ev2,
        'tt2': tt2,
    }


@pytest.mark.django_db(transaction=True)
def test_promo_code_validation_and_atomic_usage_limit(promo_csv_env):
    org1_client = _auth_client(promo_csv_env['org1_user'].email)
    org2_client = _auth_client(promo_csv_env['org2_user'].email)
    buyer1_client = _auth_client(promo_csv_env['buyer1'].email)
    buyer2_client = _auth_client(promo_csv_env['buyer2'].email)

    ev1 = promo_csv_env['ev1']
    tt1 = promo_csv_env['tt1']

    # Customer cannot create promo code
    cust_denied = buyer1_client.post(
        '/api/bookings/organizer/promo-codes/',
        {'code': 'HACK50', 'discount_type': 'PERCENT', 'discount_value': 50},
        format='json',
    )
    assert cust_denied.status_code == status.HTTP_403_FORBIDDEN

    # Organizer 1 creates 20% promo code with max_uses=1
    create_resp = org1_client.post(
        '/api/bookings/organizer/promo-codes/',
        {
            'event': ev1.id,
            'code': 'early20',
            'discount_type': 'PERCENT',
            'discount_value': 20,
            'max_uses': 1,
        },
        format='json',
    )
    assert create_resp.status_code == status.HTTP_201_CREATED
    promo_id = create_resp.json()['id']
    assert create_resp.json()['code'] == 'EARLY20'

    # Cross-organizer edit blocked
    cross_patch = org2_client.patch(
        f'/api/bookings/organizer/promo-codes/{promo_id}/',
        {'is_active': False},
        format='json',
    )
    assert cross_patch.status_code == status.HTTP_403_FORBIDDEN

    # Preview validation returns exact server-computed integer paise discount
    preview_resp = buyer1_client.post(
        '/api/bookings/promo-codes/validate/',
        {'event_id': ev1.id, 'code': 'EARLY20', 'subtotal_paise': 100000},
        format='json',
    )
    assert preview_resp.status_code == status.HTTP_200_OK
    assert preview_resp.json()['discount_paise'] == 20000
    assert preview_resp.json()['final_subtotal_paise'] == 80000

    # Concurrent bookings competing for the final 1 promo use -> exactly 1 succeeds!
    def attempt_booking(user_email, key):
        try:
            client = _auth_client(user_email)
            return client.post(
                '/api/bookings/',
                {
                    'event_id': ev1.id,
                    'items': [{'ticket_type_id': tt1.id, 'quantity': 1}],
                    'promo_code': 'EARLY20',
                    'idempotency_key': key,
                },
                format='json',
            )
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(attempt_booking, promo_csv_env['buyer1'].email, 'promo-race-1')
        f2 = pool.submit(attempt_booking, promo_csv_env['buyer2'].email, 'promo-race-2')
        r1 = f1.result()
        r2 = f2.result()

    statuses = sorted([r1.status_code, r2.status_code])
    assert statuses == [status.HTTP_201_CREATED, status.HTTP_400_BAD_REQUEST]
    winner = r1 if r1.status_code == status.HTTP_201_CREATED else r2
    assert winner.json()['discount_paise'] == 20000
    assert winner.json()['total_amount_paise'] == 80000
    assert winner.json()['promo_code_text'] == 'EARLY20'

    promo = PromoCode.objects.get(pk=promo_id)
    assert promo.used_count == 1

    # Cancelling the pending reservation releases the promo usage count cleanly
    winner_client = buyer1_client if winner is r1 else buyer2_client
    cancel_resp = winner_client.post(f"/api/bookings/{winner.json()['id']}/cancel/")
    assert cancel_resp.status_code == status.HTTP_200_OK
    promo.refresh_from_db()
    assert promo.used_count == 0


@pytest.mark.django_db
def test_organizer_csv_sales_export_permissions_and_rows(promo_csv_env):
    org1_client = _auth_client(promo_csv_env['org1_user'].email)
    buyer_client = _auth_client(promo_csv_env['buyer1'].email)

    b1_resp = buyer_client.post(
        '/api/bookings/',
        {
            'event_id': promo_csv_env['ev1'].id,
            'items': [{'ticket_type_id': promo_csv_env['tt1'].id, 'quantity': 2}],
            'idempotency_key': 'csv-bk-1',
        },
        format='json',
    )
    assert b1_resp.status_code == status.HTTP_201_CREATED
    ref1 = b1_resp.json()['booking_reference']

    b2_resp = buyer_client.post(
        '/api/bookings/',
        {
            'event_id': promo_csv_env['ev2'].id,
            'items': [{'ticket_type_id': promo_csv_env['tt2'].id, 'quantity': 1}],
            'idempotency_key': 'csv-bk-2',
        },
        format='json',
    )
    assert b2_resp.status_code == status.HTTP_201_CREATED
    ref2 = b2_resp.json()['booking_reference']

    # Customer cannot export organizer CSV
    cust_export = buyer_client.get('/api/organizer/reports/sales/export/')
    assert cust_export.status_code == status.HTTP_403_FORBIDDEN

    # Cross-organizer event_id filter denied
    cross_export = org1_client.get(
        f"/api/organizer/reports/sales/export/?event_id={promo_csv_env['ev2'].id}"
    )
    assert cross_export.status_code == status.HTTP_403_FORBIDDEN

    # Scoped CSV export succeeds cleanly at both URL prefixes
    csv_resp = org1_client.get('/api/organizer/reports/sales/export/')
    assert csv_resp.status_code == status.HTTP_200_OK
    assert 'text/csv' in csv_resp['Content-Type']
    body = b''.join(csv_resp.streaming_content).decode('utf-8')
    assert 'Booking Ref,Event,Customer Name,Tier/Seats,Quantity,Subtotal INR,Status,Created At' in body
    assert ref1 in body
    assert 'Sonic Fest Mumbai' in body
    assert '2000.00' in body
    assert ref2 not in body

    alias_resp = org1_client.get('/api/bookings/organizer/reports/sales/export/')
    assert alias_resp.status_code == status.HTTP_200_OK


@pytest.mark.django_db
def test_auth_endpoint_rate_limiting_returns_429():
    client = APIClient()
    statuses = []
    for i in range(12):
        resp = client.post(
            '/api/auth/login/',
            {'email': f'nobody-{i}@example.com', 'password': 'WrongPassword#2026'},
            format='json',
        )
        statuses.append(resp.status_code)

    # First 10 pass throttle (returning 401/400), 11th+ hit ScopedRateThrottle (10/min -> 429)
    assert status.HTTP_429_TOO_MANY_REQUESTS in statuses
    assert statuses[:10].count(status.HTTP_429_TOO_MANY_REQUESTS) == 0
