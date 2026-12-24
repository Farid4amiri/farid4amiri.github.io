# minibox

A small Linux sandbox in C. It runs one program with only the files, memory, time and system calls you allow. No root, no container, no libraries.

    make
    ./minibox -r ./data -w ./out -t 5 -m 256 -- python3 script.py

| Option | Meaning | Default |
|---|---|---|
| `-r PATH` | may read and run files here | system folders only |
| `-w PATH` | may also write here | nowhere |
| `-t SECONDS` | stopped after this long | 10 |
| `-m MEGABYTES` | address space for each process | 512 |
| `-n` | may use the network | off |

The exit code is the program's own, `124` after a timeout, and `125` if the box could not be set up.

## How it works

1. **Landlock** closes the whole file system, then opens only the paths on the list. The kernel checks the real file, so a symbolic link doesn't lead out.
2. **seccomp** refuses calls that change the machine or look into other processes. Two are less obvious: `io_uring` is refused because it can open sockets without calling `socket()`, and `clone3` because its flags sit in memory that a filter can't read.
3. **`no_new_privs`** means a setuid program can't win back any rights.
4. **Limits and a timer** cover memory and time.

If the kernel has no Landlock (it arrived in Linux 5.13), minibox stops instead of running the program unprotected.

## What it does not do

- The kernel is shared with the program. For hostile code, use a virtual machine.
- It has a list of refused calls, not a list of allowed ones. That is easier to use, and weaker.
- A program that starts a new session can leave a child running after the timeout. The child keeps all the other limits. A PID namespace would fix this.
- The memory limit is for each process, not for all of them together. That takes cgroups.

## Test

    make test    # 10 tests, each one tries something in the box
