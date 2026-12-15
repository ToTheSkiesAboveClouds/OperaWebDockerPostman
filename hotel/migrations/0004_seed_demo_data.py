"""Тестовые данные: в каждой таблице не меньше 10 записей.

Таблицы: Room (12), Amenity (10), Room.amenities (связи), Guest (12), Passport (12),
Reservation (12), Charge (12), пользователи и StaffProfile (10 сотрудников).
У сотрудников пароль не задан (войти под ними нельзя): учётные записи создаёт администратор или регистрация.
"""
from datetime import date
from decimal import Decimal

from django.contrib.auth.hashers import make_password
from django.db import migrations


# --- Номера: к 6 уже созданным в 0002 добавляем ещё 6 (номер, этаж, тип, вместимость, цена)
EXTRA_ROOMS = [
    ("302", 3, "twin", 2, "36000.00"),
    ("401", 4, "double", 2, "40000.00"),
    ("402", 4, "suite", 4, "55000.00"),
    ("501", 5, "double", 3, "42000.00"),
    ("801", 8, "suite", 4, "58000.00"),
    ("901", 9, "suite", 4, "62000.00"),
]

AMENITIES = [
    ("Wi-Fi", "Бесплатный беспроводной интернет"),
    ("Air conditioning", "Кондиционер"),
    ("Balcony", "Балкон"),
    ("Safe", "Сейф в номере"),
    ("Minibar", "Мини-бар"),
    ("TV", "Телевизор со спутниковыми каналами"),
    ("Bathtub", "Ванна"),
    ("Mountain view", "Вид на горы"),
    ("Coffee machine", "Кофемашина"),
    ("Work desk", "Рабочий стол"),
]

ROOM_AMENITIES = {
    "101": ["Wi-Fi", "TV", "Work desk"],
    "102": ["Wi-Fi", "TV", "Air conditioning", "Safe"],
    "201": ["Wi-Fi", "TV", "Air conditioning"],
    "202": ["Wi-Fi", "TV", "Air conditioning", "Minibar", "Safe"],
    "301": ["Wi-Fi", "TV", "Air conditioning", "Balcony", "Minibar"],
    "302": ["Wi-Fi", "TV", "Air conditioning", "Work desk"],
    "401": ["Wi-Fi", "TV", "Air conditioning", "Balcony", "Mountain view"],
    "402": ["Wi-Fi", "TV", "Air conditioning", "Bathtub", "Minibar", "Coffee machine", "Safe"],
    "501": ["Wi-Fi", "TV", "Air conditioning", "Balcony", "Mountain view", "Safe"],
    "801": ["Wi-Fi", "TV", "Air conditioning", "Bathtub", "Mountain view", "Coffee machine"],
    "901": ["Wi-Fi", "TV", "Air conditioning", "Bathtub", "Balcony", "Mountain view", "Minibar", "Safe"],
    "1001": ["Wi-Fi", "TV", "Air conditioning", "Bathtub", "Balcony", "Mountain view", "Minibar", "Safe", "Coffee machine", "Work desk"],
}

# (имя, фамилия, email, телефон, гражданство, номер документа, страна документа, выдан, действует до)
GUESTS = [
    ("Aida", "Nurlan", "aida.nurlan@example.com", "+7 701 100 00 01", "Kazakhstan", "N12345601", "Kazakhstan", date(2022, 3, 14), date(2032, 3, 13)),
    ("Daniyar", "Serikov", "daniyar.serikov@example.com", "+7 701 100 00 02", "Kazakhstan", "N12345602", "Kazakhstan", date(2021, 6, 2), date(2031, 6, 1)),
    ("Elena", "Ivanova", "elena.ivanova@example.com", "+7 912 200 00 03", "Russia", "RU7712003", "Russia", date(2020, 9, 21), date(2030, 9, 20)),
    ("James", "Walker", "james.walker@example.com", "+44 7700 900004", "United Kingdom", "GB9988004", "United Kingdom", date(2019, 1, 10), date(2029, 1, 9)),
    ("Anna", "Schmidt", "anna.schmidt@example.com", "+49 151 5000005", "Germany", "DE5566005", "Germany", date(2023, 5, 5), date(2033, 5, 4)),
    ("Murat", "Yilmaz", "murat.yilmaz@example.com", "+90 532 600 0006", "Turkey", "TR4433006", "Turkey", date(2022, 11, 30), date(2032, 11, 29)),
    ("Saltanat", "Akhmetova", "saltanat.akhmetova@example.com", "+7 702 100 00 07", "Kazakhstan", "N12345607", "Kazakhstan", date(2024, 2, 18), date(2034, 2, 17)),
    ("Ivan", "Petrov", "ivan.petrov@example.com", "+7 903 300 00 08", "Russia", "RU7712008", "Russia", date(2021, 4, 8), date(2031, 4, 7)),
    ("Li", "Wei", "li.wei@example.com", "+86 138 0000 0009", "China", "CN2200009", "China", date(2023, 8, 22), date(2033, 8, 21)),
    ("Maria", "Rossi", "maria.rossi@example.com", "+39 333 7000010", "Italy", "IT3311010", "Italy", date(2020, 12, 1), date(2030, 11, 30)),
    ("Timur", "Bekov", "timur.bekov@example.com", "+7 705 100 00 11", "Kazakhstan", "N12345611", "Kazakhstan", date(2022, 7, 7), date(2032, 7, 6)),
    ("Sara", "Johnson", "sara.johnson@example.com", "+1 415 5550012", "United States", "US1100012", "United States", date(2021, 10, 12), date(2031, 10, 11)),
]

# (гость №, номер комнаты, заезд, выезд, гостей, статус)
RESERVATIONS = [
    (1, "101", date(2026, 11, 20), date(2026, 11, 23), 1, "checked_out"),
    (2, "102", date(2026, 11, 21), date(2026, 11, 24), 2, "checked_out"),
    (3, "202", date(2026, 11, 25), date(2026, 12, 1), 2, "checked_in"),
    (4, "301", date(2026, 11, 26), date(2026, 11, 30), 3, "checked_in"),
    (5, "1001", date(2026, 11, 27), date(2026, 12, 2), 2, "checked_in"),
    (6, "201", date(2026, 12, 3), date(2026, 12, 6), 2, "booked"),
    (7, "102", date(2026, 12, 5), date(2026, 12, 8), 2, "booked"),
    (8, "101", date(2026, 12, 10), date(2026, 12, 12), 1, "booked"),
    (9, "402", date(2026, 12, 12), date(2026, 12, 15), 3, "booked"),
    (10, "401", date(2026, 11, 28), date(2026, 11, 30), 2, "cancelled"),
    (11, "501", date(2026, 12, 20), date(2026, 12, 27), 2, "booked"),
    (12, "901", date(2026, 12, 31), date(2027, 1, 3), 2, "booked"),
]

# (номер брони по порядку выше, вид, описание, сумма)
CHARGES = [
    (1, "charge", "Room charge: 3 night(s) x 25000.00", "75000.00"),
    (1, "payment", "Card payment", "75000.00"),
    (2, "charge", "Room charge: 3 night(s) x 32000.00", "96000.00"),
    (2, "charge", "Minibar", "4500.00"),
    (2, "payment", "Cash payment", "100500.00"),
    (3, "charge", "Room charge: 6 night(s) x 34000.00", "204000.00"),
    (3, "payment", "Prepayment", "100000.00"),
    (4, "charge", "Room charge: 4 night(s) x 38000.00", "152000.00"),
    (4, "charge", "Laundry", "3000.00"),
    (5, "charge", "Room charge: 5 night(s) x 60000.00", "300000.00"),
    (5, "payment", "Card payment", "300000.00"),
    (5, "charge", "Spa", "15000.00"),
]

# (логин, email, должность, телефон)
STAFF = [
    ("aigerim", "aigerim@example.com", "Receptionist", "+7 777 000 00 01"),
    ("daniyar", "daniyar@example.com", "Receptionist", "+7 777 000 00 02"),
    ("madina", "madina@example.com", "Night auditor", "+7 777 000 00 03"),
    ("nurlan", "nurlan@example.com", "Front office manager", "+7 777 000 00 04"),
    ("saltanat", "saltanat@example.com", "Concierge", "+7 777 000 00 05"),
    ("timur", "timur@example.com", "Housekeeping supervisor", "+7 777 000 00 06"),
    ("zarina", "zarina@example.com", "Reservations agent", "+7 777 000 00 07"),
    ("arman", "arman@example.com", "Cashier", "+7 777 000 00 08"),
    ("dinara", "dinara@example.com", "Guest relations", "+7 777 000 00 09"),
    ("yerlan", "yerlan@example.com", "General manager", "+7 777 000 00 10"),
]


def seed(apps, schema_editor):
    Room = apps.get_model("hotel", "Room")
    Amenity = apps.get_model("hotel", "Amenity")
    Guest = apps.get_model("hotel", "Guest")
    Passport = apps.get_model("hotel", "Passport")
    Reservation = apps.get_model("hotel", "Reservation")
    Charge = apps.get_model("hotel", "Charge")
    StaffProfile = apps.get_model("hotel", "StaffProfile")
    User = apps.get_model("auth", "User")

    for number, floor, room_type, capacity, rate in EXTRA_ROOMS:
        Room.objects.get_or_create(
            number=number,
            defaults={"floor": floor, "room_type": room_type, "capacity": capacity, "rate_per_night": rate},
        )

    amenity_by_name = {}
    for name, description in AMENITIES:
        amenity_by_name[name], _ = Amenity.objects.get_or_create(name=name, defaults={"description": description})

    for number, names in ROOM_AMENITIES.items():
        room = Room.objects.filter(number=number).first()
        if room:
            room.amenities.add(*[amenity_by_name[n] for n in names])

    guests = []
    for first, last, email, phone, nationality, doc, country, issued, expires in GUESTS:
        guest, _ = Guest.objects.get_or_create(
            email=email,
            defaults={"first_name": first, "last_name": last, "phone": phone, "nationality": nationality},
        )
        Passport.objects.get_or_create(
            guest=guest, defaults={"number": doc, "country": country, "issued_on": issued, "expires_on": expires}
        )
        guests.append(guest)

    reservations = []
    for guest_no, room_number, check_in, check_out, adults, status in RESERVATIONS:
        res, _ = Reservation.objects.get_or_create(
            guest=guests[guest_no - 1],
            room=Room.objects.get(number=room_number),
            check_in=check_in,
            defaults={"check_out": check_out, "adults": adults, "status": status},
        )
        reservations.append(res)

    for res_no, kind, description, amount in CHARGES:
        res = reservations[res_no - 1]
        if not Charge.objects.filter(reservation=res, description=description, kind=kind).exists():
            Charge.objects.create(reservation=res, kind=kind, description=description, amount=Decimal(amount))

    # После выезда номер грязный
    Room.objects.filter(number__in=["101", "102"]).update(status="dirty")

    password_hash = make_password(None)  # неиспользуемый пароль: войти нельзя
    for username, email, position, phone in STAFF:
        user, _ = User.objects.get_or_create(username=username, defaults={"email": email, "password": password_hash})
        StaffProfile.objects.get_or_create(user=user, defaults={"position": position, "phone": phone})


def unseed(apps, schema_editor):
    apps.get_model("auth", "User").objects.filter(username__in=[s[0] for s in STAFF]).delete()
    apps.get_model("hotel", "Guest").objects.filter(email__in=[g[2] for g in GUESTS]).delete()
    apps.get_model("hotel", "Amenity").objects.filter(name__in=[a[0] for a in AMENITIES]).delete()
    apps.get_model("hotel", "Room").objects.filter(number__in=[r[0] for r in EXTRA_ROOMS]).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("hotel", "0003_amenity_passport_staffprofile"),
        ("auth", "0012_alter_user_first_name_max_length"),
    ]
    operations = [migrations.RunPython(seed, unseed)]
