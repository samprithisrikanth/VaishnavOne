import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ExternalLink,
  ImageOff,
  Mail,
  MapPin,
  Menu,
  Play,
  Phone,
  X,
} from "lucide-react";
import { college } from "./college";
import { DestinationLogo } from "./DestinationLogo";

const building = "/vaishnav-campus-building.png";
const campus = [
  { name: "College Building", image: building },
  ...[
    "Laboratories",
    "Library",
    "Hostel",
    "Indoor Stadium",
    "Auditorium",
    "Playground",
    "Canteen",
    "Instrumentation Room",
  ].map((name) => ({
    name,
    image: college.gallery.find((item) => item.name === name)?.image,
  })),
];
const leaders = [
  {
    name: "Shri Nanalal Bhatt",
    role: "Founder Chairman",
    image: "/sdnb-founder.png",
  },
  ...college.leadership,
];
const destinations = [
  {
    title: "SDNB Academic Programmes",
    label: "SDNB Courses",
    href: "#/academics/sdnb",
    description:
      "Explore programmes offered directly through Shrimathi Devkunvar Nanalal Bhatt Vaishnav College for Women, including Aided and Self-Finance undergraduate, postgraduate and research programmes.",
    highlights: [
      "Aided Programmes",
      "Self-Finance Programmes",
      "Undergraduate",
      "Postgraduate",
      "Ph.D.",
    ],
    button: "Explore SDNB Campus",
  },
  {
    title: "FACEPrep Industry-Integrated Programmes",
    label: "FACEPrep Courses",
    href: "#/academics/faceprep",
    description:
      "Discover industry-integrated degrees offered jointly by SDNB Vaishnav College and its industry partner FACEPrep, combining academic education with practical learning, emerging technologies, expert mentoring and career preparation.",
    highlights: [
      "Industry-integrated learning",
      "Next Gen AI",
      "Practical technology training",
      "Industry mentoring",
      "Certifications and internships",
    ],
    button: "Explore FACEPrep Campus",
  },
];

function CampusPhoto({ src, name }: { src?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return src && !failed ? (
    <div className="college-image-frame" aria-busy={!loaded}><img src={src} alt={name} loading="lazy" decoding="async" onLoad={() => setLoaded(true)} style={{ opacity: loaded ? 1 : 0 }} onError={() => setFailed(true)} /></div>
  ) : (
    <div
      className="college-photo-fallback"
      role="img"
      aria-label={name + " photograph unavailable"}
    >
      <ImageOff size={25} />
      <span>Photo unavailable</span>
    </div>
  );
}

export function CollegeHome({ onReset }: { onReset: () => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [playCampusFilm, setPlayCampusFilm] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const home = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [selected]);
  useEffect(() => {
    const root = home.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }),
      { threshold: 0.12, rootMargin: "0px 0px -36px 0px" },
    );
    root.querySelectorAll("[data-reveal]").forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);
  const close = () => {
    dialog.current?.close();
    setSelected(null);
  };
  return (
    <>
      <div className="college-home" ref={home}>
        <header className="college-home-nav">
          <div className="college-home-nav-inner">
            <a className="college-home-brand" href="#home" aria-label="SDNB Vaishnav College home">
              <img src="/sdnb-college-logo.png" alt="" />
              <span>SDNB Vaishnav College<small>For Women · Autonomous</small></span>
            </a>
            <nav className={"college-home-links " + (menuOpen ? "is-open" : "")} aria-label="Main navigation">
              <a href="#about" onClick={() => setMenuOpen(false)}>Our college</a>
              <a href="#academics" onClick={() => setMenuOpen(false)}>Academics</a>
              <a href="#leadership" onClick={() => setMenuOpen(false)}>Leadership</a>
              <a href="#campus" onClick={() => setMenuOpen(false)}>Campus life</a>
              <a className="college-home-workspace" href="/workspace">
                Open workspace <ArrowUpRight size={16} />
              </a>
            </nav>
            <button
              className="college-home-menu"
              type="button"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </header>
        <section id="home" className="college-home-hero">
          <div className="college-home-hero-inner">
            <div className="college-home-hero-copy">
              <p className="college-home-kicker"><span /> VaishnavOne · College gateway</p>
              <h1>
                A legacy of learning.<br />
                <span>A future of possibilities.</span>
              </h1>
              <p className="college-home-lead">
                Empowering women through education, research and opportunity since 1968.
              </p>
              <div className="college-home-hero-actions">
                <a className="college-home-primary" href="#academics">
                  Explore programmes <ArrowRight size={17} />
                </a>
                <a className="college-home-secondary" href="#about">
                  Discover our college <ChevronDown size={17} />
                </a>
              </div>
              <div className="college-hero-facts">
                <span>University of Madras</span>
                <span>NAAC A+ · 4th Cycle</span>
                <span><MapPin size={15} /> Chromepet, Chennai</span>
              </div>
            </div>
            <div className="college-home-hero-mark" aria-hidden="true">
              <img src="/sdnb-college-logo.png" alt="" />
              <span>Established<br /><strong>1968</strong></span>
            </div>
          </div>
          <a href="#about" className="college-home-scroll">
            <span>Scroll to explore</span><ChevronDown size={17} />
          </a>
        </section>
        <div className="college-home-stats college-container" aria-label="College at a glance" data-reveal>
          {college.stats.slice(0, 4).map(([value, label]) => (
            <div key={label}><strong>{value}</strong><span>{label}</span></div>
          ))}
        </div>
      <section
        id="about"
        className="college-section college-container college-home-about"
        data-reveal
      >
        <div>
          <p className="college-eyebrow">A place to find your path</p>
          <h2>Education with purpose. Opportunity without limits.</h2>
          <p>
            Shrimathi Devkunvar Nanalal Bhatt Vaishnav College for Women was
            established in 1968 with the generous donation of 10 acres of land
            by its late Founder Chairman Shri Nanalal Bhatt and a donation of ₹6
            lakhs by Cork Industries Charities Trust.
          </p>
          <p>
            Named after Smt. Devkunvar, the institution was the first women’s
            college in the then Kancheepuram District, Tamil Nadu.
          </p>
          <p>
            Since its establishment, the college has remained committed to
            empowering women through quality education, research, innovation and
            holistic development.
          </p>
          <a className="college-home-text-link" href="#academics">
            Find your academic destination <ArrowRight size={16} />
          </a>
        </div>
        <div className="college-home-about-visual">
          <img
            className="college-about-photo"
            src="/sdnb-about-campus.png"
            alt="SDNB Vaishnav College campus overlooking the green field"
            loading="lazy"
          />
          <div><strong>Since 1968</strong><span>Learning, leading and growing together</span></div>
        </div>
      </section>
      <section id="leadership" className="college-section college-tint">
        <div className="college-container">
          <div className="college-home-section-heading" data-reveal>
            <div><p className="college-eyebrow">Our legacy</p><h2>Guided by vision. Built on values.</h2></div>
            <p>Honouring the people and purpose behind a college community that has grown across generations.</p>
          </div>
          <div className="college-leadership-grid">
            {leaders.map((l) => (
              <article className="college-leader" key={l.name} data-reveal>
                {l.image ? (
                  <CampusPhoto src={l.image} name={l.name} />
                ) : (
                  <div className="college-legacy-mark" aria-hidden="true">
                    <BookOpen size={25} />
                  </div>
                )}
                <div className="college-leader-copy">
                  <p className="college-eyebrow">{l.role}</p>
                  <h3>{l.name}</h3>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section
        id="academics"
        className="college-section college-container college-home-academics"
      >
        <div className="college-home-section-heading" data-reveal>
          <div><p className="college-eyebrow">Academic destinations</p><h2>Choose a direction. Make it yours.</h2></div>
          <p>Explore academic programmes at SDNB Vaishnav College and industry-integrated learning with FACEPrep.</p>
        </div>
        <div className="college-destination-grid">
          {destinations.map(
            ({ title, label, href, description, highlights, button }, i) => (
              <article
                key={title}
                className={"college-home-destination " + (i ? "industry" : "")}
                data-reveal
              >
                <DestinationLogo industry={i === 1} />
                <p className="college-eyebrow">{label}</p>
                <h3>{title}</h3>
                <p>{description}</p>
                <div className="college-tags">
                  {highlights.map((h) => (
                    <span key={h}>{h}</span>
                  ))}
                </div>
                <a className="college-button" href={href} onClick={onReset}>
                  {button} <ArrowRight size={17} />
                </a>
              </article>
            ),
          )}
        </div>
      </section>
      <section id="campus" className="college-section college-tint">
        <div className="college-container">
          <div className="college-home-section-heading" data-reveal>
            <div><p className="college-eyebrow">Campus life</p><h2>Room to learn. Space to thrive.</h2></div>
            <p>Explore the learning environment, facilities and shared spaces that enrich student life.</p>
          </div>
          <div className="college-gallery college-home-gallery">
            {campus.map((g, i) => (
              <figure className="campus-gallery-card" key={g.name} data-reveal>
                {g.image ? (
                  <button
                    type="button"
                    className="college-gallery-button"
                    onClick={() => setSelected(i)}
                    aria-label={"Enlarge " + g.name}
                  >
                    <CampusPhoto src={g.image} name={g.name} />
                    <span className="college-gallery-glass-icon" aria-hidden="true"><ArrowUpRight size={17} /></span>
                  </button>
                ) : (
                  <CampusPhoto name={g.name} />
                )}
                <figcaption>
                  <span>{g.name}</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                  {!g.image && (
                    <a
                      className="college-garden-link"
                      href="https://www.sdnbvc.edu.in/green-initiatives/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Explore green initiatives <ExternalLink size={13} />
                    </a>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="college-home-video-feature" data-reveal>
            <div className="college-home-video-copy">
              <p className="college-home-video-eyebrow">A closer look</p>
              <h3>Campus experience</h3>
              <p>Step inside SDNB Vaishnav College and explore the spaces where learning and campus life come together.</p>
              <a
                className="college-home-video-link"
                href="https://youtu.be/JbVYH0zuivs"
                target="_blank"
                rel="noreferrer"
              >
                Watch the full film <ArrowUpRight size={17} />
              </a>
            </div>
            <div className="college-home-video-screen">
              <span className="college-home-video-badge">SDNB · Campus film</span>
              <div className="college-video">
                {playCampusFilm ? (
                  <iframe
                    title="SDNB Vaishnav College campus experience"
                    src={college.video + "?autoplay=1&rel=0"}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : (
                  <button
                    className="college-video-poster"
                    type="button"
                    onClick={() => setPlayCampusFilm(true)}
                    aria-label="Play SDNB Vaishnav College campus film"
                  >
                    <img src="https://img.youtube.com/vi/JbVYH0zuivs/maxresdefault.jpg" alt="" loading="lazy" />
                    <span className="college-video-play"><Play size={26} fill="currentColor" /></span>
                    <span className="college-video-poster-label">Watch campus film</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
      </div>
      <dialog
        ref={dialog}
        className="college-lightbox"
        onClose={() => setSelected(null)}
        aria-label="Campus photograph"
      >
        {selected !== null && (
          <>
            <button type="button" onClick={close} aria-label="Close photograph">
              <X size={20} />
            </button>
            <CampusPhoto
              key={selected}
              src={campus[selected].image}
              name={campus[selected].name}
            />
            <p>{campus[selected].name}</p>
          </>
        )}
      </dialog>
    </>
  );
}

export function CollegeFooter() {
  const map =
    "https://www.google.com/maps/place/SDNB+Vaishnav+College+For+Women/@12.955748,80.144945,13z";
  return (
    <footer className="college-footer">
      <div className="college-container college-footer-grid">
        <section className="college-footer-identity">
          <img src="/sdnb-college-logo.png" alt="" />
          <div>
            <h2>SDNB Vaishnav College for Women</h2>
            <p>Autonomous · Chennai</p>
            <a href={college.website} target="_blank" rel="noreferrer">
              Official college website <ExternalLink size={15} />
            </a>
          </div>
        </section>
        <section>
          <h3>
            <MapPin size={18} /> College contact
          </h3>
          <a href={map} target="_blank" rel="noreferrer">
            Vaishnava College Road, Shanthi Nagar,
            <br /> Chromepet, Chennai – 600 044,
            <br /> Tamil Nadu, India
          </a>
          <p>
            <Phone size={15} /> <a href="tel:+914422655450">+91 44 2265 5450</a>{" "}
            · Aided
          </p>
          <p>
            <Phone size={15} /> <a href="tel:+914422654976">+91 44 2265 4976</a>{" "}
            · Self Support
          </p>
          <p>
            <Mail size={15} />{" "}
            <a href="mailto:query@sdnbvc.edu.in">query@sdnbvc.edu.in</a>
          </p>
          <p>
            Placement ·{" "}
            <a href="mailto:placement2007.sdnbvc@gmail.com">
              placement2007.sdnbvc@gmail.com
            </a>
          </p>
        </section>
        <section>
          <h3>FACEPrep support</h3>
          <p>Industry partner contact</p>
          <p>
            <Mail size={15} />{" "}
            <a href="mailto:connect@faceprep.in">connect@faceprep.in</a>
          </p>
          <p>
            <Phone size={15} /> <a href="tel:+917904318695">+91 79043 18695</a>
          </p>
          <p>
            <MapPin size={15} /> No. 12, Lakshmi Nagar, Thottipalayam Pirivu,
            Avinashi Road, Coimbatore – 641014.
          </p>
        </section>
      </div>
      <div className="college-container college-footer-bottom">
        <span>
          © 2026 SDNB Vaishnav College for Women · All rights reserved
        </span>
        <a href="/workspace">
          Workspace <ArrowRight size={14} />
        </a>
      </div>
    </footer>
  );
}
