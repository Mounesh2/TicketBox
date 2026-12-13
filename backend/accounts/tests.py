import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction

from accounts.models import OrganizerProfile, UserProfile


@pytest.mark.django_db
def test_create_user_and_superuser():
    user_model = get_user_model()
    user = user_model.objects.create_user(
        email='Attendee@Example.com',
        password='StrongPassword123!',
        full_name='Aarav Sharma',
        phone_number='+919876543210',
    )
    assert user.email == 'attendee@example.com'
    assert user.check_password('StrongPassword123!')
    assert user.role == user_model.Role.CUSTOMER
    assert user.is_active is True
    assert user.is_staff is False
    assert user.created_at is not None
    assert user.updated_at is not None

    admin = user_model.objects.create_superuser(
        email='admin@example.com',
        password='AdminPassword123!',
        full_name='Platform Admin',
    )
    assert admin.role == user_model.Role.ADMIN
    assert admin.is_staff is True
    assert admin.is_superuser is True


@pytest.mark.django_db
def test_user_email_must_be_unique():
    user_model = get_user_model()
    user_model.objects.create_user(
        email='dup@example.com',
        password='StrongPassword123!',
        full_name='First User',
    )
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            user_model.objects.create_user(
                email='dup@example.com',
                password='StrongPassword123!',
                full_name='Second User',
            )


@pytest.mark.django_db
def test_user_profile_and_organizer_profile_one_to_one():
    user_model = get_user_model()
    organizer_user = user_model.objects.create_user(
        email='org@example.com',
        password='StrongPassword123!',
        full_name='Priya Nair',
        role=user_model.Role.ORGANIZER,
    )
    profile = UserProfile.objects.create(
        user=organizer_user,
        city='Bengaluru',
        state='Karnataka',
        country='India',
    )
    organizer_profile = OrganizerProfile.objects.create(
        user=organizer_user,
        organization_name='Pulse Live Events',
        slug='pulse-live-events',
        support_email='support@pulselive.in',
    )

    assert organizer_user.profile == profile
    assert organizer_user.organizer_profile == organizer_profile
    assert organizer_profile.verification_status == OrganizerProfile.VerificationStatus.PENDING

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            UserProfile.objects.create(user=organizer_user, city='Mumbai')

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            OrganizerProfile.objects.create(
                user=organizer_user,
                organization_name='Duplicate Org',
                slug='duplicate-org',
            )
