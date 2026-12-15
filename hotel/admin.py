from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import UserAdmin

from .models import Amenity, Charge, Guest, Passport, Reservation, Room, StaffProfile

for model in (Guest, Passport, Room, Amenity, Reservation, Charge):
    admin.site.register(model)


class StaffProfileInline(admin.StackedInline):
    model = StaffProfile
    can_delete = False


# Администратор создаёт пользователей в /admin/: логин, пароль, галочка staff/superuser и профиль (должность, телефон)
User = get_user_model()
admin.site.unregister(User)


@admin.register(User)
class HotelUserAdmin(UserAdmin):
    inlines = [StaffProfileInline]
    list_display = ("username", "email", "is_staff", "is_superuser", "is_active")
