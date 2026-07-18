from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase

from projects.models import DEFAULT_TARGET_VENUE, Project, normalize_target_venue


class TargetVenueModelTests(TestCase):
    def test_project_defaults_target_venue_to_medical_zone_three(self):
        project = Project.objects.create(topic_id=7001, title="默认目标期刊课题")

        self.assertEqual(project.target_venue, DEFAULT_TARGET_VENUE)

    def test_target_venue_normalization_defaults_trims_and_validates(self):
        for value in (None, "", "  \t\n"):
            with self.subTest(value=value):
                self.assertEqual(normalize_target_venue(value), DEFAULT_TARGET_VENUE)

        self.assertEqual(normalize_target_venue("  npj Digital Medicine  "), "npj Digital Medicine")
        with self.assertRaisesMessage(ValueError, "目标期刊不能超过255个字符"):
            normalize_target_venue("期" * 256)


class TargetVenueMigrationTests(TransactionTestCase):
    migrate_from = [("projects", "0016_project_started_delivery_dates")]
    migrate_to = [("projects", "0017_project_target_venue_default")]

    def setUp(self):
        super().setUp()
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_from)
        old_apps = executor.loader.project_state(self.migrate_from).apps
        OldProject = old_apps.get_model("projects", "Project")
        OldProject.objects.create(topic_id=7101, title="历史空值", target_venue="")
        OldProject.objects.create(topic_id=7102, title="历史空白值", target_venue=" \t\n")
        OldProject.objects.create(topic_id=7103, title="历史自定义值", target_venue="  The Lancet Digital Health  ")

        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_to)
        self.apps = executor.loader.project_state(self.migrate_to).apps

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
        super().tearDown()

    def test_migration_backfills_only_blank_target_venues(self):
        MigratedProject = self.apps.get_model("projects", "Project")

        self.assertEqual(MigratedProject.objects.get(topic_id=7101).target_venue, DEFAULT_TARGET_VENUE)
        self.assertEqual(MigratedProject.objects.get(topic_id=7102).target_venue, DEFAULT_TARGET_VENUE)
        self.assertEqual(
            MigratedProject.objects.get(topic_id=7103).target_venue,
            "  The Lancet Digital Health  ",
        )
