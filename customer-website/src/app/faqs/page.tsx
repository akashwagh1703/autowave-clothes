import { pageMeta } from "@/lib/store"
import PageHeader from "@/components/PageHeader"

export const generateMetadata = () => pageMeta("/faqs", { title: "FAQs", description: "Answers about AutoWave Clothes nightwear, prices, delivery and returns." })

const FAQS = [
  ["Who is AutoWave Clothes for?", "AutoWave Clothes sells nightwear for women, girls and kids."],
  ["What is the price range?", "Published products are priced from ₹399 to ₹1,599 per piece."],
  ["How do I log in?", "Login with Google, email and password, or a 10-digit Indian mobile number and OTP. Checkout also needs a verified Indian mobile number."],
  ["How do I place an order?", "Add nightwear to your cart, log in, verify your mobile number if asked, and confirm the order. The full payable amount is shown at checkout."],
  ["How long does delivery take?", "Usually 3-7 days after dispatch. Timing depends on destination and courier availability."],
  ["Can I return nightwear?", "Return-eligible unused items can be requested within 7 days of delivery. See the return policy."],
  ["Can I cancel an order?", "An order can be cancelled before it is dispatched from Account or by contacting customer care with the order number."],
]

export default function Page() {
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map(([question, answer]) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  }

  return (
    <div className="aw-page max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <PageHeader kicker="Help" title="FAQs" subtitle="Quick answers about shopping AutoWave Clothes nightwear." />
      <div className="aw-faq space-y-3">
        {FAQS.map(([question, answer]) => (
          <details key={question} className="aw-fade-up">
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </div>
  )
}
