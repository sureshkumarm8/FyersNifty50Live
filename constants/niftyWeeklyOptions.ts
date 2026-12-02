// Nifty Weekly Options - Manually curated for current week
// Expiry: 2026-12-08 (Next Tuesday)
// Range: every listed strike (18550 to 29050); callers filter ATM ± 20 strikes

export interface NiftyOption {
  security_id: string;
  strike: number;
  type: 'CE' | 'PE';
}

// Current week expiry date (auto-updated by generateWeeklyOptions.cjs)
export const CURRENT_EXPIRY_DATE = '2026-12-08';
export const CURRENT_EXPIRY_FORMATTED = '08-DEC-26';

export const NIFTY_WEEKLY_OPTIONS: NiftyOption[] = [
  {
    "security_id": "42320",
    "strike": 18550,
    "type": "PE"
  },
  {
    "security_id": "42319",
    "strike": 18550,
    "type": "CE"
  },
  {
    "security_id": "42322",
    "strike": 18600,
    "type": "PE"
  },
  {
    "security_id": "42321",
    "strike": 18600,
    "type": "CE"
  },
  {
    "security_id": "42324",
    "strike": 18650,
    "type": "PE"
  },
  {
    "security_id": "42323",
    "strike": 18650,
    "type": "CE"
  },
  {
    "security_id": "42326",
    "strike": 18700,
    "type": "PE"
  },
  {
    "security_id": "42325",
    "strike": 18700,
    "type": "CE"
  },
  {
    "security_id": "42328",
    "strike": 18750,
    "type": "PE"
  },
  {
    "security_id": "42327",
    "strike": 18750,
    "type": "CE"
  },
  {
    "security_id": "42330",
    "strike": 18800,
    "type": "PE"
  },
  {
    "security_id": "42329",
    "strike": 18800,
    "type": "CE"
  },
  {
    "security_id": "42332",
    "strike": 18850,
    "type": "PE"
  },
  {
    "security_id": "42331",
    "strike": 18850,
    "type": "CE"
  },
  {
    "security_id": "42336",
    "strike": 18900,
    "type": "PE"
  },
  {
    "security_id": "42333",
    "strike": 18900,
    "type": "CE"
  },
  {
    "security_id": "42344",
    "strike": 18950,
    "type": "PE"
  },
  {
    "security_id": "42337",
    "strike": 18950,
    "type": "CE"
  },
  {
    "security_id": "42350",
    "strike": 19000,
    "type": "PE"
  },
  {
    "security_id": "42345",
    "strike": 19000,
    "type": "CE"
  },
  {
    "security_id": "42352",
    "strike": 19050,
    "type": "PE"
  },
  {
    "security_id": "42351",
    "strike": 19050,
    "type": "CE"
  },
  {
    "security_id": "42354",
    "strike": 19100,
    "type": "PE"
  },
  {
    "security_id": "42353",
    "strike": 19100,
    "type": "CE"
  },
  {
    "security_id": "42356",
    "strike": 19150,
    "type": "PE"
  },
  {
    "security_id": "42355",
    "strike": 19150,
    "type": "CE"
  },
  {
    "security_id": "42358",
    "strike": 19200,
    "type": "PE"
  },
  {
    "security_id": "42357",
    "strike": 19200,
    "type": "CE"
  },
  {
    "security_id": "42360",
    "strike": 19250,
    "type": "PE"
  },
  {
    "security_id": "42359",
    "strike": 19250,
    "type": "CE"
  },
  {
    "security_id": "42362",
    "strike": 19300,
    "type": "PE"
  },
  {
    "security_id": "42361",
    "strike": 19300,
    "type": "CE"
  },
  {
    "security_id": "42366",
    "strike": 19350,
    "type": "PE"
  },
  {
    "security_id": "42363",
    "strike": 19350,
    "type": "CE"
  },
  {
    "security_id": "42368",
    "strike": 19400,
    "type": "PE"
  },
  {
    "security_id": "42367",
    "strike": 19400,
    "type": "CE"
  },
  {
    "security_id": "42370",
    "strike": 19450,
    "type": "PE"
  },
  {
    "security_id": "42369",
    "strike": 19450,
    "type": "CE"
  },
  {
    "security_id": "42374",
    "strike": 19500,
    "type": "PE"
  },
  {
    "security_id": "42371",
    "strike": 19500,
    "type": "CE"
  },
  {
    "security_id": "42376",
    "strike": 19550,
    "type": "PE"
  },
  {
    "security_id": "42375",
    "strike": 19550,
    "type": "CE"
  },
  {
    "security_id": "42378",
    "strike": 19600,
    "type": "PE"
  },
  {
    "security_id": "42377",
    "strike": 19600,
    "type": "CE"
  },
  {
    "security_id": "42380",
    "strike": 19650,
    "type": "PE"
  },
  {
    "security_id": "42379",
    "strike": 19650,
    "type": "CE"
  },
  {
    "security_id": "42382",
    "strike": 19700,
    "type": "PE"
  },
  {
    "security_id": "42381",
    "strike": 19700,
    "type": "CE"
  },
  {
    "security_id": "42384",
    "strike": 19750,
    "type": "PE"
  },
  {
    "security_id": "42383",
    "strike": 19750,
    "type": "CE"
  },
  {
    "security_id": "42386",
    "strike": 19800,
    "type": "PE"
  },
  {
    "security_id": "42385",
    "strike": 19800,
    "type": "CE"
  },
  {
    "security_id": "42392",
    "strike": 19850,
    "type": "PE"
  },
  {
    "security_id": "42387",
    "strike": 19850,
    "type": "CE"
  },
  {
    "security_id": "42394",
    "strike": 19900,
    "type": "PE"
  },
  {
    "security_id": "42393",
    "strike": 19900,
    "type": "CE"
  },
  {
    "security_id": "42396",
    "strike": 19950,
    "type": "PE"
  },
  {
    "security_id": "42395",
    "strike": 19950,
    "type": "CE"
  },
  {
    "security_id": "42398",
    "strike": 20000,
    "type": "PE"
  },
  {
    "security_id": "42397",
    "strike": 20000,
    "type": "CE"
  },
  {
    "security_id": "42402",
    "strike": 20050,
    "type": "PE"
  },
  {
    "security_id": "42401",
    "strike": 20050,
    "type": "CE"
  },
  {
    "security_id": "42412",
    "strike": 20100,
    "type": "PE"
  },
  {
    "security_id": "42405",
    "strike": 20100,
    "type": "CE"
  },
  {
    "security_id": "42414",
    "strike": 20150,
    "type": "PE"
  },
  {
    "security_id": "42413",
    "strike": 20150,
    "type": "CE"
  },
  {
    "security_id": "42416",
    "strike": 20200,
    "type": "PE"
  },
  {
    "security_id": "42415",
    "strike": 20200,
    "type": "CE"
  },
  {
    "security_id": "42429",
    "strike": 20250,
    "type": "PE"
  },
  {
    "security_id": "42417",
    "strike": 20250,
    "type": "CE"
  },
  {
    "security_id": "42431",
    "strike": 20300,
    "type": "PE"
  },
  {
    "security_id": "42430",
    "strike": 20300,
    "type": "CE"
  },
  {
    "security_id": "42437",
    "strike": 20350,
    "type": "PE"
  },
  {
    "security_id": "42432",
    "strike": 20350,
    "type": "CE"
  },
  {
    "security_id": "42439",
    "strike": 20400,
    "type": "PE"
  },
  {
    "security_id": "42438",
    "strike": 20400,
    "type": "CE"
  },
  {
    "security_id": "42441",
    "strike": 20450,
    "type": "PE"
  },
  {
    "security_id": "42440",
    "strike": 20450,
    "type": "CE"
  },
  {
    "security_id": "42454",
    "strike": 20500,
    "type": "PE"
  },
  {
    "security_id": "42449",
    "strike": 20500,
    "type": "CE"
  },
  {
    "security_id": "42457",
    "strike": 20550,
    "type": "PE"
  },
  {
    "security_id": "42456",
    "strike": 20550,
    "type": "CE"
  },
  {
    "security_id": "42459",
    "strike": 20600,
    "type": "PE"
  },
  {
    "security_id": "42458",
    "strike": 20600,
    "type": "CE"
  },
  {
    "security_id": "42463",
    "strike": 20650,
    "type": "PE"
  },
  {
    "security_id": "42462",
    "strike": 20650,
    "type": "CE"
  },
  {
    "security_id": "42465",
    "strike": 20700,
    "type": "PE"
  },
  {
    "security_id": "42464",
    "strike": 20700,
    "type": "CE"
  },
  {
    "security_id": "42468",
    "strike": 20750,
    "type": "PE"
  },
  {
    "security_id": "42467",
    "strike": 20750,
    "type": "CE"
  },
  {
    "security_id": "42470",
    "strike": 20800,
    "type": "PE"
  },
  {
    "security_id": "42469",
    "strike": 20800,
    "type": "CE"
  },
  {
    "security_id": "42472",
    "strike": 20850,
    "type": "PE"
  },
  {
    "security_id": "42471",
    "strike": 20850,
    "type": "CE"
  },
  {
    "security_id": "42474",
    "strike": 20900,
    "type": "PE"
  },
  {
    "security_id": "42473",
    "strike": 20900,
    "type": "CE"
  },
  {
    "security_id": "42478",
    "strike": 20950,
    "type": "PE"
  },
  {
    "security_id": "42475",
    "strike": 20950,
    "type": "CE"
  },
  {
    "security_id": "42482",
    "strike": 21000,
    "type": "PE"
  },
  {
    "security_id": "42479",
    "strike": 21000,
    "type": "CE"
  },
  {
    "security_id": "42485",
    "strike": 21050,
    "type": "PE"
  },
  {
    "security_id": "42484",
    "strike": 21050,
    "type": "CE"
  },
  {
    "security_id": "42487",
    "strike": 21100,
    "type": "PE"
  },
  {
    "security_id": "42486",
    "strike": 21100,
    "type": "CE"
  },
  {
    "security_id": "42489",
    "strike": 21150,
    "type": "PE"
  },
  {
    "security_id": "42488",
    "strike": 21150,
    "type": "CE"
  },
  {
    "security_id": "42493",
    "strike": 21200,
    "type": "PE"
  },
  {
    "security_id": "42490",
    "strike": 21200,
    "type": "CE"
  },
  {
    "security_id": "42495",
    "strike": 21250,
    "type": "PE"
  },
  {
    "security_id": "42494",
    "strike": 21250,
    "type": "CE"
  },
  {
    "security_id": "42497",
    "strike": 21300,
    "type": "PE"
  },
  {
    "security_id": "42496",
    "strike": 21300,
    "type": "CE"
  },
  {
    "security_id": "42499",
    "strike": 21350,
    "type": "PE"
  },
  {
    "security_id": "42498",
    "strike": 21350,
    "type": "CE"
  },
  {
    "security_id": "42501",
    "strike": 21400,
    "type": "PE"
  },
  {
    "security_id": "42500",
    "strike": 21400,
    "type": "CE"
  },
  {
    "security_id": "42503",
    "strike": 21450,
    "type": "PE"
  },
  {
    "security_id": "42502",
    "strike": 21450,
    "type": "CE"
  },
  {
    "security_id": "42505",
    "strike": 21500,
    "type": "PE"
  },
  {
    "security_id": "42504",
    "strike": 21500,
    "type": "CE"
  },
  {
    "security_id": "42507",
    "strike": 21550,
    "type": "PE"
  },
  {
    "security_id": "42506",
    "strike": 21550,
    "type": "CE"
  },
  {
    "security_id": "42509",
    "strike": 21600,
    "type": "PE"
  },
  {
    "security_id": "42508",
    "strike": 21600,
    "type": "CE"
  },
  {
    "security_id": "42511",
    "strike": 21650,
    "type": "PE"
  },
  {
    "security_id": "42510",
    "strike": 21650,
    "type": "CE"
  },
  {
    "security_id": "42513",
    "strike": 21700,
    "type": "PE"
  },
  {
    "security_id": "42512",
    "strike": 21700,
    "type": "CE"
  },
  {
    "security_id": "42515",
    "strike": 21750,
    "type": "PE"
  },
  {
    "security_id": "42514",
    "strike": 21750,
    "type": "CE"
  },
  {
    "security_id": "42517",
    "strike": 21800,
    "type": "PE"
  },
  {
    "security_id": "42516",
    "strike": 21800,
    "type": "CE"
  },
  {
    "security_id": "42523",
    "strike": 21850,
    "type": "PE"
  },
  {
    "security_id": "42521",
    "strike": 21850,
    "type": "CE"
  },
  {
    "security_id": "42529",
    "strike": 21900,
    "type": "PE"
  },
  {
    "security_id": "42524",
    "strike": 21900,
    "type": "CE"
  },
  {
    "security_id": "42531",
    "strike": 21950,
    "type": "PE"
  },
  {
    "security_id": "42530",
    "strike": 21950,
    "type": "CE"
  },
  {
    "security_id": "42533",
    "strike": 22000,
    "type": "PE"
  },
  {
    "security_id": "42532",
    "strike": 22000,
    "type": "CE"
  },
  {
    "security_id": "42536",
    "strike": 22050,
    "type": "PE"
  },
  {
    "security_id": "42534",
    "strike": 22050,
    "type": "CE"
  },
  {
    "security_id": "42543",
    "strike": 22100,
    "type": "PE"
  },
  {
    "security_id": "42537",
    "strike": 22100,
    "type": "CE"
  },
  {
    "security_id": "42545",
    "strike": 22150,
    "type": "PE"
  },
  {
    "security_id": "42544",
    "strike": 22150,
    "type": "CE"
  },
  {
    "security_id": "42547",
    "strike": 22200,
    "type": "PE"
  },
  {
    "security_id": "42546",
    "strike": 22200,
    "type": "CE"
  },
  {
    "security_id": "42549",
    "strike": 22250,
    "type": "PE"
  },
  {
    "security_id": "42548",
    "strike": 22250,
    "type": "CE"
  },
  {
    "security_id": "42551",
    "strike": 22300,
    "type": "PE"
  },
  {
    "security_id": "42550",
    "strike": 22300,
    "type": "CE"
  },
  {
    "security_id": "42553",
    "strike": 22350,
    "type": "PE"
  },
  {
    "security_id": "42552",
    "strike": 22350,
    "type": "CE"
  },
  {
    "security_id": "42555",
    "strike": 22400,
    "type": "PE"
  },
  {
    "security_id": "42554",
    "strike": 22400,
    "type": "CE"
  },
  {
    "security_id": "42557",
    "strike": 22450,
    "type": "PE"
  },
  {
    "security_id": "42556",
    "strike": 22450,
    "type": "CE"
  },
  {
    "security_id": "42567",
    "strike": 22500,
    "type": "PE"
  },
  {
    "security_id": "42558",
    "strike": 22500,
    "type": "CE"
  },
  {
    "security_id": "42569",
    "strike": 22550,
    "type": "PE"
  },
  {
    "security_id": "42568",
    "strike": 22550,
    "type": "CE"
  },
  {
    "security_id": "42571",
    "strike": 22600,
    "type": "PE"
  },
  {
    "security_id": "42570",
    "strike": 22600,
    "type": "CE"
  },
  {
    "security_id": "42573",
    "strike": 22650,
    "type": "PE"
  },
  {
    "security_id": "42572",
    "strike": 22650,
    "type": "CE"
  },
  {
    "security_id": "42575",
    "strike": 22700,
    "type": "PE"
  },
  {
    "security_id": "42574",
    "strike": 22700,
    "type": "CE"
  },
  {
    "security_id": "42577",
    "strike": 22750,
    "type": "PE"
  },
  {
    "security_id": "42576",
    "strike": 22750,
    "type": "CE"
  },
  {
    "security_id": "42583",
    "strike": 22800,
    "type": "PE"
  },
  {
    "security_id": "42578",
    "strike": 22800,
    "type": "CE"
  },
  {
    "security_id": "42585",
    "strike": 22850,
    "type": "PE"
  },
  {
    "security_id": "42584",
    "strike": 22850,
    "type": "CE"
  },
  {
    "security_id": "42592",
    "strike": 22900,
    "type": "PE"
  },
  {
    "security_id": "42586",
    "strike": 22900,
    "type": "CE"
  },
  {
    "security_id": "42595",
    "strike": 22950,
    "type": "PE"
  },
  {
    "security_id": "42593",
    "strike": 22950,
    "type": "CE"
  },
  {
    "security_id": "42597",
    "strike": 23000,
    "type": "PE"
  },
  {
    "security_id": "42596",
    "strike": 23000,
    "type": "CE"
  },
  {
    "security_id": "42599",
    "strike": 23050,
    "type": "PE"
  },
  {
    "security_id": "42598",
    "strike": 23050,
    "type": "CE"
  },
  {
    "security_id": "42601",
    "strike": 23100,
    "type": "PE"
  },
  {
    "security_id": "42600",
    "strike": 23100,
    "type": "CE"
  },
  {
    "security_id": "42603",
    "strike": 23150,
    "type": "PE"
  },
  {
    "security_id": "42602",
    "strike": 23150,
    "type": "CE"
  },
  {
    "security_id": "42609",
    "strike": 23200,
    "type": "PE"
  },
  {
    "security_id": "42604",
    "strike": 23200,
    "type": "CE"
  },
  {
    "security_id": "42619",
    "strike": 23250,
    "type": "PE"
  },
  {
    "security_id": "42610",
    "strike": 23250,
    "type": "CE"
  },
  {
    "security_id": "42621",
    "strike": 23300,
    "type": "PE"
  },
  {
    "security_id": "42620",
    "strike": 23300,
    "type": "CE"
  },
  {
    "security_id": "42625",
    "strike": 23350,
    "type": "PE"
  },
  {
    "security_id": "42624",
    "strike": 23350,
    "type": "CE"
  },
  {
    "security_id": "42627",
    "strike": 23400,
    "type": "PE"
  },
  {
    "security_id": "42626",
    "strike": 23400,
    "type": "CE"
  },
  {
    "security_id": "42629",
    "strike": 23450,
    "type": "PE"
  },
  {
    "security_id": "42628",
    "strike": 23450,
    "type": "CE"
  },
  {
    "security_id": "42631",
    "strike": 23500,
    "type": "PE"
  },
  {
    "security_id": "42630",
    "strike": 23500,
    "type": "CE"
  },
  {
    "security_id": "42635",
    "strike": 23550,
    "type": "PE"
  },
  {
    "security_id": "42634",
    "strike": 23550,
    "type": "CE"
  },
  {
    "security_id": "42637",
    "strike": 23600,
    "type": "PE"
  },
  {
    "security_id": "42636",
    "strike": 23600,
    "type": "CE"
  },
  {
    "security_id": "42639",
    "strike": 23650,
    "type": "PE"
  },
  {
    "security_id": "42638",
    "strike": 23650,
    "type": "CE"
  },
  {
    "security_id": "42641",
    "strike": 23700,
    "type": "PE"
  },
  {
    "security_id": "42640",
    "strike": 23700,
    "type": "CE"
  },
  {
    "security_id": "42645",
    "strike": 23750,
    "type": "PE"
  },
  {
    "security_id": "42644",
    "strike": 23750,
    "type": "CE"
  },
  {
    "security_id": "42649",
    "strike": 23800,
    "type": "PE"
  },
  {
    "security_id": "42648",
    "strike": 23800,
    "type": "CE"
  },
  {
    "security_id": "42651",
    "strike": 23850,
    "type": "PE"
  },
  {
    "security_id": "42650",
    "strike": 23850,
    "type": "CE"
  },
  {
    "security_id": "42653",
    "strike": 23900,
    "type": "PE"
  },
  {
    "security_id": "42652",
    "strike": 23900,
    "type": "CE"
  },
  {
    "security_id": "42655",
    "strike": 23950,
    "type": "PE"
  },
  {
    "security_id": "42654",
    "strike": 23950,
    "type": "CE"
  },
  {
    "security_id": "42657",
    "strike": 24000,
    "type": "PE"
  },
  {
    "security_id": "42656",
    "strike": 24000,
    "type": "CE"
  },
  {
    "security_id": "42659",
    "strike": 24050,
    "type": "PE"
  },
  {
    "security_id": "42658",
    "strike": 24050,
    "type": "CE"
  },
  {
    "security_id": "42663",
    "strike": 24100,
    "type": "PE"
  },
  {
    "security_id": "42662",
    "strike": 24100,
    "type": "CE"
  },
  {
    "security_id": "42665",
    "strike": 24150,
    "type": "PE"
  },
  {
    "security_id": "42664",
    "strike": 24150,
    "type": "CE"
  },
  {
    "security_id": "42667",
    "strike": 24200,
    "type": "PE"
  },
  {
    "security_id": "42666",
    "strike": 24200,
    "type": "CE"
  },
  {
    "security_id": "42673",
    "strike": 24250,
    "type": "PE"
  },
  {
    "security_id": "42672",
    "strike": 24250,
    "type": "CE"
  },
  {
    "security_id": "42680",
    "strike": 24300,
    "type": "PE"
  },
  {
    "security_id": "42678",
    "strike": 24300,
    "type": "CE"
  },
  {
    "security_id": "42682",
    "strike": 24350,
    "type": "PE"
  },
  {
    "security_id": "42681",
    "strike": 24350,
    "type": "CE"
  },
  {
    "security_id": "42684",
    "strike": 24400,
    "type": "PE"
  },
  {
    "security_id": "42683",
    "strike": 24400,
    "type": "CE"
  },
  {
    "security_id": "42687",
    "strike": 24450,
    "type": "PE"
  },
  {
    "security_id": "42686",
    "strike": 24450,
    "type": "CE"
  },
  {
    "security_id": "42689",
    "strike": 24500,
    "type": "PE"
  },
  {
    "security_id": "42688",
    "strike": 24500,
    "type": "CE"
  },
  {
    "security_id": "42691",
    "strike": 24550,
    "type": "PE"
  },
  {
    "security_id": "42690",
    "strike": 24550,
    "type": "CE"
  },
  {
    "security_id": "42693",
    "strike": 24600,
    "type": "PE"
  },
  {
    "security_id": "42692",
    "strike": 24600,
    "type": "CE"
  },
  {
    "security_id": "42696",
    "strike": 24650,
    "type": "PE"
  },
  {
    "security_id": "42694",
    "strike": 24650,
    "type": "CE"
  },
  {
    "security_id": "42701",
    "strike": 24700,
    "type": "PE"
  },
  {
    "security_id": "42700",
    "strike": 24700,
    "type": "CE"
  },
  {
    "security_id": "42703",
    "strike": 24750,
    "type": "PE"
  },
  {
    "security_id": "42702",
    "strike": 24750,
    "type": "CE"
  },
  {
    "security_id": "42705",
    "strike": 24800,
    "type": "PE"
  },
  {
    "security_id": "42704",
    "strike": 24800,
    "type": "CE"
  },
  {
    "security_id": "42709",
    "strike": 24850,
    "type": "PE"
  },
  {
    "security_id": "42708",
    "strike": 24850,
    "type": "CE"
  },
  {
    "security_id": "42711",
    "strike": 24900,
    "type": "PE"
  },
  {
    "security_id": "42710",
    "strike": 24900,
    "type": "CE"
  },
  {
    "security_id": "42713",
    "strike": 24950,
    "type": "PE"
  },
  {
    "security_id": "42712",
    "strike": 24950,
    "type": "CE"
  },
  {
    "security_id": "42715",
    "strike": 25000,
    "type": "PE"
  },
  {
    "security_id": "42714",
    "strike": 25000,
    "type": "CE"
  },
  {
    "security_id": "42717",
    "strike": 25050,
    "type": "PE"
  },
  {
    "security_id": "42716",
    "strike": 25050,
    "type": "CE"
  },
  {
    "security_id": "42719",
    "strike": 25100,
    "type": "PE"
  },
  {
    "security_id": "42718",
    "strike": 25100,
    "type": "CE"
  },
  {
    "security_id": "42721",
    "strike": 25150,
    "type": "PE"
  },
  {
    "security_id": "42720",
    "strike": 25150,
    "type": "CE"
  },
  {
    "security_id": "42723",
    "strike": 25200,
    "type": "PE"
  },
  {
    "security_id": "42722",
    "strike": 25200,
    "type": "CE"
  },
  {
    "security_id": "42725",
    "strike": 25250,
    "type": "PE"
  },
  {
    "security_id": "42724",
    "strike": 25250,
    "type": "CE"
  },
  {
    "security_id": "42727",
    "strike": 25300,
    "type": "PE"
  },
  {
    "security_id": "42726",
    "strike": 25300,
    "type": "CE"
  },
  {
    "security_id": "42729",
    "strike": 25350,
    "type": "PE"
  },
  {
    "security_id": "42728",
    "strike": 25350,
    "type": "CE"
  },
  {
    "security_id": "42732",
    "strike": 25400,
    "type": "PE"
  },
  {
    "security_id": "42730",
    "strike": 25400,
    "type": "CE"
  },
  {
    "security_id": "42734",
    "strike": 25450,
    "type": "PE"
  },
  {
    "security_id": "42733",
    "strike": 25450,
    "type": "CE"
  },
  {
    "security_id": "42742",
    "strike": 25500,
    "type": "PE"
  },
  {
    "security_id": "42735",
    "strike": 25500,
    "type": "CE"
  },
  {
    "security_id": "42744",
    "strike": 25550,
    "type": "PE"
  },
  {
    "security_id": "42743",
    "strike": 25550,
    "type": "CE"
  },
  {
    "security_id": "42746",
    "strike": 25600,
    "type": "PE"
  },
  {
    "security_id": "42745",
    "strike": 25600,
    "type": "CE"
  },
  {
    "security_id": "42749",
    "strike": 25650,
    "type": "PE"
  },
  {
    "security_id": "42747",
    "strike": 25650,
    "type": "CE"
  },
  {
    "security_id": "42751",
    "strike": 25700,
    "type": "PE"
  },
  {
    "security_id": "42750",
    "strike": 25700,
    "type": "CE"
  },
  {
    "security_id": "42753",
    "strike": 25750,
    "type": "PE"
  },
  {
    "security_id": "42752",
    "strike": 25750,
    "type": "CE"
  },
  {
    "security_id": "42755",
    "strike": 25800,
    "type": "PE"
  },
  {
    "security_id": "42754",
    "strike": 25800,
    "type": "CE"
  },
  {
    "security_id": "42757",
    "strike": 25850,
    "type": "PE"
  },
  {
    "security_id": "42756",
    "strike": 25850,
    "type": "CE"
  },
  {
    "security_id": "42759",
    "strike": 25900,
    "type": "PE"
  },
  {
    "security_id": "42758",
    "strike": 25900,
    "type": "CE"
  },
  {
    "security_id": "42761",
    "strike": 25950,
    "type": "PE"
  },
  {
    "security_id": "42760",
    "strike": 25950,
    "type": "CE"
  },
  {
    "security_id": "42763",
    "strike": 26000,
    "type": "PE"
  },
  {
    "security_id": "42762",
    "strike": 26000,
    "type": "CE"
  },
  {
    "security_id": "42771",
    "strike": 26050,
    "type": "PE"
  },
  {
    "security_id": "42770",
    "strike": 26050,
    "type": "CE"
  },
  {
    "security_id": "42773",
    "strike": 26100,
    "type": "PE"
  },
  {
    "security_id": "42772",
    "strike": 26100,
    "type": "CE"
  },
  {
    "security_id": "42781",
    "strike": 26150,
    "type": "PE"
  },
  {
    "security_id": "42780",
    "strike": 26150,
    "type": "CE"
  },
  {
    "security_id": "42786",
    "strike": 26200,
    "type": "PE"
  },
  {
    "security_id": "42785",
    "strike": 26200,
    "type": "CE"
  },
  {
    "security_id": "42791",
    "strike": 26250,
    "type": "PE"
  },
  {
    "security_id": "42790",
    "strike": 26250,
    "type": "CE"
  },
  {
    "security_id": "42794",
    "strike": 26300,
    "type": "PE"
  },
  {
    "security_id": "42793",
    "strike": 26300,
    "type": "CE"
  },
  {
    "security_id": "42797",
    "strike": 26350,
    "type": "PE"
  },
  {
    "security_id": "42796",
    "strike": 26350,
    "type": "CE"
  },
  {
    "security_id": "42802",
    "strike": 26400,
    "type": "PE"
  },
  {
    "security_id": "42798",
    "strike": 26400,
    "type": "CE"
  },
  {
    "security_id": "42804",
    "strike": 26450,
    "type": "PE"
  },
  {
    "security_id": "42803",
    "strike": 26450,
    "type": "CE"
  },
  {
    "security_id": "42811",
    "strike": 26500,
    "type": "PE"
  },
  {
    "security_id": "42805",
    "strike": 26500,
    "type": "CE"
  },
  {
    "security_id": "42813",
    "strike": 26550,
    "type": "PE"
  },
  {
    "security_id": "42812",
    "strike": 26550,
    "type": "CE"
  },
  {
    "security_id": "42815",
    "strike": 26600,
    "type": "PE"
  },
  {
    "security_id": "42814",
    "strike": 26600,
    "type": "CE"
  },
  {
    "security_id": "42819",
    "strike": 26650,
    "type": "PE"
  },
  {
    "security_id": "42818",
    "strike": 26650,
    "type": "CE"
  },
  {
    "security_id": "42821",
    "strike": 26700,
    "type": "PE"
  },
  {
    "security_id": "42820",
    "strike": 26700,
    "type": "CE"
  },
  {
    "security_id": "42827",
    "strike": 26750,
    "type": "PE"
  },
  {
    "security_id": "42823",
    "strike": 26750,
    "type": "CE"
  },
  {
    "security_id": "42829",
    "strike": 26800,
    "type": "PE"
  },
  {
    "security_id": "42828",
    "strike": 26800,
    "type": "CE"
  },
  {
    "security_id": "42831",
    "strike": 26850,
    "type": "PE"
  },
  {
    "security_id": "42830",
    "strike": 26850,
    "type": "CE"
  },
  {
    "security_id": "42833",
    "strike": 26900,
    "type": "PE"
  },
  {
    "security_id": "42832",
    "strike": 26900,
    "type": "CE"
  },
  {
    "security_id": "42837",
    "strike": 26950,
    "type": "PE"
  },
  {
    "security_id": "42834",
    "strike": 26950,
    "type": "CE"
  },
  {
    "security_id": "42842",
    "strike": 27000,
    "type": "PE"
  },
  {
    "security_id": "42841",
    "strike": 27000,
    "type": "CE"
  },
  {
    "security_id": "42847",
    "strike": 27050,
    "type": "PE"
  },
  {
    "security_id": "42845",
    "strike": 27050,
    "type": "CE"
  },
  {
    "security_id": "42849",
    "strike": 27100,
    "type": "PE"
  },
  {
    "security_id": "42848",
    "strike": 27100,
    "type": "CE"
  },
  {
    "security_id": "42851",
    "strike": 27150,
    "type": "PE"
  },
  {
    "security_id": "42850",
    "strike": 27150,
    "type": "CE"
  },
  {
    "security_id": "42853",
    "strike": 27200,
    "type": "PE"
  },
  {
    "security_id": "42852",
    "strike": 27200,
    "type": "CE"
  },
  {
    "security_id": "42855",
    "strike": 27250,
    "type": "PE"
  },
  {
    "security_id": "42854",
    "strike": 27250,
    "type": "CE"
  },
  {
    "security_id": "42857",
    "strike": 27300,
    "type": "PE"
  },
  {
    "security_id": "42856",
    "strike": 27300,
    "type": "CE"
  },
  {
    "security_id": "42859",
    "strike": 27350,
    "type": "PE"
  },
  {
    "security_id": "42858",
    "strike": 27350,
    "type": "CE"
  },
  {
    "security_id": "42863",
    "strike": 27400,
    "type": "PE"
  },
  {
    "security_id": "42862",
    "strike": 27400,
    "type": "CE"
  },
  {
    "security_id": "42867",
    "strike": 27450,
    "type": "PE"
  },
  {
    "security_id": "42866",
    "strike": 27450,
    "type": "CE"
  },
  {
    "security_id": "42871",
    "strike": 27500,
    "type": "PE"
  },
  {
    "security_id": "42870",
    "strike": 27500,
    "type": "CE"
  },
  {
    "security_id": "42875",
    "strike": 27550,
    "type": "PE"
  },
  {
    "security_id": "42874",
    "strike": 27550,
    "type": "CE"
  },
  {
    "security_id": "42891",
    "strike": 27600,
    "type": "PE"
  },
  {
    "security_id": "42890",
    "strike": 27600,
    "type": "CE"
  },
  {
    "security_id": "42893",
    "strike": 27650,
    "type": "PE"
  },
  {
    "security_id": "42892",
    "strike": 27650,
    "type": "CE"
  },
  {
    "security_id": "42895",
    "strike": 27700,
    "type": "PE"
  },
  {
    "security_id": "42894",
    "strike": 27700,
    "type": "CE"
  },
  {
    "security_id": "42897",
    "strike": 27750,
    "type": "PE"
  },
  {
    "security_id": "42896",
    "strike": 27750,
    "type": "CE"
  },
  {
    "security_id": "42899",
    "strike": 27800,
    "type": "PE"
  },
  {
    "security_id": "42898",
    "strike": 27800,
    "type": "CE"
  },
  {
    "security_id": "42901",
    "strike": 27850,
    "type": "PE"
  },
  {
    "security_id": "42900",
    "strike": 27850,
    "type": "CE"
  },
  {
    "security_id": "42903",
    "strike": 27900,
    "type": "PE"
  },
  {
    "security_id": "42902",
    "strike": 27900,
    "type": "CE"
  },
  {
    "security_id": "42905",
    "strike": 27950,
    "type": "PE"
  },
  {
    "security_id": "42904",
    "strike": 27950,
    "type": "CE"
  },
  {
    "security_id": "42907",
    "strike": 28000,
    "type": "PE"
  },
  {
    "security_id": "42906",
    "strike": 28000,
    "type": "CE"
  },
  {
    "security_id": "42911",
    "strike": 28050,
    "type": "PE"
  },
  {
    "security_id": "42910",
    "strike": 28050,
    "type": "CE"
  },
  {
    "security_id": "42913",
    "strike": 28100,
    "type": "PE"
  },
  {
    "security_id": "42912",
    "strike": 28100,
    "type": "CE"
  },
  {
    "security_id": "42915",
    "strike": 28150,
    "type": "PE"
  },
  {
    "security_id": "42914",
    "strike": 28150,
    "type": "CE"
  },
  {
    "security_id": "42917",
    "strike": 28200,
    "type": "PE"
  },
  {
    "security_id": "42916",
    "strike": 28200,
    "type": "CE"
  },
  {
    "security_id": "42921",
    "strike": 28250,
    "type": "PE"
  },
  {
    "security_id": "42920",
    "strike": 28250,
    "type": "CE"
  },
  {
    "security_id": "42923",
    "strike": 28300,
    "type": "PE"
  },
  {
    "security_id": "42922",
    "strike": 28300,
    "type": "CE"
  },
  {
    "security_id": "42925",
    "strike": 28350,
    "type": "PE"
  },
  {
    "security_id": "42924",
    "strike": 28350,
    "type": "CE"
  },
  {
    "security_id": "42927",
    "strike": 28400,
    "type": "PE"
  },
  {
    "security_id": "42926",
    "strike": 28400,
    "type": "CE"
  },
  {
    "security_id": "42931",
    "strike": 28450,
    "type": "PE"
  },
  {
    "security_id": "42930",
    "strike": 28450,
    "type": "CE"
  },
  {
    "security_id": "42941",
    "strike": 28500,
    "type": "PE"
  },
  {
    "security_id": "42940",
    "strike": 28500,
    "type": "CE"
  },
  {
    "security_id": "42947",
    "strike": 28550,
    "type": "PE"
  },
  {
    "security_id": "42946",
    "strike": 28550,
    "type": "CE"
  },
  {
    "security_id": "42949",
    "strike": 28600,
    "type": "PE"
  },
  {
    "security_id": "42948",
    "strike": 28600,
    "type": "CE"
  },
  {
    "security_id": "42951",
    "strike": 28650,
    "type": "PE"
  },
  {
    "security_id": "42950",
    "strike": 28650,
    "type": "CE"
  },
  {
    "security_id": "42957",
    "strike": 28700,
    "type": "PE"
  },
  {
    "security_id": "42956",
    "strike": 28700,
    "type": "CE"
  },
  {
    "security_id": "42959",
    "strike": 28750,
    "type": "PE"
  },
  {
    "security_id": "42958",
    "strike": 28750,
    "type": "CE"
  },
  {
    "security_id": "42963",
    "strike": 28800,
    "type": "PE"
  },
  {
    "security_id": "42962",
    "strike": 28800,
    "type": "CE"
  },
  {
    "security_id": "42965",
    "strike": 28850,
    "type": "PE"
  },
  {
    "security_id": "42964",
    "strike": 28850,
    "type": "CE"
  },
  {
    "security_id": "42967",
    "strike": 28900,
    "type": "PE"
  },
  {
    "security_id": "42966",
    "strike": 28900,
    "type": "CE"
  },
  {
    "security_id": "42969",
    "strike": 28950,
    "type": "PE"
  },
  {
    "security_id": "42968",
    "strike": 28950,
    "type": "CE"
  },
  {
    "security_id": "42973",
    "strike": 29000,
    "type": "PE"
  },
  {
    "security_id": "42972",
    "strike": 29000,
    "type": "CE"
  },
  {
    "security_id": "42977",
    "strike": 29050,
    "type": "PE"
  },
  {
    "security_id": "42976",
    "strike": 29050,
    "type": "CE"
  }
];

// Get security IDs for current week (all 422 contracts)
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
