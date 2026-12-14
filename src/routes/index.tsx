import { createFileRoute } from "@tanstack/react-router";
import { PublicLandingPage } from "@/components/landing-page";
import { publicSeo } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () =>
    publicSeo({
      title: "Тест-драйв профессии тестировщика за 14 дней | QA Start",
      description:
        "Попробуй профессию тестировщика за 14 дней с личным наставником. Бесплатный тест-драйв QA: уроки, практика, домашние задания и обратная связь.",
      path: "/",
    }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "QA Start",
            alternateName: "QA школа",
            url: "https://startqa.ru/",
          }),
        }}
      />
      <PublicLandingPage redirectAuthenticated={false} />
    </>
  );
}
