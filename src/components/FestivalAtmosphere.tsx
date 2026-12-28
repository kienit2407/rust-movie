import { useEffect, useRef, useState, type CSSProperties } from "react";
import { newYearCountdown, vietnamNewYear } from "../utils/festivalTheme";
import "./../styles/festival-atmosphere.css";

type FestivalArt = "new_year" | "lunar_new_year";

const particles = Array.from({ length: 18 }, (_, index) => ({
  "--solar-x": `${(index * 37 + 7) % 97}%`,
  "--fest-x": `${index % 2 === 0 ? 2 + (index * 7) % 17 : 82 + (index * 11) % 16}%`,
  "--fest-y": `${5 + (index * 37) % 88}%`,
  "--fest-size": `${3 + index % 5}px`,
  "--fest-delay": `-${(index * 1.73) % 12}s`,
  "--fest-period": `${12 + (index * 5) % 9}s`,
  "--fest-drift": `${index % 2 === 0 ? 30 : -26}px`,
}) as CSSProperties);

function NewYearCountdown({ year }: { year: number }) {
  const [remaining, setRemaining] = useState(() => newYearCountdown(year));
  useEffect(() => {
    let timer = 0;
    function update() {
      window.clearTimeout(timer);
      const now = Date.now();
      const next = newYearCountdown(year, now);
      setRemaining(next);
      if (next && !document.hidden) timer = window.setTimeout(update, 1000 - now % 1000);
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [year]);
  if (!remaining) return null;
  return (
    <div className="new-year-countdown" role="timer" aria-label={remaining.map((value, i) => value + " " + ["ngày", "giờ", "phút", "giây"][i]).join(", ")}>
      {remaining.map((value, i) => <div className="new-year-countdown__unit" key={i}>
        <b>{String(value).padStart(2, "0")}</b>
        <small>{["Ngày", "Giờ", "Phút", "Giây"][i]}</small>
      </div>)}
    </div>
  );
}

function FestivalCorner({ side, solar, couplet = false }: { side: "left" | "right"; solar: boolean; couplet?: boolean }) {
  return (
    <div className={`festival-atmosphere__corner festival-atmosphere__corner--${side}`}>
      {solar ? <>
        <i className="new-year-firework new-year-firework--gold" />
        <i className="new-year-firework new-year-firework--blue" />
        <i className="new-year-firework new-year-firework--rose" />
        <i className="new-year-firework new-year-firework--violet" />
      </> : <>
        <i className="tet-branch" />
        <i className="tet-lantern tet-lantern--large" />
        <i className="tet-lantern tet-lantern--small" />
        <i className="tet-envelope" />
        {couplet && <div className="tet-couplet">
          <div className="tet-couplet__text">{(side === "left" ? ["Tân", "niên", "như", "ý"] : ["Vạn", "sự", "cát", "tường"]).map(word => <span key={word}>{word}</span>)}</div>
        </div>}
      </>}
    </div>
  );
}

export function FestivalAtmosphere({ festival, theater }: { festival: FestivalArt; theater: boolean }) {
  return (
    <div className="festival-atmosphere" data-festival-art={festival} data-festival-theater={theater || undefined} aria-hidden="true">
      <div className="festival-atmosphere__wash" />
      {!theater && <>
        <FestivalCorner side="left" solar={festival === "new_year"} couplet={festival === "lunar_new_year"} />
        <FestivalCorner side="right" solar={festival === "new_year"} couplet={festival === "lunar_new_year"} />
        {particles.map((style, index) => <i className="festival-atmosphere__particle" key={index} style={style} />)}
      </>}
    </div>
  );
}

function NewYearFooter({ year }: { year: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (!("IntersectionObserver" in window)) {
      element.dataset.active = "true";
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      element.dataset.active = String(entry.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="festival-garland new-year-celebration new-year-footer" data-festival-art="new_year" data-festival-placement="footer" aria-hidden="true">
      <FestivalCorner side="left" solar />
      <div className="new-year-footer__wish">
        <strong>{year}</strong>
        <span>Thêm một năm, thêm những thước phim hay.</span>
      </div>
      <FestivalCorner side="right" solar />
    </div>
  );
}

function LunarNewYearScene({ placement }: { placement: "header" | "footer" }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || placement !== "footer") return;
    if (!("IntersectionObserver" in window)) {
      element.dataset.active = "true";
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      element.dataset.active = String(entry.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [placement]);
  return (
    <div ref={ref} className={`festival-garland tet-celebration tet-celebration--${placement}`} data-festival-art="lunar_new_year" data-festival-placement={placement}>
      {placement === "footer" && <FestivalCorner side="left" solar={false} />}
      <div className="tet-celebration__mark">
        <i className="tet-goat" data-tet-zodiac="goat" aria-hidden="true" />
        <div className="tet-celebration__text">
          <strong>Xuân Đinh Mùi</strong>
          <span>{placement === "header" ? "Chúc mừng năm mới 2027" : "An khang thịnh vượng · Vạn sự như ý"}</span>
        </div>
      </div>
      {placement === "footer" && <FestivalCorner side="right" solar={false} />}
    </div>
  );
}

export function FestivalGarland({ festival, placement }: { festival: FestivalArt; placement: "header" | "footer" }) {
  const solar = festival === "new_year";
  if (solar) {
    const year = vietnamNewYear();
    if (placement === "footer") return <NewYearFooter year={year} />;
    return (
      <div className="festival-garland new-year-celebration" data-festival-art={festival} data-festival-placement={placement}>
        <div className="new-year-celebration__mark">
          <strong>{year}</strong>
          <span>Chúc mừng năm mới</span>
          <NewYearCountdown year={year} />
        </div>
      </div>
    );
  }
  return <LunarNewYearScene placement={placement} />;
}


const homecomingLines = [
  "Đường về nhà là vào tim ta dẫu nắng mưa gần xa",
  "Thất bát, vang danh nhà vẫn luôn chờ ta (Ah)",
  "Đường về nhà là vào tim ta dẫu có muôn trùng qua",
  "Vật đổi, sao dời (Yeah) nhà vẫn luôn là nhà",
];

export function TetHomecoming() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (!("IntersectionObserver" in window)) {
      element.dataset.active = "true";
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      element.dataset.active = String(entry.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <section ref={ref} className="tet-homecoming" aria-label="Lời nhắn Tết Nguyên đán">
      <i className="tet-homecoming__flower tet-homecoming__flower--left" aria-hidden="true" />
      <i className="tet-homecoming__flower tet-homecoming__flower--right" aria-hidden="true" />
      <div className="tet-homecoming__content">
        <h2>Nhà là nơi để về</h2>
        <div className="tet-homecoming__lines" aria-label={homecomingLines.join(" ")}>
          {homecomingLines.map((line, i) => <span key={line} aria-hidden="true" style={{ "--line-delay": `${i * 5}s` } as CSSProperties}>{line}</span>)}
        </div>
        <p>Về ăn Tết thôi anh em ơiiiii!</p>
      </div>
    </section>
  );
}
