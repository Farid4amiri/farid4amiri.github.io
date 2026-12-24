# sealed-model

How do you send an AI model to someone else's machine without letting them copy it? You encrypt it, and give the key only to an enclave that can prove which code it runs. That proof is called remote attestation.

This is a **simulation** of the idea behind Intel SGX and Arm CCA. The cryptography is real, but the "chip" is a Python object, so it protects nothing by itself.

    pip install -r requirements.txt
    python3 demo.py

    accepted  honest enclave          prediction = 4.75
    refused   changed code            unknown code
    refused   debug mode              debug enclave: its memory can be read from outside
    refused   outdated chip           chip is missing security updates
    refused   replayed quote          old or unknown nonce
    refused   edited quote            not signed by a genuine chip
    refused   swapped public key      public key does not match the quote

## The exchange

1. The owner sends a random number, the nonce. It works once, for 30 seconds.
2. The chip measures the enclave's code and signs a quote: measurement, debug flag, security version, nonce, and a hash of the enclave's public key.
3. The owner checks the chip's certificate and signature first, then everything inside the quote.
4. The owner encrypts the model key for that public key (X25519, HKDF, AES-GCM). Only that enclave can open it.

## Different from real hardware

- Real quotes have a binary format and a longer certificate chain, with lists of revoked chips.
- Real enclaves keep their memory encrypted. Here, Python can read everything.
- Side channels are not covered.

## Test

    python3 -m unittest -v
