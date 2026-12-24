import hashlib
import unittest

from cryptography.exceptions import InvalidTag

import demo
from sealed import Enclave, Refused, Vendor, Verifier, seal_model

CODE = b"trusted code"


class Sealed(unittest.TestCase):
    def setUp(self):
        self.vendor = Vendor()
        self.chip = self.vendor.make_chip(5)
        self.key, self.sealed = seal_model({"weights": [1, 2], "bias": 3})
        self.owner = Verifier(self.vendor.root, self.key, {hashlib.sha256(CODE).hexdigest()}, 5)

    def refused(self, enclave, reason, quote=None):
        with self.assertRaisesRegex(Refused, reason):
            self.owner.release(quote or enclave.attest(self.owner.challenge()), enclave.public)

    def test_honest_enclave_gets_the_model(self):
        e = Enclave(self.chip, CODE)
        q = e.attest(self.owner.challenge())
        e.load(q, self.owner.release(q, e.public), self.sealed)
        self.assertEqual(e.predict([10, 20]), 53)

    def test_every_attack_in_the_demo_is_refused(self):
        self.assertEqual(demo.main(), 0)

    def test_chip_from_another_vendor(self):
        self.refused(Enclave(Vendor().make_chip(5), CODE), "genuine chip")

    def test_nonce_runs_out(self):
        self.owner.nonce_seconds = -1
        self.refused(Enclave(self.chip, CODE), "nonce")

    def test_nonce_we_never_sent(self):
        e = Enclave(self.chip, CODE)
        self.refused(e, "nonce", e.attest(b"x" * 32))

    def test_released_key_is_useless_to_another_enclave(self):
        e, other = Enclave(self.chip, CODE), Enclave(self.chip, CODE)
        q = e.attest(self.owner.challenge())
        with self.assertRaises(InvalidTag):
            other.load(q, self.owner.release(q, e.public), self.sealed)

    def test_changed_model_file_is_noticed(self):
        e = Enclave(self.chip, CODE)
        q = e.attest(self.owner.challenge())
        broken = self.sealed[:-1] + bytes([self.sealed[-1] ^ 1])
        with self.assertRaises(InvalidTag):
            e.load(q, self.owner.release(q, e.public), broken)


if __name__ == "__main__":
    unittest.main()
