from decimal import Decimal

from django.db import connection, transaction
from django.db.models import ProtectedError, Q
from django.utils import timezone
from rest_framework.views import APIView
from django.http import JsonResponse
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from .models import Amenity, Charge, Guest, Passport, Reservation, Room
from .serializers import (
    AmenitySerializer,
    ChargeSerializer,
    GuestSerializer,
    PassportSerializer,
    ReservationSerializer,
    RoomSerializer,
)


def health(request):
    """Проверка, что бэкенд жив и видит базу."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return JsonResponse(
        {
            "status": "ok",
            "guests": Guest.objects.count(),
            "rooms": Room.objects.count(),
            "reservations": Reservation.objects.count(),
        }
    )


def apply_ordering(qs, params, allowed, default=None):
    """?ordering=-check_in (минус = по убыванию). Разрешены только поля из списка allowed, иначе 400."""
    raw = (params.get("ordering") or "").strip()
    if not raw:
        return qs.order_by(*default) if default else qs
    fields = [f.strip() for f in raw.split(",") if f.strip()]
    bad = [f for f in fields if f.lstrip("-") not in allowed]
    if bad:
        raise ValidationError({"ordering": f"Unsupported field(s): {', '.join(bad)}. Allowed: {', '.join(sorted(allowed))}."})
    return qs.order_by(*fields, "id")


class ProtectedDeleteMixin:
    """Нельзя удалить гостя или номер, у которых есть бронирования: отвечаем 409, а не 500."""

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {"detail": "Cannot delete: there are reservations linked to this object."},
                status=status.HTTP_409_CONFLICT,
            )


class PaginatedActionMixin:
    """Постраничный ответ для дополнительных эндпоинтов (/guests/{id}/reservations/ и т.п.)."""

    def paginated(self, queryset, serializer_class):
        page = self.paginate_queryset(queryset)
        if page is not None:
            return self.get_paginated_response(serializer_class(page, many=True).data)
        return Response(serializer_class(queryset, many=True).data)


class GuestViewSet(PaginatedActionMixin, ProtectedDeleteMixin, viewsets.ModelViewSet):
    queryset = Guest.objects.all()
    serializer_class = GuestSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("last_name"):
            qs = qs.filter(last_name__icontains=p["last_name"])
        for word in (p.get("search") or "").split():
            qs = qs.filter(Q(first_name__icontains=word) | Q(last_name__icontains=word) | Q(phone__icontains=word))
        return apply_ordering(qs, p, {"last_name", "first_name", "created_at", "id"})

    @action(detail=True, methods=["get"])
    def reservations(self, request, pk=None):
        """Все бронирования гостя (фильтр ?status=)."""
        guest = self.get_object()
        qs = guest.reservations.select_related("guest", "room")
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        return self.paginated(qs, ReservationSerializer)


class RoomViewSet(PaginatedActionMixin, ProtectedDeleteMixin, viewsets.ModelViewSet):
    # Публичный каталог номеров: читать может любой, менять только вошедший пользователь
    queryset = Room.objects.prefetch_related("amenities").all()
    serializer_class = RoomSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("room_type"):
            qs = qs.filter(room_type=p["room_type"])
        if p.get("search"):
            qs = qs.filter(number__icontains=p["search"].strip())
        return apply_ordering(qs, p, {"number", "floor", "rate_per_night", "capacity", "id"})

    # Брони содержат данные гостей, поэтому тут нужен вход, хотя сам каталог номеров публичный
    @action(detail=True, methods=["get"], permission_classes=[IsAuthenticated])
    def reservations(self, request, pk=None):
        """Все бронирования номера (фильтр ?status=)."""
        room = self.get_object()
        qs = room.reservations.select_related("guest", "room")
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        return self.paginated(qs, ReservationSerializer)


class ReservationViewSet(PaginatedActionMixin, viewsets.ModelViewSet):
    queryset = Reservation.objects.select_related("guest", "room").all()
    serializer_class = ReservationSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        for field in ("status", "guest", "room"):
            if p.get(field):
                qs = qs.filter(**{field: p[field]})
        # Поиск по имени гостя или номеру комнаты: каждое слово должно где-то встретиться
        for word in (p.get("search") or "").split():
            qs = qs.filter(
                Q(guest__first_name__icontains=word) | Q(guest__last_name__icontains=word) | Q(room__number__icontains=word)
            )
        return apply_ordering(qs, p, {"check_in", "check_out", "status", "created_at", "id"}, default=("-check_in", "-id"))

    def _conflict(self, message):
        return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["post"], url_path="check-in")
    def check_in(self, request, pk=None):
        """Заезд: номер должен быть чистым; на счёт гостя начисляется стоимость проживания."""
        reservation = self.get_object()
        if reservation.status != Reservation.BOOKED:
            return self._conflict(f"Cannot check in: reservation is '{reservation.status}'.")
        room = reservation.room
        if room.status != Room.CLEAN:
            return self._conflict(f"Cannot check in: room {room.number} is '{room.status}', not clean.")

        with transaction.atomic():
            Charge.objects.create(
                reservation=reservation,
                kind=Charge.CHARGE,
                description=f"Room charge: {reservation.nights} night(s) x {room.rate_per_night}",
                amount=room.rate_per_night * reservation.nights,
            )
            reservation.status = Reservation.CHECKED_IN
            reservation.save(update_fields=["status"])
        return Response(self.get_serializer(reservation).data)

    @action(detail=True, methods=["post"], url_path="check-out")
    def check_out(self, request, pk=None):
        """Выезд: счёт должен быть закрыт (баланс 0). Номер становится грязным."""
        reservation = self.get_object()
        if reservation.status != Reservation.CHECKED_IN:
            return self._conflict(f"Cannot check out: reservation is '{reservation.status}'.")
        _, _, balance = reservation.folio_totals()
        if balance != 0:
            return self._conflict(f"Cannot check out: folio balance is {balance}, it must be 0.")

        with transaction.atomic():
            reservation.status = Reservation.CHECKED_OUT
            reservation.save(update_fields=["status"])
            room = reservation.room
            room.status = Room.DIRTY
            room.save(update_fields=["status"])
        return Response(self.get_serializer(reservation).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        reservation = self.get_object()
        if reservation.status != Reservation.BOOKED:
            return self._conflict(f"Cannot cancel: reservation is '{reservation.status}'.")
        reservation.status = Reservation.CANCELLED
        reservation.save(update_fields=["status"])
        return Response(self.get_serializer(reservation).data)

    @action(detail=True, methods=["get", "post"])
    def charges(self, request, pk=None):
        """GET: строки счёта этого бронирования. POST: добавить строку (бронирование берётся из URL)."""
        reservation = self.get_object()
        if request.method == "POST":
            data = request.data.copy()
            data["reservation"] = reservation.pk
            serializer = ChargeSerializer(data=data)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        qs = reservation.charges.all()
        if request.query_params.get("kind"):
            qs = qs.filter(kind=request.query_params["kind"])
        return self.paginated(qs, ChargeSerializer)

    @action(detail=True, methods=["get"])
    def folio(self, request, pk=None):
        """Счёт гостя: все строки, суммы начислений и оплат, баланс."""
        reservation = self.get_object()
        charges, payments, balance = reservation.folio_totals()
        return Response(
            {
                "reservation": reservation.pk,
                "guest_name": reservation.guest.full_name,
                "room_number": reservation.room.number,
                "status": reservation.status,
                # Деньги везде строками с двумя знаками, как в /api/charges/
                "total_charges": str(charges.quantize(Decimal("0.01"))),
                "total_payments": str(payments.quantize(Decimal("0.01"))),
                "balance": str(balance.quantize(Decimal("0.01"))),
                "lines": ChargeSerializer(reservation.charges.all(), many=True).data,
            }
        )


class ChargeViewSet(viewsets.ModelViewSet):
    queryset = Charge.objects.select_related("reservation").all()
    serializer_class = ChargeSerializer

    def destroy(self, request, *args, **kwargs):
        # Строки закрытого счёта (выезд или отмена) удалять нельзя, иначе баланс можно подделать
        charge = self.get_object()
        if charge.reservation.status in (Reservation.CANCELLED, Reservation.CHECKED_OUT):
            return Response(
                {"detail": f"Folio is closed: reservation is '{charge.reservation.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("reservation"):
            qs = qs.filter(reservation=p["reservation"])
        if p.get("kind"):
            qs = qs.filter(kind=p["kind"])
        return qs


class AmenityViewSet(PaginatedActionMixin, viewsets.ModelViewSet):
    """Удобства номеров. Каталог публичный, изменения только после входа."""

    queryset = Amenity.objects.all()
    serializer_class = AmenitySerializer
    permission_classes = [IsAuthenticatedOrReadOnly]

    @action(detail=True, methods=["get"])
    def rooms(self, request, pk=None):
        """Номера, в которых есть это удобство."""
        amenity = self.get_object()
        return self.paginated(amenity.rooms.prefetch_related("amenities"), RoomSerializer)


class PassportViewSet(viewsets.ModelViewSet):
    """Документы гостей (один к одному с Guest). Персональные данные: только после входа."""

    queryset = Passport.objects.select_related("guest").all()
    serializer_class = PassportSerializer


class DashboardView(APIView):
    """Сводка на сегодня для главной страницы (нужен токен)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        today = timezone.localdate()
        active = Reservation.objects.exclude(status=Reservation.CANCELLED)
        arrivals = active.filter(check_in=today)
        departures = active.filter(check_out=today)
        in_house = Reservation.objects.filter(status=Reservation.CHECKED_IN).count()
        sellable = Room.objects.exclude(status=Room.OUT_OF_ORDER).count()
        return Response(
            {
                "date": today.isoformat(),
                "arrivals": {
                    "planned": arrivals.count(),
                    "done": arrivals.filter(status__in=[Reservation.CHECKED_IN, Reservation.CHECKED_OUT]).count(),
                },
                "departures": {
                    "planned": departures.count(),
                    "done": departures.filter(status=Reservation.CHECKED_OUT).count(),
                },
                "in_house": in_house,
                "occupancy_percent": round(100 * in_house / sellable) if sellable else 0,
            }
        )
