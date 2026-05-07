const appStoreId = (import.meta.env.VITE_APP_STORE_ID || "").trim();

export const APP_STORE = {
  appId: appStoreId,
  // Public App Store web URL (works as fallback on non-iOS).
  webReviewUrl: appStoreId
    ? `https://apps.apple.com/app/id${appStoreId}?action=write-review`
    : "https://apps.apple.com/",
};

export function openAppStoreReview(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const url = APP_STORE.webReviewUrl;

  // For web build we use regular HTTPS URL; native wrapper can override with plugin.
  if (!url) return false;
  if (isIOS) {
    window.location.href = url;
    return true;
  }
  window.open(url, "_blank", "noopener,noreferrer");
  return true;
}
