// Keyword-based item categorizer for Indian quick-commerce items.
// Order matters: the first category whose keyword matches wins
// (e.g. "ice cream" is checked before dairy's "cream").

export const CATEGORIES = [
  "Fruits & Vegetables",
  "Dairy, Bread & Eggs",
  "Staples",
  "Masala & Condiments",
  "Snacks & Namkeen",
  "Sweets & Chocolates",
  "Ice Cream & Frozen",
  "Beverages",
  "Breakfast & Instant Food",
  "Meat, Fish & Soya",
  "Personal Care",
  "Household & Cleaning",
  "Health & Wellness",
  "Baby Care",
  "Pet Care",
  "Electronics & Stationery",
  "Print & Services",
  "Other",
];

// [category, keywords]. Keywords match whole words (plural "s"/"es" allowed).
// Multi-word keywords are fine ("ice cream").
export const DEFAULT_RULES = [
  ["Print & Services", ["print item", "print", "xerox", "photocopy", "printout", "single side", "double side", "black & white", "portrait", "landscape"]],
  ["Ice Cream & Frozen", ["ice cream", "icecream", "cone", "kulfi", "frozen dessert", "sorbet", "gelato", "frozen", "nuggets", "french fries", "popsicle"]],
  ["Baby Care", ["diaper", "pampers", "huggies", "cerelac", "infant", "baby food", "baby wipes", "baby lotion", "baby powder", "baby oil", "baby soap", "baby shampoo", "baby care"]],
  ["Pet Care", ["pedigree", "whiskas", "drools", "dog food", "cat food", "pet food", "cat litter", "dog", "cat"]],
  ["Health & Wellness", ["tablet", "capsule", "syrup", "medicine", "paracetamol", "crocin", "dolo", "vitamin", "multivitamin", "ors", "electral", "bandage", "band aid", "thermometer", "whey", "protein powder", "supplement", "fish oil", "omega", "creatine", "antiseptic", "dettol liquid", "pain relief", "balm", "vicks", "hk vitals", "massager"]],
  ["Personal Care", ["shampoo", "conditioner", "soap", "body wash", "face wash", "facewash", "toothpaste", "toothbrush", "mouthwash", "deodorant", "deo", "perfume", "lotion", "moisturiser", "moisturizer", "sunscreen", "razor", "shaving", "sanitary", "pad", "tampon", "lip balm", "hair oil", "serum", "face cream", "body cream", "condom", "cotton", "trimmer", "kajal", "lipstick", "nail"]],
  ["Household & Cleaning", ["detergent", "surf excel", "ariel", "dishwash", "dish wash", "vim", "cleaner", "harpic", "lizol", "colin", "phenyl", "floor", "toilet", "tissue", "napkin", "garbage bag", "trash bag", "dustbin bag", "foil", "cling", "mosquito", "good knight", "all out", "odonil", "air freshener", "scrub", "sponge", "broom", "mop", "battery", "batteries", "bulb", "candle", "matchbox", "agarbatti", "dhoop", "pooja", "camphor", "kapoor", "wipes", "freshener"]],
  ["Electronics & Stationery", ["charger", "cable", "earphone", "earbuds", "headphone", "usb", "adapter", "power bank", "pen", "pencil", "notebook", "stationery", "tape", "glue", "a4", "marker", "envelope", "extension board"]],
  ["Beverages", ["cola", "pepsi", "coke", "coca cola", "sprite", "thums up", "fanta", "limca", "7up", "mountain dew", "soft drink", "juice", "soda", "water", "mineral water", "energy drink", "red bull", "monster", "sting", "tea", "chai", "red label", "brooke bond", "tata tea", "taj mahal", "tea bags", "coffee", "nescafe", "bru", "green tea", "kombucha", "cold drink", "tonic", "beverage", "smoothie", "milkshake", "shake", "coconut water", "nimbu pani", "glucon", "tang", "rasna", "horlicks", "bournvita", "boost"]],
  ["Snacks & Namkeen", ["protein bar", "protein wafer", "protein cookie", "protein cookies", "protein chips", "energy bar", "wafer bar", "granola bar"]],
  ["Breakfast & Instant Food", ["oats", "muesli", "cornflakes", "corn flakes", "granola", "cereal", "chocos", "noodles", "maggi", "yippee", "pasta", "macaroni", "vermicelli", "instant", "ready to eat", "ready to cook", "soup", "peanut butter", "jam", "spread", "nutella", "honey", "poha mix", "upma", "idli", "dosa batter", "batter", "paratha", "frozen paratha", "momos", "pizza", "burger", "sandwich", "wrap", "roll"]],
  ["Sweets & Chocolates", ["chocolate", "dairy milk", "kitkat", "kit kat", "5 star", "munch", "snickers", "ferrero", "candy", "gum", "chewing gum", "toffee", "mithai", "laddu", "ladoo", "barfi", "gulab jamun", "rasgulla", "soan papdi", "halwa", "sweets", "cake", "brownie", "pastry", "muffin", "donut", "dessert", "cheesecake", "jelly", "marshmallow"]],
  ["Dairy, Bread & Eggs", ["milk", "toned milk", "curd", "dahi", "paneer", "butter", "cheese", "ghee", "fresh cream", "malai", "buttermilk", "chaas", "lassi", "yogurt", "yoghurt", "greek yogurt", "egg", "eggs", "bread", "pav", "bun", "kulcha", "tofu", "khoa", "mawa", "mishti doi", "doi", "shrikhand", "probiotic drink"]],
  ["Meat, Fish & Soya", ["soya chaap", "chaap", "chicken", "mutton", "fish", "prawn", "prawns", "meat", "sausage", "salami", "keema", "seekh", "lamb", "pork", "bacon", "tuna", "salmon"]],
  ["Snacks & Namkeen", ["chips", "crisps", "namkeen", "bhujia", "biscuit", "biscuits", "cookie", "cookies", "nachos", "popcorn", "makhana", "wafer", "wafers", "crackers", "puffs", "kurkure", "lays", "bingo", "pringles", "doritos", "rusk", "khakhra", "peanut", "peanuts", "trail mix", "almond", "almonds", "cashew", "kaju", "walnut", "pista", "pistachio", "raisin", "kishmish", "dates", "dry fruit", "dry fruits", "mixture", "chakli", "mathri", "protein bar", "granola bar", "bar", "snack"]],
  ["Masala & Condiments", ["masala", "turmeric", "haldi", "jeera", "cumin", "black pepper", "chilli powder", "mirchi", "garam masala", "spice", "spices", "ketchup", "sauce", "mayonnaise", "mayo", "vinegar", "pickle", "achar", "chutney", "seasoning", "oregano", "chilli flakes", "hing", "ajwain", "mustard seeds", "rai", "elaichi", "cardamom", "cinnamon", "dalchini", "clove", "laung", "kasuri methi", "dip"]],
  ["Fruits & Vegetables", ["apple", "banana", "mango", "orange", "grape", "grapes", "papaya", "pomegranate", "anar", "guava", "kiwi", "pineapple", "watermelon", "muskmelon", "melon", "strawberry", "blueberry", "berries", "lemon", "lime", "onion", "potato", "aloo", "tomato", "garlic", "ginger", "green chilli", "chilli", "coriander", "dhania", "mint", "pudina", "spinach", "palak", "cabbage", "cauliflower", "gobhi", "broccoli", "capsicum", "carrot", "cucumber", "kheera", "beans", "peas", "matar", "bhindi", "okra", "brinjal", "baingan", "lauki", "bottle gourd", "gourd", "mushroom", "sweet corn", "corn", "avocado", "lettuce", "beetroot", "radish", "mooli", "methi", "tender coconut", "sweet potato", "pear", "plum", "chikoo", "sapota", "litchi", "vegetable", "fruit", "salad", "sprouts"]],
  ["Staples", ["atta", "flour", "maida", "besan", "rice", "basmati", "dal", "daal", "toor", "arhar", "moong", "masoor", "urad", "chana", "rajma", "chole", "kabuli", "poha", "suji", "sooji", "rava", "sugar", "jaggery", "gud", "salt", "oil", "mustard oil", "sunflower oil", "olive oil", "groundnut oil", "refined oil", "wheat", "millet", "ragi", "quinoa", "sabudana", "soya chunks"]],
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function buildMatchers(customRules = []) {
  // customRules: [{ keyword, category }] - checked before defaults
  const list = [];
  for (const r of customRules) {
    if (r.keyword && r.category) list.push([r.category, [r.keyword.toLowerCase()]]);
  }
  for (const r of DEFAULT_RULES) list.push(r);
  return list.map(([cat, kws]) => {
    const alt = kws.map((k) => escapeRe(k.toLowerCase()).replace(/\s+/g, "\\s+")).join("|");
    return [cat, new RegExp(`(?:^|[^a-z0-9])(?:${alt})(?:s|es)?(?![a-z0-9])`, "i")];
  });
}

export const normName = (n) => String(n || "").toLowerCase().replace(/\s+/g, " ").trim();

export function categorize(name, matchers, overrides = {}) {
  const key = normName(name);
  if (overrides[key]) return overrides[key];
  // Brand + product titles often use " | " or " - " before the descriptive part; match the whole thing.
  for (const [cat, re] of matchers) if (re.test(key)) return cat;
  return "Other";
}
