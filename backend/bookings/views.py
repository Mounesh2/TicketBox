from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.models import Booking, CancellationRequest, Payment
from bookings.serializers import (
    BookingHistorySerializer,
    CancellationRequestCreateSerializer,
    CancellationRequestSerializer,
    CreateBookingSerializer,
)
from bookings.services import (
    cancel_booking_reservation,
    create_booking_reservation,
    get_booking_for_user,
    release_expired_reservations,
)
from tickets.models import Ticket


class BookingListCreateView(APIView):
    """Authenticated endpoint to list user bookings or reserve tickets."""

    permission_classes = [IsAuthenticated]
    throttle_scope = 'booking'

    def get(self, request):
        release_expired_reservations(user_id=request.user.id)
        bookings = (
            Booking.objects.filter(user=request.user)
            .select_related('event')
            .prefetch_related(
                'items__ticket_type',
                'booking_seats__seat__section',
                'booking_seats__seat__ticket_type',
            )
            .order_by('-created_at')
        )
        return Response(BookingHistorySerializer(bookings, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = CreateBookingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        header_key = request.headers.get('Idempotency-Key', '')
        idempotency_key = serializer.validated_data.get('idempotency_key') or header_key

        booking, created = create_booking_reservation(
            user=request.user,
            event_id=serializer.validated_data['event_id'],
            items_data=serializer.validated_data.get('items', []),
            seat_ids=serializer.validated_data.get('seat_ids', []),
            idempotency_key=idempotency_key,
            promo_code=serializer.validated_data.get('promo_code', ''),
            notes=serializer.validated_data.get('notes', ''),
        )
        return Response(
            BookingHistorySerializer(booking).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class BookingDetailView(APIView):
    """Authenticated endpoint to inspect a specific booking belonging to the user."""

    permission_classes = [IsAuthenticated]

    def get(self, request, booking_id: int):
        booking = get_booking_for_user(user=request.user, booking_id=booking_id)
        return Response(BookingHistorySerializer(booking).data, status=status.HTTP_200_OK)


class BookingCancelView(APIView):
    """Authenticated endpoint to cancel a PENDING reservation and release inventory."""

    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id: int):
        booking = cancel_booking_reservation(user=request.user, booking_id=booking_id)
        return Response(BookingHistorySerializer(booking).data, status=status.HTTP_200_OK)


class BookingCancellationRequestListView(APIView):
    """List cancellation requests submitted by the authenticated customer."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = (
            CancellationRequest.objects.filter(requested_by=request.user)
            .select_related('booking__event', 'requested_by')
            .order_by('-created_at')
        )
        return Response(CancellationRequestSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class BookingCancellationRequestCreateView(APIView):
    """Submit a cancellation & refund request for a CONFIRMED booking owned by the user."""

    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id: int):
        serializer = CancellationRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            booking = get_object_or_404(
                Booking.objects.select_for_update().select_related('event', 'user'),
                pk=booking_id,
                user=request.user,
            )
            if booking.status != Booking.Status.CONFIRMED:
                raise ValidationError(
                    {'detail': 'Only confirmed bookings are eligible for a cancellation request.'}
                )
            if Ticket.objects.filter(booking=booking, status=Ticket.Status.USED).exists():
                raise ValidationError(
                    {'detail': 'Bookings with checked-in tickets cannot be cancelled.'}
                )
            if CancellationRequest.objects.filter(
                booking=booking,
                status__in=[
                    CancellationRequest.Status.PENDING,
                    CancellationRequest.Status.APPROVED,
                    CancellationRequest.Status.REFUNDED,
                ],
            ).exists():
                raise ValidationError(
                    {'detail': 'A cancellation request already exists for this booking.'}
                )

            captured_payment = (
                Payment.objects.filter(booking=booking, status=Payment.Status.SUCCEEDED)
                .order_by('-created_at')
                .first()
            )
            refund_amount_paise = (
                captured_payment.amount_paise if captured_payment else booking.total_amount_paise
            )
            try:
                req = CancellationRequest.objects.create(
                    booking=booking,
                    requested_by=request.user,
                    payment=captured_payment,
                    reason=serializer.validated_data['reason'],
                    refund_amount_paise=refund_amount_paise,
                )
            except IntegrityError as exc:
                raise ValidationError(
                    {'detail': 'A cancellation request already exists for this booking.'}
                ) from exc

        return Response(CancellationRequestSerializer(req).data, status=status.HTTP_201_CREATED)
