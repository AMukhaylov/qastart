import { createFileRoute } from "@tanstack/react-router";
import { Register2Page } from "@/routes/register2";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

function LandingPage() {
  return <Register2Page redirectAuthenticated={false} />;
}
