import pytest
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import UserProfile


@pytest.mark.django_db
def test_register_customer_hashes_password_and_ignores_frontend_role():
    client = APIClient()
    payload = {
        'email': 'NewUser@Example.com',
        'full_name': 'New User',
        'phone_number': '+919876543210',
        'password': 'EventEase#2026',
        'password_confirm': 'EventEase#2026',
        'role': 'ADMIN',
        'is_staff': True,
        'is_superuser': True,
    }

    response = client.post('/api/auth/register/', payload, format='json')

    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()
    assert data['user']['email'] == 'newuser@example.com'
    assert data['user']['role'] == 'CUSTOMER'
    assert 'password' not in data['user']
    assert 'access' in data['tokens']
    assert 'refresh' in data['tokens']

    user_model = get_user_model()
    user = user_model.objects.get(email='newuser@example.com')
    assert user.role == user_model.Role.CUSTOMER
    assert user.is_staff is False
    assert user.is_superuser is False
    assert user.password != 'EventEase#2026'
    assert user.check_password('EventEase#2026')
    assert UserProfile.objects.filter(user=user).exists()


@pytest.mark.django_db
def test_register_validates_email_and_duplicate_case_insensitive():
    client = APIClient()
    invalid_email_response = client.post(
        '/api/auth/register/',
        {
            'email': 'not-an-email',
            'full_name': 'Bad Email',
            'password': 'EventEase#2026',
            'password_confirm': 'EventEase#2026',
        },
        format='json',
    )
    assert invalid_email_response.status_code == status.HTTP_400_BAD_REQUEST
    assert 'email' in invalid_email_response.json()

    user_model = get_user_model()
    user_model.objects.create_user(
        email='existing@example.com',
        password='EventEase#2026',
        full_name='Existing User',
    )

    duplicate_response = client.post(
        '/api/auth/register/',
        {
            'email': 'EXISTING@example.com',
            'full_name': 'Duplicate User',
            'password': 'EventEase#2026',
            'password_confirm': 'EventEase#2026',
        },
        format='json',
    )
    assert duplicate_response.status_code == status.HTTP_400_BAD_REQUEST
    assert 'email' in duplicate_response.json()


@pytest.mark.django_db
def test_register_validates_password_strength_and_mismatch():
    client = APIClient()

    weak_response = client.post(
        '/api/auth/register/',
        {
            'email': 'weak@example.com',
            'full_name': 'Weak Password',
            'password': '123',
            'password_confirm': '123',
        },
        format='json',
    )
    assert weak_response.status_code == status.HTTP_400_BAD_REQUEST
    assert 'password' in weak_response.json()

    mismatch_response = client.post(
        '/api/auth/register/',
        {
            'email': 'mismatch@example.com',
            'full_name': 'Mismatch Password',
            'password': 'EventEase#2026',
            'password_confirm': 'Different#2026',
        },
        format='json',
    )
    assert mismatch_response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
def test_login_returns_jwt_tokens_and_rejects_invalid_credentials():
    user_model = get_user_model()
    user_model.objects.create_user(
        email='login@example.com',
        password='EventEase#2026',
        full_name='Login User',
    )
    inactive = user_model.objects.create_user(
        email='inactive@example.com',
        password='EventEase#2026',
        full_name='Inactive User',
        is_active=False,
    )
    assert inactive.is_active is False

    client = APIClient()
    success = client.post(
        '/api/auth/login/',
        {'email': 'LOGIN@example.com', 'password': 'EventEase#2026'},
        format='json',
    )
    assert success.status_code == status.HTTP_200_OK
    payload = success.json()
    assert payload['user']['email'] == 'login@example.com'
    assert 'password' not in payload['user']
    assert 'access' in payload['tokens']
    assert 'refresh' in payload['tokens']

    wrong_pw = client.post(
        '/api/auth/login/',
        {'email': 'login@example.com', 'password': 'WrongPassword!'},
        format='json',
    )
    assert wrong_pw.status_code == status.HTTP_401_UNAUTHORIZED

    inactive_resp = client.post(
        '/api/auth/login/',
        {'email': 'inactive@example.com', 'password': 'EventEase#2026'},
        format='json',
    )
    assert inactive_resp.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.django_db
def test_jwt_token_refresh_rotates_and_blacklists_old_refresh():
    user_model = get_user_model()
    user_model.objects.create_user(
        email='refresh@example.com',
        password='EventEase#2026',
        full_name='Refresh User',
    )
    client = APIClient()
    login_resp = client.post(
        '/api/auth/login/',
        {'email': 'refresh@example.com', 'password': 'EventEase#2026'},
        format='json',
    )
    old_refresh = login_resp.json()['tokens']['refresh']

    refresh_resp = client.post(
        '/api/auth/token/refresh/',
        {'refresh': old_refresh},
        format='json',
    )
    assert refresh_resp.status_code == status.HTTP_200_OK
    assert 'access' in refresh_resp.json()
    assert 'refresh' in refresh_resp.json()

    reused_resp = client.post(
        '/api/auth/token/refresh/',
        {'refresh': old_refresh},
        format='json',
    )
    assert reused_resp.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.django_db
def test_logout_blacklists_refresh_token_and_requires_auth():
    user_model = get_user_model()
    user_model.objects.create_user(
        email='logout@example.com',
        password='EventEase#2026',
        full_name='Logout User',
    )
    client = APIClient()

    unauth_resp = client.post('/api/auth/logout/', {'refresh': 'dummy'}, format='json')
    assert unauth_resp.status_code == status.HTTP_401_UNAUTHORIZED

    login_resp = client.post(
        '/api/auth/login/',
        {'email': 'logout@example.com', 'password': 'EventEase#2026'},
        format='json',
    )
    tokens = login_resp.json()['tokens']

    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    logout_resp = client.post(
        '/api/auth/logout/',
        {'refresh': tokens['refresh']},
        format='json',
    )
    assert logout_resp.status_code == status.HTTP_200_OK

    client.credentials()
    refresh_after_logout = client.post(
        '/api/auth/token/refresh/',
        {'refresh': tokens['refresh']},
        format='json',
    )
    assert refresh_after_logout.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.django_db
def test_profile_requires_auth_and_updates_safely():
    user_model = get_user_model()
    user = user_model.objects.create_user(
        email='profile@example.com',
        password='EventEase#2026',
        full_name='Profile User',
    )
    client = APIClient()

    unauth_get = client.get('/api/auth/profile/')
    assert unauth_get.status_code == status.HTTP_401_UNAUTHORIZED

    login_resp = client.post(
        '/api/auth/login/',
        {'email': 'profile@example.com', 'password': 'EventEase#2026'},
        format='json',
    )
    access = login_resp.json()['tokens']['access']
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')

    get_resp = client.get('/api/auth/profile/')
    assert get_resp.status_code == status.HTTP_200_OK
    assert get_resp.json()['email'] == 'profile@example.com'
    assert get_resp.json()['role'] == 'CUSTOMER'

    patch_resp = client.patch(
        '/api/auth/profile/',
        {
            'full_name': 'Updated Name',
            'phone_number': '+919999988888',
            'bio': 'Music lover',
            'city': 'Pune',
            'role': 'ADMIN',
            'email': 'hijacked@example.com',
        },
        format='json',
    )
    assert patch_resp.status_code == status.HTTP_200_OK
    updated = patch_resp.json()
    assert updated['full_name'] == 'Updated Name'
    assert updated['city'] == 'Pune'
    assert updated['bio'] == 'Music lover'
    assert updated['role'] == 'CUSTOMER'
    assert updated['email'] == 'profile@example.com'

    user.refresh_from_db()
    assert user.role == user_model.Role.CUSTOMER
    assert user.email == 'profile@example.com'


@pytest.mark.django_db
def test_change_password_validates_old_and_new_password():
    user_model = get_user_model()
    user = user_model.objects.create_user(
        email='pwchange@example.com',
        password='OldPassword#2026',
        full_name='Password User',
    )
    client = APIClient()

    unauth_resp = client.post('/api/auth/change-password/', {}, format='json')
    assert unauth_resp.status_code == status.HTTP_401_UNAUTHORIZED

    login_resp = client.post(
        '/api/auth/login/',
        {'email': 'pwchange@example.com', 'password': 'OldPassword#2026'},
        format='json',
    )
    access = login_resp.json()['tokens']['access']
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')

    wrong_old = client.post(
        '/api/auth/change-password/',
        {
            'old_password': 'NotTheOldPassword!',
            'new_password': 'NewStrongPassword#2026',
            'new_password_confirm': 'NewStrongPassword#2026',
        },
        format='json',
    )
    assert wrong_old.status_code == status.HTTP_400_BAD_REQUEST

    weak_new = client.post(
        '/api/auth/change-password/',
        {
            'old_password': 'OldPassword#2026',
            'new_password': 'short',
            'new_password_confirm': 'short',
        },
        format='json',
    )
    assert weak_new.status_code == status.HTTP_400_BAD_REQUEST

    valid_change = client.post(
        '/api/auth/change-password/',
        {
            'old_password': 'OldPassword#2026',
            'new_password': 'NewStrongPassword#2026',
            'new_password_confirm': 'NewStrongPassword#2026',
        },
        format='json',
    )
    assert valid_change.status_code == status.HTTP_200_OK

    user.refresh_from_db()
    assert user.check_password('NewStrongPassword#2026')

    client.credentials()
    old_login = client.post(
        '/api/auth/login/',
        {'email': 'pwchange@example.com', 'password': 'OldPassword#2026'},
        format='json',
    )
    assert old_login.status_code == status.HTTP_401_UNAUTHORIZED

    new_login = client.post(
        '/api/auth/login/',
        {'email': 'pwchange@example.com', 'password': 'NewStrongPassword#2026'},
        format='json',
    )
    assert new_login.status_code == status.HTTP_200_OK


@pytest.mark.django_db
def test_role_based_access_control():
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='rbac-cust@example.com',
        password='EventEase#2026',
        full_name='Customer User',
        role=user_model.Role.CUSTOMER,
    )
    organizer = user_model.objects.create_user(
        email='rbac-org@example.com',
        password='EventEase#2026',
        full_name='Organizer User',
        role=user_model.Role.ORGANIZER,
    )
    admin = user_model.objects.create_superuser(
        email='rbac-admin@example.com',
        password='EventEase#2026',
        full_name='Admin User',
    )

    def _login(email):
        c = APIClient()
        resp = c.post(
            '/api/auth/login/',
            {'email': email, 'password': 'EventEase#2026'},
            format='json',
        )
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.json()['tokens']['access']}")
        return c

    anon = APIClient()
    assert anon.get('/api/auth/roles/customer/').status_code == status.HTTP_401_UNAUTHORIZED
    assert anon.get('/api/auth/roles/organizer/').status_code == status.HTTP_401_UNAUTHORIZED
    assert (
        anon.patch(
            f'/api/auth/admin/users/{customer.id}/role/',
            {'role': 'ORGANIZER'},
            format='json',
        ).status_code
        == status.HTTP_401_UNAUTHORIZED
    )

    cust_client = _login(customer.email)
    org_client = _login(organizer.email)
    admin_client = _login(admin.email)

    assert cust_client.get('/api/auth/roles/customer/').status_code == status.HTTP_200_OK
    assert org_client.get('/api/auth/roles/customer/').status_code == status.HTTP_403_FORBIDDEN

    assert org_client.get('/api/auth/roles/organizer/').status_code == status.HTTP_200_OK
    assert cust_client.get('/api/auth/roles/organizer/').status_code == status.HTTP_403_FORBIDDEN

    assert (
        cust_client.patch(
            f'/api/auth/admin/users/{customer.id}/role/',
            {'role': 'ADMIN'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        org_client.patch(
            f'/api/auth/admin/users/{customer.id}/role/',
            {'role': 'ORGANIZER'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )

    promote_resp = admin_client.patch(
        f'/api/auth/admin/users/{customer.id}/role/',
        {'role': 'ORGANIZER'},
        format='json',
    )
    assert promote_resp.status_code == status.HTTP_200_OK
    customer.refresh_from_db()
    assert customer.role == user_model.Role.ORGANIZER
