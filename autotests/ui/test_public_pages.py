import re
import time

from playwright.sync_api import Error, expect


PROGRAM_TITLES = [
    "Что такое тестирование",
    "Как работает IT-команда",
    "Тест-кейсы и чек-листы",
    "Баги и баг-репорты",
    "Виды и уровни тестирования",
    "Техники тест-дизайна",
    "Клиент-серверная архитектура",
    "DevTools для тестировщика",
    "API и HTTP",
    "Postman",
    "SQL и базы данных",
    "Методологии разработки",
    "Твой первый день QA",
    "Итоговый тест",
]


def test_homepage_has_course_program_and_vk_contact(page, browser_supabase_config):
    response = page.goto(f"/?qa_regression={time.time_ns()}", wait_until="domcontentloaded")

    assert response and response.status == 200
    expect(page).to_have_title(re.compile("QA Start"))
    expect(page.get_by_role("heading", name="Твой путь в тестирование начинается здесь", level=1)).to_be_visible()
    expect(page.get_by_role("link", name="Войти", exact=True)).to_be_visible()
    registration_link = page.locator('a[href="#registration-form"]')
    expect(registration_link).to_be_visible()
    expect(registration_link).to_have_text("Попробовать бесплатно")
    vk_link = page.get_by_role("link", name="Написать в VK", exact=True)
    expect(vk_link).to_be_visible()
    assert vk_link.get_attribute("href") == "https://vk.ru/qa_school"

    actual_titles = page.locator("#program h3").all_text_contents()
    assert actual_titles == PROGRAM_TITLES


def test_homepage_has_current_search_metadata(page):
    response = page.goto(f"/?qa_regression={time.time_ns()}", wait_until="domcontentloaded")

    assert response and response.status == 200
    expect(page).to_have_title(re.compile("Тест-драйв профессии тестировщика за 14 дней"))
    expect(page.locator('meta[name="description"]')).to_have_attribute(
        "content", re.compile("Попробуй профессию тестировщика за 14 дней")
    )
    expect(page.locator('meta[name="robots"]')).to_have_attribute("content", "index,follow")
    expect(page.locator('link[rel="canonical"]')).to_have_attribute("href", "https://startqa.ru/")


def test_legal_pages_link_home_and_contacts_offer_working_channels(page):
    for path in ("/privacy", "/offer"):
        response = page.goto(path, wait_until="domcontentloaded")
        assert response and response.status == 200
        home_link = page.get_by_role("link", name="На главную")
        expect(home_link).to_be_visible()
        home_top = home_link.evaluate("element => element.getBoundingClientRect().top")
        heading_top = page.get_by_role("heading", level=1).evaluate(
            "element => element.getBoundingClientRect().top"
        )
        assert home_top < heading_top

    page.get_by_role("link", name="На главную").click()
    page.get_by_role("link", name="Контакты", exact=True).click()
    expect(page).to_have_url(re.compile(r"/contacts$"))
    expect(page.get_by_role("heading", name="Контакты")).to_be_visible()
    expect(page.locator('a[href="mailto:qastart.school@yandex.ru"]')).to_have_count(2)
    vk_link = page.get_by_role("link", name="Написать во ВКонтакте")
    expect(vk_link).to_have_count(1)
    expect(vk_link).to_have_attribute("href", "https://vk.ru/qa_school")
    expect(page.get_by_role("link", name="Написать на почту")).to_have_attribute(
        "href", "mailto:qastart.school@yandex.ru"
    )
    expect(page.get_by_role("heading", name="Реквизиты исполнителя")).to_be_visible()
    expect(page.get_by_role("link", name="Публичная оферта")).to_have_attribute("href", "/offer")
    expect(page.get_by_role("link", name="Политика конфиденциальности")).to_have_attribute(
        "href", "/privacy"
    )


def test_contacts_cards_stack_on_mobile_and_email_can_be_copied(page):
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.set_viewport_size({"width": 390, "height": 844})
    response = page.goto("/contacts", wait_until="load")
    assert response and response.status == 200

    support = page.get_by_role("heading", name="Поддержка")
    official = page.get_by_role("heading", name="Официальные обращения")
    assert support.bounding_box()["y"] < official.bounding_box()["y"]
    page.get_by_role("button", name="Скопировать адрес почты").click()
    expect(page.get_by_role("status")).to_have_text("Скопировано")


def test_contacts_requisites_are_vertical_and_email_action_fills_card(page):
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto("/contacts", wait_until="load")

    details = page.locator('section[aria-labelledby="requisites-title"] dd')
    assert details.count() == 3
    positions = [details.nth(index).bounding_box()["y"] for index in range(3)]
    assert positions == sorted(positions) and len(set(positions)) == 3

    card = page.locator('section[aria-labelledby="official-title"]')
    action = card.get_by_role("link", name="Написать на почту")
    assert action.bounding_box()["width"] > card.bounding_box()["width"] - 80


def test_privacy_page_has_responsive_toc_without_print_action(page):
    page.set_viewport_size({"width": 390, "height": 844})
    response = page.goto("/privacy", wait_until="domcontentloaded")

    assert response and response.status == 200
    expect(page.get_by_role("heading", name="Политика конфиденциальности")).to_be_visible()
    expect(page.get_by_role("button", name="Печать")).to_have_count(0)
    expect(page.get_by_role("link", name="На главную")).to_be_visible()

    toc = page.get_by_role("navigation", name="Содержание политики")
    expect(toc.get_by_role("link")).to_have_count(10)
    expect(page.get_by_role("heading", name=re.compile(r"10\. Безопасность и обновление политики"))).to_be_attached()
    toc.get_by_role("link", name=re.compile("Оплата обучения")).click()
    expect(toc.get_by_role("link", name=re.compile("Оплата обучения"))).to_have_attribute(
        "aria-current", "location"
    )


def test_offer_uses_document_navigation_and_keeps_current_terms(page):
    response = page.goto("/offer", wait_until="load")
    assert response and response.status == 200

    toc = page.get_by_role("navigation", name="Содержание оферты")
    expect(toc.get_by_role("link")).to_have_count(9)
    expect(page.get_by_role("button", name="Печать")).to_have_count(0)
    expect(page.get_by_text("Стоимость курса составляет 5 000", exact=False)).to_be_visible()
    expect(page.get_by_text("Доступ к материалам курса предоставляется на 1 год", exact=False)).to_be_visible()
    toc.get_by_role("link", name=re.compile("Отказ от услуги и возврат")).click()
    expect(toc.get_by_role("link", name=re.compile("Отказ от услуги и возврат"))).to_have_attribute(
        "aria-current", "location"
    )


def test_offer_draft_is_separate_from_current_and_archived_terms(page):
    response = page.goto("/offer-preview", wait_until="load")
    assert response and response.status == 200
    expect(page.locator('meta[name="robots"]')).to_have_attribute("content", "noindex,nofollow")
    expect(page.get_by_role("heading", name="Публичная оферта — проект")).to_be_visible()
    expect(page.get_by_role("navigation", name="Содержание оферты").get_by_role("link")).to_have_count(10)
    expect(page.get_by_role("note")).to_contain_text("не применяется к оплатам")

    response = page.goto("/offer-archive", wait_until="load")
    assert response and response.status == 200
    expect(page.locator('meta[name="robots"]')).to_have_attribute("content", "noindex,nofollow")
    expect(page.get_by_role("navigation", name="Содержание оферты").get_by_role("link")).to_have_count(9)
    expect(page.get_by_text("Стоимость курса составляет 5 000", exact=False)).to_be_visible()


def test_landing_describes_individual_intensive(page):
    page.goto("/", wait_until="load")
    expect(page.get_by_text("Индивидуальный интенсив QA Start")).to_be_visible()
    first_feature = page.locator("#how article").first
    expect(first_feature.get_by_role("heading", name="Индивидуальный курс")).to_be_visible()
    expect(first_feature).to_contain_text(
        "Начинай обучение в удобное время, без ожидания набора группы."
    )


def test_homepage_is_usable_on_mobile(page, browser_supabase_config):
    page.set_viewport_size({"width": 390, "height": 844})
    for attempt in range(2):
        try:
            page.goto(f"/?qa_regression={time.time_ns()}", wait_until="domcontentloaded")
            break
        except Error:
            if attempt == 1:
                raise

    cta = page.get_by_role("link", name="Войти", exact=True)
    expect(cta).to_be_visible()
    box = cta.bounding_box()
    assert box and box["width"] >= 104


def test_homepage_has_no_horizontal_overflow_or_broken_images(page, browser_supabase_config):
    page.set_viewport_size({"width": 390, "height": 844})
    response = page.goto(f"/?qa_regression={time.time_ns()}", wait_until="domcontentloaded")

    assert response and response.status == 200
    result = page.evaluate(
        """async () => {
          const images = [...document.images];
          images.forEach((image) => { image.loading = "eager"; });
          const loaded = await Promise.all(images.map(async (image) => {
            try {
              await image.decode();
              return image.naturalWidth > 0;
            } catch {
              return false;
            }
          }));
          return {
            viewportWidth: window.innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            brokenImageCount: loaded.filter((ok) => !ok).length,
          };
        }"""
    )

    assert result["documentWidth"] <= result["viewportWidth"]
    assert result["brokenImageCount"] == 0


def test_student_login_has_a_separate_registration_route_and_no_email_field(
    page, browser_supabase_config
):
    page.goto("/auth", wait_until="domcontentloaded")
    page.locator('[data-testid="student-login-ready"][data-hydrated="true"]').wait_for()

    expect(page.get_by_role("heading", name="Добро пожаловать в QA Start")).to_be_visible()
    expect(page.locator("#login")).to_be_visible()
    expect(page.locator("#password")).to_be_visible()
    expect(page.get_by_role("link", name="Создать аккаунт", exact=True)).to_have_attribute(
        "href", "/register"
    )
    assert page.locator('input[type="email"]').count() == 0


def test_student_login_password_visibility_toggle(page, browser_supabase_config):
    page.goto("/auth", wait_until="domcontentloaded")
    page.locator('[data-testid="student-login-ready"][data-hydrated="true"]').wait_for()
    password = page.locator("#password")
    password.fill("ExamplePassword1")

    expect(password).to_have_attribute("type", "password")
    page.get_by_role("button", name="Показать пароль").click()
    expect(password).to_have_attribute("type", "text")
