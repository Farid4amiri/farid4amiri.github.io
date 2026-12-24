"""Release the key of an AI model only to an enclave that can prove what it is running.

A simulation of remote attestation, the idea behind Intel SGX and Arm CCA. The cryptography is
real; the "hardware" is a Python object, so this protects nothing. It is for seeing how it works.
"""
import hashlib
import json
import os
import time
from dataclasses import dataclass, field

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF


def raw(public_key) -> bytes:
    return public_key.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)


def wrap_key(shared: bytes, transcript: bytes) -> AESGCM:
    """Both sides derive this. The transcript ties it to one quote and one exchange."""
    return AESGCM(HKDF(hashes.SHA256(), 32, None, b"sealed-model v1" + hashlib.sha256(transcript).digest()).derive(shared))


class Refused(Exception):
    """The verifier will not hand over the key."""


# --- The chip ---------------------------------------------------------------

class Vendor:
    """The chip maker. It certifies the key of every genuine chip."""

    def __init__(self):
        self._key = Ed25519PrivateKey.generate()
        self.root = self._key.public_key()

    def make_chip(self, security_version: int) -> "Chip":
        key = Ed25519PrivateKey.generate()
        return Chip(key, self._key.sign(raw(key.public_key())), security_version)


@dataclass
class Chip:
    _key: Ed25519PrivateKey
    certificate: bytes
    security_version: int

    def quote(self, code: bytes, debug: bool, nonce: bytes, report_data: bytes) -> dict:
        """Sign a statement about the enclave. The chip measures the code itself; the enclave can't lie about it."""
        body = json.dumps({
            "measurement": hashlib.sha256(code).hexdigest(),
            "debug": debug,
            "security_version": self.security_version,
            "nonce": nonce.hex(),
            "report_data": report_data.hex(),
        }, sort_keys=True).encode()
        return {"body": body, "signature": self._key.sign(body),
                "chip_key": raw(self._key.public_key()), "certificate": self.certificate}


# --- The enclave ------------------------------------------------------------

class Enclave:
    def __init__(self, chip: Chip, code: bytes, debug: bool = False):
        self.chip, self.code, self.debug = chip, code, debug
        self._private = X25519PrivateKey.generate()
        self.public = raw(self._private.public_key())
        self._model = None

    def attest(self, nonce: bytes) -> dict:
        # The hash of our public key goes into the quote, so nobody in the middle can swap the key.
        return self.chip.quote(self.code, self.debug, nonce, hashlib.sha256(self.public).digest())

    def load(self, quote: dict, release: dict, sealed_model: bytes) -> None:
        shared = self._private.exchange(X25519PublicKey.from_public_bytes(release["public"]))
        key = wrap_key(shared, quote["body"] + release["public"]).decrypt(release["iv"], release["key"], None)
        self._model = json.loads(AESGCM(key).decrypt(sealed_model[:12], sealed_model[12:], b"model"))

    def predict(self, x: list[float]) -> float:
        return sum(w * v for w, v in zip(self._model["weights"], x, strict=True)) + self._model["bias"]


# --- The model's owner ------------------------------------------------------

def seal_model(model: dict) -> tuple[bytes, bytes]:
    key, iv = AESGCM.generate_key(256), os.urandom(12)
    return key, iv + AESGCM(key).encrypt(iv, json.dumps(model).encode(), b"model")


@dataclass
class Verifier:
    root: Ed25519PublicKey
    model_key: bytes
    trusted: set[str]
    min_security_version: int
    nonce_seconds: float = 30
    _nonces: dict = field(default_factory=dict)

    def challenge(self) -> bytes:
        nonce = os.urandom(32)
        self._nonces[nonce] = time.monotonic() + self.nonce_seconds
        return nonce

    def release(self, quote: dict, enclave_public: bytes) -> dict:
        # 1. Is it signed by a genuine chip? Nothing in the quote counts before this.
        try:
            self.root.verify(quote["certificate"], quote["chip_key"])
            Ed25519PublicKey.from_public_bytes(quote["chip_key"]).verify(quote["signature"], quote["body"])
        except InvalidSignature:
            raise Refused("not signed by a genuine chip") from None
        body = json.loads(quote["body"])
        # 2. Is it an answer to a question we just asked? Each nonce works once.
        if time.monotonic() > self._nonces.pop(bytes.fromhex(body["nonce"]), float("-inf")):
            raise Refused("old or unknown nonce")
        # 3. Is it the code we trust, on a machine we trust?
        if body["measurement"] not in self.trusted:
            raise Refused("unknown code")
        if body["debug"]:
            raise Refused("debug enclave: its memory can be read from outside")
        if body["security_version"] < self.min_security_version:
            raise Refused("chip is missing security updates")
        # 4. Does this public key belong to that enclave?
        if body["report_data"] != hashlib.sha256(enclave_public).hexdigest():
            raise Refused("public key does not match the quote")

        mine, iv = X25519PrivateKey.generate(), os.urandom(12)
        public = raw(mine.public_key())
        shared = mine.exchange(X25519PublicKey.from_public_bytes(enclave_public))
        return {"public": public, "iv": iv,
                "key": wrap_key(shared, quote["body"] + public).encrypt(iv, self.model_key, None)}
