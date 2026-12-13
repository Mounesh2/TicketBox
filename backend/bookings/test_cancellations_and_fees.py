from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import OrganizerProfile
from bookings.models import Booking, CancellationRequest
from events.models import Event, EventCategory, TicketType
from tickets.models import CheckIn, Ticket


def _auth_client(email: str) -> APIClient:
    user_model = get_user_model()
    user = user_model.objects.get(email=email)
    refresh = RefreshToken.for_user(user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')
    return client


@pytest.mark.django_db
def test_booking_exposes_tax_and_fee_breakdown_and_configures_rates(settings):
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='taxbuyer@example.com',
        full_name='Tax Buyer',
        password='StrongPassword#2026',
        role=user_model.Role.CUSTOMER,
    )
    org_user = user_model.objects.create_user(
        email='taxorg@example.com',
        full_name='Tax Org',
        password='StrongPassword#2026',
        role=user_model.Role.ORGANIZER,
    )
    org_profile = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Tax Org Live',
        slug='tax-org-live',
    )
    category = EventCategory.objects.create(name='MusicTax', slug='music-tax')
    start = timezone.now() + timedelta(days=5)
    event = Event.objects.create(
        organizer=org_profile,
        category=category,
        title='Breakdown Concert',
        slug='breakdown-concert',
        description='Concert.',
        venue_name='Phoenix',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    tier = TicketType.objects.create(event=event, name='Pass', price_paise=100000, total_quantity=20)

    settings.BOOKING_FEE_BPS = 500  # 5% platform fee
    settings.BOOKING_TAX_BPS = 1800  # 18% tax on subtotal + fee or subtotal (let's test exact rule)

    client = _auth_client(customer.email)
    resp = client.post(
        '/api/bookings/',
        {'event_id': event.id, 'items': [{'ticket_type_id': tier.id, 'quantity': 2}]},
        format='json',
    )
    assert resp.status_code == status.HTTP_201_CREATED
    data = resp.json()
    # Subtotal = 200000, fee (5%) = 10000, tax (18% on subtotal) = 36000 -> total = 246000
    assert data['subtotal_paise'] == 200000
    assert data['convenience_fee_paise'] == 10000
    assert data['tax_paise'] == 36000
    assert data['total_amount_paise'] == 246000


@pytest.mark.django_db
def test_confirmed_booking_cancellation_request_and_admin_approval_flow():
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='cancelcust@example.com',
        full_name='Cancel Customer',
        password='StrongPassword#2026',
        role=user_model.Role.CUSTOMER,
    )
    other = user_model.objects.create_user(
        email='othercust@example.com',
        full_name='Other Customer',
        password='StrongPassword#2026',
        role=user_model.Role.CUSTOMER,
    )
    admin = user_model.objects.create_user(
        email='canceladmin@example.com',
        full_name='Cancel Admin',
        password='StrongPassword#2026',
        role=user_model.Role.ADMIN,
    )
    org_user = user_model.objects.create_user(
        email='cancelorg@example.com',
        full_name='Cancel Org',
        password='StrongPassword#2026',
        role=user_model.Role.ORGANIZER,
    )
    org_profile = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Cancel Live',
        slug='cancel-live',
    )
    category = EventCategory.objects.create(name='Shows', slug='shows')
    start = timezone.now() + timedelta(days=5)
    event = Event.objects.create(
        organizer=org_profile,
        category=category,
        title='Refundable Concert',
        slug='refundable-concert',
        description='Show.',
        venue_name='Arena',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    booking = Booking.objects.create(
        user=customer,
        event=event,
        booking_reference='TBX-CANC-101',
        status=Booking.Status.CONFIRMED,
        total_quantity=1,
        subtotal_paise=150000,
        total_amount_paise=150000,
    )

    other_client = _auth_client(other.email)
    cust_client = _auth_client(customer.email)
    admin_client = _auth_client(admin.email)

    # Other customer cannot request cancellation
    assert (
        other_client.post(
            f'/api/bookings/{booking.id}/cancellation-request/',
            {'reason': 'Not mine'},
            format='json',
        ).status_code
        == status.HTTP_404_NOT_FOUND
    )

    # Customer submits cancellation request
    create_resp = cust_client.post(
        f'/api/bookings/{booking.id}/cancellation-request/',
        {'reason': 'Travel schedule changed'},
        format='json',
    )
    assert create_resp.status_code == status.HTTP_201_CREATED
    req_data = create_resp.json()
    assert req_data['status'] == CancellationRequest.Status.PENDING
    assert req_data['refund_amount_paise'] == 150000

    # Duplicate pending request blocked
    dup_resp = cust_client.post(
        f'/api/bookings/{booking.id}/cancellation-request/',
        {'reason': 'Duplicate'},
        format='json',
    )
    assert dup_resp.status_code == status.HTTP_400_BAD_REQUEST

    # Checked-in ticket prevents cancellation approval if checked in? Admin approves cleanly here
    assert cust_client.get('/api/bookings/admin/cancellation-requests/').status_code == status.HTTP_403_FORBIDDEN
    list_resp = admin_client.get('/api/bookings/admin/cancellation-requests/')
    assert list_resp.status_code == status.HTTP_200_OK
    assert len(list_resp.json()) >= 1

    approve_resp = admin_client.post(
        f'/api/bookings/admin/cancellation-requests/{req_data["id"]}/approve/',
        {'admin_notes': 'Approved full refund.'},
        format='json',
    )
    assert approve_resp.status_code == status.HTTP_200_OK
    assert approve_resp.json()['status'] == CancellationRequest.Status.APPROVED
    booking.refresh_from_db()
    assert booking.status == Booking.Status.CANCELLED
