# harden-check

Checks a Linux machine for common weak settings in SSH, the kernel, accounts and file permissions. It is one Python file, it needs no packages, and it never changes anything.

    sudo python3 harden_check.py

    MEDIUM  ssh.passwordauthentication: yes (default)
            fix: set 'passwordauthentication no' in sshd_config, then reload sshd

    17 ok, 1 to fix, 0 skipped

(An example of the format; your numbers will differ.)

## In a pipeline

The exit code is `1` when something at or above `--fail-on` needs fixing, so a build can stop there. `--root` checks an unpacked image instead of the running machine:

    docker export "$(docker create my-image)" | tar -x -C ./image
    python3 harden_check.py --root ./image --fail-on high --json > report.json

## Easy to get wrong

- OpenSSH keeps the **first** value it finds, not the last, and `Include` counts from the line it is on. A file in `sshd_config.d/` can quietly undo what the main file says.
- Settings inside a `Match` block are not the general setting, so they are left out.
- A check that can't be done is shown as skipped, never as ok.

It covers a small part of what the CIS Benchmarks or Lynis look at. It is not a full audit.

## Test

    python3 -m unittest -v
