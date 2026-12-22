import { useEffect, useRef } from "react";
import { ArrowLeft, CalendarDays, Copy, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatRuble } from "@/lib/currency";

export type PromoBannerData = {
  code: string;
  title: string;
  subtitle: string;
  imagePath: string | null;
  expiresAt: string | null;
  priceKopecks: number;
  discountKopecks: number;
  totalKopecks: number;
};

export function NewYearPromotionDialog({
  open,
  promotion,
  onOpenChange,
  onClaim,
  onCopy,
  onShown,
}: {
  open: boolean;
  promotion: PromoBannerData | null;
  onOpenChange: (open: boolean) => void;
  onClaim: () => void;
  onCopy: () => void;
  onShown: () => void;
}) {
  const hasTrackedShown = useRef(false);
  useEffect(() => {
    if (open && !hasTrackedShown.current) {
      hasTrackedShown.current = true;
      onShown();
    } else if (!open) {
      hasTrackedShown.current = false;
    }
  }, [open, onShown]);

  if (!promotion) return null;
  const promo = promotion;
  const discount = promo.priceKopecks - promo.totalKopecks;
  const expiry = promo.expiresAt
    ? new Intl.DateTimeFormat("ru-RU", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Europe/Moscow",
      }).format(new Date(promo.expiresAt))
    : null;

  async function copyPromoCode() {
    try {
      await navigator.clipboard.writeText(promo.code);
      toast.success("Промокод скопирован");
      onCopy();
    } catch {
      toast.error("Не удалось скопировать промокод");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[94dvh] max-w-[640px] gap-0 overflow-y-auto rounded-[28px] border-primary/15 bg-white p-0 shadow-2xl shadow-primary/20 sm:rounded-[32px] [&>button:last-of-type]:hidden"
      >
        <DialogTitle className="sr-only">{promo.title}</DialogTitle>
        <div className="relative overflow-hidden rounded-t-[28px] bg-[#ece7ff] sm:rounded-t-[32px]">
          <img
            src={promo.imagePath || "/images/newyear-archie-hero.webp"}
            alt="Арчи в новогодней шапке поздравляет с праздником рядом с ёлкой и подарками"
            className="block aspect-[2.9/1] w-full object-cover object-center"
          />
          <span
            aria-hidden="true"
            className="absolute left-[95.5%] top-[15.8%] z-10 h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ece7ff]"
          />
          <DialogClose
            aria-label="Закрыть новогоднюю акцию"
            className="absolute right-3 top-3 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-white text-foreground shadow-md transition hover:scale-105 sm:right-5 sm:top-5"
          >
            <X className="h-5 w-5 sm:h-6 sm:w-6" />
          </DialogClose>
        </div>
        <div className="bg-gradient-to-b from-white to-[#f8f6ff] px-4 pb-4 pt-3 text-center sm:px-7 sm:pb-6 sm:pt-4">
          <h2 className="font-display text-xl font-extrabold leading-tight text-[#19105d] sm:text-[27px]">
            {promo.title}
          </h2>
          <p className="mt-1 text-sm text-[#29216e] sm:text-lg">{promo.subtitle}</p>
          <div className="relative mx-auto mt-3 max-w-[390px]">
            <span className="absolute -left-2 top-1/2 -translate-y-1/2 text-xl font-black text-amber-400 sm:-left-5 sm:text-3xl">
              ✦
            </span>
            <div className="rounded-[22px] border-y-[5px] border-white bg-gradient-to-r from-[#5e19ec] via-[#7026ff] to-[#4a13de] px-3 py-1 text-[42px] font-black leading-none tracking-tight text-white shadow-[0_8px_24px_rgba(80,35,230,.3)] sm:rounded-[28px] sm:py-2 sm:text-[64px]">
              −{formatRuble(discount)}
            </div>
            <span className="absolute -right-2 top-1/2 -translate-y-1/2 text-xl font-black text-amber-400 sm:-right-5 sm:text-3xl">
              ✦
            </span>
          </div>
          <p className="mt-1 text-base font-semibold text-[#201662] sm:text-xl">
            на полный курс QA Start
          </p>
          <div className="mt-1 flex items-center justify-center gap-3 text-xl font-black text-[#291180] sm:gap-5 sm:text-3xl">
            <span className="text-gray-500 line-through decoration-2">
              {formatRuble(promo.priceKopecks)}
            </span>
            <span className="rounded-full bg-[#e8dfff] px-5 py-1.5 sm:px-8 sm:py-2">
              {formatRuble(promo.totalKopecks)}
            </span>
          </div>
          <div className="mt-3 rounded-2xl border-2 border-dashed border-primary/70 bg-white/70 px-3 py-2 sm:mt-4 sm:px-5 sm:py-3">
            <p className="text-base font-medium text-[#24166e] sm:text-lg">Твой промокод</p>
            <div className="mx-auto mt-1 flex max-w-[420px] items-center justify-center gap-2 rounded-full bg-[#eee8ff] py-1 pl-4 pr-1 sm:pl-7">
              <span className="min-w-0 break-all text-lg font-black tracking-wide text-[#3512ad] sm:text-[27px]">
                {promo.code}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-full bg-white text-primary shadow-sm sm:h-11 sm:w-11"
                aria-label="Скопировать промокод"
                onClick={() => void copyPromoCode()}
              >
                <Copy className="h-4 w-4 sm:h-5 sm:w-5" />
              </Button>
            </div>
          </div>
          <Button
            type="button"
            size="lg"
            onClick={onClaim}
            className="mt-3 h-12 w-full rounded-2xl bg-gradient-to-r from-[#7423fa] to-[#4b12df] text-lg font-extrabold shadow-lg shadow-primary/25 hover:brightness-105 sm:mt-4 sm:h-[58px] sm:text-2xl"
          >
            Получить скидку <ArrowLeft className="h-5 w-5 rotate-180 sm:h-6 sm:w-6" />
          </Button>
          {expiry && (
            <p className="mt-2 text-xs text-[#484078] sm:text-sm">
              <CalendarDays className="mr-1 inline h-4 w-4 text-primary" />
              Акция действует до {expiry} включительно
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
