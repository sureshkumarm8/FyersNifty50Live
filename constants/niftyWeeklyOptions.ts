// Nifty Weekly Options - Manually curated for current week
// Expiry: 2027-01-05 (Next Tuesday)
// Range: every listed strike (20400 to 31200); callers filter ATM ± 20 strikes

export interface NiftyOption {
  security_id: string;
  strike: number;
  type: 'CE' | 'PE';
}

// Current week expiry date (auto-updated by generateWeeklyOptions.cjs)
export const CURRENT_EXPIRY_DATE = '2027-01-05';
export const CURRENT_EXPIRY_FORMATTED = '05-JAN-27';

export const NIFTY_WEEKLY_OPTIONS: NiftyOption[] = [
  {
    "security_id": "35037",
    "strike": 20400,
    "type": "PE"
  },
  {
    "security_id": "35036",
    "strike": 20400,
    "type": "CE"
  },
  {
    "security_id": "35039",
    "strike": 20450,
    "type": "PE"
  },
  {
    "security_id": "35038",
    "strike": 20450,
    "type": "CE"
  },
  {
    "security_id": "35111",
    "strike": 20500,
    "type": "PE"
  },
  {
    "security_id": "35110",
    "strike": 20500,
    "type": "CE"
  },
  {
    "security_id": "35115",
    "strike": 20550,
    "type": "PE"
  },
  {
    "security_id": "35114",
    "strike": 20550,
    "type": "CE"
  },
  {
    "security_id": "35337",
    "strike": 20600,
    "type": "PE"
  },
  {
    "security_id": "35336",
    "strike": 20600,
    "type": "CE"
  },
  {
    "security_id": "43734",
    "strike": 20650,
    "type": "PE"
  },
  {
    "security_id": "43733",
    "strike": 20650,
    "type": "CE"
  },
  {
    "security_id": "43739",
    "strike": 20700,
    "type": "PE"
  },
  {
    "security_id": "43735",
    "strike": 20700,
    "type": "CE"
  },
  {
    "security_id": "43741",
    "strike": 20750,
    "type": "PE"
  },
  {
    "security_id": "43740",
    "strike": 20750,
    "type": "CE"
  },
  {
    "security_id": "43744",
    "strike": 20800,
    "type": "PE"
  },
  {
    "security_id": "43743",
    "strike": 20800,
    "type": "CE"
  },
  {
    "security_id": "43752",
    "strike": 20850,
    "type": "PE"
  },
  {
    "security_id": "43745",
    "strike": 20850,
    "type": "CE"
  },
  {
    "security_id": "43754",
    "strike": 20900,
    "type": "PE"
  },
  {
    "security_id": "43753",
    "strike": 20900,
    "type": "CE"
  },
  {
    "security_id": "43756",
    "strike": 20950,
    "type": "PE"
  },
  {
    "security_id": "43755",
    "strike": 20950,
    "type": "CE"
  },
  {
    "security_id": "43768",
    "strike": 21000,
    "type": "PE"
  },
  {
    "security_id": "43757",
    "strike": 21000,
    "type": "CE"
  },
  {
    "security_id": "43770",
    "strike": 21050,
    "type": "PE"
  },
  {
    "security_id": "43769",
    "strike": 21050,
    "type": "CE"
  },
  {
    "security_id": "43772",
    "strike": 21100,
    "type": "PE"
  },
  {
    "security_id": "43771",
    "strike": 21100,
    "type": "CE"
  },
  {
    "security_id": "43774",
    "strike": 21150,
    "type": "PE"
  },
  {
    "security_id": "43773",
    "strike": 21150,
    "type": "CE"
  },
  {
    "security_id": "43776",
    "strike": 21200,
    "type": "PE"
  },
  {
    "security_id": "43775",
    "strike": 21200,
    "type": "CE"
  },
  {
    "security_id": "43778",
    "strike": 21250,
    "type": "PE"
  },
  {
    "security_id": "43777",
    "strike": 21250,
    "type": "CE"
  },
  {
    "security_id": "43780",
    "strike": 21300,
    "type": "PE"
  },
  {
    "security_id": "43779",
    "strike": 21300,
    "type": "CE"
  },
  {
    "security_id": "43782",
    "strike": 21350,
    "type": "PE"
  },
  {
    "security_id": "43781",
    "strike": 21350,
    "type": "CE"
  },
  {
    "security_id": "43784",
    "strike": 21400,
    "type": "PE"
  },
  {
    "security_id": "43783",
    "strike": 21400,
    "type": "CE"
  },
  {
    "security_id": "43792",
    "strike": 21450,
    "type": "PE"
  },
  {
    "security_id": "43785",
    "strike": 21450,
    "type": "CE"
  },
  {
    "security_id": "43794",
    "strike": 21500,
    "type": "PE"
  },
  {
    "security_id": "43793",
    "strike": 21500,
    "type": "CE"
  },
  {
    "security_id": "43800",
    "strike": 21550,
    "type": "PE"
  },
  {
    "security_id": "43795",
    "strike": 21550,
    "type": "CE"
  },
  {
    "security_id": "43806",
    "strike": 21600,
    "type": "PE"
  },
  {
    "security_id": "43801",
    "strike": 21600,
    "type": "CE"
  },
  {
    "security_id": "43809",
    "strike": 21650,
    "type": "PE"
  },
  {
    "security_id": "43807",
    "strike": 21650,
    "type": "CE"
  },
  {
    "security_id": "43812",
    "strike": 21700,
    "type": "PE"
  },
  {
    "security_id": "43810",
    "strike": 21700,
    "type": "CE"
  },
  {
    "security_id": "43814",
    "strike": 21750,
    "type": "PE"
  },
  {
    "security_id": "43813",
    "strike": 21750,
    "type": "CE"
  },
  {
    "security_id": "43816",
    "strike": 21800,
    "type": "PE"
  },
  {
    "security_id": "43815",
    "strike": 21800,
    "type": "CE"
  },
  {
    "security_id": "43818",
    "strike": 21850,
    "type": "PE"
  },
  {
    "security_id": "43817",
    "strike": 21850,
    "type": "CE"
  },
  {
    "security_id": "43821",
    "strike": 21900,
    "type": "PE"
  },
  {
    "security_id": "43819",
    "strike": 21900,
    "type": "CE"
  },
  {
    "security_id": "43823",
    "strike": 21950,
    "type": "PE"
  },
  {
    "security_id": "43822",
    "strike": 21950,
    "type": "CE"
  },
  {
    "security_id": "43828",
    "strike": 22000,
    "type": "PE"
  },
  {
    "security_id": "43824",
    "strike": 22000,
    "type": "CE"
  },
  {
    "security_id": "43830",
    "strike": 22050,
    "type": "PE"
  },
  {
    "security_id": "43829",
    "strike": 22050,
    "type": "CE"
  },
  {
    "security_id": "43832",
    "strike": 22100,
    "type": "PE"
  },
  {
    "security_id": "43831",
    "strike": 22100,
    "type": "CE"
  },
  {
    "security_id": "43842",
    "strike": 22150,
    "type": "PE"
  },
  {
    "security_id": "43833",
    "strike": 22150,
    "type": "CE"
  },
  {
    "security_id": "43844",
    "strike": 22200,
    "type": "PE"
  },
  {
    "security_id": "43843",
    "strike": 22200,
    "type": "CE"
  },
  {
    "security_id": "43850",
    "strike": 22250,
    "type": "PE"
  },
  {
    "security_id": "43845",
    "strike": 22250,
    "type": "CE"
  },
  {
    "security_id": "43852",
    "strike": 22300,
    "type": "PE"
  },
  {
    "security_id": "43851",
    "strike": 22300,
    "type": "CE"
  },
  {
    "security_id": "43854",
    "strike": 22350,
    "type": "PE"
  },
  {
    "security_id": "43853",
    "strike": 22350,
    "type": "CE"
  },
  {
    "security_id": "43856",
    "strike": 22400,
    "type": "PE"
  },
  {
    "security_id": "43855",
    "strike": 22400,
    "type": "CE"
  },
  {
    "security_id": "43858",
    "strike": 22450,
    "type": "PE"
  },
  {
    "security_id": "43857",
    "strike": 22450,
    "type": "CE"
  },
  {
    "security_id": "43860",
    "strike": 22500,
    "type": "PE"
  },
  {
    "security_id": "43859",
    "strike": 22500,
    "type": "CE"
  },
  {
    "security_id": "43862",
    "strike": 22550,
    "type": "PE"
  },
  {
    "security_id": "43861",
    "strike": 22550,
    "type": "CE"
  },
  {
    "security_id": "43864",
    "strike": 22600,
    "type": "PE"
  },
  {
    "security_id": "43863",
    "strike": 22600,
    "type": "CE"
  },
  {
    "security_id": "43866",
    "strike": 22650,
    "type": "PE"
  },
  {
    "security_id": "43865",
    "strike": 22650,
    "type": "CE"
  },
  {
    "security_id": "43868",
    "strike": 22700,
    "type": "PE"
  },
  {
    "security_id": "43867",
    "strike": 22700,
    "type": "CE"
  },
  {
    "security_id": "43870",
    "strike": 22750,
    "type": "PE"
  },
  {
    "security_id": "43869",
    "strike": 22750,
    "type": "CE"
  },
  {
    "security_id": "43878",
    "strike": 22800,
    "type": "PE"
  },
  {
    "security_id": "43871",
    "strike": 22800,
    "type": "CE"
  },
  {
    "security_id": "43887",
    "strike": 22850,
    "type": "PE"
  },
  {
    "security_id": "43879",
    "strike": 22850,
    "type": "CE"
  },
  {
    "security_id": "43890",
    "strike": 22900,
    "type": "PE"
  },
  {
    "security_id": "43888",
    "strike": 22900,
    "type": "CE"
  },
  {
    "security_id": "43896",
    "strike": 22950,
    "type": "PE"
  },
  {
    "security_id": "43892",
    "strike": 22950,
    "type": "CE"
  },
  {
    "security_id": "43898",
    "strike": 23000,
    "type": "PE"
  },
  {
    "security_id": "43897",
    "strike": 23000,
    "type": "CE"
  },
  {
    "security_id": "43900",
    "strike": 23050,
    "type": "PE"
  },
  {
    "security_id": "43899",
    "strike": 23050,
    "type": "CE"
  },
  {
    "security_id": "43902",
    "strike": 23100,
    "type": "PE"
  },
  {
    "security_id": "43901",
    "strike": 23100,
    "type": "CE"
  },
  {
    "security_id": "43904",
    "strike": 23150,
    "type": "PE"
  },
  {
    "security_id": "43903",
    "strike": 23150,
    "type": "CE"
  },
  {
    "security_id": "43906",
    "strike": 23200,
    "type": "PE"
  },
  {
    "security_id": "43905",
    "strike": 23200,
    "type": "CE"
  },
  {
    "security_id": "43912",
    "strike": 23250,
    "type": "PE"
  },
  {
    "security_id": "43911",
    "strike": 23250,
    "type": "CE"
  },
  {
    "security_id": "43914",
    "strike": 23300,
    "type": "PE"
  },
  {
    "security_id": "43913",
    "strike": 23300,
    "type": "CE"
  },
  {
    "security_id": "43916",
    "strike": 23350,
    "type": "PE"
  },
  {
    "security_id": "43915",
    "strike": 23350,
    "type": "CE"
  },
  {
    "security_id": "43918",
    "strike": 23400,
    "type": "PE"
  },
  {
    "security_id": "43917",
    "strike": 23400,
    "type": "CE"
  },
  {
    "security_id": "43920",
    "strike": 23450,
    "type": "PE"
  },
  {
    "security_id": "43919",
    "strike": 23450,
    "type": "CE"
  },
  {
    "security_id": "43922",
    "strike": 23500,
    "type": "PE"
  },
  {
    "security_id": "43921",
    "strike": 23500,
    "type": "CE"
  },
  {
    "security_id": "43924",
    "strike": 23550,
    "type": "PE"
  },
  {
    "security_id": "43923",
    "strike": 23550,
    "type": "CE"
  },
  {
    "security_id": "43926",
    "strike": 23600,
    "type": "PE"
  },
  {
    "security_id": "43925",
    "strike": 23600,
    "type": "CE"
  },
  {
    "security_id": "43928",
    "strike": 23650,
    "type": "PE"
  },
  {
    "security_id": "43927",
    "strike": 23650,
    "type": "CE"
  },
  {
    "security_id": "43930",
    "strike": 23700,
    "type": "PE"
  },
  {
    "security_id": "43929",
    "strike": 23700,
    "type": "CE"
  },
  {
    "security_id": "43932",
    "strike": 23750,
    "type": "PE"
  },
  {
    "security_id": "43931",
    "strike": 23750,
    "type": "CE"
  },
  {
    "security_id": "43934",
    "strike": 23800,
    "type": "PE"
  },
  {
    "security_id": "43933",
    "strike": 23800,
    "type": "CE"
  },
  {
    "security_id": "43936",
    "strike": 23850,
    "type": "PE"
  },
  {
    "security_id": "43935",
    "strike": 23850,
    "type": "CE"
  },
  {
    "security_id": "43938",
    "strike": 23900,
    "type": "PE"
  },
  {
    "security_id": "43937",
    "strike": 23900,
    "type": "CE"
  },
  {
    "security_id": "43940",
    "strike": 23950,
    "type": "PE"
  },
  {
    "security_id": "43939",
    "strike": 23950,
    "type": "CE"
  },
  {
    "security_id": "43942",
    "strike": 24000,
    "type": "PE"
  },
  {
    "security_id": "43941",
    "strike": 24000,
    "type": "CE"
  },
  {
    "security_id": "43944",
    "strike": 24050,
    "type": "PE"
  },
  {
    "security_id": "43943",
    "strike": 24050,
    "type": "CE"
  },
  {
    "security_id": "43946",
    "strike": 24100,
    "type": "PE"
  },
  {
    "security_id": "43945",
    "strike": 24100,
    "type": "CE"
  },
  {
    "security_id": "43948",
    "strike": 24150,
    "type": "PE"
  },
  {
    "security_id": "43947",
    "strike": 24150,
    "type": "CE"
  },
  {
    "security_id": "43950",
    "strike": 24200,
    "type": "PE"
  },
  {
    "security_id": "43949",
    "strike": 24200,
    "type": "CE"
  },
  {
    "security_id": "43952",
    "strike": 24250,
    "type": "PE"
  },
  {
    "security_id": "43951",
    "strike": 24250,
    "type": "CE"
  },
  {
    "security_id": "43954",
    "strike": 24300,
    "type": "PE"
  },
  {
    "security_id": "43953",
    "strike": 24300,
    "type": "CE"
  },
  {
    "security_id": "43956",
    "strike": 24350,
    "type": "PE"
  },
  {
    "security_id": "43955",
    "strike": 24350,
    "type": "CE"
  },
  {
    "security_id": "43958",
    "strike": 24400,
    "type": "PE"
  },
  {
    "security_id": "43957",
    "strike": 24400,
    "type": "CE"
  },
  {
    "security_id": "43962",
    "strike": 24450,
    "type": "PE"
  },
  {
    "security_id": "43961",
    "strike": 24450,
    "type": "CE"
  },
  {
    "security_id": "43964",
    "strike": 24500,
    "type": "PE"
  },
  {
    "security_id": "43963",
    "strike": 24500,
    "type": "CE"
  },
  {
    "security_id": "43969",
    "strike": 24550,
    "type": "PE"
  },
  {
    "security_id": "43968",
    "strike": 24550,
    "type": "CE"
  },
  {
    "security_id": "43972",
    "strike": 24600,
    "type": "PE"
  },
  {
    "security_id": "43971",
    "strike": 24600,
    "type": "CE"
  },
  {
    "security_id": "43974",
    "strike": 24650,
    "type": "PE"
  },
  {
    "security_id": "43973",
    "strike": 24650,
    "type": "CE"
  },
  {
    "security_id": "43976",
    "strike": 24700,
    "type": "PE"
  },
  {
    "security_id": "43975",
    "strike": 24700,
    "type": "CE"
  },
  {
    "security_id": "43980",
    "strike": 24750,
    "type": "PE"
  },
  {
    "security_id": "43977",
    "strike": 24750,
    "type": "CE"
  },
  {
    "security_id": "43982",
    "strike": 24800,
    "type": "PE"
  },
  {
    "security_id": "43981",
    "strike": 24800,
    "type": "CE"
  },
  {
    "security_id": "43984",
    "strike": 24850,
    "type": "PE"
  },
  {
    "security_id": "43983",
    "strike": 24850,
    "type": "CE"
  },
  {
    "security_id": "43986",
    "strike": 24900,
    "type": "PE"
  },
  {
    "security_id": "43985",
    "strike": 24900,
    "type": "CE"
  },
  {
    "security_id": "43988",
    "strike": 24950,
    "type": "PE"
  },
  {
    "security_id": "43987",
    "strike": 24950,
    "type": "CE"
  },
  {
    "security_id": "43990",
    "strike": 25000,
    "type": "PE"
  },
  {
    "security_id": "43989",
    "strike": 25000,
    "type": "CE"
  },
  {
    "security_id": "43994",
    "strike": 25050,
    "type": "PE"
  },
  {
    "security_id": "43991",
    "strike": 25050,
    "type": "CE"
  },
  {
    "security_id": "43999",
    "strike": 25100,
    "type": "PE"
  },
  {
    "security_id": "43995",
    "strike": 25100,
    "type": "CE"
  },
  {
    "security_id": "44001",
    "strike": 25150,
    "type": "PE"
  },
  {
    "security_id": "44000",
    "strike": 25150,
    "type": "CE"
  },
  {
    "security_id": "44005",
    "strike": 25200,
    "type": "PE"
  },
  {
    "security_id": "44002",
    "strike": 25200,
    "type": "CE"
  },
  {
    "security_id": "44013",
    "strike": 25250,
    "type": "PE"
  },
  {
    "security_id": "44006",
    "strike": 25250,
    "type": "CE"
  },
  {
    "security_id": "44042",
    "strike": 25300,
    "type": "PE"
  },
  {
    "security_id": "44014",
    "strike": 25300,
    "type": "CE"
  },
  {
    "security_id": "44052",
    "strike": 25350,
    "type": "PE"
  },
  {
    "security_id": "44043",
    "strike": 25350,
    "type": "CE"
  },
  {
    "security_id": "44085",
    "strike": 25400,
    "type": "PE"
  },
  {
    "security_id": "44055",
    "strike": 25400,
    "type": "CE"
  },
  {
    "security_id": "44090",
    "strike": 25450,
    "type": "PE"
  },
  {
    "security_id": "44086",
    "strike": 25450,
    "type": "CE"
  },
  {
    "security_id": "44104",
    "strike": 25500,
    "type": "PE"
  },
  {
    "security_id": "44091",
    "strike": 25500,
    "type": "CE"
  },
  {
    "security_id": "44106",
    "strike": 25550,
    "type": "PE"
  },
  {
    "security_id": "44105",
    "strike": 25550,
    "type": "CE"
  },
  {
    "security_id": "44114",
    "strike": 25600,
    "type": "PE"
  },
  {
    "security_id": "44109",
    "strike": 25600,
    "type": "CE"
  },
  {
    "security_id": "44120",
    "strike": 25650,
    "type": "PE"
  },
  {
    "security_id": "44117",
    "strike": 25650,
    "type": "CE"
  },
  {
    "security_id": "44140",
    "strike": 25700,
    "type": "PE"
  },
  {
    "security_id": "44121",
    "strike": 25700,
    "type": "CE"
  },
  {
    "security_id": "44150",
    "strike": 25750,
    "type": "PE"
  },
  {
    "security_id": "44141",
    "strike": 25750,
    "type": "CE"
  },
  {
    "security_id": "44154",
    "strike": 25800,
    "type": "PE"
  },
  {
    "security_id": "44153",
    "strike": 25800,
    "type": "CE"
  },
  {
    "security_id": "44156",
    "strike": 25850,
    "type": "PE"
  },
  {
    "security_id": "44155",
    "strike": 25850,
    "type": "CE"
  },
  {
    "security_id": "44158",
    "strike": 25900,
    "type": "PE"
  },
  {
    "security_id": "44157",
    "strike": 25900,
    "type": "CE"
  },
  {
    "security_id": "44160",
    "strike": 25950,
    "type": "PE"
  },
  {
    "security_id": "44159",
    "strike": 25950,
    "type": "CE"
  },
  {
    "security_id": "44162",
    "strike": 26000,
    "type": "PE"
  },
  {
    "security_id": "44161",
    "strike": 26000,
    "type": "CE"
  },
  {
    "security_id": "44164",
    "strike": 26050,
    "type": "PE"
  },
  {
    "security_id": "44163",
    "strike": 26050,
    "type": "CE"
  },
  {
    "security_id": "44172",
    "strike": 26100,
    "type": "PE"
  },
  {
    "security_id": "44165",
    "strike": 26100,
    "type": "CE"
  },
  {
    "security_id": "44180",
    "strike": 26150,
    "type": "PE"
  },
  {
    "security_id": "44173",
    "strike": 26150,
    "type": "CE"
  },
  {
    "security_id": "44182",
    "strike": 26200,
    "type": "PE"
  },
  {
    "security_id": "44181",
    "strike": 26200,
    "type": "CE"
  },
  {
    "security_id": "44184",
    "strike": 26250,
    "type": "PE"
  },
  {
    "security_id": "44183",
    "strike": 26250,
    "type": "CE"
  },
  {
    "security_id": "44198",
    "strike": 26300,
    "type": "PE"
  },
  {
    "security_id": "44185",
    "strike": 26300,
    "type": "CE"
  },
  {
    "security_id": "44202",
    "strike": 26350,
    "type": "PE"
  },
  {
    "security_id": "44199",
    "strike": 26350,
    "type": "CE"
  },
  {
    "security_id": "44204",
    "strike": 26400,
    "type": "PE"
  },
  {
    "security_id": "44203",
    "strike": 26400,
    "type": "CE"
  },
  {
    "security_id": "44206",
    "strike": 26450,
    "type": "PE"
  },
  {
    "security_id": "44205",
    "strike": 26450,
    "type": "CE"
  },
  {
    "security_id": "44208",
    "strike": 26500,
    "type": "PE"
  },
  {
    "security_id": "44207",
    "strike": 26500,
    "type": "CE"
  },
  {
    "security_id": "44210",
    "strike": 26550,
    "type": "PE"
  },
  {
    "security_id": "44209",
    "strike": 26550,
    "type": "CE"
  },
  {
    "security_id": "44212",
    "strike": 26600,
    "type": "PE"
  },
  {
    "security_id": "44211",
    "strike": 26600,
    "type": "CE"
  },
  {
    "security_id": "44216",
    "strike": 26650,
    "type": "PE"
  },
  {
    "security_id": "44213",
    "strike": 26650,
    "type": "CE"
  },
  {
    "security_id": "44218",
    "strike": 26700,
    "type": "PE"
  },
  {
    "security_id": "44217",
    "strike": 26700,
    "type": "CE"
  },
  {
    "security_id": "44222",
    "strike": 26750,
    "type": "PE"
  },
  {
    "security_id": "44219",
    "strike": 26750,
    "type": "CE"
  },
  {
    "security_id": "44224",
    "strike": 26800,
    "type": "PE"
  },
  {
    "security_id": "44223",
    "strike": 26800,
    "type": "CE"
  },
  {
    "security_id": "44226",
    "strike": 26850,
    "type": "PE"
  },
  {
    "security_id": "44225",
    "strike": 26850,
    "type": "CE"
  },
  {
    "security_id": "44228",
    "strike": 26900,
    "type": "PE"
  },
  {
    "security_id": "44227",
    "strike": 26900,
    "type": "CE"
  },
  {
    "security_id": "44231",
    "strike": 26950,
    "type": "PE"
  },
  {
    "security_id": "44230",
    "strike": 26950,
    "type": "CE"
  },
  {
    "security_id": "44238",
    "strike": 27000,
    "type": "PE"
  },
  {
    "security_id": "44232",
    "strike": 27000,
    "type": "CE"
  },
  {
    "security_id": "44241",
    "strike": 27050,
    "type": "PE"
  },
  {
    "security_id": "44239",
    "strike": 27050,
    "type": "CE"
  },
  {
    "security_id": "44243",
    "strike": 27100,
    "type": "PE"
  },
  {
    "security_id": "44242",
    "strike": 27100,
    "type": "CE"
  },
  {
    "security_id": "44246",
    "strike": 27150,
    "type": "PE"
  },
  {
    "security_id": "44245",
    "strike": 27150,
    "type": "CE"
  },
  {
    "security_id": "44251",
    "strike": 27200,
    "type": "PE"
  },
  {
    "security_id": "44250",
    "strike": 27200,
    "type": "CE"
  },
  {
    "security_id": "44254",
    "strike": 27250,
    "type": "PE"
  },
  {
    "security_id": "44253",
    "strike": 27250,
    "type": "CE"
  },
  {
    "security_id": "44258",
    "strike": 27300,
    "type": "PE"
  },
  {
    "security_id": "44257",
    "strike": 27300,
    "type": "CE"
  },
  {
    "security_id": "44264",
    "strike": 27350,
    "type": "PE"
  },
  {
    "security_id": "44263",
    "strike": 27350,
    "type": "CE"
  },
  {
    "security_id": "44266",
    "strike": 27400,
    "type": "PE"
  },
  {
    "security_id": "44265",
    "strike": 27400,
    "type": "CE"
  },
  {
    "security_id": "44268",
    "strike": 27450,
    "type": "PE"
  },
  {
    "security_id": "44267",
    "strike": 27450,
    "type": "CE"
  },
  {
    "security_id": "44270",
    "strike": 27500,
    "type": "PE"
  },
  {
    "security_id": "44269",
    "strike": 27500,
    "type": "CE"
  },
  {
    "security_id": "44272",
    "strike": 27550,
    "type": "PE"
  },
  {
    "security_id": "44271",
    "strike": 27550,
    "type": "CE"
  },
  {
    "security_id": "44274",
    "strike": 27600,
    "type": "PE"
  },
  {
    "security_id": "44273",
    "strike": 27600,
    "type": "CE"
  },
  {
    "security_id": "44276",
    "strike": 27650,
    "type": "PE"
  },
  {
    "security_id": "44275",
    "strike": 27650,
    "type": "CE"
  },
  {
    "security_id": "44281",
    "strike": 27700,
    "type": "PE"
  },
  {
    "security_id": "44277",
    "strike": 27700,
    "type": "CE"
  },
  {
    "security_id": "44283",
    "strike": 27750,
    "type": "PE"
  },
  {
    "security_id": "44282",
    "strike": 27750,
    "type": "CE"
  },
  {
    "security_id": "44286",
    "strike": 27800,
    "type": "PE"
  },
  {
    "security_id": "44285",
    "strike": 27800,
    "type": "CE"
  },
  {
    "security_id": "44288",
    "strike": 27850,
    "type": "PE"
  },
  {
    "security_id": "44287",
    "strike": 27850,
    "type": "CE"
  },
  {
    "security_id": "44292",
    "strike": 27900,
    "type": "PE"
  },
  {
    "security_id": "44291",
    "strike": 27900,
    "type": "CE"
  },
  {
    "security_id": "44294",
    "strike": 27950,
    "type": "PE"
  },
  {
    "security_id": "44293",
    "strike": 27950,
    "type": "CE"
  },
  {
    "security_id": "44296",
    "strike": 28000,
    "type": "PE"
  },
  {
    "security_id": "44295",
    "strike": 28000,
    "type": "CE"
  },
  {
    "security_id": "44298",
    "strike": 28050,
    "type": "PE"
  },
  {
    "security_id": "44297",
    "strike": 28050,
    "type": "CE"
  },
  {
    "security_id": "44300",
    "strike": 28100,
    "type": "PE"
  },
  {
    "security_id": "44299",
    "strike": 28100,
    "type": "CE"
  },
  {
    "security_id": "44302",
    "strike": 28150,
    "type": "PE"
  },
  {
    "security_id": "44301",
    "strike": 28150,
    "type": "CE"
  },
  {
    "security_id": "44304",
    "strike": 28200,
    "type": "PE"
  },
  {
    "security_id": "44303",
    "strike": 28200,
    "type": "CE"
  },
  {
    "security_id": "44306",
    "strike": 28250,
    "type": "PE"
  },
  {
    "security_id": "44305",
    "strike": 28250,
    "type": "CE"
  },
  {
    "security_id": "44310",
    "strike": 28300,
    "type": "PE"
  },
  {
    "security_id": "44309",
    "strike": 28300,
    "type": "CE"
  },
  {
    "security_id": "44327",
    "strike": 28350,
    "type": "PE"
  },
  {
    "security_id": "44326",
    "strike": 28350,
    "type": "CE"
  },
  {
    "security_id": "44329",
    "strike": 28400,
    "type": "PE"
  },
  {
    "security_id": "44328",
    "strike": 28400,
    "type": "CE"
  },
  {
    "security_id": "44342",
    "strike": 28450,
    "type": "PE"
  },
  {
    "security_id": "44341",
    "strike": 28450,
    "type": "CE"
  },
  {
    "security_id": "44348",
    "strike": 28500,
    "type": "PE"
  },
  {
    "security_id": "44347",
    "strike": 28500,
    "type": "CE"
  },
  {
    "security_id": "44350",
    "strike": 28550,
    "type": "PE"
  },
  {
    "security_id": "44349",
    "strike": 28550,
    "type": "CE"
  },
  {
    "security_id": "44364",
    "strike": 28600,
    "type": "PE"
  },
  {
    "security_id": "44363",
    "strike": 28600,
    "type": "CE"
  },
  {
    "security_id": "44368",
    "strike": 28650,
    "type": "PE"
  },
  {
    "security_id": "44365",
    "strike": 28650,
    "type": "CE"
  },
  {
    "security_id": "44374",
    "strike": 28700,
    "type": "PE"
  },
  {
    "security_id": "44373",
    "strike": 28700,
    "type": "CE"
  },
  {
    "security_id": "44376",
    "strike": 28750,
    "type": "PE"
  },
  {
    "security_id": "44375",
    "strike": 28750,
    "type": "CE"
  },
  {
    "security_id": "44380",
    "strike": 28800,
    "type": "PE"
  },
  {
    "security_id": "44379",
    "strike": 28800,
    "type": "CE"
  },
  {
    "security_id": "44384",
    "strike": 28850,
    "type": "PE"
  },
  {
    "security_id": "44383",
    "strike": 28850,
    "type": "CE"
  },
  {
    "security_id": "44386",
    "strike": 28900,
    "type": "PE"
  },
  {
    "security_id": "44385",
    "strike": 28900,
    "type": "CE"
  },
  {
    "security_id": "44388",
    "strike": 28950,
    "type": "PE"
  },
  {
    "security_id": "44387",
    "strike": 28950,
    "type": "CE"
  },
  {
    "security_id": "44390",
    "strike": 29000,
    "type": "PE"
  },
  {
    "security_id": "44389",
    "strike": 29000,
    "type": "CE"
  },
  {
    "security_id": "44392",
    "strike": 29050,
    "type": "PE"
  },
  {
    "security_id": "44391",
    "strike": 29050,
    "type": "CE"
  },
  {
    "security_id": "44408",
    "strike": 29100,
    "type": "PE"
  },
  {
    "security_id": "44407",
    "strike": 29100,
    "type": "CE"
  },
  {
    "security_id": "44414",
    "strike": 29150,
    "type": "PE"
  },
  {
    "security_id": "44413",
    "strike": 29150,
    "type": "CE"
  },
  {
    "security_id": "44416",
    "strike": 29200,
    "type": "PE"
  },
  {
    "security_id": "44415",
    "strike": 29200,
    "type": "CE"
  },
  {
    "security_id": "44422",
    "strike": 29250,
    "type": "PE"
  },
  {
    "security_id": "44421",
    "strike": 29250,
    "type": "CE"
  },
  {
    "security_id": "44424",
    "strike": 29300,
    "type": "PE"
  },
  {
    "security_id": "44423",
    "strike": 29300,
    "type": "CE"
  },
  {
    "security_id": "44426",
    "strike": 29350,
    "type": "PE"
  },
  {
    "security_id": "44425",
    "strike": 29350,
    "type": "CE"
  },
  {
    "security_id": "44428",
    "strike": 29400,
    "type": "PE"
  },
  {
    "security_id": "44427",
    "strike": 29400,
    "type": "CE"
  },
  {
    "security_id": "44430",
    "strike": 29450,
    "type": "PE"
  },
  {
    "security_id": "44429",
    "strike": 29450,
    "type": "CE"
  },
  {
    "security_id": "44432",
    "strike": 29500,
    "type": "PE"
  },
  {
    "security_id": "44431",
    "strike": 29500,
    "type": "CE"
  },
  {
    "security_id": "44452",
    "strike": 29550,
    "type": "PE"
  },
  {
    "security_id": "44433",
    "strike": 29550,
    "type": "CE"
  },
  {
    "security_id": "44454",
    "strike": 29600,
    "type": "PE"
  },
  {
    "security_id": "44453",
    "strike": 29600,
    "type": "CE"
  },
  {
    "security_id": "44458",
    "strike": 29650,
    "type": "PE"
  },
  {
    "security_id": "44455",
    "strike": 29650,
    "type": "CE"
  },
  {
    "security_id": "44460",
    "strike": 29700,
    "type": "PE"
  },
  {
    "security_id": "44459",
    "strike": 29700,
    "type": "CE"
  },
  {
    "security_id": "44462",
    "strike": 29750,
    "type": "PE"
  },
  {
    "security_id": "44461",
    "strike": 29750,
    "type": "CE"
  },
  {
    "security_id": "44468",
    "strike": 29800,
    "type": "PE"
  },
  {
    "security_id": "44463",
    "strike": 29800,
    "type": "CE"
  },
  {
    "security_id": "44470",
    "strike": 29850,
    "type": "PE"
  },
  {
    "security_id": "44469",
    "strike": 29850,
    "type": "CE"
  },
  {
    "security_id": "44472",
    "strike": 29900,
    "type": "PE"
  },
  {
    "security_id": "44471",
    "strike": 29900,
    "type": "CE"
  },
  {
    "security_id": "44474",
    "strike": 29950,
    "type": "PE"
  },
  {
    "security_id": "44473",
    "strike": 29950,
    "type": "CE"
  },
  {
    "security_id": "44484",
    "strike": 30000,
    "type": "PE"
  },
  {
    "security_id": "44483",
    "strike": 30000,
    "type": "CE"
  },
  {
    "security_id": "44489",
    "strike": 30050,
    "type": "PE"
  },
  {
    "security_id": "44485",
    "strike": 30050,
    "type": "CE"
  },
  {
    "security_id": "44491",
    "strike": 30100,
    "type": "PE"
  },
  {
    "security_id": "44490",
    "strike": 30100,
    "type": "CE"
  },
  {
    "security_id": "44497",
    "strike": 30150,
    "type": "PE"
  },
  {
    "security_id": "44493",
    "strike": 30150,
    "type": "CE"
  },
  {
    "security_id": "44500",
    "strike": 30200,
    "type": "PE"
  },
  {
    "security_id": "44498",
    "strike": 30200,
    "type": "CE"
  },
  {
    "security_id": "44502",
    "strike": 30250,
    "type": "PE"
  },
  {
    "security_id": "44501",
    "strike": 30250,
    "type": "CE"
  },
  {
    "security_id": "44508",
    "strike": 30300,
    "type": "PE"
  },
  {
    "security_id": "44503",
    "strike": 30300,
    "type": "CE"
  },
  {
    "security_id": "44512",
    "strike": 30350,
    "type": "PE"
  },
  {
    "security_id": "44511",
    "strike": 30350,
    "type": "CE"
  },
  {
    "security_id": "44514",
    "strike": 30400,
    "type": "PE"
  },
  {
    "security_id": "44513",
    "strike": 30400,
    "type": "CE"
  },
  {
    "security_id": "44516",
    "strike": 30450,
    "type": "PE"
  },
  {
    "security_id": "44515",
    "strike": 30450,
    "type": "CE"
  },
  {
    "security_id": "44522",
    "strike": 30500,
    "type": "PE"
  },
  {
    "security_id": "44517",
    "strike": 30500,
    "type": "CE"
  },
  {
    "security_id": "44524",
    "strike": 30550,
    "type": "PE"
  },
  {
    "security_id": "44523",
    "strike": 30550,
    "type": "CE"
  },
  {
    "security_id": "44526",
    "strike": 30600,
    "type": "PE"
  },
  {
    "security_id": "44525",
    "strike": 30600,
    "type": "CE"
  },
  {
    "security_id": "44528",
    "strike": 30650,
    "type": "PE"
  },
  {
    "security_id": "44527",
    "strike": 30650,
    "type": "CE"
  },
  {
    "security_id": "44530",
    "strike": 30700,
    "type": "PE"
  },
  {
    "security_id": "44529",
    "strike": 30700,
    "type": "CE"
  },
  {
    "security_id": "44532",
    "strike": 30750,
    "type": "PE"
  },
  {
    "security_id": "44531",
    "strike": 30750,
    "type": "CE"
  },
  {
    "security_id": "44534",
    "strike": 30800,
    "type": "PE"
  },
  {
    "security_id": "44533",
    "strike": 30800,
    "type": "CE"
  },
  {
    "security_id": "44536",
    "strike": 30850,
    "type": "PE"
  },
  {
    "security_id": "44535",
    "strike": 30850,
    "type": "CE"
  },
  {
    "security_id": "44538",
    "strike": 30900,
    "type": "PE"
  },
  {
    "security_id": "44537",
    "strike": 30900,
    "type": "CE"
  },
  {
    "security_id": "44540",
    "strike": 30950,
    "type": "PE"
  },
  {
    "security_id": "44539",
    "strike": 30950,
    "type": "CE"
  },
  {
    "security_id": "44550",
    "strike": 31000,
    "type": "PE"
  },
  {
    "security_id": "44541",
    "strike": 31000,
    "type": "CE"
  },
  {
    "security_id": "44556",
    "strike": 31050,
    "type": "PE"
  },
  {
    "security_id": "44551",
    "strike": 31050,
    "type": "CE"
  },
  {
    "security_id": "44558",
    "strike": 31100,
    "type": "PE"
  },
  {
    "security_id": "44557",
    "strike": 31100,
    "type": "CE"
  },
  {
    "security_id": "44562",
    "strike": 31150,
    "type": "PE"
  },
  {
    "security_id": "44559",
    "strike": 31150,
    "type": "CE"
  },
  {
    "security_id": "47838",
    "strike": 31200,
    "type": "PE"
  },
  {
    "security_id": "47837",
    "strike": 31200,
    "type": "CE"
  }
];

// Get security IDs for current week (all 434 contracts)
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
