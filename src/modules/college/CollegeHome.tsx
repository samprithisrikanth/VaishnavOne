import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ExternalLink,
  ImageOff,
  Mail,
  MapPin,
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
  return src && !failed ? (
    <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} />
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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (selected !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [selected]);
  const close = () => {
    dialog.current?.close();
    setSelected(null);
  };
  return (
    <>
      <section id="home" className="college-home-hero">
        <a className="college-hero-workspace" href="/workspace">
          Workspace <ArrowRight size={16} />
        </a>
        <div className="college-home-hero-inner">
          <img
            className="college-home-crest"
            src="/sdnb-college-logo.png"
            alt="SDNB Vaishnav College crest"
          />
          <p className="college-eyebrow">VaishnavOne · College gateway</p>
          <h1>
            {college.name} <span>(Autonomous)</span>
          </h1>
          <p>
            Empowering women through education, research and opportunity since
            1968.
          </p>
          <div className="college-hero-facts">
            <span>University of Madras</span>
            <span>NAAC A+ · 4th Cycle</span>
            <span>Cork Industries Charities Trust</span>
            <span>
              <MapPin size={15} /> Chromepet, Chennai – 600044
            </span>
          </div>
          <a href="#about" className="college-scroll">
            <ChevronDown size={17} /> Scroll to explore
          </a>
        </div>
      </section>
      <section
        id="about"
        className="college-section college-container college-home-about"
      >
        <div>
          <p className="college-eyebrow">Our institution</p>
          <h2>About Our College</h2>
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
        </div>
        <img
          className="college-about-photo"
          src="/sdnb-about-campus.png"
          alt="SDNB Vaishnav College campus overlooking the green field"
          loading="lazy"
        />
      </section>
      <section className="college-section college-tint">
        <div className="college-container">
          <p className="college-eyebrow">Our legacy</p>
          <h2>Founders and Leadership</h2>
          <div className="college-leadership-grid">
            {leaders.map((l) => (
              <article className="college-leader" key={l.name}>
                {l.image ? (
                  <CampusPhoto src={l.image} name={l.name} />
                ) : (
                  <div className="college-legacy-mark" aria-hidden="true">
                    <BookOpen size={25} />
                  </div>
                )}
                <div>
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
        <p className="college-eyebrow">Academic destinations</p>
        <h2>Explore Academic Programmes</h2>
        <div className="college-destination-grid">
          {destinations.map(
            ({ title, label, href, description, highlights, button }, i) => (
              <article
                key={title}
                className={"college-home-destination " + (i ? "industry" : "")}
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
          <p className="college-eyebrow">Campus life</p>
          <h2>Experience Our Campus</h2>
          <p>
            Explore the learning environment, infrastructure and facilities that
            enrich student life at SDNB Vaishnav College.
          </p>
          <div className="college-gallery college-home-gallery">
            {campus.map((g, i) => (
              <figure key={g.name}>
                {g.image ? (
                  <button
                    type="button"
                    className="college-gallery-button"
                    onClick={() => setSelected(i)}
                    aria-label={"Enlarge " + g.name}
                  >
                    <CampusPhoto src={g.image} name={g.name} />
                  </button>
                ) : (
                  <CampusPhoto name={g.name} />
                )}
                <figcaption>
                  {g.name}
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
          <h3 className="college-video-title">Campus experience</h3>
          <div className="college-video">
            <iframe
              title="SDNB Vaishnav College campus experience"
              src={college.video}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
          <a
            className="college-link"
            href="https://youtu.be/JbVYH0zuivs"
            target="_blank"
            rel="noreferrer"
          >
            Watch on YouTube <ExternalLink size={15} />
          </a>
        </div>
      </section>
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
          <img src="/sdnb-college-logo.png" alt="" loading="lazy" />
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
