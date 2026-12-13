from django.core.management.base import BaseCommand

from bookings.services import release_expired_reservations


class Command(BaseCommand):
    """Release expired PENDING ticket reservations back into available inventory."""

    help = 'Release expired PENDING ticket reservations and mark them EXPIRED.'

    def handle(self, *args, **options):
        released_count = release_expired_reservations()
        self.stdout.write(
            self.style.SUCCESS(f'Released {released_count} expired booking reservation(s).')
        )
