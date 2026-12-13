from django.urls import path

from bookings.payment_views import (
    RazorpayFailedPaymentView,
    RazorpayOrderCreateView,
    RazorpayVerifyPaymentView,
    RazorpayWebhookView,
)

urlpatterns = [
    path('orders/', RazorpayOrderCreateView.as_view(), name='payment-order-create'),
    path('verify/', RazorpayVerifyPaymentView.as_view(), name='payment-verify'),
    path('failed/', RazorpayFailedPaymentView.as_view(), name='payment-failed'),
    path('webhook/', RazorpayWebhookView.as_view(), name='payment-webhook'),
]
