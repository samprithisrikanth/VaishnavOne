import { descriptions, faceprepDescriptions } from './descriptions';

export type Programme = {
  id: string;
  name: string;
  management: 'SDNB Campus' | 'FACEPrep Programmes';
  academicLevel: 'UG' | 'PG' | 'Ph.D.';
  category: string;
  officialUrl?: string;
  shift?: 1 | 2;
  shifts?: Array<1 | 2>;
  timing?: string;
  status: 'listed' | 'proposed' | '2026 source';
  industryIntegrated: boolean;
  description?: string;
  duration?: string;
  eligibility?: string;
};

const official = 'https://www.sdnbvc.edu.in/';
const groups: { category: string; level: Programme['academicLevel']; entries: [string, string?][] }[] = [
  { category: 'Aided UG', level: 'UG', entries: [
    ['B.A. History and Tourism','about-the-department-b-a-history-and-tourism/'],['B.A. Economics','about-the-programme-5/'],['B.A. English','about-the-programme-8/'],['B.Sc. Mathematics','about-7/'],['B.Sc. Statistics','b-sc-statistics-aided/'],['B.Sc. Physics','b-sc-physics-aided/'],['B.Sc. Chemistry','b-sc-chemistry-aided/'],['B.Sc. Plant Biology and Plant Biotechnology','about-2/'],['B.Sc. Computer Science','b-sc-computer-science-aided/'],['B.Com General','about/']
  ] },
  { category: 'Self-Finance UG', level: 'UG', entries: [
    ['B.A. English','about-the-programme-13/'],['B.Sc. Computer Science','about-the-course-bsc-cs-sfs/'],['B.Sc. Computer Science with Cognitive Systems','about-the-programme-23/'],['B.Sc. Computer Science with Data Science','b-sc-computer-science-with-data-science-sfs/'],['B.Sc. Computer Science with Artificial Intelligence','b-sc-computer-science-with-artificial-intelligence-sfs/'],['B.Sc. Data Science and Artificial Intelligence'],['B.Sc. Visual Communication','b-sc-visual-communication-sfs/'],['B.Sc. Home Science – Clinical Nutrition and Dietetics','about-the-programme-16/'],['B.Sc. Psychology','about-the-programme-19/'],['Bachelor of Computer Application – B.C.A.','bachelor-of-application-b-c-a-sfs/'],['Bachelor of Business Administration – B.B.A.','bachelor-of-business-administration-bba-sfs/'],['B.Com General','about-5/'],['B.Com Corporate Secretaryship','about-the-programme-9/'],['B.Com Accounting and Finance','about-the-programme-10/'],['B.Com Honours','about-the-programme-7/'],['B.Com Information Systems Management','about-the-programme-12/'],['B.Com Banking and Insurance Management','about-the-programme/'],['B.Com Professional Accounting','about-the-programme-3/'],['B.Com Computer Application','about-the-programme-4/'],['B.B.A. Digital Marketing and Business Analytics','history-of-the-department-32/'],['B.Com Fintech and Artificial Intelligence','history-of-the-department-41/'],['B.B.A. Fashion Management','bba-fashion-management/'],['B.Com Investment Banking','b-com-investment-banking/'],['B.Sc. Computer Science with Cloud Computing','bsc-csc-with-cloud-computing/'],['B.Sc. Computer Science with Cyber Security'],['B.B.A. Airport and Airline Management','bba-airport-and-airline-management'],['B.Com Banking and Fintech','b-com-banking-and-fintech/'],['B.B.A. Tourism and Travel Management'],['B.Com Artificial Intelligence and Analytics'],['B.Sc. Artificial Intelligence and Machine Learning']
  ] },
  { category: 'Self-Finance PG', level: 'PG', entries: [
    ['M.A. Economics','about-the-programme-6/'],['M.A. English','about-the-programme-15/'],['M.A. Tamil','m-a-tamil-sfs/'],['M.A. Human Resource Management','m-a-human-resource-management-sfs/'],['M.Sc. Applicable Mathematics','m-sc-applicable-mathematics-sfs/'],['M.Sc. Biostatistics','m-sc-biostatistics-sfs/'],['M.Sc. Physics','m-sc-physics-sfs/'],['M.Sc. Chemistry','m-sc-chemistry-sfs/'],['M.Sc. Plant Biology and Plant Biotechnology','about-3/'],['M.Sc. Computer Science','m-sc-computer-science-sfs/'],['M.Sc. Home Science – Food Science Nutrition and Dietetics','about-the-programme-18/'],['M.Sc. Counseling Psychology','about-the-programme-20/'],['M.Com General','about-4/'],['M.Com Accounting and Finance','about-the-programme-11/'],['Master of Social Work – M.S.W.','master-of-social-work-msw-sfs/'],['M.B.A.'],['M.Sc. Data Science and Artificial Intelligence']
  ] },
  { category: 'Ph.D.', level: 'Ph.D.', entries: ['English','Mathematics','Statistics','Plant Biology and Plant Biotechnology','Physics','Computer Science','Commerce','Chemistry','Economics'].map(n => ['Ph.D. ' + n]) },
];
const campus: Programme[] = groups.flatMap(g => g.entries.map(([name, path], i) => ({
  id: 'sdnb-' + g.category.toLowerCase().replace(/[^a-z]/g,'') + '-' + (i + 1),
  name, management: 'SDNB Campus' as const, academicLevel: g.level, category: g.category,
  officialUrl: path ? official + path : undefined,
  description: descriptions[g.category]?.[i],
  status: g.category === 'Self-Finance UG' && i >= 27 ? 'proposed' as const : 'listed' as const,
  industryIntegrated: false,
})));
const industry: [string, string, Array<1 | 2>][] = [
  ['B.Sc. Computer Science with Artificial Intelligence','B.Sc.',[1, 2]],['B.Sc. Data Science and Artificial Intelligence','B.Sc.',[1]],
  ['B.Sc. Computer Science with Cloud Computing','B.Sc.',[2]],
  ['B.Com FinTech with Artificial Intelligence','B.Com',[1]],['B.Com Banking and FinTech','B.Com',[2]],
  ['B.B.A. Digital Marketing and Business Analytics','BBA',[1]],['B.B.A. Fashion Management','BBA',[2]],['B.B.A. Airport and Airline Management','BBA',[2]],
];
export const programmes: Programme[] = [...campus, ...industry.map(([name, category, shift], i): Programme => ({
  id: 'faceprep-' + (i + 1), name, category, shift: shift.length === 1 ? shift[0] : undefined, shifts: shift, management: 'FACEPrep Programmes', academicLevel: 'UG',
  timing: shift.map(value => `Shift ${value}: ${value === 1 ? '8:20 AM – 12:50 PM' : '1:00 PM – 5:30 PM'}`).join(' · '),
  status: '2026 source', industryIntegrated: true,
  description: faceprepDescriptions[i],
}))];
