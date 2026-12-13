import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  CircleDollarSign,
  Cookie,
  Database,
  FileText,
  HardDrive,
  List,
  LockKeyhole,
  Printer,
  ShieldCheck,
  Share2,
  Sparkles,
  Target,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { publicSeo } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  head: () =>
    publicSeo({
      title: "Политика конфиденциальности | QA Start",
      description: "Политика обработки персональных данных пользователей платформы QA Start.",
      path: "/privacy",
    }),
  component: PrivacyPage,
});

const sections: Array<{ id: string; title: string; icon: LucideIcon }> = [
  { id: "general", title: "Общие положения", icon: FileText },
  { id: "operator", title: "Оператор и контакты", icon: UserRound },
  { id: "categories", title: "Категории данных", icon: Database },
  { id: "purposes", title: "Цели и основания", icon: Target },
  { id: "payment", title: "Оплата обучения", icon: CircleDollarSign },
  { id: "archie", title: "ИИ-помощник Арчи", icon: Sparkles },
  { id: "cookies", title: "Cookies, аналитика и сервисы", icon: Cookie },
  { id: "storage", title: "Хранение и передача", icon: HardDrive },
  { id: "rights", title: "Права пользователя", icon: CheckCircle2 },
  { id: "security", title: "Безопасность и обновление", icon: LockKeyhole },
];

function PrivacyPage() {
  const [activeSection, setActiveSection] = useState(sections[0].id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top);
        if (visible[0]) setActiveSection(visible[0].target.id);
      },
      { rootMargin: "-112px 0px -72% 0px", threshold: 0 },
    );

    for (const section of sections) {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="print:hidden">
        <SiteHeader />
      </div>
      <main className="min-h-screen bg-[#f6f4ff] print:bg-white">
        <section className="container-page py-8 md:py-10">
          <a
            href="/"
            className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 print:hidden"
          >
            <ArrowLeft className="h-4 w-4" /> На главную
          </a>

          <header className="mb-8 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <span className="mt-1 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <ShieldCheck className="h-8 w-8" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-primary">
                  Документы
                </p>
                <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-foreground md:text-5xl">
                  Политика конфиденциальности
                </h1>
                <p className="mt-2 text-muted-foreground">Редакция от 11 декабря 2026 года</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 print:hidden"
            >
              <Printer className="h-4 w-4" aria-hidden="true" /> Печать
            </button>
          </header>

          <div className="grid items-start gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
            <aside className="rounded-xl border border-border bg-card p-4 shadow-sm lg:sticky lg:top-24 print:hidden">
              <h2 className="mb-3 flex items-center gap-2 px-2 font-display text-lg font-bold text-foreground">
                <List className="h-5 w-5 text-primary" aria-hidden="true" /> Содержание
              </h2>
              <nav aria-label="Содержание политики">
                <ol className="space-y-1">
                  {sections.map((section, index) => {
                    const Icon = section.icon;
                    const active = section.id === activeSection;
                    return (
                      <li key={section.id}>
                        <a
                          href={`#${section.id}`}
                          aria-current={active ? "location" : undefined}
                          onClick={() => setActiveSection(section.id)}
                          className={`flex min-h-10 items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition-colors ${
                            active ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
                          }`}
                        >
                          <span className="w-5 shrink-0 text-xs font-bold">{index + 1}.</span>
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{section.title}</span>
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </nav>
            </aside>

            <article className="min-w-0 rounded-xl border border-border bg-card p-5 shadow-sm md:p-8 print:border-0 print:p-0 print:shadow-none">
              <div className="space-y-7 text-sm leading-7 text-muted-foreground md:text-base">
                <PolicySection id="general" number={1} title="Общие положения" icon={FileText}>
                  <p>
                    Эта политика описывает обработку персональных данных при посещении сайта QA
                    Start, подаче заявки, регистрации и обучении на платформе. Она распространяется
                    на посетителей сайта, заявителей и студентов.
                  </p>
                  <p>
                    Оператор обрабатывает данные для целей, перечисленных ниже, и в объёме, который
                    требуется для соответствующей цели. Условия и сроки, установленные действующей
                    редакцией политики, сохраняются.
                  </p>
                </PolicySection>

                <PolicySection
                  id="operator"
                  number={2}
                  title="Оператор персональных данных и контакты"
                  icon={UserRound}
                >
                  <p>
                    Оператор: плательщик налога на профессиональный доход Мухайлов Артур Рашитович,
                    ИНН 595703525241.
                  </p>
                  <p>
                    По вопросам обработки персональных данных, уточнения данных и отзыва согласия
                    можно написать на{" "}
                    <a href="mailto:qastart.school@yandex.ru">qastart.school@yandex.ru</a>.
                  </p>
                </PolicySection>

                <PolicySection
                  id="categories"
                  number={3}
                  title="Категории субъектов и обрабатываемых данных"
                  icon={Database}
                >
                  <p>В зависимости от взаимодействия с сайтом могут обрабатываться:</p>
                  <ul>
                    <li>
                      <strong>Данные заявки:</strong> имя, тип и значение контакта в Telegram или
                      ВКонтакте, отметка и время согласия, статус и время обработки заявки,
                      UTM-метки ссылки (источник, канал, кампания и дополнительные параметры).
                    </li>
                    <li>
                      <strong>Защита формы заявки:</strong> для ограничения частоты отправки
                      IP-адрес преобразуется в SHA-256-хеш; значение используется для учёта попыток
                      в десятиминутных интервалах, а записи старше суток удаляются.
                    </li>
                    <li>
                      <strong>Данные учётной записи:</strong> имя и фамилия, email, выданный логин,
                      идентификатор пользователя и сведения о согласии. Пароль передаётся сервису
                      авторизации для создания учётной записи и входа.
                    </li>
                    <li>
                      <strong>Данные обучения:</strong> выбранный курс, прогресс, результаты тестов,
                      ответы на задания, оценки и ответы в опросах по урокам, текстовые отзывы,
                      переписка по домашним работам, комментарии наставника и результаты проверки, а
                      также сведения о записи и участии во встречах.
                    </li>
                    <li>
                      <strong>Вложения к домашним работам:</strong> файл, его имя, тип и размер, а
                      также служебный путь к сохранённому файлу.
                    </li>
                    <li>
                      <strong>Сведения об оплате:</strong> номер заказа, цена и сумма, скидка,
                      статус и даты сообщения об оплате и её подтверждения; при наличии — введённые
                      сведения об оплате, банковский референс и административный комментарий.
                    </li>
                    <li>
                      <strong>Данные посещений:</strong> IP-адрес, идентификатор посетителя в
                      sessionStorage браузера, адрес страницы, тип события, подпись нажатого
                      элемента, адрес перехода и время события. Для вошедшего пользователя событие
                      может быть связано с его учётной записью. Значения полей и текст форм в журнал
                      нажатий не записываются.
                    </li>
                  </ul>
                </PolicySection>

                <PolicySection
                  id="purposes"
                  number={4}
                  title="Цели и правовые основания обработки"
                  icon={Target}
                >
                  <p>Данные используются для следующих целей:</p>
                  <ul>
                    <li>обработка заявок и связь с теми, кто интересуется обучением;</li>
                    <li>создание и обслуживание учётной записи, вход и восстановление доступа;</li>
                    <li>
                      предоставление курса, сохранение прогресса, проверка заданий и обратная связь;
                    </li>
                    <li>
                      оформление и учёт заказов, получение сообщений об оплате и ручная проверка
                      оплаты администратором;
                    </li>
                    <li>
                      отправка административных уведомлений о регистрации, сообщении об оплате и
                      восстановлении аккаунта;
                    </li>
                    <li>
                      защита сайта от злоупотреблений, ограничение частоты заявок и анализ
                      посещений;
                    </li>
                    <li>исполнение обязанностей, установленных законодательством.</li>
                  </ul>
                  <p>
                    Основания обработки, указанные в действующей политике: согласие субъекта
                    персональных данных, исполнение договора и обязанности Оператора по закону.
                  </p>
                  <p>
                    При регистрации и отправке заявки форма требует отдельную отметку согласия;
                    система сохраняет дату и версию отметки.
                  </p>
                </PolicySection>

                <PolicySection
                  id="payment"
                  number={5}
                  title="Оплата обучения"
                  icon={CircleDollarSign}
                >
                  <p>
                    Для оплаты используется действующий статический QR-код СБП. Сайт не получает
                    данные для входа в банковское приложение. После перевода студент сообщает об
                    оплате через личный кабинет; администратор проверяет перевод и вручную отмечает
                    заказ оплаченным. Автоматического подтверждения перевода код сайта не выполняет.
                  </p>
                  <p>
                    В системе сохраняются сведения о заказе и его статусе, сумме и времени, а также
                    данные, которые участники внесли в поля заказа или административного
                    комментария. Документы по оплате хранятся в сроки, установленные
                    законодательством о налогах и бухгалтерском учёте.
                  </p>
                </PolicySection>

                <PolicySection
                  id="archie"
                  number={6}
                  title="Использование ИИ-помощника Арчи"
                  icon={Sparkles}
                >
                  <p>
                    Если студент задаёт вопрос Арчи, на настроенный администратором API
                    ИИ-провайдера передаются текст вопроса, материалы текущего урока, настройки
                    ответа и доступная часть предыдущего диалога. Провайдер и модель выбираются в
                    настройках Арчи и могут изменяться.
                  </p>
                  <p>
                    Для учёта работы помощника приложение сохраняет идентификаторы пользователя и
                    урока, провайдера, модели, статус запроса и, если провайдер вернул такие данные,
                    количество токенов. Текст запроса и ответа в эту таблицу статистики не
                    записывается. Правила обработки переданных данных выбранным ИИ-провайдером
                    определяются его условиями; его срок хранения и использование данных для
                    обучения нужно уточнять отдельно.
                  </p>
                </PolicySection>

                <PolicySection
                  id="cookies"
                  number={7}
                  title="Cookies, аналитика и внешние сервисы"
                  icon={Cookie}
                >
                  <ul>
                    <li>
                      Сервис авторизации сохраняет данные сессии в localStorage браузера. Для
                      внутренней аналитики сайт использует sessionStorage для временного
                      идентификатора посетителя.
                    </li>
                    <li>
                      На публичных страницах подключён пиксель VK Рекламы (скрипт Top.Mail.Ru): он
                      получает события просмотра страниц и настроенные рекламные события. Пиксель
                      загружается вместе с сайтом; отдельного переключателя согласия на него в коде
                      страницы не обнаружено.
                    </li>
                    <li>
                      Внутренняя аналитика записывает просмотры страниц и нажатия на ссылки и кнопки
                      вне административных страниц. Поля ввода исключены из записи, email в подписи
                      очищается. IP-адрес берётся из заголовков прокси, сохраняется в журнале и
                      показывается администраторам.
                    </li>
                    <li>
                      В материалах курса могут загружаться видеоплееры YouTube и Kinescope. При
                      загрузке встроенного плеера соответствующий сервис может получать технические
                      данные браузера.
                    </li>
                    <li>
                      Для шрифтов используется таблица стилей Google Fonts; браузер обращается к
                      Google при загрузке страницы.
                    </li>
                    <li>
                      Для некоторых уведомлений администраторам предусмотрена отправка почты через
                      Resend. В письмах могут быть имя и логин студента, сумма и идентификатор
                      заказа или сведения о восстановлении доступа.
                    </li>
                  </ul>
                  <p>
                    Внешние сервисы могут применять собственные cookies и правила обработки данных.
                    Сведения о счётчике Mail опубликованы в его{" "}
                    <a
                      href="https://help.mail.ru/legal/terms/top/pp/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      политике конфиденциальности
                    </a>
                    .
                  </p>
                </PolicySection>

                <PolicySection
                  id="storage"
                  number={8}
                  title="Хранение, передача и уничтожение данных"
                  icon={Share2}
                >
                  <p>
                    Для работы учётных записей, базы данных и файлов используется Supabase. Вложения
                    домашних работ сохраняются в закрытом хранилище; приложение выдаёт временную
                    ссылку для просмотра, действующую один час. Данные, необходимые внешним сервисам
                    для их функций, могут передаваться этим сервисам: рекламному пикселю,
                    видеоплатформам, почтовому провайдеру и выбранному ИИ-провайдеру.
                  </p>
                  <p>Сроки хранения, указанные в действующей политике:</p>
                  <ul>
                    <li>
                      учебные данные и данные личного кабинета — в течение срока доступа к
                      материалам и до 3 лет после его окончания, если более длительный срок не
                      требуется законом;
                    </li>
                    <li>
                      заявки и контактные данные — до 3 лет либо до достижения цели обработки, если
                      раньше поступит запрос на удаление и нет иного основания продолжать хранение;
                    </li>
                    <li>
                      журналы внутренней аналитики — до 90 дней; код удаляет записи старше этого
                      срока при запуске очистки вместе с записью новых событий (не чаще одного раза
                      в сутки на процесс приложения);
                    </li>
                    <li>
                      документы по оплате — в сроки, установленные законодательством о налогах и
                      бухгалтерском учёте.
                    </li>
                  </ul>
                  <p>
                    Точные регионы обработки, срок хранения у внешних провайдеров и порядок удаления
                    файлов после прекращения доступа требуют отдельной проверки. Данные не
                    продаются.
                  </p>
                </PolicySection>

                <PolicySection
                  id="rights"
                  number={9}
                  title="Права пользователей и отзыв согласия"
                  icon={BookOpenCheck}
                >
                  <p>
                    Пользователь может запросить сведения об обработке, потребовать исправить
                    неточные данные, потребовать прекращения обработки в случаях, предусмотренных
                    законом, или отозвать согласие. Для обращения напишите Оператору на{" "}
                    <a href="mailto:qastart.school@yandex.ru">qastart.school@yandex.ru</a>.
                  </p>
                  <p>
                    Отзыв согласия не влияет на законность обработки до отзыва и может сделать
                    невозможным дальнейшее предоставление доступа к курсу. Запрос рассматривается в
                    срок, предусмотренный законодательством РФ.
                  </p>
                </PolicySection>

                <PolicySection
                  id="security"
                  number={10}
                  title="Безопасность и обновление политики"
                  icon={LockKeyhole}
                >
                  <p>
                    Доступ к административным разделам ограничивается проверкой учётной записи и
                    роли. Политика размещается на сайте; актуальная редакция доступна на этой
                    странице. Дата редакции будет изменена после утверждения нового текста.
                  </p>
                </PolicySection>
              </div>
            </article>
          </div>
        </section>
      </main>
      <div className="print:hidden">
        <SiteFooter />
      </div>
    </>
  );
}

function PolicySection({
  id,
  number,
  title,
  icon: Icon,
  children,
}: {
  id: string;
  number: number;
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-28 border-b border-border pb-7 last:border-b-0 last:pb-0 [&_a]:font-medium [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-foreground"
    >
      <div className="mb-3 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2
          id={`${id}-title`}
          className="pt-1 font-display text-xl font-bold leading-tight text-foreground md:text-2xl"
        >
          {number}. {title}
        </h2>
      </div>
      <div className="space-y-3 pl-0 md:pl-[3.25rem]">{children}</div>
    </section>
  );
}
