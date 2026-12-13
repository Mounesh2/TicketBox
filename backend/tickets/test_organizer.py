from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem, Payment
from events.models import Event, EventCategory, TicketType
from tickets.models import CheckIn, Ticket
from tickets.services import build_qr_payload, issue_tickets_for_booking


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
def checkin_env(db):
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='ci-cust@example.com',
        password='EventEase#2026',
        full_name='Attendee Meera',
    )
    org1_user = user_model.objects.create_user(
        email='ci-org1@example.com',
        password='EventEase#2026',
        full_name='Org1 Gate',
        role=user_model.Role.ORGANIZER,
    )
    org2_user = user_model.objects.create_user(
        email='ci-org2@example.com',
        password='EventEase#2026',
        full_name='Org2 Gate',
        role=user_model.Role.ORGANIZER,
    )
    org1 = OrganizerProfile.objects.create(
        user=org1_user,
        organization_name='Org1 Gate Co',
        slug='org1-gate-co',
    )
    org2 = OrganizerProfile.objects.create(
        user=org2_user,
        organization_name='Org2 Gate Co',
        slug='org2-gate-co',
    )
    cat = EventCategory.objects.create(name='Tech', slug='tech-ci')
    start = timezone.now() + timedelta(days=3)

    ev1 = Event.objects.create(
        organizer=org1,
        category=cat,
        title='Org1 Tech Conf',
        slug='org1-tech-conf',
        description='Conf 1',
        venue_name='Hall A',
        city='Bengaluru',
        start_datetime=start,
        end_datetime=start + timedelta(hours=6),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    ev2 = Event.objects.create(
        organizer=org2,
        category=cat,
        title='Org2 Tech Conf',
        slug='org2-tech-conf',
        description='Conf 2',
        venue_name='Hall B',
        city='Delhi',
        start_datetime=start,
        end_datetime=start + timedelta(hours=6),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )

    tt1 = TicketType.objects.create(event=ev1, name='Pass', price_paise=100000, total_quantity=50, sold_quantity=1)
    tt2 = TicketType.objects.create(event=ev2, name='Pass', price_paise=100000, total_quantity=50, sold_quantity=1)

    b1 = Booking.objects.create(
        user=customer,
        event=ev1,
        booking_reference='EVT-CI-001',
        status=Booking.Status.CONFIRMED,
        total_quantity=1,
        total_amount_paise=100000,
        confirmed_at=timezone.now(),
    )
    BookingItem.objects.create(
        booking=b1,
        ticket_type=tt1,
        quantity=1,
        unit_price_paise=100000,
        subtotal_paise=100000,
    )
    Payment.objects.create(
        booking=b1,
        user=customer,
        amount_paise=100000,
        status=Payment.Status.SUCCEEDED,
        provider_payment_id='pay_ci_org1_001',
        idempotency_key='idem_ci_org1_001',
        paid_at=timezone.now(),
    )
    b2 = Booking.objects.create(
        user=customer,
        event=ev2,
        booking_reference='EVT-CI-002',
        status=Booking.Status.CONFIRMED,
        total_quantity=1,
        total_amount_paise=100000,
        confirmed_at=timezone.now(),
    )
    BookingItem.objects.create(
        booking=b2,
        ticket_type=tt2,
        quantity=1,
        unit_price_paise=100000,
        subtotal_paise=100000,
    )
    Payment.objects.create(
        booking=b2,
        user=customer,
        amount_paise=100000,
        status=Payment.Status.SUCCEEDED,
        provider_payment_id='pay_ci_org2_002',
        idempotency_key='idem_ci_org2_002',
        paid_at=timezone.now(),
    )

    t1 = issue_tickets_for_booking(b1)[0]
    t2 = issue_tickets_for_booking(b2)[0]
    return {
        'customer': customer,
        'org1_user': org1_user,
        'org2_user': org2_user,
        'ev1': ev1,
        'ev2': ev2,
        't1': t1,
        't2': t2,
    }


@pytest.mark.django_db
def test_organizer_ticket_list_and_checkin_permissions_and_uniqueness(checkin_env):
    cust_client = _auth_client(checkin_env['customer'].email)
    org1_client = _auth_client(checkin_env['org1_user'].email)
    org2_client = _auth_client(checkin_env['org2_user'].email)

    assert cust_client.get('/api/tickets/organizer/').status_code == status.HTTP_403_FORBIDDEN
    assert (
        cust_client.post(
            '/api/tickets/organizer/check-in/',
            {'ticket_code': checkin_env['t1'].ticket_code},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Organizer 1 sees only Org1 tickets
    list_resp = org1_client.get('/api/tickets/organizer/')
    assert list_resp.status_code == status.HTTP_200_OK
    codes = {t['ticket_code'] for t in list_resp.json()}
    assert codes == {checkin_env['t1'].ticket_code}
    assert list_resp.json()[0]['attendee_name'] == 'Attendee Meera'

    # Organizer 1 cannot filter or check-in Organizer 2's ticket
    assert (
        org1_client.get(f"/api/tickets/organizer/?event_id={checkin_env['ev2'].id}").status_code
        == status.HTTP_403_FORBIDDEN
    )
    cross_ci = org1_client.post(
        '/api/tickets/organizer/check-in/',
        {'ticket_code': checkin_env['t2'].ticket_code},
        format='json',
    )
    assert cross_ci.status_code == status.HTTP_403_FORBIDDEN

    # Organizer 1 checks in Org1 ticket via QR payload
    qr_payload = build_qr_payload(checkin_env['t1'])
    ci_resp = org1_client.post(
        '/api/tickets/organizer/check-in/',
        {'qr_token': qr_payload, 'gate_name': 'Gate 1'},
        format='json',
    )
    assert ci_resp.status_code == status.HTTP_201_CREATED
    assert ci_resp.json()['gate_name'] == 'Gate 1'

    checkin_env['t1'].refresh_from_db()
    assert checkin_env['t1'].status == Ticket.Status.USED
    assert CheckIn.objects.filter(ticket=checkin_env['t1']).exists()

    # Duplicate check-in must fail
    dup_ci = org1_client.post(
        '/api/tickets/organizer/check-in/',
        {'ticket_code': checkin_env['t1'].ticket_code},
        format='json',
    )
    assert dup_ci.status_code == status.HTTP_400_BAD_REQUEST

    # Check-ins list returns only Org1 check-ins
    checkins_resp = org1_client.get('/api/tickets/organizer/check-ins/')
    assert checkins_resp.status_code == status.HTTP_200_OK
    assert len(checkins_resp.json()) == 1
    assert org2_client.get('/api/tickets/organizer/check-ins/').json() == []
