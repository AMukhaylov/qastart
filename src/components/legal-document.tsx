import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, List, Printer, type LucideIcon } from "lucide-react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export type LegalDocumentItem = { id: string; title: string; icon: LucideIcon };

export function LegalDocument({
  title,
  description,
  revision,
  icon: DocumentIcon,
  tocLabel,
  showPrint = true,
  sections,
  children,
}: {
  title: string;
  description?: string;
  revision: string;
  icon: LucideIcon;
  tocLabel: string;
  showPrint?: boolean;
  sections: LegalDocumentItem[];
  children: ReactNode;
}) {
  const [activeSection, setActiveSection] = useState(sections[0]?.id ?? "");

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
  }, [sections]);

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
                <DocumentIcon className="h-8 w-8" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-primary">
                  Документы
                </p>
                <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-foreground md:text-5xl">
                  {title}
                </h1>
                {description && <p className="mt-2 text-muted-foreground">{description}</p>}
                <p className={description ? "text-muted-foreground" : "mt-2 text-muted-foreground"}>
                  {revision}
                </p>
              </div>
            </div>
          </header>
          <div className="grid items-start gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
            <aside className="rounded-xl border border-border bg-card p-4 shadow-sm lg:sticky lg:top-24 print:hidden">
              <h2 className="mb-3 flex items-center gap-2 px-2 font-display text-lg font-bold text-foreground">
                <List className="h-5 w-5 text-primary" aria-hidden="true" /> Содержание
              </h2>
              <nav aria-label={tocLabel}>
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
                          className={`flex min-h-10 items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition-colors ${active ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"}`}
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
              {showPrint && (
                <div className="mb-6 flex justify-end print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-primary px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" /> Печать
                  </button>
                </div>
              )}
              <div className="space-y-7 text-sm leading-7 text-muted-foreground md:text-base">
                {children}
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

export function LegalDocumentSection({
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
