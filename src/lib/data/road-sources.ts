import type { Project } from "./types";

export interface TenderCitation {
  kind: "road-tender" | "water-tender";
  reference: string;
  issuedOn: string;
  document: string;
  page: number;
  row: number;
  terms?: { page: number; summary: string };
}

export interface TrafficOrder {
  number: number;
  issuedOn: string;
  from: string;
  through: string;
  restriction: string;
  alternative: string;
  url: string;
}

export interface RoadEvidence {
  tender?: TenderCitation;
  order?: TrafficOrder;
}

// Cite the file rather than linking it: BMC requires permission for hyperlinks.
// Dates are the bid sale starts in the header tables. A schedule is neither an award nor a live tender.
const bids: Record<string, Omit<TenderCitation, "page" | "row">> = {
  "C-320": {
    kind: "road-tender",
    reference: "C-320",
    issuedOn: "2024-02-02",
    document: "ETH_8000061508_200224.pdf",
    terms: {
      page: 173,
      summary: "The bid specified 10 years for concrete thicker than 200 mm and 5 years for concrete 200 mm or thinner, footpaths and drains.",
    },
  },
  "E-322": {
    kind: "road-tender",
    reference: "E-322",
    issuedOn: "2024-02-02",
    document: "ETH_8000061452_200224.pdf",
    terms: {
      page: 175,
      summary: "The bid specified 10 years for concrete at least 280 mm thick, 5 years for footpaths and drains, and 2 years for bituminous concrete or mastic asphalt resurfacing.",
    },
  },
  "W-445": {
    kind: "water-tender",
    reference: "HE-C-WS-CCRD-07",
    issuedOn: "2024-08-19",
    document: "ETH_8000073474_Draft Tender.pdf",
  },
  "W-446": {
    kind: "water-tender",
    reference: "HE-C-WS-CCRD-08",
    issuedOn: "2024-08-19",
    document: "ETH_8000073411_Draft Tender.pdf",
  },
  "W-447": {
    kind: "water-tender",
    reference: "HE-C-WS-CCRD-09",
    issuedOn: "2024-10-15",
    document: "ETH_8000077527_Draft Tender.pdf",
  },
};

// Reviewed against the signed Marathi and English orders, not the listing's “Till Next Order”.
export const TRAFFIC_REVIEWED_ON = "2026-12-19";
const POLICE = "https://mtperp.mahatrafficechallan.gov.in/GetPublicNotice/";
const reviewedOrders: Record<string, { ward: string; road: string; order: TrafficOrder }> = {
  "nanepada-road-t-2024-12-21": {
    ward: "T",
    road: "Nanepada Road",
    order: {
      number: 215,
      issuedOn: "2026-10-19",
      from: "2026-10-20",
      through: "2027-05-31",
      restriction: "Police ordered Nanepada Road in Mulund East closed to all traffic for culvert reconstruction.",
      alternative: "Both police alternatives pass Mithagar Road, V.P.M. School and Shiva Temple.",
      url: `${POLICE}823787/202610190000_823787_Notification%20No%20215,%20Kanjurmarg%20Div,%20Nanepada%20Road%20Closed%20(1)_compressed.pdf`,
    },
  },
  "quarry-road-bhandup-west-s-2026-01-01": {
    ward: "S",
    road: "Quarry Road, Bhandup West",
    order: {
      number: 234,
      issuedOn: "2026-11-23",
      from: "2026-11-24",
      through: "2027-05-15",
      restriction: "Police ordered a one-way restriction for concreting. No traffic from Samarth Nagar towards LBS Marg.",
      alternative: "Police route towards LBS Marg: Subhash Road, Tank Road and Jangalmangal Road.",
      url: `${POLICE}824182/202611230000_824182_Notification%20no%20234%20Mulund%20Traffic%20division.pdf`,
    },
  },
  "p-balu-marg-g-s-x": {
    ward: "G/S",
    road: "P.Balu Marg",
    order: {
      number: 238,
      issuedOn: "2026-11-26",
      from: "2026-11-27",
      through: "2027-05-31",
      restriction: "Police allowed closures as needed for concreting and stormwater drains.",
      alternative: "Police alternative: Anant Vishram Nagvekar Marg and Eknath Buwa Hatiskar Marg.",
      url: `${POLICE}824248/202611270000_824248_58.%20Dadar%20-%20P.%20Balu%20rd.%20Notification%20238.pdf`,
    },
  },
  "shankarrao-naram-path-g-s-2025-10-10": {
    ward: "G/S",
    road: "Shankarrao Naram Path",
    order: {
      number: 243,
      issuedOn: "2026-12-01",
      from: "2026-12-02",
      through: "2027-05-31",
      restriction: "Police ordered one-way travel from Pandurang Budhkar Marg towards Ganpatrao Kadam Marg for concreting. No entry from Peninsula Signal towards Gopal Nagar. Two-way travel from Hanuman Galli. Vehicles leaving housing societies at the excavation must head towards Ganpatrao Kadam Marg.",
      alternative: "From Worli Naka, police route traffic via Poddar Junction, Glaxo Junction, Pandurang Budhkar Marg and Gopal Nagar Junction.",
      url: `${POLICE}824316/202612010000_824316_60.%20Worli%20-%20Shankarrao%20Naram%20rd.%20one%20way%20notification%20243.pdf`,
    },
  },
};

export function roadEvidence(
  project: Pick<Project, "id" | "ward" | "roadName" | "workCode" | "status"> & { bidRef?: [number, number] },
  todayIST: string,
): RoadEvidence {
  const evidence: RoadEvidence = {};
  if (project.status === "Deleted") return evidence;
  const reviewed = reviewedOrders[project.id];
  if (reviewed && reviewed.ward === project.ward && reviewed.road === project.roadName) {
    const { order } = reviewed;
    if (order.from <= todayIST && todayIST <= order.through) evidence.order = order;
  }
  if (project.bidRef && project.workCode) {
    const [page, row] = project.bidRef;
    evidence.tender = { ...bids[project.workCode], page, row };
  }
  return evidence;
}
