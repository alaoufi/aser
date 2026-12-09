import { useEffect, useState } from "react";
import { api } from "../shared";

export type SelectedOffer = {
  id: string;
  productId: string;
  title: string;
  price: number | null;
  terms: string;
  meal: string;
};

/** العرض المختار للطلب: يُتحقق من إتاحته لهذا المنتج قبل السماح بالإرسال. */
export function useOrderOffer(
  offerId: string | undefined,
  productId: string,
  session: { ready: boolean; userId?: string },
) {
  const [selectedOffer, setSelectedOffer] = useState<SelectedOffer | null>(
    null,
  );
  const [offerReady, setOfferReady] = useState(!offerId),
    [offerError, setOfferError] = useState("");
  useEffect(() => {
    let active = true;
    setSelectedOffer(null);
    setOfferError("");
    setOfferReady(!offerId);
    if (!offerId || !session.ready)
      return () => {
        active = false;
      };
    api<{ offer: SelectedOffer }>(
      `/api/offers/${encodeURIComponent(offerId)}?productId=${encodeURIComponent(productId)}`,
    )
      .then(({ offer }) => {
        if (!active) return;
        if (offer.id !== offerId || offer.productId !== productId)
          throw new Error("العرض غير متاح لهذا المنتج");
        setSelectedOffer(offer);
      })
      .catch((e) => {
        if (active) setOfferError((e as Error).message);
      })
      .finally(() => {
        if (active) setOfferReady(true);
      });
    return () => {
      active = false;
    };
    // userId: يُعاد التحقق عند الدخول أو تغيير الحساب.
  }, [offerId, productId, session.ready, session.userId]);
  return { selectedOffer, offerReady, offerError };
}
