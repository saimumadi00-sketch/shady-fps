// Bangla for the whole interface. The game writes English; with Bangla chosen, this file
// rewrites each piece of text as it reaches the page, so no other module knows about it.
// Anything missing here simply stays in English.
const WORDS = {
  // Front end
  Offline: "অফলাইন",
  "Offline arena": "অফলাইন ময়দান",
  "Private room": "প্রাইভেট রুম",
  Operator: "যোদ্ধা",
  Operators: "যোদ্ধারা",
  Mission: "মিশন",
  Settings: "সেটিংস",
  Mode: "মোড",
  Map: "ম্যাপ",
  Bots: "বট",
  Easy: "সহজ",
  Normal: "স্বাভাবিক",
  Hard: "কঠিন",
  "Kills to win": "জিততে কিল",
  "Tickets per team": "দলপ্রতি টিকিট",
  "Time limit": "সময়সীমা",
  "Score limit": "স্কোর সীমা",
  Deploy: "যুদ্ধে নামুন",
  Loading: "লোড হচ্ছে",
  "Preparing the arena…": "ময়দান তৈরি হচ্ছে…",
  "You and 9 bots, offline": "আপনি ও ৯টি বট, অফলাইন",
  "Back to operator": "যোদ্ধায় ফিরুন",
  "Team Deathmatch": "টিম ডেথম্যাচ",
  Conquest: "দখলযুদ্ধ",
  "FreeDM Outpost": "ফ্রিডিএম আউটপোস্ট",
  "FreeDM outpost": "ফ্রিডিএম আউটপোস্ট",
  Outpost: "আউটপোস্ট",
  // Classes and kit
  Class: "শ্রেণি",
  Assault: "অ্যাসল্ট",
  Engineer: "ইঞ্জিনিয়ার",
  Support: "সাপোর্ট",
  Recon: "রিকন",
  rifleman: "রাইফেলধারী",
  "close quarters": "কাছের লড়াই",
  "lane control": "পথ দখলে রাখা",
  marksman: "নিশানাবাজ",
  Weapon: "অস্ত্র",
  "Weapon ratings": "অস্ত্রের মান",
  Damage: "ক্ষতি",
  "Fire rate": "গুলির গতি",
  Range: "পাল্লা",
  Handling: "নিয়ন্ত্রণ",
  Mobility: "চলাচল",
  Sight: "সাইট",
  Finish: "রং",
  "(cosmetic)": "(শুধু দেখতে)",
  "Factory sights": "সাধারণ সাইট",
  "Reflex sight": "রিফ্লেক্স সাইট",
  Scope: "স্কোপ",
  Graphite: "গ্রাফাইট",
  "Desert sand": "মরুর বালি",
  "Olive drab": "জলপাই সবুজ",
  Sidearm: "পিস্তল",
  Pistol: "পিস্তল",
  "Assault rifle": "অ্যাসল্ট রাইফেল",
  "Submachine gun": "সাবমেশিনগান",
  "Marksman rifle": "নিশানাবাজ রাইফেল",
  "Light machine gun": "লাইট মেশিনগান",
  "Versatile medium-range fighting with a full-size assault rifle.":
    "পুরো মাপের অ্যাসল্ট রাইফেল নিয়ে মাঝারি দূরত্বে সব ধরনের লড়াই।",
  "Holds lanes with a 100-round LMG; slow to reload and reposition.":
    "১০০ গুলির মেশিনগান দিয়ে পথ আটকে রাখে; রিলোড আর জায়গা বদলে ধীর।",
  "Fast handling and accurate moving fire with a compact SMG.":
    "ছোট সাবমেশিনগান নিয়ে দ্রুত চলা আর চলন্ত অবস্থায় নিখুঁত গুলি।",
  "Precise long-range shots and headshots with a marksman rifle.":
    "নিশানাবাজ রাইফেলে দূর থেকে নিখুঁত গুলি আর হেডশট।",
  "Versatile automatic rifle; strongest all-round at medium range.":
    "সব কাজের স্বয়ংক্রিয় রাইফেল; মাঝারি দূরত্বে সবচেয়ে ভালো।",
  "Fast handling and accurate moving fire; falls off quickly at range.":
    "দ্রুত হাতে আসে, চলতে চলতেও নিখুঁত; দূরে ক্ষতি দ্রুত কমে যায়।",
  "Quick-drawing semi-automatic backup with a short useful range.":
    "চট করে বের করা যায় এমন আধা-স্বয়ংক্রিয় পিস্তল; পাল্লা কম।",
  "Precise semi-automatic shots and 2x headshots; poor hip fire.":
    "নিখুঁত আধা-স্বয়ংক্রিয় গুলি, হেডশটে দ্বিগুণ ক্ষতি; নিশানা ছাড়া দুর্বল।",
  "100-round belt for sustained lane control; slow to handle and reload.":
    "১০০ গুলির বেল্টে লম্বা সময় পথ আটকে রাখে; নাড়াচাড়া ও রিলোড ধীর।",
  "Hard-hitting automatic rifle; kicks more than the assault rifle.":
    "জোরালো স্বয়ংক্রিয় রাইফেল; অ্যাসল্ট রাইফেলের চেয়ে বেশি ঝাঁকি দেয়।",
  "The first assault rifle: slower, steadier automatic fire.":
    "প্রথম অ্যাসল্ট রাইফেল: গুলি ধীর, কিন্তু স্থির।",
  "Eight heavy semi-automatic rounds; the clip pings out when empty.":
    "আটটি ভারী আধা-স্বয়ংক্রিয় গুলি; খালি হলে ক্লিপ টিং করে বেরিয়ে যায়।",
  "Heavy .45 submachine gun; strong up close, short reach.":
    "ভারী .৪৫ সাবমেশিনগান; কাছে জোরালো, পাল্লা কম।",
  "Slow-firing, very controllable submachine gun.":
    "ধীর গতির, খুব নিয়ন্ত্রণযোগ্য সাবমেশিনগান।",
  "Modern .45 submachine gun; fewer rounds, more reach.":
    "আধুনিক .৪৫ সাবমেশিনগান; গুলি কম, পাল্লা বেশি।",
  "Scoped bolt-action rifle: one round at a time, lethal to the head at any range.":
    "স্কোপওয়ালা বোল্ট-অ্যাকশন রাইফেল: একবারে একটি গুলি, মাথায় লাগলে যেকোনো দূরত্বে মৃত্যু।",
  "Scoped semi-automatic rifle; hits harder and slower than the marksman rifle.":
    "স্কোপওয়ালা আধা-স্বয়ংক্রিয় রাইফেল; নিশানাবাজ রাইফেলের চেয়ে জোরালো ও ধীর।",
  "Tears through a 50-round drum at 1,100 rounds a minute.":
    "মিনিটে ১,১০০ গুলির গতিতে ৫০ গুলির ড্রাম শেষ করে ফেলে।",
  "Modern belt-fed machine gun: 100 rounds, lighter and faster than the LMG.":
    "আধুনিক বেল্টের মেশিনগান: ১০০ গুলি, এলএমজির চেয়ে হালকা ও দ্রুত।",
  // Maps
  "Old Dhaka": "পুরান ঢাকা",
  Sadarghat: "সদরঘাট",
  "Lalbagh Fort": "লালবাগ কেল্লা",
  "Shankhari Bazar, Puran Dhaka": "শাঁখারী বাজার, পুরান ঢাকা",
  "Buriganga riverfront, Dhaka": "বুড়িগঙ্গার তীর, ঢাকা",
  "Lalbagh, Puran Dhaka": "লালবাগ, পুরান ঢাকা",
  "One bazaar street, six galis, two courtyards":
    "এক বাজারের রাস্তা, ছয় গলি, দুই উঠান",
  "Launch terminal, open quay, cargo stacks":
    "লঞ্চ টার্মিনাল, খোলা ঘাট, মালের স্তূপ",
  "Walled garden, domed tomb, broken arcades":
    "প্রাচীরঘেরা বাগান, গম্বুজওয়ালা সমাধি, ভাঙা খিলান",
  "Three sectors, two teams, one outpost": "তিন সেক্টর, দুই দল, এক আউটপোস্ট",
  "Puran Dhaka's crowded lanes. Fight down the bazaar between rickshaws and tea stalls, or slip through the galis and courtyard houses to flank.":
    "পুরান ঢাকার ঘিঞ্জি গলি। রিকশা আর চায়ের দোকানের ফাঁকে বাজার ধরে লড়ুন, কিংবা গলি আর উঠানবাড়ি পেরিয়ে পাশ থেকে আঘাত করুন।",
  "The river port on the Buriganga. Push through the waiting shed, work the cargo on the quay under the moored launches, or cut behind the terminal offices.":
    "বুড়িগঙ্গার নদীবন্দর। যাত্রীছাউনি পেরিয়ে এগোন, ঘাটে বাঁধা লঞ্চের নিচে মালের আড়ালে লড়ুন, কিংবা টার্মিনাল অফিসের পেছন দিয়ে ঘুরে যান।",
  "A Mughal garden behind red brick ramparts. Hold the tomb's four doorways, duel across the fountains and hedges, or move under the ruined arcades.":
    "লাল ইটের প্রাচীরের ভেতর মুঘল বাগান। সমাধির চার দরজা দখলে রাখুন, ফোয়ারা আর ঝোপের এপার-ওপার লড়ুন, কিংবা ভাঙা খিলানের নিচ দিয়ে এগোন।",
  "Capture A, B and C. Holding more sectors drains the enemy's tickets, and every death costs a ticket. The team with tickets left wins.":
    "A, B ও C দখল করুন। বেশি সেক্টর হাতে থাকলে শত্রুর টিকিট কমে, আর প্রতি মৃত্যুতে যায় একটি টিকিট। শেষে যাদের টিকিট থাকে তারাই জেতে।",
  "drawn to scale": "মাপমতো আঁকা",
  "grid squares 5 m": "প্রতি ঘর ৫ মি",
  "FreeDM Outpost, from Freedoom (BSD-3-Clause), drawn to scale":
    "ফ্রিডিএম আউটপোস্ট, Freedoom থেকে (BSD-3-Clause), মাপমতো আঁকা",
  // Names
  You: "আপনি",
  Rahim: "রহিম",
  Karim: "করিম",
  Jamal: "জামাল",
  Sumon: "সুমন",
  Rafiq: "রফিক",
  Hasan: "হাসান",
  Kamal: "কামাল",
  Babul: "বাবুল",
  Shafiq: "শফিক",
  BNP: "বিএনপি",
  BAL: "বিএএল",
  // Private rooms
  "Your team": "আপনার দল",
  "Enemy team": "শত্রু দল",
  "Room code": "রুম কোড",
  "8 characters": "৮টি অক্ষর",
  "Create room": "রুম খুলুন",
  "Join room": "রুমে ঢুকুন",
  "Leave room": "রুম ছাড়ুন",
  "Copy invite link": "আমন্ত্রণ লিংক কপি",
  "Invite link copied.": "আমন্ত্রণ লিংক কপি হয়েছে।",
  "Start shared match": "ম্যাচ শুরু করুন",
  "Restart shared match": "ম্যাচ আবার শুরু করুন",
  "Waiting for host": "হোস্টের অপেক্ষায়",
  "Enter shared match": "ম্যাচে ঢুকুন",
  "Waiting for room": "রুমের অপেক্ষায়",
  "Private room for up to 10 players": "সর্বোচ্চ ১০ জনের প্রাইভেট রুম",
  "Invite friends, pick a team, play together":
    "বন্ধুদের ডাকুন, দল বাছুন, একসঙ্গে খেলুন",
  "Open this page from your multiplayer server.":
    "আপনার মাল্টিপ্লেয়ার সার্ভার থেকে এই পাতা খুলুন।",
  "you are the host": "আপনি হোস্ট",
  "the host starts the match": "হোস্ট ম্যাচ শুরু করবেন",
  waiting: "অপেক্ষায়",
  playing: "চলছে",
  ended: "শেষ",
  paused: "বিরতিতে",
  "Left the room.": "রুম ছেড়েছেন।",
  // Settings
  Profile: "প্রোফাইল",
  Callsign: "ডাকনাম",
  Audio: "শব্দ",
  Sound: "শব্দ চালু",
  Volume: "ভলিউম",
  Controls: "নিয়ন্ত্রণ",
  "Mouse sensitivity": "মাউসের সংবেদনশীলতা",
  "Aim-down-sights sensitivity": "নিশানার সময় সংবেদনশীলতা",
  "Touch look sensitivity": "স্পর্শে তাকানোর সংবেদনশীলতা",
  "Invert vertical look": "উপর-নিচ উল্টো করুন",
  Video: "ভিডিও",
  "Field of view": "দৃষ্টিসীমা",
  Crosshair: "ক্রসহেয়ার",
  Mint: "পুদিনা",
  White: "সাদা",
  Amber: "অম্বর",
  Pink: "গোলাপি",
  Graphics: "গ্রাফিক্স",
  Low: "কম",
  Medium: "মাঝারি",
  High: "বেশি",
  "Auto resolution": "স্বয়ংক্রিয় রেজোলিউশন",
  "Limit to 30 fps (cooler, saves battery)":
    "৩০ এফপিএসে সীমিত (ঠান্ডা থাকে, ব্যাটারি বাঁচে)",
  "Show performance stats": "পারফরম্যান্সের তথ্য দেখান",
  "Reduced motion": "কম নড়াচড়া",
  "Left stick move": "বাঁ স্টিকে চলুন",
  "SPRINT locks a run (or push the stick fully)":
    "দৌড় চাপলে দৌড়াতেই থাকবেন (বা স্টিক পুরো ঠেলুন)",
  "Drag the right side to look": "তাকাতে ডান দিকে টানুন",
  "Hold FIRE and drag to steer while shooting":
    "গুলি চেপে ধরে টেনে নিশানা ঘোরান",
  "AIM toggles sights": "নিশানা চাপলে সাইট ওঠে-নামে",
  "CROUCH, or slide while sprinting": "নিচু হোন, দৌড়ের সময় স্লাইড",
  "JUMP, also cancels a slide": "লাফ, স্লাইডও বাতিল করে",
  RELOAD: "রিলোড",
  "SWAP primary / pistol": "বদল: মূল অস্ত্র / পিস্তল",
  "PAUSE top right": "উপরে ডানে বিরতি",
  "Key bindings": "কি সেটিং",
  "Select a key to change it. Esc cancels.":
    "বদলাতে একটি কি বাছুন। Esc চাপলে বাতিল।",
  "Mouse: left fire": "মাউস: বাঁয়ে গুলি",
  "right aim": "ডানে নিশানা",
  "wheel swap": "চাকায় অস্ত্র বদল",
  "Esc pause": "Esc বিরতি",
  "Reset keys": "কি আগের মতো করুন",
  "Keys reset to defaults.": "সব কি আগের মতো হয়েছে।",
  "Press a key": "একটি কি চাপুন",
  "Unchanged.": "বদলানো হয়নি।",
  "Move forward": "সামনে যান",
  "Move back": "পেছনে যান",
  "Move left": "বাঁয়ে যান",
  "Move right": "ডানে যান",
  "Jump / cancel slide": "লাফ / স্লাইড বাতিল",
  "Crouch / slide": "নিচু হোন / স্লাইড",
  "Swap weapon": "অস্ত্র বদল",
  "Primary weapon": "মূল অস্ত্র",
  // In the match
  Pause: "বিরতি",
  Health: "স্বাস্থ্য",
  "Low health": "স্বাস্থ্য কম",
  Fire: "গুলি",
  Aim: "নিশানা",
  Reload: "রিলোড",
  Jump: "লাফ",
  Crouch: "নিচু",
  Sprint: "দৌড়",
  Swap: "বদল",
  Skip: "এড়িয়ে যান",
  Fight: "লড়াই!",
  "Press Enter to skip": "এড়াতে Enter চাপুন",
  Automatic: "স্বয়ংক্রিয়",
  "Semi-automatic": "আধা-স্বয়ংক্রিয়",
  "Low ammo": "গুলি কম",
  Empty: "খালি",
  "tap Reload": "রিলোড চাপুন",
  "Last rounds": "শেষ কটি গুলি",
  "No ammo": "গুলি নেই",
  "switch weapon": "অস্ত্র বদলান",
  "Out of ammo": "গুলি শেষ",
  "resupply at base or eliminate": "ঘাঁটিতে গুলি নিন বা শত্রু মারুন",
  "Spawn shield": "সুরক্ষা ঢাল",
  "firing ends it": "গুলি করলে শেষ",
  Resupplied: "গুলি ভরা হয়েছে",
  Sliding: "স্লাইড করছেন",
  Sprinting: "দৌড়াচ্ছেন",
  "JUMP to cancel": "লাফ চাপলে বাতিল",
  "CROUCH to slide": "নিচু চাপলে স্লাইড",
  "or wheel swaps weapon": "বা চাকায় অস্ত্র বদল",
  "Esc pauses": "Esc চাপলে বিরতি",
  "Mouse capture unavailable: hold the right button and drag to aim":
    "মাউস ধরা যায়নি: ডান বোতাম চেপে টেনে নিশানা করুন",
  "Get back in the fight": "লড়াইয়ে ফিরুন",
  "You left the battlefield": "আপনি যুদ্ধক্ষেত্র ছেড়েছেন",
  "You left the fight": "আপনি লড়াই ছেড়েছেন",
  "You were eliminated": "আপনি মারা পড়েছেন",
  "Back in the fight in": "লড়াইয়ে ফিরবেন",
  "Unlimited respawns": "যতবার খুশি ফিরুন",
  "This cost your team one ticket": "দলের একটি টিকিট গেল",
  "eliminated with a headshot": "হেডশটে মারলেন",
  eliminated: "মারলেন",
  Tickets: "টিকিট",
  "hold sectors": "সেক্টর ধরে রাখুন",
  Contested: "লড়াই চলছে",
  Neutral: "কারও নয়",
  "West Depot": "পশ্চিম ডিপো",
  "Central Yard": "মাঝের উঠান",
  "East Relay": "পূর্ব রিলে",
  N: "উ",
  E: "পূ",
  S: "দ",
  W: "প",
  // Pause and results
  Paused: "বিরতি",
  "Combat is paused.": "লড়াই থেমে আছে।",
  "Your controls are stopped. The shared match continues.":
    "আপনার নিয়ন্ত্রণ থেমে আছে। ম্যাচ চলছে।",
  "Device rotated. Return to landscape, then resume.":
    "ফোন ঘুরে গেছে। আড়াআড়ি করে আবার শুরু করুন।",
  "Graphics restored. Resume when ready.":
    "গ্রাফিক্স ফিরেছে। তৈরি হলে শুরু করুন।",
  "Equip weapon": "অস্ত্র নিন",
  "Resume match": "খেলা চালিয়ে যান",
  "Return to setup": "শুরুর পর্দায় ফিরুন",
  "Play again": "আবার খেলুন",
  Draw: "ড্র",
  Player: "খেলোয়াড়",
  Team: "দল",
  Kills: "কিল",
  Deaths: "মৃত্যু",
  "Rotate your device": "ফোন ঘোরান",
  "Turn your phone or tablet sideways to play.":
    "খেলতে ফোন বা ট্যাবলেট আড়াআড়ি ধরুন।",
  "The arena couldn't start": "ময়দান চালু করা গেল না",
  "Try again": "আবার চেষ্টা করুন",
};
// Sentences with a value in them; each captured part is translated in turn.
const SENTENCES = [
  [/^(.+\.) Carries the (.+) and a pistol\.$/, "$1 সঙ্গে $2 ও একটি পিস্তল।"],
  [/^(.+\.) (\d+) rounds$/, "$1 $2 গুলি"],
  [/^(.+) \(sidearm\)$/, "$1 (সাইডআর্ম)"],
  [/^Room (\S+)$/, "রুম $1"],
  [/^(\d+) rounds$/, "$1 গুলি"],
  [/^(\S+) damage \((\S+) m\)$/, "ক্ষতি $1 ($2 মি)"],
  [/^([\d.]+)x head$/, "মাথায় $1 গুণ"],
  [/^([\d,]+) RPM$/, "মিনিটে $1 গুলি"],
  [/^([\d.]+)s reload$/, "রিলোড $1 সে"],
  [/^(\d+) kills$/, "$1 কিল"],
  [/^(\d+) minutes$/, "$1 মিনিট"],
  [/^First to (\d+)$/, "আগে $1 কিল"],
  [/^(\d+) eliminations?$/, "$1 কিল"],
  [/^(\d+) deaths?$/, "$1 মৃত্যু"],
  [/^(\d+) m$/, "$1 মি"],
  [/^Reloading ([\d.]+) s$/, "রিলোড হচ্ছে $1 সে"],
  [/^(\S+) to reload$/, "$1 চেপে রিলোড"],
  [/^(\S+) to cancel$/, "$1 চাপলে বাতিল"],
  [/^(.+) to slide$/, "$1 চাপলে স্লাইড"],
  [/^(.+) then (.+)$/, "$1 তারপর $2"],
  [/^(\S+) or (\S+)$/, "$1 বা $2"],
  [/^(\S+) or wheel swaps weapon$/, "$1 বা চাকায় অস্ত্র বদল"],
  [/^Deployed at (.+)$/, "$1 থেকে নামলেন"],
  [/^Eliminated (.+)$/, "$1 শেষ"],
  [/^Headshot$/, "হেডশট"],
  [/^(.+) got you with a headshot$/, "$1 আপনাকে হেডশট করেছে"],
  [/^(.+) eliminated you$/, "$1 আপনাকে মেরেছে"],
  [/^(\S+) takes (\d+%)$/, "$1 নিচ্ছে $2"],
  [/^(\S+) clears (\d+%)$/, "$1 মুক্ত করছে $2"],
  [/^(\S+) holds$/, "$1 এর দখলে"],
  [/^(\S+) wins$/, "$1 জিতেছে"],
  [
    /^Press a key for (.+)\. Esc cancels\.$/,
    "$1: একটি কি চাপুন। Esc চাপলে বাতিল।",
  ],
  [
    /^(.+) is reserved\. Choose another key\.$/,
    "$1 ব্যবহার করা যাবে না। অন্য কি বাছুন।",
  ],
];
const digits = (s) =>
  s.replace(/\d/g, (d) => String.fromCharCode(0x09e6 + Number(d)));
export function translate(source) {
  const [, before, s, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(source),
    plain = s.replace(/\s+/g, " ");
  if (!plain) return source;
  let out = Object.hasOwn(WORDS, plain) ? WORDS[plain] : null;
  if (out === null) {
    for (const [pattern, into] of SENTENCES) {
      const found = pattern.exec(plain);
      if (!found) continue;
      out = into.replace(/\$(\d)/g, (_, i) => translate(found[i]));
      break;
    }
    // Lists joined by a dot are translated item by item.
    if (out === null)
      out = plain.includes(" · ")
        ? s
            .split(/(\s+·\s+)/)
            .map((part, i) => (i % 2 ? part : translate(part)))
            .join("")
        : s;
  }
  // Bangla numerals, except in codes and names still written in Latin letters (AK-74).
  return before + (/[A-Za-z]/.test(out) ? out : digits(out)) + after;
}

const SKIP = "script, style, #stats, #roomCode, #roomRoster";
function rewrite(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (!node.data.trim() || node.parentElement?.closest(SKIP)) return;
    const bangla = translate(node.data);
    if (bangla !== node.data) node.data = bangla;
  } else if (node.nodeType === Node.ELEMENT_NODE && !node.matches(SKIP)) {
    for (const name of ["aria-label", "placeholder", "alt"]) {
      const value = node.getAttribute(name);
      if (value) node.setAttribute(name, translate(value));
    }
    for (const child of node.childNodes) rewrite(child);
  }
}
// Observers run before the next paint, so the English is never seen.
export function speakBangla(root = document.body) {
  document.documentElement.lang = "bn";
  rewrite(root);
  new MutationObserver((changes) => {
    for (const { type, target, addedNodes } of changes)
      if (type === "characterData") rewrite(target);
      else for (const node of addedNodes) rewrite(node);
  }).observe(root, { childList: true, characterData: true, subtree: true });
}
