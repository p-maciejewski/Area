from django.test import SimpleTestCase


class ServerPagesTests(SimpleTestCase):
    """The pages available without any account must answer."""

    def test_admin_login_page(self):
        self.assertEqual(self.client.get("/admin/login/").status_code, 200)

    def test_openapi_description(self):
        self.assertEqual(self.client.get("/api/schema").status_code, 200)

    def test_swagger_ui(self):
        self.assertEqual(self.client.get("/api/docs").status_code, 200)