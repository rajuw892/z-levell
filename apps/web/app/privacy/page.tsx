export default function PrivacyPage() {
  return (
    <div className="min-h-screen px-6 py-20" style={{ background: '#131314' }}>
      <div className="max-w-3xl mx-auto">
        <a href="/" className="text-2xl font-black tracking-tighter font-headline text-zinc-100 inline-block mb-12">Z-Level</a>

        <h1 className="text-4xl font-black font-headline mb-4">Privacy Policy</h1>
        <p className="text-zinc-500 text-sm mb-12">Last updated: April 6, 2026</p>

        <div className="space-y-8 text-zinc-400 text-sm leading-relaxed">
          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">1. Information We Collect</h2>
            <p>When you use Z-Level, we collect information you provide directly, including your name, email address, and payment information. We also collect data about how you use our services, such as prompts you submit, websites you generate, and your interaction with our platform.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">2. How We Use Your Information</h2>
            <p>We use your information to provide, maintain, and improve our services. This includes processing your prompts to generate websites, managing your account and credits, processing payments, and communicating with you about your account and updates to our services.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">3. Data Storage & Security</h2>
            <p>Your data is stored securely using industry-standard encryption. Generated websites, images, and associated assets are stored on our infrastructure. We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">4. Third-Party Services</h2>
            <p>We use third-party services to power our platform, including Google Cloud for AI processing, Supabase for authentication and data storage, and Dodo Payments for payment processing. These services have their own privacy policies governing the use of your information.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">5. Your Generated Content</h2>
            <p>You retain ownership of the websites and content generated through Z-Level. We do not claim any intellectual property rights over your generated outputs. However, we may use anonymized, aggregated data about usage patterns to improve our AI models and services.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">6. Cookies</h2>
            <p>We use essential cookies to maintain your session and authentication state. We do not use third-party tracking cookies for advertising purposes.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">7. Your Rights</h2>
            <p>You have the right to access, correct, or delete your personal information. You can export or delete your generated projects at any time through your dashboard. To request deletion of your account and all associated data, contact us at privacy@zlevel.ai.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">8. Changes to This Policy</h2>
            <p>We may update this privacy policy from time to time. We will notify you of any material changes by posting the new policy on this page and updating the &quot;Last updated&quot; date.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-zinc-100 mb-3">9. Contact</h2>
            <p>If you have questions about this privacy policy or your personal data, contact us at <a href="mailto:privacy@zlevel.ai" className="text-tertiary hover:underline">privacy@zlevel.ai</a>.</p>
          </section>
        </div>
      </div>
    </div>
  )
}
