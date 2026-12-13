from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsOrganizerOrAdmin
from accounts.services import get_or_create_organizer_profile
from bookings.models import PromoCode
from bookings.serializers import PromoCodeSerializer, PromoCodeValidateSerializer
from bookings.services import validate_and_calculate_promo_discount
from events.models import Event


class OrganizerPromoCodeListCreateView(APIView):
    """Organizer CRUD endpoint to list or create promo codes scoped to their events."""

    permission_classes = [IsOrganizerOrAdmin]

    def get(self, request):
        organizer = get_or_create_organizer_profile(request.user)
        qs = PromoCode.objects.filter(organizer=organizer).select_related('event').order_by('-created_at')
        return Response(PromoCodeSerializer(qs, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        organizer = get_or_create_organizer_profile(request.user)
        serializer = PromoCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        event = serializer.validated_data.get('event')
        if event is not None and event.organizer_id != organizer.id:
            raise PermissionDenied('You can only attach promo codes to your own events.')

        code = serializer.validated_data['code']
        if PromoCode.objects.filter(code__iexact=code).exists():
            raise ValidationError({'code': 'A promo code with this code already exists.'})

        promo = serializer.save(organizer=organizer)
        return Response(PromoCodeSerializer(promo).data, status=status.HTTP_201_CREATED)


class OrganizerPromoCodeDetailView(APIView):
    """Organizer endpoint to update or delete one of their promo codes."""

    permission_classes = [IsOrganizerOrAdmin]

    def patch(self, request, promo_id: int):
        organizer = get_or_create_organizer_profile(request.user)
        promo = get_object_or_404(PromoCode.objects.select_related('event'), pk=promo_id)
        if promo.organizer_id != organizer.id:
            raise PermissionDenied('You can only manage your own promo codes.')

        serializer = PromoCodeSerializer(promo, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        event = serializer.validated_data.get('event', promo.event)
        if event is not None and event.organizer_id != organizer.id:
            raise PermissionDenied('You can only attach promo codes to your own events.')

        new_code = serializer.validated_data.get('code')
        if new_code and PromoCode.objects.filter(code__iexact=new_code).exclude(pk=promo.pk).exists():
            raise ValidationError({'code': 'A promo code with this code already exists.'})

        updated = serializer.save()
        return Response(PromoCodeSerializer(updated).data, status=status.HTTP_200_OK)

    def delete(self, request, promo_id: int):
        organizer = get_or_create_organizer_profile(request.user)
        promo = get_object_or_404(PromoCode, pk=promo_id)
        if promo.organizer_id != organizer.id:
            raise PermissionDenied('You can only manage your own promo codes.')
        promo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PromoCodeValidateView(APIView):
    """Preview/validate a promo code against an event subtotal before checkout."""

    permission_classes = [AllowAny]
    throttle_scope = 'booking'

    def post(self, request):
        serializer = PromoCodeValidateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        event = get_object_or_404(
            Event.objects.select_related('organizer'),
            pk=data['event_id'],
            approval_status=Event.ApprovalStatus.APPROVED,
            is_published=True,
        )
        promo, discount_paise = validate_and_calculate_promo_discount(
            event=event,
            subtotal_paise=data['subtotal_paise'],
            code=data['code'],
            lock=False,
        )
        return Response(
            {
                'code': promo.code,
                'discount_type': promo.discount_type,
                'discount_value': promo.discount_value,
                'discount_paise': discount_paise,
                'final_subtotal_paise': max(0, data['subtotal_paise'] - discount_paise),
            },
            status=status.HTTP_200_OK,
        )
