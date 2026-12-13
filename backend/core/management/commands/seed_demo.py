from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from accounts.models import OrganizerProfile, UserProfile
from bookings.models import Booking, BookingItem, Payment, PromoCode
from events.models import Event, EventCategory, Seat, SeatSection, TicketType
from tickets.models import CheckInStaff
from tickets.services import issue_tickets_for_booking


class Command(BaseCommand):
    help = 'Seed realistic TicketBox demo users, categories, events, bookings, and tickets.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--password',
            required=True,
            help='Demo account password to set for newly created test users.',
        )

    def handle(self, *args, **options):
        password = options['password'].strip()
        if len(password) < 8:
            raise CommandError('Password must be at least 8 characters long.')

        user_model = get_user_model()
        now = timezone.now()

        with transaction.atomic():
            def get_or_create_demo_user(email, full_name, role, is_staff=False, is_superuser=False):
                user, created = user_model.objects.get_or_create(
                    email=email,
                    defaults={
                        'full_name': full_name,
                        'role': role,
                        'is_active': True,
                        'is_verified': True,
                        'is_staff': is_staff,
                        'is_superuser': is_superuser,
                    },
                )
                if created:
                    user.set_password(password)
                    user.save()
                UserProfile.objects.get_or_create(user=user, defaults={'city': 'Mumbai'})
                return user

            admin_user = get_or_create_demo_user(
                'admin@ticketbox.test',
                'Platform Admin',
                user_model.Role.ADMIN,
                is_staff=True,
                is_superuser=True,
            )
            org_user = get_or_create_demo_user(
                'organizer@ticketbox.test',
                'Riya Kapoor',
                user_model.Role.ORGANIZER,
            )
            cust_user = get_or_create_demo_user(
                'customer@ticketbox.test',
                'Aarav Mehta',
                user_model.Role.CUSTOMER,
            )
            staff_user = get_or_create_demo_user(
                'staff@ticketbox.test',
                'Vikram Gate Staff',
                user_model.Role.CUSTOMER,
            )

            org_profile, _ = OrganizerProfile.objects.get_or_create(
                user=org_user,
                defaults={
                    'organization_name': 'LiveNation India',
                    'slug': 'livenation-india',
                    'verification_status': OrganizerProfile.VerificationStatus.VERIFIED,
                    'verified_by': admin_user,
                    'verified_at': now,
                },
            )

            cats = {}
            for name, slug, desc in [
                ('Music', 'music', 'Concerts, festivals, and live gigs'),
                ('Technology', 'technology', 'Developer conferences and tech summits'),
                ('Comedy', 'comedy', 'Stand-up comedy tours and improv nights'),
                ('Workshops', 'workshops', 'Hands-on creative and coding sessions'),
            ]:
                cat, _ = EventCategory.objects.get_or_create(
                    slug=slug,
                    defaults={'name': name, 'description': desc, 'is_active': True},
                )
                cats[slug] = cat

            ev_music, _ = Event.objects.get_or_create(
                slug='sunburn-arena-live-2026',
                defaults={
                    'organizer': org_profile,
                    'category': cats['music'],
                    'title': 'Sunburn Arena Live 2026',
                    'description': 'High-energy electronic music night featuring headline DJs and immersive stage production.',
                    'venue_name': 'Mahalaxmi Racecourse',
                    'address': 'Dr E Moses Road, Worli',
                    'city': 'Mumbai',
                    'state': 'Maharashtra',
                    'start_datetime': now + timedelta(days=7),
                    'end_datetime': now + timedelta(days=7, hours=5),
                    'capacity': 500,
                    'base_hype_count': 1240,
                    'buzz_highlights': [
                        {
                            'icon': 'sparkles',
                            'title': 'Laser & Pyrotechnic Production',
                            'subtitle': 'Full 360-degree festival stage rig with synced visuals.',
                        },
                        {
                            'icon': 'music',
                            'title': 'Headline International DJs',
                            'subtitle': 'Five hours of nonstop sets till midnight.',
                        },
                        {
                            'icon': 'award',
                            'title': 'VIP Fan Pit Access',
                            'subtitle': 'Dedicated fast-track entry and elevated lounge.',
                        },
                    ],
                    'approval_status': Event.ApprovalStatus.APPROVED,
                    'approved_by': admin_user,
                    'approved_at': now,
                    'is_published': True,
                    'published_at': now,
                },
            )

            ev_tech, _ = Event.objects.get_or_create(
                slug='pyindia-summit-2026',
                defaults={
                    'organizer': org_profile,
                    'category': cats['technology'],
                    'title': 'PyIndia Summit 2026',
                    'description': 'Annual Python, Django, and AI engineering summit with keynotes and live labs.',
                    'venue_name': 'BIEC Convention Centre',
                    'address': 'Tumkur Road',
                    'city': 'Bengaluru',
                    'state': 'Karnataka',
                    'start_datetime': now + timedelta(days=14),
                    'end_datetime': now + timedelta(days=14, hours=8),
                    'capacity': 400,
                    'base_hype_count': 860,
                    'buzz_highlights': [
                        {
                            'icon': 'sparkles',
                            'title': 'Hands-on AI Engineering Labs',
                            'subtitle': 'Live production workshops with core maintainers.',
                        },
                        {
                            'icon': 'award',
                            'title': 'Verified Builder Certificate',
                            'subtitle': 'Includes session recordings and speaker Q&A access.',
                        },
                    ],
                    'approval_status': Event.ApprovalStatus.APPROVED,
                    'approved_by': admin_user,
                    'approved_at': now,
                    'is_published': True,
                    'published_at': now,
                },
            )

            ev_comedy, _ = Event.objects.get_or_create(
                slug='zakir-khan-comedy-special',
                defaults={
                    'organizer': org_profile,
                    'category': cats['comedy'],
                    'title': 'Zakir Khan Comedy Special',
                    'description': 'An evening of observational stand-up comedy and storytelling.',
                    'venue_name': 'Bal Gandharva Rang Mandir',
                    'address': 'JM Road',
                    'city': 'Pune',
                    'state': 'Maharashtra',
                    'start_datetime': now + timedelta(days=10),
                    'end_datetime': now + timedelta(days=10, hours=3),
                    'capacity': 300,
                    'venue_type': Event.VenueType.THEATRE,
                    'has_seat_map': True,
                    'stage_label': 'MAIN STAGE',
                    'base_hype_count': 1580,
                    'buzz_highlights': [
                        {
                            'icon': 'sparkles',
                            'title': 'All-New 90-Minute Special',
                            'subtitle': 'Fresh crowd work and unreleased touring material.',
                        },
                        {
                            'icon': 'award',
                            'title': 'Reserved Theatre Seating',
                            'subtitle': 'Pick your exact row and seat on the interactive map.',
                        },
                    ],
                    'approval_status': Event.ApprovalStatus.APPROVED,
                    'approved_by': admin_user,
                    'approved_at': now,
                    'is_published': True,
                    'published_at': now,
                },
            )

            Event.objects.get_or_create(
                slug='indie-acoustic-night-pending',
                defaults={
                    'organizer': org_profile,
                    'category': cats['music'],
                    'title': 'Indie Acoustic Night (Pending Approval)',
                    'description': 'Unplugged indie artists showcase awaiting admin review.',
                    'venue_name': 'Siri Fort Auditorium',
                    'city': 'Delhi',
                    'state': 'Delhi',
                    'start_datetime': now + timedelta(days=21),
                    'end_datetime': now + timedelta(days=21, hours=4),
                    'capacity': 250,
                    'approval_status': Event.ApprovalStatus.PENDING,
                    'is_published': False,
                },
            )

            tt_music_ga, _ = TicketType.objects.get_or_create(
                event=ev_music,
                name='General Admission',
                defaults={'price_paise': 99900, 'total_quantity': 300, 'max_per_booking': 6},
            )
            TicketType.objects.get_or_create(
                event=ev_music,
                name='VIP Lounge',
                defaults={'price_paise': 299900, 'total_quantity': 100, 'max_per_booking': 4},
            )
            TicketType.objects.get_or_create(
                event=ev_tech,
                name='Standard Pass',
                defaults={'price_paise': 149900, 'total_quantity': 250, 'max_per_booking': 5},
            )
            TicketType.objects.get_or_create(
                event=ev_tech,
                name='Workshop + Pass',
                defaults={'price_paise': 349900, 'total_quantity': 100, 'max_per_booking': 3},
            )
            tt_comedy_balcony, _ = TicketType.objects.get_or_create(
                event=ev_comedy,
                name='Balcony',
                defaults={'price_paise': 79900, 'total_quantity': 30, 'max_per_booking': 6},
            )
            tt_comedy_front, _ = TicketType.objects.get_or_create(
                event=ev_comedy,
                name='Front Row',
                defaults={'price_paise': 199900, 'total_quantity': 16, 'max_per_booking': 4},
            )

            if (
                not ev_comedy.seat_sections.exists()
                and not ev_comedy.bookings.filter(
                    status__in=[Booking.Status.PENDING, Booking.Status.CONFIRMED]
                ).exists()
                and not ev_comedy.ticket_types.filter(
                    Q(reserved_quantity__gt=0) | Q(sold_quantity__gt=0)
                ).exists()
            ):
                ev_comedy.venue_type = Event.VenueType.THEATRE
                ev_comedy.has_seat_map = True
                ev_comedy.stage_label = ev_comedy.stage_label or 'MAIN STAGE'
                ev_comedy.save(update_fields=['venue_type', 'has_seat_map', 'stage_label', 'updated_at'])

                tt_comedy_front.total_quantity = 16
                tt_comedy_front.save(update_fields=['total_quantity', 'updated_at'])
                tt_comedy_balcony.total_quantity = 30
                tt_comedy_balcony.save(update_fields=['total_quantity', 'updated_at'])

                sec_front = SeatSection.objects.create(
                    event=ev_comedy,
                    ticket_type=tt_comedy_front,
                    name='Front Row',
                    display_order=1,
                )
                sec_balcony = SeatSection.objects.create(
                    event=ev_comedy,
                    ticket_type=tt_comedy_balcony,
                    name='Balcony',
                    display_order=2,
                )
                seeded_seats = []
                for row_label in ('A', 'B'):
                    for num in range(1, 9):
                        seeded_seats.append(
                            Seat(
                                event=ev_comedy,
                                section=sec_front,
                                ticket_type=tt_comedy_front,
                                row_label=row_label,
                                seat_number=num,
                                seat_label=f'{row_label}{num}',
                                status=Seat.Status.AVAILABLE,
                            )
                        )
                for row_label in ('C', 'D', 'E'):
                    for num in range(1, 11):
                        seeded_seats.append(
                            Seat(
                                event=ev_comedy,
                                section=sec_balcony,
                                ticket_type=tt_comedy_balcony,
                                row_label=row_label,
                                seat_number=num,
                                seat_label=f'{row_label}{num}',
                                status=Seat.Status.AVAILABLE,
                            )
                        )
                Seat.objects.bulk_create(seeded_seats)

            # Assign check-in staff for live gate testing
            CheckInStaff.objects.get_or_create(
                event=ev_music,
                user=staff_user,
                defaults={'assigned_by': org_user, 'is_active': True, 'notes': 'Main Gate'},
            )
            CheckInStaff.objects.get_or_create(
                event=ev_tech,
                user=staff_user,
                defaults={'assigned_by': org_user, 'is_active': True, 'notes': 'Registration Desk'},
            )

            # Seed 1 confirmed booking + electronic ticket for immediate PDF / Check-In testing
            confirmed_booking, bk_created = Booking.objects.get_or_create(
                booking_reference='TBX-DEMO-1001',
                defaults={
                    'user': cust_user,
                    'event': ev_music,
                    'status': Booking.Status.CONFIRMED,
                    'total_quantity': 1,
                    'total_amount_paise': tt_music_ga.price_paise,
                    'confirmed_at': now,
                },
            )
            if bk_created:
                tt_music_ga.sold_quantity += 1
                tt_music_ga.save(update_fields=['sold_quantity', 'updated_at'])
                BookingItem.objects.create(
                    booking=confirmed_booking,
                    ticket_type=tt_music_ga,
                    quantity=1,
                    unit_price_paise=tt_music_ga.price_paise,
                    subtotal_paise=tt_music_ga.price_paise,
                )
                Payment.objects.create(
                    booking=confirmed_booking,
                    user=cust_user,
                    amount_paise=tt_music_ga.price_paise,
                    provider=Payment.Provider.RAZORPAY,
                    status=Payment.Status.SUCCEEDED,
                    provider_order_id='order_demo_1001',
                    provider_payment_id='pay_demo_1001',
                    idempotency_key='idem_demo_1001',
                    paid_at=now,
                )
                issue_tickets_for_booking(confirmed_booking)

            tickets = list(confirmed_booking.tickets.all())
            for t in tickets:
                self.stdout.write(
                    f'READY_TICKET: {t.ticket_code} | QR: ticketbox://ticket/{t.qr_token}'
                )

            PromoCode.objects.get_or_create(
                code='TICKET20',
                defaults={
                    'organizer': org_profile,
                    'event': None,
                    'discount_type': PromoCode.DiscountType.PERCENT,
                    'discount_value': 20,
                    'max_uses': 500,
                    'valid_until': now + timedelta(days=90),
                    'is_active': True,
                },
            )
            PromoCode.objects.get_or_create(
                code='FLAT200',
                defaults={
                    'organizer': org_profile,
                    'event': ev_comedy,
                    'discount_type': PromoCode.DiscountType.FLAT_PAISE,
                    'discount_value': 20000,
                    'max_uses': 200,
                    'valid_until': now + timedelta(days=60),
                    'is_active': True,
                },
            )
            self.stdout.write(self.style.SUCCESS('Demo data seeded successfully.'))
