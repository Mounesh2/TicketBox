from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone

from accounts.models import OrganizerProfile
from bookings.models import Booking, BookingItem, CancellationRequest, Payment
from events.models import Event, EventCategory, TicketType


def _setup_booking_context():
    user_model = get_user_model()
    attendee = user_model.objects.create_user(
        email='buyer@example.com',
        password='StrongPassword123!',
        full_name='Rohan Verma',
    )
    org_user = user_model.objects.create_user(
        email='booking-org@example.com',
        password='StrongPassword123!',
        full_name='Booking Org',
        role=user_model.Role.ORGANIZER,
    )
    organizer = OrganizerProfile.objects.create(
        user=org_user,
        organization_name='FestHub',
        slug='festhub',
        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
    )
    category = EventCategory.objects.create(name='Comedy', slug='comedy')
    start = timezone.now() + timedelta(days=5)
    event = Event.objects.create(
        organizer=organizer,
        category=category,
        title='Standup Special',
        slug='standup-special',
        description='Evening comedy show.',
        venue_name='City Club',
        city='Mumbai',
        start_datetime=start,
        end_datetime=start + timedelta(hours=2),
        capacity=150,
        approval_status=Event.ApprovalStatus.APPROVED,
    )
    ticket_type = TicketType.objects.create(
        event=event,
        name='Standard',
        price_paise=49900,
        total_quantity=100,
    )
    return attendee, org_user, event, ticket_type


@pytest.mark.django_db
def test_booking_items_payment_in_paise_and_cancellation():
    attendee, reviewer, event, ticket_type = _setup_booking_context()

    booking = Booking.objects.create(
        user=attendee,
        event=event,
        booking_reference='EVT-2026-0001',
        total_quantity=2,
        total_amount_paise=99800,
    )
    item = BookingItem.objects.create(
        booking=booking,
        ticket_type=ticket_type,
        quantity=2,
        unit_price_paise=49900,
        subtotal_paise=99800,
    )
    assert item.subtotal_paise == 99800

    payment = Payment.objects.create(
        booking=booking,
        user=attendee,
        amount_paise=99800,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.SUCCEEDED,
        provider_order_id='order_123',
        provider_payment_id='pay_123',
        idempotency_key='idem_123',
    )
    assert isinstance(payment.amount_paise, int)
    assert payment.amount_paise == 99800

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Payment.objects.create(
                booking=booking,
                user=attendee,
                amount_paise=99800,
                provider=Payment.Provider.RAZORPAY,
                status=Payment.Status.SUCCEEDED,
                idempotency_key='idem_456',
            )

    cancellation = CancellationRequest.objects.create(
        booking=booking,
        requested_by=attendee,
        payment=payment,
        reason='Unable to attend',
        refund_amount_paise=99800,
        reviewed_by=reviewer,
    )
    assert cancellation.status == CancellationRequest.Status.PENDING
    assert cancellation.refund_amount_paise == 99800

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            CancellationRequest.objects.create(
                booking=booking,
                requested_by=attendee,
                reason='Duplicate pending cancellation',
            )


@pytest.mark.django_db
def test_payment_requires_positive_amount_paise():
    attendee, _, event, _ = _setup_booking_context()
    booking = Booking.objects.create(
        user=attendee,
        event=event,
        booking_reference='EVT-2026-0002',
        total_quantity=1,
        total_amount_paise=49900,
    )
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Payment.objects.create(
                booking=booking,
                user=attendee,
                amount_paise=0,
                idempotency_key='idem_zero',
            )
