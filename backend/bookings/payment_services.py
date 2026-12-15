import hashlib
import hmac
import json
import secrets

import razorpay
import razorpay.errors
import requests
from django.conf import settings
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from bookings.models import Booking, BookingSeat, Payment, PaymentWebhookEvent
from bookings.services import release_expired_reservations
from events.models import Seat, TicketType
from events.realtime import broadcast_seat_updates
from tickets.services import issue_tickets_for_booking


def _get_razorpay_credentials() -> tuple[str, str]:
    key_id = getattr(settings, 'RAZORPAY_KEY_ID', '').strip()
    key_secret = getattr(settings, 'RAZORPAY_KEY_SECRET', '').strip()
    if not key_id or not key_secret:
        raise ValidationError({'detail': 'Razorpay test credentials are not configured.'})
    return key_id, key_secret


def _get_razorpay_client():
    key_id, key_secret = _get_razorpay_credentials()
    return razorpay.Client(auth=(key_id, key_secret)), key_id


def verify_checkout_signature(order_id: str, payment_id: str, signature: str) -> bool:
    """Verify Razorpay Checkout HMAC-SHA256 signature on order_id|payment_id."""
    _, key_secret = _get_razorpay_credentials()
    if not order_id or not payment_id or not signature:
        return False
    message = f'{order_id}|{payment_id}'.encode('utf-8')
    expected = hmac.new(key_secret.encode('utf-8'), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_webhook_signature(raw_body: bytes, signature: str) -> bool:
    """Verify Razorpay webhook HMAC-SHA256 signature against the raw request body."""
    webhook_secret = getattr(settings, 'RAZORPAY_WEBHOOK_SECRET', '').strip()
    if not webhook_secret or not signature or not raw_body:
        return False
    expected = hmac.new(webhook_secret.encode('utf-8'), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def _issue_tickets_for_booking(booking: Booking) -> None:
    """Delegate ticket issuance for confirmed bookings to tickets.services."""
    issue_tickets_for_booking(booking)


def _confirm_booking_from_payment(
    *,
    payment_id_pk: int,
    provider_payment_id: str,
    raw_payload: dict,
) -> Booking:
    """
    Confirm payment and booking inside an atomic lock, handling late-payment reconciliation.
    """
    now = timezone.now()
    with transaction.atomic():
        payment = Payment.objects.select_for_update().select_related('booking').get(pk=payment_id_pk)
        booking = Booking.objects.select_for_update().select_related('event', 'user').get(
            pk=payment.booking_id
        )

        if (
            payment.status == Payment.Status.SUCCEEDED
            and booking.status == Booking.Status.CONFIRMED
        ):
            return booking

        items = list(booking.items.select_related('ticket_type').order_by('ticket_type_id'))
        locked_types = {
            tt.id: tt
            for tt in TicketType.objects.select_for_update()
            .filter(id__in=[item.ticket_type_id for item in items])
            .order_by('id')
        }

        if booking.status == Booking.Status.PENDING:
            for item in items:
                tt = locked_types[item.ticket_type_id]
                tt.reserved_quantity = max(0, tt.reserved_quantity - item.quantity)
                tt.sold_quantity += item.quantity
                tt.save(update_fields=['reserved_quantity', 'sold_quantity', 'updated_at'])

            held_seats = list(
                Seat.objects.select_for_update()
                .filter(booking_seats__booking=booking, booking_seats__is_active=True)
                .order_by('id')
            )
            if held_seats:
                for seat in held_seats:
                    seat.status = Seat.Status.BOOKED
                    seat.save(update_fields=['status', 'updated_at'])
                booked_snapshot = list(held_seats)
                event_id_val = booking.event_id
                transaction.on_commit(lambda: broadcast_seat_updates(event_id_val, booked_snapshot))

            booking.status = Booking.Status.CONFIRMED
            booking.confirmed_at = now
            booking.save(update_fields=['status', 'confirmed_at', 'updated_at'])

            payment.status = Payment.Status.SUCCEEDED
            if provider_payment_id:
                payment.provider_payment_id = provider_payment_id
            payment.paid_at = now
            payment.raw_response = {**(payment.raw_response or {}), **raw_payload}
            payment.save(
                update_fields=['status', 'provider_payment_id', 'paid_at', 'raw_response', 'updated_at']
            )
            _issue_tickets_for_booking(booking)
            return booking

        if booking.status == Booking.Status.EXPIRED:
            # Late payment reconciliation: confirm only if unallocated inventory & seats remain.
            booking_seat_links = list(booking.booking_seats.select_related('seat').order_by('seat_id'))
            can_reconcile = all(
                locked_types[item.ticket_type_id].available_quantity >= item.quantity
                for item in items
            )
            locked_late_seats = []
            if can_reconcile and booking_seat_links:
                late_seat_ids = sorted({bs.seat_id for bs in booking_seat_links})
                locked_late_seats = list(
                    Seat.objects.select_for_update().filter(id__in=late_seat_ids).order_by('id')
                )
                active_other = BookingSeat.objects.filter(
                    seat_id__in=late_seat_ids, is_active=True
                ).exclude(booking=booking).exists()
                can_reconcile = (
                    len(locked_late_seats) == len(late_seat_ids)
                    and not active_other
                    and all(s.status == Seat.Status.AVAILABLE for s in locked_late_seats)
                )

            payment.status = Payment.Status.SUCCEEDED
            if provider_payment_id:
                payment.provider_payment_id = provider_payment_id
            payment.paid_at = now

            if can_reconcile:
                for item in items:
                    tt = locked_types[item.ticket_type_id]
                    tt.sold_quantity += item.quantity
                    tt.save(update_fields=['sold_quantity', 'updated_at'])
                if locked_late_seats:
                    BookingSeat.objects.filter(booking=booking).update(is_active=True, updated_at=now)
                    for seat in locked_late_seats:
                        seat.status = Seat.Status.BOOKED
                        seat.save(update_fields=['status', 'updated_at'])
                    booked_snapshot = list(locked_late_seats)
                    event_id_val = booking.event_id
                    transaction.on_commit(lambda: broadcast_seat_updates(event_id_val, booked_snapshot))
                booking.status = Booking.Status.CONFIRMED
                booking.confirmed_at = now
                booking.save(update_fields=['status', 'confirmed_at', 'updated_at'])
                payment.raw_response = {
                    **(payment.raw_response or {}),
                    **raw_payload,
                    'reconciliation_status': 'LATE_PAYMENT_CONFIRMED',
                }
                payment.save(
                    update_fields=[
                        'status',
                        'provider_payment_id',
                        'paid_at',
                        'raw_response',
                        'updated_at',
                    ]
                )
                _issue_tickets_for_booking(booking)
            else:
                payment.raw_response = {
                    **(payment.raw_response or {}),
                    **raw_payload,
                    'reconciliation_status': 'OVERSOLD_REFUND_REQUIRED',
                }
                payment.save(
                    update_fields=[
                        'status',
                        'provider_payment_id',
                        'paid_at',
                        'raw_response',
                        'updated_at',
                    ]
                )
            return booking

        if booking.status == Booking.Status.CONFIRMED:
            payment.status = Payment.Status.SUCCEEDED
            if provider_payment_id:
                payment.provider_payment_id = provider_payment_id
            payment.paid_at = payment.paid_at or now
            payment.raw_response = {**(payment.raw_response or {}), **raw_payload}
            payment.save(
                update_fields=['status', 'provider_payment_id', 'paid_at', 'raw_response', 'updated_at']
            )
            _issue_tickets_for_booking(booking)
            return booking

        # CANCELLED / REFUNDED booking cannot be confirmed; record for refund reconciliation.
        payment.status = Payment.Status.SUCCEEDED
        if provider_payment_id:
            payment.provider_payment_id = provider_payment_id
        payment.paid_at = now
        payment.raw_response = {
            **(payment.raw_response or {}),
            **raw_payload,
            'reconciliation_status': 'CANCELLED_REFUND_REQUIRED',
        }
        payment.save(
            update_fields=['status', 'provider_payment_id', 'paid_at', 'raw_response', 'updated_at']
        )
        return booking


def create_razorpay_order(*, user, booking_id: int) -> dict:
    """Create a Razorpay Test Mode order from trusted booking totals on the backend."""
    release_expired_reservations(user_id=user.id)

    booking = get_object_or_404(
        Booking.objects.select_related('event').prefetch_related('items__ticket_type'),
        pk=booking_id,
        user=user,
    )
    if booking.status != Booking.Status.PENDING:
        raise ValidationError({'booking_id': f'Booking is {booking.status} and cannot be paid.'})
    if booking.expires_at and booking.expires_at <= timezone.now():
        raise ValidationError({'booking_id': 'Booking reservation has expired.'})

    items_subtotal_paise = sum(
        item.unit_price_paise * item.quantity for item in booking.items.all()
    )
    trusted_total_paise = max(
        0,
        items_subtotal_paise
        - booking.discount_paise
        + booking.convenience_fee_paise
        + booking.tax_paise,
    )
    if trusted_total_paise <= 0 or trusted_total_paise != booking.total_amount_paise:
        raise ValidationError({'booking_id': 'Booking payment amount is invalid for gateway checkout.'})

    if booking.payments.filter(status=Payment.Status.SUCCEEDED).exists():
        raise ValidationError({'booking_id': 'Booking has already been paid.'})

    client, key_id = _get_razorpay_client()

    existing_pending = booking.payments.filter(
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
    ).exclude(provider_order_id='').first()
    if existing_pending and existing_pending.amount_paise == trusted_total_paise:
        return {
            'payment_id': existing_pending.id,
            'booking_id': booking.id,
            'booking_reference': booking.booking_reference,
            'razorpay_key_id': key_id,
            'razorpay_order_id': existing_pending.provider_order_id,
            'amount_paise': existing_pending.amount_paise,
            'currency': existing_pending.currency,
        }

    order_payload = {
        'amount': trusted_total_paise,
        'currency': booking.currency,
        'receipt': booking.booking_reference,
        'notes': {
            'booking_id': str(booking.id),
            'booking_reference': booking.booking_reference,
            'user_id': str(user.id),
        },
    }
    try:
        rzp_order = client.order.create(order_payload)
    except (
        razorpay.errors.BadRequestError,
        razorpay.errors.GatewayError,
        razorpay.errors.ServerError,
        requests.RequestException,
    ) as exc:
        raise ValidationError(
            {
                'detail': (
                    'Unable to initialize Razorpay order: '
                    f'{exc}. Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.'
                )
            }
        ) from exc

    payment = Payment.objects.create(
        booking=booking,
        user=user,
        amount_paise=trusted_total_paise,
        currency=booking.currency,
        provider=Payment.Provider.RAZORPAY,
        status=Payment.Status.PENDING,
        provider_order_id=rzp_order['id'],
        idempotency_key=f"rzp-order-{booking.id}-{secrets.token_hex(6)}",
        raw_response=rzp_order,
    )

    return {
        'payment_id': payment.id,
        'booking_id': booking.id,
        'booking_reference': booking.booking_reference,
        'razorpay_key_id': key_id,
        'razorpay_order_id': payment.provider_order_id,
        'amount_paise': payment.amount_paise,
        'currency': payment.currency,
    }


def verify_and_capture_checkout(
    *,
    user,
    razorpay_order_id: str,
    razorpay_payment_id: str,
    razorpay_signature: str,
) -> Booking:
    """Verify Razorpay Checkout signature and confirm booking only when valid."""
    if not verify_checkout_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
        raise ValidationError({'detail': 'Invalid Razorpay payment signature.'})

    payment = get_object_or_404(
        Payment,
        user=user,
        provider=Payment.Provider.RAZORPAY,
        provider_order_id=razorpay_order_id,
    )
    return _confirm_booking_from_payment(
        payment_id_pk=payment.id,
        provider_payment_id=razorpay_payment_id,
        raw_payload={
            'checkout_verified': True,
            'razorpay_order_id': razorpay_order_id,
            'razorpay_payment_id': razorpay_payment_id,
        },
    )


def record_failed_checkout(
    *,
    user,
    razorpay_order_id: str,
    razorpay_payment_id: str = '',
    error_description: str = '',
    raw_response: dict | None = None,
) -> Payment:
    """Mark a pending payment as FAILED without confirming the booking."""
    with transaction.atomic():
        payment = get_object_or_404(
            Payment.objects.select_for_update(),
            user=user,
            provider=Payment.Provider.RAZORPAY,
            provider_order_id=razorpay_order_id,
        )
        if payment.status == Payment.Status.SUCCEEDED:
            return payment

        payment.status = Payment.Status.FAILED
        if razorpay_payment_id:
            payment.provider_payment_id = razorpay_payment_id
        payment.failure_reason = error_description or 'Payment failed in checkout.'
        if raw_response:
            payment.raw_response = {**(payment.raw_response or {}), **raw_response}
        payment.save(
            update_fields=[
                'status',
                'provider_payment_id',
                'failure_reason',
                'raw_response',
                'updated_at',
            ]
        )
        return payment


def process_razorpay_webhook(
    *,
    raw_body: bytes,
    signature: str,
    event_id_header: str = '',
) -> dict:
    """Verify webhook signature on raw request body and process events idempotently."""
    if not verify_webhook_signature(raw_body, signature):
        raise ValidationError({'detail': 'Invalid Razorpay webhook signature.'})

    try:
        payload = json.loads(raw_body.decode('utf-8'))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValidationError({'detail': 'Invalid JSON webhook payload.'}) from exc

    event_type = payload.get('event', '')
    payment_entity = payload.get('payload', {}).get('payment', {}).get('entity', {}) or {}
    order_entity = payload.get('payload', {}).get('order', {}).get('entity', {}) or {}

    provider_order_id = payment_entity.get('order_id') or order_entity.get('id') or ''
    provider_payment_id = payment_entity.get('id') or ''
    event_id = (event_id_header or '').strip() or hashlib.sha256(raw_body).hexdigest()

    with transaction.atomic():
        try:
            with transaction.atomic():
                PaymentWebhookEvent.objects.create(
                    provider=Payment.Provider.RAZORPAY,
                    event_id=event_id,
                    event_type=event_type or 'unknown',
                    provider_order_id=provider_order_id,
                    provider_payment_id=provider_payment_id,
                    payload=payload,
                )
        except IntegrityError:
            return {'status': 'duplicate_ignored', 'event': event_type}

        payment = None
        if provider_order_id:
            payment = Payment.objects.filter(
                provider=Payment.Provider.RAZORPAY,
                provider_order_id=provider_order_id,
            ).first()

        if payment is not None:
            if event_type in ('payment.captured', 'order.paid'):
                captured_amount = payment_entity.get('amount')
                captured_currency = payment_entity.get('currency')
                amount_mismatch = (
                    captured_amount is not None and int(captured_amount) != payment.amount_paise
                )
                currency_mismatch = (
                    bool(captured_currency) and str(captured_currency).upper() != payment.currency.upper()
                )
                if amount_mismatch or currency_mismatch:
                    locked_payment = Payment.objects.select_for_update().get(pk=payment.pk)
                    locked_payment.failure_reason = 'Webhook payment amount or currency mismatch.'
                    locked_payment.raw_response = {
                        **(locked_payment.raw_response or {}),
                        'webhook_event': event_type,
                        'webhook_payload': payload,
                        'reconciliation_status': 'AMOUNT_OR_CURRENCY_MISMATCH',
                    }
                    locked_payment.save(update_fields=['failure_reason', 'raw_response', 'updated_at'])
                    return {'status': 'amount_mismatch', 'event': event_type}

                _confirm_booking_from_payment(
                    payment_id_pk=payment.id,
                    provider_payment_id=provider_payment_id,
                    raw_payload={'webhook_event': event_type, 'webhook_payload': payload},
                )
            elif event_type == 'payment.failed':
                locked_payment = Payment.objects.select_for_update().get(pk=payment.pk)
                if locked_payment.status != Payment.Status.SUCCEEDED:
                    locked_payment.status = Payment.Status.FAILED
                    if provider_payment_id:
                        locked_payment.provider_payment_id = provider_payment_id
                    locked_payment.failure_reason = (
                        payment_entity.get('error_description')
                        or 'Payment failed via webhook.'
                    )
                    locked_payment.raw_response = {
                        **(locked_payment.raw_response or {}),
                        'webhook_event': event_type,
                        'webhook_payload': payload,
                    }
                    locked_payment.save(
                        update_fields=[
                            'status',
                            'provider_payment_id',
                            'failure_reason',
                            'raw_response',
                            'updated_at',
                        ]
                    )

        return {'status': 'processed', 'event': event_type}
