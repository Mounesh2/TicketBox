from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from events.models import Event, EventCategory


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


@pytest.mark.django_db
def test_admin_category_management_permissions_and_delete_guard():
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='cat-cust@example.com',
        password='EventEase#2026',
        full_name='Cat Customer',
    )
    org_user = user_model.objects.create_user(
        email='cat-org@example.com',
        password='EventEase#2026',
        full_name='Cat Org',
        role=user_model.Role.ORGANIZER,
    )
    admin = user_model.objects.create_superuser(
        email='cat-admin@example.com',
        password='EventEase#2026',
        full_name='Cat Admin',
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Cat Co',
        slug='cat-co',
    )

    cust_client = _auth_client(customer.email)
    org_client = _auth_client(org_user.email)
    admin_client = _auth_client(admin.email)

    assert cust_client.get('/api/events/admin/categories/').status_code == status.HTTP_403_FORBIDDEN
    assert org_client.get('/api/events/admin/categories/').status_code == status.HTTP_403_FORBIDDEN

    create_resp = admin_client.post(
        '/api/events/admin/categories/',
        {'name': 'Workshops', 'description': 'Hands-on training'},
        format='json',
    )
    assert create_resp.status_code == status.HTTP_201_CREATED
    cat_id = create_resp.json()['id']

    list_resp = admin_client.get('/api/events/admin/categories/')
    assert list_resp.status_code == status.HTTP_200_OK
    assert len(list_resp.json()) == 1

    patch_resp = admin_client.patch(
        f'/api/events/admin/categories/{cat_id}/',
        {'name': 'Tech Workshops', 'is_active': False},
        format='json',
    )
    assert patch_resp.status_code == status.HTTP_200_OK
    assert patch_resp.json()['is_active'] is False

    # Cannot delete category when an event references it
    start = timezone.now() + timedelta(days=5)
    ev = Event.objects.create(
        organizer=organizer,
        category=EventCategory.objects.get(pk=cat_id),
        title='Workshop 1',
        slug='workshop-1',
        description='Desc',
        venue_name='Lab',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=2),
        capacity=30,
    )
    blocked_del = admin_client.delete(f'/api/events/admin/categories/{cat_id}/')
    assert blocked_del.status_code == status.HTTP_400_BAD_REQUEST

    ev.delete()
    allowed_del = admin_client.delete(f'/api/events/admin/categories/{cat_id}/')
    assert allowed_del.status_code == status.HTTP_204_NO_CONTENT
