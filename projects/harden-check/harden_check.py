#!/usr/bin/env python3
"""Check a Linux machine for common weak settings. It only reads, and needs nothing but Python.

    sudo python3 harden_check.py                    a report for people
    sudo python3 harden_check.py --json             the same for other programs
    python3 harden_check.py --root /mnt/image       a mounted disk or an unpacked container image
    python3 harden_check.py --fail-on high          which findings make the exit code 1
"""
import argparse
import json
import shlex
import stat
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

LEVELS = ["low", "medium", "high"]


@dataclass
class Result:
    check: str
    status: str  # ok, bad or skipped
    level: str
    detail: str
    fix: str = ""


# --- SSH --------------------------------------------------------------------

# setting: (value OpenSSH uses when it is not set, values we accept, level)
SSH = {
    "permitrootlogin": ("prohibit-password", {"no", "prohibit-password", "without-password", "forced-commands-only"}, "high"),
    "permitemptypasswords": ("no", {"no"}, "high"),
    "passwordauthentication": ("yes", {"no"}, "medium"),
    "x11forwarding": ("no", {"no"}, "low"),
}


def read_sshd(root: Path, path: Path, found=None, depth=0) -> dict:
    """OpenSSH keeps the FIRST value it meets, and an Include counts from the line it is on."""
    found = {} if found is None else found
    if depth > 16:
        return found
    for line in path.read_text(errors="replace").splitlines():
        try:
            words = shlex.split(line.replace("=", " ", 1), comments=True)
        except ValueError:
            continue
        if len(words) < 2:
            continue
        name = words[0].lower()
        if name == "match":  # from here on, only for some users or addresses
            break
        if name == "include":
            for pattern in words[1:]:
                pattern = pattern.lstrip("/") if pattern.startswith("/") else f"etc/ssh/{pattern}"
                for extra in sorted(root.glob(pattern)):
                    read_sshd(root, extra, found, depth + 1)
        else:
            found.setdefault(name, words[1].lower())
    return found


def check_ssh(root: Path):
    path = root / "etc/ssh/sshd_config"
    if not path.exists():
        yield Result("ssh", "skipped", "low", "no SSH server settings here")
        return
    settings = read_sshd(root, path)
    for name, (default, good, level) in SSH.items():
        value = settings.get(name, default)
        source = "set" if name in settings else "default"
        yield Result(f"ssh.{name}", "ok" if value in good else "bad", level, f"{value} ({source})",
                     f"set '{name} no' in sshd_config, then reload sshd")


# --- Kernel -----------------------------------------------------------------

# setting: (lowest value we accept, level, what it stops)
SYSCTL = {
    "kernel.randomize_va_space": (2, "high", "guessing where code sits in memory"),
    "kernel.kptr_restrict": (1, "medium", "reading kernel addresses"),
    "kernel.dmesg_restrict": (1, "low", "ordinary users reading the kernel log"),
    "kernel.unprivileged_bpf_disabled": (1, "medium", "ordinary users loading BPF programs"),
    "fs.protected_symlinks": (1, "medium", "link tricks in shared folders"),
    "fs.protected_hardlinks": (1, "medium", "link tricks in shared folders"),
    "net.ipv4.tcp_syncookies": (1, "low", "SYN floods"),
}


def check_kernel(root: Path):
    for name, (least, level, stops) in SYSCTL.items():
        path = root / "proc/sys" / name.replace(".", "/")
        try:
            value = int(path.read_text().split()[0])
        except (OSError, ValueError, IndexError):
            yield Result(f"sysctl.{name}", "skipped", level, "not readable here")
            continue
        yield Result(f"sysctl.{name}", "ok" if value >= least else "bad", level, f"{value}, stops {stops}",
                     f"put '{name} = {least}' in /etc/sysctl.d/, then run: sysctl --system")


# --- Accounts and files -----------------------------------------------------

def check_accounts(root: Path):
    try:
        lines = (root / "etc/passwd").read_text().splitlines()
        extra = [p[0] for p in (l.split(":") for l in lines) if len(p) > 2 and p[2] == "0" and p[0] != "root"]
        yield Result("accounts.uid0", "bad" if extra else "ok", "high", ", ".join(extra) or "only root has user id 0",
                     "remove the account or give it its own user id")
    except OSError:
        yield Result("accounts.uid0", "skipped", "high", "no /etc/passwd here")
    try:
        lines = (root / "etc/shadow").read_text().splitlines()
        empty = [p[0] for p in (l.split(":") for l in lines) if len(p) > 1 and p[1] == ""]
        yield Result("accounts.empty_password", "bad" if empty else "ok", "high", ", ".join(empty) or "none",
                     "lock the account: passwd -l NAME")
    except OSError:
        yield Result("accounts.empty_password", "skipped", "high", "needs root to read /etc/shadow")


def check_files(root: Path):
    for name, forbidden, level in [("etc/shadow", 0o037, "high"), ("etc/passwd", 0o022, "high"),
                                   ("etc/sudoers", 0o027, "high"), ("etc/ssh/sshd_config", 0o022, "medium")]:
        try:
            mode = stat.S_IMODE((root / name).stat().st_mode)
        except OSError:
            yield Result(f"files./{name}", "skipped", level, "not here")
            continue
        yield Result(f"files./{name}", "bad" if mode & forbidden else "ok", level, f"mode {mode:04o}",
                     f"chmod {mode & ~forbidden:04o} /{name}")


CHECKS = [check_ssh, check_kernel, check_accounts, check_files]


def run(root: Path) -> list[Result]:
    results = [r for check in CHECKS for r in check(root)]
    for r in results:
        if r.status != "bad":
            r.fix = ""
    return results


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Check a Linux machine for common weak settings.")
    p.add_argument("--root", type=Path, default=Path("/"))
    p.add_argument("--json", action="store_true")
    p.add_argument("--fail-on", choices=[*LEVELS, "never"], default="medium")
    a = p.parse_args(argv)
    if not a.root.is_dir():
        p.error(f"{a.root} is not a folder")
    results = run(a.root)
    bad = sorted((r for r in results if r.status == "bad"), key=lambda r: -LEVELS.index(r.level))
    if a.json:
        print(json.dumps([asdict(r) for r in results], indent=2))
    else:
        for r in bad:
            print(f"{r.level.upper():<7} {r.check}: {r.detail}\n        fix: {r.fix}")
        count = {s: sum(r.status == s for r in results) for s in ("ok", "bad", "skipped")}
        print(f"\n{count['ok']} ok, {count['bad']} to fix, {count['skipped']} skipped")
        for r in results:
            if r.status == "skipped":
                print(f"  skipped {r.check}: {r.detail}")
    return int(a.fail_on != "never" and any(LEVELS.index(r.level) >= LEVELS.index(a.fail_on) for r in bad))


if __name__ == "__main__":
    sys.exit(main())
