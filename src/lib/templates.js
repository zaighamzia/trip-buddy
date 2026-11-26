// Built-in knowledge the planner uses to build a trip: activities, packing rules,
// pre-trip tasks, budget split and emergency numbers. Edit freely: everything here
// is plain data.

export const ACTIVITIES = [
  ['city', 'City and sightseeing'],
  ['beach', 'Beach and pool'],
  ['nature', 'Nature and hiking'],
  ['theme', 'Theme parks'],
  ['shopping', 'Shopping'],
  ['religious', 'Mosques and holy sites'],
  ['umrah', 'Umrah or Hajj'],
  ['snow', 'Snow and mountains'],
  ['business', 'Work or business'],
  ['roadtrip', 'Road trip'],
  ['nightlife', 'Evenings out'],
];

export const PACES = [['relaxed', 'Relaxed'], ['balanced', 'Balanced'], ['packed', 'Packed']];
export const TRANSPORT = [['flight', 'Flights'], ['ride', 'Taxi or ride apps'], ['car', 'Rental car'], ['train', 'Trains'], ['bus', 'Buses'], ['walk', 'Walking']];
export const FOOD = [['any', 'No preference'], ['halal', 'Halal'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['kosher', 'Kosher']];

export const BUDGET_CATS = [
  ['Flights', 0.3], ['Stays', 0.28], ['Transport', 0.07], ['Food & drinks', 0.15], ['Activities & tickets', 0.08],
  ['Shopping', 0.05], ['Insurance & visas', 0.03], ['SIM & internet', 0.01], ['Other', 0.03],
];

export const BOOKING_TYPES = [
  ['flight', 'Flight'], ['stay', 'Stay'], ['transport', 'Train, bus or transfer'], ['car', 'Rental car'],
  ['activity', 'Activity or ticket'], ['insurance', 'Insurance'], ['visa', 'Visa'], ['other', 'Other'],
];
export const BOOKING_STATUS = [['idea', 'Idea'], ['to-book', 'To book'], ['booked', 'Booked'], ['paid', 'Paid']];
export const ITEM_KINDS = [['activity', 'Activity'], ['meal', 'Meal'], ['transport', 'Getting there'], ['rest', 'Rest'], ['flight', 'Flight'], ['stay', 'Check in or out'], ['note', 'Note']];
export const DOC_TYPES = [['passport', 'Passport'], ['visa', 'Visa'], ['id', 'ID card'], ['residence', 'Residence card'], ['license', 'Driving licence'], ['vaccine', 'Vaccination'], ['insurance', 'Insurance card'], ['other', 'Other']];
export const PACK_CATS = ['Documents and money', 'Clothes', 'Toiletries', 'Health', 'Tech', 'Kids and baby', 'Beach and swim', 'Outdoors', 'Cold weather', 'Modest and prayer', 'Work', 'Travel comfort'];

// Packing rules. qty receives the trip context and returns a number (0 = skip).
// who: 'each' = one per traveller, 'adult', 'child' (2-12), 'infant' (under 2), 'shared' = once per group.
const n = c => c.nights;
const capped = (x, max) => Math.max(1, Math.min(x, max));
export const PACKING = [
  // documents and money
  { name: 'Passport', cat: 'Documents and money', who: 'each' },
  { name: 'Visas, eVisas and arrival cards (printed or saved offline)', cat: 'Documents and money', who: 'shared', when: c => c.international },
  { name: 'Residence card or national ID', cat: 'Documents and money', who: 'adult' },
  { name: 'Tickets and hotel confirmations (offline copies)', cat: 'Documents and money', who: 'shared' },
  { name: 'Travel insurance details', cat: 'Documents and money', who: 'shared' },
  { name: 'Bank cards, plus a spare card in another bag', cat: 'Documents and money', who: 'adult' },
  { name: 'Some local cash', cat: 'Documents and money', who: 'shared', when: c => c.international },
  { name: 'Driving licence (and international permit)', cat: 'Documents and money', who: 'shared', when: c => c.has('car') || c.has('roadtrip') },
  // clothes
  { name: 'Underwear', cat: 'Clothes', who: 'each', qty: c => capped(n(c) + 1, 8) },
  { name: 'Socks', cat: 'Clothes', who: 'each', qty: c => capped(n(c) + 1, 8) },
  { name: 'Tops and T-shirts', cat: 'Clothes', who: 'each', qty: c => capped(n(c), 7) },
  { name: 'Trousers, skirts or shorts', cat: 'Clothes', who: 'each', qty: c => capped(Math.ceil(n(c) / 2), 4) },
  { name: 'Sleepwear', cat: 'Clothes', who: 'each', qty: c => (n(c) > 5 ? 2 : 1) },
  { name: 'Comfortable walking shoes', cat: 'Clothes', who: 'each' },
  { name: 'Sandals or flip-flops', cat: 'Clothes', who: 'each', when: c => c.hot || c.has('beach') },
  { name: 'Light jacket or cardigan for planes and malls', cat: 'Clothes', who: 'each', when: c => !c.cold },
  { name: 'Sun hat', cat: 'Clothes', who: 'each', when: c => c.hot || c.has('beach') },
  { name: 'Smart outfit', cat: 'Clothes', who: 'adult', when: c => c.has('business') || c.has('nightlife') },
  // cold
  { name: 'Warm coat', cat: 'Cold weather', who: 'each', when: c => c.cold },
  { name: 'Jumpers or fleeces', cat: 'Cold weather', who: 'each', qty: c => (n(c) > 4 ? 2 : 1), when: c => c.cold || c.cool },
  { name: 'Thermal base layers', cat: 'Cold weather', who: 'each', when: c => c.cold || c.has('snow') },
  { name: 'Gloves, scarf and beanie', cat: 'Cold weather', who: 'each', when: c => c.cold || c.has('snow') },
  { name: 'Waterproof boots', cat: 'Cold weather', who: 'each', when: c => c.has('snow') },
  { name: 'Umbrella or rain jacket', cat: 'Clothes', who: 'shared', qty: c => Math.max(1, Math.ceil(c.adults / 2)), when: c => c.rainy },
  // modest and prayer
  { name: 'Modest outfit for mosques and holy sites (arms and legs covered)', cat: 'Modest and prayer', who: 'each', when: c => c.has('religious') || c.has('umrah') },
  { name: 'Scarf or headscarf', cat: 'Modest and prayer', who: 'adult', when: c => c.has('religious') || c.has('umrah') },
  { name: 'Travel prayer mat', cat: 'Modest and prayer', who: 'adult', when: c => c.food === 'halal' || c.has('umrah') },
  { name: 'Ihram clothing', cat: 'Modest and prayer', who: 'adult', when: c => c.has('umrah') },
  { name: 'Unscented toiletries for ihram', cat: 'Modest and prayer', who: 'shared', when: c => c.has('umrah') },
  // toiletries
  { name: 'Toothbrush', cat: 'Toiletries', who: 'each' },
  { name: 'Toothpaste', cat: 'Toiletries', who: 'shared' },
  { name: 'Deodorant', cat: 'Toiletries', who: 'adult' },
  { name: 'Shampoo and body wash (travel size)', cat: 'Toiletries', who: 'shared' },
  { name: 'Hairbrush and hair ties', cat: 'Toiletries', who: 'shared' },
  { name: 'Razor', cat: 'Toiletries', who: 'shared' },
  { name: 'Sunscreen', cat: 'Toiletries', who: 'shared', when: c => c.hot || c.has('beach') || c.has('snow') },
  { name: 'Lip balm and moisturiser', cat: 'Toiletries', who: 'shared', when: c => c.cold || c.flying },
  { name: 'Clear bag for liquids under 100 ml', cat: 'Toiletries', who: 'adult', when: c => c.flying },
  // health
  { name: 'Regular medicines (enough for the trip plus 3 days)', cat: 'Health', who: 'shared' },
  { name: 'Painkillers and fever medicine', cat: 'Health', who: 'shared' },
  { name: 'Plasters and antiseptic', cat: 'Health', who: 'shared' },
  { name: 'Rehydration salts and tummy medicine', cat: 'Health', who: 'shared', when: c => c.international },
  { name: 'Insect repellent', cat: 'Health', who: 'shared', when: c => c.hot || c.has('nature') },
  { name: 'Hand sanitiser and wet wipes', cat: 'Health', who: 'shared' },
  { name: 'Motion sickness tablets', cat: 'Health', who: 'shared', when: c => c.has('roadtrip') || c.has('nature') },
  // tech
  { name: 'Phone and charger', cat: 'Tech', who: 'adult' },
  { name: 'Power bank', cat: 'Tech', who: 'shared', qty: c => Math.max(1, Math.ceil(c.adults / 2)) },
  { name: 'Travel adaptor', cat: 'Tech', who: 'shared', when: c => c.international },
  { name: 'Headphones', cat: 'Tech', who: 'adult' },
  { name: 'eSIM or local SIM set up', cat: 'Tech', who: 'adult', when: c => c.international },
  { name: 'Offline maps downloaded', cat: 'Tech', who: 'shared' },
  { name: 'Laptop and charger', cat: 'Work', who: 'adult', when: c => c.has('business') },
  // kids
  { name: 'Nappies (about 6 a day, more for travel days)', cat: 'Kids and baby', who: 'infant', qty: c => Math.min(6 * n(c) + 6, 80), when: c => c.infants },
  { name: 'Baby wipes', cat: 'Kids and baby', who: 'shared', qty: c => Math.max(1, Math.ceil(n(c) / 4)), when: c => c.infants || c.kids },
  { name: 'Formula, bottles and steriliser', cat: 'Kids and baby', who: 'infant', when: c => c.infants },
  { name: 'Baby carrier', cat: 'Kids and baby', who: 'shared', when: c => c.infants },
  { name: 'Light stroller', cat: 'Kids and baby', who: 'shared', when: c => c.infants || c.kids },
  { name: 'Spare clothes in hand luggage', cat: 'Kids and baby', who: 'child', qty: () => 2, when: c => c.kids || c.infants },
  { name: 'Spare clothes in hand luggage', cat: 'Kids and baby', who: 'infant', qty: () => 2, when: c => c.infants },
  { name: "Children's paracetamol or ibuprofen", cat: 'Kids and baby', who: 'shared', when: c => c.kids || c.infants },
  { name: 'Snacks and a sippy cup', cat: 'Kids and baby', who: 'shared', when: c => c.kids || c.infants },
  { name: 'Small toys, books or a tablet with downloads', cat: 'Kids and baby', who: 'child', when: c => c.kids },
  { name: 'Comfort toy or blanket', cat: 'Kids and baby', who: 'child', when: c => c.kids || c.infants },
  { name: 'Swim nappies', cat: 'Kids and baby', who: 'infant', qty: c => Math.min(n(c), 10), when: c => c.infants && (c.has('beach') || c.hot) },
  { name: 'Car seat or travel booster', cat: 'Kids and baby', who: 'child', when: c => c.kids && (c.has('car') || c.has('roadtrip')) },
  // beach
  { name: 'Swimwear', cat: 'Beach and swim', who: 'each', qty: c => (n(c) > 4 ? 2 : 1), when: c => c.has('beach') || c.hot },
  { name: 'Beach towel or sarong', cat: 'Beach and swim', who: 'adult', when: c => c.has('beach') },
  { name: 'Sunglasses', cat: 'Beach and swim', who: 'adult', when: c => c.hot || c.has('beach') || c.has('snow') },
  { name: 'Waterproof phone pouch', cat: 'Beach and swim', who: 'shared', when: c => c.has('beach') },
  { name: 'Swim float or arm bands', cat: 'Beach and swim', who: 'child', when: c => c.kids && c.has('beach') },
  // outdoors
  { name: 'Day backpack', cat: 'Outdoors', who: 'adult' },
  { name: 'Reusable water bottles', cat: 'Outdoors', who: 'adult' },
  { name: 'Hiking shoes', cat: 'Outdoors', who: 'each', when: c => c.has('nature') },
  { name: 'Head torch', cat: 'Outdoors', who: 'shared', when: c => c.has('nature') },
  // comfort
  { name: 'Neck pillow', cat: 'Travel comfort', who: 'adult', when: c => c.longFlight },
  { name: 'Eye mask and earplugs', cat: 'Travel comfort', who: 'adult', when: c => c.longFlight },
  { name: 'Pen for arrival forms', cat: 'Travel comfort', who: 'shared', when: c => c.international },
  { name: 'Foldable bag for shopping', cat: 'Travel comfort', who: 'shared', when: c => c.has('shopping') },
  { name: 'Luggage scale', cat: 'Travel comfort', who: 'shared', when: c => c.flying },
];

// Tasks before, during and after. due = days relative to the first day of the trip.
export const TASKS = [
  { title: 'Check every passport is valid at least 6 months after you return', due: -90, when: c => c.international },
  { title: 'Check visa rules for each country and apply where needed', due: -60, when: c => c.international },
  { title: 'Book flights', due: -60, when: c => c.flying },
  { title: 'Book places to stay', due: -50 },
  { title: 'Buy travel insurance for everyone', due: -30, when: c => c.international },
  { title: 'Book tickets that sell out (popular sights, timed entries)', due: -21 },
  { title: 'Ask hotels for a cot or bed rail', due: -14, when: c => c.infants || c.kids },
  { title: 'Decide on car seats or child-seat transfers', due: -14, when: c => c.kids || c.infants },
  { title: 'Book the airport transfer or ride on arrival', due: -10 },
  { title: 'Tell your bank you are travelling and check card fees abroad', due: -7, when: c => c.international },
  { title: 'Buy an eSIM or plan for mobile data', due: -7, when: c => c.international },
  { title: 'Install the ride app used at your destination and add a card', due: -7 },
  { title: 'Fill in the arrival card or e-arrival form if the country needs one', due: -3, when: c => c.international },
  { title: 'Get some local cash', due: -4, when: c => c.international },
  { title: 'Download offline maps and make this app available offline', due: -2 },
  { title: 'Pack, using the packing list', due: -2 },
  { title: 'Weigh the bags against the airline allowance', due: -1, when: c => c.flying },
  { title: 'Online check-in for the first flight', due: -1, when: c => c.flying },
  { title: 'Home: plants, bins, fridge, lights and locks', due: -1 },
  { title: 'Keep receipts for anything you might claim on insurance', due: 0, phase: 'during', when: c => c.international },
  { title: 'Log the day’s spending before bed', due: 0, phase: 'during' },
  { title: 'Check out of the last stay: nothing left in the safe or chargers in the wall', due: 'end', phase: 'during' },
  { title: 'Settle up shared costs with your group', due: 'end+2', phase: 'after', when: c => c.payers > 1 },
  { title: 'Submit any insurance or refund claims', due: 'end+14', phase: 'after', when: c => c.international },
];

// Emergency numbers by ISO country code. Always double-check on arrival.
export const EMERGENCY = {
  MY: '999 (112 from mobiles)', OM: '9999', AE: '999 police · 998 ambulance', SA: '911', QA: '999', BH: '999', KW: '112',
  PK: '15 police · 1122 rescue', IN: '112', LK: '119 police · 1990 ambulance', MV: '119 police · 102 ambulance', BD: '999',
  TR: '112', GE: '112', AZ: '102 police · 103 ambulance', EG: '122 police · 123 ambulance', JO: '911', MA: '19 police · 15 ambulance',
  TH: '191 police · 1669 ambulance · 1155 tourist police', SG: '999 police · 995 ambulance', ID: '112', PH: '911', VN: '113 police · 115 ambulance',
  JP: '110 police · 119 ambulance', KR: '112 police · 119 ambulance', CN: '110 police · 120 ambulance', HK: '999',
  GB: '999 or 112', IE: '112 or 999', US: '911', CA: '911', AU: '000', NZ: '111', ZA: '10111 police · 10177 ambulance', KE: '999 or 112',
};
export const EU = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'NO', 'CH', 'IS'];
export const emergencyFor = cc => (cc ? EMERGENCY[cc] || (EU.includes(cc) ? '112' : '') : '');

export const CURRENCIES = ['OMR', 'AED', 'SAR', 'QAR', 'BHD', 'KWD', 'PKR', 'INR', 'MYR', 'SGD', 'THB', 'IDR', 'TRY', 'GEL', 'AZN', 'EGP', 'JOD', 'MAD', 'LKR', 'MVR', 'JPY', 'KRW', 'CNY', 'HKD', 'GBP', 'EUR', 'CHF', 'USD', 'CAD', 'AUD', 'NZD', 'ZAR'];
