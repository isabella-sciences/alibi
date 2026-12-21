"""Browser checks for the assembled site. Run after build.py with Chrome installed."""

import json
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

DIST = Path(__file__).resolve().parent / "dist"


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check_commands(page):
    expect(page.locator("#install-pip")).to_be_checked()
    expect(page.locator("#pip-command")).to_be_visible()
    for label in page.locator("fieldset label").all():
        label.click()
        panel = label.locator("xpath=..").locator(".install-panel:visible")
        expect(panel).to_have_count(1)
        command = panel.locator("code").first.text_content()
        panel.get_by_role("button").click()
        expect(panel.get_by_role("button")).to_have_text("Copied")
        assert page.evaluate("navigator.clipboard.readText()") == command
    page.locator("#install-pip").focus()
    page.keyboard.press("ArrowRight")
    expect(page.locator("#install-uvx")).to_be_checked()
    with page.expect_download() as download:
        page.locator("a[download]").click()
    pack = DIST / "assets/alibi-examples.zip"
    assert download.value.path().read_bytes() == pack.read_bytes()


def check_delays(page):
    html = (DIST / "replay/index.html").read_text(encoding="utf-8")
    payload = html.split('<script type="application/json" id="data">')[1].split("</script>")[0]
    panda = next(c for c in json.loads(payload)["cases"] if c["run"]["rig"] == "panda")
    trials = {r["label"]: r for r in panda["run"]["branches"] if r["family"] == "J1 delay"}
    slider = page.get_by_role("slider")
    expect(slider).to_be_visible()
    slider.press("Home")
    positions = set()
    for ms in range(40, 641, 40):
        label = f"{ms} ms"
        row = trials[label]
        expect(page.locator("#delay-ms")).to_have_text(label)
        expect(page.locator("#fit")).to_have_text(f"{row['fit']:.2f}")
        expect(page.locator("#tail")).to_have_text(f"{row['test']:.2f}")
        verdict = "Compatible" if row["passed"] else "Rejected"
        expect(page.locator("#verdict")).to_have_text(verdict)
        positions.add(page.locator(".pose-frame").evaluate("el => el.style.backgroundPosition"))
        slider.press("ArrowRight")
    assert len(positions) == len(trials)
    page.get_by_role("button", name="Show best fit").click()
    expect(slider).to_have_value("240")
    page.get_by_role("button", name="Reset delay").click()
    expect(slider).to_have_value("480")


def check_help(page):
    for name, url in (("Claude", "https://claude.ai/new"), ("ChatGPT", "https://chatgpt.com/")):
        page.locator(f'[data-assistant="{name}"]').click()
        dialog = page.get_by_role("dialog", name=f"Ask {name}")
        expect(dialog).to_be_visible()
        assert dialog.evaluate("el => el.scrollWidth === el.clientWidth")
        expect(dialog.get_by_role("link")).to_have_attribute("href", url)
        dialog.get_by_role("button", name="Copy prompt").click()
        expect(dialog.locator("[data-copy]")).to_have_text("Copied")
        assert (
            page.evaluate("navigator.clipboard.readText()")
            == dialog.locator("#question").text_content()
        )
        page.keyboard.press("Escape")
    for detail in page.locator("#faq details").all():
        detail.locator("summary").click()
        expect(detail.locator("p")).to_be_visible()
        detail.locator("summary").click()
        expect(detail.locator("p")).not_to_be_visible()


def check_media(page):
    for name, url in (
        ("Go2", "replay/#case=9"),
        ("Foxglove", "#foxglove"),
        ("Panda", "replay/#case=1"),
    ):
        button = page.get_by_role("button", name=name, exact=True)
        button.click()
        expect(button).to_have_attribute("aria-pressed", "true")
        expect(page.locator("#preview-open")).to_have_attribute("href", url)
        expect(page.locator("#preview-link")).to_have_attribute("href", url)
        page.locator("#preview-image").evaluate("img => img.decode()")
    for link in page.locator("[data-film]").all():
        link.click()
        dialog = page.get_by_role("dialog", name=link.get_attribute("data-film"))
        expect(dialog).to_be_visible()
        page.wait_for_function('document.querySelector("video").readyState >= 2')
        assert dialog.locator("video").evaluate("video => video.duration > 8")
        page.keyboard.press("Escape")
        expect(dialog).not_to_be_visible()


def main():
    # Serve one level above dist to catch links that accidentally assume a domain root.
    handler = partial(Handler, directory=str(DIST.parent))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}/dist/"
        browser = pw.chromium.launch(channel="chrome")
        try:
            page = browser.new_page(permissions=["clipboard-read", "clipboard-write"])
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
            page.goto(base)
            page.evaluate("document.fonts.ready")
            page.evaluate("Promise.all([...document.images].map(img => img.decode()))")
            check_delays(page)
            check_commands(page)
            check_media(page)
            page.set_viewport_size({"width": 320, "height": 844})
            check_help(page)
            for width in (320, 375, 390, 550, 720, 768, 1024, 1440):
                page.set_viewport_size({"width": width, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), width
                expect(page.locator("header .primary")).to_be_visible()
                assert page.locator("body").bounding_box()["x"] >= 8
                expect(page.locator("[data-assistant] img")).to_have_count(2)
            assert not errors, errors
            print("Checked commands, archive, 16 delays, screenshots, films and responsive layout.")
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
