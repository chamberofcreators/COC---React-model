import { Sheet } from "./modals";

/* Plain-language legal pages for the prototype. Honest demo labelling:
   these describe how the real Chamber will work; in this build OTP, Meta
   insights and payments are simulated and data stays in the prototype. */

export type LegalDoc = "privacy" | "terms" | "guidelines";

const DOCS: Record<LegalDoc, { title: string; updated: string; sections: [string, string][] }> = {
  privacy: {
    title: "Privacy Policy",
    updated: "Prototype version · December 2026",
    sections: [
      ["What this is", "Chamber connects creators and brands. OTP, insights and payments are simulated in this prototype."],
      ["What we collect", "Name, contact, city, category, language. Gender optional. Instagram insights only if linked; we never post for you."],
      ["What other members see", "Your card and chosen rates. Contact hidden until deal confirmation. Gender only if you show it."],
      ["What we never do", "No data selling. No pay-to-apply. No contact sharing for spam."],
      ["Your controls", "Profile → Privacy: visibility, contact, blocks, notifications. Download data or delete account anytime."],
      ["Payments", "Brand pays creator direct by UPI. 0% commission. Chamber does not take or pass on deal money."],
      ["Contact", "hello@chamberofcreators.in · Help & support in Profile."],
    ],
  },
  terms: {
    title: "Terms of Service",
    updated: "Prototype version · December 2026",
    sections: [
      ["The service", "Creators and brands discover, agree and track deals. Applying is free."],
      ["Your account", "Keep your password private. One person or business, one Chamber ID."],
      ["Deals and payment", "Brand pays creator direct by UPI, 0% commission, on the agreed payment date. Terms are recorded in the deal sheet. Chamber does not guarantee payment — agree an advance for first deals."],
      ["Chamber Membership", "Free packs: ₹0. Creators ₹149–₹299/mo; brands ₹499–₹999/mo, plus GST. Quarterly −10%, annual −20%. Never commission or deal guarantee. Cancel anytime. Checkout simulated."],
      ["Fair use", "No fake engagement, impersonation or harassment. Ratings must be real."],
      ["Content", "Creators own content. Brands get agreed usage only. Ads need explicit agreement."],
      ["Prototype note", "OTP, insights and checkout are simulated. Demo profiles are illustrative."],
      ["Contact", "hello@chamberofcreators.in"],
    ],
  },
  guidelines: {
    title: "Community Guidelines",
    updated: "Prototype version · December 2026",
    sections: [
      ["Be real", "Real identity, rates and audience. No bought engagement."],
      ["Be respectful", "No harassment or discrimination. Report and block anytime."],
      ["Honour the deal", "Deliver and pay as agreed. Message early if plans change."],
      ["No pay-to-apply", "Report anyone charging creators to apply."],
      ["Safety first", "Meet publicly where possible. Share your plan. Keep terms in the deal sheet."],
      ["Report", "In-app report/block, or hello@chamberofcreators.in."],
    ],
  },
};

export function LegalSheet({ doc, onClose }: { doc: LegalDoc; onClose: () => void }) {
  const d = DOCS[doc];
  return (
    <Sheet title={d.title} onClose={onClose}>
      <p className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">{d.updated}</p>
      <div className="mt-3 space-y-4 pb-2">
        {d.sections.map(([h, body], i) => (
          <section key={h} className="rise" style={{ animationDelay: `${i * 45}ms` }}>
            <h3 className="font-display text-[15px] font-bold">{h}</h3>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{body}</p>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
