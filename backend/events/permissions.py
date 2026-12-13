from rest_framework.permissions import BasePermission


class IsEventOwner(BasePermission):
    """Object-level permission allowing the owning organizer or platform ADMIN to manage an event."""

    def has_object_permission(self, request, view, obj):
        if not (request.user and request.user.is_authenticated and request.user.is_active):
            return False
        if request.user.role == 'ADMIN' or request.user.is_superuser:
            return True
        event = obj.event if hasattr(obj, 'event') else obj
        return event.organizer.user_id == request.user.id
