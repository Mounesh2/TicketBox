from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import UserProfile
from tickets.models import CheckInStaff
from accounts.permissions import IsAdmin, IsCustomer, IsOrganizer
from accounts.serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    LogoutSerializer,
    OrganizerRegisterSerializer,
    ProfileSerializer,
    RegisterSerializer,
    UserRoleUpdateSerializer,
    UserSummarySerializer,
    build_user_tokens,
)

User = get_user_model()


class RegisterView(APIView):
    """Public registration endpoint creating CUSTOMER accounts and returning JWT tokens."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {
                'user': UserSummarySerializer(user).data,
                'tokens': build_user_tokens(user),
            },
            status=status.HTTP_201_CREATED,
        )


class OrganizerRegisterView(APIView):
    """Public registration endpoint for organizer onboarding (pending verification)."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'

    def post(self, request):
        serializer = OrganizerRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        org = user.organizer_profile
        return Response(
            {
                'user': UserSummarySerializer(user).data,
                'organizer': {
                    'id': org.id,
                    'organization_name': org.organization_name,
                    'slug': org.slug,
                    'description': org.description,
                    'website': org.website,
                    'verification_status': org.verification_status,
                },
                'tokens': build_user_tokens(user),
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Public login endpoint issuing JWT access and refresh tokens."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        return Response(
            {
                'user': UserSummarySerializer(user).data,
                'tokens': build_user_tokens(user),
            },
            status=status.HTTP_200_OK,
        )


class PortalLoginView(APIView):
    """Base login endpoint verifying role/staff authorization for a dedicated portal."""

    permission_classes = [AllowAny]
    throttle_scope = 'auth'
    portal_name = 'portal'

    def is_portal_authorized(self, user) -> bool:
        return False

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        if not self.is_portal_authorized(user):
            raise PermissionDenied(
                {'detail': f'Account is not authorized for the {self.portal_name} portal.'}
            )
        return Response(
            {
                'user': UserSummarySerializer(user).data,
                'tokens': build_user_tokens(user),
            },
            status=status.HTTP_200_OK,
        )


class CustomerLoginView(PortalLoginView):
    """Login portal restricted to CUSTOMER accounts."""

    portal_name = 'Customer'

    def is_portal_authorized(self, user) -> bool:
        return user.role == User.Role.CUSTOMER


class OrganizerLoginView(PortalLoginView):
    """Login portal restricted to ORGANIZER accounts."""

    portal_name = 'Organizer'

    def is_portal_authorized(self, user) -> bool:
        return user.role == User.Role.ORGANIZER


class AdminLoginView(PortalLoginView):
    """Login portal restricted to ADMIN accounts or superusers."""

    portal_name = 'Admin'

    def is_portal_authorized(self, user) -> bool:
        return user.role == User.Role.ADMIN or user.is_superuser


class StaffLoginView(PortalLoginView):
    """Login portal restricted to active check-in staff, organizers, or admins."""

    portal_name = 'Check-In Staff'

    def is_portal_authorized(self, user) -> bool:
        if user.role in (User.Role.ORGANIZER, User.Role.ADMIN, User.Role.STAFF) or user.is_superuser:
            return True
        return CheckInStaff.objects.filter(user=user, is_active=True).exists()


class LogoutView(APIView):
    """Authenticated logout endpoint blacklisting the provided refresh token."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({'detail': 'Successfully logged out.'}, status=status.HTTP_200_OK)


class ProfileView(APIView):
    """Authenticated endpoint to view or update the current user's profile."""

    permission_classes = [IsAuthenticated]

    def _get_profile(self, user):
        profile, _ = UserProfile.objects.get_or_create(user=user)
        return profile

    def get(self, request):
        profile = self._get_profile(request.user)
        return Response(ProfileSerializer(profile).data, status=status.HTTP_200_OK)

    def patch(self, request):
        profile = self._get_profile(request.user)
        serializer = ProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    def put(self, request):
        profile = self._get_profile(request.user)
        serializer = ProfileSerializer(profile, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)


class ChangePasswordView(APIView):
    """Authenticated endpoint for changing the current user's password."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({'detail': 'Password updated successfully.'}, status=status.HTTP_200_OK)


class CustomerRoleCheckView(APIView):
    """Protected endpoint accessible only to CUSTOMER accounts."""

    permission_classes = [IsCustomer]

    def get(self, request):
        return Response(
            {'role': request.user.role, 'access': 'granted'},
            status=status.HTTP_200_OK,
        )


class OrganizerRoleCheckView(APIView):
    """Protected endpoint accessible only to ORGANIZER accounts."""

    permission_classes = [IsOrganizer]

    def get(self, request):
        return Response(
            {'role': request.user.role, 'access': 'granted'},
            status=status.HTTP_200_OK,
        )


class AdminUserRoleUpdateView(APIView):
    """Admin-only endpoint for assigning user roles securely."""

    permission_classes = [IsAdmin]

    def patch(self, request, user_id: int):
        target_user = get_object_or_404(User, pk=user_id)
        serializer = UserRoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_user.role = serializer.validated_data['role']
        target_user.save(update_fields=['role', 'updated_at'])
        return Response(UserSummarySerializer(target_user).data, status=status.HTTP_200_OK)
