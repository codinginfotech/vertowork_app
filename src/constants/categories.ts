// ── ALL CATEGORIES & SUBCATEGORIES ────────────────────────────
// Single source of truth for the job / service category taxonomy. Post-page and
// the service form both read from here so a listing filed under one always maps
// to the other.
export const CATEGORIES: Record<string, string[]> = {
  "Development & IT": [
    "Web Development", "Mobile App Development (iOS)", "Mobile App Development (Android)",
    "Full Stack Development", "Frontend Development", "Backend Development",
    "WordPress Development", "Shopify Development", "E-Commerce Development",
    "Game Development", "Desktop App Development", "Browser Extension Development",
    "API Development & Integration", "Cloud & DevOps", "Database Administration",
    "Cybersecurity & Penetration Testing", "QA & Software Testing",
    "Blockchain & Web3 Development", "AI / ML Development", "Data Science & Analytics",
    "Scripting & Automation", "IT Support & Networking", "AR / VR Development",
    "Embedded Systems & IoT", "Other Development & IT",
  ],
  "Design & Creative": [
    "UI / UX Design", "Graphic Design", "Logo & Brand Identity", "Illustration",
    "Motion Graphics & Animation", "Video Editing", "3D Modeling & Rendering",
    "Product Design", "Print Design", "Social Media Design",
    "Presentation Design (PowerPoint / Pitch Deck)", "Banner & Ad Design",
    "Packaging Design", "Photography", "Photo Editing & Retouching", "Fashion Design",
    "Interior Design", "Architecture & Floor Plans", "Character Design", "NFT Art",
    "Other Design & Creative",
  ],
  "Sales & Marketing": [
    "Digital Marketing Strategy", "Search Engine Optimization (SEO)",
    "Search Engine Marketing (SEM / Google Ads)", "Social Media Marketing",
    "Social Media Management", "Content Marketing", "Email Marketing",
    "Influencer Marketing", "Affiliate Marketing", "Lead Generation", "Market Research",
    "Brand Strategy", "Public Relations (PR)", "Sales Copywriting",
    "Facebook & Instagram Ads", "LinkedIn Marketing", "YouTube Marketing",
    "App Store Optimization (ASO)", "E-Commerce Marketing", "Marketing Automation",
    "Other Sales & Marketing",
  ],
  "Writing & Translation": [
    "Article & Blog Writing", "Copywriting", "Technical Writing", "SEO Writing",
    "Creative Writing", "Ghostwriting", "Proofreading & Editing",
    "Resume & Cover Letter Writing", "Academic Writing", "Grant Writing", "Scriptwriting",
    "Email & Newsletter Writing", "Product Description Writing", "Legal Writing",
    "Translation (English ↔ Hindi)", "Translation (English ↔ Spanish)",
    "Translation (English ↔ French)", "Translation (English ↔ Arabic)",
    "Translation (English ↔ German)", "Translation (Other Languages)",
    "Transcription", "Subtitling & Captioning", "Other Writing & Translation",
  ],
  "Finance & Accounting": [
    "Bookkeeping", "Accounting", "Tax Preparation & Filing", "Financial Analysis",
    "Financial Modeling", "Payroll Management", "Auditing", "Business Valuation",
    "Investment Research", "GST & Compliance", "CFO Services",
    "QuickBooks / Tally / Zoho Books", "Invoice & Billing Management",
    "Other Finance & Accounting",
  ],
  "Business & Consulting": [
    "Business Strategy", "Startup Consulting", "Operations Management",
    "Project Management", "Product Management", "Human Resources (HR)",
    "Recruitment & Talent Acquisition", "Legal Consulting", "Compliance & Regulatory",
    "Supply Chain & Logistics", "Business Plan Writing", "Process Improvement",
    "Customer Support Setup", "Virtual Assistant", "Data Entry", "CRM Setup & Management",
    "Other Business & Consulting",
  ],
  "Engineering & Architecture": [
    "Civil Engineering", "Structural Engineering", "Mechanical Engineering",
    "Electrical Engineering", "Chemical Engineering", "CAD Design", "PCB Design",
    "3D Printing & Prototyping", "Architectural Design", "Interior Architecture",
    "Landscape Architecture", "Construction Management", "Environmental Engineering",
    "Other Engineering & Architecture",
  ],
  "Education & Training": [
    "Online Tutoring", "Curriculum Development", "E-Learning Content Creation",
    "Course Design (Video / LMS)", "Language Teaching", "Coding Bootcamp / Teaching",
    "Test Prep (IELTS, GMAT, SAT etc.)", "Corporate Training", "Educational Consulting",
    "Other Education & Training",
  ],
  "Legal": [
    "Contract Drafting & Review", "Legal Research", "Intellectual Property (IP)",
    "Trademark Registration", "Privacy Policy & Terms & Conditions",
    "Company Incorporation", "Employment Law", "Immigration Law", "Litigation Support",
    "Other Legal",
  ],
  "Data & Analytics": [
    "Data Entry & Cleaning", "Data Analysis", "Data Visualization",
    "Business Intelligence (BI)", "Power BI / Tableau", "Excel & Google Sheets",
    "Web Scraping", "Database Design", "Statistical Analysis",
    "Survey Design & Analysis", "Other Data & Analytics",
  ],
  "Music & Audio": [
    "Music Composition", "Song Writing", "Audio Editing & Mixing", "Podcast Production",
    "Voice Over", "Sound Design", "Audio Transcription", "Jingle Production",
    "Other Music & Audio",
  ],
  "Video & Animation": [
    "Video Editing", "Explainer Videos", "Whiteboard Animation", "2D Animation",
    "3D Animation", "Intro / Outro Creation", "Video Ads", "Corporate Video Production",
    "Drone Videography", "Other Video & Animation",
  ],
  "Customer Service": [
    "Customer Support (Chat / Email)", "Call Center & Telemarketing",
    "Technical Support", "Community Management", "Order Fulfillment Support",
    "CRM Data Management", "Other Customer Service",
  ],
  "Health & Wellness": [
    "Fitness & Nutrition Coaching", "Mental Health Counseling", "Medical Writing",
    "Telemedicine Consulting", "Healthcare IT", "Other Health & Wellness",
  ],
  "Gaming": [
    "Game Design & Concept Art", "Game Development (Unity)", "Game Development (Unreal Engine)",
    "2D Game Art & Assets", "3D Game Characters & Modeling", "Game Testing & QA",
    "Game Mechanics & Balancing", "Blockchain Game Development",
  ],
  "Blockchain & Crypto": [
    "Smart Contract Development (Solidity)", "Web3 & DApp Development",
    "Ethereum & EVM Development", "Binance Smart Chain Development",
    "Solana & Rust Development", "NFT Marketplace Development", "DeFi & Token Development",
    "Cryptocurrency Exchange Scripts", "White Paper & Crypto Writing",
  ],
  // ── "Other" category — user types their own subcategory ──
  "Other": [],
};

export const CATEGORY_NAMES = Object.keys(CATEGORIES);
