from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem, Payment
from events.models import Event, EventCategory, TicketType
from tickets.models import Ticket
from tickets.services import (
    build_qr_payload,
    generate_ticket_pdf,
    generate_ticket_qr_png,
    issue_tickets_for_booking,
)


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
def ticket_env(db):
    user_model = get_user_model()
    owner = user_model.objects.create_user(
        email='tck-owner@example.com',
        password='EventEase#2026',
        full_name='Meera Nair',
        phone_number='+919876543210',
    )
    other = user_model.objects.create_user(
        email='tck-other@example.com',
        password='EventEase#2026',
        full_name='Other User',
    )
    org_user = user_model.objects.create_user(
        email='tck-org@example.com',
        password='EventEase#2026',
        full_name='Ticket Org',
        role=user_model.Role.ORGANIZER,
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Pulse Live',
        slug='pulse-live-tck',
    )
    category = EventCategory.objects.create(name='Conferences', slug='conferences-tck')
    start = timezone.now() + timedelta(days=10)
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='PyIndia Summit 2026',
        slug='pyindia-summit-2026',
        description='Annual Python conference.',
        venue_name='Nehru Convention Centre',
        address='Worli Sea Face',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=8),
        capacity=500,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    vip = TicketType.objects.create(
        event=event,
        name='VIP Delegate',
        price_paise=300000,
        total_quantity=100,
        sold_quantity=2,
    )
    confirmed_booking = Booking.objects.create(
        user=owner,
        event=event,
        booking_reference='EVT-TCK-CONF-001',
        status=Booking.Status.CONFIRMED,
        total_quantity=2,
        total_amount_paise=600000,
        confirmed_at=timezone.now(),
    )
    confirmed_item = BookingItem.objects.create(
        booking=confirmed_booking,
        ticket_type=vip,
        quantity=2,
        unit_price_paise=300000,
        subtotal_paise=600000,
    )
    Payment.objects.create(
        booking=confirmed_booking,
        user=owner,
        amount_paise=600000,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.SUCCEEDED,
        provider_order_id='order_tck_001',
        provider_payment_id='pay_secret_tck_001',
        idempotency_key='idem_tck_001',
    )
    pending_booking = Booking.objects.create(
        user=owner,
        event=event,
        booking_reference='EVT-TCK-PEND-002',
        status=Booking.Status.PENDING,
        total_quantity=1,
        total_amount_paise=300000,
        expires_at=timezone.now() + timedelta(minutes=15),
    )
    BookingItem.objects.create(
        booking=pending_booking,
        ticket_type=vip,
        quantity=1,
        unit_price_paise=300000,
        subtotal_paise=300000,
    )
    return {
        'owner': owner,
        'other': other,
        'event': event,
        'vip': vip,
        'confirmed_booking': confirmed_booking,
        'confirmed_item': confirmed_item,
        'pending_booking': pending_booking,
    }


@pytest.mark.django_db
def test_only_confirmed_bookings_receive_tickets(ticket_env):
    with pytest.raises(ValidationError):
        issue_tickets_for_booking(ticket_env['pending_booking'])
    assert Ticket.objects.filter(booking=ticket_env['pending_booking']).count() == 0

    tickets = issue_tickets_for_booking(ticket_env['confirmed_booking'])
    assert len(tickets) == 2
    assert len({t.ticket_code for t in tickets}) == 2
    assert len({str(t.qr_token) for t in tickets}) == 2

    # Idempotent re-call returns existing tickets without creating duplicates
    again = issue_tickets_for_booking(ticket_env['confirmed_booking'])
    assert len(again) == 2
    assert Ticket.objects.filter(booking=ticket_env['confirmed_booking']).count() == 2


@override_settings(RAZORPAY_KEY_SECRET='rzp_test_super_secret_999')
@pytest.mark.django_db
def test_qr_payload_and_png_exclude_pii_and_payment_secrets(ticket_env):
    tickets = issue_tickets_for_booking(ticket_env['confirmed_booking'])
    ticket = tickets[0]

    qr_payload = build_qr_payload(ticket)
    assert qr_payload.startswith('ticketbox://ticket/')
    assert str(ticket.qr_token) in qr_payload
    assert len(str(ticket.qr_token)) >= 32
    assert 'Meera Nair' not in qr_payload
    assert 'tck-owner@example.com' not in qr_payload
    assert '9876543210' not in qr_payload
    assert 'pay_secret_tck_001' not in qr_payload
    assert 'rzp_test_super_secret_999' not in qr_payload
    assert ticket.booking.booking_reference not in qr_payload

    png_bytes = generate_ticket_qr_png(ticket)
    assert png_bytes.startswith(b'\x89PNG\r\n\x1a\n')


@pytest.mark.django_db
def test_pdf_ticket_contains_required_event_and_booking_fields(ticket_env):
    tickets = issue_tickets_for_booking(ticket_env['confirmed_booking'])
    ticket = tickets[0]

    pdf_bytes = generate_ticket_pdf(ticket)
    assert pdf_bytes.startswith(b'%PDF-')
    assert b'%%EOF' in pdf_bytes[-64:]

    # Uncompressed PDF content stream allows checking rendered text directly
    pdf_text = pdf_bytes.decode('latin-1', errors='ignore')
    assert 'TicketBox' in pdf_text
    assert 'PyIndia Summit 2026' in pdf_text
    assert 'Nehru Convention Centre' in pdf_text
    assert 'Mumbai' in pdf_text
    assert 'VIP Delegate' in pdf_text
    assert 'EVT-TCK-CONF-001' in pdf_text
    assert ticket.ticket_code in pdf_text


@pytest.mark.django_db
def test_ticket_api_permissions_and_pdf_download(ticket_env):
    tickets = issue_tickets_for_booking(ticket_env['confirmed_booking'])
    ticket = tickets[0]

    anon = APIClient()
    assert anon.get('/api/tickets/').status_code == status.HTTP_401_UNAUTHORIZED
    assert anon.get(f'/api/tickets/{ticket.id}/download/').status_code == status.HTTP_401_UNAUTHORIZED

    owner_client = _auth_client(ticket_env['owner'].email)
    list_resp = owner_client.get('/api/tickets/')
    assert list_resp.status_code == status.HTTP_200_OK
    assert len(list_resp.json()) == 2
    assert list_resp.json()[0]['booking_reference'] == 'EVT-TCK-CONF-001'

    qr_resp = owner_client.get(f'/api/tickets/{ticket.id}/qr/')
    assert qr_resp.status_code == status.HTTP_200_OK
    assert qr_resp['Content-Type'] == 'image/png'
    assert qr_resp.content.startswith(b'\x89PNG\r\n\x1a\n')

    pdf_resp = owner_client.get(f'/api/tickets/{ticket.id}/download/')
    assert pdf_resp.status_code == status.HTTP_200_OK
    assert pdf_resp['Content-Type'] == 'application/pdf'
    assert f'{ticket.ticket_code}.pdf' in pdf_resp['Content-Disposition']
    assert pdf_resp.content.startswith(b'%PDF-')

    # Another user cannot view or download someone else's ticket
    other_client = _auth_client(ticket_env['other'].email)
    assert other_client.get('/api/tickets/').json() == []
    assert other_client.get(f'/api/tickets/{ticket.id}/').status_code == status.HTTP_403_FORBIDDEN
    assert other_client.get(f'/api/tickets/{ticket.id}/qr/').status_code == status.HTTP_403_FORBIDDEN
    assert (
        other_client.get(f'/api/tickets/{ticket.id}/download/').status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Ticket from unconfirmed booking cannot be downloaded
    pending_item = ticket_env['pending_booking'].items.first()
    unconfirmed_ticket = Ticket.objects.create(
        booking=ticket_env['pending_booking'],
        booking_item=pending_item,
        event=ticket_env['event'],
        ticket_type=ticket_env['vip'],
        holder=ticket_env['owner'],
        ticket_code='TCK-UNCONF-001',
        attendee_name='Meera Nair',
        attendee_email=ticket_env['owner'].email,
    )
    assert (
        owner_client.get(f'/api/tickets/{unconfirmed_ticket.id}/download/').status_code
        == status.HTTP_400_BAD_REQUEST
    )
