import unittest

from push_notifications import dispatch


class PushDispatchTests(unittest.TestCase):
    def test_only_supported_claims_send_and_keys_are_scoped_to_their_hosts(self):
        calls = []

        def post(host, path, body, headers):
            calls.append((host, path, body, headers))
            if host == "project.supabase.co":
                return [
                    {"token": "ExponentPushToken[test_fixture_only]", "category": "feeding_completed"},
                    {"token": "not-a-token", "category": "connection_power"},
                ] if len(calls) == 1 else []
            return {"data": [{"status": "ok"}]}

        credentials = ("https://project.supabase.co", "sb_secret_test_example", "expo-test-credential")
        self.assertEqual(dispatch(*credentials, post=post), (1, 0))
        self.assertEqual(dispatch(*credentials, post=post), (0, 0))
        self.assertEqual(len(calls), 3)
        self.assertEqual(calls[0][3], {"apikey": credentials[1]})
        self.assertEqual(calls[1][3], {"Authorization": "Bearer " + credentials[2]})
        self.assertEqual(calls[1][2][0]["title"], "Feeding completed")

    def test_rejects_untrusted_project_before_network_access(self):
        with self.assertRaises(ValueError):
            dispatch("https://project.supabase.co.example", "sb_secret_test_example",
                     post=lambda *args: self.fail("sent a key to an untrusted host"))
