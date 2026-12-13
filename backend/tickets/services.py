import io
import secrets

import qrcode
from django.db import transaction
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from rest_framework.exceptions import ValidationError

from bookings.models import Booking
from tickets.models import Ticket


def generate_ticket_code() -> str:
    """Generate a collision-resistant unique ticket identifier."""
    return f'TCK-{secrets.token_hex(6).upper()}'


def issue_tickets_for_booking(booking: Booking) -> list[Ticket]:
    """
    Idempotently issue unique Ticket records only for CONFIRMED bookings.
    """
    if booking.status != Booking.Status.CONFIRMED:
        raise ValidationError({'detail': 'Tickets can only be issued for confirmed bookings.'})

    with transaction.atomic():
        existing = list(Ticket.objects.filter(booking=booking).order_by('id'))
        if existing:
            return existing

        tickets_to_create = []
        booking_seats = list(
            booking.booking_seats.filter(is_active=True)
            .select_related('booking_item__ticket_type', 'seat__section')
            .order_by('seat__row_label', 'seat__seat_number', 'id')
        )
        if booking_seats:
            for bs in booking_seats:
                tickets_to_create.append(
                    Ticket(
                        booking=booking,
                        booking_item=bs.booking_item,
                        event=booking.event,
                        ticket_type=bs.booking_item.ticket_type,
                        holder=booking.user,
                        seat=bs.seat,
                        section_name=bs.seat.section.name,
                        row_label=bs.seat.row_label,
                        seat_number=bs.seat.seat_number,
                        seat_label=bs.seat.seat_label,
                        ticket_code=generate_ticket_code(),
                        attendee_name=booking.user.full_name,
                        attendee_email=booking.user.email,
                        status=Ticket.Status.ACTIVE,
                    )
                )
        else:
            for item in booking.items.select_related('ticket_type').order_by('id'):
                for _ in range(item.quantity):
                    tickets_to_create.append(
                        Ticket(
                            booking=booking,
                            booking_item=item,
                            event=booking.event,
                            ticket_type=item.ticket_type,
                            holder=booking.user,
                            ticket_code=generate_ticket_code(),
                            attendee_name=booking.user.full_name,
                            attendee_email=booking.user.email,
                            status=Ticket.Status.ACTIVE,
                        )
                    )

        if tickets_to_create:
            Ticket.objects.bulk_create(tickets_to_create)

        return list(Ticket.objects.filter(booking=booking).order_by('id'))


def build_qr_payload(ticket: Ticket) -> str:
    """
    Build an opaque QR payload containing ONLY the unguessable qr_token.
    Never include PII (name/email/phone) or payment secrets.
    """
    return f'ticketbox://ticket/{ticket.qr_token}'


def generate_ticket_qr_png(ticket: Ticket) -> bytes:
    """Render the ticket's QR code as PNG bytes."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(build_qr_payload(ticket))
    qr.make(fit=True)
    img = qr.make_image(fill_color='#0F172A', back_color='white')

    buf = io.BytesIO()
    img.save(buf, format='PNG')
    return buf.getvalue()


def generate_ticket_pdf(ticket: Ticket) -> bytes:
    """Generate an electronic PDF ticket using ReportLab with embedded QR code."""
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4, pageCompression=0)
    width, height = A4

    event = ticket.event
    start_local = timezone.localtime(event.start_datetime)
    end_local = timezone.localtime(event.end_datetime)
    date_str = start_local.strftime('%a, %d %b %Y · %I:%M %p')
    end_str = end_local.strftime('%I:%M %p %Z')
    venue_parts = [event.venue_name, event.address, event.city, event.state]
    venue_str = ', '.join(part for part in venue_parts if part)

    # Top brand header
    pdf.setFillColor(colors.HexColor('#2E0854'))
    pdf.rect(20 * mm, height - 48 * mm, width - 40 * mm, 26 * mm, fill=1, stroke=0)

    pdf.setFillColor(colors.HexColor('#F97316'))
    pdf.rect(20 * mm, height - 48 * mm, 6 * mm, 26 * mm, fill=1, stroke=0)

    pdf.setFillColor(colors.white)
    pdf.setFont('Helvetica-Bold', 18)
    pdf.drawString(30 * mm, height - 34 * mm, 'TicketBox')
    pdf.setFont('Helvetica', 10)
    pdf.drawString(30 * mm, height - 41 * mm, 'ELECTRONIC EVENT TICKET')

    # Main ticket card container
    card_bottom = height - 150 * mm
    card_height = 96 * mm
    pdf.setStrokeColor(colors.HexColor('#CBD5E1'))
    pdf.setFillColor(colors.HexColor('#F8FAFC'))
    pdf.rect(20 * mm, card_bottom, width - 40 * mm, card_height, fill=1, stroke=1)

    # Left column details
    left_x = 28 * mm
    y = height - 62 * mm

    pdf.setFillColor(colors.HexColor('#0F172A'))
    pdf.setFont('Helvetica-Bold', 16)
    pdf.drawString(left_x, y, event.title[:52])

    y -= 12 * mm
    pdf.setFont('Helvetica-Bold', 9)
    pdf.setFillColor(colors.HexColor('#64748B'))
    pdf.drawString(left_x, y, 'DATE & TIME')
    y -= 5 * mm
    pdf.setFont('Helvetica', 11)
    pdf.setFillColor(colors.HexColor('#0F172A'))
    pdf.drawString(left_x, y, f'{date_str} - {end_str}')

    y -= 11 * mm
    pdf.setFont('Helvetica-Bold', 9)
    pdf.setFillColor(colors.HexColor('#64748B'))
    pdf.drawString(left_x, y, 'VENUE')
    y -= 5 * mm
    pdf.setFont('Helvetica', 11)
    pdf.setFillColor(colors.HexColor('#0F172A'))
    pdf.drawString(left_x, y, venue_str[:62])

    y -= 11 * mm
    pdf.setFont('Helvetica-Bold', 9)
    pdf.setFillColor(colors.HexColor('#64748B'))
    pdf.drawString(left_x, y, 'TICKET TYPE')
    y -= 5 * mm
    pdf.setFont('Helvetica-Bold', 11)
    pdf.setFillColor(colors.HexColor('#EA580C'))
    ticket_line = ticket.ticket_type.name
    if ticket.seat_label:
        seat_num = ticket.seat_number if ticket.seat_number is not None else ticket.seat_label
        seat_desc = f'{ticket.section_name} · Row {ticket.row_label} · Seat {seat_num} ({ticket.seat_label})'
        ticket_line = f'{ticket_line} ({seat_desc})'
    pdf.drawString(left_x, y, ticket_line[:74])

    y -= 11 * mm
    pdf.setFont('Helvetica-Bold', 9)
    pdf.setFillColor(colors.HexColor('#64748B'))
    pdf.drawString(left_x, y, 'BOOKING REFERENCE')
    y -= 5 * mm
    pdf.setFont('Helvetica', 11)
    pdf.setFillColor(colors.HexColor('#0F172A'))
    pdf.drawString(left_x, y, ticket.booking.booking_reference)

    y -= 11 * mm
    pdf.setFont('Helvetica-Bold', 9)
    pdf.setFillColor(colors.HexColor('#64748B'))
    pdf.drawString(left_x, y, 'TICKET ID')
    y -= 5 * mm
    pdf.setFont('Helvetica-Bold', 11)
    pdf.setFillColor(colors.HexColor('#0F172A'))
    pdf.drawString(left_x, y, ticket.ticket_code)

    # Right column QR code
    qr_png = generate_ticket_qr_png(ticket)
    qr_reader = ImageReader(io.BytesIO(qr_png))
    qr_size = 46 * mm
    qr_x = width - 28 * mm - qr_size
    qr_y = height - 118 * mm
    pdf.drawImage(qr_reader, qr_x, qr_y, width=qr_size, height=qr_size)

    pdf.setFont('Helvetica', 8)
    pdf.setFillColor(colors.HexColor('#64748B'))
    pdf.drawCentredString(qr_x + qr_size / 2, qr_y - 5 * mm, 'Scan at venue entry')
    pdf.drawCentredString(qr_x + qr_size / 2, qr_y - 10 * mm, f'Status: {ticket.status.upper()}')

    # Footer note
    pdf.setFont('Helvetica', 9)
    pdf.setFillColor(colors.HexColor('#64748B'))
    pdf.drawString(
        20 * mm,
        card_bottom - 10 * mm,
        'Present this QR code at the venue gate. Valid for single entry per ticket ID.',
    )

    pdf.showPage()
    pdf.save()
    return buffer.getvalue()
