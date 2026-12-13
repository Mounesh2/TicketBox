from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from bookings.models import Booking
from events.models import Event, EventCategory, TicketType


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
def event_actors(db):
    user_model = get_user_model()
    customer = user_model.objects.create_user(
        email='cust-ev@example.com',
        password='EventEase#2026',
        full_name='Customer One',
        role=user_model.Role.CUSTOMER,
    )
    org1_user = user_model.objects.create_user(
        email='org1-ev@example.com',
        password='EventEase#2026',
        full_name='Organizer One',
        role=user_model.Role.ORGANIZER,
    )
    org2_user = user_model.objects.create_user(
        email='org2-ev@example.com',
        password='EventEase#2026',
        full_name='Organizer Two',
        role=user_model.Role.ORGANIZER,
    )
    admin = user_model.objects.create_superuser(
        email='admin-ev@example.com',
        password='EventEase#2026',
        full_name='Admin One',
    )
    org1_profile = OrganizerProfile.objects.create(
        user=org1_user,
        organization_name='Pulse Events',
        slug='pulse-events',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    org2_profile = OrganizerProfile.objects.create(
        user=org2_user,
        organization_name='Nova Shows',
        slug='nova-shows',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    music = EventCategory.objects.create(name='Music', slug='music')
    tech = EventCategory.objects.create(name='Technology', slug='technology')
    return {
        'customer': customer,
        'org1_user': org1_user,
        'org2_user': org2_user,
        'admin': admin,
        'org1_profile': org1_profile,
        'org2_profile': org2_profile,
        'music': music,
        'tech': tech,
    }


@pytest.mark.django_db
def test_organizer_create_edit_poster_ticket_types_and_delete(event_actors, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    org_client = _auth_client(event_actors['org1_user'].email)

    start = (timezone.now() + timedelta(days=14)).replace(microsecond=0)
    end = start + timedelta(hours=4)

    create_resp = org_client.post(
        '/api/events/organizer/',
        {
            'category': event_actors['music'].id,
            'title': 'Sunburn Arena Pune',
            'description': 'Electronic music night.',
            'venue_name': 'Mahalaxmi Lawns',
            'address': 'Kharadi Road',
            'city': 'Pune',
            'state': 'Maharashtra',
            'country': 'India',
            'start_datetime': start.isoformat(),
            'end_datetime': end.isoformat(),
            'capacity': 500,
            'approval_status': 'approved',
            'is_published': True,
        },
        format='json',
    )
    assert create_resp.status_code == status.HTTP_201_CREATED
    event_data = create_resp.json()
    event_id = event_data['id']
    assert event_data['approval_status'] == Event.ApprovalStatus.PENDING
    assert event_data['is_published'] is False

    # Upload poster via multipart/form-data
    poster = SimpleUploadedFile('poster.png', b'\x89PNG\r\n\x1a\nfake', content_type='image/png')
    poster_resp = org_client.post(
        f'/api/events/organizer/{event_id}/poster/',
        {'banner_image': poster},
        format='multipart',
    )
    assert poster_resp.status_code == status.HTTP_200_OK
    assert poster_resp.json()['banner_image'] is not None

    # Edit event details
    edit_resp = org_client.patch(
        f'/api/events/organizer/{event_id}/',
        {'title': 'Sunburn Arena Pune Live', 'city': 'Mumbai'},
        format='json',
    )
    assert edit_resp.status_code == status.HTTP_200_OK
    assert edit_resp.json()['title'] == 'Sunburn Arena Pune Live'
    assert edit_resp.json()['city'] == 'Mumbai'

    # Add ticket category with price in paise and quantity
    tt_resp = org_client.post(
        f'/api/events/organizer/{event_id}/ticket-types/',
        {
            'name': 'VIP Pass',
            'description': 'Front row access',
            'price_paise': 249900,
            'total_quantity': 100,
            'max_per_booking': 5,
        },
        format='json',
    )
    assert tt_resp.status_code == status.HTTP_201_CREATED
    tt_id = tt_resp.json()['id']
    assert tt_resp.json()['price_paise'] == 249900
    assert tt_resp.json()['total_quantity'] == 100

    # Edit ticket type
    tt_edit = org_client.patch(
        f'/api/events/organizer/{event_id}/ticket-types/{tt_id}/',
        {'price_paise': 299900, 'total_quantity': 120},
        format='json',
    )
    assert tt_edit.status_code == status.HTTP_200_OK
    assert tt_edit.json()['price_paise'] == 299900
    assert tt_edit.json()['total_quantity'] == 120

    # Delete allowed when there are no bookings
    del_resp = org_client.delete(f'/api/events/organizer/{event_id}/')
    assert del_resp.status_code == status.HTTP_204_NO_CONTENT
    assert not Event.objects.filter(id=event_id).exists()


@pytest.mark.django_db
def test_event_delete_blocked_when_bookings_exist(event_actors):
    org_client = _auth_client(event_actors['org1_user'].email)
    start = timezone.now() + timedelta(days=10)
    event = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['music'],
        title='Booked Event',
        slug='booked-event',
        description='Has bookings.',
        venue_name='Town Hall',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
    )
    Booking.objects.create(
        user=event_actors['customer'],
        event=event,
        booking_reference='EVT-DEL-001',
        total_quantity=1,
        total_amount_paise=50000,
    )

    del_resp = org_client.delete(f'/api/events/organizer/{event.id}/')
    assert del_resp.status_code == status.HTTP_400_BAD_REQUEST
    assert Event.objects.filter(id=event.id).exists()


@pytest.mark.django_db
def test_date_price_and_quantity_validations(event_actors):
    org_client = _auth_client(event_actors['org1_user'].email)
    now = timezone.now()

    # End before start
    bad_dates = org_client.post(
        '/api/events/organizer/',
        {
            'category': event_actors['tech'].id,
            'title': 'Bad Dates',
            'description': 'Invalid dates.',
            'venue_name': 'Hub',
            'city': 'Bengaluru',
            'start_datetime': (now + timedelta(days=5)).isoformat(),
            'end_datetime': (now + timedelta(days=4)).isoformat(),
            'capacity': 50,
        },
        format='json',
    )
    assert bad_dates.status_code == status.HTTP_400_BAD_REQUEST

    # Start in the past
    past_start = org_client.post(
        '/api/events/organizer/',
        {
            'category': event_actors['tech'].id,
            'title': 'Past Event',
            'description': 'Past start.',
            'venue_name': 'Hub',
            'city': 'Bengaluru',
            'start_datetime': (now - timedelta(days=1)).isoformat(),
            'end_datetime': (now + timedelta(days=1)).isoformat(),
            'capacity': 50,
        },
        format='json',
    )
    assert past_start.status_code == status.HTTP_400_BAD_REQUEST

    # Valid event for ticket type validation
    valid_event_resp = org_client.post(
        '/api/events/organizer/',
        {
            'category': event_actors['tech'].id,
            'title': 'Tech Summit',
            'description': 'Conference.',
            'venue_name': 'Convention Center',
            'city': 'Bengaluru',
            'start_datetime': (now + timedelta(days=10)).isoformat(),
            'end_datetime': (now + timedelta(days=10, hours=6)).isoformat(),
            'capacity': 50,
        },
        format='json',
    )
    event_id = valid_event_resp.json()['id']

    # Negative price
    neg_price = org_client.post(
        f'/api/events/organizer/{event_id}/ticket-types/',
        {'name': 'Bad Price', 'price_paise': -100, 'total_quantity': 10},
        format='json',
    )
    assert neg_price.status_code == status.HTTP_400_BAD_REQUEST

    # Zero quantity
    zero_qty = org_client.post(
        f'/api/events/organizer/{event_id}/ticket-types/',
        {'name': 'Zero Qty', 'price_paise': 10000, 'total_quantity': 0},
        format='json',
    )
    assert zero_qty.status_code == status.HTTP_400_BAD_REQUEST

    # Exceeds event capacity
    over_cap = org_client.post(
        f'/api/events/organizer/{event_id}/ticket-types/',
        {'name': 'Too Many', 'price_paise': 10000, 'total_quantity': 60},
        format='json',
    )
    assert over_cap.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
def test_access_control_customer_cannot_use_organizer_and_organizer_ownership(event_actors):
    cust_client = _auth_client(event_actors['customer'].email)
    org1_client = _auth_client(event_actors['org1_user'].email)
    org2_client = _auth_client(event_actors['org2_user'].email)
    anon = APIClient()

    assert anon.get('/api/events/organizer/').status_code == status.HTTP_401_UNAUTHORIZED
    assert cust_client.get('/api/events/organizer/').status_code == status.HTTP_403_FORBIDDEN
    assert cust_client.post('/api/events/organizer/', {}, format='json').status_code == status.HTTP_403_FORBIDDEN

    start = timezone.now() + timedelta(days=5)
    org1_event = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['music'],
        title='Org1 Only Event',
        slug='org1-only-event',
        description='Owned by org1.',
        venue_name='Club',
        city='Delhi',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
    )

    assert org2_client.get(f'/api/events/organizer/{org1_event.id}/').status_code == status.HTTP_403_FORBIDDEN
    assert (
        org2_client.patch(
            f'/api/events/organizer/{org1_event.id}/',
            {'title': 'Stolen'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert org2_client.delete(f'/api/events/organizer/{org1_event.id}/').status_code == status.HTTP_403_FORBIDDEN
    assert org1_client.get(f'/api/events/organizer/{org1_event.id}/').status_code == status.HTTP_200_OK


@pytest.mark.django_db
def test_admin_approval_rejection_publish_and_public_filtering(event_actors):
    admin_client = _auth_client(event_actors['admin'].email)
    cust_client = _auth_client(event_actors['customer'].email)
    org1_client = _auth_client(event_actors['org1_user'].email)

    day1 = (timezone.now() + timedelta(days=10)).replace(hour=18, minute=0, second=0, microsecond=0)
    day2 = (timezone.now() + timedelta(days=20)).replace(hour=10, minute=0, second=0, microsecond=0)

    ev_music = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['music'],
        title='Jazz Festival',
        slug='jazz-festival',
        description='Smooth jazz evening.',
        venue_name='Blue Note',
        city='Mumbai',
        start_datetime=day1,
        end_datetime=day1 + timedelta(hours=4),
        capacity=300,
    )
    ev_tech = Event.objects.create(
        organizer=event_actors['org2_profile'],
        category=event_actors['tech'],
        title='DjangoCon India',
        slug='djangocon-india',
        description='Python web conference.',
        venue_name='Tech Park',
        city='Bengaluru',
        start_datetime=day2,
        end_datetime=day2 + timedelta(hours=6),
        capacity=400,
    )
    TicketType.objects.create(
        event=ev_music,
        name='General',
        price_paise=99900,
        total_quantity=200,
    )

    # Non-admin cannot approve/reject/publish
    assert cust_client.post(f'/api/events/admin/{ev_music.id}/approve/').status_code == status.HTTP_403_FORBIDDEN
    assert org1_client.post(f'/api/events/admin/{ev_music.id}/approve/').status_code == status.HTTP_403_FORBIDDEN

    # Unapproved & unpublished events must not appear publicly
    assert cust_client.get('/api/events/').json() == []
    assert cust_client.get(f'/api/events/{ev_music.id}/').status_code == status.HTTP_404_NOT_FOUND

    # Cannot publish before approval
    pre_pub = admin_client.post(f'/api/events/admin/{ev_music.id}/publish/')
    assert pre_pub.status_code == status.HTTP_400_BAD_REQUEST

    # Approve ev_music -> still not public until published
    app_resp = admin_client.post(f'/api/events/admin/{ev_music.id}/approve/')
    assert app_resp.status_code == status.HTTP_200_OK
    assert app_resp.json()['approval_status'] == Event.ApprovalStatus.APPROVED
    assert cust_client.get('/api/events/').json() == []

    # Publish ev_music -> now visible publicly
    pub_resp = admin_client.post(f'/api/events/admin/{ev_music.id}/publish/')
    assert pub_resp.status_code == status.HTTP_200_OK
    assert pub_resp.json()['is_published'] is True

    # Approve & publish ev_tech, then reject a third event
    assert admin_client.post(f'/api/events/admin/{ev_tech.id}/approve/').status_code == status.HTTP_200_OK
    assert admin_client.post(f'/api/events/admin/{ev_tech.id}/publish/').status_code == status.HTTP_200_OK

    ev_rejected = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['music'],
        title='Rejected Event',
        slug='rejected-event',
        description='Should stay hidden.',
        venue_name='Nowhere',
        city='Mumbai',
        start_datetime=day1,
        end_datetime=day1 + timedelta(hours=2),
        capacity=50,
    )
    rej_resp = admin_client.post(
        f'/api/events/admin/{ev_rejected.id}/reject/',
        {'rejection_reason': 'Incomplete venue permit.'},
        format='json',
    )
    assert rej_resp.status_code == status.HTTP_200_OK
    assert rej_resp.json()['approval_status'] == Event.ApprovalStatus.REJECTED

    # Public listing, search, category, city, date filters, and detail view
    all_public = cust_client.get('/api/events/')
    assert all_public.status_code == status.HTTP_200_OK
    assert len(all_public.json()) == 2

    search_resp = cust_client.get('/api/events/?search=Jazz')
    assert [e['id'] for e in search_resp.json()] == [ev_music.id]

    cat_resp = cust_client.get('/api/events/?category=technology')
    assert [e['id'] for e in cat_resp.json()] == [ev_tech.id]

    city_resp = cust_client.get('/api/events/?city=mumbai')
    assert [e['id'] for e in city_resp.json()] == [ev_music.id]

    date_resp = cust_client.get(f'/api/events/?date={day2.date().isoformat()}')
    assert [e['id'] for e in date_resp.json()] == [ev_tech.id]

    detail_resp = cust_client.get(f'/api/events/{ev_music.id}/')
    assert detail_resp.status_code == status.HTTP_200_OK
    assert detail_resp.json()['title'] == 'Jazz Festival'
    assert len(detail_resp.json()['ticket_types']) == 1
    assert cust_client.get(f'/api/events/{ev_rejected.id}/').status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.django_db
def test_poster_upload_rejects_disallowed_type_and_oversized_file(event_actors, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    org_client = _auth_client(event_actors['org1_user'].email)
    start = timezone.now() + timedelta(days=5)
    ev = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['music'],
        title='Poster Guard Event',
        slug='poster-guard-event',
        description='Test poster upload security.',
        venue_name='Auditorium',
        city='Pune',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=100,
    )

    bad_svg = SimpleUploadedFile(
        'evil.svg',
        b'<svg onload="alert(1)"></svg>',
        content_type='image/svg+xml',
    )
    svg_resp = org_client.post(
        f'/api/events/organizer/{ev.id}/poster/',
        {'banner_image': bad_svg},
        format='multipart',
    )
    assert svg_resp.status_code == status.HTTP_400_BAD_REQUEST

    oversized = SimpleUploadedFile(
        'huge.png',
        b'\x89PNG' + (b'0' * (5 * 1024 * 1024 + 10)),
        content_type='image/png',
    )
    big_resp = org_client.post(
        f'/api/events/organizer/{ev.id}/poster/',
        {'banner_image': oversized},
        format='multipart',
    )
    assert big_resp.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.django_db
def test_public_event_list_annotates_starting_price_and_available_tickets(event_actors):
    start = timezone.now() + timedelta(days=7)
    ev = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['music'],
        title='Acoustic Night',
        slug='acoustic-night',
        description='Live unplugged concert.',
        venue_name='Blue Frog',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=200,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    TicketType.objects.create(event=ev, name='VIP', price_paise=249900, total_quantity=30)
    TicketType.objects.create(event=ev, name='Early Bird', price_paise=79900, total_quantity=50, sold_quantity=10)
    TicketType.objects.create(event=ev, name='Inactive', price_paise=10000, total_quantity=10, is_active=False)

    anon = APIClient()
    resp = anon.get('/api/events/')
    assert resp.status_code == status.HTTP_200_OK
    item = next(row for row in resp.json() if row['id'] == ev.id)
    assert item['starting_price_paise'] == 79900
    assert item['available_tickets_count'] == 70

    # Add a higher-priced upcoming event earlier in the calendar to test sorting
    earlier = timezone.now() + timedelta(days=3)
    ev2 = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['tech'],
        title='Executive AI Summit',
        slug='executive-ai-summit',
        description='Leadership conference.',
        venue_name='JW Marriott',
        city='Pune',
        start_datetime=earlier,
        end_datetime=earlier + timedelta(hours=5),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    TicketType.objects.create(event=ev2, name='Delegate', price_paise=499900, total_quantity=40)

    upcoming_resp = anon.get('/api/events/?sort=upcoming')
    assert upcoming_resp.status_code == status.HTTP_200_OK
    upcoming_ids = [row['id'] for row in upcoming_resp.json()]
    assert upcoming_ids.index(ev2.id) < upcoming_ids.index(ev.id)

    price_asc_resp = anon.get('/api/events/?sort=price_asc')
    assert price_asc_resp.status_code == status.HTTP_200_OK
    asc_ids = [row['id'] for row in price_asc_resp.json()]
    assert asc_ids.index(ev.id) < asc_ids.index(ev2.id)

    price_desc_resp = anon.get('/api/events/?sort=price_desc')
    assert price_desc_resp.status_code == status.HTTP_200_OK
    desc_ids = [row['id'] for row in price_desc_resp.json()]
    assert desc_ids.index(ev2.id) < desc_ids.index(ev.id)

    # Slug lookup returns event details, organizer metadata, and similar_events in same category
    ev_music_2 = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['music'],
        title='Jazz Rooftop Evening',
        slug='jazz-rooftop-evening',
        description='Live quartet.',
        venue_name='Sky Lounge',
        city='Mumbai',
        start_datetime=earlier,
        end_datetime=earlier + timedelta(hours=3),
        capacity=80,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    slug_resp = anon.get(f'/api/events/{ev.slug}/')
    assert slug_resp.status_code == status.HTTP_200_OK
    slug_data = slug_resp.json()
    assert slug_data['id'] == ev.id
    assert slug_data['organizer_name'] == event_actors['org1_profile'].organization_name
    assert [s['id'] for s in slug_data['similar_events']] == [ev_music_2.id]


@pytest.mark.django_db
def test_event_promo_video_url_optional_and_serialized(event_actors):
    org_client = _auth_client(event_actors['org1_user'].email)
    start = (timezone.now() + timedelta(days=10)).replace(microsecond=0)
    end = start + timedelta(hours=4)

    # 1. Creating without promo_video_url succeeds and returns null safely
    resp_without = org_client.post(
        '/api/events/organizer/',
        {
            'category': event_actors['music'].id,
            'title': 'Acoustic Unplugged Night',
            'description': 'No video event.',
            'venue_name': 'Blue Frog',
            'city': 'Mumbai',
            'start_datetime': start.isoformat(),
            'end_datetime': end.isoformat(),
            'capacity': 120,
        },
        format='json',
    )
    assert resp_without.status_code == status.HTTP_201_CREATED
    ev_no_video_id = resp_without.json()['id']
    assert resp_without.json()['promo_video_url'] is None

    # 2. Creating with promo_video_url saves and returns it
    teaser_url = 'https://cdn.example.com/videos/sunburn-teaser.mp4'
    resp_with = org_client.post(
        '/api/events/organizer/',
        {
            'category': event_actors['music'].id,
            'title': 'Neon Arena Live',
            'description': 'Teaser video event.',
            'venue_name': 'MMR Ground',
            'city': 'Mumbai',
            'promo_video_url': teaser_url,
            'start_datetime': start.isoformat(),
            'end_datetime': end.isoformat(),
            'capacity': 500,
        },
        format='json',
    )
    assert resp_with.status_code == status.HTTP_201_CREATED
    ev_with_video_id = resp_with.json()['id']
    assert resp_with.json()['promo_video_url'] == teaser_url

    # Blank promo_video_url on PATCH clears back to null cleanly
    patch_clear = org_client.patch(
        f'/api/events/organizer/{ev_with_video_id}/',
        {'promo_video_url': ''},
        format='json',
    )
    assert patch_clear.status_code == status.HTTP_200_OK
    assert patch_clear.json()['promo_video_url'] is None

    # Restore teaser URL for public list & detail checks
    patch_set = org_client.patch(
        f'/api/events/organizer/{ev_with_video_id}/',
        {'promo_video_url': teaser_url},
        format='json',
    )
    assert patch_set.status_code == status.HTTP_200_OK

    Event.objects.filter(pk__in=[ev_no_video_id, ev_with_video_id]).update(
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )

    anon = APIClient()
    list_resp = anon.get('/api/events/')
    assert list_resp.status_code == status.HTTP_200_OK
    rows = {row['id']: row for row in list_resp.json()}
    assert rows[ev_no_video_id]['promo_video_url'] is None
    assert rows[ev_with_video_id]['promo_video_url'] == teaser_url

    detail_no_video = anon.get(f'/api/events/{ev_no_video_id}/')
    assert detail_no_video.status_code == status.HTTP_200_OK
    assert detail_no_video.json()['promo_video_url'] is None

    detail_with_video = anon.get(f'/api/events/{ev_with_video_id}/')
    assert detail_with_video.status_code == status.HTTP_200_OK
    assert detail_with_video.json()['promo_video_url'] == teaser_url


@pytest.mark.django_db
def test_scarcity_fields_and_price_quick_filters(event_actors):
    start = timezone.now() + timedelta(days=5)
    comedy = EventCategory.objects.create(name='Comedy', slug='comedy')

    # Event 1: 8 tickets left out of 100 -> filling fast (<= 10 & <= 25%)
    filling_ev = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=comedy,
        title='Standup Underground',
        slug='standup-underground',
        description='Late night standup.',
        venue_name='Habitat',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=2),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    TicketType.objects.create(
        event=filling_ev,
        name='Standard',
        price_paise=49900,
        total_quantity=100,
        sold_quantity=92,
    )

    # Event 2: 60 tickets left out of 100 -> not filling fast; free entry
    free_ev = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['music'],
        title='Community Park Jam',
        slug='community-park-jam',
        description='Open mic and acoustic jam.',
        venue_name='Cubbon Park',
        city='Bengaluru',
        start_datetime=start + timedelta(days=1),
        end_datetime=start + timedelta(days=1, hours=3),
        capacity=100,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    TicketType.objects.create(
        event=free_ev,
        name='Free RSVP',
        price_paise=0,
        total_quantity=100,
        sold_quantity=40,
    )

    # Event 3: expensive sold-out event -> 0 left -> not filling fast
    soldout_ev = Event.objects.create(
        organizer=event_actors['org1_profile'],
        category=event_actors['tech'],
        title='VIP Founders Gala',
        slug='vip-founders-gala',
        description='High ticket founders event.',
        venue_name='Taj Lands End',
        city='Mumbai',
        start_datetime=start + timedelta(days=2),
        end_datetime=start + timedelta(days=2, hours=4),
        capacity=50,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )
    TicketType.objects.create(
        event=soldout_ev,
        name='VIP',
        price_paise=299900,
        total_quantity=50,
        sold_quantity=50,
    )

    anon = APIClient()
    list_resp = anon.get('/api/events/')
    assert list_resp.status_code == status.HTTP_200_OK
    by_id = {row['id']: row for row in list_resp.json()}

    assert by_id[filling_ev.id]['available_tickets'] == 8
    assert by_id[filling_ev.id]['is_filling_fast'] is True
    assert by_id[free_ev.id]['available_tickets'] == 60
    assert by_id[free_ev.id]['is_filling_fast'] is False
    assert by_id[soldout_ev.id]['available_tickets'] == 0
    assert by_id[soldout_ev.id]['is_filling_fast'] is False

    # Detail endpoint exposes the exact same computed fields
    detail_resp = anon.get(f'/api/events/{filling_ev.slug}/')
    assert detail_resp.status_code == status.HTTP_200_OK
    assert detail_resp.json()['available_tickets'] == 8
    assert detail_resp.json()['is_filling_fast'] is True

    # Under ₹999 filter (max_price_paise=99900) excludes 299900 event
    under_999 = anon.get('/api/events/?max_price_paise=99900')
    assert under_999.status_code == status.HTTP_200_OK
    under_ids = {row['id'] for row in under_999.json()}
    assert {filling_ev.id, free_ev.id}.issubset(under_ids)
    assert soldout_ev.id not in under_ids

    # Free Entry filter (is_free=true) returns only free_ev
    free_only = anon.get('/api/events/?is_free=true')
    assert free_only.status_code == status.HTTP_200_OK
    free_ids = {row['id'] for row in free_only.json()}
    assert free_ev.id in free_ids
    assert filling_ev.id not in free_ids
    assert soldout_ev.id not in free_ids
