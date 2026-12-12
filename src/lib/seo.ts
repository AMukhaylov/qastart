const SITE_URL = "https://startqa.ru";
const SOCIAL_IMAGE = `${SITE_URL}/og-image.png?v=2`;

type PublicSeoInput = {
  title: string;
  description: string;
  path: string;
};

export function publicSeo({ title, description, path }: PublicSeoInput) {
  const canonical = new URL(path, SITE_URL).toString();

  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index,follow" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:image", content: SOCIAL_IMAGE },
      { property: "og:image:secure_url", content: SOCIAL_IMAGE },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "QA Start — онлайн-курс по тестированию ПО" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: canonical },
      { property: "og:site_name", content: "QA Start" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: SOCIAL_IMAGE },
      { name: "twitter:image:alt", content: "QA Start — онлайн-курс по тестированию ПО" },
    ],
    links: [{ rel: "canonical", href: canonical }],
  };
}
