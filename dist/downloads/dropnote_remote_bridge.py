#!/usr/bin/env python3
"""
DropNote Remote Control Local OS Bridge (Zero External Dependencies)
Listens strictly on ws://127.0.0.1:47890 so DropNote Web (/remote) can forward
authorized P2P WebRTC mouse move, scroll, left/right click, and keyboard input.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import ctypes
from ctypes import wintypes
import hashlib
import hmac
import json
import os
import platform
import secrets
import struct
import sys
from urllib.parse import urlparse

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
DEFAULT_PORT = 47890

ALLOWED_HOSTNAMES = {"dropnote.tech", "www.dropnote.tech", "localhost", "127.0.0.1", "::1"}

# =========================================================
# Windows High-DPI SendInput Driver
# =========================================================

IS_WINDOWS = platform.system() == "Windows"

if IS_WINDOWS:
    user32 = ctypes.windll.user32
    try:
        # Per-Monitor DPI awareness v2 (-4) for accurate multi-scale coordinate mapping
        user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    except Exception:
        try:
            user32.SetProcessDPIAware()
        except Exception:
            pass

    INPUT_MOUSE = 0
    INPUT_KEYBOARD = 1

    MOUSEEVENTF_MOVE = 0x0001
    MOUSEEVENTF_LEFTDOWN = 0x0002
    MOUSEEVENTF_LEFTUP = 0x0004
    MOUSEEVENTF_RIGHTDOWN = 0x0008
    MOUSEEVENTF_RIGHTUP = 0x0010
    MOUSEEVENTF_MIDDLEDOWN = 0x0020
    MOUSEEVENTF_MIDDLEUP = 0x0040
    MOUSEEVENTF_WHEEL = 0x0800
    MOUSEEVENTF_HWHEEL = 0x01000
    MOUSEEVENTF_VIRTUALDESK = 0x4000
    MOUSEEVENTF_ABSOLUTE = 0x8000

    KEYEVENTF_EXTENDEDKEY = 0x0001
    KEYEVENTF_KEYUP = 0x0002
    KEYEVENTF_UNICODE = 0x0004

    SM_XVIRTUALSCREEN = 76
    SM_YVIRTUALSCREEN = 77
    SM_CXVIRTUALSCREEN = 78
    SM_CYVIRTUALSCREEN = 79
    SM_CXSCREEN = 0
    SM_CYSCREEN = 1

    class MOUSEINPUT(ctypes.Structure):
        _fields_ = [
            ("dx", wintypes.LONG),
            ("dy", wintypes.LONG),
            ("mouseData", wintypes.DWORD),
            ("dwFlags", wintypes.DWORD),
            ("time", wintypes.DWORD),
            ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
        ]

    class KEYBDINPUT(ctypes.Structure):
        _fields_ = [
            ("wVk", wintypes.WORD),
            ("wScan", wintypes.WORD),
            ("dwFlags", wintypes.DWORD),
            ("time", wintypes.DWORD),
            ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
        ]

    class HARDWAREINPUT(ctypes.Structure):
        _fields_ = [
            ("uMsg", wintypes.DWORD),
            ("wParamL", wintypes.WORD),
            ("wParamH", wintypes.WORD),
        ]

    class _INPUT_UNION(ctypes.Union):
        _fields_ = [
            ("mi", MOUSEINPUT),
            ("ki", KEYBDINPUT),
            ("hi", HARDWAREINPUT),
        ]

    class INPUT(ctypes.Structure):
        _fields_ = [
            ("type", wintypes.DWORD),
            ("union", _INPUT_UNION),
        ]

    VK_MAP = {
        "backspace": 0x08,
        "tab": 0x09,
        "enter": 0x0D,
        "return": 0x0D,
        "shift": 0x10,
        "ctrl": 0x11,
        "control": 0x11,
        "alt": 0x12,
        "pause": 0x13,
        "capslock": 0x14,
        "escape": 0x1B,
        "esc": 0x1B,
        "space": 0x20,
        " ": 0x20,
        "pageup": 0x21,
        "pagedown": 0x22,
        "end": 0x23,
        "home": 0x24,
        "arrowleft": 0x25,
        "left": 0x25,
        "arrowup": 0x26,
        "up": 0x26,
        "arrowright": 0x27,
        "right": 0x27,
        "arrowdown": 0x28,
        "down": 0x28,
        "insert": 0x2D,
        "delete": 0x2E,
        "meta": 0x5B,
        "win": 0x5B,
        "f1": 0x70,
        "f2": 0x71,
        "f3": 0x72,
        "f4": 0x73,
        "f5": 0x74,
        "f6": 0x75,
        "f7": 0x76,
        "f8": 0x77,
        "f9": 0x78,
        "f10": 0x79,
        "f11": 0x7A,
        "f12": 0x7B,
    }

    EXTENDED_VKS = {0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E, 0x5B}

    def _send_inputs(items: list[INPUT]) -> None:
        if not items:
            return
        arr = (INPUT * len(items))(*items)
        user32.SendInput(len(items), arr, ctypes.sizeof(INPUT))

    def _make_mouse(dx: int = 0, dy: int = 0, mouse_data: int = 0, flags: int = 0) -> INPUT:
        extra = ctypes.c_ulong(0)
        inp = INPUT(type=INPUT_MOUSE)
        inp.union.mi = MOUSEINPUT(
            dx=int(dx),
            dy=int(dy),
            mouseData=ctypes.c_uint32(int(mouse_data)).value,
            dwFlags=int(flags),
            time=0,
            dwExtraInfo=ctypes.pointer(extra),
        )
        return inp

    def _make_key(vk: int = 0, scan: int = 0, flags: int = 0) -> INPUT:
        extra = ctypes.c_ulong(0)
        inp = INPUT(type=INPUT_KEYBOARD)
        inp.union.ki = KEYBDINPUT(
            wVk=int(vk),
            wScan=int(scan),
            dwFlags=int(flags),
            time=0,
            dwExtraInfo=ctypes.pointer(extra),
        )
        return inp


class DesktopInputDriver:
    """Translates JSON input messages into OS mouse/scroll/keyboard events."""

    def __init__(self, dry_run: bool = False):
        self.dry_run = dry_run or not IS_WINDOWS

    def apply(self, payload: dict) -> bool:
        kind = payload.get("type")
        if not kind:
            return False
        if self.dry_run:
            return True

        if kind == "mouse_rel":
            dx = int(round(float(payload.get("dx", 0))))
            dy = int(round(float(payload.get("dy", 0))))
            if dx != 0 or dy != 0:
                _send_inputs([_make_mouse(dx=dx, dy=dy, flags=MOUSEEVENTF_MOVE)])
            return True

        if kind == "mouse_abs":
            nx = max(0.0, min(1.0, float(payload.get("nx", 0.5))))
            ny = max(0.0, min(1.0, float(payload.get("ny", 0.5))))
            # Map normalized coordinates across primary screen resolution
            w = max(1, user32.GetSystemMetrics(SM_CXSCREEN))
            h = max(1, user32.GetSystemMetrics(SM_CYSCREEN))
            vx = user32.GetSystemMetrics(SM_XVIRTUALSCREEN)
            vy = user32.GetSystemMetrics(SM_YVIRTUALSCREEN)
            vw = max(1, user32.GetSystemMetrics(SM_CXVIRTUALSCREEN))
            vh = max(1, user32.GetSystemMetrics(SM_CYVIRTUALSCREEN))
            px = int(round(nx * w))
            py = int(round(ny * h))
            abs_x = int(round(((px - vx) * 65535) / max(1, vw - 1)))
            abs_y = int(round(((py - vy) * 65535) / max(1, vh - 1)))
            _send_inputs([
                _make_mouse(
                    dx=max(0, min(65535, abs_x)),
                    dy=max(0, min(65535, abs_y)),
                    flags=MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK,
                )
            ])
            return True

        if kind == "mouse_btn":
            button = payload.get("button", "left")
            action = payload.get("action", "click")
            down_flag, up_flag = {
                "left": (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
                "right": (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
                "middle": (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
            }.get(button, (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP))

            if action == "down":
                _send_inputs([_make_mouse(flags=down_flag)])
            elif action == "up":
                _send_inputs([_make_mouse(flags=up_flag)])
            elif action == "dblclick":
                _send_inputs([
                    _make_mouse(flags=down_flag),
                    _make_mouse(flags=up_flag),
                    _make_mouse(flags=down_flag),
                    _make_mouse(flags=up_flag),
                ])
            else:
                _send_inputs([_make_mouse(flags=down_flag), _make_mouse(flags=up_flag)])
            return True

        if kind == "wheel":
            dx = int(round(float(payload.get("dx", 0))))
            dy = int(round(float(payload.get("dy", 0))))
            items = []
            if dy != 0:
                items.append(_make_mouse(mouse_data=dy, flags=MOUSEEVENTF_WHEEL))
            if dx != 0:
                items.append(_make_mouse(mouse_data=dx, flags=MOUSEEVENTF_HWHEEL))
            _send_inputs(items)
            return True

        if kind == "text":
            text = str(payload.get("text") or "")[:256]
            items = []
            for ch in text:
                code = ord(ch)
                if code == 10:  # '\n'
                    vk = VK_MAP["enter"]
                    items.append(_make_key(vk=vk))
                    items.append(_make_key(vk=vk, flags=KEYEVENTF_KEYUP))
                else:
                    items.append(_make_key(scan=code, flags=KEYEVENTF_UNICODE))
                    items.append(_make_key(scan=code, flags=KEYEVENTF_UNICODE | KEYEVENTF_KEYUP))
            _send_inputs(items)
            return True

        if kind == "key":
            raw_key = str(payload.get("key") or "").strip()
            if not raw_key:
                return False
            lower = raw_key.lower()
            mods = []
            if payload.get("ctrl"):
                mods.append(VK_MAP["ctrl"])
            if payload.get("alt"):
                mods.append(VK_MAP["alt"])
            if payload.get("shift"):
                mods.append(VK_MAP["shift"])
            if payload.get("meta"):
                mods.append(VK_MAP["meta"])

            vk = VK_MAP.get(lower)
            if vk is None and len(raw_key) == 1:
                ch = raw_key.upper()
                if ("A" <= ch <= "Z") or ("0" <= ch <= "9"):
                    vk = ord(ch)

            if vk is None:
                if len(raw_key) == 1 and not mods:
                    return self.apply({"type": "text", "text": raw_key})
                return False

            items = []
            for m in mods:
                ext = KEYEVENTF_EXTENDEDKEY if m in EXTENDED_VKS else 0
                items.append(_make_key(vk=m, flags=ext))

            key_ext = KEYEVENTF_EXTENDEDKEY if vk in EXTENDED_VKS else 0
            items.append(_make_key(vk=vk, flags=key_ext))
            items.append(_make_key(vk=vk, flags=key_ext | KEYEVENTF_KEYUP))

            for m in reversed(mods):
                ext = KEYEVENTF_EXTENDEDKEY if m in EXTENDED_VKS else 0
                items.append(_make_key(vk=m, flags=ext | KEYEVENTF_KEYUP))

            _send_inputs(items)
            return True

        return False


# =========================================================
# Minimal RFC 6455 WebSocket Server (Stdlib asyncio only)
# =========================================================

def _origin_allowed(origin: str | None, extra_origins: set[str]) -> bool:
    if not origin:
        return True
    try:
        parsed = urlparse(origin)
        host = (parsed.hostname or "").lower()
    except Exception:
        return False
    return host in ALLOWED_HOSTNAMES or host in extra_origins


def encode_ws_frame(payload: bytes, opcode: int = 0x1) -> bytes:
    length = len(payload)
    header = bytearray([0x80 | (opcode & 0x0F)])
    if length < 126:
        header.append(length)
    elif length < 65536:
        header.append(126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", length))
    return bytes(header) + payload


async def read_ws_frame(reader: asyncio.StreamReader) -> tuple[int, bytes] | None:
    try:
        first_two = await reader.readexactly(2)
    except (asyncio.IncompleteReadError, ConnectionResetError):
        return None

    b1, b2 = first_two[0], first_two[1]
    opcode = b1 & 0x0F
    masked = bool(b2 & 0x80)
    length = b2 & 0x7F

    if length == 126:
        length = struct.unpack("!H", await reader.readexactly(2))[0]
    elif length == 127:
        length = struct.unpack("!Q", await reader.readexactly(8))[0]

    if length > 1024 * 1024:
        return None

    mask_key = await reader.readexactly(4) if masked else b""
    data = await reader.readexactly(length) if length else b""
    if masked and data:
        data = bytes(b ^ mask_key[i & 3] for i, b in enumerate(data))
    return opcode, data


class BridgeServer:
    def __init__(self, pin: str, driver: DesktopInputDriver, extra_origins: set[str] | None = None):
        self.pin = pin
        self.driver = driver
        self.extra_origins = {o.lower() for o in (extra_origins or set())}

    async def handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            raw_head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=5.0)
        except Exception:
            writer.close()
            return

        lines = raw_head.decode("utf-8", errors="ignore").split("\r\n")
        headers: dict[str, str] = {}
        for line in lines[1:]:
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()

        origin = headers.get("origin")
        if not _origin_allowed(origin, self.extra_origins):
            writer.write(b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n")
            await writer.drain()
            writer.close()
            return

        ws_key = headers.get("sec-websocket-key")
        if not ws_key:
            # Friendly JSON status response for plain HTTP probes
            body = json.dumps({"ok": True, "service": "dropnote-remote-bridge", "platform": platform.system()}).encode()
            writer.write(
                b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n"
                + f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n".encode()
                + body
            )
            await writer.drain()
            writer.close()
            return

        accept = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode("utf-8")).digest()).decode("ascii")
        handshake = (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
        )
        writer.write(handshake.encode("ascii"))
        await writer.drain()

        authenticated = False
        try:
            await self._send_json(writer, {
                "type": "bridge_hello",
                "platform": platform.system(),
                "requires_pin": True,
            })

            while True:
                frame = await read_ws_frame(reader)
                if frame is None:
                    break
                opcode, data = frame
                if opcode == 0x8:  # Close
                    break
                if opcode == 0x9:  # Ping
                    writer.write(encode_ws_frame(data, opcode=0xA))
                    await writer.drain()
                    continue
                if opcode != 0x1:
                    continue

                try:
                    msg = json.loads(data.decode("utf-8"))
                except Exception:
                    continue

                msg_type = msg.get("type")
                if msg_type == "ping":
                    await self._send_json(writer, {"type": "pong", "ts": msg.get("ts")})
                    continue

                if msg_type == "auth":
                    candidate = str(msg.get("pin") or "").strip().upper()
                    if hmac.compare_digest(candidate, self.pin):
                        authenticated = True
                        await self._send_json(writer, {
                            "type": "auth_ok",
                            "platform": platform.system(),
                        })
                    else:
                        authenticated = False
                        await self._send_json(writer, {
                            "type": "auth_error",
                            "error": "Invalid Local Bridge PIN.",
                        })
                    continue

                if not authenticated:
                    await self._send_json(writer, {
                        "type": "auth_error",
                        "error": "Authorize with the Local Bridge PIN first.",
                    })
                    continue

                self.driver.apply(msg)
        except Exception:
            pass
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass

    @staticmethod
    async def _send_json(writer: asyncio.StreamWriter, obj: dict) -> None:
        writer.write(encode_ws_frame(json.dumps(obj).encode("utf-8"), opcode=0x1))
        await writer.drain()


def generate_pin(length: int = 6) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(length))


async def run_server(host: str, port: int, pin: str, extra_origins: set[str], dry_run: bool = False) -> None:
    driver = DesktopInputDriver(dry_run=dry_run)
    bridge = BridgeServer(pin=pin, driver=driver, extra_origins=extra_origins)
    server = await asyncio.start_server(bridge.handle_client, host, port)

    print("=" * 56)
    print("  DropNote Remote Control Local Bridge Active")
    print(f"  Listening : ws://{host}:{port}")
    print(f"  OS Driver : {platform.system()} ({'dry-run' if driver.dry_run else 'SendInput High-DPI'})")
    print(f"  Local PIN : {pin}")
    print("=" * 56)
    print("Keep this window open while controlling your PC from mobile.")
    print("Press Ctrl+C anytime to stop remote input immediately.\n")

    async with server:
        await server.serve_forever()


def main() -> None:
    parser = argparse.ArgumentParser(description="DropNote Remote Desktop Local OS Input Bridge")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--pin", type=str, default="", help="Optional fixed 6-char local PIN")
    parser.add_argument("--allow-origin", action="append", default=[], help="Extra allowed browser hostnames")
    parser.add_argument("--dry-run", action="store_true", help="Validate packets without injecting OS events")
    args = parser.parse_args()

    pin = (args.pin or generate_pin()).strip().upper()
    if platform.system() != "Windows" and not args.dry_run:
        print("[Warning] OS input injection currently targets Windows SendInput; running in dry-run mode.")

    try:
        asyncio.run(run_server("127.0.0.1", args.port, pin, set(args.allow_origin), dry_run=args.dry_run))
    except KeyboardInterrupt:
        print("\nDropNote Remote Bridge stopped.")


if __name__ == "__main__":
    main()
