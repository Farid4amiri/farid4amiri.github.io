CFLAGS ?= -O2 -g -Wall -Wextra -Werror -fstack-protector-strong -D_FORTIFY_SOURCE=2

minibox: minibox.c
	$(CC) $(CFLAGS) -o $@ $<

test: minibox
	python3 -m unittest -v test_minibox

clean:
	rm -f minibox

.PHONY: test clean
