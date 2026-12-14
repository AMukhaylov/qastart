import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  CircleDollarSign,
  FileText,
  Handshake,
  Mail,
  ReceiptText,
  RotateCcw,
  Scale,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { LegalDocument, LegalDocumentSection } from "@/components/legal-document";
import { getPublicCourseOffer } from "@/server/commerce.functions";

export const Route = createFileRoute("/offer-preview")({
  head: () => ({
    meta: [
      { title: "Проект новой публичной оферты QA Start" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: OfferPage,
});

const sections: Array<{ id: string; title: string; icon: LucideIcon }> = [
  { id: "operator", title: "Исполнитель и реквизиты", icon: UserRound },
  { id: "subject", title: "Предмет оферты", icon: BookOpen },
  { id: "trial", title: "Бесплатный доступ", icon: ShieldCheck },
  { id: "acceptance", title: "Акцепт и начало услуг", icon: Handshake },
  { id: "duration", title: "Сроки и формат", icon: CalendarDays },
  { id: "payment", title: "Стоимость, оплата и чек", icon: CircleDollarSign },
  { id: "refund", title: "Отказ и возврат", icon: RotateCcw },
  { id: "duties", title: "Права и обязанности", icon: Scale },
  { id: "results", title: "Ответственность и результаты", icon: ReceiptText },
  { id: "changes", title: "Изменение и обращения", icon: Mail },
];

function OfferPage() {
  const [priceKopecks, setPriceKopecks] = useState<number | null>(null);
  useEffect(() => {
    let mounted = true;
    getPublicCourseOffer()
      .then((offer) => {
        if (mounted) setPriceKopecks(offer.priceKopecks);
      })
      .catch(() => {
        if (mounted) setPriceKopecks(null);
      });
    return () => {
      mounted = false;
    };
  }, []);
  const price =
    priceKopecks == null
      ? null
      : new Intl.NumberFormat("ru-RU", {
          style: "currency",
          currency: "RUB",
          maximumFractionDigits: 0,
        }).format(priceKopecks / 100);

  return (
    <LegalDocument
      title="Публичная оферта — проект"
      description="Предварительный текст для согласования. Он не применяется к оплатам."
      revision="Дата новой редакции будет указана после утверждения. Действующая редакция — от 25 августа 2026 года."
      tocLabel="Содержание оферты"
      icon={FileText}
      sections={sections}
    >
      <div
        role="note"
        className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-foreground"
      >
        Этот проект не применяется к оплатам. Пока действуют{" "}
        <a href="/offer">текущие условия оферты</a>. Перед публикацией нужно согласовать срок
        доступа к материалам и текст раздела о возврате.
      </div>
      <LegalDocumentSection
        id="operator"
        number={1}
        title="Исполнитель и реквизиты"
        icon={UserRound}
      >
        <p>
          Исполнитель — плательщик налога на профессиональный доход Мухайлов Артур Рашитович, ИНН
          595703525241. Контакт для обращений:{" "}
          <a href="mailto:qastart.school@yandex.ru">qastart.school@yandex.ru</a>.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection id="subject" number={2} title="Предмет оферты" icon={BookOpen}>
        <p>
          Исполнитель предоставляет Заказчику доступ к онлайн-курсу QA Start по тестированию ПО:
          учебным материалам, заданиям и существующему личному кабинету, а также обратную связь и
          проверку домашних заданий в пределах срока обучения.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="trial"
        number={3}
        title="Бесплатный ознакомительный доступ"
        icon={ShieldCheck}
      >
        <p>
          До оплаты полного курса Заказчик может ознакомиться с бесплатными материалами, доступными
          после регистрации. Объём такого доступа определяется настройками курса на момент
          регистрации.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="acceptance"
        number={4}
        title="Акцепт и начало оказания услуг"
        icon={Handshake}
      >
        <p>
          Оферта считается принятой Заказчиком после оплаты курса. После подтверждения оплаты
          администратором Заказчику предоставляется полный доступ через существующий личный кабинет.
          Договор заключается в электронной форме на условиях редакции оферты, действовавшей на дату
          оплаты.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="duration"
        number={5}
        title="Сроки и формат обучения"
        icon={CalendarDays}
      >
        <p>
          Продолжительность обучения, сопровождения, проверки домашних заданий и обратной связи
          составляет 14 календарных дней с даты предоставления доступа, если иной срок письменно не
          согласован с Заказчиком. Доступ к материалам курса предоставляется на 1 год с даты
          активации учётной записи. По окончании этого периода доступ может быть прекращён.
        </p>
        <p>
          Обучение проходит дистанционно через личный кабинет. Заказчик выполняет задания
          самостоятельно; наставник вправе принять работу или вернуть её на доработку с
          комментарием.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="payment"
        number={6}
        title="Стоимость, оплата и чек"
        icon={CircleDollarSign}
      >
        <p>
          Актуальная стоимость полного курса:{" "}
          <strong>{price ?? "уточняется в настройках курса"}</strong>. При оформлении заказа его
          сумма фиксируется отдельно; изменение текущей стоимости не меняет суммы ранее оформленных
          заказов.
        </p>
        <p>
          Оплата производится через действующий QR-код СБП, показанный в личном кабинете. После
          перевода Заказчик сообщает об оплате в личном кабинете; администратор проверяет и
          подтверждает её вручную. После получения оплаты Исполнитель формирует чек плательщика
          налога на профессиональный доход в приложении «Мой налог» и направляет его Заказчику в
          электронном виде.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="refund"
        number={7}
        title="Отказ от услуг и порядок возврата"
        icon={RotateCcw}
      >
        <p>
          Заказчик вправе отказаться от исполнения договора в любое время, направив заявление на
          email Исполнителя. Исполнитель возвращает уплаченную сумму за вычетом фактически
          понесённых им расходов, связанных с исполнением обязательств по этому договору. Расходы
          должны быть подтверждены. Возврат производится тем же способом, которым была произведена
          оплата, либо иным согласованным способом.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection id="duties" number={8} title="Права и обязанности сторон" icon={Scale}>
        <p>
          Заказчик вправе получать доступ к материалам и сопровождение в объёме оплаченного курса и
          обращаться к Исполнителю по вопросам обучения. Заказчик обязуется не передавать логин и
          пароль третьим лицам, не копировать и не распространять материалы курса без согласия
          Исполнителя, корректно взаимодействовать с наставником и выполнять задания самостоятельно.
        </p>
        <p>
          Исполнитель предоставляет доступ и обратную связь в пределах согласованного срока обучения
          и вправе возвращать задания на доработку с комментарием.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="results"
        number={9}
        title="Ответственность и результаты обучения"
        icon={ReceiptText}
      >
        <p>
          Курс носит образовательный и практический характер. Исполнитель не гарантирует
          трудоустройство, уровень дохода или достижение конкретного профессионального результата:
          он зависит от самостоятельной работы Заказчика и внешних обстоятельств.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="changes"
        number={10}
        title="Изменение оферты и обращения"
        icon={Mail}
      >
        <p>
          Новая редакция оферты применяется к будущим оплатам после её утверждения и публикации. К
          уже оплаченным услугам применяется редакция, действовавшая на дату оплаты, кроме случаев,
          когда изменение улучшает положение Заказчика или согласовано с ним.{" "}
          <a href="/offer">Действующая редакция от 25 августа 2026 года</a> доступна отдельно.
        </p>
        <p>
          Вопросы и претензии направляются на{" "}
          <a href="mailto:qastart.school@yandex.ru">qastart.school@yandex.ru</a>.
        </p>
      </LegalDocumentSection>
    </LegalDocument>
  );
}
