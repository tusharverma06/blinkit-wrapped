// The tag that sits where a name would go on the card.
//
// How overlaps are settled, in order:
// 1. Score: 1 at the tag's bar, 2 at "full marks", never more. Full marks is
//    twice the bar, or halfway from the bar to 100% for high percentages. This
//    stops low-bar tags from winning just because 5% is easy to beat 4 times over.
// 2. Same score: the tag fewer people are likely to earn (RARITY, our estimate).
// 3. Still level: the bigger raw margin, then the order in TAGS.
// To add or change a tag, edit TAGS. Keep names to 20 characters or fewer.

const MAX_NAME = 20;
const MIN_ORDERS = 8; // below this, percentages mean nothing
const MIN_HITS = 3; // a habit needs at least this many orders

const word = (s) => new RegExp(`(?:^|[^a-z0-9])(?:${s})(?:s|es)?(?![a-z0-9])`, "i");

// when(facts) -> a value; the shopper qualifies at `bar` or more.
const share = (name, pct, when, pick) => ({ name, bar: pct / 100, when, value: (f) => f.shareOf(pick) });
const item = (name, pct, when, re, not) => ({
  name, bar: pct / 100, when: `${when} in ${pct}%+ of orders`,
  value: (f) => f.shareOf((o) => o.names.some((n) => word(re).test(n) && !(not && word(not).test(n)))),
});
const atLeast = (name, bar, when, value) => ({ name, bar, when, value });
// For "lower is more extreme" stats such as delivery minutes.
const atMost = (name, max, when, value) => ({ name, bar: 1, when, value: (f) => { const v = value(f); return v == null ? 0 : max / Math.max(v, max / 4); } });

const hours = (a, b) => (o) => o.hour >= a && o.hour < b;
const day = (...d) => (o) => d.includes(o.weekday);
const DIET = "diet coke|diet|zero sugar|zero|sugar free|no added sugar";
const COLA = "pepsi|coke|coca-cola|coca cola|sprite|thums up|fanta|limca|7up|mountain dew|soft drink";

export const TAGS = [
  // When you order
  share("3 AM Philosopher", 10, "10%+ of orders from 2 to 5 am", hours(2, 5)),
  share("Midnight Muncher", 25, "25%+ of orders from 11 pm to 5 am", (o) => o.hour >= 23 || o.hour < 5),
  share("Rooster Rival", 15, "15%+ of orders from 5 to 8 am", hours(5, 8)),
  share("Lunch Break Looter", 30, "30%+ of orders from 12 to 3 pm", hours(12, 15)),
  share("Chai O'Clock Club", 30, "30%+ of orders from 4 to 6 pm", hours(16, 18)),
  share("Dinner Panic", 35, "35%+ of orders from 7 to 10 pm", hours(19, 22)),
  share("Working From Cart", 55, "55%+ of orders on weekdays, 10 am to 6 pm", (o) => o.weekday >= 1 && o.weekday <= 5 && o.hour >= 10 && o.hour < 18),
  share("Weekend Warlord", 50, "50%+ of orders on Saturday and Sunday", day(0, 6)),
  share("Monday Survivor", 25, "25%+ of orders on Mondays", day(1)),
  share("Friday Fridge Raid", 25, "25%+ of orders on Fridays", day(5)),
  share("Too Hot To Step Out", 45, "45%+ of orders from April to June", (o) => o.month >= 4 && o.month <= 6),
  share("Monsoon Hermit", 35, "35%+ of orders in July and August", (o) => o.month === 7 || o.month === 8),
  share("Razai Resident", 45, "45%+ of orders from December to February", (o) => o.month === 12 || o.month <= 2),

  // How you order
  atLeast("Basically Staff", 5, "5+ orders a week", (f) => f.perWeek),
  atLeast("Doorbell DJ", 5, "5+ orders in a single day", (f) => f.maxPerDay),
  atLeast("Streak Freak", 10, "orders 10+ days in a row", (f) => f.streak),
  atLeast("Forgot The Dhania", 0.3, "30%+ of order days needed a second order", (f) => f.repeatDays),
  atLeast("Ghosted, Came Back", 60, "a 60+ day break, then back again", (f) => f.longestGap),
  atMost("Rare Sighting", 0.4, "one order every 2 to 3 weeks, or fewer", (f) => f.perWeek),
  atLeast("One True Love", 0.2, "the same item in 20%+ of orders", (f) => (f.topItemOrders >= 5 ? f.topItemOrders / f.count : 0)),
  atLeast("Commitment Issues", 0.9, "90%+ of items are ones you never repeat", (f) => (f.itemLines >= 30 ? f.distinctShare : 0)),
  atLeast("Repeat Offender", 0.65, "65%+ of items are repeats", (f) => (f.itemLines >= 30 ? 1 - f.distinctShare : 0)),
  atLeast("Just One Thing", 0.5, "50%+ of orders have a single item", (f) => f.singleItem),
  atLeast("Trolley Tetris", 6, "6+ items in an average order", (f) => f.itemsPerOrder),

  // What you spend
  atLeast("Lakh Laga Diya", 100000, "₹1,00,000+ in the year", (f) => f.total),
  atLeast("Big Cart Energy", 800, "an average order of ₹800+", (f) => f.avg),
  atMost("Chillar Champion", 150, "a typical order of ₹150 or less", (f) => f.median),
  atLeast("Handling Fee Hero", 0.25, "25%+ of orders under ₹100", (f) => f.under100),
  atLeast("Cart Goes Boom", 12, "one order 12x bigger than your usual", (f) => f.biggest / Math.max(f.median, 1)),
  atLeast("One-Month Wonder", 0.4, "40%+ of the year's spend in one month", (f) => (f.activeMonths >= 4 ? f.topMonthShare : 0)),
  atLeast("Payday Royalty", 0.4, "40%+ of spend in the first 5 days of the month", (f) => f.paydayShare),

  // How fast it comes
  atMost("Dark Store Roomie", 8, "a typical delivery in 8 min or less", (f) => f.medianDelivery),
  atLeast("Patience Champ", 20, "a typical delivery of 20+ min", (f) => f.medianDelivery || 0),

  // What you buy
  item("Zero Sugar Zealot", 18, "diet or zero-sugar drinks", `(?:${DIET})(?=.*(?:${COLA}|drink|energy|soda|water))|(?:${COLA})(?=.*(?:${DIET}))`),
  item("Fizz Minister", 18, "full-sugar cold drinks", COLA, DIET),
  item("Battery At 1%", 10, "energy drinks", "energy drink|red bull|monster|sting|hell energy"),
  item("Caffeine Cartel", 10, "coffee", "coffee|nescafe|bru|espresso|cold brew", "ice cream|chocolate|bar"),
  item("Kadak Chai Club", 8, "tea", "tea|chai|tata tea|red label|taj mahal|tea bag", "tea light|iced tea|tea tree"),
  item("Nariyal Negotiator", 8, "coconut water", "coconut water|tender coconut|nariyal"),
  item("Protein Baron", 18, "protein anything", "protein|whey"),
  item("Oats & Prayers", 10, "oats or muesli", "oats|muesli|granola"),
  item("Chips Sommelier", 18, "chips and crisps", "chips|crisps|lay's|lays|kurkure|nachos|doritos|pringles|bingo", "protein chips|chocolate chip|choco chip"),
  item("Namkeen Nawab", 10, "namkeen and bhujia", "namkeen|bhujia|mixture|sev|chakli|mathri"),
  item("Makhana Mogul", 8, "makhana and dry fruits", "makhana|almond|cashew|pista|pistachio|walnut|raisin|dry fruit", "ice cream|milk|chocolate|biscuit|cookie|soap|oil|kulfi"),
  item("Cocoa Criminal", 18, "chocolate", "chocolate|choco|cocoa|kitkat|dairy milk|snickers|5 star|munch|ferrero", "protein|oats|ice cream|milkshake|peanut butter"),
  item("Brain Freeze Boss", 10, "ice cream", "ice cream|kulfi|gelato|sorbet|popsicle|frozen dessert"),
  item("Mithai Mantri", 8, "mithai", "mithai|laddu|ladoo|barfi|gulab jamun|rasgulla|soan papdi|halwa|kaju katli|peda|jalebi"),
  item("Noodle Ninja", 10, "instant noodles", "noodle|maggi|yippee|ramen|cup noodle"),
  item("Air Fryer Alumni", 8, "frozen snacks", "nugget|french fries|fries|smiley|frozen|momo|samosa|spring roll", "ice cream|dessert|peas|corn"),
  item("Doodh Dependent", 25, "milk", "milk|doodh", "milkshake|chocolate|chocomilk|dairy milk|cake|bread|soap|lotion|powder|coconut milk"),
  item("Dahi Diplomat", 15, "curd, doi and yogurt", "curd|dahi|doi|yogurt|yoghurt|lassi|chaas|buttermilk|raita"),
  item("Paneer Patriot", 12, "paneer", "paneer", "masala|seasoning"),
  item("Anda Agent", 12, "eggs", "egg|eggs|anda", "noodle|egg roll|eggless"),
  item("Bread Winner", 18, "bread", "bread|pav|bun|kulcha|bagel", "bread crumb"),
  item("Sabzi Mandi Boss", 30, "fresh vegetables", "onion|potato|tomato|coriander|dhania|palak|spinach|bhindi|lauki|cucumber|capsicum|carrot|cauliflower|gobhi|cabbage|beans|green chilli|mushroom|brinjal|methi|broccoli", "chips|ketchup|sauce|masala|noodle|soup|cream & onion|powder|pickle|bhujia|fries"),
  item("Vitamin See", 20, "fresh fruit", "banana|apple|papaya|orange|pomegranate|guava|kiwi|grape|watermelon|muskmelon|pineapple|strawberry|pear|avocado", "juice|drink|jam|flavoured|soda|yogurt|shake|vinegar|candy|ice cream|soap|sauce|chips|cake"),
  item("Aam Admirer", 8, "mangoes", "mango|alphonso|aam|kesar mango", "drink|juice|flavoured|pickle|shake|ice cream|frooti|maaza|candy|yogurt|lassi|bar"),
  item("Ghar Ka Manager", 20, "atta, dal, rice and oil", "atta|maida|besan|basmati|rice|dal|toor|moong|rajma|chana|poha|sooji|suji|sugar|jaggery|cooking oil|sunflower oil|mustard oil", "zero maida|zero sugar|no added sugar|no sugar|sugar free|noodle|bread|namkeen|chips|cake|biscuit|cookie|moong dal|chana dal namkeen"),
  item("Phenyl Philosopher", 12, "cleaning supplies", "detergent|surf excel|ariel|dishwash|vim|harpic|lizol|colin|phenyl|floor cleaner|toilet cleaner|garbage bag|scrub pad|mop|broom"),
  item("Ten-Step Routine", 10, "skin and hair care", "serum|sunscreen|moisturiser|moisturizer|face wash|facewash|toner|face mask|sheet mask|hair mask|shampoo|conditioner|body lotion"),
  item("Xerox Royalty", 10, "printouts", "single side|double side|print ?out|photocopy|xerox|passport photo"),
  item("Lost The Charger", 5, "chargers, cables and batteries", "charger|cable|earphone|adapter|power bank|battery|batteries|extension board"),
  item("House Party HQ", 6, "ice, mixers and party cups", "ice cube|party ice|tonic water|ginger ale|club soda|paper cup|disposable glass|party cup|party popper"),
  item("Pet's Unpaid Intern", 8, "pet food", "dog food|cat food|pedigree|whiskas|drools|cat litter|dog treat|cat treat|pet food|royal canin"),
  item("Tiny Boss's Staff", 10, "baby supplies", "diaper|pampers|huggies|mamypoko|baby wipe|baby food|cerelac|baby lotion|baby powder|infant", "adult"),
];

// 5 = very few people earn it, 1 = many do. Estimates: correct them with real results.
const RARITY = {
  5: ["3 AM Philosopher", "Rooster Rival", "Basically Staff", "Streak Freak", "Patience Champ", "Payday Royalty", "Xerox Royalty", "House Party HQ", "Nariyal Negotiator", "Commitment Issues"],
  4: ["Lakh Laga Diya", "Doorbell DJ", "Weekend Warlord", "Monsoon Hermit", "Too Hot To Step Out", "Razai Resident", "Trolley Tetris", "Pet's Unpaid Intern", "Tiny Boss's Staff", "Battery At 1%", "Makhana Mogul", "Mithai Mantri", "Lost The Charger", "Protein Baron", "Aam Admirer", "Oats & Prayers", "One True Love"],
  3: ["Midnight Muncher", "Chai O'Clock Club", "Lunch Break Looter", "Monday Survivor", "Friday Fridge Raid", "Ghosted, Came Back", "Forgot The Dhania", "Zero Sugar Zealot", "Caffeine Cartel", "Kadak Chai Club", "Air Fryer Alumni", "Ten-Step Routine", "Phenyl Philosopher", "Big Cart Energy", "Cart Goes Boom", "One-Month Wonder", "Dark Store Roomie", "Repeat Offender", "Namkeen Nawab"],
  2: ["Dinner Panic", "Working From Cart", "Rare Sighting", "Chillar Champion", "Handling Fee Hero", "Fizz Minister", "Cocoa Criminal", "Brain Freeze Boss", "Noodle Ninja", "Paneer Patriot", "Anda Agent", "Dahi Diplomat", "Vitamin See", "Ghar Ka Manager"],
  1: ["Just One Thing", "Chips Sommelier", "Doodh Dependent", "Bread Winner", "Sabzi Mandi Boss"],
};
const rarityOf = Object.fromEntries(Object.entries(RARITY).flatMap(([n, names]) => names.map((name) => [name, +n])));

export const FALLBACKS = {
  few: { name: "Still Warming Up", when: `fewer than ${MIN_ORDERS} orders in the year` },
  none: { name: "Suspiciously Normal", when: "no habit stands out" },
};

for (const t of [...TAGS, ...Object.values(FALLBACKS)]) {
  if ([...t.name].length > MAX_NAME) throw new Error(`tag too long: ${t.name}`);
}
for (const t of TAGS) if (!rarityOf[t.name]) throw new Error(`tag has no rarity: ${t.name}`);

function score(value, bar) {
  if (!(value >= bar)) return 0;
  const full = bar < 1 ? Math.min(bar * 2, (bar + 1) / 2) : bar * 2; // bars below 1 are shares
  return 1 + Math.min(1, (value - bar) / (full - bar));
}

// facts: see buildFacts in wrapped_stats.mjs. Returns every tag earned, strongest first.
export function rankTags(facts) {
  if (facts.count < MIN_ORDERS) return [{ ...FALLBACKS.few, strength: 1 }];
  const f = {
    ...facts,
    shareOf: (pick) => {
      const hits = facts.orders.filter(pick).length;
      return hits >= MIN_HITS ? hits / facts.count : 0;
    },
  };
  const level = (a, b) => Math.abs(a - b) < 1e-9;
  const earned = TAGS.map((t) => {
    const value = t.value(f);
    return { name: t.name, when: t.when, strength: score(value, t.bar), rarity: rarityOf[t.name], margin: value / t.bar };
  })
    .filter((t) => t.strength >= 1)
    .sort((a, b) => (level(a.strength, b.strength) ? b.rarity - a.rarity || b.margin - a.margin : b.strength - a.strength));
  return earned.length ? earned : [{ ...FALLBACKS.none, strength: 1 }];
}
