import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, GraduationCap } from 'lucide-react';
import { CollegeHome, CollegeFooter, CollegeHeader } from './CollegeHome';
import { DestinationLogo } from './DestinationLogo';
import { programmes } from './programmes';
import { faceprepSections, sdnbSections } from './campusContent';
import './college.css';

const faceprepCourses = '#/academics/faceprep/courses';
const sdnbCourses = '#/academics/sdnb/courses';
function CampusIntroduction({ industry = false, selectedCategory }: { industry?: boolean; selectedCategory?: string }) {
  const highlights = industry ? faceprepSections : sdnbSections;
  return <section className={'college-section college-container academic-intro ' + (industry ? 'academic-industry' : '')}>
    <a href="#academics" className="college-link"><ArrowLeft size={16}/> Academic destinations</a>
    <header className="academic-intro-header">
      <DestinationLogo industry={industry}/>
      <div>
        <p className="college-eyebrow">{industry ? 'Industry-integrated education' : 'College academic programmes'}</p>
        <h1>{industry ? 'FACEPrep Campus' : 'SDNB Campus'}</h1>
        <p className="academic-intro-tagline">{industry ? 'Where College Education Meets Industry Expectations' : 'Empowering Women Through Knowledge, Excellence and Opportunity'}</p>
      </div>
    </header>
    <div className="academic-intro-overview">
      {industry ? <>
        <p>FACEPrep Campus bridges academic learning and evolving industry requirements through selected undergraduate degrees offered in collaboration with <strong>Shrimathi Devkunvar Nanalal Bhatt Vaishnav College for Women (Autonomous)</strong>.</p>
        <p>The collaboration brings together the college's academic foundation and FACEPrep's practical, technology-driven approach through projects, mentoring, professional skill development and career preparation.</p>
      </> : <>
        <p><strong>Shrimathi Devkunvar Nanalal Bhatt Vaishnav College for Women (Autonomous)</strong> was established in 1968 in Chromepet, Chennai. Owned and managed by Cork Industries Charities Trust, the college is affiliated with the University of Madras and accredited with an A+ Grade by NAAC.</p>
        <p>Named after Shrimathi Devkunvar, the institution has grown into a multidisciplinary college offering undergraduate, postgraduate and research programmes dedicated to empowering women through education.</p>
      </>}
    </div>
    <h2 className="academic-section-title">{industry ? 'What Makes FACEPrep Different?' : 'The SDNB Experience'}</h2>
    <div className="academic-highlight-grid">
      {highlights.map(({ title, text }, index) => <article className="academic-highlight" key={title}>
        <span className="academic-highlight-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <h3>{title}</h3><p>{text}</p>
      </article>)}
    </div>
    <div className="academic-closing">
      <h2>{industry ? 'Our Academic Approach' : 'Learn. Explore. Research. Lead.'}</h2>
      <p>{industry ? 'FACEPrep-integrated programmes combine academic knowledge with practical application, supporting higher education, entrepreneurship and evolving career opportunities. The collaboration connects college education with professional expectations.' : 'Education at SDNB extends beyond earning a degree, encouraging students to discover their potential, embrace opportunities and contribute confidently to society.'}</p>
    </div>
    <CampusCourseList industry={industry} selectedCategory={selectedCategory}/>
  </section>;
}

function CampusCourseList({ industry, selectedCategory }: { industry: boolean; selectedCategory?: string }) {
  const courses = programmes.filter(p => p.industryIntegrated === industry);
  const categories = [...new Set(courses.map(p => p.category))];
  return <section id="campus-courses" className="campus-course-list" aria-label={industry ? 'FACEPrep courses' : 'SDNB courses'}>
    <h2>{industry ? 'FACEPrep' : 'SDNB'} courses</h2>
    <p>Expand a category to browse its programmes.</p>
    <div className="campus-course-groups">{categories.map((category, index) => {
      const entries = courses.filter(p => p.category === category);
      return <details key={category} id={'campus-category-' + index} open={selectedCategory ? selectedCategory === category : index === 0}>
        <summary><strong>{category}</strong><span>{entries.length} programmes</span></summary>
        <ul>{entries.map(p => <li key={p.id}>
          <a href={'#/programme/' + p.id}>{p.name} <ArrowRight size={15}/></a>
          {p.shifts?.length && <small>{p.shifts.length > 1 ? `Shifts ${p.shifts.join(', ')}` : `Shift ${p.shifts[0]}`}</small>}
          {p.status === 'proposed' && <small>Proposed – Subject to Approval</small>}
        </li>)}</ul>
      </details>;
    })}</div>
  </section>;
}
export function CollegeLanding() {
  const [hash, setHash] = useState(window.location.hash);
  const [route, queryString = ''] = hash.split('?');
  const selectedCategory = new URLSearchParams(queryString).get('category') ?? undefined;
  useEffect(() => {
    const change = () => setHash(window.location.hash);
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const detail = hash.startsWith('#/programme/') ? programmes.find(p => p.id === hash.slice(12)) : undefined;
  useEffect(() => {
    if (route === sdnbCourses || route === faceprepCourses) {
      const target = selectedCategory
        ? document.querySelector('.campus-course-groups details[open]')
        : document.getElementById('campus-courses');
      target?.scrollIntoView({ block: 'start' });
    } else if (hash.startsWith('#/')) window.scrollTo({ top: 0 });
    else if (hash) {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }, [hash, route, selectedCategory]);
  return <div className="college-site college-gateway">
    <a className="college-skip" href="#college-main" onClick={e => { e.preventDefault(); document.getElementById('college-main')?.focus(); }}>Skip to content</a>
    <CollegeHeader/>
    <main id="college-main" tabIndex={-1}>
    {route === '#/academics/sdnb' || route === sdnbCourses ? <CampusIntroduction selectedCategory={selectedCategory}/> : route === '#/academics/faceprep' || route === faceprepCourses ? <CampusIntroduction industry selectedCategory={selectedCategory}/> : detail ? <section className={'college-section college-container college-detail ' + (detail.industryIntegrated ? 'college-detail-industry' : detail.academicLevel === 'Ph.D.' ? 'college-detail-research' : '')}>
      <a className="college-link" href={(detail.industryIntegrated ? faceprepCourses : sdnbCourses) + '?category=' + encodeURIComponent(detail.category)}><ArrowLeft size={16}/> Back to courses</a>
      <header className="programme-detail-header">
        <p className="college-eyebrow">{detail.management}</p>
        <h1>{detail.name}</h1>
        <div className="college-tags"><span>{detail.category}</span><span>{detail.academicLevel}</span>{detail.shifts?.length ? <span>{detail.shifts.length > 1 ? `Shifts ${detail.shifts.join(', ')}` : `Shift ${detail.shifts[0]}`}</span> : detail.shift && <span>Shift {detail.shift}</span>}{detail.status === 'proposed' && <span className="proposed">Proposed – Subject to Approval</span>}</div>
      </header>
      <div className="programme-detail-grid">
        <section className="college-programme-description" aria-labelledby="programme-description-title">
          <h2 id="programme-description-title">{detail.academicLevel === 'Ph.D.' ? 'Research overview' : 'Course description'}</h2>
          <p>{detail.description || 'A course description is not yet available.'}</p>
          <p className="college-verification">Introductory overview. Exact curriculum may vary.</p>
        </section>
        <aside className="programme-facts">
          <h2>Programme details</h2>
          <dl><div><dt>Management</dt><dd>{detail.management}</dd></div>
          <div><dt>Academic level</dt><dd>{detail.academicLevel}</dd></div>
          <div><dt>Category</dt><dd>{detail.category}</dd></div>
          {detail.timing && <div><dt>Class timing</dt><dd>{detail.timing}</dd></div>}
          {detail.duration && <div><dt>Duration</dt><dd>{detail.duration}</dd></div>}
          {detail.eligibility && <div><dt>Eligibility</dt><dd>{detail.eligibility}</dd></div>}</dl>
        </aside>
      </div>
      {(detail.status === 'proposed' || detail.status === '2026 source') && <p className="programme-status-note">{detail.status === 'proposed' ? 'Proposed – Subject to Approval. Current admission status requires confirmation.' : 'Based on the 2026 admissions source. Confirm availability for the current cycle.'}</p>}
      {detail.industryIntegrated && <div className="programme-industry-note"><strong><GraduationCap size={18}/> Industry-integrated learning</strong><p>Offered jointly by SDNB Vaishnav College and industry partner FACEPrep. Certification and internship opportunities vary. Placements are not guaranteed.</p></div>}
    </section> : hash.startsWith('#/') ? <section className="college-section college-container"><h1>Programme not found</h1><a href="#academics">Explore academics</a></section> : <>
      <CollegeHome/>
    </>}
    </main>
    <CollegeFooter/>
  </div>;
}
