from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import OrganizerProfile
from events.models import Event, EventCategory


def _auth_client(email: str) -> APIClient:
    user_model = get_user_model()
    user = user_model.objects.get(email=email)
    refresh = RefreshToken.for_user(user)
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')
    return client


@pytest.mark.django_db
def test_event_reporting_and_admin_moderation_permissions():
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='reporter@example.com',
        full_name='Reporter Fan',
        password='StrongPassword#2026',
        role=user_model.Role.CUSTOMER,
    )
    admin = user_model.objects.create_user(
        email='reportadmin@example.com',
        full_name='Report Admin',
        password='StrongPassword#2026',
        role=user_model.Role.ADMIN,
    )
    org_user = user_model.objects.create_user(
        email='reportorg@example.com',
        full_name='Report Org',
        password='StrongPassword#2026',
        role=user_model.Role.ORGANIZER,
    )
    org_profile = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Report Org Co',
        slug='report-org-co',
    )
    category = EventCategory.objects.create(name='RepMusic', slug='rep-music')
    start = timezone.now() + timedelta(days=5)
    event = Event.objects.create(
        organizer=org_profile,
        category=category,
        title='Questionable Show',
        slug='questionable-show',
        description='Event.',
        venue_name='Venue X',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=2),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )

    cust_client = _auth_client(customer.email)
    admin_client = _auth_client(admin.email)
    anon = APIClient()

    # Unauthenticated cannot report
    assert (
        anon.post(
            f'/api/events/{event.id}/report/',
            {'reason': 'misleading', 'details': 'Fake venue'},
            format='json',
        ).status_code
        == status.HTTP_401_UNAUTHORIZED
    )

    # Customer reports event
    rep_resp = cust_client.post(
        f'/api/events/{event.id}/report/',
        {'reason': 'misleading', 'details': 'Venue address seems incorrect.'},
        format='json',
    )
    assert rep_resp.status_code == status.HTTP_201_CREATED
    report_id = rep_resp.json()['id']

    # Customer cannot view admin reports queue
    assert cust_client.get('/api/events/admin/reports/').status_code == status.HTTP_403_FORBIDDEN

    # Admin lists & resolves report with unpublish=True
    admin_list = admin_client.get('/api/events/admin/reports/')
    assert admin_list.status_code == status.HTTP_200_OK
    assert any(r['id'] == report_id for r in admin_list.json())

    res_resp = admin_client.post(
        f'/api/events/admin/reports/{report_id}/resolve/',
        {'unpublish': True, 'admin_notes': 'Verified misleading venue; unpublished.'},
        format='json',
    )
    assert res_resp.status_code == status.HTTP_200_OK
    assert res_resp.json()['status'] == 'resolved'
    event.refresh_from_db()
    assert event.is_published is False
