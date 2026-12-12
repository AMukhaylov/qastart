from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def test_paid_student_can_reopen_payment_details_without_a_repeat_payment_action():
    source = (ROOT / "src/routes/dashboard.tsx").read_text(encoding="utf-8")
    dialog_start = source.index('<DialogContent id="full-course"')
    dialog_end = source.index("</DialogContent>", dialog_start)
    dialog = source[dialog_start:dialog_end]

    assert 'src="/images/payment-sbp-qr.png"' in dialog
    assert "Оплата QA Start, {name}" in dialog
    assert "{!paymentRequestPending && !paymentIsConfirmed && (" in dialog
    assert '"Вернуться в личный кабинет"' in dialog
    assert "Реквизиты и статус оплаты" in source
    assert "setPurchaseDialogOpen(true)" in source[source.index("Реквизиты и статус оплаты") - 150 :]
    assert (ROOT / "public/images/payment-sbp-qr.png").is_file()


def test_admin_commerce_uses_existing_qr_without_recipient_setup_prompt_or_fields():
    source = (ROOT / "src/routes/admin.commerce.tsx").read_text(encoding="utf-8")
    settings_start = source.index('<TabsContent value="settings"')
    settings_end = source.index('</TabsContent>', settings_start)
    settings = source[settings_start:settings_end]

    assert 'src="/images/payment-sbp-qr.png"' in settings
    assert "Чтобы включить приём платежей" not in settings
    assert "Проверьте конфигурацию оплаты" not in settings
    assert '"Получатель"' not in settings
    assert '"Платёжные инструкции"' not in settings
    assert "confirmCoursePayment" in source
