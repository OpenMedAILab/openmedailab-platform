from django.db import migrations, models


DEFAULT_TARGET_VENUE = "医学3区"


def backfill_blank_target_venues(apps, schema_editor):
    Project = apps.get_model("projects", "Project")
    blank_ids = []
    for project in Project.objects.only("pk", "target_venue").iterator():
        if not str(project.target_venue or "").strip():
            blank_ids.append(project.pk)
    if blank_ids:
        Project.objects.filter(pk__in=blank_ids).update(target_venue=DEFAULT_TARGET_VENUE)


class Migration(migrations.Migration):
    dependencies = [
        ("projects", "0016_project_started_delivery_dates"),
    ]

    operations = [
        migrations.AlterField(
            model_name="project",
            name="target_venue",
            field=models.CharField(blank=True, default=DEFAULT_TARGET_VENUE, max_length=255),
        ),
        migrations.RunPython(backfill_blank_target_venues, migrations.RunPython.noop),
    ]
