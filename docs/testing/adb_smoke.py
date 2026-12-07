"""
Smoke tests for the VertoWork app driven through adb (no backend needed).

The same checks as .maestro/smoke/*.yaml, for devices where Maestro can't run
(BlueStacks drops its adb connection when Maestro installs its driver).

Usage:  python docs/testing/adb_smoke.py 127.0.0.1:5556
Needs:  adb on PATH, the debug app installed, Metro running (adb reverse 8081).
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

DEVICE = sys.argv[1] if len(sys.argv) > 1 else "127.0.0.1:5555"
APP = "com.hirehubmobile"


def adb(*args, check=True):
    r = subprocess.run(["adb", "-s", DEVICE, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if check and r.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)}: {r.stderr.strip()}")
    return r.stdout


def nodes():
    # Printed to stdout: on BlueStacks a dump to /sdcard never appears.
    xml = adb("exec-out", "uiautomator", "dump", "/dev/tty")
    start, end = xml.find("<?xml"), xml.rfind("</hierarchy>")
    if start < 0 or end < 0:
        return []  # the screen is still loading: try again
    return list(ET.fromstring(xml[start:end + len("</hierarchy>")]).iter("node"))


def find(pattern, timeout=20):
    rx = re.compile(pattern, re.S)
    end = time.time() + timeout
    while time.time() < end:
        for n in nodes():
            label = n.get("text") or n.get("content-desc") or ""
            if label and rx.fullmatch(label.strip()):
                return n
        time.sleep(1)
    return None


def center(n):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
    return (x1 + x2) // 2, (y1 + y2) // 2


def tap(pattern, timeout=20):
    n = find(pattern, timeout)
    if n is None:
        raise AssertionError(f"not found to tap: {pattern}")
    adb("shell", "input", "tap", *map(str, center(n)))
    time.sleep(1.2)


def type_into(placeholder, value):
    tap(placeholder)
    adb("shell", "input", "text", value.replace(" ", "%s"))
    adb("shell", "input", "keyevent", "111")  # hide keyboard (ESC)
    time.sleep(0.6)


def see(pattern, timeout=15):
    if find(pattern, timeout) is None:
        raise AssertionError(f"expected on screen: {pattern}")


def back():
    adb("shell", "input", "keyevent", "4")
    time.sleep(1.2)


def fresh_launch():
    adb("shell", "pm", "clear", APP)
    adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")
    see("Where Talent Meets.*", timeout=120)


def t_welcome_navigation():
    """AUTH: welcome buttons, links between auth screens, back."""
    fresh_launch()
    see("Get Started Free")
    see("Sign In to Account")
    tap("Get Started Free")
    see("Join VertoWork")
    back()
    see("Sign In to Account")
    tap("Sign In to Account")
    see("Welcome Back")
    tap("Create one")
    see("Join VertoWork")
    tap("Sign In")
    see("Welcome Back")
    tap("Forgot Password\\?")
    see("Send Reset Link.*")
    back()
    see("Welcome Back")


def t_sign_in_validation():
    """AUTH: sign-in empty and invalid fields."""
    fresh_launch()
    tap("Sign In to Account")
    tap("Sign In.*→?")
    see("Email is required")
    see("Password is required")
    type_into("you@example.com", "not-an-email")
    type_into("Enter your password", "123")
    tap("Sign In.*→?")
    see("Enter a valid email")
    see("Minimum 6 characters")


def t_sign_up_validation():
    """AUTH: sign-up field errors, password mismatch, role tabs."""
    fresh_launch()
    tap("Get Started Free")
    see(".*Freelancer")
    see(".*Client")  # Known issue: the selected Client tab shows no label.
    tap("Create Account.*→")
    see("Full name must be at least 2 characters")
    see("Enter a valid email address")
    see("Password must be at least 6 characters")
    type_into("Your full name", "Test User")
    type_into("you@example.com", "test.user@example.com")
    type_into("Min 6 characters", "secret123")
    type_into("Re-enter your password", "secret999")
    tap("Create Account.*→")
    see("Passwords do not match")


def t_forgot_password_validation():
    """AUTH: forgot-password field errors."""
    fresh_launch()
    tap("Sign In to Account")
    tap("Forgot Password\\?")
    tap("Send Reset Link.*")
    see("Email is required")
    type_into("you@example.com", "bad-email")
    tap("Send Reset Link.*")
    see("Please enter a valid email address")


TESTS = [t_welcome_navigation, t_sign_in_validation, t_sign_up_validation, t_forgot_password_validation]

if __name__ == "__main__":
    failed = 0
    for t in TESTS:
        start = time.time()
        try:
            t()
            print(f"PASS  {t.__name__}  ({time.time() - start:.0f}s)")
        except Exception as e:  # report and continue with the next test
            failed += 1
            adb("exec-out", "screencap", "-p", check=False)
            print(f"FAIL  {t.__name__}: {e}")
    print(f"\n{len(TESTS) - failed}/{len(TESTS)} passed")
    sys.exit(1 if failed else 0)
