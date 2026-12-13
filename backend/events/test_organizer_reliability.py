from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem, Payment
from events.models import Event, EventCategory, TicketType
from tickets.models import Ticket

User = get_user_model()


def _auth_client(email: str, password: str = 'TicketBox#2026') -> APIClient:
    cache.clear()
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
def org_reliability_env(db):
    org_user = User.objects.create_user(
        email='rel-org@ticketbox.in',
        password='TicketBox#2026',
        full_name='Rel Organizer',
        role=User.Role.ORGANIZER,
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Rel Studio',
        slug='rel-studio',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    customer = User.objects.create_user(
        email='rel-buyer@ticketbox.in',
        password='TicketBox#2026',
        full_name='Rel Buyer',
        role=User.Role.CUSTOMER,
    )
    category = EventCategory.objects.create(name='Concerts', slug='concerts-rel')
    return {
        'org_user': org_user,
        'organizer': organizer,
        'customer': customer,
        'category': category,
    }


@pytest.mark.django_db
def test_organizer_edit_resubmit_and_ticket_tier_preserves_sold_counts(org_reliability_env):
    org_client = _auth_client(org_reliability_env['org_user'].email)
    start = timezone.now() + timedelta(days=10)
    end = start + timedelta(hours=3)

    create_resp = org_client.post(
        '/api/events/organizer/',
        {
            'category': org_reliability_env['category'].id,
            'title': 'Indie Night',
            'description': 'Initial desc',
            'venue_name': 'Club Nine',
            'city': 'Bengaluru',
            'start_datetime': start.isoformat(),
            'end_datetime': end.isoformat(),
            'capacity': 100,
        },
        format='json',
    )
    assert create_resp.status_code == status.HTTP_201_CREATED
    event_id = create_resp.json()['id']

    # Simulate admin rejection, then organizer edits with unchanged start_datetime and resubmits
    ev = Event.objects.get(pk=event_id)
    ev.approval_status = Event.ApprovalStatus.REJECTED
    ev.rejection_reason = 'Add full venue address'
    ev.save(update_fields=['approval_status', 'rejection_reason', 'updated_at'])

    patch_resp = org_client.patch(
        f'/api/organizer/events/{event_id}/',
        {
            'address': 'MG Road, Bengaluru',
            'start_datetime': ev.start_datetime.isoformat(),
            'capacity': 120,
        },
        format='json',
    )
    assert patch_resp.status_code == status.HTTP_200_OK
    assert patch_resp.json()['capacity'] == 120

    resubmit_resp = org_client.post(f'/api/events/organizer/{event_id}/resubmit/')
    assert resubmit_resp.status_code == status.HTTP_200_OK
    assert resubmit_resp.json()['approval_status'] == Event.ApprovalStatus.PENDING
    assert resubmit_resp.json()['rejection_reason'] == ''

    # Add ticket tier, simulate sold tickets, then update tier price/qty safely
    tier_resp = org_client.post(
        f'/api/events/organizer/{event_id}/ticket-types/',
        {'name': 'Early Bird', 'price_paise': 49900, 'total_quantity': 40, 'max_per_booking': 5},
        format='json',
    )
    assert tier_resp.status_code == status.HTTP_201_CREATED
    tier_id = tier_resp.json()['id']

    tt = TicketType.objects.get(pk=tier_id)
    tt.sold_quantity = 10
    tt.save(update_fields=['sold_quantity', 'updated_at'])

    # Cannot shrink total_quantity below sold_quantity
    shrink_resp = org_client.patch(
        f'/api/events/organizer/{event_id}/ticket-types/{tier_id}/',
        {'total_quantity': 5},
        format='json',
    )
    assert shrink_resp.status_code == status.HTTP_400_BAD_REQUEST

    # Valid edit preserves sold_quantity = 10
    edit_tier_resp = org_client.patch(
        f'/api/events/organizer/{event_id}/ticket-types/{tier_id}/',
        {'name': 'Early Bird Plus', 'price_paise': 59900, 'total_quantity': 60, 'sold_quantity': 0},
        format='json',
    )
    assert edit_tier_resp.status_code == status.HTTP_200_OK
    assert edit_tier_resp.json()['name'] == 'Early Bird Plus'
    assert edit_tier_resp.json()['price_paise'] == 59900
    assert edit_tier_resp.json()['total_quantity'] == 60
    assert edit_tier_resp.json()['sold_quantity'] == 10


@pytest.mark.django_db
def test_seating_reconfiguration_deactivates_stale_cancelled_tiers_and_reflects_publicly(
    org_reliability_env,
):
    org_client = _auth_client(org_reliability_env['org_user'].email)
    start = timezone.now() + timedelta(days=12)
    ev = Event.objects.create(
        organizer=org_reliability_env['organizer'],
        category=org_reliability_env['category'],
        title='Symphony Seated Hall',
        slug='symphony-seated-hall',
        description='Orchestra',
        venue_name='Town Hall',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=2),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    legacy_tt = TicketType.objects.create(
        event=ev,
        name='Legacy GA',
        price_paise=50000,
        total_quantity=20,
    )
    cancelled_booking = Booking.objects.create(
        user=org_reliability_env['customer'],
        event=ev,
        booking_reference='TBX-CANC-GA1',
        status=Booking.Status.CANCELLED,
        total_quantity=1,
        subtotal_paise=50000,
        total_amount_paise=50000,
    )
    BookingItem.objects.create(
        booking=cancelled_booking,
        ticket_type=legacy_tt,
        quantity=1,
        unit_price_paise=50000,
        subtotal_paise=50000,
    )

    seating_resp = org_client.post(
        f'/api/events/organizer/{ev.id}/seating/',
        {
            'venue_type': 'auditorium',
            'stage_label': 'MAIN STAGE',
            'sections': [
                {
                    'name': 'VIP Section',
                    'category_name': 'VIP',
                    'price_paise': 199900,
                    'max_per_booking': 4,
                    'rows': ['A'],
                    'seats_per_row': 5,
                }
            ],
        },
        format='json',
    )
    assert seating_resp.status_code == status.HTTP_200_OK
    assert seating_resp.json()['counts']['total'] == 5

    legacy_tt.refresh_from_db()
    assert legacy_tt.is_active is False

    public_seats = APIClient().get(f'/api/events/{ev.id}/seats/')
    assert public_seats.status_code == status.HTTP_200_OK
    assert public_seats.json()['has_seat_map'] is True
    assert public_seats.json()['counts']['total'] == 5


@pytest.mark.django_db
def test_organizer_checkin_endpoint_enforces_optional_event_id(org_reliability_env):
    org_client = _auth_client(org_reliability_env['org_user'].email)
    start = timezone.now() + timedelta(days=5)
    ev1 = Event.objects.create(
        organizer=org_reliability_env['organizer'],
        category=org_reliability_env['category'],
        title='Event One',
        slug='rel-ev-1',
        description='One',
        venue_name='Hall 1',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=50,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    ev2 = Event.objects.create(
        organizer=org_reliability_env['organizer'],
        category=org_reliability_env['category'],
        title='Event Two',
        slug='rel-ev-2',
        description='Two',
        venue_name='Hall 2',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=50,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    tt = TicketType.objects.create(event=ev1, name='GA', price_paise=50000, total_quantity=20)
    bk = Booking.objects.create(
        user=org_reliability_env['customer'],
        event=ev1,
        booking_reference='TBX-REL-100',
        status=Booking.Status.CONFIRMED,
        total_quantity=1,
        subtotal_paise=50000,
        total_amount_paise=50000,
    )
    Payment.objects.create(
        booking=bk,
        user=org_reliability_env['customer'],
        amount_paise=50000,
        status=Payment.Status.SUCCEEDED,
    )
    bi = BookingItem.objects.create(
        booking=bk,
        ticket_type=tt,
        quantity=1,
        unit_price_paise=50000,
        subtotal_paise=50000,
    )
    ticket = Ticket.objects.create(
        booking=bk,
        booking_item=bi,
        event=ev1,
        ticket_type=tt,
        holder=org_reliability_env['customer'],
        ticket_code='TKT-REL-101',
        attendee_name='Rel Buyer',
        attendee_email='rel-buyer@ticketbox.in',
    )

    mismatch = org_client.post(
        '/api/tickets/organizer/check-in/',
        {'ticket_code': ticket.ticket_code, 'event_id': ev2.id},
        format='json',
    )
    assert mismatch.status_code == status.HTTP_400_BAD_REQUEST

    ok = org_client.post(
        '/api/tickets/organizer/check-in/',
        {'ticket_code': ticket.ticket_code, 'event_id': ev1.id, 'gate_name': 'Gate B'},
        format='json',
    )
    assert ok.status_code == status.HTTP_201_CREATED
    assert ok.json()['gate_name'] == 'Gate B'
