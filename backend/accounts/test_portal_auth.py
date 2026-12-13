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


@pytest.fixture
def portal_users(db):
    customer = User.objects.create_user(
        email='portal-cust@ticketbox.test',
        password='TicketBox#2026',
        full_name='Portal Customer',
        role=User.Role.CUSTOMER,
    )
    staff_user = User.objects.create_user(
        email='portal-staff@ticketbox.test',
        password='TicketBox#2026',
        full_name='Portal Staff',
        role=User.Role.CUSTOMER,
    )
    org_user = User.objects.create_user(
        email='portal-org@ticketbox.test',
        password='TicketBox#2026',
        full_name='Portal Organizer',
        role=User.Role.ORGANIZER,
    )
    admin_user = User.objects.create_user(
        email='portal-admin@ticketbox.test',
        password='TicketBox#2026',
        full_name='Portal Admin',
        role=User.Role.ADMIN,
    )
    org = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Portal Events',
        slug='portal-events-rbac',
    )
    cat = EventCategory.objects.create(name='Music', slug='music-portal')
    start = timezone.now() + timedelta(days=5)
    ev = Event.objects.create(
        organizer=org,
        category=cat,
        title='Portal Concert',
        slug='portal-concert-rbac',
        description='Test event.',
        venue_name='Hall 1',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    CheckInStaff.objects.create(
        event=ev,
        user=staff_user,
        assigned_by=org_user,
        is_active=True,
    )
    return {
        'customer': customer,
        'staff_user': staff_user,
        'org_user': org_user,
        'admin_user': admin_user,
    }


@pytest.mark.django_db
def test_separate_portal_login_endpoints_enforce_role_rbac(portal_users):
    client = APIClient()

    # Customer login portal accepts CUSTOMER, rejects ORGANIZER and ADMIN
    assert (
        client.post(
            '/api/auth/customer/login/',
            {'email': portal_users['customer'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_200_OK
    )
    assert (
        client.post(
            '/api/auth/customer/login/',
            {'email': portal_users['org_user'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        client.post(
            '/api/auth/customer/login/',
            {'email': portal_users['admin_user'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Organizer login portal accepts ORGANIZER, rejects CUSTOMER and ADMIN
    cache.clear()
    org_ok = client.post(
        '/api/auth/organizer/login/',
        {'email': portal_users['org_user'].email, 'password': 'TicketBox#2026'},
        format='json',
    )
    assert org_ok.status_code == status.HTTP_200_OK
    assert org_ok.json()['user']['role'] == User.Role.ORGANIZER
    assert (
        client.post(
            '/api/auth/organizer/login/',
            {'email': portal_users['customer'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        client.post(
            '/api/auth/organizer/login/',
            {'email': portal_users['admin_user'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Admin login portal accepts ADMIN, rejects CUSTOMER and ORGANIZER
    cache.clear()
    admin_ok = client.post(
        '/api/auth/admin/login/',
        {'email': portal_users['admin_user'].email, 'password': 'TicketBox#2026'},
        format='json',
    )
    assert admin_ok.status_code == status.HTTP_200_OK
    assert admin_ok.json()['user']['role'] == User.Role.ADMIN
    assert (
        client.post(
            '/api/auth/admin/login/',
            {'email': portal_users['customer'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        client.post(
            '/api/auth/admin/login/',
            {'email': portal_users['org_user'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Staff login portal accepts active CheckInStaff, ORGANIZER, ADMIN; rejects non-staff CUSTOMER
    cache.clear()
    staff_ok = client.post(
        '/api/auth/staff/login/',
        {'email': portal_users['staff_user'].email, 'password': 'TicketBox#2026'},
        format='json',
    )
    assert staff_ok.status_code == status.HTTP_200_OK
    assert staff_ok.json()['user']['is_check_in_staff'] is True
    assert (
        client.post(
            '/api/auth/staff/login/',
            {'email': portal_users['org_user'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_200_OK
    )
    assert (
        client.post(
            '/api/auth/staff/login/',
            {'email': portal_users['customer'].email, 'password': 'TicketBox#2026'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )


@pytest.mark.django_db
def test_organizer_self_registration_creates_pending_profile_and_tokens():
    client = APIClient()
    resp = client.post(
        '/api/auth/organizer/register/',
        {
            'email': 'neworg@example.com',
            'full_name': 'New Organizer',
            'phone_number': '+919988776655',
            'organization_name': 'Horizon Live Co',
            'description': 'Concerts and festivals',
            'website': 'https://horizonlive.example.com',
            'password': 'StrongPassword#2026',
            'password_confirm': 'StrongPassword#2026',
        },
        format='json',
    )
    assert resp.status_code == status.HTTP_201_CREATED
    payload = resp.json()
    assert payload['user']['role'] == User.Role.ORGANIZER
    assert payload['organizer']['organization_name'] == 'Horizon Live Co'
    assert payload['organizer']['verification_status'] == 'pending'
    assert 'access' in payload['tokens']
