import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from harden_check import main, run


class HardenCheck(unittest.TestCase):
    """Every test builds a small fake machine in a folder."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.put("etc/passwd", "root:x:0:0::/root:/bin/sh\nfarid:x:1000:1000::/home/farid:/bin/sh\n")
        self.put("etc/shadow", "root:*:1::::::\nfarid:$6$x:1::::::\n", 0o640)
        self.put("etc/ssh/sshd_config", "PasswordAuthentication no\n")
        self.put("proc/sys/kernel/randomize_va_space", "2\n")

    def put(self, name, text, mode=0o644):
        p = self.root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
        p.chmod(mode)

    def status(self, check):
        return next(r.status for r in run(self.root) if r.check == check)

    def call(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = main(["--root", str(self.root), *args])
        return code, out.getvalue()

    def test_a_good_machine_passes(self):
        # /etc/shadow at 0640 (readable by its own group) is the Debian default, so it counts as good
        self.assertEqual(self.call()[0], 0)

    def test_first_ssh_value_wins(self):
        self.put("etc/ssh/sshd_config", "PermitRootLogin no\nPermitRootLogin yes\n")
        self.assertEqual(self.status("ssh.permitrootlogin"), "ok")
        self.put("etc/ssh/sshd_config", "PermitRootLogin yes\nPermitRootLogin no\n")
        self.assertEqual(self.status("ssh.permitrootlogin"), "bad")

    def test_included_ssh_files_count_from_where_they_are(self):
        self.put("etc/ssh/sshd_config.d/10-cloud.conf", "PasswordAuthentication yes\n")
        self.put("etc/ssh/sshd_config", "Include /etc/ssh/sshd_config.d/*.conf\nPasswordAuthentication no\n")
        self.assertEqual(self.status("ssh.passwordauthentication"), "bad")

    def test_match_blocks_are_not_the_general_setting(self):
        self.put("etc/ssh/sshd_config", "Match User backup\n  PasswordAuthentication no\n")
        self.assertEqual(self.status("ssh.passwordauthentication"), "bad")  # the default is yes

    def test_weak_kernel_setting(self):
        self.put("proc/sys/kernel/randomize_va_space", "0\n")
        self.assertEqual(self.status("sysctl.kernel.randomize_va_space"), "bad")
        self.assertEqual(self.status("sysctl.kernel.kptr_restrict"), "skipped")

    def test_second_root_and_empty_password(self):
        self.put("etc/passwd", "root:x:0:0::/:/bin/sh\ntoor:x:0:0::/:/bin/sh\n")
        self.put("etc/shadow", "toor::1::::::\n", 0o600)
        self.assertEqual(self.status("accounts.uid0"), "bad")
        self.assertEqual(self.status("accounts.empty_password"), "bad")

    def test_open_shadow_file(self):
        self.put("etc/shadow", "root:*:1::::::\n", 0o644)
        self.assertEqual(self.status("files./etc/shadow"), "bad")

    def test_json_and_exit_codes(self):
        self.put("etc/ssh/sshd_config", "PasswordAuthentication yes\n")
        code, out = self.call("--json")
        self.assertEqual(code, 1)
        self.assertIn("ssh.passwordauthentication", [r["check"] for r in json.loads(out) if r["status"] == "bad"])
        self.assertEqual(self.call("--fail-on", "high")[0], 0)
        self.assertEqual(self.call("--fail-on", "never")[0], 0)


if __name__ == "__main__":
    unittest.main()
