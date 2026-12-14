from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def test_auth_page_matches_full_course_payment_benefits_in_order():
    auth = (ROOT / "src/components/auth-page-layout.tsx").read_text(encoding="utf-8")
    payment = (ROOT / "src/components/course-purchase-dialog.tsx").read_text(encoding="utf-8")
    benefits = [
        "Индивидуальное обучение — без ожидания набора группы",
        "14 интерактивных уроков с практическими заданиями",
        "2 индивидуальные консультации с QA-инженером по часу каждая",
        "9 домашних заданий с персональной проверкой",
        "Поддержка наставника и ИИ-помощника Арчи",
        "Сертификат после успешного завершения курса",
    ]

    assert [auth.index(benefit) for benefit in benefits] == sorted(
        auth.index(benefit) for benefit in benefits
    )
    for benefit in benefits:
        assert benefit in payment
