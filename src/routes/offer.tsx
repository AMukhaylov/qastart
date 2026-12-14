import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarDays,
  CreditCard,
  FileText,
  Handshake,
  Layers3,
  Mail,
  RotateCcw,
  Scale,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { LegalDocument, LegalDocumentSection } from "@/components/legal-document";
import { publicSeo } from "@/lib/seo";

export const Route = createFileRoute("/offer")({
  head: () =>
    publicSeo({
      title: "Публичная оферта онлайн-курса QA Start",
      description:
        "Условия обучения на онлайн-курсе QA Start по тестированию программного обеспечения.",
      path: "/offer",
    }),
  component: OfferPage,
});

const sections: Array<{ id: string; title: string; icon: LucideIcon }> = [
  { id: "operator", title: "Исполнитель", icon: UserRound },
  { id: "subject", title: "Предмет оферты", icon: Layers3 },
  { id: "acceptance", title: "Акцепт и начало оказания услуг", icon: Handshake },
  { id: "duration", title: "Сроки и формат обучения", icon: CalendarDays },
  { id: "payment", title: "Стоимость, оплата и чек", icon: CreditCard },
  { id: "refund", title: "Отказ от услуги и возврат", icon: RotateCcw },
  { id: "duties", title: "Обязанности Заказчика", icon: Scale },
  { id: "results", title: "Ответственность и результаты", icon: ShieldCheck },
  { id: "changes", title: "Изменение оферты и обращения", icon: Mail },
];

function OfferPage() {
  return (
    <LegalDocument
      title="Публичная оферта"
      description="Условия оказания услуг по онлайн-курсу QA Start."
      revision="Редакция от 25 августа 2026 года."
      icon={FileText}
      tocLabel="Содержание оферты"
      showPrint={false}
      sections={sections}
    >
      <LegalDocumentSection id="operator" number={1} title="Исполнитель" icon={UserRound}>
        <p>
          Исполнитель: плательщик налога на профессиональный доход Мухайлов Артур Рашитович, ИНН
          595703525241. Контакт для обращений:{" "}
          <a href="mailto:qastart.school@yandex.ru">qastart.school@yandex.ru</a>.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection id="subject" number={2} title="Предмет оферты" icon={Layers3}>
        <p>
          Исполнитель предоставляет Заказчику доступ к онлайн-курсу QA Start по тестированию ПО:
          учебным материалам, заданиям и личному кабинету, а также обратную связь и проверку
          домашних заданий в пределах срока обучения.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="acceptance"
        number={3}
        title="Акцепт и начало оказания услуг"
        icon={Handshake}
      >
        <p>
          Оферта считается принятой Заказчиком после оплаты курса. После подтверждения оплаты
          Исполнитель создаёт учётную запись и передаёт данные для входа. Договор заключается в
          электронной форме на условиях этой редакции оферты.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="duration"
        number={4}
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
        number={5}
        title="Стоимость, оплата и чек"
        icon={CreditCard}
      >
        <p>
          Стоимость курса составляет 5 000 (Пять тысяч) рублей. Оплата производится переводом по
          реквизитам, сообщённым Исполнителем до оплаты. После получения оплаты Исполнитель
          формирует чек плательщика налога на профессиональный доход в приложении «Мой налог» и
          направляет его Заказчику в электронном виде.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="refund"
        number={6}
        title="Отказ от услуги и возврат"
        icon={RotateCcw}
      >
        <p>
          Заказчик вправе отказаться от услуг в любое время, направив заявление на email
          Исполнителя. При возврате суммы, уплаченной за курс, Исполнитель удерживает стоимость
          фактически оказанных к моменту обращения услуг и документально подтверждённые фактические
          расходы, связанные с исполнением договора. Возврат остатка производится тем же способом,
          которым была произведена оплата, либо иным согласованным способом.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection id="duties" number={7} title="Обязанности Заказчика" icon={Scale}>
        <p>
          Заказчик обязуется не передавать логин и пароль третьим лицам, не копировать и не
          распространять материалы курса без согласия Исполнителя, корректно взаимодействовать с
          наставником и выполнять задания самостоятельно.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="results"
        number={8}
        title="Ответственность и результаты"
        icon={ShieldCheck}
      >
        <p>
          Курс носит образовательный и практический характер. Исполнитель не гарантирует
          трудоустройство, уровень дохода или достижение конкретного профессионального результата:
          он зависит от самостоятельной работы Заказчика и внешних обстоятельств.
        </p>
      </LegalDocumentSection>
      <LegalDocumentSection
        id="changes"
        number={9}
        title="Изменение оферты и обращения"
        icon={Mail}
      >
        <p>
          Исполнитель вправе обновлять оферту для будущих оплат. К уже оплаченным услугам
          применяется редакция, действовавшая на дату оплаты, кроме случаев, когда изменение
          улучшает положение Заказчика или согласовано с ним. Вопросы и претензии направляются на{" "}
          <a href="mailto:qastart.school@yandex.ru">qastart.school@yandex.ru</a>.
        </p>
      </LegalDocumentSection>
    </LegalDocument>
  );
}
