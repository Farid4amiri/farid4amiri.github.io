// minibox: run one program with only the files, memory, time and system calls you allow.
//
//   minibox [-r PATH]... [-w PATH]... [-t SECONDS] [-m MEGABYTES] [-n] -- PROGRAM [ARGS]
//
// Three kernel features do the work, and none of them needs root:
//   Landlock   which files can be read or written
//   seccomp    which system calls are refused
//   rlimits    how much memory can be used (a timer in the parent handles time)
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/landlock.h>
#include <linux/seccomp.h>
#include <sched.h>
#include <signal.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <unistd.h>

#if defined(__x86_64__)
#define ARCH AUDIT_ARCH_X86_64
#elif defined(__aarch64__)
#define ARCH AUDIT_ARCH_AARCH64
#else
#error "minibox supports x86-64 and arm64"
#endif

#ifndef LANDLOCK_ACCESS_FS_REFER
#define LANDLOCK_ACCESS_FS_REFER (1ULL << 13)
#endif
#ifndef LANDLOCK_ACCESS_FS_TRUNCATE
#define LANDLOCK_ACCESS_FS_TRUNCATE (1ULL << 14)
#endif

#define MAX_PATHS 64
#define COUNT(a) (sizeof(a) / sizeof((a)[0]))

static void die(const char *what) {
    fprintf(stderr, "minibox: %s: %s\n", what, strerror(errno));
    exit(125);
}

// --- Files: Landlock --------------------------------------------------------

#define FS_READ (LANDLOCK_ACCESS_FS_EXECUTE | LANDLOCK_ACCESS_FS_READ_FILE | LANDLOCK_ACCESS_FS_READ_DIR)
#define FS_ALL_V1 ((1ULL << 13) - 1)
// The only rights that make sense on something that is not a directory.
#define FS_FILE_ONLY (LANDLOCK_ACCESS_FS_EXECUTE | LANDLOCK_ACCESS_FS_READ_FILE | \
                      LANDLOCK_ACCESS_FS_WRITE_FILE | LANDLOCK_ACCESS_FS_TRUNCATE)

static void allow_path(int ruleset, const char *path, __u64 access, int required) {
    int fd = open(path, O_PATH | O_CLOEXEC);
    if (fd < 0) {
        if (required) die(path);
        return;
    }
    struct stat st;
    if (fstat(fd, &st)) die(path);
    if (!S_ISDIR(st.st_mode)) access &= FS_FILE_ONLY;
    struct landlock_path_beneath_attr rule = {.allowed_access = access, .parent_fd = fd};
    if (syscall(SYS_landlock_add_rule, ruleset, LANDLOCK_RULE_PATH_BENEATH, &rule, 0)) die(path);
    close(fd);
}

static void limit_files(char **readable, int nr, char **writable, int nw) {
    long abi = syscall(SYS_landlock_create_ruleset, NULL, 0, LANDLOCK_CREATE_RULESET_VERSION);
    // Refuse to run half-protected: no Landlock means no sandbox.
    if (abi < 1) die("this kernel has no Landlock");
    __u64 all = FS_ALL_V1;
    if (abi >= 2) all |= LANDLOCK_ACCESS_FS_REFER;
    if (abi >= 3) all |= LANDLOCK_ACCESS_FS_TRUNCATE;

    // Only the first field, so that the same binary runs on older kernels.
    struct { __u64 handled_access_fs; } attr = {all};
    int ruleset = syscall(SYS_landlock_create_ruleset, &attr, sizeof attr, 0);
    if (ruleset < 0) die("landlock_create_ruleset");

    // What nearly every program needs in order to start.
    static const char *system_paths[] = {"/usr", "/bin", "/sbin", "/lib", "/lib64", "/etc/ld.so.cache"};
    for (size_t i = 0; i < COUNT(system_paths); i++) allow_path(ruleset, system_paths[i], FS_READ, 0);
    allow_path(ruleset, "/dev/null", all, 0);
    allow_path(ruleset, "/dev/urandom", FS_READ, 0);
    for (int i = 0; i < nr; i++) allow_path(ruleset, readable[i], FS_READ, 1);
    for (int i = 0; i < nw; i++) allow_path(ruleset, writable[i], all, 1);

    if (syscall(SYS_landlock_restrict_self, ruleset, 0)) die("landlock_restrict_self");
    close(ruleset);
}

// --- System calls: seccomp --------------------------------------------------

// Calls that change the machine, look into other processes, or have a long history of kernel bugs.
static const int refused[] = {
    SYS_ptrace, SYS_process_vm_readv, SYS_process_vm_writev, SYS_kcmp, SYS_pidfd_getfd,
    SYS_mount, SYS_umount2, SYS_pivot_root, SYS_chroot, SYS_open_by_handle_at,
    SYS_fsopen, SYS_fsmount, SYS_move_mount, SYS_open_tree, SYS_mount_setattr,
    SYS_unshare, SYS_setns,
    SYS_init_module, SYS_finit_module, SYS_delete_module, SYS_kexec_load,
    SYS_bpf, SYS_perf_event_open, SYS_userfaultfd,
    SYS_add_key, SYS_request_key, SYS_keyctl,
    SYS_reboot, SYS_swapon, SYS_swapoff, SYS_settimeofday, SYS_clock_settime,
    // io_uring can open sockets without calling socket(), so it would walk around the rule below.
    SYS_io_uring_setup, SYS_io_uring_enter, SYS_io_uring_register,
};

#define NEW_NAMESPACES (CLONE_NEWUSER | CLONE_NEWNS | CLONE_NEWPID | CLONE_NEWNET | CLONE_NEWIPC | CLONE_NEWUTS | CLONE_NEWCGROUP)

static void limit_syscalls(int network) {
    struct sock_filter f[COUNT(refused) * 2 + 32];
    size_t n = 0;
#define ADD(...) f[n++] = (struct sock_filter)__VA_ARGS__
#define LOAD(field) ADD(BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, field)))
#define RETURN(x) ADD(BPF_STMT(BPF_RET | BPF_K, (x)))
#define REFUSE(e) RETURN(SECCOMP_RET_ERRNO | (e))
    // Numbers mean different calls on different architectures, so check that first.
    LOAD(arch);
    ADD(BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, ARCH, 1, 0));
    RETURN(SECCOMP_RET_KILL_PROCESS);
    LOAD(nr);
#ifdef __x86_64__
    // The x32 variant uses the same architecture value with bit 30 set.
    ADD(BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, 0x40000000, 0, 1));
    RETURN(SECCOMP_RET_KILL_PROCESS);
#endif
    for (size_t i = 0; i < COUNT(refused); i++) {
        ADD(BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, (__u32)refused[i], 0, 1));
        REFUSE(EPERM);
    }
    // clone3 keeps its flags in memory, which seccomp cannot read. Saying "no such call"
    // makes the C library fall back to clone, whose flags are visible.
    ADD(BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_clone3, 0, 1));
    REFUSE(ENOSYS);
    ADD(BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_clone, 0, 4));
    LOAD(args[0]);
    ADD(BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, NEW_NAMESPACES, 0, 1));
    REFUSE(EPERM);
    RETURN(SECCOMP_RET_ALLOW);
    if (!network) { // sockets between local processes stay, everything else goes
        ADD(BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_socket, 0, 3));
        LOAD(args[0]);
        ADD(BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, AF_UNIX, 1, 0));
        REFUSE(EPERM);
    }
    RETURN(SECCOMP_RET_ALLOW);
    struct sock_fprog prog = {.len = n, .filter = f};
    if (syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &prog)) die("seccomp");
}

// --- Main -------------------------------------------------------------------

static pid_t child;
static volatile sig_atomic_t timed_out;
static void on_alarm(int sig) {
    (void)sig;
    timed_out = 1;
    kill(-child, SIGKILL);
}

static long number(const char *s, const char *what) {
    char *end;
    errno = 0;
    long v = strtol(s, &end, 10);
    if (errno || *end || end == s || v < 1 || v > 1000000) {
        fprintf(stderr, "minibox: %s must be a whole number from 1 to 1000000\n", what);
        exit(125);
    }
    return v;
}

int main(int argc, char **argv) {
    char *readable[MAX_PATHS], *writable[MAX_PATHS];
    int nr = 0, nw = 0, network = 0, opt;
    long seconds = 10, megabytes = 512;
    while ((opt = getopt(argc, argv, "+r:w:t:m:n")) != -1) {
        if (opt == 'r' && nr < MAX_PATHS) readable[nr++] = optarg;
        else if (opt == 'w' && nw < MAX_PATHS) writable[nw++] = optarg;
        else if (opt == 't') seconds = number(optarg, "-t");
        else if (opt == 'm') megabytes = number(optarg, "-m");
        else if (opt == 'n') network = 1;
        else goto usage;
    }
    if (optind >= argc) goto usage;

    int ready[2]; // the child waits until it is in its own process group
    if (pipe2(ready, O_CLOEXEC)) die("pipe");
    child = fork();
    if (child < 0) die("fork");
    if (!child) {
        char go;
        close(ready[1]);
        if (read(ready[0], &go, 1) != 1) _exit(125);
        close(ready[0]);
        close_range(3, ~0U, 0); // no open file may leak in from outside
        prctl(PR_SET_PDEATHSIG, SIGKILL);
        struct rlimit mem = {megabytes << 20, megabytes << 20}, core = {0, 0};
        if (setrlimit(RLIMIT_AS, &mem) || setrlimit(RLIMIT_CORE, &core)) die("setrlimit");
        if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) die("no_new_privs");
        limit_files(readable, nr, writable, nw);
        limit_syscalls(network);
        execvp(argv[optind], argv + optind);
        fprintf(stderr, "minibox: %s: %s\n", argv[optind], strerror(errno));
        _exit(errno == ENOENT ? 127 : 126);
    }
    close(ready[0]);
    if (setpgid(child, child)) die("setpgid");
    signal(SIGALRM, on_alarm);
    alarm(seconds);
    if (write(ready[1], "g", 1) != 1) die("write");

    int status;
    while (waitpid(child, &status, 0) < 0)
        if (errno != EINTR) die("waitpid");
    alarm(0);
    kill(-child, SIGKILL); // anything it left behind in its group
    if (timed_out) {
        fprintf(stderr, "minibox: stopped after %ld s\n", seconds);
        return 124;
    }
    return WIFSIGNALED(status) ? 128 + WTERMSIG(status) : WEXITSTATUS(status);

usage:
    fprintf(stderr, "usage: minibox [-r PATH]... [-w PATH]... [-t SECONDS] [-m MEGABYTES] [-n] -- PROGRAM [ARGS]\n");
    return 125;
}
