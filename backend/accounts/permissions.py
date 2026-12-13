from rest_framework.permissions import BasePermission

from accounts.models import User


class HasRolePermission(BasePermission):
    """Base permission that restricts access to users holding allowed roles."""

    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role in self.allowed_roles
        )


class IsCustomer(HasRolePermission):
    """Allow access only to authenticated CUSTOMER users."""

    allowed_roles = (User.Role.CUSTOMER,)


class IsOrganizer(HasRolePermission):
    """Allow access only to authenticated ORGANIZER users."""

    allowed_roles = (User.Role.ORGANIZER,)


class IsAdmin(HasRolePermission):
    """Allow access only to authenticated ADMIN users or superusers."""

    allowed_roles = (User.Role.ADMIN,)

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.role in self.allowed_roles or user.is_superuser)
        )


class IsOrganizerOrAdmin(HasRolePermission):
    """Allow access to authenticated ORGANIZER, ADMIN, or superuser accounts."""

    allowed_roles = (User.Role.ORGANIZER, User.Role.ADMIN)

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.role in self.allowed_roles or user.is_superuser)
        )
