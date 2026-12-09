import type { Metadata } from "next";

import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Superstack Analytical collects, uses, and protects information.",
};

const sections = [
  { id: "information-we-collect", title: "Information we collect" },
  { id: "how-we-use-information", title: "How we use information" },
  { id: "sharing", title: "How we share information" },
  { id: "retention-security", title: "Retention and security" },
  { id: "your-choices", title: "Your choices and rights" },
  { id: "children", title: "Children’s privacy" },
  { id: "international", title: "International visitors" },
  { id: "changes-contact", title: "Changes and contact" },
];

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-background px-5 py-16 text-foreground sm:px-8 sm:py-24">
      <article className="mx-auto max-w-3xl">
        <header className="mb-12 border-b border-border pb-8">
          <p className="mb-3 text-sm font-medium uppercase tracking-[0.16em] text-primary">
            Superstack Analytical
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Privacy Policy
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            Effective date: December 9, 2026
          </p>
          <p className="mt-6 text-base leading-7 text-muted-foreground">
            This Privacy Policy explains how Superstack Analytical ("Superstack," "we," "us," or "our") handles information when you use our mobile applications, websites, and related services (together, the “Services”).
          </p>
        </header>

        <nav aria-label="Privacy policy sections" className="mb-12 rounded-lg border border-border bg-card p-6">
          <h2 className="text-sm font-semibold">On this page</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {sections.map((section) => (
              <li key={section.id}>
                <a className="text-sm text-primary underline-offset-4 hover:underline" href={`#${section.id}`}>
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-10 text-[15px] leading-7 text-muted-foreground">
          <section aria-labelledby="information-we-collect">
            <h2 id="information-we-collect" className="mb-3 text-xl font-semibold text-foreground">Information we collect</h2>
            <p>We collect information you choose to provide, information needed to deliver a service you request, and limited technical information generated when you use the Services. The information depends on the features you use.</p>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li><strong className="text-foreground">Contact and order information:</strong> such as your name, email address, order details, selected testing services, and messages or notes you send us.</li>
              <li><strong className="text-foreground">Payment information:</strong> payments made through our website are handled by Stripe. We receive transaction and payment status details, but card information is entered directly with Stripe.</li>
              <li><strong className="text-foreground">Service and sample information:</strong> information you submit to request or receive laboratory services, such as sample identifiers and requested analyses.</li>
              <li><strong className="text-foreground">Device and usage information:</strong> our website may receive basic technical information, such as browser, device, and page interaction data, through hosting and analytics services.</li>
            </ul>
            <p className="mt-3">The mobile app may request additional information or device permissions when you use particular features. Where applicable, the app will explain the request at the point of use. We do not use the app to collect precise location, contacts, photos, or health data unless a feature clearly requests it and you choose to provide access.</p>
          </section>

          <section aria-labelledby="how-we-use-information">
            <h2 id="how-we-use-information" className="mb-3 text-xl font-semibold text-foreground">How we use information</h2>
            <p>We use information to provide and maintain the Services; respond to questions; manage requests, orders, and payments; prepare and deliver requested reports; protect the Services and prevent misuse; understand and improve how the website is used; and meet legal, accounting, and regulatory obligations.</p>
          </section>

          <section aria-labelledby="sharing">
            <h2 id="sharing" className="mb-3 text-xl font-semibold text-foreground">How we share information</h2>
            <p>We do not sell personal information. We share it only as needed to operate the Services, including with service providers that host our website, provide website analytics, process payments, or help us communicate with you. Those providers may process information under their own privacy terms.</p>
            <p className="mt-3">We may also disclose information if required by law, to protect rights and safety, to investigate fraud or security issues, or as part of a business transfer. We do not use personal information for third-party advertising.</p>
          </section>

          <section aria-labelledby="retention-security">
            <h2 id="retention-security" className="mb-3 text-xl font-semibold text-foreground">Retention and security</h2>
            <p>We keep information for as long as reasonably necessary to provide the Services, maintain business and laboratory records, resolve disputes, and meet legal obligations. Retention periods vary based on the type of information and why it was collected. We use reasonable safeguards designed to protect information, though no method of storage or transmission is completely secure.</p>
          </section>

          <section aria-labelledby="your-choices">
            <h2 id="your-choices" className="mb-3 text-xl font-semibold text-foreground">Your choices and rights</h2>
            <p>You may contact us to request access to, correction of, or deletion of personal information you have provided, subject to legal and operational recordkeeping requirements. Depending on where you live, you may have additional privacy rights. You can also limit device permissions through your device settings. To make a request, email <a className="text-primary underline underline-offset-4" href={`mailto:${site.email}`}>{site.email}</a>.</p>
          </section>

          <section aria-labelledby="children">
            <h2 id="children" className="mb-3 text-xl font-semibold text-foreground">Children’s privacy</h2>
            <p>The Services are intended for adults and are not directed to children under 13. We do not knowingly collect personal information from children under 13. If you believe a child has provided information to us, contact us and we will take appropriate steps to address it.</p>
          </section>

          <section aria-labelledby="international">
            <h2 id="international" className="mb-3 text-xl font-semibold text-foreground">International visitors</h2>
            <p>Superstack is based in Canada. If you use the Services from another country, your information may be processed in Canada or in other locations where our service providers operate, subject to applicable data protection laws.</p>
          </section>

          <section aria-labelledby="changes-contact">
            <h2 id="changes-contact" className="mb-3 text-xl font-semibold text-foreground">Changes and contact</h2>
            <p>We may update this Policy from time to time. We will post the updated version on this page and change the effective date above. For privacy questions or requests, contact us at <a className="text-primary underline underline-offset-4" href={`mailto:${site.email}`}>{site.email}</a>.</p>
            <p className="mt-3">Superstack Analytical<br />{site.address}</p>
          </section>
        </div>
      </article>
    </main>
  );
}
