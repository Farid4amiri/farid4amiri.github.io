"""One honest run, then six attacks. Run: python3 demo.py"""
import hashlib

from sealed import Enclave, Refused, Vendor, Verifier, seal_model

CODE = b"def predict(x): return w @ x + b"


def main():
    vendor = Vendor()
    chip = vendor.make_chip(security_version=5)
    key, sealed = seal_model({"weights": [0.5, -1.0, 2.0], "bias": 0.25})
    owner = Verifier(vendor.root, key, {hashlib.sha256(CODE).hexdigest()}, min_security_version=4)

    good = Enclave(chip, CODE)
    quote = good.attest(owner.challenge())
    good.load(quote, owner.release(quote, good.public), sealed)
    print(f"accepted  honest enclave          prediction = {good.predict([1, 2, 3])}")

    def attack(name, enclave, make_quote=None, public=None):
        q = make_quote() if make_quote else enclave.attest(owner.challenge())
        try:
            owner.release(q, public or enclave.public)
            print(f"ACCEPTED  {name}")
            return False
        except Refused as why:
            print(f"refused   {name:<24}{why}")
            return True

    def edited():
        q = Enclave(chip, b"steal the model").attest(owner.challenge())
        wrong, right = (hashlib.sha256(c).hexdigest().encode() for c in (b"steal the model", CODE))
        return {**q, "body": q["body"].replace(wrong, right)}

    results = [
        attack("changed code", Enclave(chip, CODE + b"; send(w)")),
        attack("debug mode", Enclave(chip, CODE, debug=True)),
        attack("outdated chip", Enclave(vendor.make_chip(security_version=2), CODE)),
        attack("replayed quote", good, make_quote=lambda: quote),
        attack("edited quote", good, make_quote=edited),
        attack("swapped public key", good, public=Enclave(chip, CODE).public),
    ]
    return 0 if all(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
