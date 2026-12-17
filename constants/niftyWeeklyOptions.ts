// Nifty Weekly Options - Manually curated for current week
// Expiry: 2026-12-22 (Next Tuesday)
// Range: every listed strike (20000 to 31400); callers filter ATM ± 20 strikes

export interface NiftyOption {
  security_id: string;
  strike: number;
  type: 'CE' | 'PE';
}

// Current week expiry date (auto-updated by generateWeeklyOptions.cjs)
export const CURRENT_EXPIRY_DATE = '2026-12-22';
export const CURRENT_EXPIRY_FORMATTED = '22-DEC-26';

export const NIFTY_WEEKLY_OPTIONS: NiftyOption[] = [
  {
    "security_id": "35029",
    "strike": 20000,
    "type": "PE"
  },
  {
    "security_id": "35028",
    "strike": 20000,
    "type": "CE"
  },
  {
    "security_id": "35035",
    "strike": 20050,
    "type": "PE"
  },
  {
    "security_id": "35034",
    "strike": 20050,
    "type": "CE"
  },
  {
    "security_id": "39279",
    "strike": 20100,
    "type": "PE"
  },
  {
    "security_id": "39278",
    "strike": 20100,
    "type": "CE"
  },
  {
    "security_id": "58027",
    "strike": 20150,
    "type": "PE"
  },
  {
    "security_id": "58026",
    "strike": 20150,
    "type": "CE"
  },
  {
    "security_id": "58029",
    "strike": 20200,
    "type": "PE"
  },
  {
    "security_id": "58028",
    "strike": 20200,
    "type": "CE"
  },
  {
    "security_id": "58037",
    "strike": 20250,
    "type": "PE"
  },
  {
    "security_id": "58036",
    "strike": 20250,
    "type": "CE"
  },
  {
    "security_id": "58039",
    "strike": 20300,
    "type": "PE"
  },
  {
    "security_id": "58038",
    "strike": 20300,
    "type": "CE"
  },
  {
    "security_id": "58049",
    "strike": 20350,
    "type": "PE"
  },
  {
    "security_id": "58048",
    "strike": 20350,
    "type": "CE"
  },
  {
    "security_id": "58052",
    "strike": 20400,
    "type": "PE"
  },
  {
    "security_id": "58050",
    "strike": 20400,
    "type": "CE"
  },
  {
    "security_id": "58054",
    "strike": 20450,
    "type": "PE"
  },
  {
    "security_id": "58053",
    "strike": 20450,
    "type": "CE"
  },
  {
    "security_id": "58059",
    "strike": 20500,
    "type": "PE"
  },
  {
    "security_id": "58055",
    "strike": 20500,
    "type": "CE"
  },
  {
    "security_id": "58062",
    "strike": 20550,
    "type": "PE"
  },
  {
    "security_id": "58060",
    "strike": 20550,
    "type": "CE"
  },
  {
    "security_id": "58068",
    "strike": 20600,
    "type": "PE"
  },
  {
    "security_id": "58063",
    "strike": 20600,
    "type": "CE"
  },
  {
    "security_id": "58073",
    "strike": 20650,
    "type": "PE"
  },
  {
    "security_id": "58069",
    "strike": 20650,
    "type": "CE"
  },
  {
    "security_id": "58075",
    "strike": 20700,
    "type": "PE"
  },
  {
    "security_id": "58074",
    "strike": 20700,
    "type": "CE"
  },
  {
    "security_id": "58077",
    "strike": 20750,
    "type": "PE"
  },
  {
    "security_id": "58076",
    "strike": 20750,
    "type": "CE"
  },
  {
    "security_id": "58079",
    "strike": 20800,
    "type": "PE"
  },
  {
    "security_id": "58078",
    "strike": 20800,
    "type": "CE"
  },
  {
    "security_id": "58081",
    "strike": 20850,
    "type": "PE"
  },
  {
    "security_id": "58080",
    "strike": 20850,
    "type": "CE"
  },
  {
    "security_id": "58083",
    "strike": 20900,
    "type": "PE"
  },
  {
    "security_id": "58082",
    "strike": 20900,
    "type": "CE"
  },
  {
    "security_id": "58085",
    "strike": 20950,
    "type": "PE"
  },
  {
    "security_id": "58084",
    "strike": 20950,
    "type": "CE"
  },
  {
    "security_id": "58087",
    "strike": 21000,
    "type": "PE"
  },
  {
    "security_id": "58086",
    "strike": 21000,
    "type": "CE"
  },
  {
    "security_id": "58089",
    "strike": 21050,
    "type": "PE"
  },
  {
    "security_id": "58088",
    "strike": 21050,
    "type": "CE"
  },
  {
    "security_id": "58091",
    "strike": 21100,
    "type": "PE"
  },
  {
    "security_id": "58090",
    "strike": 21100,
    "type": "CE"
  },
  {
    "security_id": "58093",
    "strike": 21150,
    "type": "PE"
  },
  {
    "security_id": "58092",
    "strike": 21150,
    "type": "CE"
  },
  {
    "security_id": "58095",
    "strike": 21200,
    "type": "PE"
  },
  {
    "security_id": "58094",
    "strike": 21200,
    "type": "CE"
  },
  {
    "security_id": "58097",
    "strike": 21250,
    "type": "PE"
  },
  {
    "security_id": "58096",
    "strike": 21250,
    "type": "CE"
  },
  {
    "security_id": "58099",
    "strike": 21300,
    "type": "PE"
  },
  {
    "security_id": "58098",
    "strike": 21300,
    "type": "CE"
  },
  {
    "security_id": "58101",
    "strike": 21350,
    "type": "PE"
  },
  {
    "security_id": "58100",
    "strike": 21350,
    "type": "CE"
  },
  {
    "security_id": "58103",
    "strike": 21400,
    "type": "PE"
  },
  {
    "security_id": "58102",
    "strike": 21400,
    "type": "CE"
  },
  {
    "security_id": "58105",
    "strike": 21450,
    "type": "PE"
  },
  {
    "security_id": "58104",
    "strike": 21450,
    "type": "CE"
  },
  {
    "security_id": "58107",
    "strike": 21500,
    "type": "PE"
  },
  {
    "security_id": "58106",
    "strike": 21500,
    "type": "CE"
  },
  {
    "security_id": "58110",
    "strike": 21550,
    "type": "PE"
  },
  {
    "security_id": "58108",
    "strike": 21550,
    "type": "CE"
  },
  {
    "security_id": "58112",
    "strike": 21600,
    "type": "PE"
  },
  {
    "security_id": "58111",
    "strike": 21600,
    "type": "CE"
  },
  {
    "security_id": "58114",
    "strike": 21650,
    "type": "PE"
  },
  {
    "security_id": "58113",
    "strike": 21650,
    "type": "CE"
  },
  {
    "security_id": "58124",
    "strike": 21700,
    "type": "PE"
  },
  {
    "security_id": "58115",
    "strike": 21700,
    "type": "CE"
  },
  {
    "security_id": "58129",
    "strike": 21750,
    "type": "PE"
  },
  {
    "security_id": "58128",
    "strike": 21750,
    "type": "CE"
  },
  {
    "security_id": "58139",
    "strike": 21800,
    "type": "PE"
  },
  {
    "security_id": "58137",
    "strike": 21800,
    "type": "CE"
  },
  {
    "security_id": "58202",
    "strike": 21850,
    "type": "PE"
  },
  {
    "security_id": "58201",
    "strike": 21850,
    "type": "CE"
  },
  {
    "security_id": "58204",
    "strike": 21900,
    "type": "PE"
  },
  {
    "security_id": "58203",
    "strike": 21900,
    "type": "CE"
  },
  {
    "security_id": "58207",
    "strike": 21950,
    "type": "PE"
  },
  {
    "security_id": "58205",
    "strike": 21950,
    "type": "CE"
  },
  {
    "security_id": "58210",
    "strike": 22000,
    "type": "PE"
  },
  {
    "security_id": "58208",
    "strike": 22000,
    "type": "CE"
  },
  {
    "security_id": "58212",
    "strike": 22050,
    "type": "PE"
  },
  {
    "security_id": "58211",
    "strike": 22050,
    "type": "CE"
  },
  {
    "security_id": "58214",
    "strike": 22100,
    "type": "PE"
  },
  {
    "security_id": "58213",
    "strike": 22100,
    "type": "CE"
  },
  {
    "security_id": "58216",
    "strike": 22150,
    "type": "PE"
  },
  {
    "security_id": "58215",
    "strike": 22150,
    "type": "CE"
  },
  {
    "security_id": "58218",
    "strike": 22200,
    "type": "PE"
  },
  {
    "security_id": "58217",
    "strike": 22200,
    "type": "CE"
  },
  {
    "security_id": "58220",
    "strike": 22250,
    "type": "PE"
  },
  {
    "security_id": "58219",
    "strike": 22250,
    "type": "CE"
  },
  {
    "security_id": "58226",
    "strike": 22300,
    "type": "PE"
  },
  {
    "security_id": "58225",
    "strike": 22300,
    "type": "CE"
  },
  {
    "security_id": "58250",
    "strike": 22350,
    "type": "PE"
  },
  {
    "security_id": "58249",
    "strike": 22350,
    "type": "CE"
  },
  {
    "security_id": "58256",
    "strike": 22400,
    "type": "PE"
  },
  {
    "security_id": "58251",
    "strike": 22400,
    "type": "CE"
  },
  {
    "security_id": "58258",
    "strike": 22450,
    "type": "PE"
  },
  {
    "security_id": "58257",
    "strike": 22450,
    "type": "CE"
  },
  {
    "security_id": "58261",
    "strike": 22500,
    "type": "PE"
  },
  {
    "security_id": "58260",
    "strike": 22500,
    "type": "CE"
  },
  {
    "security_id": "58309",
    "strike": 22550,
    "type": "PE"
  },
  {
    "security_id": "58308",
    "strike": 22550,
    "type": "CE"
  },
  {
    "security_id": "58311",
    "strike": 22600,
    "type": "PE"
  },
  {
    "security_id": "58310",
    "strike": 22600,
    "type": "CE"
  },
  {
    "security_id": "58313",
    "strike": 22650,
    "type": "PE"
  },
  {
    "security_id": "58312",
    "strike": 22650,
    "type": "CE"
  },
  {
    "security_id": "58315",
    "strike": 22700,
    "type": "PE"
  },
  {
    "security_id": "58314",
    "strike": 22700,
    "type": "CE"
  },
  {
    "security_id": "58320",
    "strike": 22750,
    "type": "PE"
  },
  {
    "security_id": "58319",
    "strike": 22750,
    "type": "CE"
  },
  {
    "security_id": "58325",
    "strike": 22800,
    "type": "PE"
  },
  {
    "security_id": "58324",
    "strike": 22800,
    "type": "CE"
  },
  {
    "security_id": "58331",
    "strike": 22850,
    "type": "PE"
  },
  {
    "security_id": "58330",
    "strike": 22850,
    "type": "CE"
  },
  {
    "security_id": "58333",
    "strike": 22900,
    "type": "PE"
  },
  {
    "security_id": "58332",
    "strike": 22900,
    "type": "CE"
  },
  {
    "security_id": "58335",
    "strike": 22950,
    "type": "PE"
  },
  {
    "security_id": "58334",
    "strike": 22950,
    "type": "CE"
  },
  {
    "security_id": "58343",
    "strike": 23000,
    "type": "PE"
  },
  {
    "security_id": "58336",
    "strike": 23000,
    "type": "CE"
  },
  {
    "security_id": "58345",
    "strike": 23050,
    "type": "PE"
  },
  {
    "security_id": "58344",
    "strike": 23050,
    "type": "CE"
  },
  {
    "security_id": "58349",
    "strike": 23100,
    "type": "PE"
  },
  {
    "security_id": "58346",
    "strike": 23100,
    "type": "CE"
  },
  {
    "security_id": "58352",
    "strike": 23150,
    "type": "PE"
  },
  {
    "security_id": "58350",
    "strike": 23150,
    "type": "CE"
  },
  {
    "security_id": "58354",
    "strike": 23200,
    "type": "PE"
  },
  {
    "security_id": "58353",
    "strike": 23200,
    "type": "CE"
  },
  {
    "security_id": "58361",
    "strike": 23250,
    "type": "PE"
  },
  {
    "security_id": "58360",
    "strike": 23250,
    "type": "CE"
  },
  {
    "security_id": "58363",
    "strike": 23300,
    "type": "PE"
  },
  {
    "security_id": "58362",
    "strike": 23300,
    "type": "CE"
  },
  {
    "security_id": "58365",
    "strike": 23350,
    "type": "PE"
  },
  {
    "security_id": "58364",
    "strike": 23350,
    "type": "CE"
  },
  {
    "security_id": "58367",
    "strike": 23400,
    "type": "PE"
  },
  {
    "security_id": "58366",
    "strike": 23400,
    "type": "CE"
  },
  {
    "security_id": "58373",
    "strike": 23450,
    "type": "PE"
  },
  {
    "security_id": "58370",
    "strike": 23450,
    "type": "CE"
  },
  {
    "security_id": "58375",
    "strike": 23500,
    "type": "PE"
  },
  {
    "security_id": "58374",
    "strike": 23500,
    "type": "CE"
  },
  {
    "security_id": "58380",
    "strike": 23550,
    "type": "PE"
  },
  {
    "security_id": "58379",
    "strike": 23550,
    "type": "CE"
  },
  {
    "security_id": "58391",
    "strike": 23600,
    "type": "PE"
  },
  {
    "security_id": "58390",
    "strike": 23600,
    "type": "CE"
  },
  {
    "security_id": "58405",
    "strike": 23650,
    "type": "PE"
  },
  {
    "security_id": "58404",
    "strike": 23650,
    "type": "CE"
  },
  {
    "security_id": "58415",
    "strike": 23700,
    "type": "PE"
  },
  {
    "security_id": "58414",
    "strike": 23700,
    "type": "CE"
  },
  {
    "security_id": "58417",
    "strike": 23750,
    "type": "PE"
  },
  {
    "security_id": "58416",
    "strike": 23750,
    "type": "CE"
  },
  {
    "security_id": "58433",
    "strike": 23800,
    "type": "PE"
  },
  {
    "security_id": "58432",
    "strike": 23800,
    "type": "CE"
  },
  {
    "security_id": "58435",
    "strike": 23850,
    "type": "PE"
  },
  {
    "security_id": "58434",
    "strike": 23850,
    "type": "CE"
  },
  {
    "security_id": "58437",
    "strike": 23900,
    "type": "PE"
  },
  {
    "security_id": "58436",
    "strike": 23900,
    "type": "CE"
  },
  {
    "security_id": "58439",
    "strike": 23950,
    "type": "PE"
  },
  {
    "security_id": "58438",
    "strike": 23950,
    "type": "CE"
  },
  {
    "security_id": "58441",
    "strike": 24000,
    "type": "PE"
  },
  {
    "security_id": "58440",
    "strike": 24000,
    "type": "CE"
  },
  {
    "security_id": "58445",
    "strike": 24050,
    "type": "PE"
  },
  {
    "security_id": "58444",
    "strike": 24050,
    "type": "CE"
  },
  {
    "security_id": "58453",
    "strike": 24100,
    "type": "PE"
  },
  {
    "security_id": "58452",
    "strike": 24100,
    "type": "CE"
  },
  {
    "security_id": "58455",
    "strike": 24150,
    "type": "PE"
  },
  {
    "security_id": "58454",
    "strike": 24150,
    "type": "CE"
  },
  {
    "security_id": "58457",
    "strike": 24200,
    "type": "PE"
  },
  {
    "security_id": "58456",
    "strike": 24200,
    "type": "CE"
  },
  {
    "security_id": "58459",
    "strike": 24250,
    "type": "PE"
  },
  {
    "security_id": "58458",
    "strike": 24250,
    "type": "CE"
  },
  {
    "security_id": "58461",
    "strike": 24300,
    "type": "PE"
  },
  {
    "security_id": "58460",
    "strike": 24300,
    "type": "CE"
  },
  {
    "security_id": "58473",
    "strike": 24350,
    "type": "PE"
  },
  {
    "security_id": "58472",
    "strike": 24350,
    "type": "CE"
  },
  {
    "security_id": "58475",
    "strike": 24400,
    "type": "PE"
  },
  {
    "security_id": "58474",
    "strike": 24400,
    "type": "CE"
  },
  {
    "security_id": "58479",
    "strike": 24450,
    "type": "PE"
  },
  {
    "security_id": "58478",
    "strike": 24450,
    "type": "CE"
  },
  {
    "security_id": "58481",
    "strike": 24500,
    "type": "PE"
  },
  {
    "security_id": "58480",
    "strike": 24500,
    "type": "CE"
  },
  {
    "security_id": "58485",
    "strike": 24550,
    "type": "PE"
  },
  {
    "security_id": "58484",
    "strike": 24550,
    "type": "CE"
  },
  {
    "security_id": "58487",
    "strike": 24600,
    "type": "PE"
  },
  {
    "security_id": "58486",
    "strike": 24600,
    "type": "CE"
  },
  {
    "security_id": "58493",
    "strike": 24650,
    "type": "PE"
  },
  {
    "security_id": "58492",
    "strike": 24650,
    "type": "CE"
  },
  {
    "security_id": "58499",
    "strike": 24700,
    "type": "PE"
  },
  {
    "security_id": "58498",
    "strike": 24700,
    "type": "CE"
  },
  {
    "security_id": "58509",
    "strike": 24750,
    "type": "PE"
  },
  {
    "security_id": "58508",
    "strike": 24750,
    "type": "CE"
  },
  {
    "security_id": "58511",
    "strike": 24800,
    "type": "PE"
  },
  {
    "security_id": "58510",
    "strike": 24800,
    "type": "CE"
  },
  {
    "security_id": "58521",
    "strike": 24850,
    "type": "PE"
  },
  {
    "security_id": "58520",
    "strike": 24850,
    "type": "CE"
  },
  {
    "security_id": "58523",
    "strike": 24900,
    "type": "PE"
  },
  {
    "security_id": "58522",
    "strike": 24900,
    "type": "CE"
  },
  {
    "security_id": "58525",
    "strike": 24950,
    "type": "PE"
  },
  {
    "security_id": "58524",
    "strike": 24950,
    "type": "CE"
  },
  {
    "security_id": "58527",
    "strike": 25000,
    "type": "PE"
  },
  {
    "security_id": "58526",
    "strike": 25000,
    "type": "CE"
  },
  {
    "security_id": "58541",
    "strike": 25050,
    "type": "PE"
  },
  {
    "security_id": "58536",
    "strike": 25050,
    "type": "CE"
  },
  {
    "security_id": "58543",
    "strike": 25100,
    "type": "PE"
  },
  {
    "security_id": "58542",
    "strike": 25100,
    "type": "CE"
  },
  {
    "security_id": "58545",
    "strike": 25150,
    "type": "PE"
  },
  {
    "security_id": "58544",
    "strike": 25150,
    "type": "CE"
  },
  {
    "security_id": "58547",
    "strike": 25200,
    "type": "PE"
  },
  {
    "security_id": "58546",
    "strike": 25200,
    "type": "CE"
  },
  {
    "security_id": "58551",
    "strike": 25250,
    "type": "PE"
  },
  {
    "security_id": "58550",
    "strike": 25250,
    "type": "CE"
  },
  {
    "security_id": "58553",
    "strike": 25300,
    "type": "PE"
  },
  {
    "security_id": "58552",
    "strike": 25300,
    "type": "CE"
  },
  {
    "security_id": "58557",
    "strike": 25350,
    "type": "PE"
  },
  {
    "security_id": "58556",
    "strike": 25350,
    "type": "CE"
  },
  {
    "security_id": "58563",
    "strike": 25400,
    "type": "PE"
  },
  {
    "security_id": "58562",
    "strike": 25400,
    "type": "CE"
  },
  {
    "security_id": "58565",
    "strike": 25450,
    "type": "PE"
  },
  {
    "security_id": "58564",
    "strike": 25450,
    "type": "CE"
  },
  {
    "security_id": "58589",
    "strike": 25500,
    "type": "PE"
  },
  {
    "security_id": "58588",
    "strike": 25500,
    "type": "CE"
  },
  {
    "security_id": "58601",
    "strike": 25550,
    "type": "PE"
  },
  {
    "security_id": "58598",
    "strike": 25550,
    "type": "CE"
  },
  {
    "security_id": "58621",
    "strike": 25600,
    "type": "PE"
  },
  {
    "security_id": "58620",
    "strike": 25600,
    "type": "CE"
  },
  {
    "security_id": "58630",
    "strike": 25650,
    "type": "PE"
  },
  {
    "security_id": "58626",
    "strike": 25650,
    "type": "CE"
  },
  {
    "security_id": "58665",
    "strike": 25700,
    "type": "PE"
  },
  {
    "security_id": "58664",
    "strike": 25700,
    "type": "CE"
  },
  {
    "security_id": "58667",
    "strike": 25750,
    "type": "PE"
  },
  {
    "security_id": "58666",
    "strike": 25750,
    "type": "CE"
  },
  {
    "security_id": "58679",
    "strike": 25800,
    "type": "PE"
  },
  {
    "security_id": "58678",
    "strike": 25800,
    "type": "CE"
  },
  {
    "security_id": "58705",
    "strike": 25850,
    "type": "PE"
  },
  {
    "security_id": "58704",
    "strike": 25850,
    "type": "CE"
  },
  {
    "security_id": "58727",
    "strike": 25900,
    "type": "PE"
  },
  {
    "security_id": "58726",
    "strike": 25900,
    "type": "CE"
  },
  {
    "security_id": "58731",
    "strike": 25950,
    "type": "PE"
  },
  {
    "security_id": "58730",
    "strike": 25950,
    "type": "CE"
  },
  {
    "security_id": "58739",
    "strike": 26000,
    "type": "PE"
  },
  {
    "security_id": "58738",
    "strike": 26000,
    "type": "CE"
  },
  {
    "security_id": "58741",
    "strike": 26050,
    "type": "PE"
  },
  {
    "security_id": "58740",
    "strike": 26050,
    "type": "CE"
  },
  {
    "security_id": "58750",
    "strike": 26100,
    "type": "PE"
  },
  {
    "security_id": "58749",
    "strike": 26100,
    "type": "CE"
  },
  {
    "security_id": "58763",
    "strike": 26150,
    "type": "PE"
  },
  {
    "security_id": "58762",
    "strike": 26150,
    "type": "CE"
  },
  {
    "security_id": "58771",
    "strike": 26200,
    "type": "PE"
  },
  {
    "security_id": "58770",
    "strike": 26200,
    "type": "CE"
  },
  {
    "security_id": "58775",
    "strike": 26250,
    "type": "PE"
  },
  {
    "security_id": "58774",
    "strike": 26250,
    "type": "CE"
  },
  {
    "security_id": "58782",
    "strike": 26300,
    "type": "PE"
  },
  {
    "security_id": "58781",
    "strike": 26300,
    "type": "CE"
  },
  {
    "security_id": "58784",
    "strike": 26350,
    "type": "PE"
  },
  {
    "security_id": "58783",
    "strike": 26350,
    "type": "CE"
  },
  {
    "security_id": "58786",
    "strike": 26400,
    "type": "PE"
  },
  {
    "security_id": "58785",
    "strike": 26400,
    "type": "CE"
  },
  {
    "security_id": "58788",
    "strike": 26450,
    "type": "PE"
  },
  {
    "security_id": "58787",
    "strike": 26450,
    "type": "CE"
  },
  {
    "security_id": "58790",
    "strike": 26500,
    "type": "PE"
  },
  {
    "security_id": "58789",
    "strike": 26500,
    "type": "CE"
  },
  {
    "security_id": "58794",
    "strike": 26550,
    "type": "PE"
  },
  {
    "security_id": "58791",
    "strike": 26550,
    "type": "CE"
  },
  {
    "security_id": "58796",
    "strike": 26600,
    "type": "PE"
  },
  {
    "security_id": "58795",
    "strike": 26600,
    "type": "CE"
  },
  {
    "security_id": "58798",
    "strike": 26650,
    "type": "PE"
  },
  {
    "security_id": "58797",
    "strike": 26650,
    "type": "CE"
  },
  {
    "security_id": "58802",
    "strike": 26700,
    "type": "PE"
  },
  {
    "security_id": "58799",
    "strike": 26700,
    "type": "CE"
  },
  {
    "security_id": "58804",
    "strike": 26750,
    "type": "PE"
  },
  {
    "security_id": "58803",
    "strike": 26750,
    "type": "CE"
  },
  {
    "security_id": "58806",
    "strike": 26800,
    "type": "PE"
  },
  {
    "security_id": "58805",
    "strike": 26800,
    "type": "CE"
  },
  {
    "security_id": "58820",
    "strike": 26850,
    "type": "PE"
  },
  {
    "security_id": "58807",
    "strike": 26850,
    "type": "CE"
  },
  {
    "security_id": "58822",
    "strike": 26900,
    "type": "PE"
  },
  {
    "security_id": "58821",
    "strike": 26900,
    "type": "CE"
  },
  {
    "security_id": "58832",
    "strike": 26950,
    "type": "PE"
  },
  {
    "security_id": "58823",
    "strike": 26950,
    "type": "CE"
  },
  {
    "security_id": "58834",
    "strike": 27000,
    "type": "PE"
  },
  {
    "security_id": "58833",
    "strike": 27000,
    "type": "CE"
  },
  {
    "security_id": "58840",
    "strike": 27050,
    "type": "PE"
  },
  {
    "security_id": "58835",
    "strike": 27050,
    "type": "CE"
  },
  {
    "security_id": "58846",
    "strike": 27100,
    "type": "PE"
  },
  {
    "security_id": "58841",
    "strike": 27100,
    "type": "CE"
  },
  {
    "security_id": "58848",
    "strike": 27150,
    "type": "PE"
  },
  {
    "security_id": "58847",
    "strike": 27150,
    "type": "CE"
  },
  {
    "security_id": "58854",
    "strike": 27200,
    "type": "PE"
  },
  {
    "security_id": "58849",
    "strike": 27200,
    "type": "CE"
  },
  {
    "security_id": "58856",
    "strike": 27250,
    "type": "PE"
  },
  {
    "security_id": "58855",
    "strike": 27250,
    "type": "CE"
  },
  {
    "security_id": "58860",
    "strike": 27300,
    "type": "PE"
  },
  {
    "security_id": "58857",
    "strike": 27300,
    "type": "CE"
  },
  {
    "security_id": "58866",
    "strike": 27350,
    "type": "PE"
  },
  {
    "security_id": "58861",
    "strike": 27350,
    "type": "CE"
  },
  {
    "security_id": "58889",
    "strike": 27400,
    "type": "PE"
  },
  {
    "security_id": "58867",
    "strike": 27400,
    "type": "CE"
  },
  {
    "security_id": "58899",
    "strike": 27450,
    "type": "PE"
  },
  {
    "security_id": "58898",
    "strike": 27450,
    "type": "CE"
  },
  {
    "security_id": "58901",
    "strike": 27500,
    "type": "PE"
  },
  {
    "security_id": "58900",
    "strike": 27500,
    "type": "CE"
  },
  {
    "security_id": "58903",
    "strike": 27550,
    "type": "PE"
  },
  {
    "security_id": "58902",
    "strike": 27550,
    "type": "CE"
  },
  {
    "security_id": "58905",
    "strike": 27600,
    "type": "PE"
  },
  {
    "security_id": "58904",
    "strike": 27600,
    "type": "CE"
  },
  {
    "security_id": "58913",
    "strike": 27650,
    "type": "PE"
  },
  {
    "security_id": "58912",
    "strike": 27650,
    "type": "CE"
  },
  {
    "security_id": "58915",
    "strike": 27700,
    "type": "PE"
  },
  {
    "security_id": "58914",
    "strike": 27700,
    "type": "CE"
  },
  {
    "security_id": "58943",
    "strike": 27750,
    "type": "PE"
  },
  {
    "security_id": "58939",
    "strike": 27750,
    "type": "CE"
  },
  {
    "security_id": "58955",
    "strike": 27800,
    "type": "PE"
  },
  {
    "security_id": "58954",
    "strike": 27800,
    "type": "CE"
  },
  {
    "security_id": "58964",
    "strike": 27850,
    "type": "PE"
  },
  {
    "security_id": "58956",
    "strike": 27850,
    "type": "CE"
  },
  {
    "security_id": "58967",
    "strike": 27900,
    "type": "PE"
  },
  {
    "security_id": "58966",
    "strike": 27900,
    "type": "CE"
  },
  {
    "security_id": "58985",
    "strike": 27950,
    "type": "PE"
  },
  {
    "security_id": "58968",
    "strike": 27950,
    "type": "CE"
  },
  {
    "security_id": "58995",
    "strike": 28000,
    "type": "PE"
  },
  {
    "security_id": "58986",
    "strike": 28000,
    "type": "CE"
  },
  {
    "security_id": "59159",
    "strike": 28050,
    "type": "PE"
  },
  {
    "security_id": "59140",
    "strike": 28050,
    "type": "CE"
  },
  {
    "security_id": "59161",
    "strike": 28100,
    "type": "PE"
  },
  {
    "security_id": "59160",
    "strike": 28100,
    "type": "CE"
  },
  {
    "security_id": "59219",
    "strike": 28150,
    "type": "PE"
  },
  {
    "security_id": "59162",
    "strike": 28150,
    "type": "CE"
  },
  {
    "security_id": "59222",
    "strike": 28200,
    "type": "PE"
  },
  {
    "security_id": "59220",
    "strike": 28200,
    "type": "CE"
  },
  {
    "security_id": "59224",
    "strike": 28250,
    "type": "PE"
  },
  {
    "security_id": "59223",
    "strike": 28250,
    "type": "CE"
  },
  {
    "security_id": "59236",
    "strike": 28300,
    "type": "PE"
  },
  {
    "security_id": "59233",
    "strike": 28300,
    "type": "CE"
  },
  {
    "security_id": "59240",
    "strike": 28350,
    "type": "PE"
  },
  {
    "security_id": "59237",
    "strike": 28350,
    "type": "CE"
  },
  {
    "security_id": "59242",
    "strike": 28400,
    "type": "PE"
  },
  {
    "security_id": "59241",
    "strike": 28400,
    "type": "CE"
  },
  {
    "security_id": "59244",
    "strike": 28450,
    "type": "PE"
  },
  {
    "security_id": "59243",
    "strike": 28450,
    "type": "CE"
  },
  {
    "security_id": "59276",
    "strike": 28500,
    "type": "PE"
  },
  {
    "security_id": "59263",
    "strike": 28500,
    "type": "CE"
  },
  {
    "security_id": "59284",
    "strike": 28550,
    "type": "PE"
  },
  {
    "security_id": "59277",
    "strike": 28550,
    "type": "CE"
  },
  {
    "security_id": "59293",
    "strike": 28600,
    "type": "PE"
  },
  {
    "security_id": "59292",
    "strike": 28600,
    "type": "CE"
  },
  {
    "security_id": "59295",
    "strike": 28650,
    "type": "PE"
  },
  {
    "security_id": "59294",
    "strike": 28650,
    "type": "CE"
  },
  {
    "security_id": "59307",
    "strike": 28700,
    "type": "PE"
  },
  {
    "security_id": "59306",
    "strike": 28700,
    "type": "CE"
  },
  {
    "security_id": "59309",
    "strike": 28750,
    "type": "PE"
  },
  {
    "security_id": "59308",
    "strike": 28750,
    "type": "CE"
  },
  {
    "security_id": "59311",
    "strike": 28800,
    "type": "PE"
  },
  {
    "security_id": "59310",
    "strike": 28800,
    "type": "CE"
  },
  {
    "security_id": "59323",
    "strike": 28850,
    "type": "PE"
  },
  {
    "security_id": "59316",
    "strike": 28850,
    "type": "CE"
  },
  {
    "security_id": "59329",
    "strike": 28900,
    "type": "PE"
  },
  {
    "security_id": "59326",
    "strike": 28900,
    "type": "CE"
  },
  {
    "security_id": "59354",
    "strike": 28950,
    "type": "PE"
  },
  {
    "security_id": "59353",
    "strike": 28950,
    "type": "CE"
  },
  {
    "security_id": "59356",
    "strike": 29000,
    "type": "PE"
  },
  {
    "security_id": "59355",
    "strike": 29000,
    "type": "CE"
  },
  {
    "security_id": "59382",
    "strike": 29050,
    "type": "PE"
  },
  {
    "security_id": "59357",
    "strike": 29050,
    "type": "CE"
  },
  {
    "security_id": "59390",
    "strike": 29100,
    "type": "PE"
  },
  {
    "security_id": "59389",
    "strike": 29100,
    "type": "CE"
  },
  {
    "security_id": "59398",
    "strike": 29150,
    "type": "PE"
  },
  {
    "security_id": "59397",
    "strike": 29150,
    "type": "CE"
  },
  {
    "security_id": "59401",
    "strike": 29200,
    "type": "PE"
  },
  {
    "security_id": "59399",
    "strike": 29200,
    "type": "CE"
  },
  {
    "security_id": "59422",
    "strike": 29250,
    "type": "PE"
  },
  {
    "security_id": "59402",
    "strike": 29250,
    "type": "CE"
  },
  {
    "security_id": "59428",
    "strike": 29300,
    "type": "PE"
  },
  {
    "security_id": "59427",
    "strike": 29300,
    "type": "CE"
  },
  {
    "security_id": "59430",
    "strike": 29350,
    "type": "PE"
  },
  {
    "security_id": "59429",
    "strike": 29350,
    "type": "CE"
  },
  {
    "security_id": "59432",
    "strike": 29400,
    "type": "PE"
  },
  {
    "security_id": "59431",
    "strike": 29400,
    "type": "CE"
  },
  {
    "security_id": "59438",
    "strike": 29450,
    "type": "PE"
  },
  {
    "security_id": "59437",
    "strike": 29450,
    "type": "CE"
  },
  {
    "security_id": "59440",
    "strike": 29500,
    "type": "PE"
  },
  {
    "security_id": "59439",
    "strike": 29500,
    "type": "CE"
  },
  {
    "security_id": "59613",
    "strike": 29550,
    "type": "PE"
  },
  {
    "security_id": "59443",
    "strike": 29550,
    "type": "CE"
  },
  {
    "security_id": "59615",
    "strike": 29600,
    "type": "PE"
  },
  {
    "security_id": "59614",
    "strike": 29600,
    "type": "CE"
  },
  {
    "security_id": "59618",
    "strike": 29650,
    "type": "PE"
  },
  {
    "security_id": "59616",
    "strike": 29650,
    "type": "CE"
  },
  {
    "security_id": "59620",
    "strike": 29700,
    "type": "PE"
  },
  {
    "security_id": "59619",
    "strike": 29700,
    "type": "CE"
  },
  {
    "security_id": "59622",
    "strike": 29750,
    "type": "PE"
  },
  {
    "security_id": "59621",
    "strike": 29750,
    "type": "CE"
  },
  {
    "security_id": "59627",
    "strike": 29800,
    "type": "PE"
  },
  {
    "security_id": "59626",
    "strike": 29800,
    "type": "CE"
  },
  {
    "security_id": "59629",
    "strike": 29850,
    "type": "PE"
  },
  {
    "security_id": "59628",
    "strike": 29850,
    "type": "CE"
  },
  {
    "security_id": "59631",
    "strike": 29900,
    "type": "PE"
  },
  {
    "security_id": "59630",
    "strike": 29900,
    "type": "CE"
  },
  {
    "security_id": "59639",
    "strike": 29950,
    "type": "PE"
  },
  {
    "security_id": "59638",
    "strike": 29950,
    "type": "CE"
  },
  {
    "security_id": "59641",
    "strike": 30000,
    "type": "PE"
  },
  {
    "security_id": "59640",
    "strike": 30000,
    "type": "CE"
  },
  {
    "security_id": "59645",
    "strike": 30050,
    "type": "PE"
  },
  {
    "security_id": "59644",
    "strike": 30050,
    "type": "CE"
  },
  {
    "security_id": "59647",
    "strike": 30100,
    "type": "PE"
  },
  {
    "security_id": "59646",
    "strike": 30100,
    "type": "CE"
  },
  {
    "security_id": "59649",
    "strike": 30150,
    "type": "PE"
  },
  {
    "security_id": "59648",
    "strike": 30150,
    "type": "CE"
  },
  {
    "security_id": "59651",
    "strike": 30200,
    "type": "PE"
  },
  {
    "security_id": "59650",
    "strike": 30200,
    "type": "CE"
  },
  {
    "security_id": "59653",
    "strike": 30250,
    "type": "PE"
  },
  {
    "security_id": "59652",
    "strike": 30250,
    "type": "CE"
  },
  {
    "security_id": "59655",
    "strike": 30300,
    "type": "PE"
  },
  {
    "security_id": "59654",
    "strike": 30300,
    "type": "CE"
  },
  {
    "security_id": "59657",
    "strike": 30350,
    "type": "PE"
  },
  {
    "security_id": "59656",
    "strike": 30350,
    "type": "CE"
  },
  {
    "security_id": "59659",
    "strike": 30400,
    "type": "PE"
  },
  {
    "security_id": "59658",
    "strike": 30400,
    "type": "CE"
  },
  {
    "security_id": "59661",
    "strike": 30450,
    "type": "PE"
  },
  {
    "security_id": "59660",
    "strike": 30450,
    "type": "CE"
  },
  {
    "security_id": "59663",
    "strike": 30500,
    "type": "PE"
  },
  {
    "security_id": "59662",
    "strike": 30500,
    "type": "CE"
  },
  {
    "security_id": "59665",
    "strike": 30550,
    "type": "PE"
  },
  {
    "security_id": "59664",
    "strike": 30550,
    "type": "CE"
  },
  {
    "security_id": "59667",
    "strike": 30600,
    "type": "PE"
  },
  {
    "security_id": "59666",
    "strike": 30600,
    "type": "CE"
  },
  {
    "security_id": "59669",
    "strike": 30650,
    "type": "PE"
  },
  {
    "security_id": "59668",
    "strike": 30650,
    "type": "CE"
  },
  {
    "security_id": "45162",
    "strike": 30700,
    "type": "PE"
  },
  {
    "security_id": "45161",
    "strike": 30700,
    "type": "CE"
  },
  {
    "security_id": "45164",
    "strike": 30750,
    "type": "PE"
  },
  {
    "security_id": "45163",
    "strike": 30750,
    "type": "CE"
  },
  {
    "security_id": "62635",
    "strike": 30800,
    "type": "PE"
  },
  {
    "security_id": "62632",
    "strike": 30800,
    "type": "CE"
  },
  {
    "security_id": "62642",
    "strike": 30850,
    "type": "PE"
  },
  {
    "security_id": "62641",
    "strike": 30850,
    "type": "CE"
  },
  {
    "security_id": "62644",
    "strike": 30900,
    "type": "PE"
  },
  {
    "security_id": "62643",
    "strike": 30900,
    "type": "CE"
  },
  {
    "security_id": "62646",
    "strike": 30950,
    "type": "PE"
  },
  {
    "security_id": "62645",
    "strike": 30950,
    "type": "CE"
  },
  {
    "security_id": "62811",
    "strike": 31000,
    "type": "PE"
  },
  {
    "security_id": "62810",
    "strike": 31000,
    "type": "CE"
  },
  {
    "security_id": "62813",
    "strike": 31050,
    "type": "PE"
  },
  {
    "security_id": "62812",
    "strike": 31050,
    "type": "CE"
  },
  {
    "security_id": "35247",
    "strike": 31100,
    "type": "PE"
  },
  {
    "security_id": "35246",
    "strike": 31100,
    "type": "CE"
  },
  {
    "security_id": "35249",
    "strike": 31150,
    "type": "PE"
  },
  {
    "security_id": "35248",
    "strike": 31150,
    "type": "CE"
  },
  {
    "security_id": "40997",
    "strike": 31200,
    "type": "PE"
  },
  {
    "security_id": "40995",
    "strike": 31200,
    "type": "CE"
  },
  {
    "security_id": "41002",
    "strike": 31250,
    "type": "PE"
  },
  {
    "security_id": "40998",
    "strike": 31250,
    "type": "CE"
  },
  {
    "security_id": "41004",
    "strike": 31300,
    "type": "PE"
  },
  {
    "security_id": "41003",
    "strike": 31300,
    "type": "CE"
  },
  {
    "security_id": "41008",
    "strike": 31350,
    "type": "PE"
  },
  {
    "security_id": "41005",
    "strike": 31350,
    "type": "CE"
  },
  {
    "security_id": "41010",
    "strike": 31400,
    "type": "PE"
  },
  {
    "security_id": "41009",
    "strike": 31400,
    "type": "CE"
  }
];

// Get security IDs for current week (all 458 contracts)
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
