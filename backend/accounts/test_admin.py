import pytest
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile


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
def admin_accounts_env(db):
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='adm-cust@example.com',
        password='EventEase#2026',
        full_name='Customer User',
        role=user_model.Role.CUSTOMER,
    )
    org_user = user_model.objects.create_user(
        email='adm-org@example.com',
        password='EventEase#2026',
        full_name='Organizer User',
        role=user_model.Role.ORGANIZER,
    )
    admin = user_model.objects.create_superuser(
        email='adm-super@example.com',
        password='EventEase#2026',
        full_name='Super Admin',
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Horizon Live',
        slug='horizon-live',
    )
    return {
        'customer': customer,
        'org_user': org_user,
        'admin': admin,
        'organizer': organizer,
    }


@pytest.mark.django_db
def test_admin_user_and_organizer_management_permissions_and_actions(admin_accounts_env):
    anon = APIClient()
    cust = _auth_client(admin_accounts_env['customer'].email)
    org = _auth_client(admin_accounts_env['org_user'].email)
    admin = _auth_client(admin_accounts_env['admin'].email)
    org_id = admin_accounts_env['organizer'].id
    cust_id = admin_accounts_env['customer'].id
    admin_id = admin_accounts_env['admin'].id

    for endpoint in ('/api/auth/admin/users/', '/api/auth/admin/organizers/'):
        assert anon.get(endpoint).status_code == status.HTTP_401_UNAUTHORIZED
        assert cust.get(endpoint).status_code == status.HTTP_403_FORBIDDEN
        assert org.get(endpoint).status_code == status.HTTP_403_FORBIDDEN

    assert (
        cust.post(f'/api/auth/admin/organizers/{org_id}/verify/').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        org.post(f'/api/auth/admin/organizers/{org_id}/verify/').status_code
        == status.HTTP_403_FORBIDDEN
    )

    users_resp = admin.get('/api/auth/admin/users/?role=CUSTOMER')
    assert users_resp.status_code == status.HTTP_200_OK
    assert [u['email'] for u in users_resp.json()] == ['adm-cust@example.com']

    # Admin cannot deactivate or demote themselves
    self_demote = admin.patch(
        f'/api/auth/admin/users/{admin_id}/',
        {'is_active': False},
        format='json',
    )
    assert self_demote.status_code == status.HTTP_400_BAD_REQUEST

    # Admin deactivates customer
    toggle_resp = admin.patch(
        f'/api/auth/admin/users/{cust_id}/',
        {'is_active': False, 'role': 'ORGANIZER'},
        format='json',
    )
    assert toggle_resp.status_code == status.HTTP_200_OK
    assert toggle_resp.json()['is_active'] is False
    assert toggle_resp.json()['role'] == 'ORGANIZER'

    # Admin verifies and rejects organizer profile
    orgs_resp = admin.get('/api/auth/admin/organizers/')
    assert orgs_resp.status_code == status.HTTP_200_OK
    assert len(orgs_resp.json()) == 1

    verify_resp = admin.post(f'/api/auth/admin/organizers/{org_id}/verify/')
    assert verify_resp.status_code == status.HTTP_200_OK
    assert (
        verify_resp.json()['verification_status'] == OrganizerProfile.VerificationStatus.VERIFIED
    )

    reject_resp = admin.post(f'/api/auth/admin/organizers/{org_id}/reject/')
    assert reject_resp.status_code == status.HTTP_200_OK
    assert (
        reject_resp.json()['verification_status'] == OrganizerProfile.VerificationStatus.REJECTED
    )
