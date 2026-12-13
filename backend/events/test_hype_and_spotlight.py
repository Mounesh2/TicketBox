from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from events.models import Event, EventCategory, EventHype, TicketType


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
def hype_env(db):
    user_model = get_user_model()
    org_user = user_model.objects.create_user(
        email='hype-org@example.com',
        password='EventEase#2026',
        full_name='Hype Organizer',
        role=user_model.Role.ORGANIZER,
    )
    customer1 = user_model.objects.create_user(
        email='hype-cust1@example.com',
        password='EventEase#2026',
        full_name='Hype Customer 1',
        role=user_model.Role.CUSTOMER,
    )
    customer2 = user_model.objects.create_user(
        email='hype-cust2@example.com',
        password='EventEase#2026',
        full_name='Hype Customer 2',
        role=user_model.Role.CUSTOMER,
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='District Live',
        slug='district-live',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    category = EventCategory.objects.create(name='Music', slug='music-hype')

    now = timezone.now()
    published_event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='Midnight Electro Spotlight',
        slug='midnight-electro-spotlight',
        description='High energy laser stage concert.',
        venue_name='NSCI Dome',
        city='Mumbai',
        start_datetime=now + timedelta(days=5),
        end_datetime=now + timedelta(days=5, hours=4),
        capacity=300,
        base_hype_count=1240,
        buzz_highlights=[
            {
                'icon': 'sparkles',
                'title': 'Laser Production',
                'subtitle': 'Full arena light show.',
            },
            {
                'icon': 'music',
                'title': 'Extended DJ Set',
                'subtitle': 'Four hours nonstop.',
            },
        ],
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
        published_at=now,
    )
    TicketType.objects.create(
        event=published_event,
        name='GA',
        price_paise=99900,
        total_quantity=100,
    )
    TicketType.objects.create(
        event=published_event,
        name='VIP',
        price_paise=199900,
        total_quantity=50,
    )

    draft_event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='Unpublished Stage Test',
        slug='unpublished-stage-test',
        description='Draft only.',
        venue_name='Studio B',
        city='Pune',
        start_datetime=now + timedelta(days=8),
        end_datetime=now + timedelta(days=8, hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.PENDING,
        is_published=False,
    )

    return {
        'customer1': customer1,
        'customer2': customer2,
        'published_event': published_event,
        'draft_event': draft_event,
    }


def test_hype_toggle_requires_authentication_and_published_event(hype_env):
    anon = APIClient()
    pub_id = hype_env['published_event'].id
    draft_id = hype_env['draft_event'].id

    unauth_resp = anon.post(f'/api/events/{pub_id}/hype/')
    assert unauth_resp.status_code == status.HTTP_401_UNAUTHORIZED

    cust_client = _auth_client(hype_env['customer1'].email)
    draft_resp = cust_client.post(f'/api/events/{draft_id}/hype/')
    assert draft_resp.status_code == status.HTTP_404_NOT_FOUND


def test_hype_toggle_uniqueness_and_public_serialization(hype_env):
    pub_event = hype_env['published_event']
    cust1_client = _auth_client(hype_env['customer1'].email)
    cust2_client = _auth_client(hype_env['customer2'].email)

    # First toggle adds hype
    resp1 = cust1_client.post(f'/api/events/{pub_event.id}/hype/')
    assert resp1.status_code == status.HTTP_201_CREATED
    assert resp1.json() == {
        'event_id': pub_event.id,
        'is_hyped': True,
        'hype_count': 1241,
    }

    # Second customer also hypes -> count becomes 1242
    resp2 = cust2_client.post(f'/api/events/{pub_event.id}/hype/')
    assert resp2.status_code == status.HTTP_201_CREATED
    assert resp2.json()['hype_count'] == 1242

    # Database UniqueConstraint enforces one EventHype per (user, event)
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            EventHype.objects.create(user=hype_env['customer1'], event=pub_event)

    # List & detail APIs reflect hype_count, per-user is_hyped, buzz_highlights, and accurate ticket inventory
    list_resp = cust1_client.get('/api/events/')
    assert list_resp.status_code == status.HTTP_200_OK
    listed = next(row for row in list_resp.json() if row['id'] == pub_event.id)
    assert listed['hype_count'] == 1242
    assert listed['is_hyped'] is True
    assert listed['available_tickets_count'] == 150
    assert len(listed['buzz_highlights']) == 2

    detail_resp = cust1_client.get(f'/api/events/{pub_event.slug}/')
    assert detail_resp.status_code == status.HTTP_200_OK
    detail_data = detail_resp.json()
    assert detail_data['hype_count'] == 1242
    assert detail_data['is_hyped'] is True
    assert detail_data['buzz_highlights'][0]['title'] == 'Laser Production'

    # Unauthenticated viewer sees total hype_count with is_hyped=False
    anon_detail = APIClient().get(f'/api/events/{pub_event.slug}/')
    assert anon_detail.status_code == status.HTTP_200_OK
    assert anon_detail.json()['hype_count'] == 1242
    assert anon_detail.json()['is_hyped'] is False

    # Customer 1 toggles off -> count drops back to 1241
    resp_off = cust1_client.post(f'/api/events/{pub_event.id}/hype/')
    assert resp_off.status_code == status.HTTP_200_OK
    assert resp_off.json() == {
        'event_id': pub_event.id,
        'is_hyped': False,
        'hype_count': 1241,
    }
