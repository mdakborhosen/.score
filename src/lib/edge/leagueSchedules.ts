export interface LeagueFixtureItem {
  id: string;
  leagueId: string;
  leagueCode: string;
  leagueNameBn: string;
  leagueNameEn: string;
  sport: 'cricket' | 'football';
  team1: string;
  team2: string;
  team1Short?: string;
  team2Short?: string;
  team1Logo?: string;
  team2Logo?: string;
  date: string;
  time: string;
  startTimeIso: string;
  venue?: string;
  matchDesc?: string;
  status: 'live' | 'upcoming' | 'finished';
  statusText?: string;
  score1?: string;
  score2?: string;
  liveSyncUrl?: string;
}

export interface LeagueScheduleMeta {
  id: string;
  code: string;
  sport: 'cricket' | 'football';
  nameBn: string;
  nameEn: string;
  descBn: string;
  descEn: string;
  defaultTeams: string[];
  cricbuzzSlugPattern?: RegExp;
  cricbuzzDirectUrl?: string;
  cricbuzzTeamFilter?: string;
  espnLeagueSlug?: string;
  espnExtraSlugs?: string[];
  espnCricketId?: string;
  flashscoreUrl?: string;
  isInternational?: boolean;
  fallbackSeries?: { id: string; slug: string; seasonLabel: string };
}

export interface LeagueScheduleGroup {
  id: string;
  code: string;
  sport: 'cricket' | 'football';
  isInternational?: boolean;
  isCustom?: boolean;
  sourceUrl?: string;
  nameBn: string;
  nameEn: string;
  descBn: string;
  descEn: string;
  seasonLabel: string;
  teams: string[];
  fixtures: LeagueFixtureItem[];
  liveCount: number;
  upcomingCount: number;
  finishedCount: number;
  lastUpdated: number;
}

export interface LeagueSchedulesResponse {
  success: boolean;
  leagues: LeagueScheduleGroup[];
  fetchedAt: number;
  error?: string;
}

export const POPULAR_LEAGUES_META: LeagueScheduleMeta[] = [
  // 6 Popular Cricket T20 Franchise Leagues
  {
    id: 'ipl',
    code: 'IPL',
    sport: 'cricket',
    nameBn: 'ইন্ডিয়ান প্রিমিয়ার লিগ (আইপিএল)',
    nameEn: 'Indian Premier League (IPL)',
    descBn: 'ভারতের টি-টোয়েন্টি ফ্র্যাঞ্চাইজি লিগ',
    descEn: "India's Premier T20 Franchise League",
    defaultTeams: [
      'Chennai Super Kings',
      'Mumbai Indians',
      'Royal Challengers Bengaluru',
      'Kolkata Knight Riders',
      'Sunrisers Hyderabad',
      'Rajasthan Royals',
      'Delhi Capitals',
      'Punjab Kings',
      'Gujarat Titans',
      'Lucknow Super Giants',
    ],
    cricbuzzSlugPattern: /^indian-premier-league-\d{4}(?:-\d{2})?$/i,
    espnCricketId: '8048',
    fallbackSeries: { id: '9241', slug: 'indian-premier-league-2026', seasonLabel: 'IPL 2026' },
  },
  {
    id: 'sa20',
    code: 'SA20',
    sport: 'cricket',
    nameBn: 'এসএ টি-টোয়েন্টি (SA20)',
    nameEn: 'SA20',
    descBn: 'দক্ষিণ আফ্রিকার টি-টোয়েন্টি লিগ',
    descEn: "South Africa's Premier T20 League",
    defaultTeams: [
      'MI Cape Town',
      'Sunrisers Eastern Cape',
      'Paarl Royals',
      'Joburg Super Kings',
      'Durban Super Giants',
      'Pretoria Capitals',
    ],
    cricbuzzSlugPattern: /^sa20-\d{4}(?:-\d{2})?$/i,
    fallbackSeries: { id: '10394', slug: 'sa20-2025-26', seasonLabel: 'SA20 2025/26' },
  },
  {
    id: 'bbl',
    code: 'BBL',
    sport: 'cricket',
    nameBn: 'বিগ ব্যাশ লিগ (বিবিএল)',
    nameEn: 'Big Bash League (BBL)',
    descBn: 'অস্ট্রেলিয়ার টি-টোয়েন্টি লিগ',
    descEn: "Australia's T20 Franchise League",
    defaultTeams: [
      'Sydney Sixers',
      'Brisbane Heat',
      'Perth Scorchers',
      'Melbourne Stars',
      'Melbourne Renegades',
      'Sydney Thunder',
      'Adelaide Strikers',
      'Hobart Hurricanes',
    ],
    cricbuzzSlugPattern: /^big-bash-league-\d{4}(?:-\d{2})?$/i,
    espnCricketId: '8044',
    fallbackSeries: { id: '12731', slug: 'big-bash-league-2026-27', seasonLabel: 'BBL 2026/27' },
  },
  {
    id: 'bpl',
    code: 'BPL',
    sport: 'cricket',
    nameBn: 'বাংলাদেশ প্রিমিয়ার লিগ (বিপিএল)',
    nameEn: 'Bangladesh Premier League (BPL)',
    descBn: 'বাংলাদেশের টি-টোয়েন্টি লিগ',
    descEn: "Bangladesh's Premier T20 League",
    defaultTeams: [
      'Fortune Barishal',
      'Rangpur Riders',
      'Comilla Victorians',
      'Dhaka Capitals',
      'Chittagong Kings',
      'Khulna Tigers',
      'Sylhet Strikers',
      'Durbar Rajshahi',
    ],
    cricbuzzSlugPattern: /^bangladesh-premier-league-\d{4}(?:-\d{2})?$/i,
    espnCricketId: '8653',
    fallbackSeries: { id: '11328', slug: 'bangladesh-premier-league-2025-26', seasonLabel: 'BPL 2025/26' },
  },
  {
    id: 'psl',
    code: 'PSL',
    sport: 'cricket',
    nameBn: 'পাকিস্তান সুপার লিগ (পিএসএল)',
    nameEn: 'Pakistan Super League (PSL)',
    descBn: 'পাকিস্তানের টি-টোয়েন্টি লিগ',
    descEn: "Pakistan's Premier T20 League",
    defaultTeams: [
      'Lahore Qalandars',
      'Karachi Kings',
      'Islamabad United',
      'Peshawar Zalmi',
      'Quetta Gladiators',
      'Multan Sultans',
    ],
    cricbuzzSlugPattern: /^pakistan-super-league-\d{4}(?:-\d{2})?$/i,
    espnCricketId: '8679',
    fallbackSeries: { id: '11537', slug: 'pakistan-super-league-2026', seasonLabel: 'PSL 2026' },
  },
  {
    id: 'cpl',
    code: 'CPL',
    sport: 'cricket',
    nameBn: 'ক্যারিবিয়ান প্রিমিয়ার লিগ (সিপিএল)',
    nameEn: 'Caribbean Premier League (CPL)',
    descBn: 'ক্যারিবিয়ান অঞ্চলের টি-টোয়েন্টি লিগ',
    descEn: "Caribbean's Premier T20 League",
    defaultTeams: [
      'Trinbago Knight Riders',
      'Guyana Amazon Warriors',
      'Barbados Royals',
      'St Lucia Kings',
      'St Kitts and Nevis Patriots',
      'Antigua and Barbuda Falcons',
    ],
    cricbuzzSlugPattern: /^caribbean-premier-league-\d{4}(?:-\d{2})?$/i,
    espnCricketId: '8623',
    fallbackSeries: { id: '12123', slug: 'caribbean-premier-league-2026', seasonLabel: 'CPL 2026' },
  },
  {
    id: 'ilt20',
    code: 'ILT20',
    sport: 'cricket',
    nameBn: 'ইন্টারন্যাশনাল লিগ টি-টোয়েন্টি (আইএলটি২০)',
    nameEn: 'International League T20 (ILT20)',
    descBn: 'সংযুক্ত আরব আমিরাতের ৬ দলের ফ্র্যাঞ্চাইজি টি-টোয়েন্টি লিগ',
    descEn: "UAE's 6-Team Franchise T20 League",
    defaultTeams: [
      'Dubai Capitals',
      'MI Emirates',
      'Gulf Giants',
      'Abu Dhabi Knight Riders',
      'Desert Vipers',
      'Sharjah Warriorz',
    ],
    cricbuzzSlugPattern: /^(?:international-league-t20|ilt20)-\d{4}(?:-\d{2})?$/i,
    fallbackSeries: { id: '12037', slug: 'international-league-t20-2026', seasonLabel: 'ILT20 2026' },
  },
  {
    id: 'thehundred',
    code: 'The Hundred',
    sport: 'cricket',
    nameBn: 'দ্য হান্ড্রেড',
    nameEn: 'The Hundred',
    descBn: 'ইংল্যান্ডের ১০০ বলের জনপ্রিয় ফ্র্যাঞ্চাইজি প্রতিযোগিতা',
    descEn: "England's 100-Ball Franchise Competition",
    defaultTeams: [
      'Oval Invincibles',
      'Birmingham Phoenix',
      'London Spirit',
      'Manchester Originals',
      'Northern Superchargers',
      'Southern Brave',
      'Trent Rockets',
      'Welsh Fire',
    ],
    cricbuzzSlugPattern: /^the-hundred-mens-competition-\d{4}$/i,
    fallbackSeries: { id: '11493', slug: 'the-hundred-mens-competition-2026', seasonLabel: 'The Hundred 2026' },
  },
  {
    id: 'lpl',
    code: 'LPL',
    sport: 'cricket',
    nameBn: 'লঙ্কা প্রিমিয়ার লিগ (এলপিএল)',
    nameEn: 'Lanka Premier League (LPL)',
    descBn: 'শ্রীলঙ্কার প্রধান টি-টোয়েন্টি ফ্র্যাঞ্চাইজি আসর',
    descEn: "Sri Lanka's Premier T20 Franchise League",
    defaultTeams: [
      'Jaffna Kings',
      'Galle Marvels',
      'Colombo Strikers',
      'Kandy Falcons',
      'Dambulla Sixers',
    ],
    cricbuzzSlugPattern: /^lanka-premier-league-\d{4}(?:-\d{2})?$/i,
    fallbackSeries: { id: '12316', slug: 'lanka-premier-league-2026', seasonLabel: 'LPL 2026' },
  },
  {
    id: 'mlc',
    code: 'MLC',
    sport: 'cricket',
    nameBn: 'মেজর লিগ ক্রিকেট (এমএলসি)',
    nameEn: 'Major League Cricket (MLC)',
    descBn: 'যুক্তরাষ্ট্রের পেশাদার টি-টোয়েন্টি ফ্র্যাঞ্চাইজি লিগ',
    descEn: "USA's Professional T20 Franchise League",
    defaultTeams: [
      'Washington Freedom',
      'San Francisco Unicorns',
      'Texas Super Kings',
      'MI New York',
      'Los Angeles Knight Riders',
      'Seattle Orcas',
    ],
    cricbuzzSlugPattern: /^major-league-cricket-\d{4}$/i,
    fallbackSeries: { id: '11793', slug: 'major-league-cricket-2026', seasonLabel: 'MLC 2026' },
  },
  {
    id: 'npl',
    code: 'NPL',
    sport: 'cricket',
    nameBn: 'নেপাল প্রিমিয়ার লিগ (এনপিএল)',
    nameEn: 'Nepal Premier League (NPL)',
    descBn: 'নেপালের ৮ দলের টি-টোয়েন্টি ফ্র্যাঞ্চাইজি লিগ',
    descEn: "Nepal's 8-Team T20 Franchise League",
    defaultTeams: [
      'Janakpur Bolts',
      'Sudurpaschim Royals',
      'Karnali Yaks',
      'Chitwan Rhinos',
      'Kathmandu Gurkhas',
      'Biratnagar Kings',
      'Pokhara Avengers',
      'Lumbini Lions',
    ],
    cricbuzzSlugPattern: /^nepal-premier-league-\d{4}(?:-\d{2})?$/i,
    fallbackSeries: { id: '13430', slug: 'nepal-premier-league-2026', seasonLabel: 'NPL 2026' },
  },
  {
    id: 'supersmash',
    code: 'Super Smash',
    sport: 'cricket',
    nameBn: 'সুপার স্ম্যাশ',
    nameEn: 'Super Smash',
    descBn: 'নিউজিল্যান্ডের ঘরোয়া টি-টোয়েন্টি প্রতিযোগিতা',
    descEn: "New Zealand's Domestic T20 Competition",
    defaultTeams: [
      'Auckland Aces',
      'Canterbury Kings',
      'Central Stags',
      'Northern Brave',
      'Otago Volts',
      'Wellington Firebirds',
    ],
    cricbuzzSlugPattern: /^super-smash-\d{4}(?:-\d{2})?$/i,
    fallbackSeries: { id: '10763', slug: 'super-smash-2025-26', seasonLabel: 'Super Smash 2025/26' },
  },
  {
    id: 't20blast',
    code: 'T20 Blast',
    sport: 'cricket',
    nameBn: 'টি-টোয়েন্টি ব্লাস্ট',
    nameEn: 'T20 Blast',
    descBn: 'ইংল্যান্ডের কাউন্টি দলগুলোর নিয়ে আয়োজিত টি-টোয়েন্টি আসর',
    descEn: "England's County T20 Tournament",
    defaultTeams: [
      'Surrey',
      'Somerset',
      'Lancashire',
      'Yorkshire',
      'Birmingham Bears',
      'Hampshire',
      'Sussex',
      'Essex',
      'Nottinghamshire',
      'Kent',
    ],
    cricbuzzSlugPattern: /^t20-blast-\d{4}$/i,
    fallbackSeries: { id: '11284', slug: 't20-blast-2026', seasonLabel: 'T20 Blast 2026' },
  },
  {
    id: 'gt20canada',
    code: 'GT20 Canada',
    sport: 'cricket',
    nameBn: 'গ্লোবাল টি-টোয়েন্টি কানাডা',
    nameEn: 'Global T20 Canada',
    descBn: 'কানাডার ফ্র্যাঞ্চাইজি টি-টোয়েন্টি লিগ',
    descEn: "Canada's Franchise T20 League",
    defaultTeams: [
      'Toronto Nationals',
      'Montreal Tigers',
      'Brampton Wolves',
      'Vancouver Knights',
      'Surrey Jaguars',
      'Bangla Tigers Mississauga',
    ],
    cricbuzzSlugPattern: /^global-t20-canada-\d{4}$/i,
    fallbackSeries: { id: '8518', slug: 'global-t20-canada-2024', seasonLabel: 'GT20 Canada 2024' },
  },
  {
    id: 't10',
    code: 'T10 League',
    sport: 'cricket',
    nameBn: 'টি১০ লিগ',
    nameEn: 'Abu Dhabi T10 League',
    descBn: 'সংযুক্ত আরব আমিরাতে আয়োজিত ১০ ওভারের দ্রুতগতির ফ্র্যাঞ্চাইজি লিগ',
    descEn: "UAE's 10-Over Fast-Paced Franchise League",
    defaultTeams: [
      'Morrisville Samp Army',
      'Deccan Gladiators',
      'Delhi Bulls',
      'Bangla Tigers',
      'New York Strikers',
      'Team Abu Dhabi',
      'Northern Warriors',
      'Chennai Brave Jaguars',
    ],
    cricbuzzSlugPattern: /^(?:abu-dhabi-t10|t10-league)-\d{4}(?:-\d{2})?$/i,
    fallbackSeries: { id: '13307', slug: 'abu-dhabi-t10-2026', seasonLabel: 'Abu Dhabi T10 2026' },
  },

  // 6 Popular Football Leagues & Tournaments
  {
    id: 'epl',
    code: 'EPL',
    sport: 'football',
    nameBn: 'ইংলিশ প্রিমিয়ার লিগ (ইপিএল)',
    nameEn: 'English Premier League (EPL)',
    descBn: 'ইংল্যান্ডের শীর্ষ লিগ',
    descEn: "England's Top-Flight Football League",
    defaultTeams: [
      'Arsenal',
      'Liverpool',
      'Manchester City',
      'Chelsea',
      'Manchester United',
      'Tottenham Hotspur',
      'Newcastle United',
      'Aston Villa',
    ],
    espnLeagueSlug: 'eng.1',
  },
  {
    id: 'ucl',
    code: 'UCL',
    sport: 'football',
    nameBn: 'উয়েফা চ্যাম্পিয়নস লিগ (ইউসিএল)',
    nameEn: 'UEFA Champions League (UCL)',
    descBn: 'ইউরোপের শীর্ষ ক্লাব প্রতিযোগিতা',
    descEn: "Europe's Premier Club Competition",
    defaultTeams: [
      'Real Madrid',
      'Barcelona',
      'Bayern Munich',
      'Manchester City',
      'Arsenal',
      'Liverpool',
      'Paris Saint-Germain',
      'Inter Milan',
    ],
    espnLeagueSlug: 'uefa.champions',
  },
  {
    id: 'laliga',
    code: 'La Liga',
    sport: 'football',
    nameBn: 'লা লিগা',
    nameEn: 'La Liga',
    descBn: 'স্পেনের শীর্ষ লিগ',
    descEn: "Spain's Top-Flight Football League",
    defaultTeams: [
      'Real Madrid',
      'Barcelona',
      'Atlético Madrid',
      'Athletic Club',
      'Real Sociedad',
      'Villarreal',
      'Sevilla',
      'Real Betis',
    ],
    espnLeagueSlug: 'esp.1',
  },
  {
    id: 'bundesliga',
    code: 'Bundesliga',
    sport: 'football',
    nameBn: 'বুন্দেসলিগা',
    nameEn: 'Bundesliga',
    descBn: 'জার্মানির শীর্ষ লিগ',
    descEn: "Germany's Top-Flight Football League",
    defaultTeams: [
      'Bayern Munich',
      'Borussia Dortmund',
      'Bayer Leverkusen',
      'RB Leipzig',
      'VfB Stuttgart',
      'Eintracht Frankfurt',
    ],
    espnLeagueSlug: 'ger.1',
  },
  {
    id: 'seriea',
    code: 'Serie A',
    sport: 'football',
    nameBn: 'সিরি এ',
    nameEn: 'Serie A',
    descBn: 'ইতালির শীর্ষ লিগ',
    descEn: "Italy's Top-Flight Football League",
    defaultTeams: [
      'Inter Milan',
      'AC Milan',
      'Juventus',
      'Napoli',
      'Atalanta',
      'AS Roma',
      'Lazio',
    ],
    espnLeagueSlug: 'ita.1',
  },
  {
    id: 'ligue1',
    code: 'Ligue 1',
    sport: 'football',
    nameBn: 'লিগ ওয়ান',
    nameEn: 'Ligue 1',
    descBn: 'ফ্রান্সের শীর্ষ লিগ',
    descEn: "France's Top-Flight Football League",
    defaultTeams: [
      'Paris Saint-Germain',
      'Marseille',
      'Monaco',
      'Lille',
      'Lyon',
      'Nice',
      'Lens',
    ],
    espnLeagueSlug: 'fra.1',
  },
  {
    id: 'bd_pl',
    code: 'BFL',
    sport: 'football',
    nameBn: 'বাংলাদেশ ফুটবল প্রিমিয়ার লিগ',
    nameEn: 'Bangladesh Football Premier League',
    descBn: 'বাংলাদেশের শীর্ষ পেশাদার ফুটবল লিগ',
    descEn: "Bangladesh's Top Professional Football League",
    defaultTeams: [
      'Bashundhara Kings',
      'Abahani Limited Dhaka',
      'Mohammedan SC Dhaka',
      'Fortis FC',
      'Bangladesh Police FC',
      'Rahmatgonj MFS',
      'Brothers Union',
      'Fakirerpool YMC',
      'Chattogram Abahani',
      'PWD Sports Club',
    ],
    flashscoreUrl: 'https://www.flashscore.com/football/bangladesh/bfl/fixtures/',
  },
  {
    id: 'brasileirao',
    code: 'Brasileirão',
    sport: 'football',
    nameBn: 'ব্রাজিলিয়ান সিরি এ (ক্যাম্পিওনাতো ব্রাজিলেইরো সিরি এ)',
    nameEn: 'Campeonato Brasileiro Série A',
    descBn: 'ব্রাজিলের শীর্ষ ক্লাব ফুটবল লিগ',
    descEn: "Brazil's Top Club Football League",
    defaultTeams: [
      'Flamengo',
      'Palmeiras',
      'Botafogo',
      'Atlético-MG',
      'São Paulo',
      'Internacional',
      'Grêmio',
      'Corinthians',
    ],
    espnLeagueSlug: 'bra.1',
  },
  {
    id: 'arg_primera',
    code: 'Liga Prof.',
    sport: 'football',
    nameBn: 'লিগা প্রোফেসিওনাল (আর্জেন্টিনা)',
    nameEn: 'Liga Profesional de Fútbol (Argentina)',
    descBn: 'আর্জেন্টিনার শীর্ষ স্তরের ফুটবল লিগ',
    descEn: "Argentina's Top-Tier Football League",
    defaultTeams: [
      'River Plate',
      'Boca Juniors',
      'Racing Club',
      'Independiente',
      'San Lorenzo',
      'Vélez Sarsfield',
      'Estudiantes',
      'Talleres',
    ],
    espnLeagueSlug: 'arg.1',
  },
  {
    id: 'liga_portugal',
    code: 'Liga Portugal',
    sport: 'football',
    nameBn: 'লিগা পর্তুগাল (প্রিমেইরা লিগা)',
    nameEn: 'Liga Portugal (Primeira Liga)',
    descBn: 'পর্তুগালের শীর্ষ ফুটবল লিগ',
    descEn: "Portugal's Top-Flight Football League",
    defaultTeams: [
      'Sporting CP',
      'Benfica',
      'FC Porto',
      'Braga',
      'Vitória Guimarães',
      'Famalicão',
    ],
    espnLeagueSlug: 'por.1',
  },
  {
    id: 'eredivisie',
    code: 'Eredivisie',
    sport: 'football',
    nameBn: 'এরেডিভিজি',
    nameEn: 'Eredivisie',
    descBn: 'নেদারল্যান্ডসের শীর্ষ ফুটবল লিগ',
    descEn: "Netherlands' Top-Flight Football League",
    defaultTeams: [
      'PSV Eindhoven',
      'Ajax',
      'Feyenoord',
      'AZ Alkmaar',
      'FC Twente',
      'FC Utrecht',
    ],
    espnLeagueSlug: 'ned.1',
  },
  {
    id: 'belgian_pro',
    code: 'Pro League',
    sport: 'football',
    nameBn: 'বেলজিয়ান প্রো লিগ',
    nameEn: 'Belgian Pro League',
    descBn: 'বেলজিয়ামের শীর্ষ ক্লাব প্রতিযোগিতা',
    descEn: "Belgium's Top Club Football Competition",
    defaultTeams: [
      'Club Brugge',
      'Anderlecht',
      'Union Saint-Gilloise',
      'Genk',
      'Antwerp',
      'Gent',
    ],
    espnLeagueSlug: 'bel.1',
  },
  {
    id: 'efl_champ',
    code: 'Championship',
    sport: 'football',
    nameBn: 'ইএফএল চ্যাম্পিয়নশিপ',
    nameEn: 'EFL Championship',
    descBn: 'ইংল্যান্ডের দ্বিতীয় স্তরের প্রতিদ্বন্দ্বিতাপূর্ণ ফুটবল লিগ',
    descEn: "England's Second-Tier Football League",
    defaultTeams: [
      'Leeds United',
      'Burnley',
      'Sheffield United',
      'Sunderland',
      'Middlesbrough',
      'West Bromwich Albion',
      'Norwich City',
      'Coventry City',
    ],
    espnLeagueSlug: 'eng.2',
  },
  {
    id: 'liga_mx',
    code: 'Liga MX',
    sport: 'football',
    nameBn: 'লিগা এমএক্স',
    nameEn: 'Liga MX',
    descBn: 'মেক্সিকোর শীর্ষ ফুটবল লিগ',
    descEn: "Mexico's Top-Flight Football League",
    defaultTeams: [
      'Club América',
      'Cruz Azul',
      'Monterrey',
      'Tigres UANL',
      'Guadalajara',
      'Pumas UNAM',
      'Toluca',
      'Pachuca',
    ],
    espnLeagueSlug: 'mex.1',
  },
  {
    id: 'saudi_pro',
    code: 'Saudi Pro',
    sport: 'football',
    nameBn: 'সৌদি প্রো লিগ',
    nameEn: 'Saudi Pro League',
    descBn: 'সৌদি আরবের শীর্ষ লিগ, যেখানে বিশ্বের বহু তারকা ফুটবলার খেলেন',
    descEn: "Saudi Arabia's Top-Flight Star Football League",
    defaultTeams: [
      'Al Hilal',
      'Al Nassr',
      'Al Ittihad',
      'Al Ahli',
      'Al Qadsiah',
      'Al Shabab',
    ],
    espnLeagueSlug: 'ksa.1',
  },
  {
    id: 'jleague',
    code: 'J1 League',
    sport: 'football',
    nameBn: 'জে লিগ',
    nameEn: 'J1 League (Japan)',
    descBn: 'জাপানের শীর্ষ পেশাদার ফুটবল লিগ',
    descEn: "Japan's Top Professional Football League",
    defaultTeams: [
      'Vissel Kobe',
      'Sanfrecce Hiroshima',
      'Machida Zelvia',
      'Yokohama F. Marinos',
      'Kawasaki Frontale',
      'Urawa Red Diamonds',
      'Gamba Osaka',
      'Kashima Antlers',
    ],
    espnLeagueSlug: 'jpn.1',
  },

  // 7 International Cricket & Football Tournaments / Series
  {
    id: 'ban_intl',
    code: 'BAN Intl',
    sport: 'cricket',
    isInternational: true,
    nameBn: 'বাংলাদেশ আন্তর্জাতিক ক্রিকেট (BAN)',
    nameEn: 'Bangladesh International Cricket',
    descBn: 'বাংলাদেশ দলের টেস্ট, ওয়ানডে ও টি-টোয়েন্টি ম্যাচ',
    descEn: 'Bangladesh Men & Women International Fixtures',
    defaultTeams: [
      'Bangladesh',
      'India',
      'Pakistan',
      'Sri Lanka',
      'Australia',
      'England',
      'New Zealand',
      'South Africa',
      'West Indies',
      'Afghanistan',
    ],
    cricbuzzDirectUrl: 'https://www.cricbuzz.com/cricket-team/bangladesh/6/schedule',
    cricbuzzTeamFilter: 'bangladesh',
  },
  {
    id: 'icc_wc',
    code: 'ICC Events',
    sport: 'cricket',
    isInternational: true,
    nameBn: 'আইসিসি বিশ্বকাপ ও বড় ইভেন্ট',
    nameEn: 'ICC World Cup & Major Events',
    descBn: 'আইসিসি ওডিআই/টি-টোয়েন্টি বিশ্বকাপ ও চ্যাম্পিয়নস ট্রফি',
    descEn: 'ICC World Cup, T20 WC & Qualifiers',
    defaultTeams: [
      'India',
      'Australia',
      'England',
      'South Africa',
      'New Zealand',
      'Pakistan',
      'Bangladesh',
      'Sri Lanka',
      'West Indies',
      'Afghanistan',
    ],
    cricbuzzSlugPattern: /^(?:icc-|mens-t20-world-cup|cricket-world-cup|champions-trophy)[a-z0-9-]*\d{4}(?:-\d{2})?$/i,
    fallbackSeries: { id: '13453', slug: 'icc-cricket-world-cup-qualifier-play-off-2026', seasonLabel: 'ICC Events 2026' },
  },
  {
    id: 'asia_cup',
    code: 'Asia Cup',
    sport: 'cricket',
    isInternational: true,
    nameBn: 'এশিয়া কাপ ক্রিকেট',
    nameEn: 'ACC Asia Cup',
    descBn: 'এশিয়ার শীর্ষ ক্রিকেট দলগুলোর মহাদেশীয় টুর্নামেন্ট',
    descEn: 'Asian Cricket Council Championship',
    defaultTeams: [
      'Bangladesh',
      'India',
      'Pakistan',
      'Sri Lanka',
      'Afghanistan',
      'UAE',
      'Hong Kong',
      'Nepal',
    ],
    cricbuzzSlugPattern: /(?:asia-cup|mens-asia-cup|acc-.*asia-cup)[a-z0-9-]*\d{4}(?:-\d{2})?$/i,
    fallbackSeries: { id: '13658', slug: 'acc-womens-u19-asia-cup-2026', seasonLabel: 'Asia Cup 2026' },
  },
  {
    id: 'intl_cricket',
    code: 'Intl Cricket',
    sport: 'cricket',
    isInternational: true,
    nameBn: 'আন্তর্জাতিক দ্বিপাক্ষিক ক্রিকেট',
    nameEn: 'International Bilateral Cricket',
    descBn: 'বিশ্বজুড়ে চলমান ও আসন্ন টেস্ট, ওয়ানডে ও টি-টোয়েন্টি সিরিজ',
    descEn: 'Global International Tests, ODIs & T20Is',
    defaultTeams: [
      'India',
      'Australia',
      'England',
      'South Africa',
      'New Zealand',
      'Pakistan',
      'Sri Lanka',
      'West Indies',
      'Bangladesh',
      'Afghanistan',
    ],
    cricbuzzDirectUrl: 'https://www.cricbuzz.com/cricket-schedule/upcoming-series/international',
  },
  {
    id: 'fifa_wc',
    code: 'World Cup',
    sport: 'football',
    isInternational: true,
    nameBn: 'ফিফা বিশ্বকাপ (FIFA World Cup)',
    nameEn: 'FIFA World Cup',
    descBn: 'বিশ্ব ফুটবলের সর্বোচ্চ আন্তর্জাতিক আসর',
    descEn: 'FIFA World Cup Global Finals',
    defaultTeams: [
      'Argentina',
      'Brazil',
      'France',
      'Spain',
      'England',
      'Germany',
      'Portugal',
      'Netherlands',
    ],
    espnLeagueSlug: 'fifa.world',
  },
  {
    id: 'intl_football',
    code: 'FIFA / Nations',
    sport: 'football',
    isInternational: true,
    nameBn: 'আন্তর্জাতিক ফ্রেন্ডলি ও নেশনস লিগ',
    nameEn: 'International Friendlies & Nations League',
    descBn: 'ফিফা আন্তর্জাতিক ফ্রেন্ডলি ও উয়েফা নেশনস লিগ ম্যাচ',
    descEn: 'FIFA International Friendlies & UEFA Nations League',
    defaultTeams: [
      'Argentina',
      'Brazil',
      'France',
      'Spain',
      'England',
      'Germany',
      'Portugal',
      'Italy',
    ],
    espnLeagueSlug: 'fifa.friendly',
    espnExtraSlugs: ['uefa.nations'],
  },
  {
    id: 'euro_copa',
    code: 'Euro / Copa',
    sport: 'football',
    isInternational: true,
    nameBn: 'ইউরো, কোপা আমেরিকা ও এশিয়ান কাপ',
    nameEn: 'UEFA Euro, Copa América & Asian Cup',
    descBn: 'মহাদেশীয় আন্তর্জাতিক ফুটবল চ্যাম্পিয়নশিপ',
    descEn: 'Major Continental Football Championships',
    defaultTeams: [
      'Spain',
      'Argentina',
      'France',
      'England',
      'Brazil',
      'Colombia',
      'Japan',
      'South Korea',
    ],
    espnLeagueSlug: 'uefa.euro',
    espnExtraSlugs: ['conmebol.america', 'afc.asian.cup'],
  },
];

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonSafe(url: string, timeoutMs = 6500): Promise<any | null> {
  const res = await fetchWithTimeout(url, timeoutMs);
  if (!res || !res.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchTextSafe(url: string, timeoutMs = 6500): Promise<string> {
  const res = await fetchWithTimeout(url, timeoutMs);
  if (!res || !res.ok) return '';
  try {
    return await res.text();
  } catch {
    return '';
  }
}

function toIsoParts(msOrIso: number | string): { date: string; time: string; iso: string } {
  const d = typeof msOrIso === 'number' ? new Date(msOrIso) : new Date(String(msOrIso));
  if (isNaN(d.getTime())) {
    const now = new Date();
    return {
      date: now.toISOString().slice(0, 10),
      time: '00:00',
      iso: now.toISOString(),
    };
  }
  const iso = d.toISOString();
  return {
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
    iso,
  };
}

function slugifyTeam(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toTitleCaseIfUpper(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  if (trimmed === trimmed.toUpperCase() && /[A-Z]{4,}/.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .replace(/\b[a-z]/g, (c) => c.toUpperCase())
      .replace(/\b(Mi|Csk|Rcb|Kkr|Srh|Dc|Rr|Pbks|Lsg|Gt|Sa)\b/gi, (m) => m.toUpperCase());
  }
  return trimmed;
}

function extractSeriesLinksFromHtml(html: string): Array<{ id: string; slug: string }> {
  if (!html) return [];
  const results: Array<{ id: string; slug: string }> = [];
  const seen = new Set<string>();
  const re = /cricket-series\/(\d+)\/([a-z0-9-]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const id = m[1];
    const slug = m[2];
    if (!seen.has(id)) {
      seen.add(id);
      results.push({ id, slug });
    }
  }
  return results;
}

function extractBalancedJsonAt(str: string, braceStartIdx: number): any | null {
  if (braceStartIdx < 0 || str[braceStartIdx] !== '{') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = braceStartIdx; i < str.length; i++) {
    const ch = str[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(str.slice(braceStartIdx, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function parseCricbuzzSeriesMatches(
  html: string,
  meta: LeagueScheduleMeta,
  expectedSeriesId?: string,
  teamFilter?: string
): {
  seasonLabel: string;
  fixtures: LeagueFixtureItem[];
} {
  if (!html) {
    return { seasonLabel: meta.fallbackSeries?.seasonLabel || meta.code, fixtures: [] };
  }

  // Unescape RSC JSON chunks so balanced JSON extraction works reliably
  const normalized = html.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  const seenMatchIds = new Set<string>();
  const fixtures: LeagueFixtureItem[] = [];
  let detectedSeriesName = meta.fallbackSeries?.seasonLabel || meta.nameEn;
  let capturedSeriesName = false;
  const teamFilterLow = (teamFilter || '').toLowerCase().trim();

  let searchIdx = 0;
  const marker = '"matchInfo":{';
  while (true) {
    const pos = normalized.indexOf(marker, searchIdx);
    if (pos === -1) break;
    searchIdx = pos + marker.length;

    const infoStart = pos + '"matchInfo":'.length;
    const matchInfo = extractBalancedJsonAt(normalized, infoStart);
    if (!matchInfo || !matchInfo.matchId) continue;

    // Cricbuzz embeds global ticker/sidebar matchInfo objects on every page; strictly keep only matches from this series when expectedSeriesId is given
    if (expectedSeriesId && String(matchInfo.seriesId ?? '') !== String(expectedSeriesId)) {
      continue;
    }

    const mid = String(matchInfo.matchId);
    if (seenMatchIds.has(mid)) continue;
    seenMatchIds.add(mid);

    const t1Raw = String(matchInfo.team1?.teamName || matchInfo.team1?.teamSName || '').trim();
    const t2Raw = String(matchInfo.team2?.teamName || matchInfo.team2?.teamSName || '').trim();
    if (!t1Raw || !t2Raw) continue;

    if (teamFilterLow) {
      const matchHay = `${t1Raw} ${t2Raw} ${matchInfo.seriesName || ''}`.toLowerCase();
      if (!matchHay.includes(teamFilterLow)) continue;
    }

    const t1 = toTitleCaseIfUpper(t1Raw);
    const t2 = toTitleCaseIfUpper(t2Raw);
    const t1Short = String(matchInfo.team1?.teamSName || '').trim() || undefined;
    const t2Short = String(matchInfo.team2?.teamSName || '').trim() || undefined;

    if (!capturedSeriesName && matchInfo.seriesName) {
      detectedSeriesName = String(matchInfo.seriesName).trim();
      capturedSeriesName = true;
    }

    const startMs = Number(matchInfo.startDate);
    const { date, time, iso } = toIsoParts(Number.isFinite(startMs) && startMs > 0 ? startMs : Date.now());
    const stateLow = String(matchInfo.state || '').toLowerCase();
    const statusStr = String(matchInfo.status || '').trim();

    let status: 'live' | 'upcoming' | 'finished' = 'upcoming';
    if (stateLow.includes('complete') || stateLow.includes('abandon') || stateLow.includes('no result')) {
      status = 'finished';
    } else if (
      stateLow.includes('in progress') ||
      stateLow.includes('innings break') ||
      stateLow.includes('tea') ||
      stateLow.includes('lunch') ||
      stateLow.includes('stumps') ||
      stateLow.includes('rain') ||
      stateLow.includes('delay') ||
      stateLow.includes('toss')
    ) {
      status = 'live';
    } else if (stateLow.includes('upcoming') || stateLow.includes('preview')) {
      status = 'upcoming';
    } else if (Number.isFinite(startMs) && startMs > 0) {
      if (startMs > Date.now()) status = 'upcoming';
      else if (Date.now() - startMs < 6 * 3600 * 1000) status = 'live';
      else status = 'finished';
    }

    // Look ahead slightly for matchScore sibling block
    let score1: string | undefined;
    let score2: string | undefined;
    const lookSlice = normalized.slice(infoStart, infoStart + 2200);
    const msPos = lookSlice.indexOf('"matchScore":{');
    if (msPos !== -1) {
      const matchScore = extractBalancedJsonAt(lookSlice, msPos + '"matchScore":'.length);
      const formatInngs = (scObj: any): string | undefined => {
        const i1 = scObj?.inngs1;
        if (!i1 || i1.runs === undefined) return undefined;
        const wkt = i1.wickets !== undefined ? `/${i1.wickets}` : '';
        const ov = i1.overs !== undefined ? ` (${i1.overs})` : '';
        return `${i1.runs}${wkt}${ov}`;
      };
      score1 = formatInngs(matchScore?.team1Score);
      score2 = formatInngs(matchScore?.team2Score);
    }

    const ground = String(matchInfo.venueInfo?.ground || '').trim();
    const city = String(matchInfo.venueInfo?.city || '').trim();
    const venue = ground && city ? `${ground}, ${city}` : ground || city || undefined;

    const matchSlug = slugifyTeam(`${t1Short || t1}-vs-${t2Short || t2}-${matchInfo.matchDesc || 'match'}-${detectedSeriesName}`);
    const liveSyncUrl = `https://www.cricbuzz.com/live-cricket-scores/${mid}/${matchSlug}`;

    fixtures.push({
      id: `${meta.id}-cb-${mid}`,
      leagueId: meta.id,
      leagueCode: meta.code,
      leagueNameBn: meta.nameBn,
      leagueNameEn: meta.nameEn,
      sport: 'cricket',
      team1: t1,
      team2: t2,
      team1Short: t1Short,
      team2Short: t2Short,
      date,
      time,
      startTimeIso: iso,
      venue,
      matchDesc: String(matchInfo.matchDesc || '').trim() || undefined,
      status,
      statusText: statusStr || undefined,
      score1,
      score2,
      liveSyncUrl,
    });
  }

  return { seasonLabel: detectedSeriesName, fixtures };
}

function extractYearFromSlug(slug: string): number {
  const m = slug.match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : 0;
}

export async function discoverLatestCricketSeriesByLeague(): Promise<Map<string, { id: string; slug: string; isUpcomingList: boolean }>> {
  const year = new Date().getUTCFullYear();
  const [leagueUpcomingHtml, t20SeriesHtml, domesticSeriesHtml, intlSeriesHtml, archCurHtml, archNextHtml, archPrevHtml] = await Promise.all([
    fetchTextSafe('https://www.cricbuzz.com/cricket-schedule/upcoming-series/league', 5500),
    fetchTextSafe('https://www.cricbuzz.com/cricket-schedule/series/t20', 5500),
    fetchTextSafe('https://www.cricbuzz.com/cricket-schedule/upcoming-series/domestic', 5500),
    fetchTextSafe('https://www.cricbuzz.com/cricket-schedule/upcoming-series/international', 5500),
    fetchTextSafe(`https://www.cricbuzz.com/cricket-scorecard-archives/${year}`, 5500),
    fetchTextSafe(`https://www.cricbuzz.com/cricket-scorecard-archives/${year + 1}`, 5500),
    fetchTextSafe(`https://www.cricbuzz.com/cricket-scorecard-archives/${year - 1}`, 5500),
  ]);

  const activeCandidates = [
    ...extractSeriesLinksFromHtml(leagueUpcomingHtml),
    ...extractSeriesLinksFromHtml(t20SeriesHtml),
    ...extractSeriesLinksFromHtml(domesticSeriesHtml),
    ...extractSeriesLinksFromHtml(intlSeriesHtml),
  ];
  const archiveCandidates = [
    ...extractSeriesLinksFromHtml(archNextHtml),
    ...extractSeriesLinksFromHtml(archCurHtml),
    ...extractSeriesLinksFromHtml(archPrevHtml),
  ];

  const chosen = new Map<string, { id: string; slug: string; isUpcomingList: boolean }>();

  for (const meta of POPULAR_LEAGUES_META) {
    if (meta.sport !== 'cricket' || !meta.cricbuzzSlugPattern) continue;

    const matchingActive = activeCandidates.filter((c) => meta.cricbuzzSlugPattern!.test(c.slug));
    if (matchingActive.length > 0) {
      matchingActive.sort((a, b) => extractYearFromSlug(b.slug) - extractYearFromSlug(a.slug) || Number(b.id) - Number(a.id));
      chosen.set(meta.id, { ...matchingActive[0], isUpcomingList: true });
      continue;
    }

    const matchingArch = archiveCandidates.filter((c) => meta.cricbuzzSlugPattern!.test(c.slug));
    if (matchingArch.length > 0) {
      matchingArch.sort((a, b) => extractYearFromSlug(b.slug) - extractYearFromSlug(a.slug) || Number(b.id) - Number(a.id));
      chosen.set(meta.id, { ...matchingArch[0], isUpcomingList: false });
      continue;
    }

    if (meta.fallbackSeries) {
      chosen.set(meta.id, { id: meta.fallbackSeries.id, slug: meta.fallbackSeries.slug, isUpcomingList: false });
    }
  }

  return chosen;
}

function sortAndTrimLeagueFixtures(fixtures: LeagueFixtureItem[], sport: 'cricket' | 'football'): LeagueFixtureItem[] {
  const deduped = new Map<string, LeagueFixtureItem>();
  for (const f of fixtures) {
    const pairKey = [f.team1.toLowerCase(), f.team2.toLowerCase()].sort().join('|');
    const key = `${pairKey}|${f.date}`;
    const existing = deduped.get(key);
    if (
      !existing ||
      (f.status === 'live' && existing.status !== 'live') ||
      (f.status === existing.status && f.id.includes('-cb-') && !existing.id.includes('-cb-'))
    ) {
      deduped.set(key, f);
    }
  }

  const all = Array.from(deduped.values());
  const live = all
    .filter((f) => f.status === 'live')
    .sort((a, b) => new Date(a.startTimeIso).getTime() - new Date(b.startTimeIso).getTime());
  const upcoming = all
    .filter((f) => f.status === 'upcoming')
    .sort((a, b) => new Date(a.startTimeIso).getTime() - new Date(b.startTimeIso).getTime());
  const finished = all
    .filter((f) => f.status === 'finished')
    .sort((a, b) => new Date(b.startTimeIso).getTime() - new Date(a.startTimeIso).getTime());

  const maxUpcoming = sport === 'cricket' ? 45 : 30;
  const maxFinished = upcoming.length === 0 && live.length === 0 ? 15 : 6;
  return [...live, ...upcoming.slice(0, maxUpcoming), ...finished.slice(0, maxFinished)];
}

async function fetchCricketLeagueSchedule(
  meta: LeagueScheduleMeta,
  discovered: { id: string; slug: string } | undefined,
  scorepanelEventsMap: Map<string, LeagueFixtureItem[]>
): Promise<LeagueScheduleGroup> {
  const series = discovered || meta.fallbackSeries;
  let seasonLabel = meta.fallbackSeries?.seasonLabel || meta.nameEn;
  let fixtures: LeagueFixtureItem[] = [];

  if (meta.cricbuzzDirectUrl) {
    const html = await fetchTextSafe(meta.cricbuzzDirectUrl, 6500);
    const parsed = parseCricbuzzSeriesMatches(html, meta, undefined, meta.cricbuzzTeamFilter);
    seasonLabel = meta.isInternational ? meta.nameEn : (parsed.seasonLabel || seasonLabel);
    fixtures = parsed.fixtures;
    if (meta.id === 'ban_intl') {
      const resultsHtml = await fetchTextSafe('https://www.cricbuzz.com/cricket-team/bangladesh/6/results', 6000);
      const parsedRes = parseCricbuzzSeriesMatches(resultsHtml, meta, undefined, 'bangladesh');
      fixtures = [...fixtures, ...parsedRes.fixtures];
    }
  } else if (series) {
    const html = await fetchTextSafe(`https://www.cricbuzz.com/cricket-series/${series.id}/${series.slug}/matches`, 6500);
    const parsed = parseCricbuzzSeriesMatches(html, meta, series.id, meta.cricbuzzTeamFilter);
    seasonLabel = parsed.seasonLabel || seasonLabel;
    fixtures = parsed.fixtures;
  }

  // Merge any live/upcoming matches from ESPN scorepanel for this league
  const espnExtras = scorepanelEventsMap.get(meta.id) || [];
  if (espnExtras.length > 0) {
    fixtures = [...espnExtras, ...fixtures];
  }

  const sorted = sortAndTrimLeagueFixtures(fixtures, 'cricket');
  const teamSet = new Set<string>(meta.defaultTeams);
  for (const f of sorted) {
    if (f.team1) teamSet.add(f.team1);
    if (f.team2) teamSet.add(f.team2);
  }

  return {
    id: meta.id,
    code: meta.code,
    sport: 'cricket',
    isInternational: meta.isInternational,
    nameBn: meta.nameBn,
    nameEn: meta.nameEn,
    descBn: meta.descBn,
    descEn: meta.descEn,
    seasonLabel,
    teams: Array.from(teamSet),
    fixtures: sorted,
    liveCount: sorted.filter((f) => f.status === 'live').length,
    upcomingCount: sorted.filter((f) => f.status === 'upcoming').length,
    finishedCount: sorted.filter((f) => f.status === 'finished').length,
    lastUpdated: Date.now(),
  };
}

function parseEspnSoccerEvents(data: any, meta: LeagueScheduleMeta): LeagueFixtureItem[] {
  const events = Array.isArray(data?.events) ? data.events : [];
  const items: LeagueFixtureItem[] = [];

  for (const ev of events) {
    const comp = ev?.competitions?.[0];
    const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
    if (competitors.length < 2) continue;

    const home = competitors.find((c: any) => c?.homeAway === 'home') || competitors[0];
    const away = competitors.find((c: any) => c?.homeAway === 'away') || competitors[1];

    const t1 = String(home?.team?.shortDisplayName || home?.team?.displayName || '').trim();
    const t2 = String(away?.team?.shortDisplayName || away?.team?.displayName || '').trim();
    if (!t1 || !t2) continue;

    const stateRaw = String(ev?.status?.type?.state || comp?.status?.type?.state || 'pre').toLowerCase();
    let status: 'live' | 'upcoming' | 'finished' = 'upcoming';
    if (stateRaw === 'in') status = 'live';
    else if (stateRaw === 'post') status = 'finished';

    const { date, time, iso } = toIsoParts(ev?.date || Date.now());
    const statusText = String(
      ev?.status?.type?.shortDetail || ev?.status?.type?.detail || ev?.status?.type?.description || ''
    ).trim();

    const venueName = String(comp?.venue?.fullName || '').trim();
    const venueCity = String(comp?.venue?.address?.city || '').trim();
    const venue = venueName && venueCity ? `${venueName}, ${venueCity}` : venueName || venueCity || undefined;

    items.push({
      id: `${meta.id}-espn-${ev.id}`,
      leagueId: meta.id,
      leagueCode: meta.code,
      leagueNameBn: meta.nameBn,
      leagueNameEn: meta.nameEn,
      sport: 'football',
      team1: t1,
      team2: t2,
      team1Short: String(home?.team?.abbreviation || '').trim() || undefined,
      team2Short: String(away?.team?.abbreviation || '').trim() || undefined,
      team1Logo: String(home?.team?.logo || '').trim() || undefined,
      team2Logo: String(away?.team?.logo || '').trim() || undefined,
      date,
      time,
      startTimeIso: iso,
      venue,
      matchDesc: String(ev?.season?.slug || '').replace(/-/g, ' ').trim() || undefined,
      status,
      statusText: statusText || undefined,
      score1: status !== 'upcoming' && home?.score !== undefined ? String(home.score) : undefined,
      score2: status !== 'upcoming' && away?.score !== undefined ? String(away.score) : undefined,
      liveSyncUrl: `https://www.espn.com/soccer/match/_/gameId/${ev.id}`,
    });
  }

  return items;
}

function getUpcomingTueWedDates(startIso: string, maxDaysCount = 18): string[] {
  const results: string[] = [];
  const start = new Date(startIso);
  const base = isNaN(start.getTime()) ? new Date() : start;
  const cursor = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));

  for (let i = 0; i < 85 && results.length < maxDaysCount; i++) {
    const dow = cursor.getUTCDay(); // 2 = Tue, 3 = Wed
    if (dow === 2 || dow === 3) {
      results.push(cursor.toISOString().slice(0, 10).replace(/-/g, ''));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return results;
}

function parseFlashscoreLeagueFixtures(html: string, meta: LeagueScheduleMeta): LeagueFixtureItem[] {
  if (!html) return [];
  const chunks = html.split('~AA÷').slice(1);
  const items: LeagueFixtureItem[] = [];

  for (const chunk of chunks) {
    const endIdx = chunk.indexOf('~');
    const rec = endIdx !== -1 ? chunk.slice(0, endIdx) : chunk;
    const parts = rec.split('¬');
    const matchId = (parts[0] || '').trim();
    if (!matchId) continue;

    const fields: Record<string, string> = {};
    for (let i = 1; i < parts.length; i++) {
      const sep = parts[i].indexOf('÷');
      if (sep !== -1) {
        fields[parts[i].slice(0, sep)] = parts[i].slice(sep + 1);
      }
    }

    const t1 = String(fields.AE || fields.FH || '').trim();
    const t2 = String(fields.AF || fields.FK || '').trim();
    const startSec = Number(fields.AD);
    if (!t1 || !t2 || !Number.isFinite(startSec) || startSec <= 0) continue;

    const { date, time, iso } = toIsoParts(startSec * 1000);
    const ab = String(fields.AB || '1');
    let status: 'live' | 'upcoming' | 'finished' = 'upcoming';
    if (ab === '2') status = 'live';
    else if (ab === '3') status = 'finished';

    const oa = String(fields.OA || '').trim();
    const ob = String(fields.OB || '').trim();
    const logo1 = oa ? `https://static.flashscore.com/res/image/data/${oa}` : undefined;
    const logo2 = ob ? `https://static.flashscore.com/res/image/data/${ob}` : undefined;

    items.push({
      id: `${meta.id}-fs-${matchId}`,
      leagueId: meta.id,
      leagueCode: meta.code,
      leagueNameBn: meta.nameBn,
      leagueNameEn: meta.nameEn,
      sport: 'football',
      team1: t1,
      team2: t2,
      team1Short: String(fields.WM || '').trim() || undefined,
      team2Short: String(fields.WN || '').trim() || undefined,
      team1Logo: logo1,
      team2Logo: logo2,
      date,
      time,
      startTimeIso: iso,
      matchDesc: String(fields.ER || '').trim() || undefined,
      status,
      statusText: status === 'live' ? 'LIVE' : status === 'finished' ? 'FT' : undefined,
      score1: status !== 'upcoming' && fields.AG !== undefined ? String(fields.AG) : undefined,
      score2: status !== 'upcoming' && fields.AH !== undefined ? String(fields.AH) : undefined,
      liveSyncUrl: `https://www.flashscore.com/match/${matchId}/#/match-summary`,
    });
  }

  return items;
}

async function fetchFootballLeagueSchedule(meta: LeagueScheduleMeta): Promise<LeagueScheduleGroup> {
  if (meta.flashscoreUrl) {
    const html = await fetchTextSafe(meta.flashscoreUrl, 6500);
    const fixtures = parseFlashscoreLeagueFixtures(html, meta);
    const sorted = sortAndTrimLeagueFixtures(fixtures, 'football');
    const teamSet = new Set<string>(meta.defaultTeams);
    for (const f of sorted) {
      if (f.team1) teamSet.add(f.team1);
      if (f.team2) teamSet.add(f.team2);
    }

    return {
      id: meta.id,
      code: meta.code,
      sport: 'football',
      nameBn: meta.nameBn,
      nameEn: meta.nameEn,
      descBn: meta.descBn,
      descEn: meta.descEn,
      seasonLabel: `${meta.code} 2026-27`,
      teams: Array.from(teamSet),
      fixtures: sorted,
      liveCount: sorted.filter((f) => f.status === 'live').length,
      upcomingCount: sorted.filter((f) => f.status === 'upcoming').length,
      finishedCount: sorted.filter((f) => f.status === 'finished').length,
      lastUpdated: Date.now(),
    };
  }

  const slugsToQuery = [meta.espnLeagueSlug || 'eng.1', ...(meta.espnExtraSlugs || [])];
  const basePayloads = await Promise.all(
    slugsToQuery.map((sl) =>
      fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/soccer/${sl}/scoreboard`, 6000)
    )
  );

  let fixtures: LeagueFixtureItem[] = [];
  let seasonDisplay = '';
  const todayStr = new Date().toISOString().slice(0, 10);
  const extraRequests: Array<{ slug: string; yyyymmdd: string }> = [];

  basePayloads.forEach((baseData, idx) => {
    if (!baseData) return;
    const sl = slugsToQuery[idx];
    fixtures.push(...parseEspnSoccerEvents(baseData, meta));
    if (!seasonDisplay) {
      seasonDisplay = String(baseData?.leagues?.[0]?.season?.displayName || '').trim();
    }

    const cal = baseData?.leagues?.[0]?.calendar;
    if (Array.isArray(cal) && cal.length > 0) {
      if (typeof cal[0] === 'string') {
        const upcomingDates = (cal as string[])
          .map((d) => String(d).slice(0, 10))
          .filter((d) => d >= todayStr)
          .slice(0, 4);
        for (const d of upcomingDates) {
          extraRequests.push({ slug: sl, yyyymmdd: d.replace(/-/g, '') });
        }
      } else if (Array.isArray(cal[0]?.entries)) {
        const entries = cal[0].entries as Array<{ startDate?: string; endDate?: string }>;
        const activeEntry = entries.find((e) => (e.endDate || '').slice(0, 10) >= todayStr) || entries[0];
        const probeStart =
          activeEntry?.startDate && activeEntry.startDate.slice(0, 10) > todayStr
            ? activeEntry.startDate
            : new Date().toISOString();
        const tueWedCount = sl === 'uefa.champions' ? 18 : 6;
        for (const d of getUpcomingTueWedDates(probeStart, tueWedCount)) {
          extraRequests.push({ slug: sl, yyyymmdd: d });
        }
      }
    }
  });

  const seasonLabel = seasonDisplay ? `${meta.code} ${seasonDisplay}` : meta.nameEn;

  if (extraRequests.length > 0) {
    const extraPayloads = await Promise.all(
      extraRequests.slice(0, 18).map(({ slug: sl, yyyymmdd }) =>
        fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/soccer/${sl}/scoreboard?dates=${yyyymmdd}`, 5000)
      )
    );
    for (const payload of extraPayloads) {
      if (payload) {
        fixtures.push(...parseEspnSoccerEvents(payload, meta));
      }
    }
  }

  const sorted = sortAndTrimLeagueFixtures(fixtures, 'football');
  const teamSet = new Set<string>(meta.defaultTeams);
  for (const f of sorted) {
    if (f.team1) teamSet.add(f.team1);
    if (f.team2) teamSet.add(f.team2);
  }

  return {
    id: meta.id,
    code: meta.code,
    sport: 'football',
    isInternational: meta.isInternational,
    nameBn: meta.nameBn,
    nameEn: meta.nameEn,
    descBn: meta.descBn,
    descEn: meta.descEn,
    seasonLabel,
    teams: Array.from(teamSet),
    fixtures: sorted,
    liveCount: sorted.filter((f) => f.status === 'live').length,
    upcomingCount: sorted.filter((f) => f.status === 'upcoming').length,
    finishedCount: sorted.filter((f) => f.status === 'finished').length,
    lastUpdated: Date.now(),
  };
}

export async function fetchCustomLeagueSchedule(input: {
  id: string;
  name: string;
  code?: string;
  sport: 'cricket' | 'football';
  sourceUrlOrSlug: string;
}): Promise<LeagueScheduleGroup> {
  const cleanSrc = (input.sourceUrlOrSlug || '').trim();
  const code = (input.code || input.name).trim().slice(0, 16) || 'CUSTOM';
  const meta: LeagueScheduleMeta = {
    id: input.id,
    code,
    sport: input.sport,
    nameBn: input.name,
    nameEn: input.name,
    descBn: 'কাস্টম যুক্ত লিগ',
    descEn: 'User Added Custom League',
    defaultTeams: [],
  };

  if (input.sport === 'cricket') {
    const cbMatch = cleanSrc.match(/cricket-series\/(\d+)\/([a-z0-9-]+)/i);
    if (cbMatch) {
      const discovered = { id: cbMatch[1], slug: cbMatch[2] };
      const group = await fetchCricketLeagueSchedule(meta, discovered, new Map());
      return { ...group, isCustom: true, sourceUrl: cleanSrc };
    }
    if (/^https?:\/\//i.test(cleanSrc)) {
      meta.cricbuzzDirectUrl = cleanSrc;
      const group = await fetchCricketLeagueSchedule(meta, undefined, new Map());
      return { ...group, isCustom: true, sourceUrl: cleanSrc };
    }
  } else {
    if (/flashscore\.com/i.test(cleanSrc)) {
      meta.flashscoreUrl = cleanSrc.includes('/fixtures') ? cleanSrc : `${cleanSrc.replace(/\/+$/, '')}/fixtures/`;
      const group = await fetchFootballLeagueSchedule(meta);
      return { ...group, isCustom: true, sourceUrl: cleanSrc };
    }
    const espnMatch = cleanSrc.match(/espn\.com\/soccer\/(?:scoreboard\/_\/)?league\/([a-z0-9.]+)/i);
    if (espnMatch) {
      meta.espnLeagueSlug = espnMatch[1].toLowerCase();
      const group = await fetchFootballLeagueSchedule(meta);
      return { ...group, isCustom: true, sourceUrl: cleanSrc };
    }
    if (/^[a-z]{2,6}\.\d+$|^uefa\.[a-z]+$|^fifa\.[a-z]+$|^conmebol\.[a-z]+$/i.test(cleanSrc)) {
      meta.espnLeagueSlug = cleanSrc.toLowerCase();
      const group = await fetchFootballLeagueSchedule(meta);
      return { ...group, isCustom: true, sourceUrl: cleanSrc };
    }
  }

  return {
    id: meta.id,
    code: meta.code,
    sport: meta.sport,
    isCustom: true,
    sourceUrl: cleanSrc,
    nameBn: meta.nameBn,
    nameEn: meta.nameEn,
    descBn: meta.descBn,
    descEn: meta.descEn,
    seasonLabel: meta.nameEn,
    teams: [],
    fixtures: [],
    liveCount: 0,
    upcomingCount: 0,
    finishedCount: 0,
    lastUpdated: Date.now(),
  };
}

export async function fetchAllPopularLeagueSchedules(params?: {
  sport?: 'cricket' | 'football' | 'all' | string;
  leagueId?: string;
}): Promise<LeagueSchedulesResponse> {
  const sportFilter = String(params?.sport || 'all').toLowerCase();
  const leagueFilter = String(params?.leagueId || '').toLowerCase().trim();

  const targetMetas = POPULAR_LEAGUES_META.filter((m) => {
    if (leagueFilter && m.id !== leagueFilter && m.code.toLowerCase() !== leagueFilter) return false;
    if (sportFilter === 'cricket' && m.sport !== 'cricket') return false;
    if (sportFilter === 'football' && m.sport !== 'football') return false;
    return true;
  });

  try {
    const needsCricket = targetMetas.some((m) => m.sport === 'cricket');
    const [discoveredCricket, espnScorepanel] = await Promise.all([
      needsCricket ? discoverLatestCricketSeriesByLeague() : Promise.resolve(new Map()),
      needsCricket
        ? fetchJsonSafe('https://site.api.espn.com/apis/site/v2/sports/cricket/scorepanel', 5000)
        : Promise.resolve(null),
    ]);

    const scorepanelMap = new Map<string, LeagueFixtureItem[]>();
    if (Array.isArray(espnScorepanel?.scores)) {
      for (const group of espnScorepanel.scores) {
        const lgId = String(group?.leagues?.[0]?.id || '');
        const matchedMeta = POPULAR_LEAGUES_META.find((m) => m.sport === 'cricket' && m.espnCricketId === lgId);
        if (!matchedMeta) continue;
        const list: LeagueFixtureItem[] = [];
        for (const ev of group.events || []) {
          const comp = ev?.competitions?.[0];
          const competitors = comp?.competitors || [];
          if (competitors.length < 2) continue;
          const t1 = String(competitors[0]?.team?.displayName || competitors[0]?.team?.shortDisplayName || '').trim();
          const t2 = String(competitors[1]?.team?.displayName || competitors[1]?.team?.shortDisplayName || '').trim();
          if (!t1 || !t2) continue;
          const st = String(ev?.status?.type?.state || 'pre').toLowerCase();
          const status: 'live' | 'upcoming' | 'finished' = st === 'in' ? 'live' : st === 'post' ? 'finished' : 'upcoming';
          const { date, time, iso } = toIsoParts(ev?.date || Date.now());
          list.push({
            id: `${matchedMeta.id}-espn-${ev.id}`,
            leagueId: matchedMeta.id,
            leagueCode: matchedMeta.code,
            leagueNameBn: matchedMeta.nameBn,
            leagueNameEn: matchedMeta.nameEn,
            sport: 'cricket',
            team1: t1,
            team2: t2,
            team1Short: competitors[0]?.team?.abbreviation || undefined,
            team2Short: competitors[1]?.team?.abbreviation || undefined,
            date,
            time,
            startTimeIso: iso,
            status,
            statusText: ev?.status?.type?.shortDetail || ev?.status?.type?.description || undefined,
            score1: competitors[0]?.score || undefined,
            score2: competitors[1]?.score || undefined,
            liveSyncUrl: `https://www.espncricinfo.com/ci/engine/match/${ev.id}.html`,
          });
        }
        if (list.length > 0) scorepanelMap.set(matchedMeta.id, list);
      }
    }

    const leagues = await Promise.all(
      targetMetas.map((meta) =>
        meta.sport === 'cricket'
          ? fetchCricketLeagueSchedule(meta, discoveredCricket.get(meta.id), scorepanelMap)
          : fetchFootballLeagueSchedule(meta)
      )
    );

    return {
      success: true,
      leagues,
      fetchedAt: Date.now(),
    };
  } catch (err: any) {
    return {
      success: false,
      leagues: [],
      fetchedAt: Date.now(),
      error: err?.message || 'Failed to load league schedules',
    };
  }
}
