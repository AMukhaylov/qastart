import { createFileRoute } from "@tanstack/react-router";
import { PublicLandingPage } from "@/components/landing-page";
import { publicSeo } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () =>
    publicSeo({
      title: "Онлайн-курс QA с нуля — тестирование ПО за 14 дней | QA Start",
      description:
        "Курс тестировщика для начинающих: 14 уроков по тестированию ПО, практика с тест-кейсами, API, Postman и SQL, домашние задания и поддержка наставника. Первый урок бесплатно.",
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
