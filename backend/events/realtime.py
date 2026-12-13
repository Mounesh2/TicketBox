from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer


def seat_group_name(event_id: int) -> str:
    """Return the Channels group name for live seat status updates of an event."""
    return f'event_seats_{event_id}'


def serialize_seat_update(seat) -> dict:
    """Compact payload for real-time WebSocket seat status updates."""
    return {
        'id': seat.id,
        'seat_label': seat.seat_label,
        'row_label': seat.row_label,
        'seat_number': seat.seat_number,
        'status': seat.status,
    }


def broadcast_seat_updates(event_id: int, seats) -> None:
    """Broadcast changed seat statuses to all clients subscribed to this event's seat map."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    serialized = [serialize_seat_update(seat) for seat in seats]
    if not serialized:
        return
    async_to_sync(channel_layer.group_send)(
        seat_group_name(event_id),
        {
            'type': 'seat_updates',
            'event_id': event_id,
            'seats': serialized,
        },
    )
