/* The work behind each job in `JOBS`: the homepage panel and the page it
   opens. Only what is already public or on the résumé; diagrams are
   illustrations, never real figures. */

export type Section = {
  id: string;
  /** Short name in the side index. */
  nav: string;
  title: string;
  /** Second, quieter line of the heading. */
  sub: string;
  fig: "screens" | "ai" | "batch" | "ring" | "hub" | "tenants" | "lanes" | "agents" | "endpoints" | "chain" | "ssr" | null;
  caption?: string;
  /** The product itself, shown above the diagram; the value is its caption. */
  shot?: string;
  problem: string;
  work: string;
  goal: string;
};

export type Case = {
  slug: string;
  /** Position in JOBS. */
  job: number;
  /** The homepage panel: "I am building" + the product, then what that means. */
  verb: "I am building" | "I built";
  made: string;
  behind: string;
  focus: string;
  /** "I work as …": how the page opens. */
  lead: string;
  about: string;
  fields: string[];
  product: string;
  sections: Section[];
};

export const CASES: Case[] = [
  {
    slug: "zanskar",
    job: 0,
    verb: "I am building",
    made: "Nubra",
    behind: "The backend of a trading platform.",
    focus: "Stocks, derivatives, IPOs and mutual funds. I work on orders, live prices and what happens after a trade.",
    lead: "I work as an analyst software engineer.",
    about: "On the backend of Nubra, a trading platform for stocks, derivatives, IPOs and mutual funds: orders, live prices and what happens after a trade.",
    fields: ["Fintech", "Stock markets", "Low-latency systems"],
    product: "Nubra, a trading platform",
    sections: [
      {
        id: "orders",
        nav: "Orders",
        title: "One tap on Buy, all the way to the exchange.",
        sub: "I own core backend modules of Nubra.",
        fig: "screens",
        caption: "Nubra on Google Play",
        problem:
          "An order touches many services before it is filled, and the trader’s portfolio has to agree with the exchange the whole way.",
        work:
          "Order management, portfolio tracking and real-time market feeds, plus the settlement side: eDIS, Early Pay-in and Pledge. Services exchange events through NATS JetStream, which stores them, and Python alerting watches them live.",
        goal: "Speed on the order path, without ever losing track of an order.",
      },
      {
        id: "prices",
        nav: "Live prices",
        title: "Live prices with ~60% less network overhead.",
        sub: "Many small messages became a few full ones.",
        fig: "batch",
        caption: "How batching saves traffic",
        problem: "Markets move constantly. Sent one by one, every price change carries its own wrapping, and the wrapping adds up.",
        work: "WebSocket pipelines in Go that collect market and trade data into batches and stream those to every client.",
        goal: "Less traffic for the same prices, and less work for the app that draws them.",
      },
      {
        id: "book",
        nav: "Order book",
        title: "An order book that reuses its memory.",
        sub: "Ring buffers, so the garbage collector has little to do.",
        fig: "ring",
        caption: "A ring buffer: old slots are written over",
        problem: "In Go, memory thrown away on a busy path has to be cleaned up later, and that shows in the slowest requests.",
        work: "Spread the order book over custom ring buffers that overwrite old entries instead of allocating new ones. I found where it mattered with Go’s profiler, pprof.",
        goal: "Steady response times when the market is busiest.",
      },
      {
        id: "exchanges",
        nav: "Exchanges",
        title: "Five outside systems, one platform.",
        sub: "I led the integrations end to end.",
        fig: "hub",
        caption: "What Nubra connects to",
        problem: "Exchanges, the depository, IPOs and mutual funds each come with their own API and rules, some over SOAP and some over open APIs.",
        work: "Integrated NSE, BSE, CDSL, IPO and mutual fund APIs into Nubra’s data and order flows.",
        goal: "One consistent way to trade, whatever is being bought.",
      },
      {
        id: "cloud",
        nav: "Nubra Cloud",
        title: "Trading strategies that run in the cloud.",
        sub: "Each user’s code stays in its own box.",
        shot: "Nubra Cloud: write a strategy, press Deploy",
        fig: "tenants",
        caption: "Every tenant is sealed off from the next",
        problem: "Users bring their own code. It has to run next to everyone else’s without seeing it, or reaching anything it shouldn’t.",
        work: "Built a multi-tenant platform in Go on Kubernetes. Strategies run in Firecracker and Kata Containers sandboxes, and Cilium eBPF controls what each tenant may reach on the network.",
        goal: "Strong isolation that still feels like pressing Run.",
      },
      {
        id: "ai",
        nav: "Nubra AI",
        title: "Say the strategy in plain words.",
        sub: "The agent looks at the market and builds it.",
        fig: "ai",
        caption: "Nubra AI, from Google Play",
        problem: "Building an options strategy by hand takes several screens and knowing the right terms.",
        work: "An agent built on OpenCode with custom skills. It calls trading tools over MCP to analyse markets and put strategies together.",
        goal: "Answers that can be trusted: LLM evals check the agent’s work.",
      },
    ],
  },
  {
    slug: "onefinnet",
    job: 1,
    verb: "I built",
    made: "Spot & Talent",
    behind: "The backend of a networking app and an AI hiring platform.",
    focus: "Faster Go services, an internal chatbot and better monitoring.",
    lead: "I was a software engineering intern.",
    about: "On the backend of Spot, a professional networking app, and Talent, an AI hiring platform: faster Go services, an internal chatbot and better monitoring.",
    fields: ["Networking", "AI hiring", "Go services"],
    product: "Spot, networking, and Talent, AI hiring",
    sections: [
      {
        id: "throughput",
        nav: "Throughput",
        title: "25% more requests through the same service.",
        sub: "Work that waited in line now runs side by side.",
        fig: "lanes",
        caption: "One at a time, then side by side",
        problem: "Requests spent time waiting for work that had nothing to do with them.",
        work: "Reworked request handling in Go around goroutines and channels, so independent work runs at the same time.",
        goal: "Higher throughput and shorter waits.",
      },
      {
        id: "chatbot",
        nav: "Chatbot",
        title: "An internal chatbot that cut manual tasks by 21%.",
        sub: "Go, with Azure AI Services.",
        fig: "agents",
        caption: "One question, several workflows at once",
        problem: "The team kept doing the same routine tasks by hand.",
        work: "Built a chatbot in Go on Azure AI Services that runs workflows in parallel for many people at once.",
        goal: "Less repetitive work, without a queue when everyone asks.",
      },
      {
        id: "monitoring",
        nav: "Monitoring",
        title: "Find the slow endpoint, then fix it.",
        sub: "Grafana, Prometheus and Loki.",
        fig: "endpoints",
        caption: "Finding the slow one",
        problem: "You can’t speed up what you can’t see.",
        work: "Improved metrics, logs and dashboards, used them to spot slow endpoints, and fixed the hot paths behind them.",
        goal: "Problems found by a chart, not by a user.",
      },
      {
        id: "frontend",
        nav: "Frontend",
        title: "And part of the frontend.",
        sub: "Next.js and Material UI.",
        fig: "screens",
        caption: "Spot on Google Play",
        problem: "New features needed both ends to move together.",
        work: "Contributed to the frontend architecture in Next.js with Material UI.",
        goal: "Fewer handovers between backend and frontend.",
      },
    ],
  },
  {
    slug: "modulus",
    job: 2,
    verb: "I built",
    made: "Ambill",
    behind: "The backend of a billing and finance platform.",
    focus: "Schemas and APIs for billing workflows, and a frontend that loads 30% faster.",
    lead: "I was a software engineering intern.",
    about: "On Ambill, a billing and finance platform: a new backend for its billing workflows and a faster frontend.",
    fields: ["Billing", "Finance automation", "Full stack"],
    product: "Ambill, a billing platform",
    sections: [
      {
        id: "backend",
        nav: "Backend",
        title: "A backend for billing.",
        sub: "Designed and built with FeathersJS and PostgreSQL.",
        fig: "chain",
        caption: "From the dashboard to the database",
        problem: "Invoices, customers and payments depend on each other, so the data has to stay consistent.",
        work: "Designed the schemas and built the REST APIs for billing and customer workflows, deployed on Google Cloud.",
        goal: "Billing records you can rely on.",
      },
      {
        id: "speed",
        nav: "Page speed",
        title: "Pages that load 30% faster.",
        sub: "React moved to Next.js, and rendering to the server.",
        fig: "ssr",
        caption: "What the browser waits for",
        problem: "The browser had to download and run the whole app before showing anything useful.",
        work: "Migrated the system from React to Next.js and moved rendering to the server, so pages arrive already drawn.",
        goal: "Something to read as soon as the page opens.",
      },
      {
        id: "dashboard",
        nav: "Dashboard",
        title: "The billing dashboard itself.",
        sub: "Typed, and comfortable on any screen.",
        fig: "screens",
        caption: "ambill.ai",
        problem: "Billing screens are dense, and still have to work at any size.",
        work: "Built responsive screens across the dashboard with TypeScript and Tailwind CSS.",
        goal: "A layout that holds up, and code that is safe to change.",
      },
    ],
  },
];
