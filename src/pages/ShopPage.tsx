import { useCallback, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { site } from "../data/site";
import { copyText } from "../lib/clipboard";
import { useShopMotion } from "../hooks/useShopMotion";
import { useToast } from "../hooks/useToast";
import { AboutSection } from "../components/AboutSection";
import { FeaturedTool } from "../components/FeaturedTool";
import { InAppBanner } from "../components/InAppBanner";
import { ScrollLeaves } from "../components/ScrollLeaves";
import { LinkCards } from "../components/LinkCards";
import { ProductList } from "../components/ProductList";
import { ProfileHeader } from "../components/ProfileHeader";
import { SiteFooter } from "../components/SiteFooter";
import { Toast } from "../components/Toast";
import { Toolbar } from "../components/Toolbar";
import { ToolBanner } from "../components/ToolBanner";
import "./shop.css";

export function ShopPage() {
  const { message, showToast } = useToast();
  const motionEnabled = useShopMotion();
  const { hash, key } = useLocation();

  useEffect(() => {
    document.title = site.pageTitle;
  }, []);

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, key]);

  const copyPageLink = useCallback(async () => {
    try {
      await copyText(window.location.href);
      showToast("Đã sao chép link TeaZ.");
    } catch {
      showToast("Không thể sao chép. Bạn có thể lấy link trên thanh địa chỉ.");
    }
  }, [showToast]);

  const handleShare = useCallback(async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: site.brandName, text: site.shareText, url: window.location.href });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyPageLink();
  }, [copyPageLink]);

  return (
    <div className="hub hub-home" id="dau-trang" data-motion-enabled={motionEnabled}>
      <a href="#noi-dung" className="hub-skip-link sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-3">
        Đi tới nội dung
      </a>
      <InAppBanner />
      <div className="hub-container">
        <ScrollLeaves subtle={!motionEnabled} />
        <Toolbar onShare={() => void handleShare()} />
        <main id="noi-dung">
          <ProfileHeader />
          <ToolBanner />
          <LinkCards />
          <ProductList />
          <FeaturedTool />
          <AboutSection />
        </main>
        <SiteFooter />
      </div>
      <Toast message={message} />
    </div>
  );
}
