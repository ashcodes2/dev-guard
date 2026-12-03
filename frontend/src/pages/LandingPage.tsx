import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CaretDown,
  CheckCircle,
  Cpu,
  Heartbeat,
  Pulse,
  ShieldCheck,
  WarningCircle,
  Wrench,
} from '@phosphor-icons/react';
import { LandingNav } from '../components/landing/LandingNav';
import { InfrastructureTopology3D } from '../components/landing/InfrastructureTopology3D';
import { ScrollReveal } from '../components/landing/ScrollReveal';
import { TaglineReveal } from '../components/landing/TaglineReveal';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

const CAPABILITIES = [
  {
    icon: Heartbeat,
    title: 'Periodic HTTP monitoring',
    description:
      'Probes registered endpoints at configurable intervals between 10 and 3600 seconds while recording latency and status codes',
  },
  {
    icon: WarningCircle,
    title: 'Consecutive failure detection',
    description:
      'Tracks repeated endpoint errors and opens structured incidents automatically once your failure threshold is reached',
  },
  {
    icon: Cpu,
    title: 'AI root cause investigation',
    description:
      'Analyzes incident summaries alongside recent check history to produce severity, impact, and troubleshooting steps',
  },
  {
    icon: ShieldCheck,
    title: 'Approval gated remediation',
    description:
      'Restricts execution to allowlisted safe actions and blocks any run until an operator explicitly approves it',
  },
  {
    icon: CheckCircle,
    title: 'Post execution verification',
    description:
      'Rechecks the affected endpoint immediately after remediation and provides rollback guidance if recovery fails',
  },
  {
    icon: Pulse,
    title: 'Supervised agent activity',
    description:
      'Coordinates evidence gathering, investigation, and planning with bounded retries and duplicate run protection',
  },
];

const PIPELINE_STEPS = [
  { step: '01', name: 'Monitor', detail: 'Probe registered HTTP endpoints on schedule' },
  { step: '02', name: 'Detect', detail: 'Open an incident after repeated failures' },
  { step: '03', name: 'Investigate', detail: 'Analyze telemetry for root cause and impact' },
  { step: '04', name: 'Approve', detail: 'Hold execution for explicit operator sign off' },
  { step: '05', name: 'Execute', detail: 'Run allowlisted recovery actions with timeouts' },
  { step: '06', name: 'Verify', detail: 'Recheck endpoint health and log audit history' },
];

const FAQ_ITEMS = [
  {
    question: 'Can DevGuard AI run destructive commands automatically',
    answer:
      'No. Execution is restricted to an explicit allowlist of safe Node.js actions such as health probes, failure counter resets, and monitoring pauses. Every plan starts in pending approval and is blocked with HTTP 409 until an operator approves it.',
  },
  {
    question: 'How does endpoint monitoring detect downtime',
    answer:
      'The background monitoring engine probes active services at their configured interval, records HTTP status codes and round trip latency in PostgreSQL, and opens an incident after consecutive failures reach the configured threshold.',
  },
  {
    question: 'What happens if post execution verification fails',
    answer:
      'After executing an approved action, DevGuard AI immediately rechecks the target service. If the endpoint remains unhealthy, the plan is marked unsuccessful and a rollback or manual recovery recommendation is recorded.',
  },
  {
    question: 'Which AI providers and models are supported',
    answer:
      'DevGuard AI supports OpenRouter and NVIDIA NIM through environment configuration. You can set your provider, base URL, and model identifier without modifying application code.',
  },
  {
    question: 'How are API routes and credentials protected',
    answer:
      'Protected routes support timing safe API key authentication, sliding window rate limiting, strict UUID parameter validation, parameterized PostgreSQL queries, and SSRF filtering that blocks cloud metadata addresses.',
  },
  {
    question: 'Can we run the entire stack locally with Docker',
    answer:
      'Yes. The repository includes a Docker Compose stack for PostgreSQL, the Express backend, and the React frontend, with automatic schema initialization and container health checks.',
  },
];

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#000000] text-white">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-[#000000] button-sm"
      >
        Skip to content
      </a>

      <LandingNav />

      <main id="landing-main">
        {/* 1. Hero */}
        <section className="mx-auto max-w-[1200px] px-4 pt-16 pb-16 md:px-8 md:pt-24 md:pb-24">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-6">
              <h1 className="heading-1 max-w-[680px] bg-gradient-to-r from-[#FFFFFF] to-[#9B9B9B] bg-clip-text text-transparent">
                Know what&apos;s broken.
                <br />
                Fix it with confidence.
              </h1>

              <p className="body-3 max-w-[680px] text-[#9B9B9B]">
                DevGuard AI monitors your services, detects downtime, investigates root causes, and
                runs approved recovery actions with automated health verification.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link to="/projects">
                  <Button variant="primary">
                    <span>Open workspace</span>
                    <ArrowRight size={16} />
                  </Button>
                </Link>
                <Link
                  to="/overview"
                  className="body-5 text-[#9B9B9B] transition-colors duration-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded px-2 py-2"
                >
                  View dashboard
                </Link>
              </div>

              <p className="font-mono caption-5 text-[#9B9B9B]">
                Built with React, Express, PostgreSQL, and approval gated recovery
              </p>
            </div>

            <div className="lg:col-span-6">
              <InfrastructureTopology3D />
            </div>
          </div>
        </section>

        {/* 2. Product Preview */}
        <section id="preview" className="mx-auto max-w-[1200px] px-4 py-16 md:px-8 md:py-20">
          <ScrollReveal>
            <div className="space-y-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="font-mono caption-4 text-[#9B9B9B]">Live console preview</p>
                  <h2 className="heading-4 mt-1 text-white">
                    Telemetry, investigation, and verification in one place
                  </h2>
                </div>
                <Badge tone="neutral">Sample telemetry</Badge>
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#272727] bg-[#181818] p-4 md:p-6 lg:grid-cols-12">
                {/* Left: Service Status & Checks */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="title-4 text-white">Demo Checkout API</span>
                        <Badge tone="degraded">Degraded</Badge>
                      </div>
                      <span className="font-mono tabular-nums caption-4 text-[#9B9B9B]">
                        99.42% uptime · 412 ms avg
                      </span>
                    </div>
                    <p className="font-mono caption-5 text-[#9B9B9B]">
                      https://checkout.internal.example/health · Interval 15s
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#272727] bg-[#1F1F1F] p-4 space-y-2">
                    <p className="caption-3 text-[#9B9B9B]">Recent probe sequence</p>
                    <div className="space-y-2 font-mono tabular-nums caption-5">
                      <div className="flex items-center justify-between rounded-lg border border-[#272727] bg-[#181818] px-3 py-2">
                        <span className="text-[#FCA5A5]">DOWN · HTTP 503</span>
                        <span className="text-[#9B9B9B]">418 ms · 16:04:12</span>
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-[#272727] bg-[#181818] px-3 py-2">
                        <span className="text-[#FCA5A5]">DOWN · HTTP 503</span>
                        <span className="text-[#9B9B9B]">407 ms · 16:04:27</span>
                      </div>
                      <div className="flex items-center justify-between rounded-lg border border-[#1B4332] bg-[#0D221A] px-3 py-2">
                        <span className="text-[#6EE7B7]">UP · HTTP 200 (Verified)</span>
                        <span className="text-[#6EE7B7]">28 ms · 16:06:45</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: AI Investigation + Approval */}
                <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-xl border border-[#272727] bg-[#1F1F1F] p-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="caption-3 text-white">AI investigation finding</span>
                      <Badge tone="critical">High severity</Badge>
                    </div>
                    <p className="body-6 text-[#E5E5E5]">
                      The Checkout API returned consecutive HTTP 503 responses, indicating upstream
                      dependency saturation or an unhealthy worker instance.
                    </p>
                    <ol className="space-y-2 pt-1">
                      <li className="caption-2 text-[#9B9B9B]">
                        1. Inspect application health and database pool saturation
                      </li>
                      <li className="caption-2 text-[#9B9B9B]">
                        2. Reset failure counter after upstream recovery confirms
                      </li>
                    </ol>
                  </div>

                  <div className="rounded-lg border border-[#272727] bg-[#131209] p-3 flex items-center justify-between gap-2">
                    <span className="caption-4 text-white">Approval required before execution</span>
                    <Wrench size={16} className="text-[#9B9B9B]" />
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 3. Problem -> Solution */}
        <section className="mx-auto max-w-[1200px] px-4 py-16 md:px-8 md:py-20">
          <ScrollReveal>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-[#272727] bg-[#181818] p-6 space-y-3">
                <p className="font-mono caption-4 text-[#9B9B9B]">Without DevGuard</p>
                <h2 className="heading-6 text-white">Fragmented alerts and manual guesswork</h2>
                <p className="body-6 text-[#9B9B9B]">
                  Teams jump between uptime dashboards, raw logs, and ad hoc scripts during an
                  outage. Unverified fixes leave engineers unsure whether the service actually
                  recovered.
                </p>
              </div>

              <div className="rounded-2xl border border-[#272727] bg-[#181818] p-6 space-y-3">
                <p className="font-mono caption-4 text-[#10B981]">With DevGuard AI</p>
                <h2 className="heading-6 text-white">Structured diagnosis and verified recovery</h2>
                <p className="body-6 text-[#9B9B9B]">
                  Probes, incidents, AI root cause analysis, and safe remediation plans share one
                  PostgreSQL audit trail, ending with an automatic post execution health check.
                </p>
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 4. Core Capabilities */}
        <section id="capabilities" className="mx-auto max-w-[1200px] px-4 py-16 md:px-8 md:py-20">
          <ScrollReveal>
            <div className="space-y-8">
              <div className="max-w-[680px] space-y-2">
                <p className="font-mono caption-4 text-[#9B9B9B]">Core capabilities</p>
                <h2 className="heading-4 text-white">
                  Built for reliable operations from probe to verification
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {CAPABILITIES.map((cap) => {
                  const Icon = cap.icon;
                  return (
                    <article
                      key={cap.title}
                      className="rounded-2xl border border-[#272727] bg-[#181818] p-6 space-y-3"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#272727] bg-[#1F1F1F]">
                        <Icon size={16} className="text-white" />
                      </div>
                      <h3 className="title-3 text-white">{cap.title}</h3>
                      <p className="body-6 text-[#9B9B9B]">{cap.description}</p>
                    </article>
                  );
                })}
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 5. How It Works */}
        <section id="how-it-works" className="mx-auto max-w-[1200px] px-4 py-16 md:px-8 md:py-20">
          <ScrollReveal>
            <div className="space-y-8">
              <div className="max-w-[680px] space-y-2">
                <p className="font-mono caption-4 text-[#9B9B9B]">How it works</p>
                <h2 className="heading-4 text-white">
                  Six controlled stages with a mandatory human gate
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {PIPELINE_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-[#272727] bg-[#181818] p-5 space-y-2"
                  >
                    <span className="font-mono tabular-nums caption-4 text-[#9B9B9B]">
                      {item.step}
                    </span>
                    <h3 className="title-3 text-white">{item.name}</h3>
                    <p className="body-6 text-[#9B9B9B]">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 6. Mandatory Tagline Reveal */}
        <TaglineReveal
          lines={[
            'Automated detection and analysis',
            'with explicit human approval',
          ]}
        />

        {/* 7. FAQ */}
        <section id="faq" className="mx-auto max-w-[1200px] px-4 py-16 md:px-8 md:py-20">
          <ScrollReveal>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4 space-y-2">
                <p className="font-mono caption-4 text-[#9B9B9B]">FAQ</p>
                <h2 className="heading-5 text-white">Security, approval, and monitoring</h2>
                <p className="body-6 text-[#9B9B9B]">
                  Operational answers grounded in the platform architecture
                </p>
              </div>

              <div className="lg:col-span-8 space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div
                      key={item.question}
                      className="rounded-2xl border border-[#272727] bg-[#181818]"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-4 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-2xl cursor-pointer"
                      >
                        <span className="title-4 text-white">{item.question}</span>
                        <CaretDown
                          size={16}
                          className={`shrink-0 text-[#9B9B9B] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isOpen ? 'rotate-180 text-white' : ''
                          }`}
                        />
                      </button>
                      {isOpen ? (
                        <div className="px-4 pb-4">
                          <p className="body-6 text-[#9B9B9B]">{item.answer}</p>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* 8. Final CTA */}
        <section className="mx-auto max-w-[1200px] px-4 py-16 md:px-8 md:py-24">
          <ScrollReveal>
            <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#272727] bg-[#181818] p-6 md:flex-row md:items-center md:p-10">
              <div className="max-w-[680px] space-y-2">
                <h2 className="heading-4 text-white">Start monitoring your services</h2>
                <p className="body-6 text-[#9B9B9B]">
                  Register a project, configure endpoint checks, and review every AI finding before
                  execution
                </p>
              </div>

              <Link to="/projects">
                <Button variant="primary">
                  <span>Open workspace</span>
                  <ArrowRight size={16} />
                </Button>
              </Link>
            </div>
          </ScrollReveal>
        </section>
      </main>

      {/* Footer */}
      <footer className="mx-auto max-w-[1200px] px-4 py-10 md:px-8">
        <div className="flex flex-col gap-6 rounded-2xl border border-[#272727] bg-[#181818] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={16} weight="bold" className="text-white" />
            <span className="title-4 text-white">DevGuard AI</span>
            <span className="caption-5 text-[#9B9B9B]">Autonomous SRE platform</span>
          </div>

          <div className="flex flex-wrap items-center gap-6 caption-2 text-[#9B9B9B]">
            <Link to="/projects" className="hover:text-white transition-colors duration-200">
              Workspace
            </Link>
            <Link to="/monitoring" className="hover:text-white transition-colors duration-200">
              Monitoring
            </Link>
            <Link to="/privacy" className="hover:text-white transition-colors duration-200">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-white transition-colors duration-200">
              Terms
            </Link>
            <a
              href="https://github.com/ashcodes2/dev-guard"
              target="_blank"
              rel="noreferrer"
              className="hover:text-white transition-colors duration-200"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
