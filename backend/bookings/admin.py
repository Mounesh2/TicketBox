from django.contrib import admin

from bookings.models import Booking, BookingItem, BookingSeat, Payment


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ('booking_reference', 'event', 'user', 'status', 'total_amount_paise', 'created_at')
    list_filter = ('status', 'event')


@admin.register(BookingItem)
class BookingItemAdmin(admin.ModelAdmin):
    list_display = ('booking', 'ticket_type', 'quantity', 'subtotal_paise')


@admin.register(BookingSeat)
class BookingSeatAdmin(admin.ModelAdmin):
    list_display = ('booking', 'seat', 'event', 'is_active')
    list_filter = ('is_active', 'event')


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ('id', 'booking', 'amount_paise', 'status', 'provider_order_id', 'paid_at')
    list_filter = ('status', 'provider')
