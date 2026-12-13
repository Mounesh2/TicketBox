from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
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


@pytest.fixture
def cloudinary_env(db):
    user_model = get_user_model()
    org_user = user_model.objects.create_user(
        email='cloud-org@example.com',
        password='EventEase#2026',
        full_name='Cloud Organizer',
        role=user_model.Role.ORGANIZER,
    )
    cust_user = user_model.objects.create_user(
        email='cloud-cust@example.com',
        password='EventEase#2026',
        full_name='Cloud Customer',
        role=user_model.Role.CUSTOMER,
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='Cloud Events',
        slug='cloud-events',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    category = EventCategory.objects.create(name='Concerts', slug='concerts-cloud')
    now = timezone.now()
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='Cloudinary Arena Live',
        slug='cloudinary-arena-live',
        description='Cloud media test event.',
        venue_name='Dome',
        city='Mumbai',
        start_datetime=now + timedelta(days=5),
        end_datetime=now + timedelta(days=5, hours=3),
        capacity=200,
    )
    return {'org_user': org_user, 'cust_user': cust_user, 'event': event}


@override_settings(
    CLOUDINARY_ENABLED=True,
    CLOUDINARY_CLOUD_NAME='dzujozdne',
    CLOUDINARY_API_KEY='921584369392496',
    CLOUDINARY_API_SECRET='unit-test-secret',
)
def test_cloudinary_uploads_poster_gallery_and_promo_video(cloudinary_env, monkeypatch):
    upload_calls = []

    def fake_upload(file_obj, **kwargs):
        upload_calls.append({'name': getattr(file_obj, 'name', ''), **kwargs})
        folder = kwargs.get('folder', '')
        rtype = kwargs.get('resource_type', 'image')
        return {
            'secure_url': f'https://res.cloudinary.com/dzujozdne/{rtype}/upload/v1/{folder}/sample.out'
        }

    monkeypatch.setattr('cloudinary.uploader.upload', fake_upload)

    org_client = _auth_client(cloudinary_env['org_user'].email)
    cust_client = _auth_client(cloudinary_env['cust_user'].email)
    event = cloudinary_env['event']

    # Customer cannot upload promo video
    bad_role = cust_client.post(
        f'/api/events/organizer/{event.id}/promo-video/',
        {'promo_video_url': 'https://cdn.example.com/v.mp4'},
        format='json',
    )
    assert bad_role.status_code == status.HTTP_403_FORBIDDEN

    # Reject invalid video extension
    bad_ext = org_client.post(
        f'/api/events/organizer/{event.id}/promo-video/',
        {
            'promo_video': SimpleUploadedFile(
                'malware.exe', b'MZ...', content_type='application/octet-stream'
            )
        },
        format='multipart',
    )
    assert bad_ext.status_code == status.HTTP_400_BAD_REQUEST

    # Poster image upload routes to Cloudinary ticketbox/posters
    poster_resp = org_client.post(
        f'/api/events/organizer/{event.id}/poster/',
        {
            'banner_image': SimpleUploadedFile(
                'poster.png', b'\x89PNG\r\n\x1a\nfakeimg', content_type='image/png'
            )
        },
        format='multipart',
    )
    assert poster_resp.status_code == status.HTTP_200_OK
    assert poster_resp.json()['effective_poster_url'] == (
        'https://res.cloudinary.com/dzujozdne/image/upload/v1/ticketbox/posters/sample.out'
    )

    # Gallery image upload routes to Cloudinary ticketbox/gallery
    gal_resp = org_client.post(
        f'/api/events/organizer/{event.id}/gallery/',
        {
            'image': SimpleUploadedFile(
                'crowd.jpg', b'\xff\xd8\xff\xe0fakejpg', content_type='image/jpeg'
            ),
            'caption': 'Crowd View',
        },
        format='multipart',
    )
    assert gal_resp.status_code == status.HTTP_201_CREATED
    assert gal_resp.json()['resolved_url'] == (
        'https://res.cloudinary.com/dzujozdne/image/upload/v1/ticketbox/gallery/sample.out'
    )

    # Promo video upload routes to Cloudinary ticketbox/videos with resource_type='video'
    vid_resp = org_client.post(
        f'/api/events/organizer/{event.id}/promo-video/',
        {
            'promo_video': SimpleUploadedFile(
                'teaser.mp4', b'\x00\x00\x00\x18ftypmp42', content_type='video/mp4'
            )
        },
        format='multipart',
    )
    assert vid_resp.status_code == status.HTTP_200_OK
    assert vid_resp.json()['promo_video_url'] == (
        'https://res.cloudinary.com/dzujozdne/video/upload/v1/ticketbox/videos/sample.out'
    )
    assert [c['resource_type'] for c in upload_calls] == ['image', 'image', 'video']
