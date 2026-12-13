from channels.generic.websocket import AsyncJsonWebsocketConsumer

from events.realtime import seat_group_name


class EventSeatMapConsumer(AsyncJsonWebsocketConsumer):
    """WebSocket consumer broadcasting live seat reservation/booking status updates."""

    async def connect(self):
        self.event_id = int(self.scope['url_route']['kwargs']['event_id'])
        self.group_name = seat_group_name(self.event_id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def seat_updates(self, event):
        await self.send_json(
            {
                'type': 'seat_updates',
                'event_id': event['event_id'],
                'seats': event['seats'],
            }
        )
