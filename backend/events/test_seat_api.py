from datetime import timedelta

from asgiref.sync import async_to_sync
from channels.testing import WebsocketCommunicator
import pytest
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from config.asgi import application
from events.models import Event, EventCategory, Seat, SeatSection, TicketType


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
def seat_api_env(db):
    user_model = get_user_model()
    org_user = user_model.objects.create_user(
        email='seat-api-org@example.com',
        password='EventEase#2026',
        full_name='Seat API Org',
        role=user_model.Role.ORGANIZER,
    )
    other_org_user = user_model.objects.create_user(
        email='seat-api-org2@example.com',
        password='EventEase#2026',
        full_name='Other Org',
        role=user_model.Role.ORGANIZER,
    )
    customer = user_model.objects.create_user(
        email='seat-api-cust@example.com',
        password='EventEase#2026',
        full_name='Customer Viewer',
    )
    org = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Royal Stages',
        slug='royal-stages',
    )
    OrganizerProfile.objects.create(
        user=other_org_user,
        organization_name='Other Stages',
        slug='other-stages',
    )
    cat = EventCategory.objects.create(name='Concerts', slug='concerts-seat-api')
    start = timezone.now() + timedelta(days=7)
    event = Event.objects.create(
        organizer=org,
        category=cat,
        title='Grand Symphony',
        slug='grand-symphony-seat-api',
        description='Live concert with sections.',
        venue_name='NCPA Theatre',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=30,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    unpublished = Event.objects.create(
        organizer=org,
        category=cat,
        title='Hidden Draft Concert',
        slug='hidden-draft-concert',
        description='Not published yet.',
        venue_name='Studio',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=20,
        approval_status=Event.ApprovalStatus.PENDING,
        is_published=False,
    )
    return {
        'org_user': org_user,
        'other_org_user': other_org_user,
        'customer': customer,
        'event': event,
        'unpublished': unpublished,
    }


@pytest.mark.django_db
def test_organizer_configure_seating_layout_permissions_and_public_seat_map(seat_api_env):
    org_client = _auth_client(seat_api_env['org_user'].email)
    other_client = _auth_client(seat_api_env['other_org_user'].email)
    cust_client = _auth_client(seat_api_env['customer'].email)
    event = seat_api_env['event']

    payload = {
        'venue_type': 'auditorium',
        'stage_label': 'CONCERT STAGE',
        'sections': [
            {
                'name': 'VIP Section',
                'category_name': 'VIP',
                'price_paise': 299900,
                'max_per_booking': 5,
                'rows': ['A', 'B'],
                'seats_per_row': 5,
            },
            {
                'name': 'Premium Section',
                'category_name': 'Premium',
                'price_paise': 149900,
                'max_per_booking': 6,
                'rows': ['C', 'D'],
                'seats_per_row': 5,
            },
            {
                'name': 'Economy Section',
                'category_name': 'Economy',
                'price_paise': 79900,
                'max_per_booking': 8,
                'rows': ['E'],
                'seats_per_row': 5,
            },
        ],
    }

    # Customer and other organizer cannot configure seating
    assert (
        cust_client.post(f'/api/events/organizer/{event.id}/seating/', payload, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        other_client.post(f'/api/events/organizer/{event.id}/seating/', payload, format='json').status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Organizer configures full 25-seat auditorium layout
    resp = org_client.post(f'/api/events/organizer/{event.id}/seating/', payload, format='json')
    assert resp.status_code == status.HTTP_200_OK
    data = resp.json()
    assert data['venue_type'] == 'auditorium'
    assert data['has_seat_map'] is True
    assert data['stage_label'] == 'CONCERT STAGE'
    assert data['counts']['total'] == 25
    assert data['counts']['available'] == 25
    assert len(data['sections']) == 3
    assert data['sections'][0]['rows'][0]['row_label'] == 'A'
    assert [s['seat_label'] for s in data['sections'][0]['rows'][0]['seats']] == ['A1', 'A2', 'A3', 'A4', 'A5']

    # Exceeding event capacity (30) must fail
    oversized = {
        **payload,
        'sections': [
            {
                'name': 'Huge Section',
                'category_name': 'VIP',
                'price_paise': 100000,
                'rows': ['A', 'B', 'C', 'D'],
                'seats_per_row': 10,
            }
        ],
    }
    assert (
        org_client.post(f'/api/events/organizer/{event.id}/seating/', oversized, format='json').status_code
        == status.HTTP_400_BAD_REQUEST
    )

    # Public seat map exposes approved/published event seats and hides unpublished events
    anon = APIClient()
    pub_resp = anon.get(f'/api/events/{event.id}/seats/')
    assert pub_resp.status_code == status.HTTP_200_OK
    assert pub_resp.json()['counts']['total'] == 25
    assert anon.get(f"/api/events/{seat_api_env['unpublished'].id}/seats/").status_code == status.HTTP_404_NOT_FOUND

    # Organizer marks seat A1 unavailable -> total TicketType capacity syncs cleanly
    seat_a1 = Seat.objects.get(event=event, seat_label='A1')
    toggle_resp = org_client.patch(
        f'/api/events/organizer/{event.id}/seats/{seat_a1.id}/',
        {'status': Seat.Status.UNAVAILABLE},
        format='json',
    )
    assert toggle_resp.status_code == status.HTTP_200_OK
    assert toggle_resp.json()['status'] == 'unavailable'

    vip_tt = TicketType.objects.get(event=event, name='VIP')
    assert vip_tt.total_quantity == 9


@override_settings(
    CHANNEL_LAYERS={'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}}
)
@pytest.mark.django_db(transaction=True)
def test_websocket_broadcasts_live_seat_status_updates(seat_api_env):
    org_client = _auth_client(seat_api_env['org_user'].email)
    cust_client = _auth_client(seat_api_env['customer'].email)
    event = seat_api_env['event']

    setup_resp = org_client.post(
        f'/api/events/organizer/{event.id}/seating/',
        {
            'venue_type': 'theatre',
            'stage_label': 'SCREEN 1',
            'sections': [
                {
                    'name': 'VIP Section',
                    'category_name': 'VIP',
                    'price_paise': 200000,
                    'rows': ['A'],
                    'seats_per_row': 4,
                }
            ],
        },
        format='json',
    )
    assert setup_resp.status_code == status.HTTP_200_OK
    seat_a1 = Seat.objects.get(event=event, seat_label='A1')
    seat_a2 = Seat.objects.get(event=event, seat_label='A2')

    async def verify_ws_flow():
        communicator = WebsocketCommunicator(application, f'/ws/events/{event.id}/seats/')
        connected, _ = await communicator.connect()
        assert connected is True

        # Initial snapshot or ack shouldn't error; reserve A1 & A2 via HTTP
        return communicator

    async def receive_after_action():
        communicator = await verify_ws_flow()
        try:
            reserve_resp = await async_to_sync_reserve(cust_client, event.id, [seat_a1.id, seat_a2.id])
            assert reserve_resp.status_code == status.HTTP_201_CREATED
            msg = await communicator.receive_json_from(timeout=3)
            assert msg['type'] == 'seat_updates'
            updated = {item['seat_label']: item['status'] for item in msg['seats']}
            assert updated['A1'] == 'reserved'
            assert updated['A2'] == 'reserved'
        finally:
            await communicator.disconnect()

    from asgiref.sync import sync_to_async

    @sync_to_async
    def async_to_sync_reserve(client, ev_id, seat_ids):
        return client.post(
            '/api/bookings/',
            {'event_id': ev_id, 'seat_ids': seat_ids},
            format='json',
        )

    async_to_sync(receive_after_action)()
