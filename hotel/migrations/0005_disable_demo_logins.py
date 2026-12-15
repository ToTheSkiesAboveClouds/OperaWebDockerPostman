"""Демо-сотрудники остаются в базе как данные, но входить под ними нельзя.

Нужна для баз, где миграция 0004 уже применялась со старым общим паролем.
"""
from django.contrib.auth.hashers import make_password
from django.db import migrations

USERNAMES = ["aigerim", "daniyar", "madina", "nurlan", "saltanat", "timur", "zarina", "arman", "dinara", "yerlan"]


def disable(apps, schema_editor):
    User = apps.get_model("auth", "User")
    User.objects.filter(username__in=USERNAMES, is_superuser=False).update(password=make_password(None))


class Migration(migrations.Migration):
    dependencies = [("hotel", "0004_seed_demo_data")]
    operations = [migrations.RunPython(disable, migrations.RunPython.noop)]
