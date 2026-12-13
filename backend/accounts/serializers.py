from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import update_last_login
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import OrganizerProfile, UserProfile

User = get_user_model()


def _validate_password_for_field(password: str, user, field_name: str) -> None:
    """Run Django password validators and map errors onto the target serializer field."""
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError({field_name: list(exc.messages)}) from exc


def build_user_tokens(user) -> dict[str, str]:
    """Generate SimpleJWT refresh and access tokens with role and email claims."""
    refresh = RefreshToken.for_user(user)
    refresh['email'] = user.email
    refresh['role'] = user.role
    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }


class UserSummarySerializer(serializers.ModelSerializer):
    """Public-safe representation of an authenticated user."""

    is_check_in_staff = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            'id',
            'email',
            'full_name',
            'phone_number',
            'role',
            'is_verified',
            'is_check_in_staff',
            'created_at',
        )
        read_only_fields = fields

    def get_is_check_in_staff(self, obj) -> bool:
        return (
            obj.role == User.Role.STAFF
            or obj.check_in_assignments.filter(is_active=True).exists()
        )


class RegisterSerializer(serializers.Serializer):
    """Validate and register a new CUSTOMER account with hashed password."""

    email = serializers.EmailField()
    full_name = serializers.CharField(max_length=150)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    password_confirm = serializers.CharField(write_only=True, style={'input_type': 'password'})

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

    def validate(self, attrs):
        if attrs['password'] != attrs['password_confirm']:
            raise serializers.ValidationError({'password_confirm': 'Passwords do not match.'})

        candidate_user = User(
            email=attrs['email'],
            full_name=attrs['full_name'],
            phone_number=attrs.get('phone_number', ''),
        )
        _validate_password_for_field(attrs['password'], candidate_user, 'password')
        return attrs

    def create(self, validated_data):
        validated_data.pop('password_confirm')
        password = validated_data.pop('password')
        with transaction.atomic():
            # Always enforce CUSTOMER role regardless of client payload.
            user = User.objects.create_user(
                email=validated_data['email'],
                password=password,
                full_name=validated_data['full_name'],
                phone_number=validated_data.get('phone_number', ''),
                role=User.Role.CUSTOMER,
            )
            UserProfile.objects.create(user=user)
        return user


class OrganizerRegisterSerializer(RegisterSerializer):
    """Register an ORGANIZER account paired with a pending OrganizerProfile."""

    organization_name = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, default='')
    website = serializers.URLField(required=False, allow_blank=True, default='')

    def validate_organization_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError('Organization name must be at least 2 characters.')
        return cleaned

    @staticmethod
    def _build_unique_slug(org_name: str) -> str:
        base = slugify(org_name)[:200] or 'organizer'
        candidate = base
        idx = 1
        while OrganizerProfile.objects.filter(slug=candidate).exists():
            candidate = f'{base}-{idx}'
            idx += 1
        return candidate

    def create(self, validated_data):
        validated_data.pop('password_confirm')
        password = validated_data.pop('password')
        organization_name = validated_data.pop('organization_name')
        description = validated_data.pop('description', '').strip()
        website = validated_data.pop('website', '').strip()
        with transaction.atomic():
            user = User.objects.create_user(
                email=validated_data['email'],
                password=password,
                full_name=validated_data['full_name'],
                phone_number=validated_data.get('phone_number', ''),
                role=User.Role.ORGANIZER,
            )
            UserProfile.objects.create(user=user)
            OrganizerProfile.objects.create(
                user=user,
                organization_name=organization_name,
                slug=self._build_unique_slug(organization_name),
                description=description,
                website=website,
                support_email=user.email,
                support_phone=user.phone_number,
                verification_status=OrganizerProfile.VerificationStatus.PENDING,
            )
        return user


class LoginSerializer(serializers.Serializer):
    """Authenticate an existing user by email and password."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate(self, attrs):
        email = attrs['email'].strip().lower()
        password = attrs['password']
        user = authenticate(
            request=self.context.get('request'),
            email=email,
            password=password,
        )
        if user is None or not user.is_active:
            raise AuthenticationFailed('Invalid email or password.')

        update_last_login(None, user)
        attrs['user'] = user
        return attrs


class LogoutSerializer(serializers.Serializer):
    """Validate and blacklist a refresh token during logout."""

    refresh = serializers.CharField()

    def validate_refresh(self, value: str) -> RefreshToken:
        try:
            return RefreshToken(value)
        except TokenError as exc:
            raise serializers.ValidationError('Invalid or expired refresh token.') from exc

    def save(self, **kwargs):
        token = self.validated_data['refresh']
        token.blacklist()


class ProfileSerializer(serializers.Serializer):
    """Read and update the authenticated user's profile without exposing role/email mutation."""

    id = serializers.IntegerField(source='user.id', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    role = serializers.CharField(source='user.role', read_only=True)
    is_verified = serializers.BooleanField(source='user.is_verified', read_only=True)
    full_name = serializers.CharField(source='user.full_name', max_length=150)
    phone_number = serializers.CharField(
        source='user.phone_number',
        max_length=20,
        required=False,
        allow_blank=True,
    )
    bio = serializers.CharField(required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    state = serializers.CharField(max_length=100, required=False, allow_blank=True)
    country = serializers.CharField(max_length=100, required=False, allow_blank=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    preferred_language = serializers.CharField(max_length=10, required=False, allow_blank=True)
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Full name cannot be blank.')
        return cleaned

    def update(self, instance: UserProfile, validated_data):
        user_data = validated_data.pop('user', {})
        user = instance.user

        with transaction.atomic():
            if user_data:
                for attr in ('full_name', 'phone_number'):
                    if attr in user_data:
                        setattr(user, attr, user_data[attr])
                user.save(update_fields=['full_name', 'phone_number', 'updated_at'])

            profile_fields = (
                'bio',
                'city',
                'state',
                'country',
                'date_of_birth',
                'preferred_language',
            )
            for attr in profile_fields:
                if attr in validated_data:
                    setattr(instance, attr, validated_data[attr])
            instance.save()

        return instance


class ChangePasswordSerializer(serializers.Serializer):
    """Validate current password and update to a strong new password."""

    old_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    new_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    new_password_confirm = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate_old_password(self, value: str) -> str:
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Current password is incorrect.')
        return value

    def validate(self, attrs):
        if attrs['new_password'] != attrs['new_password_confirm']:
            raise serializers.ValidationError(
                {'new_password_confirm': 'New passwords do not match.'}
            )
        if attrs['old_password'] == attrs['new_password']:
            raise serializers.ValidationError(
                {'new_password': 'New password must differ from current password.'}
            )
        _validate_password_for_field(
            attrs['new_password'],
            self.context['request'].user,
            'new_password',
        )
        return attrs

    def save(self, **kwargs):
        user = self.context['request'].user
        user.set_password(self.validated_data['new_password'])
        user.save(update_fields=['password', 'updated_at'])
        return user


class UserRoleUpdateSerializer(serializers.Serializer):
    """Admin-only serializer for updating a user's role."""

    role = serializers.ChoiceField(choices=User.Role.choices)
