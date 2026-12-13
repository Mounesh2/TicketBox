from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import OrganizerProfile, UserProfile
from accounts.permissions import IsAdmin
from accounts.serializers import OrganizerRegisterSerializer, _validate_password_for_field
from events.models import Event
from tickets.models import CheckInStaff

User = get_user_model()


def _normalize_admin_role(raw_role: str) -> str:
    cleaned = (raw_role or '').strip().upper()
    if cleaned in ('CHECKIN_STAFF', 'CHECK_IN_STAFF', 'STAFF'):
        return User.Role.STAFF
    if cleaned not in User.Role.values:
        raise serializers.ValidationError(
            f'Invalid role "{raw_role}". Choose from CUSTOMER, ORGANIZER, STAFF, or ADMIN.'
        )
    return cleaned


def _normalize_verification_status(raw_status: str) -> str:
    cleaned = (raw_status or '').strip().lower()
    if cleaned == 'approved':
        return OrganizerProfile.VerificationStatus.VERIFIED
    if cleaned not in OrganizerProfile.VerificationStatus.values:
        raise serializers.ValidationError(
            f'Invalid verification status "{raw_status}". Choose pending, verified, or rejected.'
        )
    return cleaned


def _assign_staff_assignments(user, assigned_by, organizer_id=None, event_id=None) -> None:
    if event_id is not None:
        ev = get_object_or_404(Event, pk=event_id)
        CheckInStaff.objects.update_or_create(
            event=ev,
            user=user,
            defaults={
                'assigned_by': assigned_by,
                'is_active': True,
                'notes': 'Assigned by Admin',
            },
        )
        return
    if organizer_id is not None:
        for ev in Event.objects.filter(organizer_id=organizer_id):
            CheckInStaff.objects.update_or_create(
                event=ev,
                user=user,
                defaults={
                    'assigned_by': assigned_by,
                    'is_active': True,
                    'notes': 'Assigned by Admin',
                },
            )


class AdminUserSerializer(serializers.ModelSerializer):
    """Admin serializer exposing safe user management fields and role metadata."""

    is_check_in_staff = serializers.SerializerMethodField()
    organizer_profile_id = serializers.SerializerMethodField()
    organization_name = serializers.SerializerMethodField()
    organizer_verification_status = serializers.SerializerMethodField()
    assigned_events_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id',
            'email',
            'full_name',
            'phone_number',
            'role',
            'is_active',
            'is_verified',
            'is_check_in_staff',
            'organizer_profile_id',
            'organization_name',
            'organizer_verification_status',
            'assigned_events_count',
            'created_at',
        )
        read_only_fields = ('id', 'email', 'created_at')

    def get_is_check_in_staff(self, obj) -> bool:
        return (
            obj.role == User.Role.STAFF
            or obj.check_in_assignments.filter(is_active=True).exists()
        )

    def get_organizer_profile_id(self, obj) -> int | None:
        profile = getattr(obj, 'organizer_profile', None)
        return profile.id if profile else None

    def get_organization_name(self, obj) -> str:
        profile = getattr(obj, 'organizer_profile', None)
        return profile.organization_name if profile else ''

    def get_organizer_verification_status(self, obj) -> str | None:
        profile = getattr(obj, 'organizer_profile', None)
        return profile.verification_status if profile else None

    def get_assigned_events_count(self, obj) -> int:
        return obj.check_in_assignments.filter(is_active=True).count()


class AdminUserCreateSerializer(serializers.Serializer):
    """Validate Admin-initiated user creation across all supported roles."""

    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    role = serializers.CharField(required=False, default=User.Role.CUSTOMER)
    organization_name = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    organizer_id = serializers.IntegerField(required=False, allow_null=True)
    event_id = serializers.IntegerField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False, default=True)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError('A user with this email already exists.')
        return normalized

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Full name cannot be blank.')
        return cleaned

    def validate_role(self, value: str) -> str:
        return _normalize_admin_role(value)

    def validate_organizer_id(self, value):
        if value is not None and not OrganizerProfile.objects.filter(pk=value).exists():
            raise serializers.ValidationError('Selected organizer profile does not exist.')
        return value

    def validate_event_id(self, value):
        if value is not None and not Event.objects.filter(pk=value).exists():
            raise serializers.ValidationError('Selected event does not exist.')
        return value

    def validate(self, attrs):
        candidate = User(
            email=attrs['email'],
            full_name=attrs['full_name'],
            phone_number=attrs.get('phone_number', ''),
            role=attrs.get('role', User.Role.CUSTOMER),
        )
        _validate_password_for_field(attrs['password'], candidate, 'password')
        return attrs

    def create(self, validated_data):
        actor = self.context.get('actor')
        role = validated_data['role']
        password = validated_data.pop('password')
        organization_name = validated_data.pop('organization_name', '').strip()
        organizer_id = validated_data.pop('organizer_id', None)
        event_id = validated_data.pop('event_id', None)

        with transaction.atomic():
            user = User.objects.create_user(
                email=validated_data['email'],
                password=password,
                full_name=validated_data['full_name'],
                phone_number=validated_data.get('phone_number', ''),
                role=role,
                is_active=validated_data.get('is_active', True),
                is_verified=True,
                is_staff=(role == User.Role.ADMIN),
            )
            UserProfile.objects.create(user=user)

            if role == User.Role.ORGANIZER:
                org_title = organization_name or user.full_name
                OrganizerProfile.objects.create(
                    user=user,
                    organization_name=org_title,
                    slug=OrganizerRegisterSerializer._build_unique_slug(org_title),
                    support_email=user.email,
                    support_phone=user.phone_number,
                    verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
                    verified_at=timezone.now(),
                    verified_by=actor,
                )
            elif role == User.Role.STAFF:
                _assign_staff_assignments(
                    user=user,
                    assigned_by=actor,
                    organizer_id=organizer_id,
                    event_id=event_id,
                )

        return user


class AdminUserUpdateSerializer(serializers.Serializer):
    """Validate admin user role, active status, and organizer approval updates."""

    role = serializers.CharField(required=False)
    is_active = serializers.BooleanField(required=False)
    verification_status = serializers.CharField(required=False)
    organization_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    organizer_id = serializers.IntegerField(required=False, allow_null=True)
    event_id = serializers.IntegerField(required=False, allow_null=True)

    def validate_role(self, value: str) -> str:
        return _normalize_admin_role(value)

    def validate_verification_status(self, value: str) -> str:
        return _normalize_verification_status(value)

    def validate_organizer_id(self, value):
        if value is not None and not OrganizerProfile.objects.filter(pk=value).exists():
            raise serializers.ValidationError('Selected organizer profile does not exist.')
        return value

    def validate_event_id(self, value):
        if value is not None and not Event.objects.filter(pk=value).exists():
            raise serializers.ValidationError('Selected event does not exist.')
        return value


class AdminOrganizerSerializer(serializers.ModelSerializer):
    """Admin view of organizer profiles and verification state."""

    user_email = serializers.EmailField(source='user.email', read_only=True)
    user_full_name = serializers.CharField(source='user.full_name', read_only=True)
    events_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = OrganizerProfile
        fields = (
            'id',
            'user',
            'user_email',
            'user_full_name',
            'organization_name',
            'slug',
            'support_email',
            'support_phone',
            'verification_status',
            'verified_at',
            'events_count',
            'created_at',
        )


class AdminUserListCreateView(APIView):
    """Admin-only endpoint listing platform users and creating new role-scoped accounts."""

    permission_classes = [IsAdmin]

    def get(self, request):
        qs = (
            User.objects.select_related('organizer_profile')
            .prefetch_related('check_in_assignments')
            .order_by('-created_at')
        )
        role = request.query_params.get('role', '').strip().upper()
        if role:
            if role in ('STAFF', 'CHECKIN_STAFF', 'CHECK_IN_STAFF'):
                qs = qs.filter(
                    Q(role=User.Role.STAFF) | Q(check_in_assignments__is_active=True)
                ).distinct()
            else:
                qs = qs.filter(role=role)

        is_active = request.query_params.get('is_active', '').strip().lower()
        if is_active in ('true', '1'):
            qs = qs.filter(is_active=True)
        elif is_active in ('false', '0'):
            qs = qs.filter(is_active=False)

        search = request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(Q(email__icontains=search) | Q(full_name__icontains=search))

        return Response(AdminUserSerializer(qs, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = AdminUserCreateSerializer(data=request.data, context={'actor': request.user})
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(AdminUserSerializer(user).data, status=status.HTTP_201_CREATED)


AdminUserListView = AdminUserListCreateView


class AdminUserDetailUpdateView(APIView):
    """Admin-only endpoint to update a user's role, active status, or organizer verification."""

    permission_classes = [IsAdmin]

    def patch(self, request, user_id: int):
        target = get_object_or_404(User.objects.select_related('organizer_profile'), pk=user_id)
        serializer = AdminUserUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if target.id == request.user.id:
            if data.get('is_active') is False:
                raise ValidationError({'is_active': 'Admins cannot deactivate their own account.'})
            new_role = data.get('role')
            if new_role and new_role != User.Role.ADMIN:
                raise ValidationError({'role': 'Admins cannot demote their own role.'})

        with transaction.atomic():
            update_fields = ['updated_at']
            if 'role' in data:
                target.role = data['role']
                update_fields.append('role')
            if 'is_active' in data:
                target.is_active = data['is_active']
                update_fields.append('is_active')
            target.save(update_fields=update_fields)

            if target.role == User.Role.ORGANIZER:
                profile = getattr(target, 'organizer_profile', None)
                org_name_input = (data.get('organization_name') or '').strip()
                if profile is None and org_name_input:
                    profile = OrganizerProfile.objects.create(
                        user=target,
                        organization_name=org_name_input,
                        slug=OrganizerRegisterSerializer._build_unique_slug(org_name_input),
                        support_email=target.email,
                        support_phone=target.phone_number,
                        verification_status=OrganizerProfile.VerificationStatus.VERIFIED,
                        verified_at=timezone.now(),
                        verified_by=request.user,
                    )
                elif profile is not None and org_name_input:
                    profile.organization_name = org_name_input
                    profile.save(update_fields=['organization_name', 'updated_at'])

            if 'verification_status' in data:
                profile = getattr(target, 'organizer_profile', None)
                if profile is None:
                    raise ValidationError(
                        {'verification_status': 'Target user does not have an organizer profile.'}
                    )
                next_verif = data['verification_status']
                profile.verification_status = next_verif
                if next_verif == OrganizerProfile.VerificationStatus.VERIFIED:
                    profile.verified_at = timezone.now()
                    profile.verified_by = request.user
                else:
                    profile.verified_at = None
                    profile.verified_by = None
                profile.save(
                    update_fields=['verification_status', 'verified_at', 'verified_by', 'updated_at']
                )

            if target.role == User.Role.STAFF and (
                data.get('organizer_id') is not None or data.get('event_id') is not None
            ):
                _assign_staff_assignments(
                    user=target,
                    assigned_by=request.user,
                    organizer_id=data.get('organizer_id'),
                    event_id=data.get('event_id'),
                )

        target.refresh_from_db()
        return Response(AdminUserSerializer(target).data, status=status.HTTP_200_OK)


class AdminOrganizerListView(APIView):
    """Admin-only endpoint listing all organizer profiles."""

    permission_classes = [IsAdmin]

    def get(self, request):
        qs = (
            OrganizerProfile.objects.select_related('user')
            .annotate(events_count=Count('events'))
            .order_by('-created_at')
        )
        verification_status = request.query_params.get('verification_status', '').strip().lower()
        if verification_status:
            qs = qs.filter(verification_status=verification_status)
        return Response(AdminOrganizerSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class AdminOrganizerVerifyView(APIView):
    """Admin-only endpoint to mark an organizer profile as VERIFIED."""

    permission_classes = [IsAdmin]

    def post(self, request, organizer_id: int):
        organizer = get_object_or_404(
            OrganizerProfile.objects.select_related('user').annotate(events_count=Count('events')),
            pk=organizer_id,
        )
        organizer.verification_status = OrganizerProfile.VerificationStatus.VERIFIED
        organizer.verified_at = timezone.now()
        organizer.verified_by = request.user
        organizer.save(update_fields=['verification_status', 'verified_at', 'verified_by', 'updated_at'])
        return Response(AdminOrganizerSerializer(organizer).data, status=status.HTTP_200_OK)


class AdminOrganizerRejectView(APIView):
    """Admin-only endpoint to mark an organizer profile as REJECTED."""

    permission_classes = [IsAdmin]

    def post(self, request, organizer_id: int):
        organizer = get_object_or_404(
            OrganizerProfile.objects.select_related('user').annotate(events_count=Count('events')),
            pk=organizer_id,
        )
        organizer.verification_status = OrganizerProfile.VerificationStatus.REJECTED
        organizer.verified_at = None
        organizer.verified_by = None
        organizer.save(update_fields=['verification_status', 'verified_at', 'verified_by', 'updated_at'])
        return Response(AdminOrganizerSerializer(organizer).data, status=status.HTTP_200_OK)
