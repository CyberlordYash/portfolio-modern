import type { StaticImageData } from "next/image";
import LogoZanskar from "@/public/zanskar.jpg";
import LogoOnefinnet from "@/public/onefinnet.png";
import LogoAmbill from "@/public/ambill.jpg";
import CertNism from "@/public/nism-equity-derivatives.png";
import CertGo from "@/public/go.jpg";
import CertWeb from "@/public/web.jpg";
import CertDsa from "@/public/dsa.jpg";
import CertNode from "@/public/node.jpg";
import CertAws from "@/public/aws.jpg";
import CertStock from "@/public/stock_foundation.png";
import CertClaude from "@/public/claude_code.png";
import CertLinux from "@/public/linux.png";

/* All homepage copy lives here; projects stay in data/index.tsx. */

export const EMAIL = "yashsachan321@gmail.com";

export const LINKS = {
  github: "https://github.com/CyberlordYash",
  linkedin: "https://www.linkedin.com/in/yashsachan321/",
  leetcode: "https://leetcode.com/u/yashsachan/",
  codechef: "https://www.codechef.com/users/cyberlordyash",
};

export type Job = {
  idx: string;
  company: string;
  short: string;
  logo: StaticImageData;
  /** Light end of the gradient on the company's name. */
  tint: string;
  role: string;
  location: string;
  period: string;
  current: boolean;
  summary: string;
  bullets: string[];
  link: { label: string; href: string } | null;
  tech: string[];
  /** The product, shown as the panel in the ride and linked from it; `img` is the film's first frame. */
  app: { img: string; film: string; href: string; cta: string };
};

export const JOBS: Job[] = [
  {
    idx: "01",
    company: "Zanskar Securities",
    short: "Zanskar",
    logo: LogoZanskar,
    tint: "#8fb4ff",
    role: "Analyst · Software Engineer",
    location: "Bengaluru, India",
    period: "Jul 2025 — Present",
    current: true,
    summary:
      "Building sub-millisecond order execution infrastructure for Nubra — an in-house fintech trading platform serving retail and institutional users.",
    bullets: [
      "Designed low-latency Golang services using advanced concurrency patterns — goroutines, channels, and worker pools — for high-frequency trading workloads.",
      "Built batch-based WebSocket pipelines that aggregate and stream market and trade data in real time, cutting network overhead and lifting client-side throughput.",
      "Used NATS JetStream for durable event streaming, and integrated Python alerting pipelines for live monitoring.",
      "Distributed the order book across custom ring-buffer structures, cutting GC pressure ~40% and P99 latency 35%, profiled with Go pprof.",
      "Integrated NSE, BSE, MF and IPO platforms over SOAP and Open APIs, enabling real-time data ingestion and order workflows.",
      "Engineered core Nubra modules — order management, portfolio tracking, real-time market feeds, plus eDIS, Early Pay-in and Pledge settlement flows.",
    ],
    link: { label: "nubra.io", href: "https://nubra.io" },
    tech: ["Golang", "NATS JetStream", "Kafka", "PostgreSQL", "Redis", "Kubernetes", "Python", "OpenTelemetry"],
    app: {
      img: "/work/nubra-poster.webp",
      film: "/work/nubra.mp4",
      href: "https://play.google.com/store/apps/details?id=com.zanskar.nubra&hl=en_IN",
      cta: "Nubra on Google Play ↗",
    },
  },
  {
    idx: "02",
    company: "Onefinnet",
    short: "Onefinnet",
    logo: LogoOnefinnet,
    tint: "#f2bf7a",
    role: "Software Engineering Intern",
    location: "Noida NCR, India",
    period: "Jan 2025 — Jun 2025",
    current: false,
    summary:
      "Worked across the stack — Next.js frontend and high-performance Golang backend — on a fintech platform under production load.",
    bullets: [
      "Contributed to the frontend architecture using Next.js and Material UI.",
      "Engineered high-performance Golang backend services using goroutines and channels for concurrent request handling — improving throughput 25% and reducing latency.",
      "Developed an internal chatbot with Go and Azure AI Services, using concurrency patterns for parallel workflow execution across multiple users, cutting manual tasks 21%.",
      "Enhanced observability with Grafana, Prometheus and Loki — identified slow endpoints and optimised hot paths.",
    ],
    link: { label: "onefinnet.com", href: "https://onefinnet.com/talent" },
    tech: ["Golang", "Next.js", "Material UI", "Azure AI", "Grafana", "Prometheus", "Loki"],
    app: {
      img: "/work/spot-poster.webp",
      film: "/work/spot.mp4",
      href: "https://play.google.com/store/apps/details?id=com.onefinnet.spot&hl=en_IN",
      cta: "Spot on Google Play ↗",
    },
  },
  {
    idx: "03",
    company: "Modulus Technologies",
    short: "Modulus",
    logo: LogoAmbill,
    tint: "#86dcbc",
    role: "Software Engineering Intern",
    location: "Remote",
    period: "Jul 2024 — Oct 2024",
    current: false,
    summary:
      "Modernised a billing management platform — front to back — for faster loads and a more robust data layer.",
    bullets: [
      "Migrated the billing management system from React to Next.js, reducing page load times 30%.",
      "Designed and implemented a backend architecture using PostgreSQL, FeatherJS and GCP.",
      "Built typed, responsive UI with TypeScript and Tailwind CSS across the billing dashboard.",
    ],
    link: { label: "ambill.ai", href: "https://www.ambill.ai/" },
    tech: ["Next.js", "React", "TypeScript", "Tailwind CSS", "FeathersJS", "PostgreSQL", "GCP"],
    app: {
      img: "/work/ambill-poster.webp",
      film: "/work/ambill.mp4",
      href: "https://www.ambill.ai/",
      cta: "Visit ambill.ai ↗",
    },
  },
];

/* Display names for the ride: the full titles are too long to set large. */
export const PROJECT_SHORT: Record<number, string> = {
  9: "OMS",
  8: "File Share",
  1: "Brain Bytes",
  2: "Flow Chat",
  3: "E-Bazaar",
  4: "My Drive",
};

export const AI_TOOLS = ["Claude Code", "Sub-agents", "MCP", "Skills", "Hooks", "RAG"];

export const AI_WORKFLOW = [
  { k: "Spec", v: "Plan before code" },
  { k: "Delegate", v: "Parallel sub-agents" },
  { k: "Ground", v: "Context, MCP, skills" },
  { k: "Verify", v: "Tests · benchmarks" },
  { k: "Review", v: "Every diff, by me" },
];

export const AI_TRACKS = [
  {
    label: "Retrieval & RAG",
    title: "Answers grounded in your own data.",
    body: "Embedding pipelines, hybrid search and re-ranking over Postgres and vector stores, so the model cites what you actually have.",
    stack: "pgvector · Qdrant · LangChain",
  },
  {
    label: "Agentic engineering",
    title: "Agents that plan and build, I own the review.",
    body: "Claude Code run as a harness: parallel sub-agents explore, plan and implement while every diff passes through me.",
    stack: "Claude Code · sub-agents · MCP",
  },
  {
    label: "LLMs in production",
    title: "Models wired into low-latency backends.",
    body: "Streaming inference behind Go services, with gRPC between them, events on NATS, and token cost and latency in Grafana.",
    stack: "Go · OpenAI API · NATS · Prometheus",
  },
];

export const CORE = [
  {
    name: "Go",
    label: "Primary language",
    desc: "My go-to for pretty much everything I ship. Trading engines, real-time pipelines, backend services. Goroutines make concurrency feel easy, and latency stays predictable even when things get busy.",
  },
  {
    name: "C++",
    label: "Performance language",
    desc: "What I reach for when every microsecond counts, like order books and memory-tight engines. It's also the language I learned to think in through competitive programming.",
  },
  {
    name: "Rust",
    label: "Systems language",
    desc: "I like it for the stuff where GC pauses just aren't okay. You get the speed without worrying about memory, and the compiler catches the nasty concurrency bugs before they ever run.",
  },
];

export const DOMAINS = [
  { label: "Languages", techs: ["Go", "C++", "Rust", "TypeScript", "Java", "Python"] },
  {
    label: "Infra & observability",
    techs: ["Google Cloud", "Docker", "Kubernetes", "Terraform", "Ansible", "Prometheus", "Grafana"],
  },
  { label: "Backend", techs: ["Node.js", "Spring Boot"] },
  { label: "Data & storage", techs: ["PostgreSQL", "MongoDB", "Redis"] },
  { label: "Messaging & streaming", techs: ["Kafka", "NATS"] },
  { label: "AI & retrieval", techs: ["RAG pipelines", "pgvector", "Qdrant", "LangChain", "OpenAI API"] },
  { label: "Frontend", techs: ["React", "Next.js", "Tailwind CSS"] },
];

export const FACTS = [
  { k: "Based", v: "Bengaluru, IN" },
  { k: "From", v: "Greater Noida, UP" },
  { k: "Timezone", v: "IST · UTC+5:30" },
  { k: "Focus", v: "Backend · HFT" },
  { k: "Status", v: "Open to work" },
];

export const RECOGNITION: { label: string; href?: string }[] = [
  { label: "LeetCode Guardian · 2200+", href: LINKS.leetcode },
  { label: "CodeChef 4★ · 1850+", href: LINKS.codechef },
  { label: "800+ algorithmic problems solved" },
  { label: "NDA SSB recommended · AIR 193" },
];

export type Cert = {
  title: string;
  issuer: string;
  category: string;
  year?: string;
  link?: string;
  image: StaticImageData;
};

// Years only where they are legible on the certificate itself.
export const CERTS: Cert[] = [
  { title: "Equity Derivatives — NISM Series VIII", issuer: "NISM", category: "Securities markets", year: "2026", image: CertNism },
  {
    title: "Multithreading with Go",
    issuer: "Udemy",
    category: "Concurrency",
    year: "2026",
    link: "https://www.udemy.com/certificate/UC-711ced98-8cc0-4890-b170-370d51230530/",
    image: CertGo,
  },
  {
    title: "Web Development Bootcamp",
    issuer: "Udemy",
    category: "Fullstack",
    year: "2024",
    link: "https://www.udemy.com/certificate/UC-aa9d5a25-078e-4695-8145-09cd3ea1caea/",
    image: CertWeb,
  },
  {
    title: "Data Structures & Algorithms",
    issuer: "Udemy",
    category: "Algorithms",
    link: "https://www.udemy.com/certificate/UC-4e3acd8c-5690-4074-90cf-c602419371d9/",
    image: CertDsa,
  },
  {
    title: "Backend Engineering with Node.js",
    issuer: "Udemy",
    category: "Backend",
    link: "https://www.udemy.com/certificate/UC-e1548ade-aca5-40b4-a66c-d17e7230dbcc/",
    image: CertNode,
  },
  {
    title: "AWS Cloud Practitioner",
    issuer: "AWS Credly",
    category: "Cloud",
    link: "https://www.credly.com/badges/6886e2d2-89d9-4d4d-9a77-717c94f1fcdc/linked_in?t=rxjfrq",
    image: CertAws,
  },
  {
    title: "The Complete Stock Foundation Course",
    issuer: "Udemy",
    category: "Equity markets",
    link: "https://www.udemy.com/certificate/UC-2f9fb887-0a0a-4793-a62b-5d0ec1b7b5a0/",
    image: CertStock,
  },
  {
    title: "Claude Code — The Practical Guide",
    issuer: "Udemy",
    category: "AI engineering",
    link: "https://www.udemy.com/certificate/UC-58a46e89-b0a3-44d9-8407-49ddf0fc05dc/",
    image: CertClaude,
  },
  {
    title: "Linux Administration Bootcamp",
    issuer: "Udemy",
    category: "Systems",
    link: "https://www.udemy.com/certificate/UC-c5843232-76c0-486e-84cf-968eb0e71745/",
    image: CertLinux,
  },
];

export const PHASES = [
  {
    title: "Architecture",
    body: "Scalable system design, database selection, and low-latency architectural planning before a line of it gets written.",
  },
  {
    title: "Development",
    body: "High-performance gRPC and REST APIs, cloud infrastructure, and distributed service integration.",
  },
  {
    title: "Optimisation",
    body: "Latency reduction, memory profiling, and stress testing for reliability at peak traffic.",
  },
  {
    title: "Deployment",
    body: "CI/CD automation, Kubernetes orchestration, and monitoring that catches problems before users do.",
  },
];
