import { createFileRoute } from "@tanstack/react-router";
import { PublicLandingPage } from "@/components/landing-page";
import { publicSeo } from "@/lib/seo";

export const Route = createFileRoute("/home")({
  head: () =>
    publicSeo({
      title: "QA Start — твой путь в тестирование начинается здесь",
      description:
        "Познакомься с профессией QA-инженера за 14 дней. Пройди первый урок бесплатно и реши, подходит ли тебе тестирование.",
      path: "/home",
    }),
  component: HomePage,
});

function HomePage() {
  return <PublicLandingPage redirectAuthenticated={false} />;
}
