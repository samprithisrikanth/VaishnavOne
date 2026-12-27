export const college = {
  name: "Shrimathi Devkunvar Nanalal Bhatt Vaishnav College for Women",
  location: "Chromepet, Chennai – 600044",
  website: "https://www.sdnbvc.edu.in/",
  video: "https://www.youtube.com/embed/JbVYH0zuivs",
  stats: [
    ["1968", "Established"],
    ["10 acres", "Campus area"],
    ["7,019", "Students"],
    ["337", "Faculty members"],
    ["87+", "ICT-enabled classrooms"],
  ],
  programmeStats: [
    "10 aided UG",
    "20 self-finance UG",
    "16 self-finance PG",
    "5 M.Phil. programmes",
  ],
  vision:
    "Being a beacon of transformative education for women to traverse global milestones by embracing high personal values, cultural ethos and innovative leadership for a futuristic progress.",
  value:
    "Transforming every student into an intellectually competent, industry ready, morally upright, socially committed and spiritually inspired citizen.",
  mission: [
    "To nurture 21st century skills by a holistic and transformative educational curriculum.",
    "To promote a transdisciplinary sustainable ecosystem for quality research activities and societal outreach with global competence.",
    "To cultivate an entrepreneurial and innovation mindset to keep pace with new-age technology.",
    "To inculcate reflective and inclusive thoughts through Indian knowledge system.",
    "To practice universal harmony for self-reliance and mutual development.",
  ],
  leadership: [
    {
      name: "Smt. Mamta D. Bhatt",
      role: "Chairperson",
      image:
        "https://www.sdnbvc.edu.in/wp-content/uploads/2023/11/mamtabhat.png",
    },
    {
      name: "Shri. Nimish C. Tolia",
      role: "Secretary",
      image: "https://www.sdnbvc.edu.in/wp-content/uploads/2023/11/nimish.png",
    },
  ],
  gallery: [
    ["Laboratories", "2019/07/sdnb-lab.jpg"],
    ["Hostel", "2024/02/Hostel-New-1.png"],
    ["Indoor Stadium", "2019/06/sdnb-indoor-stadium-2.jpg"],
    ["Instrumentation Room", "2023/10/chromatography.png"],
    ["Auditorium", "2019/07/sdnb-auditorium.jpg"],
    ["Playground", "2025/05/GROUND-NEW.jpg"],
    ["Canteen", "2024/09/DSC1442.jpg"],
    [
      "RO Water Facility",
      "2023/04/WhatsApp-Image-2022-09-05-at-12.02.47-PM.jpeg",
    ],
    ["Library", "2025/05/IMG_6296-1024x683.jpg"],
  ].map(([name, path]) => ({
    name,
    image: "https://www.sdnbvc.edu.in/wp-content/uploads/" + path,
  })),
  features: [
    "Laptop-based practical learning",
    "Corporate-inspired classrooms",
    "Industry expert mentors",
    "Certification and internship opportunities",
    "Placement-focused learning",
  ],
};
