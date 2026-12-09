// Nifty Weekly Options - Manually curated for current week
// Expiry: 2026-12-15 (Next Tuesday)
// Range: every listed strike (19800 to 31400); callers filter ATM ± 20 strikes

export interface NiftyOption {
  security_id: string;
  strike: number;
  type: 'CE' | 'PE';
}

// Current week expiry date (auto-updated by generateWeeklyOptions.cjs)
export const CURRENT_EXPIRY_DATE = '2026-12-15';
export const CURRENT_EXPIRY_FORMATTED = '15-DEC-26';

export const NIFTY_WEEKLY_OPTIONS: NiftyOption[] = [
  {
    "security_id": "52511",
    "strike": 19800,
    "type": "PE"
  },
  {
    "security_id": "52510",
    "strike": 19800,
    "type": "CE"
  },
  {
    "security_id": "52513",
    "strike": 19850,
    "type": "PE"
  },
  {
    "security_id": "52512",
    "strike": 19850,
    "type": "CE"
  },
  {
    "security_id": "52515",
    "strike": 19900,
    "type": "PE"
  },
  {
    "security_id": "52514",
    "strike": 19900,
    "type": "CE"
  },
  {
    "security_id": "52519",
    "strike": 19950,
    "type": "PE"
  },
  {
    "security_id": "52518",
    "strike": 19950,
    "type": "CE"
  },
  {
    "security_id": "52521",
    "strike": 20000,
    "type": "PE"
  },
  {
    "security_id": "52520",
    "strike": 20000,
    "type": "CE"
  },
  {
    "security_id": "52528",
    "strike": 20050,
    "type": "PE"
  },
  {
    "security_id": "52527",
    "strike": 20050,
    "type": "CE"
  },
  {
    "security_id": "52535",
    "strike": 20100,
    "type": "PE"
  },
  {
    "security_id": "52534",
    "strike": 20100,
    "type": "CE"
  },
  {
    "security_id": "52537",
    "strike": 20150,
    "type": "PE"
  },
  {
    "security_id": "52536",
    "strike": 20150,
    "type": "CE"
  },
  {
    "security_id": "52539",
    "strike": 20200,
    "type": "PE"
  },
  {
    "security_id": "52538",
    "strike": 20200,
    "type": "CE"
  },
  {
    "security_id": "52541",
    "strike": 20250,
    "type": "PE"
  },
  {
    "security_id": "52540",
    "strike": 20250,
    "type": "CE"
  },
  {
    "security_id": "52543",
    "strike": 20300,
    "type": "PE"
  },
  {
    "security_id": "52542",
    "strike": 20300,
    "type": "CE"
  },
  {
    "security_id": "52546",
    "strike": 20350,
    "type": "PE"
  },
  {
    "security_id": "52544",
    "strike": 20350,
    "type": "CE"
  },
  {
    "security_id": "52548",
    "strike": 20400,
    "type": "PE"
  },
  {
    "security_id": "52547",
    "strike": 20400,
    "type": "CE"
  },
  {
    "security_id": "52550",
    "strike": 20450,
    "type": "PE"
  },
  {
    "security_id": "52549",
    "strike": 20450,
    "type": "CE"
  },
  {
    "security_id": "52552",
    "strike": 20500,
    "type": "PE"
  },
  {
    "security_id": "52551",
    "strike": 20500,
    "type": "CE"
  },
  {
    "security_id": "52554",
    "strike": 20550,
    "type": "PE"
  },
  {
    "security_id": "52553",
    "strike": 20550,
    "type": "CE"
  },
  {
    "security_id": "52556",
    "strike": 20600,
    "type": "PE"
  },
  {
    "security_id": "52555",
    "strike": 20600,
    "type": "CE"
  },
  {
    "security_id": "52558",
    "strike": 20650,
    "type": "PE"
  },
  {
    "security_id": "52557",
    "strike": 20650,
    "type": "CE"
  },
  {
    "security_id": "52561",
    "strike": 20700,
    "type": "PE"
  },
  {
    "security_id": "52560",
    "strike": 20700,
    "type": "CE"
  },
  {
    "security_id": "52563",
    "strike": 20750,
    "type": "PE"
  },
  {
    "security_id": "52562",
    "strike": 20750,
    "type": "CE"
  },
  {
    "security_id": "52565",
    "strike": 20800,
    "type": "PE"
  },
  {
    "security_id": "52564",
    "strike": 20800,
    "type": "CE"
  },
  {
    "security_id": "52567",
    "strike": 20850,
    "type": "PE"
  },
  {
    "security_id": "52566",
    "strike": 20850,
    "type": "CE"
  },
  {
    "security_id": "52569",
    "strike": 20900,
    "type": "PE"
  },
  {
    "security_id": "52568",
    "strike": 20900,
    "type": "CE"
  },
  {
    "security_id": "52571",
    "strike": 20950,
    "type": "PE"
  },
  {
    "security_id": "52570",
    "strike": 20950,
    "type": "CE"
  },
  {
    "security_id": "52573",
    "strike": 21000,
    "type": "PE"
  },
  {
    "security_id": "52572",
    "strike": 21000,
    "type": "CE"
  },
  {
    "security_id": "52575",
    "strike": 21050,
    "type": "PE"
  },
  {
    "security_id": "52574",
    "strike": 21050,
    "type": "CE"
  },
  {
    "security_id": "52577",
    "strike": 21100,
    "type": "PE"
  },
  {
    "security_id": "52576",
    "strike": 21100,
    "type": "CE"
  },
  {
    "security_id": "52579",
    "strike": 21150,
    "type": "PE"
  },
  {
    "security_id": "52578",
    "strike": 21150,
    "type": "CE"
  },
  {
    "security_id": "52581",
    "strike": 21200,
    "type": "PE"
  },
  {
    "security_id": "52580",
    "strike": 21200,
    "type": "CE"
  },
  {
    "security_id": "52583",
    "strike": 21250,
    "type": "PE"
  },
  {
    "security_id": "52582",
    "strike": 21250,
    "type": "CE"
  },
  {
    "security_id": "52585",
    "strike": 21300,
    "type": "PE"
  },
  {
    "security_id": "52584",
    "strike": 21300,
    "type": "CE"
  },
  {
    "security_id": "52587",
    "strike": 21350,
    "type": "PE"
  },
  {
    "security_id": "52586",
    "strike": 21350,
    "type": "CE"
  },
  {
    "security_id": "52589",
    "strike": 21400,
    "type": "PE"
  },
  {
    "security_id": "52588",
    "strike": 21400,
    "type": "CE"
  },
  {
    "security_id": "52595",
    "strike": 21450,
    "type": "PE"
  },
  {
    "security_id": "52594",
    "strike": 21450,
    "type": "CE"
  },
  {
    "security_id": "52597",
    "strike": 21500,
    "type": "PE"
  },
  {
    "security_id": "52596",
    "strike": 21500,
    "type": "CE"
  },
  {
    "security_id": "52599",
    "strike": 21550,
    "type": "PE"
  },
  {
    "security_id": "52598",
    "strike": 21550,
    "type": "CE"
  },
  {
    "security_id": "52601",
    "strike": 21600,
    "type": "PE"
  },
  {
    "security_id": "52600",
    "strike": 21600,
    "type": "CE"
  },
  {
    "security_id": "52603",
    "strike": 21650,
    "type": "PE"
  },
  {
    "security_id": "52602",
    "strike": 21650,
    "type": "CE"
  },
  {
    "security_id": "52605",
    "strike": 21700,
    "type": "PE"
  },
  {
    "security_id": "52604",
    "strike": 21700,
    "type": "CE"
  },
  {
    "security_id": "52607",
    "strike": 21750,
    "type": "PE"
  },
  {
    "security_id": "52606",
    "strike": 21750,
    "type": "CE"
  },
  {
    "security_id": "52609",
    "strike": 21800,
    "type": "PE"
  },
  {
    "security_id": "52608",
    "strike": 21800,
    "type": "CE"
  },
  {
    "security_id": "52611",
    "strike": 21850,
    "type": "PE"
  },
  {
    "security_id": "52610",
    "strike": 21850,
    "type": "CE"
  },
  {
    "security_id": "52616",
    "strike": 21900,
    "type": "PE"
  },
  {
    "security_id": "52613",
    "strike": 21900,
    "type": "CE"
  },
  {
    "security_id": "52618",
    "strike": 21950,
    "type": "PE"
  },
  {
    "security_id": "52617",
    "strike": 21950,
    "type": "CE"
  },
  {
    "security_id": "52624",
    "strike": 22000,
    "type": "PE"
  },
  {
    "security_id": "52622",
    "strike": 22000,
    "type": "CE"
  },
  {
    "security_id": "52626",
    "strike": 22050,
    "type": "PE"
  },
  {
    "security_id": "52625",
    "strike": 22050,
    "type": "CE"
  },
  {
    "security_id": "52628",
    "strike": 22100,
    "type": "PE"
  },
  {
    "security_id": "52627",
    "strike": 22100,
    "type": "CE"
  },
  {
    "security_id": "52631",
    "strike": 22150,
    "type": "PE"
  },
  {
    "security_id": "52630",
    "strike": 22150,
    "type": "CE"
  },
  {
    "security_id": "52634",
    "strike": 22200,
    "type": "PE"
  },
  {
    "security_id": "52633",
    "strike": 22200,
    "type": "CE"
  },
  {
    "security_id": "52637",
    "strike": 22250,
    "type": "PE"
  },
  {
    "security_id": "52636",
    "strike": 22250,
    "type": "CE"
  },
  {
    "security_id": "52639",
    "strike": 22300,
    "type": "PE"
  },
  {
    "security_id": "52638",
    "strike": 22300,
    "type": "CE"
  },
  {
    "security_id": "52641",
    "strike": 22350,
    "type": "PE"
  },
  {
    "security_id": "52640",
    "strike": 22350,
    "type": "CE"
  },
  {
    "security_id": "52643",
    "strike": 22400,
    "type": "PE"
  },
  {
    "security_id": "52642",
    "strike": 22400,
    "type": "CE"
  },
  {
    "security_id": "52647",
    "strike": 22450,
    "type": "PE"
  },
  {
    "security_id": "52646",
    "strike": 22450,
    "type": "CE"
  },
  {
    "security_id": "52649",
    "strike": 22500,
    "type": "PE"
  },
  {
    "security_id": "52648",
    "strike": 22500,
    "type": "CE"
  },
  {
    "security_id": "52651",
    "strike": 22550,
    "type": "PE"
  },
  {
    "security_id": "52650",
    "strike": 22550,
    "type": "CE"
  },
  {
    "security_id": "52653",
    "strike": 22600,
    "type": "PE"
  },
  {
    "security_id": "52652",
    "strike": 22600,
    "type": "CE"
  },
  {
    "security_id": "52655",
    "strike": 22650,
    "type": "PE"
  },
  {
    "security_id": "52654",
    "strike": 22650,
    "type": "CE"
  },
  {
    "security_id": "52657",
    "strike": 22700,
    "type": "PE"
  },
  {
    "security_id": "52656",
    "strike": 22700,
    "type": "CE"
  },
  {
    "security_id": "52661",
    "strike": 22750,
    "type": "PE"
  },
  {
    "security_id": "52660",
    "strike": 22750,
    "type": "CE"
  },
  {
    "security_id": "52663",
    "strike": 22800,
    "type": "PE"
  },
  {
    "security_id": "52662",
    "strike": 22800,
    "type": "CE"
  },
  {
    "security_id": "52665",
    "strike": 22850,
    "type": "PE"
  },
  {
    "security_id": "52664",
    "strike": 22850,
    "type": "CE"
  },
  {
    "security_id": "52667",
    "strike": 22900,
    "type": "PE"
  },
  {
    "security_id": "52666",
    "strike": 22900,
    "type": "CE"
  },
  {
    "security_id": "52669",
    "strike": 22950,
    "type": "PE"
  },
  {
    "security_id": "52668",
    "strike": 22950,
    "type": "CE"
  },
  {
    "security_id": "52671",
    "strike": 23000,
    "type": "PE"
  },
  {
    "security_id": "52670",
    "strike": 23000,
    "type": "CE"
  },
  {
    "security_id": "52673",
    "strike": 23050,
    "type": "PE"
  },
  {
    "security_id": "52672",
    "strike": 23050,
    "type": "CE"
  },
  {
    "security_id": "52675",
    "strike": 23100,
    "type": "PE"
  },
  {
    "security_id": "52674",
    "strike": 23100,
    "type": "CE"
  },
  {
    "security_id": "52677",
    "strike": 23150,
    "type": "PE"
  },
  {
    "security_id": "52676",
    "strike": 23150,
    "type": "CE"
  },
  {
    "security_id": "52679",
    "strike": 23200,
    "type": "PE"
  },
  {
    "security_id": "52678",
    "strike": 23200,
    "type": "CE"
  },
  {
    "security_id": "52681",
    "strike": 23250,
    "type": "PE"
  },
  {
    "security_id": "52680",
    "strike": 23250,
    "type": "CE"
  },
  {
    "security_id": "52683",
    "strike": 23300,
    "type": "PE"
  },
  {
    "security_id": "52682",
    "strike": 23300,
    "type": "CE"
  },
  {
    "security_id": "52685",
    "strike": 23350,
    "type": "PE"
  },
  {
    "security_id": "52684",
    "strike": 23350,
    "type": "CE"
  },
  {
    "security_id": "52687",
    "strike": 23400,
    "type": "PE"
  },
  {
    "security_id": "52686",
    "strike": 23400,
    "type": "CE"
  },
  {
    "security_id": "52689",
    "strike": 23450,
    "type": "PE"
  },
  {
    "security_id": "52688",
    "strike": 23450,
    "type": "CE"
  },
  {
    "security_id": "52691",
    "strike": 23500,
    "type": "PE"
  },
  {
    "security_id": "52690",
    "strike": 23500,
    "type": "CE"
  },
  {
    "security_id": "52693",
    "strike": 23550,
    "type": "PE"
  },
  {
    "security_id": "52692",
    "strike": 23550,
    "type": "CE"
  },
  {
    "security_id": "52695",
    "strike": 23600,
    "type": "PE"
  },
  {
    "security_id": "52694",
    "strike": 23600,
    "type": "CE"
  },
  {
    "security_id": "52697",
    "strike": 23650,
    "type": "PE"
  },
  {
    "security_id": "52696",
    "strike": 23650,
    "type": "CE"
  },
  {
    "security_id": "52699",
    "strike": 23700,
    "type": "PE"
  },
  {
    "security_id": "52698",
    "strike": 23700,
    "type": "CE"
  },
  {
    "security_id": "52701",
    "strike": 23750,
    "type": "PE"
  },
  {
    "security_id": "52700",
    "strike": 23750,
    "type": "CE"
  },
  {
    "security_id": "52703",
    "strike": 23800,
    "type": "PE"
  },
  {
    "security_id": "52702",
    "strike": 23800,
    "type": "CE"
  },
  {
    "security_id": "52705",
    "strike": 23850,
    "type": "PE"
  },
  {
    "security_id": "52704",
    "strike": 23850,
    "type": "CE"
  },
  {
    "security_id": "52707",
    "strike": 23900,
    "type": "PE"
  },
  {
    "security_id": "52706",
    "strike": 23900,
    "type": "CE"
  },
  {
    "security_id": "52709",
    "strike": 23950,
    "type": "PE"
  },
  {
    "security_id": "52708",
    "strike": 23950,
    "type": "CE"
  },
  {
    "security_id": "52711",
    "strike": 24000,
    "type": "PE"
  },
  {
    "security_id": "52710",
    "strike": 24000,
    "type": "CE"
  },
  {
    "security_id": "52713",
    "strike": 24050,
    "type": "PE"
  },
  {
    "security_id": "52712",
    "strike": 24050,
    "type": "CE"
  },
  {
    "security_id": "52715",
    "strike": 24100,
    "type": "PE"
  },
  {
    "security_id": "52714",
    "strike": 24100,
    "type": "CE"
  },
  {
    "security_id": "52717",
    "strike": 24150,
    "type": "PE"
  },
  {
    "security_id": "52716",
    "strike": 24150,
    "type": "CE"
  },
  {
    "security_id": "52719",
    "strike": 24200,
    "type": "PE"
  },
  {
    "security_id": "52718",
    "strike": 24200,
    "type": "CE"
  },
  {
    "security_id": "52721",
    "strike": 24250,
    "type": "PE"
  },
  {
    "security_id": "52720",
    "strike": 24250,
    "type": "CE"
  },
  {
    "security_id": "52723",
    "strike": 24300,
    "type": "PE"
  },
  {
    "security_id": "52722",
    "strike": 24300,
    "type": "CE"
  },
  {
    "security_id": "52725",
    "strike": 24350,
    "type": "PE"
  },
  {
    "security_id": "52724",
    "strike": 24350,
    "type": "CE"
  },
  {
    "security_id": "52727",
    "strike": 24400,
    "type": "PE"
  },
  {
    "security_id": "52726",
    "strike": 24400,
    "type": "CE"
  },
  {
    "security_id": "52729",
    "strike": 24450,
    "type": "PE"
  },
  {
    "security_id": "52728",
    "strike": 24450,
    "type": "CE"
  },
  {
    "security_id": "52731",
    "strike": 24500,
    "type": "PE"
  },
  {
    "security_id": "52730",
    "strike": 24500,
    "type": "CE"
  },
  {
    "security_id": "52735",
    "strike": 24550,
    "type": "PE"
  },
  {
    "security_id": "52732",
    "strike": 24550,
    "type": "CE"
  },
  {
    "security_id": "52737",
    "strike": 24600,
    "type": "PE"
  },
  {
    "security_id": "52736",
    "strike": 24600,
    "type": "CE"
  },
  {
    "security_id": "52739",
    "strike": 24650,
    "type": "PE"
  },
  {
    "security_id": "52738",
    "strike": 24650,
    "type": "CE"
  },
  {
    "security_id": "52741",
    "strike": 24700,
    "type": "PE"
  },
  {
    "security_id": "52740",
    "strike": 24700,
    "type": "CE"
  },
  {
    "security_id": "52743",
    "strike": 24750,
    "type": "PE"
  },
  {
    "security_id": "52742",
    "strike": 24750,
    "type": "CE"
  },
  {
    "security_id": "52748",
    "strike": 24800,
    "type": "PE"
  },
  {
    "security_id": "52747",
    "strike": 24800,
    "type": "CE"
  },
  {
    "security_id": "52751",
    "strike": 24850,
    "type": "PE"
  },
  {
    "security_id": "52750",
    "strike": 24850,
    "type": "CE"
  },
  {
    "security_id": "52753",
    "strike": 24900,
    "type": "PE"
  },
  {
    "security_id": "52752",
    "strike": 24900,
    "type": "CE"
  },
  {
    "security_id": "52755",
    "strike": 24950,
    "type": "PE"
  },
  {
    "security_id": "52754",
    "strike": 24950,
    "type": "CE"
  },
  {
    "security_id": "52759",
    "strike": 25000,
    "type": "PE"
  },
  {
    "security_id": "52758",
    "strike": 25000,
    "type": "CE"
  },
  {
    "security_id": "52761",
    "strike": 25050,
    "type": "PE"
  },
  {
    "security_id": "52760",
    "strike": 25050,
    "type": "CE"
  },
  {
    "security_id": "52763",
    "strike": 25100,
    "type": "PE"
  },
  {
    "security_id": "52762",
    "strike": 25100,
    "type": "CE"
  },
  {
    "security_id": "52765",
    "strike": 25150,
    "type": "PE"
  },
  {
    "security_id": "52764",
    "strike": 25150,
    "type": "CE"
  },
  {
    "security_id": "52767",
    "strike": 25200,
    "type": "PE"
  },
  {
    "security_id": "52766",
    "strike": 25200,
    "type": "CE"
  },
  {
    "security_id": "52771",
    "strike": 25250,
    "type": "PE"
  },
  {
    "security_id": "52770",
    "strike": 25250,
    "type": "CE"
  },
  {
    "security_id": "52773",
    "strike": 25300,
    "type": "PE"
  },
  {
    "security_id": "52772",
    "strike": 25300,
    "type": "CE"
  },
  {
    "security_id": "52775",
    "strike": 25350,
    "type": "PE"
  },
  {
    "security_id": "52774",
    "strike": 25350,
    "type": "CE"
  },
  {
    "security_id": "52781",
    "strike": 25400,
    "type": "PE"
  },
  {
    "security_id": "52780",
    "strike": 25400,
    "type": "CE"
  },
  {
    "security_id": "52783",
    "strike": 25450,
    "type": "PE"
  },
  {
    "security_id": "52782",
    "strike": 25450,
    "type": "CE"
  },
  {
    "security_id": "52785",
    "strike": 25500,
    "type": "PE"
  },
  {
    "security_id": "52784",
    "strike": 25500,
    "type": "CE"
  },
  {
    "security_id": "52787",
    "strike": 25550,
    "type": "PE"
  },
  {
    "security_id": "52786",
    "strike": 25550,
    "type": "CE"
  },
  {
    "security_id": "52789",
    "strike": 25600,
    "type": "PE"
  },
  {
    "security_id": "52788",
    "strike": 25600,
    "type": "CE"
  },
  {
    "security_id": "52794",
    "strike": 25650,
    "type": "PE"
  },
  {
    "security_id": "52791",
    "strike": 25650,
    "type": "CE"
  },
  {
    "security_id": "52797",
    "strike": 25700,
    "type": "PE"
  },
  {
    "security_id": "52796",
    "strike": 25700,
    "type": "CE"
  },
  {
    "security_id": "52801",
    "strike": 25750,
    "type": "PE"
  },
  {
    "security_id": "52800",
    "strike": 25750,
    "type": "CE"
  },
  {
    "security_id": "52803",
    "strike": 25800,
    "type": "PE"
  },
  {
    "security_id": "52802",
    "strike": 25800,
    "type": "CE"
  },
  {
    "security_id": "52813",
    "strike": 25850,
    "type": "PE"
  },
  {
    "security_id": "52812",
    "strike": 25850,
    "type": "CE"
  },
  {
    "security_id": "52815",
    "strike": 25900,
    "type": "PE"
  },
  {
    "security_id": "52814",
    "strike": 25900,
    "type": "CE"
  },
  {
    "security_id": "52817",
    "strike": 25950,
    "type": "PE"
  },
  {
    "security_id": "52816",
    "strike": 25950,
    "type": "CE"
  },
  {
    "security_id": "52819",
    "strike": 26000,
    "type": "PE"
  },
  {
    "security_id": "52818",
    "strike": 26000,
    "type": "CE"
  },
  {
    "security_id": "52821",
    "strike": 26050,
    "type": "PE"
  },
  {
    "security_id": "52820",
    "strike": 26050,
    "type": "CE"
  },
  {
    "security_id": "52823",
    "strike": 26100,
    "type": "PE"
  },
  {
    "security_id": "52822",
    "strike": 26100,
    "type": "CE"
  },
  {
    "security_id": "52825",
    "strike": 26150,
    "type": "PE"
  },
  {
    "security_id": "52824",
    "strike": 26150,
    "type": "CE"
  },
  {
    "security_id": "52829",
    "strike": 26200,
    "type": "PE"
  },
  {
    "security_id": "52828",
    "strike": 26200,
    "type": "CE"
  },
  {
    "security_id": "52831",
    "strike": 26250,
    "type": "PE"
  },
  {
    "security_id": "52830",
    "strike": 26250,
    "type": "CE"
  },
  {
    "security_id": "52833",
    "strike": 26300,
    "type": "PE"
  },
  {
    "security_id": "52832",
    "strike": 26300,
    "type": "CE"
  },
  {
    "security_id": "52837",
    "strike": 26350,
    "type": "PE"
  },
  {
    "security_id": "52836",
    "strike": 26350,
    "type": "CE"
  },
  {
    "security_id": "52839",
    "strike": 26400,
    "type": "PE"
  },
  {
    "security_id": "52838",
    "strike": 26400,
    "type": "CE"
  },
  {
    "security_id": "52841",
    "strike": 26450,
    "type": "PE"
  },
  {
    "security_id": "52840",
    "strike": 26450,
    "type": "CE"
  },
  {
    "security_id": "52843",
    "strike": 26500,
    "type": "PE"
  },
  {
    "security_id": "52842",
    "strike": 26500,
    "type": "CE"
  },
  {
    "security_id": "52845",
    "strike": 26550,
    "type": "PE"
  },
  {
    "security_id": "52844",
    "strike": 26550,
    "type": "CE"
  },
  {
    "security_id": "52847",
    "strike": 26600,
    "type": "PE"
  },
  {
    "security_id": "52846",
    "strike": 26600,
    "type": "CE"
  },
  {
    "security_id": "52849",
    "strike": 26650,
    "type": "PE"
  },
  {
    "security_id": "52848",
    "strike": 26650,
    "type": "CE"
  },
  {
    "security_id": "52851",
    "strike": 26700,
    "type": "PE"
  },
  {
    "security_id": "52850",
    "strike": 26700,
    "type": "CE"
  },
  {
    "security_id": "52853",
    "strike": 26750,
    "type": "PE"
  },
  {
    "security_id": "52852",
    "strike": 26750,
    "type": "CE"
  },
  {
    "security_id": "52863",
    "strike": 26800,
    "type": "PE"
  },
  {
    "security_id": "52862",
    "strike": 26800,
    "type": "CE"
  },
  {
    "security_id": "52865",
    "strike": 26850,
    "type": "PE"
  },
  {
    "security_id": "52864",
    "strike": 26850,
    "type": "CE"
  },
  {
    "security_id": "52869",
    "strike": 26900,
    "type": "PE"
  },
  {
    "security_id": "52868",
    "strike": 26900,
    "type": "CE"
  },
  {
    "security_id": "52871",
    "strike": 26950,
    "type": "PE"
  },
  {
    "security_id": "52870",
    "strike": 26950,
    "type": "CE"
  },
  {
    "security_id": "52873",
    "strike": 27000,
    "type": "PE"
  },
  {
    "security_id": "52872",
    "strike": 27000,
    "type": "CE"
  },
  {
    "security_id": "52875",
    "strike": 27050,
    "type": "PE"
  },
  {
    "security_id": "52874",
    "strike": 27050,
    "type": "CE"
  },
  {
    "security_id": "52877",
    "strike": 27100,
    "type": "PE"
  },
  {
    "security_id": "52876",
    "strike": 27100,
    "type": "CE"
  },
  {
    "security_id": "52879",
    "strike": 27150,
    "type": "PE"
  },
  {
    "security_id": "52878",
    "strike": 27150,
    "type": "CE"
  },
  {
    "security_id": "52881",
    "strike": 27200,
    "type": "PE"
  },
  {
    "security_id": "52880",
    "strike": 27200,
    "type": "CE"
  },
  {
    "security_id": "52883",
    "strike": 27250,
    "type": "PE"
  },
  {
    "security_id": "52882",
    "strike": 27250,
    "type": "CE"
  },
  {
    "security_id": "52885",
    "strike": 27300,
    "type": "PE"
  },
  {
    "security_id": "52884",
    "strike": 27300,
    "type": "CE"
  },
  {
    "security_id": "52887",
    "strike": 27350,
    "type": "PE"
  },
  {
    "security_id": "52886",
    "strike": 27350,
    "type": "CE"
  },
  {
    "security_id": "52889",
    "strike": 27400,
    "type": "PE"
  },
  {
    "security_id": "52888",
    "strike": 27400,
    "type": "CE"
  },
  {
    "security_id": "52892",
    "strike": 27450,
    "type": "PE"
  },
  {
    "security_id": "52891",
    "strike": 27450,
    "type": "CE"
  },
  {
    "security_id": "52894",
    "strike": 27500,
    "type": "PE"
  },
  {
    "security_id": "52893",
    "strike": 27500,
    "type": "CE"
  },
  {
    "security_id": "52898",
    "strike": 27550,
    "type": "PE"
  },
  {
    "security_id": "52896",
    "strike": 27550,
    "type": "CE"
  },
  {
    "security_id": "52900",
    "strike": 27600,
    "type": "PE"
  },
  {
    "security_id": "52899",
    "strike": 27600,
    "type": "CE"
  },
  {
    "security_id": "52902",
    "strike": 27650,
    "type": "PE"
  },
  {
    "security_id": "52901",
    "strike": 27650,
    "type": "CE"
  },
  {
    "security_id": "52904",
    "strike": 27700,
    "type": "PE"
  },
  {
    "security_id": "52903",
    "strike": 27700,
    "type": "CE"
  },
  {
    "security_id": "52906",
    "strike": 27750,
    "type": "PE"
  },
  {
    "security_id": "52905",
    "strike": 27750,
    "type": "CE"
  },
  {
    "security_id": "52908",
    "strike": 27800,
    "type": "PE"
  },
  {
    "security_id": "52907",
    "strike": 27800,
    "type": "CE"
  },
  {
    "security_id": "52910",
    "strike": 27850,
    "type": "PE"
  },
  {
    "security_id": "52909",
    "strike": 27850,
    "type": "CE"
  },
  {
    "security_id": "52912",
    "strike": 27900,
    "type": "PE"
  },
  {
    "security_id": "52911",
    "strike": 27900,
    "type": "CE"
  },
  {
    "security_id": "52914",
    "strike": 27950,
    "type": "PE"
  },
  {
    "security_id": "52913",
    "strike": 27950,
    "type": "CE"
  },
  {
    "security_id": "52916",
    "strike": 28000,
    "type": "PE"
  },
  {
    "security_id": "52915",
    "strike": 28000,
    "type": "CE"
  },
  {
    "security_id": "52919",
    "strike": 28050,
    "type": "PE"
  },
  {
    "security_id": "52917",
    "strike": 28050,
    "type": "CE"
  },
  {
    "security_id": "52922",
    "strike": 28100,
    "type": "PE"
  },
  {
    "security_id": "52920",
    "strike": 28100,
    "type": "CE"
  },
  {
    "security_id": "52925",
    "strike": 28150,
    "type": "PE"
  },
  {
    "security_id": "52924",
    "strike": 28150,
    "type": "CE"
  },
  {
    "security_id": "52927",
    "strike": 28200,
    "type": "PE"
  },
  {
    "security_id": "52926",
    "strike": 28200,
    "type": "CE"
  },
  {
    "security_id": "52930",
    "strike": 28250,
    "type": "PE"
  },
  {
    "security_id": "52928",
    "strike": 28250,
    "type": "CE"
  },
  {
    "security_id": "52932",
    "strike": 28300,
    "type": "PE"
  },
  {
    "security_id": "52931",
    "strike": 28300,
    "type": "CE"
  },
  {
    "security_id": "52936",
    "strike": 28350,
    "type": "PE"
  },
  {
    "security_id": "52933",
    "strike": 28350,
    "type": "CE"
  },
  {
    "security_id": "52938",
    "strike": 28400,
    "type": "PE"
  },
  {
    "security_id": "52937",
    "strike": 28400,
    "type": "CE"
  },
  {
    "security_id": "52941",
    "strike": 28450,
    "type": "PE"
  },
  {
    "security_id": "52939",
    "strike": 28450,
    "type": "CE"
  },
  {
    "security_id": "52943",
    "strike": 28500,
    "type": "PE"
  },
  {
    "security_id": "52942",
    "strike": 28500,
    "type": "CE"
  },
  {
    "security_id": "52945",
    "strike": 28550,
    "type": "PE"
  },
  {
    "security_id": "52944",
    "strike": 28550,
    "type": "CE"
  },
  {
    "security_id": "52947",
    "strike": 28600,
    "type": "PE"
  },
  {
    "security_id": "52946",
    "strike": 28600,
    "type": "CE"
  },
  {
    "security_id": "52951",
    "strike": 28650,
    "type": "PE"
  },
  {
    "security_id": "52950",
    "strike": 28650,
    "type": "CE"
  },
  {
    "security_id": "52955",
    "strike": 28700,
    "type": "PE"
  },
  {
    "security_id": "52952",
    "strike": 28700,
    "type": "CE"
  },
  {
    "security_id": "52957",
    "strike": 28750,
    "type": "PE"
  },
  {
    "security_id": "52956",
    "strike": 28750,
    "type": "CE"
  },
  {
    "security_id": "52959",
    "strike": 28800,
    "type": "PE"
  },
  {
    "security_id": "52958",
    "strike": 28800,
    "type": "CE"
  },
  {
    "security_id": "52961",
    "strike": 28850,
    "type": "PE"
  },
  {
    "security_id": "52960",
    "strike": 28850,
    "type": "CE"
  },
  {
    "security_id": "52963",
    "strike": 28900,
    "type": "PE"
  },
  {
    "security_id": "52962",
    "strike": 28900,
    "type": "CE"
  },
  {
    "security_id": "52965",
    "strike": 28950,
    "type": "PE"
  },
  {
    "security_id": "52964",
    "strike": 28950,
    "type": "CE"
  },
  {
    "security_id": "52967",
    "strike": 29000,
    "type": "PE"
  },
  {
    "security_id": "52966",
    "strike": 29000,
    "type": "CE"
  },
  {
    "security_id": "52969",
    "strike": 29050,
    "type": "PE"
  },
  {
    "security_id": "52968",
    "strike": 29050,
    "type": "CE"
  },
  {
    "security_id": "52971",
    "strike": 29100,
    "type": "PE"
  },
  {
    "security_id": "52970",
    "strike": 29100,
    "type": "CE"
  },
  {
    "security_id": "52973",
    "strike": 29150,
    "type": "PE"
  },
  {
    "security_id": "52972",
    "strike": 29150,
    "type": "CE"
  },
  {
    "security_id": "52975",
    "strike": 29200,
    "type": "PE"
  },
  {
    "security_id": "52974",
    "strike": 29200,
    "type": "CE"
  },
  {
    "security_id": "52977",
    "strike": 29250,
    "type": "PE"
  },
  {
    "security_id": "52976",
    "strike": 29250,
    "type": "CE"
  },
  {
    "security_id": "52980",
    "strike": 29300,
    "type": "PE"
  },
  {
    "security_id": "52978",
    "strike": 29300,
    "type": "CE"
  },
  {
    "security_id": "52982",
    "strike": 29350,
    "type": "PE"
  },
  {
    "security_id": "52981",
    "strike": 29350,
    "type": "CE"
  },
  {
    "security_id": "52984",
    "strike": 29400,
    "type": "PE"
  },
  {
    "security_id": "52983",
    "strike": 29400,
    "type": "CE"
  },
  {
    "security_id": "52986",
    "strike": 29450,
    "type": "PE"
  },
  {
    "security_id": "52985",
    "strike": 29450,
    "type": "CE"
  },
  {
    "security_id": "52988",
    "strike": 29500,
    "type": "PE"
  },
  {
    "security_id": "52987",
    "strike": 29500,
    "type": "CE"
  },
  {
    "security_id": "52990",
    "strike": 29550,
    "type": "PE"
  },
  {
    "security_id": "52989",
    "strike": 29550,
    "type": "CE"
  },
  {
    "security_id": "52992",
    "strike": 29600,
    "type": "PE"
  },
  {
    "security_id": "52991",
    "strike": 29600,
    "type": "CE"
  },
  {
    "security_id": "52994",
    "strike": 29650,
    "type": "PE"
  },
  {
    "security_id": "52993",
    "strike": 29650,
    "type": "CE"
  },
  {
    "security_id": "52996",
    "strike": 29700,
    "type": "PE"
  },
  {
    "security_id": "52995",
    "strike": 29700,
    "type": "CE"
  },
  {
    "security_id": "52998",
    "strike": 29750,
    "type": "PE"
  },
  {
    "security_id": "52997",
    "strike": 29750,
    "type": "CE"
  },
  {
    "security_id": "53000",
    "strike": 29800,
    "type": "PE"
  },
  {
    "security_id": "52999",
    "strike": 29800,
    "type": "CE"
  },
  {
    "security_id": "53002",
    "strike": 29850,
    "type": "PE"
  },
  {
    "security_id": "53001",
    "strike": 29850,
    "type": "CE"
  },
  {
    "security_id": "53007",
    "strike": 29900,
    "type": "PE"
  },
  {
    "security_id": "53005",
    "strike": 29900,
    "type": "CE"
  },
  {
    "security_id": "53009",
    "strike": 29950,
    "type": "PE"
  },
  {
    "security_id": "53008",
    "strike": 29950,
    "type": "CE"
  },
  {
    "security_id": "53011",
    "strike": 30000,
    "type": "PE"
  },
  {
    "security_id": "53010",
    "strike": 30000,
    "type": "CE"
  },
  {
    "security_id": "53013",
    "strike": 30050,
    "type": "PE"
  },
  {
    "security_id": "53012",
    "strike": 30050,
    "type": "CE"
  },
  {
    "security_id": "53015",
    "strike": 30100,
    "type": "PE"
  },
  {
    "security_id": "53014",
    "strike": 30100,
    "type": "CE"
  },
  {
    "security_id": "53017",
    "strike": 30150,
    "type": "PE"
  },
  {
    "security_id": "53016",
    "strike": 30150,
    "type": "CE"
  },
  {
    "security_id": "53019",
    "strike": 30200,
    "type": "PE"
  },
  {
    "security_id": "53018",
    "strike": 30200,
    "type": "CE"
  },
  {
    "security_id": "53021",
    "strike": 30250,
    "type": "PE"
  },
  {
    "security_id": "53020",
    "strike": 30250,
    "type": "CE"
  },
  {
    "security_id": "53028",
    "strike": 30300,
    "type": "PE"
  },
  {
    "security_id": "53022",
    "strike": 30300,
    "type": "CE"
  },
  {
    "security_id": "39788",
    "strike": 30350,
    "type": "PE"
  },
  {
    "security_id": "39787",
    "strike": 30350,
    "type": "CE"
  },
  {
    "security_id": "39791",
    "strike": 30400,
    "type": "PE"
  },
  {
    "security_id": "39790",
    "strike": 30400,
    "type": "CE"
  },
  {
    "security_id": "39795",
    "strike": 30450,
    "type": "PE"
  },
  {
    "security_id": "39794",
    "strike": 30450,
    "type": "CE"
  },
  {
    "security_id": "39803",
    "strike": 30500,
    "type": "PE"
  },
  {
    "security_id": "39802",
    "strike": 30500,
    "type": "CE"
  },
  {
    "security_id": "54544",
    "strike": 30550,
    "type": "PE"
  },
  {
    "security_id": "54543",
    "strike": 30550,
    "type": "CE"
  },
  {
    "security_id": "58021",
    "strike": 30600,
    "type": "PE"
  },
  {
    "security_id": "58020",
    "strike": 30600,
    "type": "CE"
  },
  {
    "security_id": "58023",
    "strike": 30650,
    "type": "PE"
  },
  {
    "security_id": "58022",
    "strike": 30650,
    "type": "CE"
  },
  {
    "security_id": "45156",
    "strike": 30700,
    "type": "PE"
  },
  {
    "security_id": "45155",
    "strike": 30700,
    "type": "CE"
  },
  {
    "security_id": "45160",
    "strike": 30750,
    "type": "PE"
  },
  {
    "security_id": "45159",
    "strike": 30750,
    "type": "CE"
  },
  {
    "security_id": "62621",
    "strike": 30800,
    "type": "PE"
  },
  {
    "security_id": "62620",
    "strike": 30800,
    "type": "CE"
  },
  {
    "security_id": "62623",
    "strike": 30850,
    "type": "PE"
  },
  {
    "security_id": "62622",
    "strike": 30850,
    "type": "CE"
  },
  {
    "security_id": "62625",
    "strike": 30900,
    "type": "PE"
  },
  {
    "security_id": "62624",
    "strike": 30900,
    "type": "CE"
  },
  {
    "security_id": "62627",
    "strike": 30950,
    "type": "PE"
  },
  {
    "security_id": "62626",
    "strike": 30950,
    "type": "CE"
  },
  {
    "security_id": "62629",
    "strike": 31000,
    "type": "PE"
  },
  {
    "security_id": "62628",
    "strike": 31000,
    "type": "CE"
  },
  {
    "security_id": "62631",
    "strike": 31050,
    "type": "PE"
  },
  {
    "security_id": "62630",
    "strike": 31050,
    "type": "CE"
  },
  {
    "security_id": "35241",
    "strike": 31100,
    "type": "PE"
  },
  {
    "security_id": "35240",
    "strike": 31100,
    "type": "CE"
  },
  {
    "security_id": "35245",
    "strike": 31150,
    "type": "PE"
  },
  {
    "security_id": "35244",
    "strike": 31150,
    "type": "CE"
  },
  {
    "security_id": "40976",
    "strike": 31200,
    "type": "PE"
  },
  {
    "security_id": "40973",
    "strike": 31200,
    "type": "CE"
  },
  {
    "security_id": "40978",
    "strike": 31250,
    "type": "PE"
  },
  {
    "security_id": "40977",
    "strike": 31250,
    "type": "CE"
  },
  {
    "security_id": "40982",
    "strike": 31300,
    "type": "PE"
  },
  {
    "security_id": "40979",
    "strike": 31300,
    "type": "CE"
  },
  {
    "security_id": "40991",
    "strike": 31350,
    "type": "PE"
  },
  {
    "security_id": "40983",
    "strike": 31350,
    "type": "CE"
  },
  {
    "security_id": "40994",
    "strike": 31400,
    "type": "PE"
  },
  {
    "security_id": "40992",
    "strike": 31400,
    "type": "CE"
  }
];

// Get security IDs for current week (all 466 contracts)
export function getWeeklyOptionIds(): string[] {
  return NIFTY_WEEKLY_OPTIONS.map(opt => opt.security_id);
}

// Get security IDs filtered by strike range
export function getWeeklyOptionIdsByStrike(atmStrike: number, range: number = 20): string[] {
  const minStrike = atmStrike - (range * 50);
  const maxStrike = atmStrike + (range * 50);
  
  return NIFTY_WEEKLY_OPTIONS
    .filter(opt => opt.strike >= minStrike && opt.strike <= maxStrike)
    .map(opt => opt.security_id);
}
