import { createFileRoute } from "@tanstack/react-router";
import { PublicLandingPage } from "@/components/landing-page";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

function LandingPage() {
  return <PublicLandingPage redirectAuthenticated={false} />;
}
