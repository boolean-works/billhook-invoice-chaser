import type { CustomerKind } from "./types"

/**
 * The sample business's customers. All fictional: names were invented for the demo, and the business and the ones the
 * demo opens on were checked against Companies House and a web search. Every email address is @example.com.
 *
 * Archetype is how the scripted customer behaves in the simulation (see seed.ts RATES). "story" customers do only
 * what their story says, so the demo opens on the same situations every time.
 */
export type Archetype = "prompt" | "steady" | "slow" | "disputer" | "promiser" | "story"

export interface StoryEvent { on: string; h?: number; min?: number; kind: "query" | "promise" | "pay"; text: string; until?: string; amount?: number }
export interface StoryInvoice { issued: string; due: string; total: number; description: string; po?: string; events?: StoryEvent[] }

export interface SampleCustomer {
  name: string
  kind: CustomerKind
  contact: string
  email: string
  area: string
  archetype: Archetype
  /** Roughly how many days between invoices. */
  every: number
  /** Invoice size range in pounds. */
  range: [number, number]
  story?: StoryInvoice[]
}

const e = (local: string) => `${local}@example.com`

export const CUSTOMERS: SampleCustomer[] = [
  // ---- the demo opens on these ----
  {
    name: "Corrieburn Coffee", kind: "business", contact: "Kirsty", email: e("accounts.corrieburn"), area: "Finnieston", archetype: "story", every: 0, range: [0, 0],
    story: [{ issued: "2027-01-29", due: "2027-03-01", total: 684000, description: "Café fit-out: counter, back bar and banquette seating", po: "LSC-0117" }],
  },
  {
    name: "Pettigrew & Shaw Opticians", kind: "business", contact: "Euan", email: e("office.pettigrewshaw"), area: "Shawlands", archetype: "story", every: 0, range: [0, 0],
    story: [{ issued: "2027-01-22", due: "2027-02-22", total: 241560, description: "Display cabinets and frame wall" }],
  },
  {
    name: "Fiona Baird", kind: "consumer", contact: "Fiona", email: e("fiona.baird"), area: "Bearsden", archetype: "story", every: 0, range: [0, 0],
    story: [{ issued: "2027-02-18", due: "2027-03-04", total: 198000, description: "Fitted wardrobes, two bedrooms" }],
  },
  {
    name: "Pennant Dental Studio", kind: "business", contact: "Mhairi", email: e("practice.pennantdental"), area: "Partick", archetype: "story", every: 0, range: [0, 0],
    story: [{
      issued: "2027-01-12", due: "2027-02-12", total: 326400, description: "Reception desk and surgery storage",
      events: [{ on: "2027-02-19", h: 14, min: 12, kind: "query", text: "The reception desk was meant to include the cable tray and it doesn't. Can you sort that before we pay the full amount?" }],
    }],
  },
  {
    name: "Fenwick Row Lettings", kind: "business", contact: "Ross", email: e("accounts.fenwickrow"), area: "Dennistoun", archetype: "story", every: 0, range: [0, 0],
    story: [{
      issued: "2027-01-06", due: "2027-02-05", total: 115200, description: "Door replacement and ironmongery, 3 flats",
      events: [{ on: "2027-02-22", h: 11, min: 40, kind: "promise", text: "Sorry for the delay, our landlord payments got held up. We'll pay this in full by Wednesday 3rd March.", until: "2027-03-03" }],
    }],
  },
  {
    name: "Briar & Pine Interiors", kind: "business", contact: "Hamish", email: e("finance.briarpine"), area: "Merchant City", archetype: "story", every: 0, range: [0, 0],
    story: [{ issued: "2026-12-09", due: "2027-01-08", total: 438000, description: "Subcontract joinery: office fit-out, Bothwell Street", po: "BP-2291" }],
  },

  // ---- businesses ----
  { name: "Thrumcap Barbers", kind: "business", contact: "Calum", email: e("thrumcapbarbers"), area: "Kelvinbridge", archetype: "prompt", every: 25, range: [180, 900] },
  { name: "Quillwork Print Co", kind: "business", contact: "Eilidh", email: e("accounts.quillworkprint"), area: "Merchant City", archetype: "steady", every: 18, range: [350, 2200] },
  { name: "Larchmere Physio", kind: "business", contact: "Rory", email: e("admin.larchmerephysio"), area: "Hyndland", archetype: "prompt", every: 27, range: [300, 1600] },
  { name: "Fennick's Deli", kind: "business", contact: "Catriona", email: e("hello.fennicksdeli"), area: "Strathbungo", archetype: "steady", every: 20, range: [220, 1400] },
  { name: "Little Whinny Nursery", kind: "business", contact: "Shona", email: e("office.littlewhinny"), area: "Giffnock", archetype: "prompt", every: 22, range: [400, 2600] },
  { name: "Ochre & Ash Architects", kind: "business", contact: "Gregor", email: e("accounts.ochreash"), area: "Park", archetype: "steady", every: 14, range: [900, 5200] },
  { name: "Brambling Hair Rooms", kind: "business", contact: "Isla", email: e("bramblinghair"), area: "Hillhead", archetype: "slow", every: 22, range: [240, 1500] },
  { name: "Haddo Strength Club", kind: "business", contact: "Lachlan", email: e("finance.haddostrength"), area: "Cardonald", archetype: "steady", every: 18, range: [500, 3400] },
  { name: "Corkscrew & Kin Wine Bar", kind: "business", contact: "Duncan", email: e("corkscrewandkin"), area: "Shawlands", archetype: "slow", every: 16, range: [300, 2400] },
  { name: "Kelpie Lane Studios", kind: "business", contact: "Niamh", email: e("studio.kelpielane"), area: "Yorkhill", archetype: "promiser", every: 16, range: [400, 2800] },
  { name: "Rennick Fit-Out", kind: "business", contact: "Craig", email: e("payables.rennickfitout"), area: "Hillington", archetype: "steady", every: 10, range: [2500, 11000] },
  { name: "Gowan Lane Bakery", kind: "business", contact: "Lorna", email: e("gowanlanebakery"), area: "Newton Mearns", archetype: "prompt", every: 22, range: [200, 1200] },
  { name: "Stemhouse Florists", kind: "business", contact: "Heather", email: e("stemhouseflorists"), area: "Govanhill", archetype: "steady", every: 25, range: [180, 950] },
  { name: "Marginalia Books", kind: "business", contact: "Struan", email: e("marginaliabooks"), area: "Milngavie", archetype: "disputer", every: 20, range: [300, 2100] },
  { name: "Torque & Daughter Car Care", kind: "business", contact: "Kenny", email: e("torqueanddaughter"), area: "Parkhead", archetype: "slow", every: 18, range: [260, 1800] },
  { name: "Roastwright Coffee", kind: "business", contact: "Jamie", email: e("orders.roastwright"), area: "Anniesland", archetype: "prompt", every: 20, range: [400, 2600] },
  { name: "Craigellan Care Home", kind: "business", contact: "Ewan", email: e("admin.craigellancare"), area: "Knightswood", archetype: "disputer", every: 13, range: [600, 4200] },
  { name: "Inkhorn Tattoo", kind: "business", contact: "Mei", email: e("inkhorntattoo"), area: "Calton", archetype: "promiser", every: 27, range: [220, 1300] },
  { name: "Tallow & Ledger Accountants", kind: "business", contact: "Sanjay", email: e("office.tallowledger"), area: "Bothwell Street", archetype: "prompt", every: 18, range: [500, 3600] },
  { name: "Plate & Pewter Bistro", kind: "business", contact: "Tomasz", email: e("plateandpewter"), area: "Trongate", archetype: "slow", every: 16, range: [350, 2600] },
  { name: "Hollybrae Pharmacy", kind: "business", contact: "Ailsa", email: e("hollybraepharmacy"), area: "Queens Park", archetype: "steady", every: 22, range: [300, 2000] },
  { name: "Moodie Galbraith Shopfit", kind: "business", contact: "Fraser", email: e("accounts.moodiegalbraith"), area: "Cambuslang", archetype: "disputer", every: 10, range: [3000, 14000] },
  { name: "Whinny Burn Rowing Club", kind: "business", contact: "Iona", email: e("treasurer.whinnyburn"), area: "Yoker", archetype: "promiser", every: 27, range: [250, 1800] },
  { name: "Pith & Peel Juice Bar", kind: "business", contact: "Kieran", email: e("pithandpeel"), area: "Byres Road", archetype: "steady", every: 22, range: [200, 1300] },

  // ---- homeowners (consumers: no statutory interest, ever) ----
  { name: "Alasdair Munro", kind: "consumer", contact: "Alasdair", email: e("alasdair.munro"), area: "Milngavie", archetype: "steady", every: 54, range: [450, 3800] },
  { name: "Priya Nair", kind: "consumer", contact: "Priya", email: e("priya.nair"), area: "Clarkston", archetype: "prompt", every: 54, range: [600, 4800] },
  { name: "Callum and Jo Reid", kind: "consumer", contact: "Callum", email: e("reid.household"), area: "Cathcart", archetype: "slow", every: 54, range: [450, 2600] },
]

export const JOBS = {
  trade: [
    "Shopfront joinery and signage board",
    "Counter and back-bar build",
    "Shelving and display units",
    "Door replacement and ironmongery",
    "Office partitions: studwork and doors",
    "Bespoke reception desk",
    "Skirting, facings and window boards",
    "Fire doors supplied, hung and certified",
    "Kitchen carcass fit-out",
    "Snagging and minor works",
    "Banquette seating build",
    "Storage room shelving",
  ],
  home: [
    "Fitted wardrobes",
    "Staircase balustrade",
    "Internal doors supplied and hung",
    "Kitchen fitting",
    "Sash window repairs",
    "Built-in bookcases",
  ],
}
