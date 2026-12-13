from django.contrib import admin

from tickets.models import CheckIn, CheckInStaff, Ticket


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ('ticket_code', 'event', 'ticket_type', 'attendee_email', 'status', 'issued_at')
    list_filter = ('status', 'event')
    search_fields = ('ticket_code', 'attendee_email', 'attendee_name')


@admin.register(CheckIn)
class CheckInAdmin(admin.ModelAdmin):
    list_display = ('ticket', 'event', 'checked_in_by', 'gate_name', 'status', 'checked_in_at')
    list_filter = ('status', 'event')


@admin.register(CheckInStaff)
class CheckInStaffAdmin(admin.ModelAdmin):
    list_display = ('user', 'event', 'is_active', 'assigned_by', 'created_at')
    list_filter = ('is_active', 'event')
