from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.models import Booking
from tickets.models import Ticket
from tickets.permissions import IsTicketOwner
from tickets.serializers import TicketSerializer
from tickets.services import generate_ticket_pdf, generate_ticket_qr_png


def _get_owned_confirmed_ticket(view, request, ticket_id: int) -> Ticket:
    ticket = get_object_or_404(
        Ticket.objects.select_related('event', 'ticket_type', 'booking', 'holder'),
        pk=ticket_id,
    )
    view.check_object_permissions(request, ticket)
    if ticket.booking.status != Booking.Status.CONFIRMED:
        raise ValidationError(
            {'detail': 'Tickets are only available for confirmed bookings.'}
        )
    if ticket.status == Ticket.Status.CANCELLED:
        raise ValidationError({'detail': 'Cancelled tickets cannot be downloaded.'})
    return ticket


class TicketListView(APIView):
    """List confirmed electronic tickets owned by the authenticated customer."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = (
            Ticket.objects.filter(
                holder=request.user,
                booking__status=Booking.Status.CONFIRMED,
            )
            .select_related('event', 'ticket_type', 'booking')
            .order_by('-issued_at', 'id')
        )
        booking_id = request.query_params.get('booking_id', '').strip()
        if booking_id.isdigit():
            qs = qs.filter(booking_id=int(booking_id))
        return Response(TicketSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class TicketDetailView(APIView):
    """Retrieve metadata for a single ticket owned by the authenticated customer."""

    permission_classes = [IsAuthenticated, IsTicketOwner]

    def get(self, request, ticket_id: int):
        ticket = _get_owned_confirmed_ticket(self, request, ticket_id)
        return Response(TicketSerializer(ticket).data, status=status.HTTP_200_OK)


class TicketQRView(APIView):
    """Serve the QR code PNG image for a confirmed ticket owned by the customer."""

    permission_classes = [IsAuthenticated, IsTicketOwner]

    def get(self, request, ticket_id: int):
        ticket = _get_owned_confirmed_ticket(self, request, ticket_id)
        png_bytes = generate_ticket_qr_png(ticket)
        return HttpResponse(png_bytes, content_type='image/png')


class TicketPDFDownloadView(APIView):
    """Download the generated PDF electronic ticket for the ticket owner."""

    permission_classes = [IsAuthenticated, IsTicketOwner]

    def get(self, request, ticket_id: int):
        ticket = _get_owned_confirmed_ticket(self, request, ticket_id)
        pdf_bytes = generate_ticket_pdf(ticket)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="ticket-{ticket.ticket_code}.pdf"'
        return response
