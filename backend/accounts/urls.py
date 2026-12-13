from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from accounts.admin_views import (
    AdminOrganizerListView,
    AdminOrganizerRejectView,
    AdminOrganizerVerifyView,
    AdminUserDetailUpdateView,
    AdminUserListCreateView,
)
from accounts.views import (
    AdminLoginView,
    AdminUserRoleUpdateView,
    ChangePasswordView,
    CustomerLoginView,
    CustomerRoleCheckView,
    LoginView,
    LogoutView,
    OrganizerLoginView,
    OrganizerRegisterView,
    OrganizerRoleCheckView,
    ProfileView,
    RegisterView,
    StaffLoginView,
)

urlpatterns = [
    path('register/', RegisterView.as_view(), name='auth-register'),
    path('organizer/register/', OrganizerRegisterView.as_view(), name='auth-organizer-register'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('customer/login/', CustomerLoginView.as_view(), name='auth-customer-login'),
    path('organizer/login/', OrganizerLoginView.as_view(), name='auth-organizer-login'),
    path('admin/login/', AdminLoginView.as_view(), name='auth-admin-login'),
    path('staff/login/', StaffLoginView.as_view(), name='auth-staff-login'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('token/refresh/', TokenRefreshView.as_view(), name='auth-token-refresh'),
    path('profile/', ProfileView.as_view(), name='auth-profile'),
    path('change-password/', ChangePasswordView.as_view(), name='auth-change-password'),
    path('roles/customer/', CustomerRoleCheckView.as_view(), name='auth-role-customer'),
    path('roles/organizer/', OrganizerRoleCheckView.as_view(), name='auth-role-organizer'),
    path('admin/users/', AdminUserListCreateView.as_view(), name='auth-admin-users'),
    path(
        'admin/users/<int:user_id>/',
        AdminUserDetailUpdateView.as_view(),
        name='auth-admin-user-detail',
    ),
    path(
        'admin/users/<int:user_id>/role/',
        AdminUserRoleUpdateView.as_view(),
        name='auth-admin-user-role',
    ),
    path('admin/organizers/', AdminOrganizerListView.as_view(), name='auth-admin-organizers'),
    path(
        'admin/organizers/<int:organizer_id>/verify/',
        AdminOrganizerVerifyView.as_view(),
        name='auth-admin-organizer-verify',
    ),
    path(
        'admin/organizers/<int:organizer_id>/reject/',
        AdminOrganizerRejectView.as_view(),
        name='auth-admin-organizer-reject',
    ),
]
