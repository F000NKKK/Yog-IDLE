"""Validate the actual ad-hoc Mach-O CodeDirectory and resource hashes on Linux.

rcodesign 0.29's verify subcommand reports a CMS parsing failure on valid ad-hoc
signatures (there is no signing certificate/CMS message). Never ignore that
failure; verify the embedded code-page hashes and the bundle's special slots.
Apple's codesign remains the authority for native verification.
"""

import hashlib
import struct
import plistlib


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify_adhoc(path, info, resources, entitlements, hardened=True):
    data = path.read_bytes()
    magic, _, _, _, count, size, _, _ = struct.unpack_from("<8I", data)
    require(magic == 0xFEEDFACF and 32 + size <= len(data), "not a thin Mach-O")
    cursor = 32
    signatures = []
    for _ in range(count):
        require(cursor + 8 <= 32 + size, "truncated load command")
        cmd, length = struct.unpack_from("<II", data, cursor)
        require(length >= 8 and cursor + length <= 32 + size, "invalid load command")
        if cmd == 0x1D:  # LC_CODE_SIGNATURE
            require(length == 16, "invalid code signature load command")
            offset, sig_size = struct.unpack_from("<II", data, cursor + 8)
            require(offset >= 32 + size and sig_size >= 12 and offset + sig_size <= len(data),
                    "invalid embedded signature location")
            signatures.append((offset, data[offset:offset + sig_size]))
        cursor += length
    require(cursor == 32 + size and len(signatures) == 1, "expected exactly one signature")
    offset, signature = signatures[0]
    magic, length, count = struct.unpack_from(">III", signature)
    require(magic == 0xFADE0CC0 and length <= len(signature) and 12 + count * 8 <= length,
            "invalid embedded signature")
    slots = {}
    ranges = []
    for index in range(count):
        slot, start = struct.unpack_from(">II", signature, 12 + index * 8)
        require(slot not in slots and 12 + count * 8 <= start and start + 8 <= length,
                "invalid embedded signature slot")
        blob_magic, blob_size = struct.unpack_from(">II", signature, start)
        require(blob_size >= 8 and start + blob_size <= length, "invalid embedded signature blob")
        require(not any(start < end and start + blob_size > begin for begin, end in ranges),
                "overlapping signature blobs")
        ranges.append((start, start + blob_size))
        slots[slot] = (blob_magic, signature[start:start + blob_size])
    # Ad-hoc signing has no certificate. rcodesign emits an empty CMS wrapper.
    require(0x10000 not in slots or slots[0x10000] == (0xFADE0B01, bytes.fromhex("fade0b0100000008")),
            "expected ad-hoc signature, not CMS")
    require(0 in slots, "missing primary CodeDirectory")
    expected = {1: info, 3: resources}
    if entitlements is not None:
        require(5 in slots and slots[5][0] == 0xFADE7171, "missing XML entitlements")
        require(plistlib.loads(slots[5][1][8:]) == entitlements, "incorrect XML entitlements")
        expected[5] = slots[5][1]
    else:
        require(5 not in slots and 7 not in slots, "unexpected entitlements")
    for slot in (2, 4, 6, 7):
        if slot in slots:
            expected[slot] = slots[slot][1]

    strong_digest = False
    for slot, (magic, directory) in slots.items():
        if slot != 0 and not 0x1000 <= slot < 0x1005:
            continue
        require(magic == 0xFADE0C02 and len(directory) >= 44, "invalid CodeDirectory")
        _, _, version, flags, hash_offset, ident_offset, n_special, n_code, code_limit = struct.unpack_from(">9I", directory)
        hash_size, hash_type, _, page_exponent = struct.unpack_from(">4B", directory, 36)
        require(44 <= ident_offset < len(directory), "invalid signing identifier offset")
        identifier_end = directory.find(b"\0", ident_offset)
        require(identifier_end > ident_offset and directory[ident_offset:identifier_end].decode("utf-8") ==
                plistlib.loads(info)["CFBundleIdentifier"], "wrong signing identifier")
        require(flags & 0x2 and (not hardened or flags & 0x10000), "missing ad-hoc or hardened runtime flag")
        require(0 < page_exponent <= 20, "invalid CodeDirectory page size")
        if version >= 0x20300:
            require(len(directory) >= 64, "truncated CodeDirectory")
            limit64 = struct.unpack_from(">Q", directory, 56)[0]
            if code_limit == 0 and limit64:
                code_limit = limit64
        if version >= 0x20100:
            require(len(directory) >= 48 and struct.unpack_from(">I", directory, 44)[0] == 0,
                    "scattered code slots are not supported")
        require(code_limit == offset, "CodeDirectory does not cover the entire unsigned Mach-O")
        algorithms = {1: ("sha1", 20), 2: ("sha256", 32), 3: ("sha256", 20), 4: ("sha384", 48)}
        require(hash_type in algorithms and hash_size == algorithms[hash_type][1], "unsupported CodeDirectory digest")
        algorithm, _ = algorithms[hash_type]
        strong_digest |= hash_type in (2, 4)
        def digest(value):
            return hashlib.new(algorithm, value).digest()[:hash_size]
        page_size = 1 << page_exponent
        require(n_code == (code_limit + page_size - 1) // page_size, "incomplete code hash slots")
        require(hash_offset >= n_special * hash_size and hash_offset + n_code * hash_size <= len(directory),
                "invalid CodeDirectory hashes")
        require(n_special >= max(expected), "missing protected special slots")
        for special in range(1, n_special + 1):
            start = hash_offset - special * hash_size
            wanted = digest(expected[special]) if special in expected else bytes(hash_size)
            require(directory[start:start + hash_size] == wanted, f"special slot {special} hash mismatch")
        for index in range(n_code):
            start = hash_offset + index * hash_size
            page = data[index * page_size:min(code_limit, (index + 1) * page_size)]
            require(directory[start:start + hash_size] == digest(page), f"code page {index} hash mismatch")
    require(strong_digest, "missing SHA-256 or stronger CodeDirectory")
