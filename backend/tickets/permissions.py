from rest_framework.permissions import BasePermission


class IsTicketOwner(BasePermission):
    """Object-level permission restricting ticket access strictly to its holder."""

    def has_object_permission(self, request, view, obj):
        return bool(
            request.user
            and request.user.is_authenticated
            and obj.holder_id == request.user.id
        )
