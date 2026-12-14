from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def test_full_course_highlights_individual_start_without_group_waiting_first():
    source = (ROOT / "src/components/course-purchase-dialog.tsx").read_text(encoding="utf-8")
    dialog_start = source.index('<DialogContent id="full-course"')
    dialog_end = source.index("</DialogContent>", dialog_start)
    dialog = source[dialog_start:dialog_end]

    individual_course = "Индивидуальное обучение — без ожидания набора группы"
    assert individual_course in dialog
    assert dialog.index(individual_course) < dialog.index(
        "14 интерактивных уроков с практическими заданиями"
    )
    assert "Бессрочный доступ к материалам курса" not in dialog


def test_paid_student_can_reopen_payment_details_without_a_repeat_payment_action():
    source = (ROOT / "src/components/course-purchase-dialog.tsx").read_text(encoding="utf-8")
    dashboard = (ROOT / "src/routes/dashboard.tsx").read_text(encoding="utf-8")
    dialog_start = source.index('<DialogContent id="full-course"')
    dialog_end = source.index("</DialogContent>", dialog_start)
    dialog = source[dialog_start:dialog_end]

    assert 'src="/images/payment-sbp-qr.png"' in dialog
    assert "Оплата QA Start, {studentName}" in dialog
    assert "{!paymentRequestPending && !paymentIsConfirmed && (" in dialog
    assert '"Вернуться в личный кабинет"' in dialog
    assert "Реквизиты и статус оплаты" in dashboard
    assert "setPurchaseDialogOpen(true)" in dashboard[
        dashboard.index("Реквизиты и статус оплаты") - 150 :
    ]
    assert (ROOT / "public/images/payment-sbp-qr.png").is_file()


def test_profile_full_course_action_opens_payment_dialog_without_leaving_profile():
    profile = (ROOT / "src/routes/profile.tsx").read_text(encoding="utf-8")
    dialog = (ROOT / "src/components/course-purchase-dialog.tsx").read_text(encoding="utf-8")

    assert 'onClick={() => setPurchaseDialogOpen(true)}' in profile
    assert "Перейти на полный курс" in profile
    assert "<CoursePurchaseDialog" in profile
    assert 'id="full-course"' in dialog
    assert "coursePriceKopecks={coursePriceKopecks}" in profile
    assert "paymentRequestStatus={paymentRequestStatus}" in profile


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
    purchase_dialog = (ROOT / "src/components/course-purchase-dialog.tsx").read_text(encoding="utf-8")
    student_payment = (ROOT / "src/server/student-payment.functions.ts").read_text(encoding="utf-8")
    commerce = (ROOT / "src/server/commerce.functions.ts").read_text(encoding="utf-8")

    assert "Я оплатил" in purchase_dialog
    assert "submitStudentPaymentRequest({ data: { accessToken } })" in purchase_dialog
    assert "from(\"course_payment_requests\")" in student_payment
    assert 'rpc("confirm_course_order"' in commerce
