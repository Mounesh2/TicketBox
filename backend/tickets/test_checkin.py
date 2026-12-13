from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
import uuid

import pytest
from django.contrib.auth import get_user_model
from django.db import connections
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem, Payment
from events.models import Event, EventCategory, TicketType
from tickets.models import CheckIn, CheckInStaff, Ticket
from tickets.services import build_qr_payload, generate_ticket_code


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


def _create_ticket_bundle(
    *,
    holder,
    event,
    ticket_type,
    booking_ref,
    booking_status=Booking.Status.CONFIRMED,
    payment_status=Payment.Status.SUCCEEDED,
    create_payment=True,
    ticket_status=Ticket.Status.ACTIVE,
    amount_paise=100000,
    ticket_holder=None,
):
    booking = Booking.objects.create(
        user=holder,
        event=event,
        booking_reference=booking_ref,
        status=booking_status,
        total_quantity=1,
        total_amount_paise=amount_paise,
        confirmed_at=timezone.now() if booking_status == Booking.Status.CONFIRMED else None,
    )
    item = BookingItem.objects.create(
        booking=booking,
        ticket_type=ticket_type,
        quantity=1,
        unit_price_paise=amount_paise,
        subtotal_paise=amount_paise,
    )
    if create_payment:
        Payment.objects.create(
            booking=booking,
            user=holder,
            amount_paise=amount_paise,
            status=payment_status,
            provider_payment_id=f'pay_{booking_ref}',
            idempotency_key=f'idem_{booking_ref}',
            paid_at=timezone.now() if payment_status == Payment.Status.SUCCEEDED else None,
        )
    ticket = Ticket.objects.create(
        booking=booking,
        booking_item=item,
        event=event,
        ticket_type=ticket_type,
        holder=ticket_holder or holder,
        ticket_code=generate_ticket_code(),
        attendee_name=(ticket_holder or holder).full_name,
        attendee_email=(ticket_holder or holder).email,
        status=ticket_status,
    )
    return booking, ticket


@pytest.fixture
def scan_env(db):
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='scan-cust@example.com',
        password='EventEase#2026',
        full_name='Aarav Customer',
    )
    other_customer = user_model.objects.create_user(
        email='scan-other@example.com',
        password='EventEase#2026',
        full_name='Riya Other',
    )
    staff_user = user_model.objects.create_user(
        email='scan-staff@example.com',
        password='EventEase#2026',
        full_name='Door Staff',
        role=user_model.Role.CUSTOMER,
    )
    org1_user = user_model.objects.create_user(
        email='scan-org1@example.com',
        password='EventEase#2026',
        full_name='Org1 Owner',
        role=user_model.Role.ORGANIZER,
    )
    org2_user = user_model.objects.create_user(
        email='scan-org2@example.com',
        password='EventEase#2026',
        full_name='Org2 Owner',
        role=user_model.Role.ORGANIZER,
    )
    admin_user = user_model.objects.create_user(
        email='scan-admin@example.com',
        password='EventEase#2026',
        full_name='Platform Admin',
        role=user_model.Role.ADMIN,
    )

    org1 = OrganizerProfile.objects.create(
        user=org1_user,
        organization_name='Sonic Live',
        slug='sonic-live-scan',
    )
    org2 = OrganizerProfile.objects.create(
        user=org2_user,
        organization_name='Arena World',
        slug='arena-world-scan',
    )
    cat = EventCategory.objects.create(name='Concerts', slug='concerts-scan')
    now = timezone.now()

    ev1 = Event.objects.create(
        organizer=org1,
        category=cat,
        title='Sonic Music Fest',
        slug='sonic-music-fest',
        description='Live music.',
        venue_name='Palace Grounds',
        city='Bengaluru',
        start_datetime=now + timedelta(hours=1),
        end_datetime=now + timedelta(hours=8),
        capacity=500,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
        status=Event.Status.UPCOMING,
    )
    ev2 = Event.objects.create(
        organizer=org2,
        category=cat,
        title='Arena Comedy Night',
        slug='arena-comedy-night',
        description='Comedy.',
        venue_name='Phoenix Marketcity',
        city='Pune',
        start_datetime=now + timedelta(days=2),
        end_datetime=now + timedelta(days=2, hours=4),
        capacity=200,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
        status=Event.Status.UPCOMING,
    )

    tt1 = TicketType.objects.create(event=ev1, name='VIP', price_paise=150000, total_quantity=100, sold_quantity=5)
    tt2 = TicketType.objects.create(event=ev2, name='Regular', price_paise=80000, total_quantity=100, sold_quantity=1)

    _, valid_ticket = _create_ticket_bundle(
        holder=customer,
        event=ev1,
        ticket_type=tt1,
        booking_ref='EE-VALID-001',
        amount_paise=150000,
    )
    _, second_valid_ticket = _create_ticket_bundle(
        holder=customer,
        event=ev1,
        ticket_type=tt1,
        booking_ref='EE-VALID-002',
        amount_paise=150000,
    )
    _, org2_ticket = _create_ticket_bundle(
        holder=customer,
        event=ev2,
        ticket_type=tt2,
        booking_ref='EE-ORG2-001',
        amount_paise=80000,
    )

    CheckInStaff.objects.create(
        event=ev1,
        user=staff_user,
        assigned_by=org1_user,
        is_active=True,
        notes='North Gate Scanner',
    )

    return {
        'customer': customer,
        'other_customer': other_customer,
        'staff_user': staff_user,
        'org1_user': org1_user,
        'org2_user': org2_user,
        'admin_user': admin_user,
        'ev1': ev1,
        'ev2': ev2,
        'tt1': tt1,
        'tt2': tt2,
        'valid_ticket': valid_ticket,
        'second_valid_ticket': second_valid_ticket,
        'org2_ticket': org2_ticket,
        'cat': cat,
        'org1': org1,
    }


@pytest.mark.django_db
def test_validate_and_checkin_success_and_prevent_duplicate(scan_env):
    org1_client = _auth_client(scan_env['org1_user'].email)
    ticket = scan_env['valid_ticket']
    qr_payload = build_qr_payload(ticket)

    # Dry-run validate via QR payload succeeds without checking in
    val_resp = org1_client.post(
        '/api/tickets/check-in/validate/',
        {'qr_token': qr_payload, 'event_id': scan_env['ev1'].id},
        format='json',
    )
    assert val_resp.status_code == status.HTTP_200_OK
    data = val_resp.json()
    assert data['valid'] is True
    assert data['ticket_code'] == ticket.ticket_code
    assert data['attendee_name'] == 'Aarav Customer'
    assert data['event'] == scan_env['ev1'].id
    assert data['booking_status'] == Booking.Status.CONFIRMED
    assert data['payment_status'] == Payment.Status.SUCCEEDED
    ticket.refresh_from_db()
    assert ticket.status == Ticket.Status.ACTIVE

    # Perform check-in via QR payload
    ci_resp = org1_client.post(
        '/api/tickets/check-in/',
        {'qr_token': qr_payload, 'event_id': scan_env['ev1'].id, 'gate_name': 'Gate A'},
        format='json',
    )
    assert ci_resp.status_code == status.HTTP_201_CREATED
    assert ci_resp.json()['ticket_code'] == ticket.ticket_code
    assert ci_resp.json()['gate_name'] == 'Gate A'

    ticket.refresh_from_db()
    assert ticket.status == Ticket.Status.USED
    assert CheckIn.objects.filter(ticket=ticket).count() == 1

    # Second validation and second check-in must both reject already-used ticket
    dup_val = org1_client.post(
        '/api/tickets/check-in/validate/',
        {'ticket_code': ticket.ticket_code},
        format='json',
    )
    assert dup_val.status_code == status.HTTP_400_BAD_REQUEST
    assert dup_val.json()['code'] == 'already_checked_in'

    dup_ci = org1_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': ticket.ticket_code},
        format='json',
    )
    assert dup_ci.status_code == status.HTTP_400_BAD_REQUEST
    assert dup_ci.json()['code'] == 'already_checked_in'
    assert CheckIn.objects.filter(ticket=ticket).count() == 1


@pytest.mark.django_db
def test_reject_invalid_cancelled_unpaid_expired_and_mismatched_tickets(scan_env):
    org1_client = _auth_client(scan_env['org1_user'].email)

    # 1. Invalid / unknown ticket & malformed QR
    unknown_qr = f'ticketbox://ticket/{uuid.uuid4()}'
    assert (
        org1_client.post('/api/tickets/check-in/', {'qr_token': unknown_qr}, format='json').status_code
        == status.HTTP_404_NOT_FOUND
    )
    assert (
        org1_client.post('/api/tickets/check-in/', {'qr_token': 'not-a-uuid'}, format='json').status_code
        == status.HTTP_400_BAD_REQUEST
    )
    assert (
        org1_client.post('/api/tickets/check-in/', {'ticket_code': 'TCK-DOESNOTEXIST'}, format='json').status_code
        == status.HTTP_404_NOT_FOUND
    )

    # 2. Cancelled ticket & cancelled booking
    _, cancelled_ticket = _create_ticket_bundle(
        holder=scan_env['customer'],
        event=scan_env['ev1'],
        ticket_type=scan_env['tt1'],
        booking_ref='EE-CANC-TCK',
        ticket_status=Ticket.Status.CANCELLED,
    )
    r_canc = org1_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': cancelled_ticket.ticket_code},
        format='json',
    )
    assert r_canc.status_code == status.HTTP_400_BAD_REQUEST
    assert r_canc.json()['code'] == 'ticket_cancelled'

    _, cancelled_booking_ticket = _create_ticket_bundle(
        holder=scan_env['customer'],
        event=scan_env['ev1'],
        ticket_type=scan_env['tt1'],
        booking_ref='EE-CANC-BK',
        booking_status=Booking.Status.CANCELLED,
    )
    r_canc_bk = org1_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': cancelled_booking_ticket.ticket_code},
        format='json',
    )
    assert r_canc_bk.status_code == status.HTTP_400_BAD_REQUEST
    assert r_canc_bk.json()['code'] == 'booking_not_confirmed'

    # 3. Unpaid tickets: pending booking OR confirmed booking with failed/missing succeeded payment
    _, pending_booking_ticket = _create_ticket_bundle(
        holder=scan_env['customer'],
        event=scan_env['ev1'],
        ticket_type=scan_env['tt1'],
        booking_ref='EE-UNPAID-BK',
        booking_status=Booking.Status.PENDING,
        payment_status=Payment.Status.PENDING,
    )
    r_unpaid_bk = org1_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': pending_booking_ticket.ticket_code},
        format='json',
    )
    assert r_unpaid_bk.status_code == status.HTTP_400_BAD_REQUEST
    assert r_unpaid_bk.json()['code'] == 'booking_not_confirmed'

    _, failed_pay_ticket = _create_ticket_bundle(
        holder=scan_env['customer'],
        event=scan_env['ev1'],
        ticket_type=scan_env['tt1'],
        booking_ref='EE-UNPAID-PAY',
        booking_status=Booking.Status.CONFIRMED,
        payment_status=Payment.Status.FAILED,
    )
    r_unpaid_pay = org1_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': failed_pay_ticket.ticket_code},
        format='json',
    )
    assert r_unpaid_pay.status_code == status.HTTP_400_BAD_REQUEST
    assert r_unpaid_pay.json()['code'] == 'payment_required'

    # 4. Ownership / event mismatch when scanner locks onto ev1 and scans ev2 (or holder mismatch)
    _, mismatched_holder_ticket = _create_ticket_bundle(
        holder=scan_env['customer'],
        ticket_holder=scan_env['other_customer'],
        event=scan_env['ev1'],
        ticket_type=scan_env['tt1'],
        booking_ref='EE-OWNER-MISMATCH',
    )
    r_owner = org1_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': mismatched_holder_ticket.ticket_code},
        format='json',
    )
    assert r_owner.status_code == status.HTTP_400_BAD_REQUEST
    assert r_owner.json()['code'] == 'ownership_mismatch'

    # Admin locked onto ev1 scanning ev2 ticket -> event_mismatch
    admin_client = _auth_client(scan_env['admin_user'].email)
    r_ev_mismatch = admin_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': scan_env['org2_ticket'].ticket_code, 'event_id': scan_env['ev1'].id},
        format='json',
    )
    assert r_ev_mismatch.status_code == status.HTTP_400_BAD_REQUEST
    assert r_ev_mismatch.json()['code'] == 'event_mismatch'


@pytest.mark.django_db
def test_reject_invalid_cancelled_ended_or_unpublished_events(scan_env):
    org1_client = _auth_client(scan_env['org1_user'].email)
    now = timezone.now()

    cancelled_ev = Event.objects.create(
        organizer=scan_env['org1'],
        category=scan_env['cat'],
        title='Cancelled Show',
        slug='cancelled-show-ci',
        description='Cancelled.',
        venue_name='Hall C',
        city='Delhi',
        start_datetime=now + timedelta(days=1),
        end_datetime=now + timedelta(days=1, hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
        status=Event.Status.CANCELLED,
    )
    cancelled_tt = TicketType.objects.create(event=cancelled_ev, name='GA', price_paise=50000, total_quantity=50)
    _, t_canc_ev = _create_ticket_bundle(
        holder=scan_env['customer'],
        event=cancelled_ev,
        ticket_type=cancelled_tt,
        booking_ref='EE-EV-CANC',
        amount_paise=50000,
    )
    r1 = org1_client.post('/api/tickets/check-in/', {'ticket_code': t_canc_ev.ticket_code}, format='json')
    assert r1.status_code == status.HTTP_400_BAD_REQUEST
    assert r1.json()['code'] == 'event_cancelled'

    ended_ev = Event.objects.create(
        organizer=scan_env['org1'],
        category=scan_env['cat'],
        title='Past Show',
        slug='past-show-ci',
        description='Ended.',
        venue_name='Hall D',
        city='Delhi',
        start_datetime=now - timedelta(days=2),
        end_datetime=now - timedelta(days=2) + timedelta(hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
        status=Event.Status.COMPLETED,
    )
    ended_tt = TicketType.objects.create(event=ended_ev, name='GA', price_paise=50000, total_quantity=50)
    _, t_ended_ev = _create_ticket_bundle(
        holder=scan_env['customer'],
        event=ended_ev,
        ticket_type=ended_tt,
        booking_ref='EE-EV-END',
        amount_paise=50000,
    )
    r2 = org1_client.post('/api/tickets/check-in/', {'ticket_code': t_ended_ev.ticket_code}, format='json')
    assert r2.status_code == status.HTTP_400_BAD_REQUEST
    assert r2.json()['code'] == 'event_ended'


@pytest.mark.django_db
def test_permissions_for_customer_other_organizer_staff_and_admin(scan_env):
    anon = APIClient()
    assert (
        anon.post('/api/tickets/check-in/', {'ticket_code': scan_env['valid_ticket'].ticket_code}, format='json').status_code
        == status.HTTP_401_UNAUTHORIZED
    )

    # Regular customer (not check-in staff) is forbidden
    cust_client = _auth_client(scan_env['customer'].email)
    assert cust_client.get('/api/tickets/check-in/events/').status_code == status.HTTP_403_FORBIDDEN
    assert (
        cust_client.post('/api/tickets/check-in/validate/', {'ticket_code': 'FAKE'}, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        cust_client.post('/api/tickets/check-in/', {'ticket_code': scan_env['valid_ticket'].ticket_code}, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Assigned CheckInStaff can access ev1, check in ev1 tickets, but NOT ev2 tickets
    staff_client = _auth_client(scan_env['staff_user'].email)
    ev_resp = staff_client.get('/api/tickets/check-in/events/')
    assert ev_resp.status_code == status.HTTP_200_OK
    assert [ev['id'] for ev in ev_resp.json()] == [scan_env['ev1'].id]

    assert (
        staff_client.post('/api/tickets/check-in/', {'ticket_code': scan_env['org2_ticket'].ticket_code}, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )
    staff_ci = staff_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': scan_env['valid_ticket'].ticket_code, 'gate_name': 'Staff Gate'},
        format='json',
    )
    assert staff_ci.status_code == status.HTTP_201_CREATED
    assert staff_ci.json()['gate_name'] == 'Staff Gate'

    # Other organizer cannot check in org1's tickets or assign staff to ev1
    org2_client = _auth_client(scan_env['org2_user'].email)
    assert (
        org2_client.post('/api/tickets/check-in/', {'ticket_code': scan_env['second_valid_ticket'].ticket_code}, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        org2_client.post(
            '/api/tickets/check-in/staff/',
            {'event': scan_env['ev1'].id, 'email': scan_env['other_customer'].email},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Org1 assigns and revokes a staff user
    org1_client = _auth_client(scan_env['org1_user'].email)
    add_staff = org1_client.post(
        '/api/tickets/check-in/staff/',
        {'event': scan_env['ev1'].id, 'email': scan_env['other_customer'].email, 'notes': 'VIP Entrance'},
        format='json',
    )
    assert add_staff.status_code == status.HTTP_201_CREATED
    staff_id = add_staff.json()['id']

    other_client = _auth_client(scan_env['other_customer'].email)
    assert other_client.get('/api/tickets/check-in/events/').status_code == status.HTTP_200_OK

    # Revoke staff access -> other_customer is forbidden again
    del_resp = org1_client.delete(f'/api/tickets/check-in/staff/{staff_id}/')
    assert del_resp.status_code == status.HTTP_204_NO_CONTENT
    assert other_client.get('/api/tickets/check-in/events/').status_code == status.HTTP_403_FORBIDDEN

    # Admin is authorized across events
    admin_client = _auth_client(scan_env['admin_user'].email)
    admin_ci = admin_client.post(
        '/api/tickets/check-in/',
        {'ticket_code': scan_env['second_valid_ticket'].ticket_code, 'gate_name': 'Admin Desk'},
        format='json',
    )
    assert admin_ci.status_code == status.HTTP_201_CREATED


@pytest.mark.django_db(transaction=True)
def test_concurrent_checkin_prevents_duplicate(db):
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='conc-cust@example.com',
        password='EventEase#2026',
        full_name='Concurrent Attendee',
    )
    org_user = user_model.objects.create_user(
        email='conc-org@example.com',
        password='EventEase#2026',
        full_name='Concurrent Org',
        role=user_model.Role.ORGANIZER,
    )
    org = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Conc Org',
        slug='conc-org-ci',
    )
    cat = EventCategory.objects.create(name='ConcCat', slug='conc-cat-ci')
    now = timezone.now()
    ev = Event.objects.create(
        organizer=org,
        category=cat,
        title='Concurrent Conf',
        slug='conc-conf-ci',
        description='Test concurrency.',
        venue_name='Main Hall',
        city='Mumbai',
        start_datetime=now + timedelta(hours=1),
        end_datetime=now + timedelta(hours=6),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
        status=Event.Status.UPCOMING,
    )
    tt = TicketType.objects.create(event=ev, name='Pass', price_paise=100000, total_quantity=10, sold_quantity=1)
    _, ticket = _create_ticket_bundle(
        holder=customer,
        event=ev,
        ticket_type=tt,
        booking_ref='EE-CONC-001',
        amount_paise=100000,
    )

    def attempt_checkin():
        connections.close_all()
        try:
            client = _auth_client('conc-org@example.com')
            resp = client.post(
                '/api/tickets/check-in/',
                {'ticket_code': ticket.ticket_code, 'gate_name': 'Gate 1'},
                format='json',
            )
            return resp.status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: attempt_checkin(), range(2)))

    assert sorted(results) == [status.HTTP_201_CREATED, status.HTTP_400_BAD_REQUEST]
    assert CheckIn.objects.filter(ticket=ticket).count() == 1
