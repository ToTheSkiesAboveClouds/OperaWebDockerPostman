from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from . import auth_views, views

router = DefaultRouter()
router.register("guests", views.GuestViewSet)
router.register("passports", views.PassportViewSet)
router.register("rooms", views.RoomViewSet)
router.register("amenities", views.AmenityViewSet)
router.register("reservations", views.ReservationViewSet)
router.register("charges", views.ChargeViewSet)

urlpatterns = [
    path("health/", views.health),
    # Аутентификация (JWT)
    path("api/auth/signup/", auth_views.SignupView.as_view()),
    path("api/auth/login/", TokenObtainPairView.as_view()),
    path("api/auth/refresh/", TokenRefreshView.as_view()),
    path("api/auth/logout/", auth_views.LogoutView.as_view()),
    path("api/auth/me/", auth_views.MeView.as_view()),
    path("api/auth/change-password/", auth_views.ChangePasswordView.as_view()),
    path("api/dashboard/", views.DashboardView.as_view()),
    path("api/", include(router.urls)),
]
