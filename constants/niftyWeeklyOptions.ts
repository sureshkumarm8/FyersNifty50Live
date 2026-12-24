// Nifty Weekly Options - Manually curated for current week
// Expiry: 2026-12-29 (Next Tuesday)
// Range: every listed strike (1500 to 48000); callers filter ATM ± 20 strikes

export interface NiftyOption {
  security_id: string;
  strike: number;
  type: 'CE' | 'PE';
}

// Current week expiry date (auto-updated by generateWeeklyOptions.cjs)
export const CURRENT_EXPIRY_DATE = '2026-12-29';
export const CURRENT_EXPIRY_FORMATTED = '29-DEC-26';

export const NIFTY_WEEKLY_OPTIONS: NiftyOption[] = [
  {
    "security_id": "43873",
    "strike": 1500,
    "type": "PE"
  },
  {
    "security_id": "43872",
    "strike": 1500,
    "type": "CE"
  },
  {
    "security_id": "55309",
    "strike": 3000,
    "type": "PE"
  },
  {
    "security_id": "55308",
    "strike": 3000,
    "type": "CE"
  },
  {
    "security_id": "55313",
    "strike": 4500,
    "type": "PE"
  },
  {
    "security_id": "55312",
    "strike": 4500,
    "type": "CE"
  },
  {
    "security_id": "55315",
    "strike": 6000,
    "type": "PE"
  },
  {
    "security_id": "55314",
    "strike": 6000,
    "type": "CE"
  },
  {
    "security_id": "55317",
    "strike": 7500,
    "type": "PE"
  },
  {
    "security_id": "55316",
    "strike": 7500,
    "type": "CE"
  },
  {
    "security_id": "39631",
    "strike": 9000,
    "type": "PE"
  },
  {
    "security_id": "39630",
    "strike": 9000,
    "type": "CE"
  },
  {
    "security_id": "55319",
    "strike": 10500,
    "type": "PE"
  },
  {
    "security_id": "55318",
    "strike": 10500,
    "type": "CE"
  },
  {
    "security_id": "58629",
    "strike": 12000,
    "type": "PE"
  },
  {
    "security_id": "58628",
    "strike": 12000,
    "type": "CE"
  },
  {
    "security_id": "58631",
    "strike": 13000,
    "type": "PE"
  },
  {
    "security_id": "55321",
    "strike": 13500,
    "type": "PE"
  },
  {
    "security_id": "55320",
    "strike": 13500,
    "type": "CE"
  },
  {
    "security_id": "58633",
    "strike": 14000,
    "type": "PE"
  },
  {
    "security_id": "58635",
    "strike": 15000,
    "type": "PE"
  },
  {
    "security_id": "58634",
    "strike": 15000,
    "type": "CE"
  },
  {
    "security_id": "58637",
    "strike": 16000,
    "type": "PE"
  },
  {
    "security_id": "58636",
    "strike": 16000,
    "type": "CE"
  },
  {
    "security_id": "55323",
    "strike": 16500,
    "type": "PE"
  },
  {
    "security_id": "55322",
    "strike": 16500,
    "type": "CE"
  },
  {
    "security_id": "58639",
    "strike": 17000,
    "type": "PE"
  },
  {
    "security_id": "41777",
    "strike": 17000,
    "type": "CE"
  },
  {
    "security_id": "41779",
    "strike": 17050,
    "type": "PE"
  },
  {
    "security_id": "41778",
    "strike": 17050,
    "type": "CE"
  },
  {
    "security_id": "41781",
    "strike": 17100,
    "type": "PE"
  },
  {
    "security_id": "41780",
    "strike": 17100,
    "type": "CE"
  },
  {
    "security_id": "35479",
    "strike": 17150,
    "type": "PE"
  },
  {
    "security_id": "35478",
    "strike": 17150,
    "type": "CE"
  },
  {
    "security_id": "35495",
    "strike": 17200,
    "type": "PE"
  },
  {
    "security_id": "35494",
    "strike": 17200,
    "type": "CE"
  },
  {
    "security_id": "35499",
    "strike": 17250,
    "type": "PE"
  },
  {
    "security_id": "35498",
    "strike": 17250,
    "type": "CE"
  },
  {
    "security_id": "35503",
    "strike": 17300,
    "type": "PE"
  },
  {
    "security_id": "35502",
    "strike": 17300,
    "type": "CE"
  },
  {
    "security_id": "35069",
    "strike": 17350,
    "type": "PE"
  },
  {
    "security_id": "35068",
    "strike": 17350,
    "type": "CE"
  },
  {
    "security_id": "35083",
    "strike": 17400,
    "type": "PE"
  },
  {
    "security_id": "35082",
    "strike": 17400,
    "type": "CE"
  },
  {
    "security_id": "61776",
    "strike": 17450,
    "type": "PE"
  },
  {
    "security_id": "61775",
    "strike": 17450,
    "type": "CE"
  },
  {
    "security_id": "61786",
    "strike": 17500,
    "type": "PE"
  },
  {
    "security_id": "61778",
    "strike": 17500,
    "type": "CE"
  },
  {
    "security_id": "61796",
    "strike": 17550,
    "type": "PE"
  },
  {
    "security_id": "61793",
    "strike": 17550,
    "type": "CE"
  },
  {
    "security_id": "61798",
    "strike": 17600,
    "type": "PE"
  },
  {
    "security_id": "61797",
    "strike": 17600,
    "type": "CE"
  },
  {
    "security_id": "61846",
    "strike": 17650,
    "type": "PE"
  },
  {
    "security_id": "61845",
    "strike": 17650,
    "type": "CE"
  },
  {
    "security_id": "61856",
    "strike": 17700,
    "type": "PE"
  },
  {
    "security_id": "61855",
    "strike": 17700,
    "type": "CE"
  },
  {
    "security_id": "61859",
    "strike": 17750,
    "type": "PE"
  },
  {
    "security_id": "61857",
    "strike": 17750,
    "type": "CE"
  },
  {
    "security_id": "61866",
    "strike": 17800,
    "type": "PE"
  },
  {
    "security_id": "61865",
    "strike": 17800,
    "type": "CE"
  },
  {
    "security_id": "61898",
    "strike": 17850,
    "type": "PE"
  },
  {
    "security_id": "61897",
    "strike": 17850,
    "type": "CE"
  },
  {
    "security_id": "61910",
    "strike": 17900,
    "type": "PE"
  },
  {
    "security_id": "61909",
    "strike": 17900,
    "type": "CE"
  },
  {
    "security_id": "61914",
    "strike": 17950,
    "type": "PE"
  },
  {
    "security_id": "61913",
    "strike": 17950,
    "type": "CE"
  },
  {
    "security_id": "58641",
    "strike": 18000,
    "type": "PE"
  },
  {
    "security_id": "58640",
    "strike": 18000,
    "type": "CE"
  },
  {
    "security_id": "61922",
    "strike": 18050,
    "type": "PE"
  },
  {
    "security_id": "61921",
    "strike": 18050,
    "type": "CE"
  },
  {
    "security_id": "61930",
    "strike": 18100,
    "type": "PE"
  },
  {
    "security_id": "61929",
    "strike": 18100,
    "type": "CE"
  },
  {
    "security_id": "61934",
    "strike": 18150,
    "type": "PE"
  },
  {
    "security_id": "61931",
    "strike": 18150,
    "type": "CE"
  },
  {
    "security_id": "61944",
    "strike": 18200,
    "type": "PE"
  },
  {
    "security_id": "61943",
    "strike": 18200,
    "type": "CE"
  },
  {
    "security_id": "61954",
    "strike": 18250,
    "type": "PE"
  },
  {
    "security_id": "61953",
    "strike": 18250,
    "type": "CE"
  },
  {
    "security_id": "61956",
    "strike": 18300,
    "type": "PE"
  },
  {
    "security_id": "61955",
    "strike": 18300,
    "type": "CE"
  },
  {
    "security_id": "61974",
    "strike": 18350,
    "type": "PE"
  },
  {
    "security_id": "61973",
    "strike": 18350,
    "type": "CE"
  },
  {
    "security_id": "61976",
    "strike": 18400,
    "type": "PE"
  },
  {
    "security_id": "61975",
    "strike": 18400,
    "type": "CE"
  },
  {
    "security_id": "61978",
    "strike": 18450,
    "type": "PE"
  },
  {
    "security_id": "61977",
    "strike": 18450,
    "type": "CE"
  },
  {
    "security_id": "61980",
    "strike": 18500,
    "type": "PE"
  },
  {
    "security_id": "61979",
    "strike": 18500,
    "type": "CE"
  },
  {
    "security_id": "61982",
    "strike": 18550,
    "type": "PE"
  },
  {
    "security_id": "61981",
    "strike": 18550,
    "type": "CE"
  },
  {
    "security_id": "61984",
    "strike": 18600,
    "type": "PE"
  },
  {
    "security_id": "61983",
    "strike": 18600,
    "type": "CE"
  },
  {
    "security_id": "61986",
    "strike": 18650,
    "type": "PE"
  },
  {
    "security_id": "61985",
    "strike": 18650,
    "type": "CE"
  },
  {
    "security_id": "61995",
    "strike": 18700,
    "type": "PE"
  },
  {
    "security_id": "61994",
    "strike": 18700,
    "type": "CE"
  },
  {
    "security_id": "62000",
    "strike": 18750,
    "type": "PE"
  },
  {
    "security_id": "61997",
    "strike": 18750,
    "type": "CE"
  },
  {
    "security_id": "62003",
    "strike": 18800,
    "type": "PE"
  },
  {
    "security_id": "62002",
    "strike": 18800,
    "type": "CE"
  },
  {
    "security_id": "62023",
    "strike": 18850,
    "type": "PE"
  },
  {
    "security_id": "62022",
    "strike": 18850,
    "type": "CE"
  },
  {
    "security_id": "62037",
    "strike": 18900,
    "type": "PE"
  },
  {
    "security_id": "62036",
    "strike": 18900,
    "type": "CE"
  },
  {
    "security_id": "62039",
    "strike": 18950,
    "type": "PE"
  },
  {
    "security_id": "62038",
    "strike": 18950,
    "type": "CE"
  },
  {
    "security_id": "58643",
    "strike": 19000,
    "type": "PE"
  },
  {
    "security_id": "58642",
    "strike": 19000,
    "type": "CE"
  },
  {
    "security_id": "62044",
    "strike": 19050,
    "type": "PE"
  },
  {
    "security_id": "62043",
    "strike": 19050,
    "type": "CE"
  },
  {
    "security_id": "62052",
    "strike": 19100,
    "type": "PE"
  },
  {
    "security_id": "62045",
    "strike": 19100,
    "type": "CE"
  },
  {
    "security_id": "62054",
    "strike": 19150,
    "type": "PE"
  },
  {
    "security_id": "62053",
    "strike": 19150,
    "type": "CE"
  },
  {
    "security_id": "62056",
    "strike": 19200,
    "type": "PE"
  },
  {
    "security_id": "62055",
    "strike": 19200,
    "type": "CE"
  },
  {
    "security_id": "62059",
    "strike": 19250,
    "type": "PE"
  },
  {
    "security_id": "62058",
    "strike": 19250,
    "type": "CE"
  },
  {
    "security_id": "62063",
    "strike": 19300,
    "type": "PE"
  },
  {
    "security_id": "62062",
    "strike": 19300,
    "type": "CE"
  },
  {
    "security_id": "62068",
    "strike": 19350,
    "type": "PE"
  },
  {
    "security_id": "62066",
    "strike": 19350,
    "type": "CE"
  },
  {
    "security_id": "62106",
    "strike": 19400,
    "type": "PE"
  },
  {
    "security_id": "62101",
    "strike": 19400,
    "type": "CE"
  },
  {
    "security_id": "62110",
    "strike": 19450,
    "type": "PE"
  },
  {
    "security_id": "62107",
    "strike": 19450,
    "type": "CE"
  },
  {
    "security_id": "55325",
    "strike": 19500,
    "type": "PE"
  },
  {
    "security_id": "55324",
    "strike": 19500,
    "type": "CE"
  },
  {
    "security_id": "62118",
    "strike": 19550,
    "type": "PE"
  },
  {
    "security_id": "62117",
    "strike": 19550,
    "type": "CE"
  },
  {
    "security_id": "62120",
    "strike": 19600,
    "type": "PE"
  },
  {
    "security_id": "62119",
    "strike": 19600,
    "type": "CE"
  },
  {
    "security_id": "62126",
    "strike": 19650,
    "type": "PE"
  },
  {
    "security_id": "62125",
    "strike": 19650,
    "type": "CE"
  },
  {
    "security_id": "62136",
    "strike": 19700,
    "type": "PE"
  },
  {
    "security_id": "62135",
    "strike": 19700,
    "type": "CE"
  },
  {
    "security_id": "62168",
    "strike": 19750,
    "type": "PE"
  },
  {
    "security_id": "62166",
    "strike": 19750,
    "type": "CE"
  },
  {
    "security_id": "62171",
    "strike": 19800,
    "type": "PE"
  },
  {
    "security_id": "62170",
    "strike": 19800,
    "type": "CE"
  },
  {
    "security_id": "62176",
    "strike": 19850,
    "type": "PE"
  },
  {
    "security_id": "62172",
    "strike": 19850,
    "type": "CE"
  },
  {
    "security_id": "62196",
    "strike": 19900,
    "type": "PE"
  },
  {
    "security_id": "62195",
    "strike": 19900,
    "type": "CE"
  },
  {
    "security_id": "62198",
    "strike": 19950,
    "type": "PE"
  },
  {
    "security_id": "62197",
    "strike": 19950,
    "type": "CE"
  },
  {
    "security_id": "58645",
    "strike": 20000,
    "type": "PE"
  },
  {
    "security_id": "58644",
    "strike": 20000,
    "type": "CE"
  },
  {
    "security_id": "62221",
    "strike": 20050,
    "type": "PE"
  },
  {
    "security_id": "62220",
    "strike": 20050,
    "type": "CE"
  },
  {
    "security_id": "62226",
    "strike": 20100,
    "type": "PE"
  },
  {
    "security_id": "62222",
    "strike": 20100,
    "type": "CE"
  },
  {
    "security_id": "62228",
    "strike": 20150,
    "type": "PE"
  },
  {
    "security_id": "62227",
    "strike": 20150,
    "type": "CE"
  },
  {
    "security_id": "62230",
    "strike": 20200,
    "type": "PE"
  },
  {
    "security_id": "62229",
    "strike": 20200,
    "type": "CE"
  },
  {
    "security_id": "62235",
    "strike": 20250,
    "type": "PE"
  },
  {
    "security_id": "62234",
    "strike": 20250,
    "type": "CE"
  },
  {
    "security_id": "62237",
    "strike": 20300,
    "type": "PE"
  },
  {
    "security_id": "62236",
    "strike": 20300,
    "type": "CE"
  },
  {
    "security_id": "62241",
    "strike": 20350,
    "type": "PE"
  },
  {
    "security_id": "62238",
    "strike": 20350,
    "type": "CE"
  },
  {
    "security_id": "62245",
    "strike": 20400,
    "type": "PE"
  },
  {
    "security_id": "62242",
    "strike": 20400,
    "type": "CE"
  },
  {
    "security_id": "62247",
    "strike": 20450,
    "type": "PE"
  },
  {
    "security_id": "62246",
    "strike": 20450,
    "type": "CE"
  },
  {
    "security_id": "62255",
    "strike": 20500,
    "type": "PE"
  },
  {
    "security_id": "62248",
    "strike": 20500,
    "type": "CE"
  },
  {
    "security_id": "62257",
    "strike": 20550,
    "type": "PE"
  },
  {
    "security_id": "62256",
    "strike": 20550,
    "type": "CE"
  },
  {
    "security_id": "62260",
    "strike": 20600,
    "type": "PE"
  },
  {
    "security_id": "62258",
    "strike": 20600,
    "type": "CE"
  },
  {
    "security_id": "62280",
    "strike": 20650,
    "type": "PE"
  },
  {
    "security_id": "62279",
    "strike": 20650,
    "type": "CE"
  },
  {
    "security_id": "62284",
    "strike": 20700,
    "type": "PE"
  },
  {
    "security_id": "62283",
    "strike": 20700,
    "type": "CE"
  },
  {
    "security_id": "62288",
    "strike": 20750,
    "type": "PE"
  },
  {
    "security_id": "62287",
    "strike": 20750,
    "type": "CE"
  },
  {
    "security_id": "62303",
    "strike": 20800,
    "type": "PE"
  },
  {
    "security_id": "62302",
    "strike": 20800,
    "type": "CE"
  },
  {
    "security_id": "62319",
    "strike": 20850,
    "type": "PE"
  },
  {
    "security_id": "62318",
    "strike": 20850,
    "type": "CE"
  },
  {
    "security_id": "62321",
    "strike": 20900,
    "type": "PE"
  },
  {
    "security_id": "62320",
    "strike": 20900,
    "type": "CE"
  },
  {
    "security_id": "62352",
    "strike": 20950,
    "type": "PE"
  },
  {
    "security_id": "62346",
    "strike": 20950,
    "type": "CE"
  },
  {
    "security_id": "58647",
    "strike": 21000,
    "type": "PE"
  },
  {
    "security_id": "58646",
    "strike": 21000,
    "type": "CE"
  },
  {
    "security_id": "62354",
    "strike": 21050,
    "type": "PE"
  },
  {
    "security_id": "62353",
    "strike": 21050,
    "type": "CE"
  },
  {
    "security_id": "62382",
    "strike": 21100,
    "type": "PE"
  },
  {
    "security_id": "62355",
    "strike": 21100,
    "type": "CE"
  },
  {
    "security_id": "62390",
    "strike": 21150,
    "type": "PE"
  },
  {
    "security_id": "62383",
    "strike": 21150,
    "type": "CE"
  },
  {
    "security_id": "62392",
    "strike": 21200,
    "type": "PE"
  },
  {
    "security_id": "62391",
    "strike": 21200,
    "type": "CE"
  },
  {
    "security_id": "62423",
    "strike": 21250,
    "type": "PE"
  },
  {
    "security_id": "62393",
    "strike": 21250,
    "type": "CE"
  },
  {
    "security_id": "62425",
    "strike": 21300,
    "type": "PE"
  },
  {
    "security_id": "62424",
    "strike": 21300,
    "type": "CE"
  },
  {
    "security_id": "62427",
    "strike": 21350,
    "type": "PE"
  },
  {
    "security_id": "62426",
    "strike": 21350,
    "type": "CE"
  },
  {
    "security_id": "62430",
    "strike": 21400,
    "type": "PE"
  },
  {
    "security_id": "62428",
    "strike": 21400,
    "type": "CE"
  },
  {
    "security_id": "62434",
    "strike": 21450,
    "type": "PE"
  },
  {
    "security_id": "62431",
    "strike": 21450,
    "type": "CE"
  },
  {
    "security_id": "62444",
    "strike": 21500,
    "type": "PE"
  },
  {
    "security_id": "62443",
    "strike": 21500,
    "type": "CE"
  },
  {
    "security_id": "62450",
    "strike": 21550,
    "type": "PE"
  },
  {
    "security_id": "62449",
    "strike": 21550,
    "type": "CE"
  },
  {
    "security_id": "62452",
    "strike": 21600,
    "type": "PE"
  },
  {
    "security_id": "62451",
    "strike": 21600,
    "type": "CE"
  },
  {
    "security_id": "62454",
    "strike": 21650,
    "type": "PE"
  },
  {
    "security_id": "62453",
    "strike": 21650,
    "type": "CE"
  },
  {
    "security_id": "62470",
    "strike": 21700,
    "type": "PE"
  },
  {
    "security_id": "62469",
    "strike": 21700,
    "type": "CE"
  },
  {
    "security_id": "62478",
    "strike": 21750,
    "type": "PE"
  },
  {
    "security_id": "62477",
    "strike": 21750,
    "type": "CE"
  },
  {
    "security_id": "62492",
    "strike": 21800,
    "type": "PE"
  },
  {
    "security_id": "62491",
    "strike": 21800,
    "type": "CE"
  },
  {
    "security_id": "62494",
    "strike": 21850,
    "type": "PE"
  },
  {
    "security_id": "62493",
    "strike": 21850,
    "type": "CE"
  },
  {
    "security_id": "62496",
    "strike": 21900,
    "type": "PE"
  },
  {
    "security_id": "62495",
    "strike": 21900,
    "type": "CE"
  },
  {
    "security_id": "62500",
    "strike": 21950,
    "type": "PE"
  },
  {
    "security_id": "62497",
    "strike": 21950,
    "type": "CE"
  },
  {
    "security_id": "58649",
    "strike": 22000,
    "type": "PE"
  },
  {
    "security_id": "58648",
    "strike": 22000,
    "type": "CE"
  },
  {
    "security_id": "62504",
    "strike": 22050,
    "type": "PE"
  },
  {
    "security_id": "62503",
    "strike": 22050,
    "type": "CE"
  },
  {
    "security_id": "62506",
    "strike": 22100,
    "type": "PE"
  },
  {
    "security_id": "62505",
    "strike": 22100,
    "type": "CE"
  },
  {
    "security_id": "62536",
    "strike": 22150,
    "type": "PE"
  },
  {
    "security_id": "62535",
    "strike": 22150,
    "type": "CE"
  },
  {
    "security_id": "62546",
    "strike": 22200,
    "type": "PE"
  },
  {
    "security_id": "62545",
    "strike": 22200,
    "type": "CE"
  },
  {
    "security_id": "62550",
    "strike": 22250,
    "type": "PE"
  },
  {
    "security_id": "62547",
    "strike": 22250,
    "type": "CE"
  },
  {
    "security_id": "62554",
    "strike": 22300,
    "type": "PE"
  },
  {
    "security_id": "62553",
    "strike": 22300,
    "type": "CE"
  },
  {
    "security_id": "62556",
    "strike": 22350,
    "type": "PE"
  },
  {
    "security_id": "62555",
    "strike": 22350,
    "type": "CE"
  },
  {
    "security_id": "62558",
    "strike": 22400,
    "type": "PE"
  },
  {
    "security_id": "62557",
    "strike": 22400,
    "type": "CE"
  },
  {
    "security_id": "62562",
    "strike": 22450,
    "type": "PE"
  },
  {
    "security_id": "62561",
    "strike": 22450,
    "type": "CE"
  },
  {
    "security_id": "55327",
    "strike": 22500,
    "type": "PE"
  },
  {
    "security_id": "55326",
    "strike": 22500,
    "type": "CE"
  },
  {
    "security_id": "62573",
    "strike": 22550,
    "type": "PE"
  },
  {
    "security_id": "62570",
    "strike": 22550,
    "type": "CE"
  },
  {
    "security_id": "62579",
    "strike": 22600,
    "type": "PE"
  },
  {
    "security_id": "62576",
    "strike": 22600,
    "type": "CE"
  },
  {
    "security_id": "62613",
    "strike": 22650,
    "type": "PE"
  },
  {
    "security_id": "62600",
    "strike": 22650,
    "type": "CE"
  },
  {
    "security_id": "62633",
    "strike": 22700,
    "type": "PE"
  },
  {
    "security_id": "62614",
    "strike": 22700,
    "type": "CE"
  },
  {
    "security_id": "62651",
    "strike": 22750,
    "type": "PE"
  },
  {
    "security_id": "62634",
    "strike": 22750,
    "type": "CE"
  },
  {
    "security_id": "62661",
    "strike": 22800,
    "type": "PE"
  },
  {
    "security_id": "62654",
    "strike": 22800,
    "type": "CE"
  },
  {
    "security_id": "62673",
    "strike": 22850,
    "type": "PE"
  },
  {
    "security_id": "62662",
    "strike": 22850,
    "type": "CE"
  },
  {
    "security_id": "62689",
    "strike": 22900,
    "type": "PE"
  },
  {
    "security_id": "62674",
    "strike": 22900,
    "type": "CE"
  },
  {
    "security_id": "62699",
    "strike": 22950,
    "type": "PE"
  },
  {
    "security_id": "62698",
    "strike": 22950,
    "type": "CE"
  },
  {
    "security_id": "37810",
    "strike": 23000,
    "type": "PE"
  },
  {
    "security_id": "37806",
    "strike": 23000,
    "type": "CE"
  },
  {
    "security_id": "62701",
    "strike": 23050,
    "type": "PE"
  },
  {
    "security_id": "62700",
    "strike": 23050,
    "type": "CE"
  },
  {
    "security_id": "62722",
    "strike": 23100,
    "type": "PE"
  },
  {
    "security_id": "62706",
    "strike": 23100,
    "type": "CE"
  },
  {
    "security_id": "62724",
    "strike": 23150,
    "type": "PE"
  },
  {
    "security_id": "62723",
    "strike": 23150,
    "type": "CE"
  },
  {
    "security_id": "62730",
    "strike": 23200,
    "type": "PE"
  },
  {
    "security_id": "62725",
    "strike": 23200,
    "type": "CE"
  },
  {
    "security_id": "62801",
    "strike": 23250,
    "type": "PE"
  },
  {
    "security_id": "62733",
    "strike": 23250,
    "type": "CE"
  },
  {
    "security_id": "62806",
    "strike": 23300,
    "type": "PE"
  },
  {
    "security_id": "62804",
    "strike": 23300,
    "type": "CE"
  },
  {
    "security_id": "62868",
    "strike": 23350,
    "type": "PE"
  },
  {
    "security_id": "62807",
    "strike": 23350,
    "type": "CE"
  },
  {
    "security_id": "62881",
    "strike": 23400,
    "type": "PE"
  },
  {
    "security_id": "62880",
    "strike": 23400,
    "type": "CE"
  },
  {
    "security_id": "62883",
    "strike": 23450,
    "type": "PE"
  },
  {
    "security_id": "62882",
    "strike": 23450,
    "type": "CE"
  },
  {
    "security_id": "62885",
    "strike": 23500,
    "type": "PE"
  },
  {
    "security_id": "62884",
    "strike": 23500,
    "type": "CE"
  },
  {
    "security_id": "62934",
    "strike": 23550,
    "type": "PE"
  },
  {
    "security_id": "62886",
    "strike": 23550,
    "type": "CE"
  },
  {
    "security_id": "62939",
    "strike": 23600,
    "type": "PE"
  },
  {
    "security_id": "62938",
    "strike": 23600,
    "type": "CE"
  },
  {
    "security_id": "62941",
    "strike": 23650,
    "type": "PE"
  },
  {
    "security_id": "62940",
    "strike": 23650,
    "type": "CE"
  },
  {
    "security_id": "62943",
    "strike": 23700,
    "type": "PE"
  },
  {
    "security_id": "62942",
    "strike": 23700,
    "type": "CE"
  },
  {
    "security_id": "62951",
    "strike": 23750,
    "type": "PE"
  },
  {
    "security_id": "62950",
    "strike": 23750,
    "type": "CE"
  },
  {
    "security_id": "62957",
    "strike": 23800,
    "type": "PE"
  },
  {
    "security_id": "62954",
    "strike": 23800,
    "type": "CE"
  },
  {
    "security_id": "62959",
    "strike": 23850,
    "type": "PE"
  },
  {
    "security_id": "62958",
    "strike": 23850,
    "type": "CE"
  },
  {
    "security_id": "62963",
    "strike": 23900,
    "type": "PE"
  },
  {
    "security_id": "62962",
    "strike": 23900,
    "type": "CE"
  },
  {
    "security_id": "62969",
    "strike": 23950,
    "type": "PE"
  },
  {
    "security_id": "62968",
    "strike": 23950,
    "type": "CE"
  },
  {
    "security_id": "71502",
    "strike": 24000,
    "type": "PE"
  },
  {
    "security_id": "71501",
    "strike": 24000,
    "type": "CE"
  },
  {
    "security_id": "62971",
    "strike": 24050,
    "type": "PE"
  },
  {
    "security_id": "62970",
    "strike": 24050,
    "type": "CE"
  },
  {
    "security_id": "62981",
    "strike": 24100,
    "type": "PE"
  },
  {
    "security_id": "62980",
    "strike": 24100,
    "type": "CE"
  },
  {
    "security_id": "63265",
    "strike": 24150,
    "type": "PE"
  },
  {
    "security_id": "63264",
    "strike": 24150,
    "type": "CE"
  },
  {
    "security_id": "63267",
    "strike": 24200,
    "type": "PE"
  },
  {
    "security_id": "63266",
    "strike": 24200,
    "type": "CE"
  },
  {
    "security_id": "63287",
    "strike": 24250,
    "type": "PE"
  },
  {
    "security_id": "63286",
    "strike": 24250,
    "type": "CE"
  },
  {
    "security_id": "63443",
    "strike": 24300,
    "type": "PE"
  },
  {
    "security_id": "63442",
    "strike": 24300,
    "type": "CE"
  },
  {
    "security_id": "63452",
    "strike": 24350,
    "type": "PE"
  },
  {
    "security_id": "63451",
    "strike": 24350,
    "type": "CE"
  },
  {
    "security_id": "63528",
    "strike": 24400,
    "type": "PE"
  },
  {
    "security_id": "63527",
    "strike": 24400,
    "type": "CE"
  },
  {
    "security_id": "63611",
    "strike": 24450,
    "type": "PE"
  },
  {
    "security_id": "63610",
    "strike": 24450,
    "type": "CE"
  },
  {
    "security_id": "63625",
    "strike": 24500,
    "type": "PE"
  },
  {
    "security_id": "63624",
    "strike": 24500,
    "type": "CE"
  },
  {
    "security_id": "63716",
    "strike": 24550,
    "type": "PE"
  },
  {
    "security_id": "63715",
    "strike": 24550,
    "type": "CE"
  },
  {
    "security_id": "63718",
    "strike": 24600,
    "type": "PE"
  },
  {
    "security_id": "63717",
    "strike": 24600,
    "type": "CE"
  },
  {
    "security_id": "63722",
    "strike": 24650,
    "type": "PE"
  },
  {
    "security_id": "63721",
    "strike": 24650,
    "type": "CE"
  },
  {
    "security_id": "63732",
    "strike": 24700,
    "type": "PE"
  },
  {
    "security_id": "63730",
    "strike": 24700,
    "type": "CE"
  },
  {
    "security_id": "63744",
    "strike": 24750,
    "type": "PE"
  },
  {
    "security_id": "63743",
    "strike": 24750,
    "type": "CE"
  },
  {
    "security_id": "63746",
    "strike": 24800,
    "type": "PE"
  },
  {
    "security_id": "63745",
    "strike": 24800,
    "type": "CE"
  },
  {
    "security_id": "63754",
    "strike": 24850,
    "type": "PE"
  },
  {
    "security_id": "63753",
    "strike": 24850,
    "type": "CE"
  },
  {
    "security_id": "63763",
    "strike": 24900,
    "type": "PE"
  },
  {
    "security_id": "63762",
    "strike": 24900,
    "type": "CE"
  },
  {
    "security_id": "63780",
    "strike": 24950,
    "type": "PE"
  },
  {
    "security_id": "63779",
    "strike": 24950,
    "type": "CE"
  },
  {
    "security_id": "71504",
    "strike": 25000,
    "type": "PE"
  },
  {
    "security_id": "71503",
    "strike": 25000,
    "type": "CE"
  },
  {
    "security_id": "63782",
    "strike": 25050,
    "type": "PE"
  },
  {
    "security_id": "63781",
    "strike": 25050,
    "type": "CE"
  },
  {
    "security_id": "63788",
    "strike": 25100,
    "type": "PE"
  },
  {
    "security_id": "63787",
    "strike": 25100,
    "type": "CE"
  },
  {
    "security_id": "63793",
    "strike": 25150,
    "type": "PE"
  },
  {
    "security_id": "63792",
    "strike": 25150,
    "type": "CE"
  },
  {
    "security_id": "63822",
    "strike": 25200,
    "type": "PE"
  },
  {
    "security_id": "63821",
    "strike": 25200,
    "type": "CE"
  },
  {
    "security_id": "63828",
    "strike": 25250,
    "type": "PE"
  },
  {
    "security_id": "63827",
    "strike": 25250,
    "type": "CE"
  },
  {
    "security_id": "63922",
    "strike": 25300,
    "type": "PE"
  },
  {
    "security_id": "63920",
    "strike": 25300,
    "type": "CE"
  },
  {
    "security_id": "63990",
    "strike": 25350,
    "type": "PE"
  },
  {
    "security_id": "63989",
    "strike": 25350,
    "type": "CE"
  },
  {
    "security_id": "64020",
    "strike": 25400,
    "type": "PE"
  },
  {
    "security_id": "64019",
    "strike": 25400,
    "type": "CE"
  },
  {
    "security_id": "64036",
    "strike": 25450,
    "type": "PE"
  },
  {
    "security_id": "64035",
    "strike": 25450,
    "type": "CE"
  },
  {
    "security_id": "55329",
    "strike": 25500,
    "type": "PE"
  },
  {
    "security_id": "55328",
    "strike": 25500,
    "type": "CE"
  },
  {
    "security_id": "64038",
    "strike": 25550,
    "type": "PE"
  },
  {
    "security_id": "64037",
    "strike": 25550,
    "type": "CE"
  },
  {
    "security_id": "64057",
    "strike": 25600,
    "type": "PE"
  },
  {
    "security_id": "64040",
    "strike": 25600,
    "type": "CE"
  },
  {
    "security_id": "64061",
    "strike": 25650,
    "type": "PE"
  },
  {
    "security_id": "64058",
    "strike": 25650,
    "type": "CE"
  },
  {
    "security_id": "64066",
    "strike": 25700,
    "type": "PE"
  },
  {
    "security_id": "64062",
    "strike": 25700,
    "type": "CE"
  },
  {
    "security_id": "64068",
    "strike": 25750,
    "type": "PE"
  },
  {
    "security_id": "64067",
    "strike": 25750,
    "type": "CE"
  },
  {
    "security_id": "64070",
    "strike": 25800,
    "type": "PE"
  },
  {
    "security_id": "64069",
    "strike": 25800,
    "type": "CE"
  },
  {
    "security_id": "64098",
    "strike": 25850,
    "type": "PE"
  },
  {
    "security_id": "64079",
    "strike": 25850,
    "type": "CE"
  },
  {
    "security_id": "64100",
    "strike": 25900,
    "type": "PE"
  },
  {
    "security_id": "64099",
    "strike": 25900,
    "type": "CE"
  },
  {
    "security_id": "64106",
    "strike": 25950,
    "type": "PE"
  },
  {
    "security_id": "64101",
    "strike": 25950,
    "type": "CE"
  },
  {
    "security_id": "71506",
    "strike": 26000,
    "type": "PE"
  },
  {
    "security_id": "71505",
    "strike": 26000,
    "type": "CE"
  },
  {
    "security_id": "64122",
    "strike": 26050,
    "type": "PE"
  },
  {
    "security_id": "64107",
    "strike": 26050,
    "type": "CE"
  },
  {
    "security_id": "64124",
    "strike": 26100,
    "type": "PE"
  },
  {
    "security_id": "64123",
    "strike": 26100,
    "type": "CE"
  },
  {
    "security_id": "64126",
    "strike": 26150,
    "type": "PE"
  },
  {
    "security_id": "64125",
    "strike": 26150,
    "type": "CE"
  },
  {
    "security_id": "64145",
    "strike": 26200,
    "type": "PE"
  },
  {
    "security_id": "64127",
    "strike": 26200,
    "type": "CE"
  },
  {
    "security_id": "64148",
    "strike": 26250,
    "type": "PE"
  },
  {
    "security_id": "64146",
    "strike": 26250,
    "type": "CE"
  },
  {
    "security_id": "64154",
    "strike": 26300,
    "type": "PE"
  },
  {
    "security_id": "64153",
    "strike": 26300,
    "type": "CE"
  },
  {
    "security_id": "64156",
    "strike": 26350,
    "type": "PE"
  },
  {
    "security_id": "64155",
    "strike": 26350,
    "type": "CE"
  },
  {
    "security_id": "64158",
    "strike": 26400,
    "type": "PE"
  },
  {
    "security_id": "64157",
    "strike": 26400,
    "type": "CE"
  },
  {
    "security_id": "64171",
    "strike": 26450,
    "type": "PE"
  },
  {
    "security_id": "64159",
    "strike": 26450,
    "type": "CE"
  },
  {
    "security_id": "64173",
    "strike": 26500,
    "type": "PE"
  },
  {
    "security_id": "64172",
    "strike": 26500,
    "type": "CE"
  },
  {
    "security_id": "64175",
    "strike": 26550,
    "type": "PE"
  },
  {
    "security_id": "64174",
    "strike": 26550,
    "type": "CE"
  },
  {
    "security_id": "64183",
    "strike": 26600,
    "type": "PE"
  },
  {
    "security_id": "64176",
    "strike": 26600,
    "type": "CE"
  },
  {
    "security_id": "64193",
    "strike": 26650,
    "type": "PE"
  },
  {
    "security_id": "64184",
    "strike": 26650,
    "type": "CE"
  },
  {
    "security_id": "64195",
    "strike": 26700,
    "type": "PE"
  },
  {
    "security_id": "64194",
    "strike": 26700,
    "type": "CE"
  },
  {
    "security_id": "64198",
    "strike": 26750,
    "type": "PE"
  },
  {
    "security_id": "64196",
    "strike": 26750,
    "type": "CE"
  },
  {
    "security_id": "64200",
    "strike": 26800,
    "type": "PE"
  },
  {
    "security_id": "64199",
    "strike": 26800,
    "type": "CE"
  },
  {
    "security_id": "64203",
    "strike": 26850,
    "type": "PE"
  },
  {
    "security_id": "64202",
    "strike": 26850,
    "type": "CE"
  },
  {
    "security_id": "64211",
    "strike": 26900,
    "type": "PE"
  },
  {
    "security_id": "64204",
    "strike": 26900,
    "type": "CE"
  },
  {
    "security_id": "64213",
    "strike": 26950,
    "type": "PE"
  },
  {
    "security_id": "64212",
    "strike": 26950,
    "type": "CE"
  },
  {
    "security_id": "50979",
    "strike": 27000,
    "type": "PE"
  },
  {
    "security_id": "50978",
    "strike": 27000,
    "type": "CE"
  },
  {
    "security_id": "64223",
    "strike": 27050,
    "type": "PE"
  },
  {
    "security_id": "64214",
    "strike": 27050,
    "type": "CE"
  },
  {
    "security_id": "64225",
    "strike": 27100,
    "type": "PE"
  },
  {
    "security_id": "64224",
    "strike": 27100,
    "type": "CE"
  },
  {
    "security_id": "64230",
    "strike": 27150,
    "type": "PE"
  },
  {
    "security_id": "64229",
    "strike": 27150,
    "type": "CE"
  },
  {
    "security_id": "64248",
    "strike": 27200,
    "type": "PE"
  },
  {
    "security_id": "64231",
    "strike": 27200,
    "type": "CE"
  },
  {
    "security_id": "64250",
    "strike": 27250,
    "type": "PE"
  },
  {
    "security_id": "64249",
    "strike": 27250,
    "type": "CE"
  },
  {
    "security_id": "64252",
    "strike": 27300,
    "type": "PE"
  },
  {
    "security_id": "64251",
    "strike": 27300,
    "type": "CE"
  },
  {
    "security_id": "64254",
    "strike": 27350,
    "type": "PE"
  },
  {
    "security_id": "64253",
    "strike": 27350,
    "type": "CE"
  },
  {
    "security_id": "64256",
    "strike": 27400,
    "type": "PE"
  },
  {
    "security_id": "64255",
    "strike": 27400,
    "type": "CE"
  },
  {
    "security_id": "64258",
    "strike": 27450,
    "type": "PE"
  },
  {
    "security_id": "64257",
    "strike": 27450,
    "type": "CE"
  },
  {
    "security_id": "64260",
    "strike": 27500,
    "type": "PE"
  },
  {
    "security_id": "64259",
    "strike": 27500,
    "type": "CE"
  },
  {
    "security_id": "64262",
    "strike": 27550,
    "type": "PE"
  },
  {
    "security_id": "64261",
    "strike": 27550,
    "type": "CE"
  },
  {
    "security_id": "64264",
    "strike": 27600,
    "type": "PE"
  },
  {
    "security_id": "64263",
    "strike": 27600,
    "type": "CE"
  },
  {
    "security_id": "64272",
    "strike": 27650,
    "type": "PE"
  },
  {
    "security_id": "64265",
    "strike": 27650,
    "type": "CE"
  },
  {
    "security_id": "64280",
    "strike": 27700,
    "type": "PE"
  },
  {
    "security_id": "64273",
    "strike": 27700,
    "type": "CE"
  },
  {
    "security_id": "64282",
    "strike": 27750,
    "type": "PE"
  },
  {
    "security_id": "64281",
    "strike": 27750,
    "type": "CE"
  },
  {
    "security_id": "64289",
    "strike": 27800,
    "type": "PE"
  },
  {
    "security_id": "64283",
    "strike": 27800,
    "type": "CE"
  },
  {
    "security_id": "64296",
    "strike": 27850,
    "type": "PE"
  },
  {
    "security_id": "64292",
    "strike": 27850,
    "type": "CE"
  },
  {
    "security_id": "64298",
    "strike": 27900,
    "type": "PE"
  },
  {
    "security_id": "64297",
    "strike": 27900,
    "type": "CE"
  },
  {
    "security_id": "64300",
    "strike": 27950,
    "type": "PE"
  },
  {
    "security_id": "64299",
    "strike": 27950,
    "type": "CE"
  },
  {
    "security_id": "50548",
    "strike": 28000,
    "type": "PE"
  },
  {
    "security_id": "50547",
    "strike": 28000,
    "type": "CE"
  },
  {
    "security_id": "40223",
    "strike": 28050,
    "type": "PE"
  },
  {
    "security_id": "40222",
    "strike": 28050,
    "type": "CE"
  },
  {
    "security_id": "44821",
    "strike": 28100,
    "type": "PE"
  },
  {
    "security_id": "44816",
    "strike": 28100,
    "type": "CE"
  },
  {
    "security_id": "44827",
    "strike": 28150,
    "type": "PE"
  },
  {
    "security_id": "44823",
    "strike": 28150,
    "type": "CE"
  },
  {
    "security_id": "44829",
    "strike": 28200,
    "type": "PE"
  },
  {
    "security_id": "44828",
    "strike": 28200,
    "type": "CE"
  },
  {
    "security_id": "44833",
    "strike": 28250,
    "type": "PE"
  },
  {
    "security_id": "44830",
    "strike": 28250,
    "type": "CE"
  },
  {
    "security_id": "46298",
    "strike": 28300,
    "type": "PE"
  },
  {
    "security_id": "46297",
    "strike": 28300,
    "type": "CE"
  },
  {
    "security_id": "46300",
    "strike": 28350,
    "type": "PE"
  },
  {
    "security_id": "46299",
    "strike": 28350,
    "type": "CE"
  },
  {
    "security_id": "46310",
    "strike": 28400,
    "type": "PE"
  },
  {
    "security_id": "46301",
    "strike": 28400,
    "type": "CE"
  },
  {
    "security_id": "40631",
    "strike": 28450,
    "type": "PE"
  },
  {
    "security_id": "40630",
    "strike": 28450,
    "type": "CE"
  },
  {
    "security_id": "55331",
    "strike": 28500,
    "type": "PE"
  },
  {
    "security_id": "55330",
    "strike": 28500,
    "type": "CE"
  },
  {
    "security_id": "40636",
    "strike": 28550,
    "type": "PE"
  },
  {
    "security_id": "40632",
    "strike": 28550,
    "type": "CE"
  },
  {
    "security_id": "40639",
    "strike": 28600,
    "type": "PE"
  },
  {
    "security_id": "40638",
    "strike": 28600,
    "type": "CE"
  },
  {
    "security_id": "40645",
    "strike": 28650,
    "type": "PE"
  },
  {
    "security_id": "40644",
    "strike": 28650,
    "type": "CE"
  },
  {
    "security_id": "40647",
    "strike": 28700,
    "type": "PE"
  },
  {
    "security_id": "40646",
    "strike": 28700,
    "type": "CE"
  },
  {
    "security_id": "42981",
    "strike": 28750,
    "type": "PE"
  },
  {
    "security_id": "42980",
    "strike": 28750,
    "type": "CE"
  },
  {
    "security_id": "42983",
    "strike": 28800,
    "type": "PE"
  },
  {
    "security_id": "42982",
    "strike": 28800,
    "type": "CE"
  },
  {
    "security_id": "42987",
    "strike": 28850,
    "type": "PE"
  },
  {
    "security_id": "42986",
    "strike": 28850,
    "type": "CE"
  },
  {
    "security_id": "42989",
    "strike": 28900,
    "type": "PE"
  },
  {
    "security_id": "42988",
    "strike": 28900,
    "type": "CE"
  },
  {
    "security_id": "42991",
    "strike": 28950,
    "type": "PE"
  },
  {
    "security_id": "42990",
    "strike": 28950,
    "type": "CE"
  },
  {
    "security_id": "38159",
    "strike": 29000,
    "type": "PE"
  },
  {
    "security_id": "38158",
    "strike": 29000,
    "type": "CE"
  },
  {
    "security_id": "42995",
    "strike": 29050,
    "type": "PE"
  },
  {
    "security_id": "42994",
    "strike": 29050,
    "type": "CE"
  },
  {
    "security_id": "44871",
    "strike": 29100,
    "type": "PE"
  },
  {
    "security_id": "44870",
    "strike": 29100,
    "type": "CE"
  },
  {
    "security_id": "44875",
    "strike": 29150,
    "type": "PE"
  },
  {
    "security_id": "44872",
    "strike": 29150,
    "type": "CE"
  },
  {
    "security_id": "44877",
    "strike": 29200,
    "type": "PE"
  },
  {
    "security_id": "44876",
    "strike": 29200,
    "type": "CE"
  },
  {
    "security_id": "48604",
    "strike": 29250,
    "type": "PE"
  },
  {
    "security_id": "48603",
    "strike": 29250,
    "type": "CE"
  },
  {
    "security_id": "48606",
    "strike": 29300,
    "type": "PE"
  },
  {
    "security_id": "48605",
    "strike": 29300,
    "type": "CE"
  },
  {
    "security_id": "48612",
    "strike": 29350,
    "type": "PE"
  },
  {
    "security_id": "48607",
    "strike": 29350,
    "type": "CE"
  },
  {
    "security_id": "48614",
    "strike": 29400,
    "type": "PE"
  },
  {
    "security_id": "48613",
    "strike": 29400,
    "type": "CE"
  },
  {
    "security_id": "48620",
    "strike": 29450,
    "type": "PE"
  },
  {
    "security_id": "48615",
    "strike": 29450,
    "type": "CE"
  },
  {
    "security_id": "48622",
    "strike": 29500,
    "type": "PE"
  },
  {
    "security_id": "48621",
    "strike": 29500,
    "type": "CE"
  },
  {
    "security_id": "48624",
    "strike": 29550,
    "type": "PE"
  },
  {
    "security_id": "48623",
    "strike": 29550,
    "type": "CE"
  },
  {
    "security_id": "48626",
    "strike": 29600,
    "type": "PE"
  },
  {
    "security_id": "48625",
    "strike": 29600,
    "type": "CE"
  },
  {
    "security_id": "48630",
    "strike": 29650,
    "type": "PE"
  },
  {
    "security_id": "48627",
    "strike": 29650,
    "type": "CE"
  },
  {
    "security_id": "48636",
    "strike": 29700,
    "type": "PE"
  },
  {
    "security_id": "48631",
    "strike": 29700,
    "type": "CE"
  },
  {
    "security_id": "48638",
    "strike": 29750,
    "type": "PE"
  },
  {
    "security_id": "48637",
    "strike": 29750,
    "type": "CE"
  },
  {
    "security_id": "48642",
    "strike": 29800,
    "type": "PE"
  },
  {
    "security_id": "48641",
    "strike": 29800,
    "type": "CE"
  },
  {
    "security_id": "51089",
    "strike": 29850,
    "type": "PE"
  },
  {
    "security_id": "51088",
    "strike": 29850,
    "type": "CE"
  },
  {
    "security_id": "51091",
    "strike": 29900,
    "type": "PE"
  },
  {
    "security_id": "51090",
    "strike": 29900,
    "type": "CE"
  },
  {
    "security_id": "51093",
    "strike": 29950,
    "type": "PE"
  },
  {
    "security_id": "51092",
    "strike": 29950,
    "type": "CE"
  },
  {
    "security_id": "35237",
    "strike": 30000,
    "type": "PE"
  },
  {
    "security_id": "35235",
    "strike": 30000,
    "type": "CE"
  },
  {
    "security_id": "51095",
    "strike": 30050,
    "type": "PE"
  },
  {
    "security_id": "51094",
    "strike": 30050,
    "type": "CE"
  },
  {
    "security_id": "51097",
    "strike": 30100,
    "type": "PE"
  },
  {
    "security_id": "51096",
    "strike": 30100,
    "type": "CE"
  },
  {
    "security_id": "51099",
    "strike": 30150,
    "type": "PE"
  },
  {
    "security_id": "51098",
    "strike": 30150,
    "type": "CE"
  },
  {
    "security_id": "51101",
    "strike": 30200,
    "type": "PE"
  },
  {
    "security_id": "51100",
    "strike": 30200,
    "type": "CE"
  },
  {
    "security_id": "51103",
    "strike": 30250,
    "type": "PE"
  },
  {
    "security_id": "51102",
    "strike": 30250,
    "type": "CE"
  },
  {
    "security_id": "51105",
    "strike": 30300,
    "type": "PE"
  },
  {
    "security_id": "51104",
    "strike": 30300,
    "type": "CE"
  },
  {
    "security_id": "39808",
    "strike": 30350,
    "type": "PE"
  },
  {
    "security_id": "39805",
    "strike": 30350,
    "type": "CE"
  },
  {
    "security_id": "39810",
    "strike": 30400,
    "type": "PE"
  },
  {
    "security_id": "39809",
    "strike": 30400,
    "type": "CE"
  },
  {
    "security_id": "39818",
    "strike": 30450,
    "type": "PE"
  },
  {
    "security_id": "39817",
    "strike": 30450,
    "type": "CE"
  },
  {
    "security_id": "39820",
    "strike": 30500,
    "type": "PE"
  },
  {
    "security_id": "39819",
    "strike": 30500,
    "type": "CE"
  },
  {
    "security_id": "54546",
    "strike": 30550,
    "type": "PE"
  },
  {
    "security_id": "54545",
    "strike": 30550,
    "type": "CE"
  },
  {
    "security_id": "59671",
    "strike": 30600,
    "type": "PE"
  },
  {
    "security_id": "59670",
    "strike": 30600,
    "type": "CE"
  },
  {
    "security_id": "59673",
    "strike": 30650,
    "type": "PE"
  },
  {
    "security_id": "59672",
    "strike": 30650,
    "type": "CE"
  },
  {
    "security_id": "45166",
    "strike": 30700,
    "type": "PE"
  },
  {
    "security_id": "45165",
    "strike": 30700,
    "type": "CE"
  },
  {
    "security_id": "45168",
    "strike": 30750,
    "type": "PE"
  },
  {
    "security_id": "45167",
    "strike": 30750,
    "type": "CE"
  },
  {
    "security_id": "62825",
    "strike": 30800,
    "type": "PE"
  },
  {
    "security_id": "62816",
    "strike": 30800,
    "type": "CE"
  },
  {
    "security_id": "62827",
    "strike": 30850,
    "type": "PE"
  },
  {
    "security_id": "62826",
    "strike": 30850,
    "type": "CE"
  },
  {
    "security_id": "62838",
    "strike": 30900,
    "type": "PE"
  },
  {
    "security_id": "62830",
    "strike": 30900,
    "type": "CE"
  },
  {
    "security_id": "62840",
    "strike": 30950,
    "type": "PE"
  },
  {
    "security_id": "62839",
    "strike": 30950,
    "type": "CE"
  },
  {
    "security_id": "62841",
    "strike": 31000,
    "type": "PE"
  },
  {
    "security_id": "42136",
    "strike": 31000,
    "type": "CE"
  },
  {
    "security_id": "62848",
    "strike": 31050,
    "type": "PE"
  },
  {
    "security_id": "62842",
    "strike": 31050,
    "type": "CE"
  },
  {
    "security_id": "35257",
    "strike": 31100,
    "type": "PE"
  },
  {
    "security_id": "35256",
    "strike": 31100,
    "type": "CE"
  },
  {
    "security_id": "35267",
    "strike": 31150,
    "type": "PE"
  },
  {
    "security_id": "35266",
    "strike": 31150,
    "type": "CE"
  },
  {
    "security_id": "41014",
    "strike": 31200,
    "type": "PE"
  },
  {
    "security_id": "41011",
    "strike": 31200,
    "type": "CE"
  },
  {
    "security_id": "41018",
    "strike": 31250,
    "type": "PE"
  },
  {
    "security_id": "41017",
    "strike": 31250,
    "type": "CE"
  },
  {
    "security_id": "41025",
    "strike": 31300,
    "type": "PE"
  },
  {
    "security_id": "41020",
    "strike": 31300,
    "type": "CE"
  },
  {
    "security_id": "41032",
    "strike": 31350,
    "type": "PE"
  },
  {
    "security_id": "41026",
    "strike": 31350,
    "type": "CE"
  },
  {
    "security_id": "41034",
    "strike": 31400,
    "type": "PE"
  },
  {
    "security_id": "41033",
    "strike": 31400,
    "type": "CE"
  },
  {
    "security_id": "55333",
    "strike": 31500,
    "type": "PE"
  },
  {
    "security_id": "55332",
    "strike": 31500,
    "type": "CE"
  },
  {
    "security_id": "47191",
    "strike": 33000,
    "type": "PE"
  },
  {
    "security_id": "47190",
    "strike": 33000,
    "type": "CE"
  },
  {
    "security_id": "55337",
    "strike": 34500,
    "type": "PE"
  },
  {
    "security_id": "55336",
    "strike": 34500,
    "type": "CE"
  },
  {
    "security_id": "45925",
    "strike": 36000,
    "type": "PE"
  },
  {
    "security_id": "45924",
    "strike": 36000,
    "type": "CE"
  },
  {
    "security_id": "55339",
    "strike": 37500,
    "type": "PE"
  },
  {
    "security_id": "55338",
    "strike": 37500,
    "type": "CE"
  },
  {
    "security_id": "59065",
    "strike": 39000,
    "type": "PE"
  },
  {
    "security_id": "59064",
    "strike": 39000,
    "type": "CE"
  },
  {
    "security_id": "55341",
    "strike": 40500,
    "type": "PE"
  },
  {
    "security_id": "55340",
    "strike": 40500,
    "type": "CE"
  },
  {
    "security_id": "55343",
    "strike": 42000,
    "type": "PE"
  },
  {
    "security_id": "55342",
    "strike": 42000,
    "type": "CE"
  },
  {
    "security_id": "55345",
    "strike": 43500,
    "type": "PE"
  },
  {
    "security_id": "55344",
    "strike": 43500,
    "type": "CE"
  },
  {
    "security_id": "55349",
    "strike": 45000,
    "type": "PE"
  },
  {
    "security_id": "55346",
    "strike": 45000,
    "type": "CE"
  },
  {
    "security_id": "55351",
    "strike": 46500,
    "type": "PE"
  },
  {
    "security_id": "55350",
    "strike": 46500,
    "type": "CE"
  },
  {
    "security_id": "40218",
    "strike": 48000,
    "type": "PE"
  },
  {
    "security_id": "40214",
    "strike": 48000,
    "type": "CE"
  }
];

// Get security IDs for current week (all 628 contracts)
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
