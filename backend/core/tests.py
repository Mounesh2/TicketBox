import pytest
from rest_framework import status
from rest_framework.test import APIClient


def test_api_root_lists_endpoints():
    client = APIClient()

    response = client.get('/api/')

    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data['status'] == 'success'
    assert data['endpoints']['health'] == '/api/health/'


def test_health_check_returns_success():
    client = APIClient()

    response = client.get('/api/health/')

    assert response.status_code == status.HTTP_200_OK
    assert response.json() == {
        'status': 'success',
        'message': 'TicketBox backend is running',
    }


def test_health_check_allows_react_cors_origin():
    client = APIClient()

    response = client.get('/api/health/', HTTP_ORIGIN='http://localhost:5173')

    assert response.status_code == status.HTTP_200_OK
    assert response['Access-Control-Allow-Origin'] == 'http://localhost:5173'


def test_cors_preflight_allows_idempotency_key_header():
    client = APIClient()

    response = client.options(
        '/api/bookings/',
        HTTP_ORIGIN='http://localhost:5173',
        HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST',
        HTTP_ACCESS_CONTROL_REQUEST_HEADERS='authorization,content-type,idempotency-key',
    )

    assert response.status_code == status.HTTP_200_OK
    allowed = response['Access-Control-Allow-Headers'].lower()
    assert 'idempotency-key' in allowed


@pytest.mark.django_db
def test_newsletter_subscription_validates_and_is_idempotent():
    client = APIClient()

    bad = client.post('/api/newsletter/subscribe/', {'email': 'not-an-email'}, format='json')
    assert bad.status_code == status.HTTP_400_BAD_REQUEST

    first = client.post('/api/newsletter/subscribe/', {'email': '  Fan@Example.com '}, format='json')
    assert first.status_code == status.HTTP_201_CREATED
    assert first.json()['email'] == 'fan@example.com'

    duplicate = client.post('/api/newsletter/subscribe/', {'email': 'fan@example.com'}, format='json')
    assert duplicate.status_code == status.HTTP_200_OK
    assert duplicate.json()['email'] == 'fan@example.com'


def test_database_from_url_parses_render_postgres_uri():
    from config.settings import _database_from_url

    parsed = _database_from_url(
        'postgresql://ticketbox_user:s3cr%40t@dpg-12345.oregon-postgres.render.com:5432/ticketbox_db'
    )
    assert parsed['ENGINE'] == 'django.db.backends.postgresql'
    assert parsed['NAME'] == 'ticketbox_db'
    assert parsed['USER'] == 'ticketbox_user'
    assert parsed['PASSWORD'] == 's3cr@t'
    assert parsed['HOST'] == 'dpg-12345.oregon-postgres.render.com'
    assert parsed['PORT'] == '5432'
    assert parsed['OPTIONS']['sslmode'] == 'require'

    # Handle bracketed domain hostnames and unencoded '@' in passwords (Python 3.14 urlparse safety)
    bracketed = _database_from_url(
        'postgresql://postgres:Mpattar@2003@[db.awliykjdumqicadxkdvi.supabase.co]:5432/postgres'
    )
    assert bracketed['USER'] == 'postgres'
    assert bracketed['PASSWORD'] == 'Mpattar@2003'
    assert bracketed['HOST'] == 'db.awliykjdumqicadxkdvi.supabase.co'
    assert bracketed['PORT'] == '5432'
    assert bracketed['NAME'] == 'postgres'
    assert bracketed['OPTIONS']['sslmode'] == 'require'

    ipv6 = _database_from_url('postgresql://pg:pw@[::1]:5432/localdb')
    assert ipv6['HOST'] == '::1'
    assert ipv6['PORT'] == '5432'
