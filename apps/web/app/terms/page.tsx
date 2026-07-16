export default function TermsPage() {
  return (
    <div className="min-h-screen px-6 py-20" style={{ background: '#131314' }}>
      <div className="max-w-3xl mx-auto">
        <a href="/" className="text-2xl font-black tracking-tighter font-headline text-zinc-100 inline-block mb-12">Z-Level</a>

        <h1 className="text-4xl font-black font-headline mb-4">Terms of Service</h1>
        <p className="text-zinc-500 text-sm mb-12">Last updated: April 6, 2026</p>

        <div className="space-y-8 text-zinc-400 text-sm leading-relaxed">
          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">1. Acceptance of Terms</h2>
            <p>By accessing or using Z-Level, you agree to be bound by these Terms of Service. If you do not agree to these terms, you may not use our services.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">2. Description of Service</h2>
            <p>Z-Level is an AI-powered platform that generates cinematic, depth-rich websites from text prompts. The service includes website generation, AI-powered editing, asset creation, and website publishing capabilities.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">3. Account & Credits</h2>
            <p>You must create an account to use Z-Level. You are responsible for maintaining the security of your account credentials. Our services operate on a credit-based system. Credits are purchased through our payment provider and are non-refundable once used. Unused credits do not expire. Each action (generation, editing, regeneration) consumes a specified number of credits.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">4. Payments</h2>
            <p>Payments are processed through Dodo Payments, our merchant of record. All prices are in USD unless otherwise stated. Dodo Payments handles tax calculation, collection, and remittance on our behalf. Refund requests for unused credit packs may be submitted within 14 days of purchase.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">5. Acceptable Use</h2>
            <p>You agree not to use Z-Level to generate content that is illegal, harmful, threatening, abusive, defamatory, or otherwise objectionable. You may not use the service to generate websites that impersonate others, distribute malware, or engage in phishing. We reserve the right to suspend accounts that violate these terms.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">6. Intellectual Property</h2>
            <p>You own the websites and content generated through Z-Level. You may use, modify, and distribute your generated content for any lawful purpose, including commercial use. The Z-Level platform, brand, and underlying technology remain the property of Z-Level.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">7. Published Sites</h2>
            <p>When you publish a site through Z-Level, it becomes publicly accessible at the provided URL. You are responsible for the content of your published sites. We reserve the right to unpublish sites that violate our acceptable use policy.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">8. Service Availability</h2>
            <p>We strive to maintain high availability but do not guarantee uninterrupted service. AI generation times may vary based on demand and complexity. We are not liable for delays or failures in generation caused by third-party service disruptions.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">9. Limitation of Liability</h2>
            <p>Z-Level is provided &quot;as is&quot; without warranties of any kind. We are not liable for any indirect, incidental, special, or consequential damages arising from your use of the service. Our total liability shall not exceed the amount you have paid us in the 12 months preceding the claim.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">10. Termination</h2>
            <p>You may delete your account at any time. We may suspend or terminate your account for violation of these terms. Upon termination, your published sites will be unpublished and your data will be deleted in accordance with our Privacy Policy.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">11. Changes to Terms</h2>
            <p>We may modify these terms at any time. Continued use of the service after changes constitutes acceptance of the new terms. Material changes will be communicated via email or in-app notification.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">12. Contact</h2>
            <p>For questions about these terms, contact us at <a href="mailto:legal@zlevel.ai" className="text-tertiary hover:underline">legal@zlevel.ai</a>.</p>
          </section>
        </div>
      </div>
    </div>
  )
}
