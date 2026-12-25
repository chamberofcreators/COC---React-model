/* Tip of the Day catalog — one tip per IST day, date-seeded rotation.
   Categories interleave so consecutive days always switch topic.
   Minimal text: short title, one or two lines, one thing to try. */

export type DailyTip = {
  category: string;
  title: string;
  body: string;
  toolId: string; // free tool to try, "" for none
};

const CREATOR: DailyTip[] = [
  { category: "Creator growth", title: "Pin your best local result", body: "Brands hire proof, not promises. Pin the post with real local views or sales.", toolId: "mediakit" },
  { category: "Creator growth", title: "Reply within one hour", body: "Fast replies win gigs. Most brands pick the first good answer, not the last.", toolId: "" },
  { category: "Creator growth", title: "Show your area in your bio", body: "“Indiranagar · Kannada + English” beats a long bio. Nearby brands search by area.", toolId: "portfolio" },
  { category: "Creator growth", title: "Post one behind-the-scenes a week", body: "Shops trust creators they can picture working. Show the shoot, not only the result.", toolId: "caption" },
  { category: "Creator growth", title: "Ask for the next gig before posting", body: "While the brand is excited, ask: “Same time next month?” Retainers start there.", toolId: "pitch" },
  { category: "Creator growth", title: "Keep three samples ready", body: "One reel, one photo set, one design. Send your C-Card link, not ten attachments.", toolId: "mediakit" },
];

const BRAND: DailyTip[] = [
  { category: "Brand growth", title: "Hire within 3 km first", body: "A nearby creator's audience walks in. City-wide reach rarely does.", toolId: "budget" },
  { category: "Brand growth", title: "One offer, one creator, one week", body: "Small test first. Scale only what brought customers through the door.", toolId: "briefgen" },
  { category: "Brand growth", title: "Put the offer in the first 2 seconds", body: "“₹499 thali, this weekend only” — price and deadline up front, always.", toolId: "poster" },
  { category: "Brand growth", title: "Reply to every comment that day", body: "The reel brings questions. Your replies turn them into bookings.", toolId: "whatsapp" },
  { category: "Brand growth", title: "Reuse the best reel in-store", body: "Play it on the counter screen and pin it on Google. One shoot, three uses.", toolId: "reviewqr" },
  { category: "Brand growth", title: "Book festival creators early", body: "Good local creators fill up 3–4 weeks before festivals. Post the gig now.", toolId: "calendar" },
];

const TOOL: DailyTip[] = [
  { category: "Tool hack", title: "Price before you pitch", body: "Run the Rate Calculator first. A clear number makes every negotiation shorter.", toolId: "rate" },
  { category: "Tool hack", title: "Invoice the same day", body: "Same-day invoices get paid faster. Send it while the work is fresh.", toolId: "invoice" },
  { category: "Tool hack", title: "Review QR on every table", body: "Happy customers scan in the moment. Print the stand, place it at billing.", toolId: "reviewqr" },
  { category: "Tool hack", title: "Brief in 5 lines", body: "What, where, when, budget, deadline. Clear briefs get better applicants.", toolId: "briefgen" },
  { category: "Tool hack", title: "Poster from your phone photo", body: "One good photo + one offer line. Print A4 for the window today.", toolId: "poster" },
  { category: "Tool hack", title: "WhatsApp templates save an hour", body: "Save replies for price, location and timings. Paste, don't retype.", toolId: "whatsapp" },
];

const PRICING: DailyTip[] = [
  { category: "Pricing", title: "Quote the bundle, not the hour", body: "“1 reel + 2 stories, ₹4,500” is easier to say yes to than hourly maths.", toolId: "rate" },
  { category: "Pricing", title: "50% advance, always", body: "Half to book the date, half on posting. Serious brands respect it.", toolId: "agreement" },
  { category: "Pricing", title: "Barter needs a cash part", body: "Free food doesn't pay rent. Barter + cash keeps both sides serious.", toolId: "rate" },
  { category: "Pricing", title: "Usage rights are extra", body: "Posting is one price. Ads and hoardings are another. Write it down.", toolId: "agreement" },
  { category: "Pricing", title: "Raise rates after 3 happy clients", body: "Three paid gigs with good ratings = proof. Next quote goes up 15%.", toolId: "earnings" },
  { category: "Pricing", title: "Compare before you hire", body: "Shortlist three creators, compare price and local reach side by side.", toolId: "compare" },
];

const SAFETY: DailyTip[] = [
  { category: "Safety", title: "Keep chat inside Chamber", body: "Terms in writing protect both sides. Move to WhatsApp after the deal.", toolId: "" },
  { category: "Safety", title: "Never pay to apply", body: "Real gigs never charge creators. Report anyone who asks.", toolId: "" },
  { category: "Safety", title: "Contact unlocks after confirmation", body: "Phone and email stay masked until the deal is confirmed. That's by design.", toolId: "" },
  { category: "Safety", title: "First deal? Take an advance", body: "New client: 50% advance direct by UPI, balance on delivery. 0% commission.", toolId: "agreement" },
  { category: "Safety", title: "Check the Chamber ID", body: "Every member has a CR or BR ID. No ID, no deal.", toolId: "" },
  { category: "Safety", title: "Agree revisions before starting", body: "One revision included is fair. Endless changes are not.", toolId: "agreement" },
];

const CONTENT: DailyTip[] = [
  { category: "Content idea", title: "Film the queue, not the product", body: "People waiting = proof. Start the reel at the busiest moment.", toolId: "caption" },
  { category: "Content idea", title: "One dish, three angles", body: "Steam, first bite, empty plate. A full story in 15 seconds.", toolId: "" },
  { category: "Content idea", title: "Before / after always works", body: "Salon, gym, makeover, menu redesign — show the change, skip the talk.", toolId: "poster" },
  { category: "Content idea", title: "Speak the street's language", body: "Kannada first, English captions. Local language gets local customers.", toolId: "caption" },
  { category: "Content idea", title: "Post when the shop is open", body: "A lunch reel at 11:30 am beats the same reel at midnight.", toolId: "calendar" },
  { category: "Content idea", title: "End with one clear action", body: "“Walk in today” or “Book on WhatsApp” — one action, not three.", toolId: "whatsapp" },
];

/* Interleaved: day N and day N+1 never share a category. */
export const DAILY_TIPS: DailyTip[] = CREATOR.flatMap((_, i) => [
  CREATOR[i], BRAND[i], TOOL[i], PRICING[i], SAFETY[i], CONTENT[i],
]).filter((t): t is DailyTip => !!t);

/* IST date helpers (Asia/Kolkata = UTC+5:30, no DST). */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istDateKey(offsetDays = 0, now = Date.now()): string {
  const d = new Date(now + IST_OFFSET_MS - offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

export function tipForDate(dateKey: string): DailyTip {
  const [y = 2026, m = 1, d = 1] = dateKey.split("-").map(Number);
  const dayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return DAILY_TIPS[((dayNumber % DAILY_TIPS.length) + DAILY_TIPS.length) % DAILY_TIPS.length] as DailyTip;
}

/* 9:00 am IST on the tip's date, as a UTC timestamp. */
export function tipTimestamp(dateKey: string): number {
  const [y = 2026, m = 1, d = 1] = dateKey.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 9, 0, 0) - IST_OFFSET_MS;
}
