from rest_framework import serializers


class CreatePaymentOrderSerializer(serializers.Serializer):
    """Input serializer for initiating a Razorpay order from a booking ID only."""

    booking_id = serializers.IntegerField(min_value=1)


class VerifyPaymentSerializer(serializers.Serializer):
    """Input serializer for Razorpay Checkout signature verification."""

    razorpay_order_id = serializers.CharField(max_length=128)
    razorpay_payment_id = serializers.CharField(max_length=128)
    razorpay_signature = serializers.CharField(max_length=256)


class FailedPaymentSerializer(serializers.Serializer):
    """Input serializer for recording a failed Razorpay Checkout attempt."""

    razorpay_order_id = serializers.CharField(max_length=128)
    razorpay_payment_id = serializers.CharField(
        max_length=128,
        required=False,
        allow_blank=True,
        default='',
    )
    error_description = serializers.CharField(required=False, allow_blank=True, default='')
    raw_response = serializers.JSONField(required=False, default=dict)
