import { useState } from "react";
import { ArrowLeft, ArrowRight, Fish, Play, ShoppingBag, TreePalm } from "lucide-react";
import { Link } from "react-router-dom";
import { site } from "../data/site";

export function ProfileHeader() {
  const [slide, setSlide] = useState(0);
  const slideNames = ["Đảo Trà", "Ngắm cá", "TeaZ"];
  const showIsland = slide === 0;
  const showAquarium = slide === 1;

  return (
    <section className="hub-hero" aria-label="Giới thiệu TeaZ">
      <div className="hub-hero-slide hub-hero-editorial" inert={slide !== 2}>
        <div className="hub-hero-copy">
          <p className="hub-eyebrow">{site.handle}</p>
          <h2>Chọn món <em>hợp mình.</em></h2>
          <p className="hub-hero-description">
            Xem trải nghiệm thực tế của Trà Phan về đồ làm đẹp, gia dụng, thời trang và công nghệ.
          </p>
          <div className="hub-actions">
            <a className="hub-button hub-button-light" href="#san-pham">
              <ShoppingBag size={18} aria-hidden="true" /> Khám phá sản phẩm
            </a>
            <a className="hub-button hub-button-outline" href="#kenh-noi-dung">
              <Play size={17} aria-hidden="true" /> Xem các kênh
            </a>
          </div>
        </div>
        <div className="hub-hero-visual">
          <img
            className="hub-hero-image"
            src="/teaz-editorial-hero.jpg"
            width="1536"
            height="1024"
            alt=""
          />
        </div>
      </div>
      <div className="hub-hero-slide hub-hero-island" inert={!showIsland}>
        <div className="hub-hero-copy">
          <h1>Khám phá <span className="hub-title-accent">Đảo Trà</span></h1>
          <p className="hub-hero-description">
            Dạo từ Bến Trà qua rừng, đầm sen và những con đường ven biển trong thế giới 3D của TeaZ.
          </p>
          <div className="hub-actions">
            <Link className="hub-button hub-button-light" to="/dao-tra">
              <TreePalm size={19} aria-hidden="true" /> Vào Đảo Trà
            </Link>
          </div>
        </div>
        <div className="hub-hero-visual">
          {showIsland && (
            <video
              className="hub-hero-video"
              src="/dao-tra-trailer.mp4"
              poster="/dao-tra-trailer.webp"
              width={1280}
              height={720}
              autoPlay
              playsInline
              muted
              onEnded={() => setSlide(current => current === 0 ? 1 : current)}
              onError={() => setSlide(current => current === 0 ? 1 : current)}
              aria-hidden="true"
              tabIndex={-1}
            />
          )}
        </div>
      </div>
      <div className="hub-hero-slide hub-hero-island" inert={!showAquarium}>
        <div className="hub-hero-copy">
          <h2>Ngắm cá <span className="hub-title-accent">cùng TeaZ</span></h2>
          <p className="hub-hero-description">
            Xoay hồ thủy sinh 3D, zoom sát đáy và cho cá, tép ăn ngay trên web.
          </p>
          <div className="hub-actions">
            <Link className="hub-button hub-button-light" to="/ngam-ca">
              <Fish size={19} aria-hidden="true" /> Vào hồ cá
            </Link>
          </div>
        </div>
        <div className="hub-hero-visual" style={{ backgroundImage: 'url("/ngam-ca-banner.webp")' }}>
          {showAquarium && (
            <video
              className="hub-hero-video"
              src="/ngam-ca-banner.mp4"
              poster="/ngam-ca-banner.webp"
              width={960}
              height={480}
              autoPlay
              playsInline
              muted
              onEnded={() => setSlide(current => current === 1 ? 2 : current)}
              aria-hidden="true"
              tabIndex={-1}
            />
          )}
        </div>
      </div>
      <div className="hub-hero-switch" role="group" aria-label="Chuyển slide">
        <button type="button" aria-label={slide > 0 ? `Slide trước: ${slideNames[slide - 1]}` : "Slide trước"}
          aria-disabled={slide === 0} onClick={() => setSlide(current => Math.max(0, current - 1))}>
          <ArrowLeft size={21} aria-hidden="true" />
        </button>
        <button type="button" aria-label={slide < 2 ? `Slide sau: ${slideNames[slide + 1]}` : "Slide sau"}
          aria-disabled={slide === 2} onClick={() => setSlide(current => Math.min(2, current + 1))}>
          <ArrowRight size={21} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
