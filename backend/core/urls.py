from django.urls import path

from .views import api_root, health_check, newsletter_subscribe

urlpatterns = [
    path('', api_root, name='api-root'),
    path('health/', health_check, name='health-check'),
    path('newsletter/subscribe/', newsletter_subscribe, name='newsletter-subscribe'),
]
