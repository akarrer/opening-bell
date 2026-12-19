// Names students know, matched to what can be traded. The price feed only finds exact spellings and
// listed names, so "nkie", "youtube" and "playstation" come back empty or as joke coins.
// Every entry is still looked up in the live feed, so one that stops trading simply drops out.

/** symbol | its everyday names | brands it owns ("word>How it reads") */
const LIST = `
AAPL|apple|iphone>Makes the iPhone,ipad>Makes the iPad,airpods>Makes AirPods,macbook>Makes the MacBook
MSFT|microsoft|xbox>Makes Xbox,minecraft>Owns Minecraft,linkedin>Owns LinkedIn,call of duty>Owns Call of Duty
GOOGL|google,alphabet|youtube>Owns YouTube,android>Makes Android,gmail>Makes Gmail,pixel>Makes the Pixel phone
AMZN|amazon|twitch>Owns Twitch,alexa>Makes Alexa,whole foods>Owns Whole Foods,ring>Owns Ring
META|meta|facebook>Owns Facebook,instagram>Owns Instagram,whatsapp>Owns WhatsApp,threads>Owns Threads,oculus>Makes Quest headsets
TSLA|tesla|
NVDA|nvidia|
AMD|amd,advanced micro devices|
INTC|intel|
NFLX|netflix|
DIS|disney,walt disney|marvel>Owns Marvel,star wars>Owns Star Wars,pixar>Owns Pixar,espn>Owns most of ESPN,hulu>Owns Hulu
SONY|sony|playstation>Makes PlayStation,crunchyroll>Owns Crunchyroll
NTDOY|nintendo|mario>Makes Mario games,pokemon>Owns part of Pokémon,nintendo switch>Makes the Switch,zelda>Makes Zelda
RBLX|roblox|
TTWO|take two,take-two|gta>Makes Grand Theft Auto,grand theft auto>Makes Grand Theft Auto,nba 2k>Makes NBA 2K
SPOT|spotify|
SNAP|snap|snapchat>Makes Snapchat
PINS|pinterest|
RDDT|reddit|
NKE|nike|jordan>Owns Jordan,jordans>Owns Jordan,converse>Owns Converse
ADDYY|adidas|
LULU|lululemon|
UAA|under armour|
CROX|crocs|
VFC|vf corporation|vans>Owns Vans,north face>Owns The North Face,timberland>Owns Timberland
DECK|deckers|ugg>Owns UGG,uggs>Owns UGG,hoka>Owns Hoka
ONON|on running,on cloud|
BIRK|birkenstock|
LEVI|levis,levi strauss|
GAP|gap|old navy>Owns Old Navy
ANF|abercrombie|hollister>Owns Hollister
AEO|american eagle|aerie>Owns Aerie
URBN|urban outfitters|
MCD|mcdonalds|
SBUX|starbucks|
CMG|chipotle|
YUM|yum brands|taco bell>Owns Taco Bell,kfc>Owns KFC,pizza hut>Owns Pizza Hut
QSR|restaurant brands|burger king>Owns Burger King,popeyes>Owns Popeyes,tim hortons>Owns Tim Hortons
WEN|wendys|
DPZ|dominos|
WING|wingstop|
SHAK|shake shack|
BROS|dutch bros|
CAVA|cava|
KO|coca cola,coke|sprite>Makes Sprite,fanta>Makes Fanta
PEP|pepsi,pepsico|doritos>Makes Doritos,cheetos>Makes Cheetos,hot cheetos>Makes Hot Cheetos,gatorade>Makes Gatorade,lays>Makes Lay's,mountain dew>Makes Mountain Dew
MNST|monster,monster energy|
CELH|celsius|
HSY|hershey,hersheys|reeses>Makes Reese's
MDLZ|mondelez|oreo>Makes Oreo,oreos>Makes Oreo,sour patch>Makes Sour Patch Kids
GIS|general mills|cheerios>Makes Cheerios
WMT|walmart|
TGT|target|
COST|costco|
KR|kroger|king soopers>Owns King Soopers
HD|home depot|
LOW|lowes|
BBY|best buy|
GME|gamestop|
FIVE|five below|
DLTR|dollar tree|
DG|dollar general|
TJX|tjx|tj maxx>Owns T.J. Maxx,marshalls>Owns Marshalls
ROST|ross|
ULTA|ulta|
ELF|elf beauty,e.l.f.|
EL|estee lauder|mac cosmetics>Owns MAC
CVS|cvs|
MAT|mattel|barbie>Makes Barbie,hot wheels>Makes Hot Wheels
HAS|hasbro|monopoly>Makes Monopoly,nerf>Makes Nerf
EBAY|ebay|
ETSY|etsy|
BABA|alibaba|
PDD|pdd|temu>Owns Temu
F|ford|mustang>Makes the Mustang
GM|general motors|chevy>Makes Chevrolet,chevrolet>Makes Chevrolet,cadillac>Makes Cadillac,corvette>Makes the Corvette
TM|toyota|lexus>Makes Lexus
HMC|honda|
RACE|ferrari|
RIVN|rivian|
HOG|harley davidson|
UBER|uber|
LYFT|lyft|
DASH|doordash|
ABNB|airbnb|
BA|boeing|
LUV|southwest,southwest airlines|
DAL|delta,delta airlines|
UAL|united airlines|
FDX|fedex|
UPS|ups|
T|at&t|
VZ|verizon|
TMUS|t-mobile,t mobile|
V|visa|
MA|mastercard|
PYPL|paypal|venmo>Owns Venmo
XYZ|block|cash app>Owns Cash App
JPM|jpmorgan,chase|
BAC|bank of america|
WFC|wells fargo|
COIN|coinbase|
HOOD|robinhood|
PLTR|palantir|
TKO|tko|wwe>Owns WWE,ufc>Owns UFC
LYV|live nation|ticketmaster>Owns Ticketmaster
AMC|amc|
CNK|cinemark|
FUN|six flags|
MTN|vail resorts|
XOM|exxon|
CVX|chevron|
JNJ|johnson and johnson|
PG|procter and gamble|tide>Makes Tide
PFE|pfizer|
SPY|s&p 500,sp 500,s&p|
QQQ|nasdaq|
VTI|total stock market|
BTC-USD|bitcoin,btc|
ETH-USD|ethereum,eth|
DOGE-USD|dogecoin,doge|
SOL-USD|solana|
XRP-USD|xrp,ripple|
ADA-USD|cardano|
LTC-USD|litecoin|
`;

const bare = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

interface Name { symbol: string; word: string; note?: string }
const NAMES: Name[] = LIST.trim().split("\n").flatMap((line) => {
  const [symbol, names, brands] = line.split("|");
  return [
    ...names.split(",").map((n) => ({ symbol, word: bare(n) })),
    ...brands.split(",").filter(Boolean).map((b) => { const [word, note] = b.split(">"); return { symbol, word: bare(word), note }; }),
  ];
});
const SYMBOLS = new Set(NAMES.map((n) => n.symbol));
export const isFamiliar = (symbol: string) => SYMBOLS.has(symbol);
export const familiarSymbols = () => [...SYMBOLS];

/** Edits to turn one word into another. Swapping two neighbors, the most common typo, counts as one. */
export function typos(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const same = a[i - 1] === b[j - 1] ? 0 : 1;
    rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + same);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
  }
  return rows[a.length][b.length];
}

/** Up to three well-known matches, best first. Misspellings only count when nothing is spelled right. */
export function familiar(query: string): { symbol: string; note?: string }[] {
  const q = bare(query);
  if (q.length < 2) return [];
  const scored = NAMES.flatMap((n) => {
    if (n.word === q) return [{ ...n, score: 0 }];
    if (q.length >= 3 && n.word.startsWith(q)) return [{ ...n, score: 1 }];
    if (q.length < 4 || n.word.length < 4 || n.word[0] !== q[0]) return [];
    const off = typos(q, n.word);
    return off <= (q.length >= 6 ? 2 : 1) ? [{ ...n, score: 1 + off }] : [];
  }).sort((a, b) => a.score - b.score);
  const best = scored[0]?.score;
  const seen = new Set<string>();
  return scored.filter((n) => (best <= 1 ? n.score <= 1 : n.score === best) && !seen.has(n.symbol) && seen.add(n.symbol))
    .slice(0, 3).map(({ symbol, note }) => (note ? { symbol, note } : { symbol }));
}
