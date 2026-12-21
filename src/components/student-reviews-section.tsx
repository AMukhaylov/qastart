import { useRef, useState, type UIEvent } from "react";

const reviews = [
  {
    name: "Наталья Е.",
    avatar: "lavender-bob.png",
    text: "До курса вообще не понимала, чем занимается тестировщик. Понравилось, что всё объясняется простым языком, а после теории сразу идёт практика. Теперь понимаю, в каком направлении хочу развиваться.",
  },
  {
    name: "Илья А.",
    avatar: "blue-short.png",
    text: "Давно хотел попробовать себя в IT, но не знал, с чего начать. Особенно понравилась работа с Postman и SQL. За две недели получил хорошее представление о профессии.",
  },
  {
    name: "Сергей К.",
    avatar: "cyan-bob.png",
    text: "Понравилось, что наставник действительно проверяет домашние задания и объясняет ошибки. Отдельный плюс за Арчи, удобно, когда можно задать вопрос прямо во время урока.",
  },
];

export function StudentReviewsSection() {
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const [activeReview, setActiveReview] = useState(0);

  function updateActiveReview(event: UIEvent<HTMLDivElement>) {
    const trackBounds = event.currentTarget.getBoundingClientRect();
    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;
    cardRefs.current.forEach((card, index) => {
      if (!card) return;
      const distance = Math.abs(card.getBoundingClientRect().left - trackBounds.left);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });
    setActiveReview(closestIndex);
  }

  return (
    <section aria-labelledby="student-reviews-title" className="scroll-mt-20 py-14 md:py-16">
      <div className="container-page">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
            Отзывы
          </span>
          <h2
            id="student-reviews-title"
            className="mt-3 font-display text-3xl font-extrabold tracking-tight md:text-5xl"
          >
            Что говорят наши ученики
          </h2>
          <p className="mt-3 text-muted-foreground md:text-lg">
            Впечатления от знакомства с профессией тестировщика.
          </p>
        </div>

        <div
          ref={trackRef}
          onScroll={updateActiveReview}
          className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-3 md:overflow-visible"
          aria-label="Отзывы учеников"
        >
          {reviews.map((review, index) => (
            <article
              key={review.name}
              ref={(node) => {
                cardRefs.current[index] = node;
              }}
              className="min-w-[min(88vw,420px)] snap-start rounded-3xl border border-border bg-white p-6 shadow-[var(--shadow-soft)] md:min-w-0 md:p-7"
            >
              <div className="flex items-center gap-3">
                <img
                  src={`/avatars/students/${review.avatar}`}
                  alt={`Аватар: ${review.name}`}
                  width={52}
                  height={52}
                  loading="lazy"
                  className="h-12 w-12 rounded-full bg-primary-soft object-cover"
                />
                <div>
                  <h3 className="font-semibold text-foreground">{review.name}</h3>
                  <p aria-label="Оценка 5 из 5" className="text-lg leading-tight text-amber-500">
                    ★★★★★
                  </p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
                {review.text}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-4 flex justify-center gap-2 md:hidden" aria-label="Выбрать отзыв">
          {reviews.map((review, index) => (
            <button
              key={review.name}
              type="button"
              aria-label={`Показать отзыв ${index + 1}`}
              aria-current={activeReview === index ? "true" : undefined}
              onClick={() =>
                cardRefs.current[index]?.scrollIntoView({
                  behavior: "smooth",
                  block: "nearest",
                  inline: "start",
                })
              }
              className={`h-2.5 rounded-full transition-all ${activeReview === index ? "w-6 bg-primary" : "w-2.5 bg-primary/25"}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
