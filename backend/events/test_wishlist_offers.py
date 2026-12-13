from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import PromoCode
from events.models import Event, EventCategory, SavedEvent, TicketType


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
def wishlist_offers_env(db):
    user_model = get_user_model()
    org_user1 = user_model.objects.create_user(
        email='wo-org1@example.com',
        password='EventEase#2026',
        full_name='WO Org 1',
        role=user_model.Role.ORGANIZER,
    )
    org_user2 = user_model.objects.create_user(
        email='wo-org2@example.com',
        password='EventEase#2026',
        full_name='WO Org 2',
        role=user_model.Role.ORGANIZER,
    )
    buyer1 = user_model.objects.create_user(
        email='wo-buyer1@example.com',
        password='EventEase#2026',
        full_name='WO Buyer 1',
    )
    buyer2 = user_model.objects.create_user(
        email='wo-buyer2@example.com',
        password='EventEase#2026',
        full_name='WO Buyer 2',
    )

    org1 = OrganizerProfile.objects.create(user=org_user1, organization_name='Pulse Live', slug='pulse-live-wo')
    org2 = OrganizerProfile.objects.create(user=org_user2, organization_name='Stage Craft', slug='stage-craft-wo')

    cat_music = EventCategory.objects.create(name='Music WO', slug='music-wo')
    cat_comedy = EventCategory.objects.create(name='Comedy WO', slug='comedy-wo')
    now = timezone.now()

    ev1 = Event.objects.create(
        organizer=org1,
        category=cat_music,
        title='Neon Bass Arena',
        slug='neon-bass-arena-wo',
        description='Electronic live night.',
        venue_name='NSCI Dome',
        city='Mumbai',
        start_datetime=now + timedelta(days=5),
        end_datetime=now + timedelta(days=5, hours=4),
        capacity=200,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    ev2 = Event.objects.create(
        organizer=org2,
        category=cat_comedy,
        title='Mumbai Standup Gala',
        slug='mumbai-standup-gala-wo',
        description='Comedy showcase in Mumbai.',
        venue_name='Habitat',
        city='Mumbai',
        start_datetime=now + timedelta(days=6),
        end_datetime=now + timedelta(days=6, hours=3),
        capacity=120,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    ev3 = Event.objects.create(
        organizer=org1,
        category=cat_music,
        title='Indie Rooftop Bengaluru',
        slug='indie-rooftop-blr-wo',
        description='Live music in Bengaluru.',
        venue_name='Indiranagar Social',
        city='Bengaluru',
        start_datetime=now + timedelta(days=7),
        end_datetime=now + timedelta(days=7, hours=3),
        capacity=150,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    TicketType.objects.create(event=ev1, name='GA', price_paise=99900, total_quantity=100)
    TicketType.objects.create(event=ev2, name='GA', price_paise=49900, total_quantity=80)
    TicketType.objects.create(event=ev3, name='GA', price_paise=79900, total_quantity=90)

    return {
        'buyer1': buyer1,
        'buyer2': buyer2,
        'org1': org1,
        'org2': org2,
        'ev1': ev1,
        'ev2': ev2,
        'ev3': ev3,
    }


@pytest.mark.django_db
def test_saved_event_toggle_list_and_uniqueness(wishlist_offers_env):
    ev1 = wishlist_offers_env['ev1']
    ev2 = wishlist_offers_env['ev2']
    buyer1 = wishlist_offers_env['buyer1']

    anon = APIClient()
    assert anon.post(f'/api/events/{ev1.id}/toggle-save/').status_code == status.HTTP_401_UNAUTHORIZED
    assert anon.get('/api/events/saved/').status_code == status.HTTP_401_UNAUTHORIZED

    b1_client = _auth_client(buyer1.email)
    b2_client = _auth_client(wishlist_offers_env['buyer2'].email)

    # Save ev1
    save_resp = b1_client.post(f'/api/events/{ev1.id}/toggle-save/')
    assert save_resp.status_code == status.HTTP_201_CREATED
    assert save_resp.json() == {'saved': True, 'event_id': ev1.id}

    # UniqueConstraint enforces (user, event) uniqueness at DB level
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            SavedEvent.objects.create(user=buyer1, event=ev1)

    # Saved list & is_saved flag scoped to buyer1
    saved_list_resp = b1_client.get('/api/events/saved/')
    assert saved_list_resp.status_code == status.HTTP_200_OK
    assert [item['id'] for item in saved_list_resp.json()] == [ev1.id]
    assert saved_list_resp.json()[0]['is_saved'] is True

    detail_b1 = b1_client.get(f'/api/events/{ev1.id}/').json()
    assert detail_b1['is_saved'] is True
    # Category OR city matching includes ev3 (Music) and ev2 (Mumbai)
    similar_ids = {item['id'] for item in detail_b1['similar_events']}
    assert {ev2.id, wishlist_offers_env['ev3'].id}.issubset(similar_ids)

    assert b2_client.get(f'/api/events/{ev1.id}/').json()['is_saved'] is False
    assert b2_client.get('/api/events/saved/').json() == []

    # Toggle again unsaves ev1
    unsave_resp = b1_client.post(f'/api/events/{ev1.id}/toggle-save/')
    assert unsave_resp.status_code == status.HTTP_200_OK
    assert unsave_resp.json() == {'saved': False, 'event_id': ev1.id}
    assert b1_client.get('/api/events/saved/').json() == []


@pytest.mark.django_db
def test_public_offers_endpoint_filters_active_unexpired_and_event_scoped(wishlist_offers_env):
    now = timezone.now()
    org1 = wishlist_offers_env['org1']
    org2 = wishlist_offers_env['org2']
    ev1 = wishlist_offers_env['ev1']
    ev2 = wishlist_offers_env['ev2']

    PromoCode.objects.create(
        organizer=org1,
        event=None,
        code='PULSE20',
        discount_type=PromoCode.DiscountType.PERCENT,
        discount_value=20,
        max_uses=50,
        valid_until=now + timedelta(days=10),
        is_active=True,
    )
    PromoCode.objects.create(
        organizer=org2,
        event=ev2,
        code='MUMBAI150',
        discount_type=PromoCode.DiscountType.FLAT_PAISE,
        discount_value=15000,
        max_uses=20,
        valid_until=now + timedelta(days=5),
        is_active=True,
    )
    # Expired, inactive, and exhausted codes must be excluded
    PromoCode.objects.create(
        organizer=org1,
        code='EXPIRED10',
        discount_type=PromoCode.DiscountType.PERCENT,
        discount_value=10,
        valid_until=now - timedelta(hours=1),
        is_active=True,
    )
    PromoCode.objects.create(
        organizer=org1,
        code='DISABLED10',
        discount_type=PromoCode.DiscountType.PERCENT,
        discount_value=10,
        is_active=False,
    )
    PromoCode.objects.create(
        organizer=org1,
        code='MAXED10',
        discount_type=PromoCode.DiscountType.PERCENT,
        discount_value=10,
        max_uses=1,
        used_count=1,
        is_active=True,
    )

    anon = APIClient()
    all_resp = anon.get('/api/events/offers/')
    assert all_resp.status_code == status.HTTP_200_OK
    codes = {item['code']: item for item in all_resp.json()}
    assert set(codes.keys()) == {'PULSE20', 'MUMBAI150'}
    assert codes['PULSE20']['discount_summary'] == '20% OFF'
    assert codes['MUMBAI150']['discount_summary'] == '₹150 OFF'
    assert codes['MUMBAI150']['event_id'] == ev2.id

    ev1_resp = anon.get(f'/api/events/offers/?event_id={ev1.id}')
    assert ev1_resp.status_code == status.HTTP_200_OK
    assert [item['code'] for item in ev1_resp.json()] == ['PULSE20']
