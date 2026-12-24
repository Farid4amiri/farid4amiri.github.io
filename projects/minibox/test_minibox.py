"""Each test runs a program in the box and checks what it could and could not do."""
import pathlib
import subprocess
import tempfile
import time
import unittest

BOX = str(pathlib.Path(__file__).with_name("minibox"))


def box(*args, **kw):
    return subprocess.run([BOX, *args], capture_output=True, text=True, timeout=30, **kw)


def python(code, *flags):
    return box(*flags, "--", "python3", "-c", code)


class Minibox(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = pathlib.Path(tmp.name)
        self.file = self.dir / "note.txt"
        self.file.write_text("secret")

    def test_runs_a_program_and_passes_on_its_exit_code(self):
        self.assertEqual(box("--", "echo", "hi").stdout, "hi\n")
        self.assertEqual(box("--", "sh", "-c", "exit 7").returncode, 7)
        self.assertEqual(box("--", "no-such-program").returncode, 127)

    def test_files_are_closed_unless_allowed(self):
        r = box("--", "cat", str(self.file))
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Permission denied", r.stderr)
        self.assertEqual(box("-r", str(self.dir), "--", "cat", str(self.file)).stdout, "secret")

    def test_readable_does_not_mean_writable(self):
        r = box("-r", str(self.dir), "--", "sh", "-c", f"echo x > {self.file}")
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(self.file.read_text(), "secret")
        self.assertEqual(box("-w", str(self.dir), "--", "sh", "-c", f"echo x > {self.file}").returncode, 0)
        self.assertEqual(self.file.read_text(), "x\n")

    def test_a_link_does_not_lead_out(self):
        inside = self.dir / "inside"
        inside.mkdir()
        (inside / "link").symlink_to(self.file)
        self.assertNotEqual(box("-r", str(inside), "--", "cat", str(inside / "link")).returncode, 0)

    def test_network_is_off_unless_asked_for(self):
        code = "import socket; socket.socket(socket.AF_INET); print('open')"
        self.assertIn("PermissionError", python(code).stderr)
        self.assertEqual(python(code, "-n").stdout, "open\n")

    def test_dangerous_calls_are_refused(self):
        code = ("import ctypes; c = ctypes.CDLL(None, use_errno=True);"
                "print(c.unshare(0x10000000), ctypes.get_errno())")
        self.assertEqual(python(code).stdout, "-1 1\n")  # EPERM

    def test_threads_and_children_still_work(self):
        code = ("import threading, subprocess; t = threading.Thread(target=print, args=('thread',)); t.start(); t.join();"
                "print(subprocess.check_output(['echo', 'child'], text=True), end='')")
        self.assertEqual(python(code).stdout, "thread\nchild\n")

    def test_time_limit_also_stops_children(self):
        start = time.time()
        r = box("-t", "1", "--", "sh", "-c", "sleep 20 & sleep 20")
        self.assertEqual(r.returncode, 124)
        self.assertLess(time.time() - start, 5)

    def test_memory_limit(self):
        self.assertIn("MemoryError", python("x = bytearray(400 << 20)", "-m", "200").stderr)

    def test_bad_options(self):
        self.assertEqual(box("-t", "soon", "--", "true").returncode, 125)
        self.assertEqual(box("-r", "/no/such/path", "--", "true").returncode, 125)
        self.assertEqual(box().returncode, 125)


if __name__ == "__main__":
    unittest.main()
