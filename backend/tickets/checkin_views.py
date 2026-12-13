from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from events.models import Event
from tickets.checkin_services import perform_ticket_check_in, validate_ticket_preview
from tickets.models import CheckIn, CheckInStaff, Ticket
from tickets.organizer_views import CheckInInputSerializer, CheckInSerializer


class CanAccessCheckIn(BasePermission):
    """Allow organizers, admins, STAFF users, or users actively assigned as CheckInStaff."""

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated or not user.is_active:
            return False
        if user.role in (User.Role.ORGANIZER, User.Role.ADMIN, User.Role.STAFF) or user.is_superuser:
            return True
        return CheckInStaff.objects.filter(user=user, is_active=True).exists()


class CanManageCheckInStaff(BasePermission):
    """Only organizers and admins can assign or revoke check-in staff."""

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.role in (User.Role.ORGANIZER, User.Role.ADMIN) or user.is_superuser)
        )


class CheckInScanInputSerializer(CheckInInputSerializer):
    """Extend CheckInInputSerializer with optional event_id lock for gate scanners."""

    event_id = serializers.IntegerField(required=False, allow_null=True, default=None)


class CheckInEventSummarySerializer(serializers.ModelSerializer):
    """Event metadata with live ticket & check-in totals for scanner selection."""

    tickets_count = serializers.IntegerField(read_only=True)
    checked_in_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Event
        fields = (
            'id',
            'title',
            'venue_name',
            'city',
            'start_datetime',
            'end_datetime',
            'status',
            'approval_status',
            'is_published',
            'tickets_count',
            'checked_in_count',
        )


class CheckInStaffSerializer(serializers.ModelSerializer):
    """Serializer for event check-in staff assignments."""

    user_email = serializers.EmailField(source='user.email', read_only=True)
    user_full_name = serializers.CharField(source='user.full_name', read_only=True)
    event_title = serializers.CharField(source='event.title', read_only=True)

    class Meta:
        model = CheckInStaff
        fields = (
            'id',
            'event',
            'event_title',
            'user',
            'user_email',
            'user_full_name',
            'is_active',
            'notes',
            'created_at',
        )
        read_only_fields = ('id', 'user', 'created_at')


def _authorized_events_qs(user):
    base = Event.objects.all()
    if user.role == User.Role.ADMIN or user.is_superuser:
        filtered = base.filter(approval_status=Event.ApprovalStatus.APPROVED)
    elif user.role == User.Role.ORGANIZER:
        filtered = base.filter(
            Q(organizer__user=user)
            | Q(check_in_staff__user=user, check_in_staff__is_active=True)
        ).distinct()
    else:
        filtered = base.filter(
            check_in_staff__user=user,
            check_in_staff__is_active=True,
        ).distinct()

    return filtered.annotate(
        tickets_count=Count('tickets', filter=Q(tickets__status__in=[Ticket.Status.ACTIVE, Ticket.Status.USED])),
        checked_in_count=Count('check_ins', filter=Q(check_ins__status=CheckIn.Status.CHECKED_IN)),
    ).order_by('-start_datetime')


class CheckInAuthorizedEventsView(APIView):
    """List events the authenticated organizer, admin, or staff user can check in."""

    permission_classes = [CanAccessCheckIn]

    def get(self, request):
        events = _authorized_events_qs(request.user)
        return Response(CheckInEventSummarySerializer(events, many=True).data, status=status.HTTP_200_OK)


class CheckInValidateView(APIView):
    """Dry-run ticket validation endpoint returning full verification diagnostics."""

    permission_classes = [CanAccessCheckIn]
    throttle_scope = 'checkin'

    def post(self, request):
        serializer = CheckInScanInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        result = validate_ticket_preview(
            user=request.user,
            ticket_code=data['ticket_code'],
            qr_token=data['qr_token'],
            expected_event_id=data.get('event_id'),
        )
        return Response(result, status=status.HTTP_200_OK)


class CheckInPerformView(APIView):
    """Transactional endpoint that validates and checks in a ticket atomically."""

    permission_classes = [CanAccessCheckIn]
    throttle_scope = 'checkin'

    def post(self, request):
        serializer = CheckInScanInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        check_in = perform_ticket_check_in(
            user=request.user,
            ticket_code=data['ticket_code'],
            qr_token=data['qr_token'],
            expected_event_id=data.get('event_id'),
            gate_name=data['gate_name'],
            notes=data['notes'],
        )
        return Response(CheckInSerializer(check_in).data, status=status.HTTP_201_CREATED)


class CheckInHistoryView(APIView):
    """List recent check-ins scoped to events the scanner user is authorized for."""

    permission_classes = [CanAccessCheckIn]

    def get(self, request):
        allowed_event_ids = _authorized_events_qs(request.user).values_list('id', flat=True)
        qs = (
            CheckIn.objects.filter(event_id__in=allowed_event_ids)
            .select_related('ticket__ticket_type', 'event')
            .order_by('-checked_in_at')
        )
        event_id = request.query_params.get('event_id', '').strip()
        if event_id.isdigit():
            qs = qs.filter(event_id=int(event_id))
        return Response(CheckInSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class CheckInStaffListCreateView(APIView):
    """List or assign gate check-in staff members for an event owned by the organizer."""

    permission_classes = [CanManageCheckInStaff]

    def get(self, request):
        qs = CheckInStaff.objects.select_related('user', 'event').order_by('-created_at')
        if not (request.user.role == User.Role.ADMIN or request.user.is_superuser):
            qs = qs.filter(event__organizer__user=request.user)
        event_id = request.query_params.get('event_id', '').strip()
        if event_id.isdigit():
            qs = qs.filter(event_id=int(event_id))
        return Response(CheckInStaffSerializer(qs, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        event_id = request.data.get('event')
        email = (request.data.get('email') or '').strip().lower()
        notes = (request.data.get('notes') or '').strip()

        if not event_id or not email:
            raise ValidationError({'detail': 'Both event and staff user email are required.'})

        event = get_object_or_404(Event.objects.select_related('organizer'), pk=event_id)
        if not (
            request.user.role == User.Role.ADMIN
            or request.user.is_superuser
            or event.organizer.user_id == request.user.id
        ):
            raise PermissionDenied('You can only assign check-in staff to your own events.')

        user_model = get_user_model()
        staff_user = user_model.objects.filter(email__iexact=email, is_active=True).first()
        if staff_user is None:
            raise ValidationError({'email': 'No active TicketBox user found with this email.'})

        assignment, _ = CheckInStaff.objects.update_or_create(
            event=event,
            user=staff_user,
            defaults={
                'assigned_by': request.user,
                'is_active': True,
                'notes': notes,
            },
        )
        return Response(CheckInStaffSerializer(assignment).data, status=status.HTTP_201_CREATED)


class CheckInStaffDeleteView(APIView):
    """Revoke/delete an event check-in staff assignment."""

    permission_classes = [CanManageCheckInStaff]

    def delete(self, request, staff_id: int):
        assignment = get_object_or_404(
            CheckInStaff.objects.select_related('event__organizer'),
            pk=staff_id,
        )
        if not (
            request.user.role == User.Role.ADMIN
            or request.user.is_superuser
            or assignment.event.organizer.user_id == request.user.id
        ):
            raise PermissionDenied('You can only remove check-in staff from your own events.')
        assignment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
