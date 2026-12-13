import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  Clipboard,
  FileText,
  Mail,
  MessageCircle,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { publicSeo } from "@/lib/seo";

export const Route = createFileRoute("/contacts")({
  head: () =>
    publicSeo({
      title: "Контакты QA Start — поддержка курса по тестированию",
      description:
        "Как связаться с поддержкой QA Start по вопросам обучения, оплаты и доступа к курсу.",
      path: "/contacts",
    }),
  component: ContactsPage,
});

const supportEmail = "qastart.school@yandex.ru";
const vkGroupUrl = "https://vk.ru/qa_school";

function ContactsPage() {
  const [copied, setCopied] = useState(false);

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(supportEmail);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#f6f4ff]">
        <section className="container-page py-8 md:py-10">
          <a
            href="/"
            className="mb-6 inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> На главную
          </a>

          <header className="mb-8 flex items-start gap-4">
            <span className="mt-1 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <MessageCircle className="h-8 w-8" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-primary">Связь</p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-foreground md:text-5xl">
                Контакты
              </h1>
              <p className="mt-2 text-muted-foreground">
                Свяжитесь с нами по вопросам обучения, оплаты и работы платформы
              </p>
            </div>
          </header>

          <div className="grid gap-5 md:grid-cols-2">
            <section
              className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm md:p-7"
              aria-labelledby="support-title"
            >
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2
                id="support-title"
                className="font-display text-xl font-bold text-foreground md:text-2xl"
              >
                Поддержка
              </h2>
              <p className="mt-2 text-muted-foreground">
                Вопросы по обучению, оплате, домашним заданиям и работе личного кабинета.
              </p>
              <a
                href={vkGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 md:mt-auto md:self-start md:pt-2"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> Написать во ВКонтакте
              </a>
            </section>

            <section
              className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm md:p-7"
              aria-labelledby="official-title"
            >
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Mail className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2
                id="official-title"
                className="font-display text-xl font-bold text-foreground md:text-2xl"
              >
                Официальные обращения
              </h2>
              <p className="mt-2 text-muted-foreground">
                Вопросы по документам, возвратам и обработке персональных данных.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <a
                  href={`mailto:${supportEmail}`}
                  className="break-all font-medium text-primary hover:underline"
                >
                  {supportEmail}
                </a>
                <button
                  type="button"
                  onClick={() => void copyEmail()}
                  aria-label="Скопировать адрес почты"
                  title="Скопировать адрес почты"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                  <Clipboard className="h-4 w-4" aria-hidden="true" />
                </button>
                <span role="status" className="text-xs text-muted-foreground">
                  {copied ? "Скопировано" : ""}
                </span>
              </div>
              <a
                href={`mailto:${supportEmail}`}
                className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-primary px-5 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 md:mt-auto md:self-start md:pt-2"
              >
                <Mail className="h-4 w-4" aria-hidden="true" /> Написать на почту
              </a>
            </section>
          </div>

          <section
            className="mt-5 rounded-xl border border-border bg-card p-5 shadow-sm md:p-7"
            aria-labelledby="requisites-title"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2
                id="requisites-title"
                className="font-display text-xl font-bold text-foreground md:text-2xl"
              >
                Реквизиты исполнителя
              </h2>
            </div>
            <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3 md:text-base">
              <div>
                <dt className="text-muted-foreground">Исполнитель</dt>
                <dd className="font-medium text-foreground">Мухайлов Артур Рашитович</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Статус</dt>
                <dd className="font-medium text-foreground">Самозанятый, плательщик НПД</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">ИНН</dt>
                <dd className="font-medium text-foreground">595703525241</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-sm font-medium">
              <a
                href="/offer"
                className="inline-flex items-center gap-2 text-primary hover:underline"
              >
                <FileText className="h-4 w-4" aria-hidden="true" /> Публичная оферта
              </a>
              <a
                href="/privacy"
                className="inline-flex items-center gap-2 text-primary hover:underline"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Политика конфиденциальности
              </a>
            </div>
          </section>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
