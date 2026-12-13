from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import OrganizerProfile
from events.models import Event, EventCategory, EventGalleryImage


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
def media_actors(db):
    user_model = get_user_model()
    cust = user_model.objects.create_user(
        email='media-cust@example.com',
        password='EventEase#2026',
        full_name='Media Customer',
        role=user_model.Role.CUSTOMER,
    )
    org1_user = user_model.objects.create_user(
        email='media-org1@example.com',
        password='EventEase#2026',
        full_name='Media Org 1',
        role=user_model.Role.ORGANIZER,
    )
    org2_user = user_model.objects.create_user(
        email='media-org2@example.com',
        password='EventEase#2026',
        full_name='Media Org 2',
        role=user_model.Role.ORGANIZER,
    )
    org1 = OrganizerProfile.objects.create(user=org1_user, organization_name='CineLive', slug='cinelive-media')
    org2 = OrganizerProfile.objects.create(user=org2_user, organization_name='OtherLive', slug='otherlive-media')
    cat = EventCategory.objects.create(name='Music Media', slug='music-media')
    return {
        'cust': cust,
        'org1_user': org1_user,
        'org2_user': org2_user,
        'org1': org1,
        'org2': org2,
        'cat': cat,
    }


@pytest.mark.django_db
def test_event_thumbnail_url_fallback_and_youtube_validation(media_actors, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    org_client = _auth_client(media_actors['org1_user'].email)
    start = timezone.now() + timedelta(days=10)
    end = start + timedelta(hours=3)

    base_payload = {
        'category': media_actors['cat'].id,
        'title': 'Electric Night Festival',
        'description': 'Outdoor audio-visual showcase.',
        'venue_name': 'Jio Garden',
        'city': 'Mumbai',
        'start_datetime': start.isoformat(),
        'end_datetime': end.isoformat(),
        'capacity': 250,
    }

    # Reject non-YouTube domains
    bad_yt = org_client.post(
        '/api/events/organizer/',
        {**base_payload, 'youtube_video_url': 'https://vimeo.com/12345678'},
        format='json',
    )
    assert bad_yt.status_code == status.HTTP_400_BAD_REQUEST
    assert 'youtube_video_url' in bad_yt.json()

    spoof_yt = org_client.post(
        '/api/events/organizer/',
        {**base_payload, 'youtube_video_url': 'https://evil-youtube.com/watch?v=dQw4w9WgXcQ'},
        format='json',
    )
    assert spoof_yt.status_code == status.HTTP_400_BAD_REQUEST
    assert 'youtube_video_url' in spoof_yt.json()

    # Accept valid YouTube watch/short/youtu.be links and poster_url fallback
    poster_url = 'https://cdn.example.com/posters/electric-night.jpg'
    create_resp = org_client.post(
        '/api/events/organizer/',
        {
            **base_payload,
            'poster_url': poster_url,
            'youtube_video_url': 'https://youtu.be/dQw4w9WgXcQ',
        },
        format='json',
    )
    assert create_resp.status_code == status.HTTP_201_CREATED
    created = create_resp.json()
    assert created['poster_url'] == poster_url
    assert created['effective_poster_url'] == poster_url
    assert created['youtube_video_url'] == 'https://youtu.be/dQw4w9WgXcQ'

    # Uploading banner_image overrides effective_poster_url
    poster_file = SimpleUploadedFile('thumb.png', b'\x89PNG\r\n\x1a\nfake', content_type='image/png')
    upload_resp = org_client.post(
        f"/api/events/organizer/{created['id']}/poster/",
        {'banner_image': poster_file},
        format='multipart',
    )
    assert upload_resp.status_code == status.HTTP_200_OK
    assert upload_resp.json()['effective_poster_url'].startswith('/media/events/banners/')

    # Also accepts shorts URL on PATCH
    patch_resp = org_client.patch(
        f"/api/events/organizer/{created['id']}/",
        {'youtube_video_url': 'https://www.youtube.com/shorts/abcDEF12345'},
        format='json',
    )
    assert patch_resp.status_code == status.HTTP_200_OK
    assert patch_resp.json()['youtube_video_url'] == 'https://www.youtube.com/shorts/abcDEF12345'


@pytest.mark.django_db
def test_organizer_gallery_images_crud_permissions_and_public_detail(media_actors, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    start = timezone.now() + timedelta(days=12)
    event = Event.objects.create(
        organizer=media_actors['org1'],
        category=media_actors['cat'],
        title='Acoustic Arena',
        slug='acoustic-arena-media',
        description='Live unplugged concert.',
        venue_name='NCPA',
        city='Mumbai',
        poster_url='https://cdn.example.com/posters/acoustic.jpg',
        promo_video_url='https://cdn.example.com/videos/acoustic-preview.mp4',
        youtube_video_url='https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        start_datetime=start,
        end_datetime=start + timedelta(hours=3),
        capacity=150,
        approval_status=Event.ApprovalStatus.APPROVED,
        is_published=True,
    )

    org1_client = _auth_client(media_actors['org1_user'].email)
    org2_client = _auth_client(media_actors['org2_user'].email)
    cust_client = _auth_client(media_actors['cust'].email)

    # Other organizer & customer cannot add gallery images
    assert (
        org2_client.post(
            f'/api/events/organizer/{event.id}/gallery/',
            {'image_url': 'https://cdn.example.com/gal/1.jpg'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        cust_client.post(
            f'/api/events/organizer/{event.id}/gallery/',
            {'image_url': 'https://cdn.example.com/gal/1.jpg'},
            format='json',
        ).status_code
        == status.HTTP_403_FORBIDDEN
    )

    # Owner adds via image_url and via multipart file upload
    url_resp = org1_client.post(
        f'/api/events/organizer/{event.id}/gallery/',
        {
            'image_url': 'https://cdn.example.com/gal/stage.jpg',
            'caption': 'Main Stage Rig',
            'sort_order': 1,
        },
        format='json',
    )
    assert url_resp.status_code == status.HTTP_201_CREATED
    assert url_resp.json()['resolved_url'] == 'https://cdn.example.com/gal/stage.jpg'

    gal_file = SimpleUploadedFile('crowd.jpg', b'\xff\xd8\xff\xe0fakejpeg', content_type='image/jpeg')
    file_resp = org1_client.post(
        f'/api/events/organizer/{event.id}/gallery/',
        {'image': gal_file, 'caption': 'Packed Arena', 'sort_order': 2},
        format='multipart',
    )
    assert file_resp.status_code == status.HTTP_201_CREATED
    assert file_resp.json()['resolved_url'].startswith('/media/events/gallery/')

    # Public list & detail expose effective_poster_url, youtube_video_url, and gallery_images
    anon = APIClient()
    list_item = anon.get('/api/events/').json()[0]
    assert list_item['effective_poster_url'] == 'https://cdn.example.com/posters/acoustic.jpg'
    assert list_item['promo_video_url'] == 'https://cdn.example.com/videos/acoustic-preview.mp4'

    detail = anon.get(f'/api/events/{event.slug}/').json()
    assert detail['effective_poster_url'] == 'https://cdn.example.com/posters/acoustic.jpg'
    assert detail['youtube_video_url'] == 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    assert len(detail['gallery_images']) == 2
    assert detail['gallery_images'][0]['caption'] == 'Main Stage Rig'

    # Other organizer cannot delete; owner can delete
    img_id = url_resp.json()['id']
    assert (
        org2_client.delete(f'/api/events/organizer/{event.id}/gallery/{img_id}/').status_code
        == status.HTTP_403_FORBIDDEN
    )
    assert (
        org1_client.delete(f'/api/events/organizer/{event.id}/gallery/{img_id}/').status_code
        == status.HTTP_204_NO_CONTENT
    )
    assert EventGalleryImage.objects.filter(event=event).count() == 1
