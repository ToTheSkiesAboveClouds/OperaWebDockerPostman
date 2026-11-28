from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Amenity, Charge, Guest, Passport, Reservation, Room, StaffProfile

User = get_user_model()


class PassportSerializer(serializers.ModelSerializer):
    class Meta:
        model = Passport
        fields = ["id", "guest", "number", "country", "issued_on", "expires_on"]

    def validate_number(self, value):
        value = value.strip().upper()
        if not value:
            raise serializers.ValidationError("Document number may not be blank.")
        return value

    def validate(self, attrs):
        issued = attrs.get("issued_on", getattr(self.instance, "issued_on", None))
        expires = attrs.get("expires_on", getattr(self.instance, "expires_on", None))
        if issued and expires and expires <= issued:
            raise serializers.ValidationError({"expires_on": "expires_on must be after issued_on."})
        return attrs


class GuestSerializer(serializers.ModelSerializer):
    # Документ гостя (связь один к одному), только для чтения; создаётся через /api/passports/
    passport = PassportSerializer(read_only=True, allow_null=True)

    class Meta:
        model = Guest
        fields = ["id", "first_name", "last_name", "email", "phone", "nationality", "created_at", "passport"]
        read_only_fields = ["created_at"]


class AmenitySerializer(serializers.ModelSerializer):
    rooms_count = serializers.IntegerField(source="rooms.count", read_only=True)

    class Meta:
        model = Amenity
        fields = ["id", "name", "description", "rooms_count"]

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Name may not be blank.")
        return value


class AmenityShortSerializer(serializers.ModelSerializer):
    class Meta:
        model = Amenity
        fields = ["id", "name"]


class RoomSerializer(serializers.ModelSerializer):
    # Удобства (связь многие ко многим): читаем списком {id, name}, пишем списком ID
    amenities = AmenityShortSerializer(many=True, read_only=True)
    amenity_ids = serializers.PrimaryKeyRelatedField(
        queryset=Amenity.objects.all(), many=True, write_only=True, required=False, source="amenities"
    )

    # Занятость сегодня: occupied (гость в номере), arriving (заезд сегодня), free. Имён гостей здесь нет.
    occupancy = serializers.SerializerMethodField()

    class Meta:
        model = Room
        fields = ["id", "number", "floor", "room_type", "capacity", "rate_per_night", "status", "occupancy", "amenities", "amenity_ids"]

    def get_occupancy(self, room):
        # Два запроса на весь список: результат кладём в общий context
        cache = self.context.setdefault("_occupancy", None)
        if cache is None:
            from django.utils import timezone

            today = timezone.localdate()
            cache = {
                "occupied": set(Reservation.objects.filter(status=Reservation.CHECKED_IN).values_list("room_id", flat=True)),
                "arriving": set(
                    Reservation.objects.filter(status=Reservation.BOOKED, check_in=today).values_list("room_id", flat=True)
                ),
            }
            self.context["_occupancy"] = cache
        if room.id in cache["occupied"]:
            return "occupied"
        if room.id in cache["arriving"]:
            return "arriving"
        return "free"


class ReservationSerializer(serializers.ModelSerializer):
    guest_name = serializers.CharField(source="guest.full_name", read_only=True)
    room_number = serializers.CharField(source="room.number", read_only=True)
    nights = serializers.IntegerField(read_only=True)

    class Meta:
        model = Reservation
        fields = [
            "id", "guest", "guest_name", "room", "room_number",
            "check_in", "check_out", "nights", "adults", "status", "created_at",
        ]
        # Статус меняется только действиями check-in / check-out / cancel
        read_only_fields = ["status", "created_at"]

    def validate(self, attrs):
        inst = self.instance
        if inst and inst.status != Reservation.BOOKED:
            raise serializers.ValidationError({"detail": f"Only reservations with status 'booked' can be edited (current: '{inst.status}')."})

        check_in = attrs.get("check_in", getattr(inst, "check_in", None))
        check_out = attrs.get("check_out", getattr(inst, "check_out", None))
        room = attrs.get("room", getattr(inst, "room", None))
        adults = attrs.get("adults", getattr(inst, "adults", 1))

        if check_in and check_out and check_out <= check_in:
            raise serializers.ValidationError({"check_out": "check_out must be after check_in."})

        if room:
            if room.status == Room.OUT_OF_ORDER:
                raise serializers.ValidationError({"room": f"Room {room.number} is out of order."})
            if adults > room.capacity:
                raise serializers.ValidationError({"adults": f"Room {room.number} has capacity {room.capacity}, got {adults} adults."})

        if room and check_in and check_out:
            # Интервалы пересекаются, если начало одного раньше конца другого и наоборот.
            # Выезд в день заезда следующего гостя допустим.
            clash = Reservation.objects.filter(
                room=room, status__in=Reservation.ACTIVE, check_in__lt=check_out, check_out__gt=check_in
            )
            if inst:
                clash = clash.exclude(pk=inst.pk)
            other = clash.first()
            if other:
                raise serializers.ValidationError(
                    {"detail": f"Room {room.number} is already reserved from {other.check_in} to {other.check_out}."}
                )
        return attrs


class ChargeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Charge
        fields = ["id", "reservation", "kind", "description", "amount", "posted_at"]
        read_only_fields = ["posted_at"]

    def validate(self, attrs):
        reservation = attrs.get("reservation", getattr(self.instance, "reservation", None))
        if reservation and reservation.status in (Reservation.CANCELLED, Reservation.CHECKED_OUT):
            raise serializers.ValidationError(
                {"reservation": f"Folio is closed: reservation is '{reservation.status}'."}
            )
        return attrs


# ---------- Аккаунт: регистрация, профиль, смена пароля ----------

def _check_password(value, user=None):
    try:
        validate_password(value, user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages))
    return value


class SignupSerializer(serializers.Serializer):
    username = serializers.CharField(min_length=3, max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    email = serializers.EmailField(required=False, allow_blank=True)
    position = serializers.CharField(max_length=80, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)

    def validate_username(self, value):
        value = value.strip()
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def validate_password(self, value):
        return _check_password(value)

    def create(self, validated_data):
        profile = {k: validated_data.pop(k) for k in ("position", "phone") if k in validated_data}
        user = User.objects.create_user(**validated_data)
        StaffProfile.objects.create(user=user, **profile)
        return user


class MeSerializer(serializers.ModelSerializer):
    """Текущий пользователь. Профиль (position, phone) лежит в связанной таблице StaffProfile."""

    position = serializers.CharField(max_length=80, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "date_joined", "position", "phone"]
        read_only_fields = ["id", "date_joined"]

    def validate_username(self, value):
        value = value.strip()
        if len(value) < 3:
            raise serializers.ValidationError("Username must be at least 3 characters.")
        clash = User.objects.filter(username__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def to_representation(self, instance):
        data = super().to_representation(instance)
        profile = getattr(instance, "profile", None)
        data["position"] = profile.position if profile else ""
        data["phone"] = profile.phone if profile else ""
        return data

    def update(self, instance, validated_data):
        profile_data = {k: validated_data.pop(k) for k in ("position", "phone") if k in validated_data}
        instance = super().update(instance, validated_data)
        if profile_data:
            profile, _ = StaffProfile.objects.get_or_create(user=instance)
            for key, value in profile_data.items():
                setattr(profile, key, value)
            profile.save()
        return instance


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Old password is incorrect.")
        return value

    def validate_new_password(self, value):
        return _check_password(value, self.context["request"].user)

    def validate(self, attrs):
        if attrs["old_password"] == attrs["new_password"]:
            raise serializers.ValidationError({"new_password": "New password must differ from the old one."})
        return attrs
