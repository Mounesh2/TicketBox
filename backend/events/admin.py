from django.contrib import admin

from events.models import Event, EventCategory, Seat, SeatSection, TicketType


@admin.register(EventCategory)
class EventCategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'is_active')


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ('title', 'city', 'venue_type', 'has_seat_map', 'approval_status', 'is_published')
    list_filter = ('venue_type', 'has_seat_map', 'approval_status', 'is_published')


@admin.register(TicketType)
class TicketTypeAdmin(admin.ModelAdmin):
    list_display = ('name', 'event', 'price_paise', 'total_quantity', 'reserved_quantity', 'sold_quantity')


@admin.register(SeatSection)
class SeatSectionAdmin(admin.ModelAdmin):
    list_display = ('name', 'event', 'ticket_type', 'display_order')


@admin.register(Seat)
class SeatAdmin(admin.ModelAdmin):
    list_display = ('seat_label', 'event', 'section', 'ticket_type', 'status')
    list_filter = ('status', 'event')
