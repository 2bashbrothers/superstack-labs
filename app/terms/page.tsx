import type { Metadata } from "next";

import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "Terms governing your use of Super Stack Labs apps and services.",
};

const sections = [
  { id: "agreement", title: "Agreement to these terms" },
  { id: "services", title: "Our services" },
  { id: "eligibility", title: "Eligibility and your account" },
  { id: "acceptable-use", title: "Acceptable use" },
  { id: "payments", title: "Orders and payments" },
  { id: "intellectual-property", title: "Intellectual property" },
  { id: "third-party", title: "Third-party services" },
  { id: "disclaimers", title: "Disclaimers and liability" },
  { id: "termination", title: "Suspension and termination" },
  { id: "changes-law", title: "Changes and governing law" },
  { id: "contact", title: "Contact us" },
];

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-background px-5 py-16 text-foreground sm:px-8 sm:py-24">
      <article className="mx-auto max-w-3xl">
        <header className="mb-12 border-b border-border pb-8">
          <p className="mb-3 text-sm font-medium uppercase tracking-[0.16em] text-primary">
            Super Stack Labs
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Terms of Use
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            Effective date: December 9, 2026
          </p>
          <p className="mt-6 text-base leading-7 text-muted-foreground">
            These Terms of Use ("Terms") apply to your access to and use of the Super Stack Labs mobile applications, websites, and related services (together, the “Services”). By accessing or using the Services, you agree to these Terms. If you do not agree, do not use the Services.
          </p>
        </header>

        <nav aria-label="Terms sections" className="mb-12 rounded-lg border border-border bg-card p-6">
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
          <section aria-labelledby="agreement">
            <h2 id="agreement" className="mb-3 text-xl font-semibold text-foreground">Agreement to these terms</h2>
            <p>These Terms are an agreement between you and Super Stack Labs ("Super Stack Labs," "we," "us," or "our"). Additional terms may apply to particular features, orders, or services. If additional terms conflict with these Terms, the additional terms apply to that feature or service.</p>
          </section>

          <section aria-labelledby="services">
            <h2 id="services" className="mb-3 text-xl font-semibold text-foreground">Our services</h2>
            <p>The Services provide information about Super Stack Labs and may let you contact us, request or purchase services, access reports, or use other app features. Features may change, become unavailable, or differ by location. Information provided through the Services is for general informational purposes and is not professional, medical, or legal advice.</p>
          </section>

          <section aria-labelledby="eligibility">
            <h2 id="eligibility" className="mb-3 text-xl font-semibold text-foreground">Eligibility and your account</h2>
            <p>You must be at least 18 years old, or the age of legal majority where you live, to use the Services. You agree to provide accurate information and keep it current when you submit a request or create an account. You are responsible for activity under your account and for keeping your login credentials secure. Contact us promptly if you believe your account has been used without permission.</p>
          </section>

          <section aria-labelledby="acceptable-use">
            <h2 id="acceptable-use" className="mb-3 text-xl font-semibold text-foreground">Acceptable use</h2>
            <p>You may use the Services only in compliance with applicable laws and these Terms. You agree not to misuse or disrupt the Services; attempt unauthorized access; interfere with other users; introduce malicious code; submit information you are not authorized to provide; or use the Services to infringe another person’s rights.</p>
          </section>

          <section aria-labelledby="payments">
            <h2 id="payments" className="mb-3 text-xl font-semibold text-foreground">Orders and payments</h2>
            <p>Descriptions, availability, and prices for paid services are presented when you place an order and may change before an order is accepted. You authorize us and our payment processor to charge the payment method you provide for the displayed amount, including applicable taxes or fees. Payment processing may be subject to the processor’s own terms and privacy practices.</p>
            <p className="mt-3">Any scope, submission, cancellation, refund, or delivery conditions shown during an order or agreed separately with us also apply. Contact us if you have a question about an order or charge.</p>
          </section>

          <section aria-labelledby="intellectual-property">
            <h2 id="intellectual-property" className="mb-3 text-xl font-semibold text-foreground">Intellectual property</h2>
            <p>The Services and their content, including text, graphics, branding, software, and reports, are owned by Super Stack Labs or its licensors and are protected by applicable intellectual property laws. We grant you a limited, personal, non-exclusive, non-transferable, revocable right to use the Services for their intended purpose. You may not copy, modify, distribute, sell, or create derivative works from the Services or their content except as allowed by law or with our written permission.</p>
          </section>

          <section aria-labelledby="third-party">
            <h2 id="third-party" className="mb-3 text-xl font-semibold text-foreground">Third-party services</h2>
            <p>The Services may link to or rely on third-party services. We do not control and are not responsible for third-party services, content, or policies. Your use of those services may be governed by separate terms between you and the third party.</p>
          </section>

          <section aria-labelledby="disclaimers">
            <h2 id="disclaimers" className="mb-3 text-xl font-semibold text-foreground">Disclaimers and liability</h2>
            <p>To the extent permitted by law, the Services are provided “as is” and “as available,” without warranties of any kind, whether express, implied, or statutory. We do not guarantee uninterrupted, error-free, or secure operation. Nothing in these Terms excludes or limits a warranty or right that cannot legally be excluded or limited.</p>
            <p className="mt-3">To the extent permitted by law, Super Stack Labs will not be liable for indirect, incidental, special, consequential, or punitive damages, or loss of data, profits, or goodwill arising from or related to your use of the Services. To the extent permitted by law, our total liability for claims relating to the Services will not exceed the amount you paid us for the relevant service in the 12 months before the event giving rise to the claim. These limits do not apply where prohibited by law.</p>
          </section>

          <section aria-labelledby="termination">
            <h2 id="termination" className="mb-3 text-xl font-semibold text-foreground">Suspension and termination</h2>
            <p>You may stop using the Services at any time. We may suspend or end access to all or part of the Services if reasonably necessary to protect the Services or users, comply with law, or address a violation of these Terms. Terms that by their nature should continue after access ends will remain in effect.</p>
          </section>

          <section aria-labelledby="changes-law">
            <h2 id="changes-law" className="mb-3 text-xl font-semibold text-foreground">Changes and governing law</h2>
            <p>We may update these Terms by posting a revised version on this page and changing the effective date above. Changes apply from the date posted. Your continued use of the Services after an update means you accept the revised Terms. These Terms are governed by the laws of Ontario, Canada, and the applicable laws of Canada, without regard to conflict-of-law rules. Any mandatory consumer protections that apply where you live remain unaffected.</p>
          </section>

          <section aria-labelledby="contact">
            <h2 id="contact" className="mb-3 text-xl font-semibold text-foreground">Contact us</h2>
            <p>Questions about these Terms? Contact Super Stack Labs at <a className="text-primary underline underline-offset-4" href={`mailto:${site.email}`}>{site.email}</a>.</p>
            <p className="mt-3">Super Stack Labs<br />{site.address}</p>
          </section>
        </div>
      </article>
    </main>
  );
}
