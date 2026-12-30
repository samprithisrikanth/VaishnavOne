import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Award,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  ImageOff,
  Mail,
  MapPin,
  Phone,
  Play,
  X,
} from "lucide-react";
import { college } from "./college";
import "./CollegeHome.css";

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
    title: "SDNB programmes",
    href: "#/academics/sdnb",
    logo: "/sdnb-college-logo.png",
    label: "Aided and Self-Finance",
    description: "Undergraduate, postgraduate and research programmes offered by the college.",
    button: "Browse SDNB programmes",
  },
  {
    title: "FACEPrep programmes",
    href: "#/academics/faceprep",
    logo: "/faceprep-campus-logo.png",
    label: "Industry-integrated degrees",
    description: "Undergraduate degrees that pair college study with practical technology training and mentoring.",
    button: "Browse FACEPrep programmes",
  },
] as const;

const collegeFacts = [
  { title: "Established in 1968", icon: CalendarDays },
  { title: "Affiliated to the University of Madras", icon: Building2 },
  { title: "NAAC A+ accreditation", icon: Award },
];

export function CollegeHeader() {
  return (
    <header className="gateway-header">
      <div className="college-container gateway-header-inner">
        <a href="#home" className="gateway-brand" aria-label="VaishnavOne home">
          <span className="gateway-crest"><img src="/sdnb-college-logo.png" alt="" width={40} height={40}/></span>
          <span><strong>VaishnavOne</strong><small>SDNB Vaishnav College</small></span>
        </a>
        <nav className="gateway-nav" aria-label="College navigation">
          <a href="#academics">Programmes</a>
          <a href="#campus">Campus</a>
          <a href="#about">About</a>
          <a href="#contact">Contact</a>
        </nav>
        <a href="/workspace" className="gateway-button gateway-primary">Workspace <ArrowRight size={16} aria-hidden="true"/></a>
      </div>
    </header>
  );
}

function CampusPhoto({ src, name }: { src?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    <img src={src} alt={name} loading="lazy" decoding="async" onError={() => setFailed(true)} />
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

export function CollegeHome() {
  const [selected, setSelected] = useState<number | "tour" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (selected !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [selected]);

  const close = () => {
    dialog.current?.close();
    setSelected(null);
  };

  const galleryCard = ({ name, image }: (typeof campus)[number], index: number) => (
    <figure key={name} className="gateway-gallery-card">
      {image ? (
        <button type="button" className="college-gallery-button" onClick={() => setSelected(index)} aria-label={"Enlarge " + name}>
          <CampusPhoto src={image} name={name} />
        </button>
      ) : <CampusPhoto name={name} />}
      <figcaption>{name}</figcaption>
    </figure>
  );

  return (
    <div className="gateway-home">
      <section id="home" className="college-container gateway-hero" aria-labelledby="gateway-title">
        <div className="gateway-hero-copy">
          <p className="gateway-location"><MapPin size={16} aria-hidden="true"/> {college.location}</p>
          <h1 id="gateway-title">SDNB Vaishnav College <span>for Women</span></h1>
          <p className="gateway-intro">An autonomous college offering undergraduate, postgraduate and research programmes in Chennai.</p>
          <div className="gateway-hero-actions">
            <a href="#academics" className="gateway-button gateway-primary">Explore programmes <ArrowRight size={17} aria-hidden="true"/></a>
            <a href="#campus" className="gateway-button gateway-secondary">Campus life <ChevronRight size={16} aria-hidden="true"/></a>
          </div>
        </div>
        <div className="gateway-hero-photo">
          <img src="/sdnb-about-campus.png" alt="SDNB Vaishnav College buildings and grounds" width={1268} height={667} fetchPriority="high" />
        </div>
      </section>

      <ul className="college-container gateway-facts" aria-label="College affiliations and accreditation">
        {collegeFacts.map(({ title, icon: Icon }) => <li key={title}><Icon size={20} aria-hidden="true"/><span>{title}</span></li>)}
      </ul>

      <section id="academics" className="college-container gateway-section" aria-labelledby="gateway-academics">
        <h2 id="gateway-academics">Academic programmes</h2>
        <div className="gateway-programmes">
          {destinations.map(({ title, href, logo, label, description, button }, index) => (
            <a key={href} href={href} className={"gateway-programme" + (index === 1 ? " gateway-programme-industry" : "")}>
              <div className="gateway-programme-head">
                <span className={"gateway-programme-logo" + (index === 1 ? " gateway-partner-logo" : " gateway-crest")}><img src={logo} alt="" loading="lazy" decoding="async"/></span>
                <span className="gateway-programme-type">{label}</span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="gateway-programme-link">{button} <ArrowRight size={16} aria-hidden="true"/></span>
            </a>
          ))}
        </div>
      </section>

      <section id="campus" className="gateway-campus" aria-labelledby="gateway-campus-title">
        <div className="college-container gateway-section">
          <div className="gateway-section-head">
            <h2 id="gateway-campus-title">Campus life</h2>
            <button type="button" className="gateway-button gateway-secondary" onClick={() => setSelected("tour")}>
              <Play size={15} aria-hidden="true"/> Campus tour
            </button>
          </div>
          <div className="gateway-gallery">{campus.slice(0, 3).map(galleryCard)}</div>
          <details className="gateway-more">
            <summary>More campus photos <ChevronDown size={18} aria-hidden="true"/></summary>
            <div className="gateway-gallery">
              {campus.slice(3).map((item, index) => galleryCard(item, index + 3))}
            </div>
            <a className="college-link" href="https://www.sdnbvc.edu.in/green-initiatives/" target="_blank" rel="noreferrer">Explore green initiatives <ExternalLink size={14} aria-hidden="true"/></a>
          </details>
        </div>
      </section>

      <section id="about" className="college-container gateway-section" aria-labelledby="gateway-about">
        <div className="gateway-about">
          <div>
            <h2 id="gateway-about">About the college</h2>
            <p>{college.name} was founded in 1968 with a 10-acre land donation from Founder Chairman Shri Nanalal Bhatt and support from Cork Industries Charities Trust. It was the first women’s college in the then Kancheepuram District.</p>
            <a className="college-link" href={college.website} target="_blank" rel="noreferrer">Official college website <ExternalLink size={14} aria-hidden="true"/></a>
          </div>
          <div className="gateway-leadership">
            <h3>College leadership</h3>
            <ul>
              {leaders.map(({ name, role, image }) => (
                <li key={name}><CampusPhoto src={image} name={name}/><span><strong>{name}</strong><small>{role}</small></span></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <dialog
        ref={dialog}
        className="college-lightbox gateway-lightbox"
        onClose={() => setSelected(null)}
        aria-label={selected === "tour" ? "Campus tour" : "Campus photograph"}
      >
        {selected !== null && <>
          <button type="button" onClick={close} aria-label={selected === "tour" ? "Close campus tour" : "Close photograph"}><X size={20}/></button>
          {selected === "tour" ? <>
            <div className="college-video">
              <iframe title="SDNB Vaishnav College campus experience" src={college.video} allow="encrypted-media; picture-in-picture" allowFullScreen/>
            </div>
            <a className="college-link" href="https://youtu.be/JbVYH0zuivs" target="_blank" rel="noreferrer">Watch on YouTube <ExternalLink size={15} aria-hidden="true"/></a>
          </> : <>
            <CampusPhoto key={selected} src={campus[selected].image} name={campus[selected].name}/>
            <p>{campus[selected].name}</p>
          </>}
        </>}
      </dialog>
    </div>
  );
}

export function CollegeFooter() {
  const map =
    "https://www.google.com/maps/place/SDNB+Vaishnav+College+For+Women/@12.955748,80.144945,13z";
  return (
    <footer id="contact" className="college-footer">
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
