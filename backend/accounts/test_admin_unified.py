from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from events.models import Event, EventCategory
from tickets.models import CheckInStaff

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
def unified_admin_env(db):
    admin = User.objects.create_superuser(
        email='unified-admin@ticketbox.in',
        password='TicketBox#2026',
        full_name='Platform Admin',
    )
    customer = User.objects.create_user(
        email='unified-cust@ticketbox.in',
        password='TicketBox#2026',
        full_name='Maya Buyer',
        role=User.Role.CUSTOMER,
    )
    org_user = User.objects.create_user(
        email='unified-org@ticketbox.in',
        password='TicketBox#2026',
        full_name='Kabir Events',
        role=User.Role.ORGANIZER,
    )
    verified_org = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Kabir Live',
        slug='kabir-live',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    pending_org_user = User.objects.create_user(
        email='unified-pending-org@ticketbox.in',
        password='TicketBox#2026',
        full_name='Pending Org',
        role=User.Role.ORGANIZER,
    )
    pending_org = OrganizerProfile.objects.create(
        user=pending_org_user,
        organization_name='Unverified Co',
        slug='unverified-co',
        verification_status=OrganizerProfile.VerificationStatus.PENDING,
    )
    category = EventCategory.objects.create(name='Music', slug='music-unified')
    start = timezone.now() + timedelta(days=7)
    existing_event = Event.objects.create(
        organizer=verified_org,
        category=category,
        title='Existing Kabir Show',
        slug='existing-kabir-show',
        description='Live concert',
        venue_name='Main Dome',
        city='Bengaluru',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=200,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    return {
        'admin': admin,
        'customer': customer,
        'org_user': org_user,
        'verified_org': verified_org,
        'pending_org': pending_org,
        'category': category,
        'existing_event': existing_event,
    }


@pytest.mark.django_db
def test_admin_creates_users_for_all_roles_and_enforces_403(unified_admin_env):
    anon = APIClient()
    cust_client = _auth_client(unified_admin_env['customer'].email)
    org_client = _auth_client(unified_admin_env['org_user'].email)
    admin_client = _auth_client(unified_admin_env['admin'].email)
    verified_org = unified_admin_env['verified_org']

    # Non-admins must be blocked
    assert anon.post('/api/admin/users/', {}, format='json').status_code == status.HTTP_401_UNAUTHORIZED
    assert (
        cust_client.post('/api/admin/users/', {'email': 'x@ticketbox.in'}, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        org_client.post('/api/admin/users/', {'email': 'x@ticketbox.in'}, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )

    # 1. Create Customer
    cust_resp = admin_client.post(
        '/api/admin/users/',
        {
            'full_name': 'New Attendee',
            'email': 'new-cust@ticketbox.in',
            'password': 'StrongPass#2026',
            'role': 'CUSTOMER',
        },
        format='json',
    )
    assert cust_resp.status_code == status.HTTP_201_CREATED
    assert cust_resp.json()['role'] == User.Role.CUSTOMER

    # 2. Create Organizer (auto-creates VERIFIED OrganizerProfile)
    org_resp = admin_client.post(
        '/api/admin/users/',
        {
            'full_name': 'Rohan Stage',
            'email': 'rohan-org@ticketbox.in',
            'password': 'StrongPass#2026',
            'role': 'ORGANIZER',
            'organization_name': 'Rohan Productions',
        },
        format='json',
    )
    assert org_resp.status_code == status.HTTP_201_CREATED
    org_data = org_resp.json()
    assert org_data['role'] == User.Role.ORGANIZER
    assert org_data['organization_name'] == 'Rohan Productions'
    assert org_data['organizer_verification_status'] == OrganizerProfile.VerificationStatus.VERIFIED

    # 3. Create Check-in Staff with organizer_id (accepting CHECKIN_STAFF alias)
    staff_resp = admin_client.post(
        '/api/admin/users/',
        {
            'full_name': 'Gate Scanner',
            'email': 'gate-staff@ticketbox.in',
            'password': 'StrongPass#2026',
            'role': 'CHECKIN_STAFF',
            'organizer_id': verified_org.id,
        },
        format='json',
    )
    assert staff_resp.status_code == status.HTTP_201_CREATED
    staff_data = staff_resp.json()
    assert staff_data['role'] == User.Role.STAFF
    assert staff_data['is_check_in_staff'] is True
    assert staff_data['assigned_events_count'] == 1
    assert CheckInStaff.objects.filter(
        user_id=staff_data['id'],
        event=unified_admin_env['existing_event'],
        is_active=True,
    ).exists()

    # Staff user can sign in via /api/auth/staff/login/
    cache.clear()
    staff_login = anon.post(
        '/api/auth/staff/login/',
        {'email': 'gate-staff@ticketbox.in', 'password': 'StrongPass#2026'},
        format='json',
    )
    assert staff_login.status_code == status.HTTP_200_OK
    assert staff_login.json()['user']['role'] == User.Role.STAFF

    # Role filter query ?role=STAFF returns check-in staff
    staff_list = admin_client.get('/api/admin/users/?role=STAFF')
    assert staff_list.status_code == status.HTTP_200_OK
    assert any(u['email'] == 'gate-staff@ticketbox.in' for u in staff_list.json())

    # Admin updates customer role to STAFF and assigns organizer
    patch_resp = admin_client.patch(
        f"/api/admin/users/{cust_resp.json()['id']}/",
        {'role': 'STAFF', 'organizer_id': verified_org.id},
        format='json',
    )
    assert patch_resp.status_code == status.HTTP_200_OK
    assert patch_resp.json()['role'] == User.Role.STAFF
    assert patch_resp.json()['assigned_events_count'] == 1


@pytest.mark.django_db
def test_admin_lists_and_publishes_event_on_behalf_of_approved_organizer(unified_admin_env):
    cust_client = _auth_client(unified_admin_env['customer'].email)
    org_client = _auth_client(unified_admin_env['org_user'].email)
    admin_client = _auth_client(unified_admin_env['admin'].email)

    start = (timezone.now() + timedelta(days=14)).isoformat()
    end = (timezone.now() + timedelta(days=14, hours=4)).isoformat()
    base_payload = {
        'organizer_id': unified_admin_env['verified_org'].id,
        'category': unified_admin_env['category'].id,
        'title': 'Admin Listed Arena Night',
        'description': 'High-energy concert managed via admin dashboard.',
        'venue_name': 'Palace Grounds',
        'city': 'Bengaluru',
        'state': 'Karnataka',
        'start_datetime': start,
        'end_datetime': end,
        'capacity': 500,
        'poster_url': 'https://cdn.example.com/posters/arena-night.jpg',
        'promo_video_url': 'https://cdn.example.com/videos/arena-teaser.mp4',
        'youtube_video_url': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'publish_immediately': True,
        'ticket_types': [
            {
                'name': 'VIP Pit',
                'price_paise': 299900,
                'total_quantity': 100,
                'max_per_booking': 6,
            },
            {
                'name': 'General',
                'price_paise': 99900,
                'total_quantity': 250,
                'max_per_booking': 10,
            },
        ],
    }

    # Non-admins cannot call POST /api/admin/events/
    assert (
        cust_client.post('/api/admin/events/', base_payload, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        org_client.post('/api/admin/events/', base_payload, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Rejects unapproved/pending organizer_id
    pending_payload = {**base_payload, 'organizer_id': unified_admin_env['pending_org'].id}
    pending_resp = admin_client.post('/api/admin/events/', pending_payload, format='json')
    assert pending_resp.status_code == status.HTTP_400_BAD_REQUEST

    # Admin creates & publishes immediately for approved organizer
    create_resp = admin_client.post('/api/admin/events/', base_payload, format='json')
    assert create_resp.status_code == status.HTTP_201_CREATED
    created = create_resp.json()
    assert created['title'] == 'Admin Listed Arena Night'
    assert created['approval_status'] == Event.ApprovalStatus.APPROVED
    assert created['is_published'] is True
    assert created['organizer_name'] == 'Kabir Live'
    assert len(created['ticket_types']) == 2

    # Appears on public catalog immediately
    public_resp = APIClient().get('/api/events/')
    assert public_resp.status_code == status.HTTP_200_OK
    assert any(ev['id'] == created['id'] for ev in public_resp.json())

    # Admin can preview organizer studio APIs cleanly, while customer remains blocked
    assert admin_client.get('/api/events/organizer/').status_code == status.HTTP_200_OK
    assert admin_client.get('/api/bookings/organizer/analytics/').status_code == status.HTTP_200_OK
    assert cust_client.get('/api/events/organizer/').status_code == status.HTTP_403_FORBIDDEN
