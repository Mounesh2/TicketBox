from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.payment_serializers import (
    CreatePaymentOrderSerializer,
    FailedPaymentSerializer,
    VerifyPaymentSerializer,
)
from bookings.payment_services import (
    create_razorpay_order,
    process_razorpay_webhook,
    record_failed_checkout,
    verify_and_capture_checkout,
)
from bookings.serializers import BookingHistorySerializer


class RazorpayOrderCreateView(APIView):
    """Authenticated endpoint creating a Razorpay Test Mode order for a booking."""

    permission_classes = [IsAuthenticated]
    throttle_scope = 'booking'

    def post(self, request):
        serializer = CreatePaymentOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order_data = create_razorpay_order(
            user=request.user,
            booking_id=serializer.validated_data['booking_id'],
        )
        return Response(order_data, status=status.HTTP_201_CREATED)


class RazorpayVerifyPaymentView(APIView):
    """Authenticated endpoint verifying Razorpay Checkout signature and confirming booking."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = VerifyPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        booking = verify_and_capture_checkout(
            user=request.user,
            razorpay_order_id=serializer.validated_data['razorpay_order_id'],
            razorpay_payment_id=serializer.validated_data['razorpay_payment_id'],
            razorpay_signature=serializer.validated_data['razorpay_signature'],
        )
        return Response(BookingHistorySerializer(booking).data, status=status.HTTP_200_OK)


class RazorpayFailedPaymentView(APIView):
    """Authenticated endpoint recording a failed payment without confirming the booking."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = FailedPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = record_failed_checkout(
            user=request.user,
            razorpay_order_id=serializer.validated_data['razorpay_order_id'],
            razorpay_payment_id=serializer.validated_data.get('razorpay_payment_id', ''),
            error_description=serializer.validated_data.get('error_description', ''),
            raw_response=serializer.validated_data.get('raw_response'),
        )
        return Response(
            {
                'payment_id': payment.id,
                'status': payment.status,
                'failure_reason': payment.failure_reason,
            },
            status=status.HTTP_200_OK,
        )


class RazorpayWebhookView(APIView):
    """Public webhook endpoint verifying X-Razorpay-Signature against raw request bytes."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        signature = request.headers.get('X-Razorpay-Signature', '')
        event_id = request.headers.get('X-Razorpay-Event-Id', '')
        result = process_razorpay_webhook(
            raw_body=request.body,
            signature=signature,
            event_id_header=event_id,
        )
        return Response(result, status=status.HTTP_200_OK)
