from django.utils.text import slugify

from accounts.models import OrganizerProfile


def get_or_create_organizer_profile(user) -> OrganizerProfile:
    """Return the user's OrganizerProfile, provisioning a default profile if absent."""
    try:
        return user.organizer_profile
    except OrganizerProfile.DoesNotExist:
        base_slug = slugify(user.full_name) or f'organizer-{user.pk}'
        slug = base_slug
        counter = 1
        while OrganizerProfile.objects.filter(slug=slug).exists():
            slug = f'{base_slug}-{counter}'
            counter += 1
        return OrganizerProfile.objects.create(
            user=user,
            organization_name=user.full_name,
            slug=slug,
        )
