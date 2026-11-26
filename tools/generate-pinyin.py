"""Generate the offline search dictionary using the Windows ICU Han-Latin transliterator."""

import ctypes as c
import json
import re
from pathlib import Path

icu = c.CDLL("icu.dll")
u16 = c.POINTER(c.c_uint16)
i32 = c.POINTER(c.c_int32)
icu.utrans_openU.argtypes = [u16, c.c_int32, c.c_int, u16, c.c_int32, c.c_void_p, i32]
icu.utrans_openU.restype = c.c_void_p
icu.utrans_transUChars.argtypes = [c.c_void_p, u16, i32, c.c_int32, c.c_int32, i32, i32]
icu.utrans_transUChars.restype = None
icu.utrans_close.argtypes = [c.c_void_p]
icu.utrans_close.restype = None


def utf16(text):
    data = text.encode("utf-16-le")
    return (c.c_uint16 * (len(data) // 2)).from_buffer_copy(data)


def main():
    rule = utf16("Han-Latin; Latin-ASCII; Lower")
    status = c.c_int32()
    engine = icu.utrans_openU(rule, len(rule), 0, None, 0, None, c.byref(status))
    if not engine or status.value > 0:
        raise RuntimeError(f"ICU initialization failed: {status.value}")

    names = {}
    try:
        for start in range(0x3400, 0xA000, 256):
            letters = [chr(code) for code in range(start, min(start + 256, 0xA000))]
            source = utf16(";".join(letters))
            buffer = (c.c_uint16 * 4096)()
            buffer[:len(source)] = source
            length = c.c_int32(len(source))
            limit = c.c_int32(len(source))
            status = c.c_int32()
            icu.utrans_transUChars(engine, buffer, c.byref(length), len(buffer), 0, c.byref(limit), c.byref(status))
            if status.value > 0:
                raise RuntimeError(f"ICU transliteration failed: {status.value}")
            values = bytes(buffer)[:length.value * 2].decode("utf-16-le").split(";")
            for letter, value in zip(letters, values, strict=True):
                if re.fullmatch("[a-z]+", value.strip()):
                    names[letter] = value.strip()
    finally:
        icu.utrans_close(engine)

    target = Path(__file__).resolve().parents[1] / "src/localization/generated/pinyin.json"
    target.write_text(json.dumps(names, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
