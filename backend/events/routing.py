from django.urls import re_path

from events.consumers import EventSeatMapConsumer

websocket_urlpatterns = [
    re_path(r'^ws/events/(?P<event_id>\d+)/seats/$', EventSeatMapConsumer.as_asgi()),
]
