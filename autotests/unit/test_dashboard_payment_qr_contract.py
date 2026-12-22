from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def test_paid_student_can_reopen_payment_details_without_a_repeat_payment_action():
    dashboard = (ROOT / "src/routes/dashboard.tsx").read_text(encoding="utf-8")
    dialog = (ROOT / "src/components/course-payment-dialog.tsx").read_text(encoding="utf-8")

    assert 'src="/images/payment-sbp-qr.png"' in dialog
    assert "Оплата QA Start, {studentName}" in dialog
    assert "{!pending && !confirmed && (" in dialog
    assert "Вернуться на главный экран" in dialog
    assert "Реквизиты и статус оплаты" in dashboard
    assert "<CoursePaymentDialog" in dashboard
    assert (ROOT / "public/images/payment-sbp-qr.png").is_file()


def test_admin_commerce_uses_existing_qr_without_recipient_setup_prompt_or_fields():
    source = (ROOT / "src/routes/admin.commerce.tsx").read_text(encoding="utf-8")

    assert 'src="/images/payment-sbp-qr.png"' in source
    assert "Настройки курса" in source
    assert "Оплата по СБП" in source
    assert "<Tabs" not in source
    assert "TabsContent" not in source
    assert "Приём оплаты по СБП выключен" not in source
    assert "Включена" not in source
    assert "Выключена" not in source
    assert "Чтобы включить приём платежей" not in source
    assert '"Получатель"' not in source
    assert '"Платёжные инструкции"' not in source
    assert "Подтвердить оплату" in source
    assert "confirmCoursePayment" in source


def test_admin_commerce_displays_existing_sbp_qr_at_increased_size():
    source = (ROOT / "src/routes/admin.commerce.tsx").read_text(encoding="utf-8")
    qr_position = source.index('src="/images/payment-sbp-qr.png"')
    qr_element = source[qr_position : qr_position + 220]

    assert 'className="h-44 w-44 object-contain"' in qr_element
    assert "h-[184px]" in source[qr_position - 240 : qr_position]


def test_student_report_and_admin_manual_confirmation_paths_remain_wired():
    dashboard = (ROOT / "src/routes/dashboard.tsx").read_text(encoding="utf-8")
    payment_dialog = (ROOT / "src/components/course-payment-dialog.tsx").read_text(
        encoding="utf-8"
    )
    student_payment = (ROOT / "src/server/student-payment.functions.ts").read_text(encoding="utf-8")
    commerce = (ROOT / "src/server/commerce.functions.ts").read_text(encoding="utf-8")

    assert "Я оплатил" in payment_dialog
    assert "submitStudentPaymentRequest({ data: { accessToken: session.access_token } })" in dashboard
    assert "from(\"course_payment_requests\")" in student_payment
    assert 'rpc("confirm_course_order"' in commerce
