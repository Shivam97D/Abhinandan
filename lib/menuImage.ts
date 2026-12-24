// ─── A photo for every menu item ─────────────────────────────────────────────
// An item shows the owner's own photo when it has one. Otherwise it gets a
// representative photo picked from its name (then its category), so no item in
// any shop is ever shown without a picture — on the customer menu, the POS, the
// owner's menu page and the kitchen screen alike. Owners replace these by
// uploading their own photo on the Menu page.
//
// Photos: public/photos/dishes/<key>.jpg (meals) and public/photos/menu/<key>.jpg
// (snacks, shared with the demo). All are freely licensed; see /credits.

export type MenuImageInput = {
  name: string;
  category?: string | null;
  imageUrl?: string | null;
};

export type MenuImage = {
  src: string;
  /** true = a representative photo (not the shop's own). */
  placeholder: boolean;
};

const dish = (key: string) => `/photos/dishes/${key}.jpg`;
const snack = (key: string) => `/photos/menu/${key}.jpg`;

/** The fallback for anything no rule recognises. */
export const GENERIC_MEAL_PHOTO = dish("indian-meal");

// Ordered: the first rule whose pattern matches the item's name wins, so more
// specific dishes come before broader ones ("paneer bhurji" before "bhurji").
const NAME_RULES: [RegExp, string][] = [
  // thalis
  [/thali/i, ""], // resolved below (veg vs non-veg)
  // rice
  [/biryani|biriyani/i, dish("biryani")],
  [/khichdi|khichadi|khichri/i, dish("dal-khichdi")],
  [/sabudana/i, snack("sabudana-khichdi")],
  [/pulao|pulav/i, dish("veg-pulao")],
  [/jeera\s*rice|jira\s*rice/i, dish("jeera-rice")],
  [/(anda|egg)\s*(fried\s*)?rice/i, dish("egg-rice")],
  [/chicken\s*(fried\s*)?rice/i, dish("chicken-rice")],
  [/schezwan|szechuan|fried\s*rice/i, snack("schezwan-fried-rice")],
  [/masala\s*rice|masale\s*bhat|vangi\s*bhat/i, dish("masala-rice")],
  [/rice|bhat\b/i, dish("plain-rice")],
  // breads
  [/bhakri|bhakar|bhakari/i, dish("bhakri")],
  [/paratha|parotha/i, dish("aloo-paratha")],
  [/naan|kulcha/i, dish("butter-naan")],
  [/tandoor|roti/i, dish("tandoor-roti")],
  [/chapati|chapatti|poli\b|phulka/i, dish("chapati")],
  [/thalipeeth/i, snack("thalipeeth")],
  // paneer
  [/paneer\s*bhurji/i, dish("paneer-bhurji")],
  [/paneer\s*(fry|tikka(?!\s*masala)|chilli|65)/i, dish("paneer-tikka")],
  [/palak/i, dish("palak-paneer")],
  [/matar\s*paneer|mutter\s*paneer/i, dish("matar-paneer")],
  [/kaju/i, dish("kaju-masala")],
  [/paneer\s*roll/i, snack("paneer-roll")],
  [/paneer/i, dish("paneer-butter-masala")],
  // eggs
  [/omelet|omlet|omelette/i, dish("omelette")],
  [/bhurji/i, dish("egg-bhurji")],
  [/\banda\b|\begg/i, dish("egg-curry")],
  // meat & fish
  [/fish|pomfret|surmai|bangda|prawn/i, ""], // resolved below (fry vs curry)
  [/mutton|goat|lamb/i, dish("mutton-curry")],
  [/chicken/i, ""], // resolved below (dry vs gravy)
  // veg curries
  [/dal|daal|varan|amti/i, dish("dal-tadka")],
  [/chole|chana|chhole/i, dish("chole")],
  [/mix\s*veg|mixed\s*veg/i, dish("mix-veg")],
  [/baingan|vangi|vange|brinjal|bharit|bharta/i, dish("baingan-masala")],
  [/shevga|drumstick|moringa/i, dish("shevga-masala")],
  [/she?v\s*bhaji|sev\s*bhaji/i, dish("shev-bhaji")],
  [/pav\s*bhaji/i, snack("pav-bhaji")],
  [/peas|matar|vatana|watana|usal/i, dish("green-peas-masala")],
  // south indian
  [/dosa|dosai|uttapam/i, dish("masala-dosa")],
  [/idli/i, dish("idli-sambar")],
  [/medu|wada\s*sambar|vada\s*sambar/i, snack("medu-vada")],
  // snacks & drinks (the demo's photo set)
  [/misal/i, snack("misal-pav")],
  [/vada\s*pav|wada\s*pav/i, snack("vada-pav")],
  [/batata\s*vada|batata\s*wada|aloo\s*bonda/i, snack("batata-wada")],
  [/poha|pohe/i, snack("kande-pohe")],
  [/upma|upit/i, snack("upma")],
  [/samosa/i, snack("samosa")],
  [/kachori/i, snack("kachori")],
  [/bhaji|bhajji|pakoda|pakora|bhajiya/i, snack("kanda-bhaji")],
  [/fries/i, snack("masala-fries")],
  [/frankie|wrap/i, snack("veg-frankie")],
  [/spring\s*roll/i, snack("spring-roll")],
  [/roll/i, snack("cheese-corn-roll")],
  [/grill/i, snack("grilled-masala-sandwich")],
  [/cheese\s*sandwich/i, snack("cheese-sandwich")],
  [/sandwich/i, snack("veg-sandwich")],
  [/noodle|hakka|chowmein/i, snack("veg-hakka-noodles")],
  [/manchurian/i, snack("veg-manchurian")],
  [/sheera|shira|halwa/i, snack("sheera")],
  [/gulab\s*jamun/i, snack("gulab-jamun")],
  [/jalebi/i, snack("jalebi")],
  [/lassi|buttermilk|chaas|taak/i, snack("sweet-lassi")],
  [/shake|milkshake/i, snack("mango-shake")],
  [/cold\s*coffee|coffee/i, snack("cold-coffee")],
  [/cutting/i, snack("cutting-chai")],
  [/chai|tea\b/i, snack("masala-chai")],
  [/sarbat|sharbat|lemon|limbu|nimbu|soda/i, snack("limbu-sarbat")],
];

const NON_VEG = /chicken|mutton|anda|egg|fish|prawn|non[\s-]*veg|kheema|keema/i;
const DRY = /fry|dry|sukka|sukha|tandoori|tikka|kebab|kabab|lollipop|65|roast|alani\s*fry/i;

function byName(name: string): string | null {
  for (const [re, src] of NAME_RULES) {
    if (!re.test(name)) continue;
    if (src) return src;
    // rules that need a second look
    if (/thali/i.test(name)) return NON_VEG.test(name) ? dish("nonveg-thali") : dish("veg-thali");
    if (/fish|pomfret|surmai|bangda|prawn/i.test(name)) return DRY.test(name) ? dish("fish-fry") : dish("fish-curry");
    if (/chicken/i.test(name)) return DRY.test(name) ? dish("chicken-fry") : dish("chicken-curry");
  }
  return null;
}

const CATEGORY_RULES: [RegExp, string][] = [
  [/thali/i, dish("veg-thali")],
  [/biryani/i, dish("biryani")],
  [/rice/i, dish("plain-rice")],
  [/roti|bread|chapati/i, dish("chapati")],
  [/non[\s-]*veg|chicken|mutton/i, dish("chicken-curry")],
  [/egg|anda/i, dish("egg-curry")],
  [/south/i, dish("masala-dosa")],
  [/chinese/i, snack("veg-hakka-noodles")],
  [/sweet|dessert/i, snack("gulab-jamun")],
  [/drink|beverage|juice|tea|chai|coffee/i, snack("masala-chai")],
  [/snack|nasta|breakfast/i, snack("kande-pohe")],
  [/veg|main|curry|sabzi|bhaji/i, dish("mix-veg")],
];

/** The photo to show for a menu item (its own, or a representative one). */
export function menuItemImage(item: MenuImageInput): MenuImage {
  const own = item.imageUrl?.trim();
  if (own) return { src: own, placeholder: false };
  const fromName = byName(item.name || "");
  if (fromName) return { src: fromName, placeholder: true };
  const cat = item.category || "";
  for (const [re, src] of CATEGORY_RULES) if (re.test(cat)) return { src, placeholder: true };
  return { src: GENERIC_MEAL_PHOTO, placeholder: true };
}

/** Every representative photo this module can return (used by tests and /credits). */
export function allPlaceholderPhotos(): string[] {
  const set = new Set<string>([GENERIC_MEAL_PHOTO]);
  for (const [, src] of NAME_RULES) if (src) set.add(src);
  for (const [, src] of CATEGORY_RULES) set.add(src);
  ["veg-thali", "nonveg-thali", "fish-fry", "fish-curry", "chicken-fry", "chicken-curry"].forEach((k) => set.add(dish(k)));
  return Array.from(set);
}
