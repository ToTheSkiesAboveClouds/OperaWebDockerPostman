from django.contrib import admin

from .models import Amenity, Charge, Guest, Passport, Reservation, Room, StaffProfile

for model in (Guest, Passport, Room, Amenity, Reservation, Charge, StaffProfile):
    admin.site.register(model)
