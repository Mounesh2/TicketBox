from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.models import NewsletterSubscriber


class NewsletterSubscribeSerializer(serializers.Serializer):
    """Validates and normalizes newsletter subscription email addresses."""

    email = serializers.EmailField()

    def validate_email(self, value: str) -> str:
        return value.strip().lower()


@api_view(['POST'])
@permission_classes([AllowAny])
def newsletter_subscribe(request):
    """Subscribe an email address to TicketBox event updates idempotently."""
    serializer = NewsletterSubscribeSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    email = serializer.validated_data['email']

    subscriber, created = NewsletterSubscriber.objects.get_or_create(
        email=email,
        defaults={'is_active': True},
    )
    if not created and not subscriber.is_active:
        subscriber.is_active = True
        subscriber.save(update_fields=['is_active', 'updated_at'])

    return Response(
        {
            'email': subscriber.email,
            'subscribed': True,
            'message': 'Subscribed to TicketBox event alerts.',
        },
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(['GET'])
@permission_classes([AllowAny])
def api_root(request):
    """Return an overview of available TicketBox API endpoints."""
    return Response(
        {
            'status': 'success',
            'service': 'TicketBox API',
            'endpoints': {
                'health': '/api/health/',
                'auth': '/api/auth/',
                'events': '/api/events/',
                'bookings': '/api/bookings/',
                'payments': '/api/payments/',
                'tickets': '/api/tickets/',
            },
        },
        status=status.HTTP_200_OK,
    )


@api_view(['GET'])
@permission_classes([AllowAny])
def health_check(request):
    """Return backend health status for readiness verification."""
    return Response(
        {
            'status': 'success',
            'message': 'TicketBox backend is running',
        },
        status=status.HTTP_200_OK,
    )
