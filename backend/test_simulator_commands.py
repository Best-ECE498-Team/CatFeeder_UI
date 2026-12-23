import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock
from uuid import UUID

from simulator_cloud import CloudSyncError, SimulatorCloudSync
from simulator_commands import SimulatorCommands


class SimulatorCommandsTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        self.cloud = self.new_cloud()
        self.feeding = Mock()
        self.feeding.start.return_value = {"status": "completed", "detail": "Simulated feeding completed."}
        self.commands = SimulatorCommands(self.cloud, self.feeding)
        self.row = {"id": str(UUID(int=2)), "bowl_id": str(UUID(int=3))}
        self.bowls = {2: self.row["bowl_id"]}

    def new_cloud(self):
        cloud = SimulatorCloudSync("test.supabase.co", "sb_secret_example", UUID(int=1), self.folder, lambda: {})
        cloud.request = Mock()
        return cloud

    def test_lost_completion_acknowledgment_retries_only_status(self):
        self.cloud.request.side_effect = [[self.row], CloudSyncError("lost result response")]
        with self.assertRaises(CloudSyncError):
            self.commands.sync(self.bowls)
        restarted = self.new_cloud()
        restarted.request.side_effect = [None, []]
        SimulatorCommands(restarted, self.feeding).sync(self.bowls)
        self.feeding.start.assert_called_once()
        token, position = self.feeding.start.call_args.args
        self.assertRegex(token, r"^r-[a-z2-7]{26}$")
        self.assertEqual(position, 2)
        self.assertEqual(self.cloud.request.call_args_list[1], restarted.request.call_args_list[0])
        self.assertEqual(self.cloud.request.call_args_list[1].kwargs, {"method": "PATCH"})
        self.assertEqual(self.cloud.request.call_args_list[1].args[1]["status"], "in.(running,unconfirmed)")
        self.assertEqual(restarted.outbox.pending_outcomes(), [])

    def test_lost_claim_response_never_dispatches_a_feed(self):
        self.cloud.request.side_effect = [CloudSyncError("lost claim response"), []]
        with self.assertRaises(CloudSyncError):
            self.commands.sync(self.bowls)
        self.commands.sync(self.bowls)
        self.feeding.start.assert_not_called()
