from __future__ import annotations

import pytest


@pytest.mark.parametrize("viewport", [(1440, 900), (390, 844)])
def test_guest_mentor_chat_opens_with_optional_contact_fields_and_fits_viewport(
    page, viewport
):
    width, height = viewport
    page.set_viewport_size({"width": width, "height": height})
    page.goto("/")
    page.get_by_role("button", name="Открыть чат с наставником").click()

    chat = page.get_by_role("region", name="Чат с наставником")
    assert chat.is_visible()
    assert page.get_by_role("heading", name="Наставник QA Start").is_visible()
    assert page.get_by_role("textbox", name="Имя для чата").is_visible()
    assert page.get_by_role("textbox", name="Email для уведомлений").is_visible()
    assert page.get_by_role("textbox", name="Сообщение наставнику").is_visible()
    assert not chat.get_by_text("Онлайн", exact=True).count()

    bounds = chat.bounding_box()
    assert bounds is not None
    assert bounds["x"] >= 0
    assert bounds["y"] >= 0
    assert bounds["x"] + bounds["width"] <= width
    assert bounds["y"] + bounds["height"] <= height
