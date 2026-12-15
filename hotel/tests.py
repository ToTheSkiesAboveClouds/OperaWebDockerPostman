from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Amenity, Guest, Passport, Reservation, Room, StaffProfile

User = get_user_model()


class HotelApiTests(APITestCase):
    def setUp(self):
        # Все изменяющие запросы требуют JWT: в этих тестах вход выполнен
        self.user = User.objects.create_user(username="tester", password="Secret123")
        self.client.force_authenticate(self.user)
        self.guest = Guest.objects.create(first_name="Aida", last_name="Nur", email="aida@example.com")
        self.room = Room.objects.create(number="T1", floor=1, room_type="double", capacity=2, rate_per_night="30000.00")

    def reserve(self, check_in, check_out, room=None, guest=None, adults=1):
        return self.client.post(
            "/api/reservations/",
            {
                "guest": (guest or self.guest).id,
                "room": (room or self.room).id,
                "check_in": check_in,
                "check_out": check_out,
                "adults": adults,
            },
            format="json",
        )

    # ---- CRUD ----
    def test_guest_crud(self):
        r = self.client.post("/api/guests/", {"first_name": "Ivan", "last_name": "Petrov", "email": "ivan@example.com"}, format="json")
        self.assertEqual(r.status_code, 201)
        gid = r.json()["id"]
        self.assertEqual(self.client.get(f"/api/guests/{gid}/").status_code, 200)
        self.assertEqual(self.client.get("/api/guests/").json()["count"], Guest.objects.count())
        r = self.client.put(
            f"/api/guests/{gid}/",
            {"first_name": "Ivan", "last_name": "Sidorov", "email": "ivan@example.com"},
            format="json",
        )
        self.assertEqual(r.json()["last_name"], "Sidorov")
        self.assertEqual(self.client.patch(f"/api/guests/{gid}/", {"phone": "+77001112233"}, format="json").json()["phone"], "+77001112233")
        self.assertEqual(self.client.delete(f"/api/guests/{gid}/").status_code, 204)
        self.assertEqual(self.client.get(f"/api/guests/{gid}/").status_code, 404)

    def test_duplicate_email_rejected(self):
        r = self.client.post("/api/guests/", {"first_name": "X", "last_name": "Y", "email": "aida@example.com"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_room_crud(self):
        r = self.client.post(
            "/api/rooms/",
            {"number": "T2", "floor": 2, "room_type": "suite", "capacity": 4, "rate_per_night": "60000.00"},
            format="json",
        )
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["status"], "clean")
        rid = r.json()["id"]
        self.assertEqual(self.client.patch(f"/api/rooms/{rid}/", {"status": "out_of_order"}, format="json").json()["status"], "out_of_order")
        self.assertEqual(self.client.get("/api/rooms/?status=out_of_order").json()["count"], 1)
        self.assertEqual(self.client.delete(f"/api/rooms/{rid}/").status_code, 204)

    # ---- Бронирования ----
    def test_reservation_create_and_update(self):
        r = self.reserve("2026-12-10", "2026-12-12")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["nights"], 2)
        self.assertEqual(r.json()["status"], "booked")
        rid = r.json()["id"]
        r = self.client.patch(f"/api/reservations/{rid}/", {"adults": 2}, format="json")
        self.assertEqual(r.json()["adults"], 2)
        self.assertEqual(self.client.delete(f"/api/reservations/{rid}/").status_code, 204)

    def test_overlap_rejected_back_to_back_allowed(self):
        self.reserve("2026-12-10", "2026-12-12")
        for ci, co in [("2026-12-11", "2026-12-13"), ("2026-12-09", "2026-12-11"), ("2026-12-10", "2026-12-12"), ("2026-12-08", "2026-12-15")]:
            self.assertEqual(self.reserve(ci, co).status_code, 400, (ci, co))
        self.assertEqual(self.reserve("2026-12-12", "2026-12-14").status_code, 201)

    def test_checkout_before_checkin_rejected(self):
        self.assertEqual(self.reserve("2026-12-12", "2026-12-10").status_code, 400)
        self.assertEqual(self.reserve("2026-12-12", "2026-12-12").status_code, 400)

    def test_over_capacity_and_out_of_order_rejected(self):
        self.assertEqual(self.reserve("2026-12-10", "2026-12-12", adults=3).status_code, 400)
        self.room.status = Room.OUT_OF_ORDER
        self.room.save()
        self.assertEqual(self.reserve("2026-12-10", "2026-12-12").status_code, 400)

    def test_cancelled_reservation_frees_room(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]
        self.assertEqual(self.client.post(f"/api/reservations/{rid}/cancel/").json()["status"], "cancelled")
        self.assertEqual(self.reserve("2026-12-10", "2026-12-12").status_code, 201)

    # ---- Полный цикл: заезд, оплата, выезд ----
    def test_full_stay_flow(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]

        r = self.client.post(f"/api/reservations/{rid}/check-in/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "checked_in")

        folio = self.client.get(f"/api/reservations/{rid}/folio/").json()
        self.assertEqual(folio["total_charges"], "60000.00")  # деньги отдаются строкой
        self.assertEqual(Decimal(folio["total_charges"]), Decimal("60000.00"))
        self.assertEqual(Decimal(folio["balance"]), Decimal("60000.00"))
        self.assertEqual(len(folio["lines"]), 1)

        # С неоплаченным счётом выехать нельзя
        self.assertEqual(self.client.post(f"/api/reservations/{rid}/check-out/").status_code, 400)

        r = self.client.post("/api/charges/", {"reservation": rid, "kind": "charge", "description": "Minibar", "amount": "2500.00"}, format="json")
        self.assertEqual(r.status_code, 201)
        r = self.client.post("/api/charges/", {"reservation": rid, "kind": "payment", "description": "Card", "amount": "62500.00"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Decimal(self.client.get(f"/api/reservations/{rid}/folio/").json()["balance"]), Decimal("0.00"))

        r = self.client.post(f"/api/reservations/{rid}/check-out/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "checked_out")
        self.room.refresh_from_db()
        self.assertEqual(self.room.status, "dirty")

        # Счёт закрыт, новые строки не принимаются
        r = self.client.post("/api/charges/", {"reservation": rid, "kind": "charge", "description": "Late", "amount": "1.00"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_check_in_requires_clean_room_and_booked_status(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]
        self.room.status = Room.DIRTY
        self.room.save()
        self.assertEqual(self.client.post(f"/api/reservations/{rid}/check-in/").status_code, 400)
        self.room.status = Room.CLEAN
        self.room.save()
        self.assertEqual(self.client.post(f"/api/reservations/{rid}/check-in/").status_code, 200)
        self.assertEqual(self.client.post(f"/api/reservations/{rid}/check-in/").status_code, 400)

    def test_cannot_edit_checked_in_reservation(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]
        self.client.post(f"/api/reservations/{rid}/check-in/")
        self.assertEqual(self.client.patch(f"/api/reservations/{rid}/", {"adults": 2}, format="json").status_code, 400)

    # ---- Charges CRUD ----
    def test_charge_crud(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]
        r = self.client.post("/api/charges/", {"reservation": rid, "kind": "charge", "description": "Laundry", "amount": "1500.00"}, format="json")
        self.assertEqual(r.status_code, 201)
        cid = r.json()["id"]
        self.assertEqual(self.client.get(f"/api/charges/?reservation={rid}").json()["count"], 1)
        self.assertEqual(self.client.get(f"/api/charges/{cid}/").json()["description"], "Laundry")
        r = self.client.put(f"/api/charges/{cid}/", {"reservation": rid, "kind": "charge", "description": "Laundry", "amount": "2000.00"}, format="json")
        self.assertEqual(r.json()["amount"], "2000.00")
        self.assertEqual(self.client.delete(f"/api/charges/{cid}/").status_code, 204)

    def test_non_positive_amount_rejected(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]
        r = self.client.post("/api/charges/", {"reservation": rid, "kind": "charge", "description": "Bad", "amount": "0"}, format="json")
        self.assertEqual(r.status_code, 400)

    # ---- Защита от удаления ----
    def test_delete_guest_or_room_with_reservations_returns_409(self):
        self.reserve("2026-12-10", "2026-12-12")
        self.assertEqual(self.client.delete(f"/api/guests/{self.guest.id}/").status_code, 409)
        self.assertEqual(self.client.delete(f"/api/rooms/{self.room.id}/").status_code, 409)

    def test_health(self):
        self.assertEqual(self.client.get("/health/").json()["status"], "ok")

    # ---- Связанные данные ----
    def test_guest_and_room_reservations_endpoints(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]
        other = Guest.objects.create(first_name="Ivan", last_name="Petrov", email="ivan@example.com")
        self.reserve("2026-12-20", "2026-12-22", guest=other)

        r = self.client.get(f"/api/guests/{self.guest.id}/reservations/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual([x["id"] for x in r.json()["results"]], [rid])
        self.assertEqual(self.client.get(f"/api/guests/{self.guest.id}/reservations/?status=cancelled").json()["count"], 0)

        r = self.client.get(f"/api/rooms/{self.room.id}/reservations/")
        self.assertEqual(r.json()["count"], 2)

        self.assertEqual(self.client.get("/api/guests/9999/reservations/").status_code, 404)
        self.assertEqual(self.client.get("/api/rooms/9999/reservations/").status_code, 404)

    def test_reservation_charges_endpoint(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]
        r = self.client.post(f"/api/reservations/{rid}/charges/", {"kind": "charge", "description": "Spa", "amount": "5000.00"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["reservation"], rid)
        # reservation в теле игнорируется, берётся из URL
        r = self.client.post(f"/api/reservations/{rid}/charges/", {"reservation": 9999, "description": "Tea", "amount": "300.00"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["reservation"], rid)

        r = self.client.get(f"/api/reservations/{rid}/charges/")
        self.assertEqual(r.json()["count"], 2)
        self.assertEqual(self.client.get(f"/api/reservations/{rid}/charges/?kind=payment").json()["count"], 0)

        bad = self.client.post(f"/api/reservations/{rid}/charges/", {"description": "Zero", "amount": "0"}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.client.get("/api/reservations/9999/charges/").status_code, 404)

    def test_cannot_post_or_delete_charges_on_closed_folio(self):
        rid = self.reserve("2026-12-10", "2026-12-12").json()["id"]
        charge_id = self.client.post(f"/api/reservations/{rid}/charges/", {"description": "Spa", "amount": "5000.00"}, format="json").json()["id"]
        self.client.post(f"/api/reservations/{rid}/cancel/")
        r = self.client.post(f"/api/reservations/{rid}/charges/", {"description": "Late", "amount": "10.00"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.delete(f"/api/charges/{charge_id}/")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.client.get(f"/api/charges/{charge_id}/").status_code, 200)


def jwt_login(client, username, password):
    r = client.post("/api/auth/login/", {"username": username, "password": password}, format="json")
    return r


class AuthTests(APITestCase):
    """Регистрация, вход, JWT, профиль и защита эндпоинтов."""

    def test_signup_returns_tokens_and_creates_profile(self):
        r = self.client.post(
            "/api/auth/signup/",
            {"username": "newuser", "password": "StrongPass1", "email": "n@example.com", "position": "Receptionist"},
            format="json",
        )
        self.assertEqual(r.status_code, 201)
        body = r.json()
        self.assertIn("access", body)
        self.assertIn("refresh", body)
        self.assertEqual(body["user"]["username"], "newuser")
        self.assertEqual(body["user"]["position"], "Receptionist")
        self.assertTrue(StaffProfile.objects.filter(user__username="newuser").exists())
        self.assertNotIn("password", str(body))

    def test_signup_validation(self):
        User.objects.create_user(username="taken", password="StrongPass1")
        r = self.client.post("/api/auth/signup/", {"username": "taken", "password": "StrongPass1"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("username", r.json())
        r = self.client.post("/api/auth/signup/", {"username": "short", "password": "123"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("password", r.json())
        r = self.client.post("/api/auth/signup/", {"password": "StrongPass1"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_login_and_wrong_password(self):
        User.objects.create_user(username="ann", password="StrongPass1")
        ok = jwt_login(self.client, "ann", "StrongPass1")
        self.assertEqual(ok.status_code, 200)
        self.assertIn("access", ok.json())
        self.assertIn("refresh", ok.json())
        bad = jwt_login(self.client, "ann", "wrong")
        self.assertEqual(bad.status_code, 401)

    def test_protected_endpoints_need_token(self):
        for method, url in [
            ("get", "/api/auth/me/"),
            ("get", "/api/reservations/"),
            ("get", "/api/guests/"),
            ("get", "/api/charges/"),
            ("get", "/api/passports/"),
            ("post", "/api/guests/"),
            ("post", "/api/rooms/"),
            ("put", "/api/rooms/1/"),
            ("patch", "/api/rooms/1/"),
            ("delete", "/api/rooms/1/"),
            ("post", "/api/amenities/"),
            ("delete", "/api/amenities/1/"),
        ]:
            r = getattr(self.client, method)(url, {}, format="json") if method != "get" and method != "delete" else getattr(self.client, method)(url)
            self.assertEqual(r.status_code, 401, (method, url))

    def test_public_get_endpoints(self):
        self.assertEqual(self.client.get("/health/").status_code, 200)
        self.assertEqual(self.client.get("/api/rooms/").status_code, 200)
        self.assertEqual(self.client.get("/api/amenities/").status_code, 200)
        room = Room.objects.first()
        self.assertEqual(self.client.get(f"/api/rooms/{room.pk}/").status_code, 200)
        amenity = Amenity.objects.first()
        self.assertEqual(self.client.get(f"/api/amenities/{amenity.pk}/rooms/").status_code, 200)
        # бронирования номера содержат данные гостей: публично недоступны
        self.assertEqual(self.client.get(f"/api/rooms/{room.pk}/reservations/").status_code, 401)

    def test_token_gives_access_and_garbage_token_is_rejected(self):
        User.objects.create_user(username="ann", password="StrongPass1")
        access = jwt_login(self.client, "ann", "StrongPass1").json()["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(self.client.get("/api/reservations/").status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer not.a.token")
        self.assertEqual(self.client.get("/api/reservations/").status_code, 401)

    def test_refresh_returns_new_access(self):
        User.objects.create_user(username="ann", password="StrongPass1")
        refresh = jwt_login(self.client, "ann", "StrongPass1").json()["refresh"]
        r = self.client.post("/api/auth/refresh/", {"refresh": refresh}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertIn("access", r.json())
        self.assertEqual(self.client.post("/api/auth/refresh/", {"refresh": "bad"}, format="json").status_code, 401)

    def test_me_and_update_username(self):
        user = User.objects.create_user(username="ann", password="StrongPass1", email="ann@example.com")
        User.objects.create_user(username="bob", password="StrongPass1")
        self.client.force_authenticate(user)
        me = self.client.get("/api/auth/me/").json()
        self.assertEqual(me["username"], "ann")
        self.assertEqual(me["email"], "ann@example.com")
        self.assertNotIn("password", me)

        r = self.client.patch("/api/auth/me/", {"username": "ann2", "position": "Manager"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["username"], "ann2")
        self.assertEqual(r.json()["position"], "Manager")
        user.refresh_from_db()
        self.assertEqual(user.username, "ann2")
        self.assertEqual(user.profile.position, "Manager")
        # занятое имя и слишком короткое
        self.assertEqual(self.client.patch("/api/auth/me/", {"username": "bob"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/auth/me/", {"username": "ab"}, format="json").status_code, 400)
        # своё же имя можно отправить повторно
        self.assertEqual(self.client.patch("/api/auth/me/", {"username": "ann2"}, format="json").status_code, 200)

    def test_change_password(self):
        user = User.objects.create_user(username="ann", password="StrongPass1")
        self.client.force_authenticate(user)
        url = "/api/auth/change-password/"
        self.assertEqual(self.client.post(url, {"old_password": "nope", "new_password": "NewStrong22"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(url, {"old_password": "StrongPass1", "new_password": "short"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(url, {"old_password": "StrongPass1", "new_password": "StrongPass1"}, format="json").status_code, 400)
        r = self.client.post(url, {"old_password": "StrongPass1", "new_password": "NewStrong22"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.client.force_authenticate(None)
        self.assertEqual(jwt_login(self.client, "ann", "StrongPass1").status_code, 401)
        self.assertEqual(jwt_login(self.client, "ann", "NewStrong22").status_code, 200)


class RelationsAndSeedTests(APITestCase):
    """Связи один к одному и многие ко многим, начальные данные."""

    def setUp(self):
        self.client.force_authenticate(User.objects.create_user(username="tester", password="Secret123"))

    def test_every_table_has_at_least_ten_records(self):
        from .models import Charge, Reservation

        for model in (Room, Amenity, Guest, Passport, Reservation, Charge, StaffProfile, User):
            self.assertGreaterEqual(model.objects.count(), 10, model.__name__)
        self.assertGreaterEqual(Room.amenities.through.objects.count(), 10)

    def test_room_amenities_many_to_many(self):
        a1, a2 = Amenity.objects.all()[:2]
        r = self.client.post(
            "/api/rooms/",
            {"number": "M1", "floor": 1, "room_type": "double", "capacity": 2, "rate_per_night": "30000.00", "amenity_ids": [a1.pk, a2.pk]},
            format="json",
        )
        self.assertEqual(r.status_code, 201)
        self.assertEqual({a["id"] for a in r.json()["amenities"]}, {a1.pk, a2.pk})
        rid = r.json()["id"]
        r = self.client.patch(f"/api/rooms/{rid}/", {"amenity_ids": [a1.pk]}, format="json")
        self.assertEqual([a["id"] for a in r.json()["amenities"]], [a1.pk])
        listed = self.client.get(f"/api/amenities/{a1.pk}/rooms/").json()
        self.assertIn(rid, [x["id"] for x in listed["results"]])
        self.assertEqual(self.client.post("/api/rooms/", {"number": "M2", "floor": 1, "rate_per_night": "1.00", "amenity_ids": [999999]}, format="json").status_code, 400)

    def test_guest_passport_one_to_one(self):
        guest = Guest.objects.create(first_name="Nina", last_name="Kim", email="nina@example.com")
        r = self.client.post(
            "/api/passports/",
            {"guest": guest.pk, "number": "kz0001", "country": "Kazakhstan", "issued_on": "2022-01-01", "expires_on": "2032-01-01"},
            format="json",
        )
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["number"], "KZ0001")
        # второй документ тому же гостю нельзя: связь один к одному
        again = self.client.post("/api/passports/", {"guest": guest.pk, "number": "KZ0002", "country": "Kazakhstan"}, format="json")
        self.assertEqual(again.status_code, 400)
        # срок действия раньше выдачи
        other = Guest.objects.create(first_name="Max", last_name="Lee", email="max@example.com")
        bad = self.client.post("/api/passports/", {"guest": other.pk, "number": "KZ0003", "country": "KZ", "issued_on": "2030-01-01", "expires_on": "2029-01-01"}, format="json")
        self.assertEqual(bad.status_code, 400)
        # документ виден в карточке гостя
        self.assertEqual(self.client.get(f"/api/guests/{guest.pk}/").json()["passport"]["number"], "KZ0001")
        self.assertIsNone(self.client.get(f"/api/guests/{other.pk}/").json()["passport"])
        # удаление гостя убирает и его документ
        self.client.delete(f"/api/guests/{guest.pk}/")
        self.assertFalse(Passport.objects.filter(number="KZ0001").exists())

    def test_amenity_crud(self):
        r = self.client.post("/api/amenities/", {"name": "Sauna", "description": "Private sauna"}, format="json")
        self.assertEqual(r.status_code, 201)
        aid = r.json()["id"]
        self.assertEqual(self.client.post("/api/amenities/", {"name": "Sauna"}, format="json").status_code, 400)
        self.assertEqual(self.client.put(f"/api/amenities/{aid}/", {"name": "Sauna 2"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch(f"/api/amenities/{aid}/", {"description": "x"}, format="json").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/amenities/{aid}/").status_code, 204)
        self.assertEqual(self.client.get(f"/api/amenities/{aid}/").status_code, 404)


class DashboardAndSearchTests(APITestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model

        self.user = get_user_model().objects.create_user("dash", password="Passw0rd!2026")

    def test_dashboard_requires_auth_and_returns_counts(self):
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 401)
        self.client.force_authenticate(self.user)
        r = self.client.get("/api/dashboard/")
        self.assertEqual(r.status_code, 200)
        for key in ("arrivals", "departures", "in_house", "occupancy_percent"):
            self.assertIn(key, r.json())

    def test_reservation_search(self):
        self.client.force_authenticate(self.user)
        total = self.client.get("/api/reservations/").json()["count"]
        name = Reservation.objects.select_related("guest").first().guest.last_name
        found = self.client.get("/api/reservations/", {"search": name}).json()["count"]
        self.assertTrue(0 < found <= total)
        self.assertEqual(self.client.get("/api/reservations/", {"search": "zzzzzz"}).json()["count"], 0)

    def test_room_occupancy_field(self):
        self.client.force_authenticate(self.user)
        values = {r["occupancy"] for r in self.client.get("/api/rooms/").json()["results"]}
        self.assertTrue(values <= {"occupied", "arriving", "free"})
        self.assertIn("occupied", values)  # в стартовых данных есть заселённые гости


class AdminBootstrapTests(APITestCase):
    def test_ensure_admin_creates_superuser_once_and_seed_users_cannot_login(self):
        import os
        from unittest import mock

        from django.core.management import call_command

        with mock.patch.dict(os.environ, {"ADMIN_USERNAME": "boss", "ADMIN_PASSWORD": "Adm1n-Passw0rd!"}):
            call_command("ensure_admin")
            call_command("ensure_admin")  # повторный запуск ничего не ломает
        boss = get_user_model().objects.get(username="boss")
        self.assertTrue(boss.is_superuser and boss.check_password("Adm1n-Passw0rd!"))
        self.assertEqual(get_user_model().objects.filter(username="boss").count(), 1)
        self.assertEqual(self.client.post("/api/auth/login/", {"username": "boss", "password": "Adm1n-Passw0rd!"}).status_code, 200)
        # у стартовых сотрудников пароля нет
        self.assertFalse(get_user_model().objects.get(username="aigerim").has_usable_password())
        self.assertEqual(self.client.post("/api/auth/login/", {"username": "aigerim", "password": "Demo12345!"}).status_code, 401)


class OrderingPaginationLogoutTests(APITestCase):
    """Сортировка, размер страницы и выход с занесением refresh в чёрный список."""

    def setUp(self):
        from django.contrib.auth import get_user_model

        self.user = get_user_model().objects.create_user("sorter", password="Passw0rd!2026")
        self.client.force_authenticate(self.user)

    def test_reservations_ordering_both_directions(self):
        asc = [r["check_in"] for r in self.client.get("/api/reservations/", {"ordering": "check_in"}).json()["results"]]
        desc = [r["check_in"] for r in self.client.get("/api/reservations/", {"ordering": "-check_in"}).json()["results"]]
        self.assertEqual(asc, sorted(asc))
        self.assertEqual(desc, sorted(desc, reverse=True))

    def test_unknown_ordering_field_is_400(self):
        r = self.client.get("/api/reservations/", {"ordering": "password"})
        self.assertEqual(r.status_code, 400)
        self.assertIn("ordering", r.json())

    def test_rooms_ordering_and_search_are_public(self):
        self.client.force_authenticate(None)
        rates = [float(x["rate_per_night"]) for x in self.client.get("/api/rooms/", {"ordering": "-rate_per_night"}).json()["results"]]
        self.assertEqual(rates, sorted(rates, reverse=True))
        self.assertEqual(self.client.get("/api/rooms/", {"search": "zzzz"}).json()["count"], 0)

    def test_page_size_and_out_of_range_page(self):
        r = self.client.get("/api/reservations/", {"page_size": 5}).json()
        self.assertEqual(len(r["results"]), 5)
        self.assertIsNotNone(r["next"])
        self.assertEqual(self.client.get("/api/reservations/", {"page": 9999}).status_code, 404)

    def test_logout_blacklists_refresh(self):
        self.client.force_authenticate(None)
        tokens = jwt_login(self.client, "sorter", "Passw0rd!2026").json()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(self.client.post("/api/auth/logout/", {"refresh": tokens["refresh"]}, format="json").status_code, 204)
        self.client.credentials()
        self.assertEqual(self.client.post("/api/auth/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code, 401)
        self.assertEqual(self.client.post("/api/auth/logout/", {"refresh": "x"}, format="json").status_code, 401)

    def test_logout_needs_refresh_in_body(self):
        self.assertEqual(self.client.post("/api/auth/logout/", {}, format="json").status_code, 400)
