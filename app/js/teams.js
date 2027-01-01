/* My teams: the sports teams you follow, gathered into one group near the top of the guide.
   The group has each team's own channel (providers' "NFL TEAMS", "NHL TEAMS" groups: "NHL | DETROIT RED
   WINGS") and every channel with one of its games on now or starting soon: event channels ("USA NHL 02:
   WPG VS CAR @ 1:00 pm", "NBA 1 | Oct 29 7:55 PM | Atlanta Hawks Cleveland Cavaliers") and guide
   programmes ("Detroit Lions at Minnesota Vikings").  Games on now come first, then the next ones, then
   the team channels.  Followed teams live in the settings, so they stay when you switch playlists.
   Optionally their games get reminders, through the watchlist (app/js/watch.js). */
var Teams = (function () {
  'use strict';

  var LEAGUES = [['nfl', 'NFL'], ['nba', 'NBA'], ['nhl', 'NHL'], ['mlb', 'MLB'], ['wnba', 'WNBA'], ['mls', 'MLS'], ['ncaaf', 'College Football'], ['ncaab', 'College Basketball'], ['cricket', 'Cricket'], ['f1', 'Formula 1'], ['soccer', 'Soccer'], ['nations', 'National teams']];
  // [abbreviation, full name, nicknames (comma separated, the first is how it's shown short), other full names]
  var DATA = {
    nfl: [['ARI', 'Arizona Cardinals', 'Cardinals'], ['ATL', 'Atlanta Falcons', 'Falcons'], ['BAL', 'Baltimore Ravens', 'Ravens'], ['BUF', 'Buffalo Bills', 'Bills'],
      ['CAR', 'Carolina Panthers', 'Panthers'], ['CHI', 'Chicago Bears', 'Bears'], ['CIN', 'Cincinnati Bengals', 'Bengals'], ['CLE', 'Cleveland Browns', 'Browns'],
      ['DAL', 'Dallas Cowboys', 'Cowboys'], ['DEN', 'Denver Broncos', 'Broncos'], ['DET', 'Detroit Lions', 'Lions'], ['GB', 'Green Bay Packers', 'Packers'],
      ['HOU', 'Houston Texans', 'Texans'], ['IND', 'Indianapolis Colts', 'Colts'], ['JAX', 'Jacksonville Jaguars', 'Jaguars'], ['KC', 'Kansas City Chiefs', 'Chiefs'],
      ['LV', 'Las Vegas Raiders', 'Raiders'], ['LAC', 'Los Angeles Chargers', 'Chargers'], ['LAR', 'Los Angeles Rams', 'Rams'], ['MIA', 'Miami Dolphins', 'Dolphins'],
      ['MIN', 'Minnesota Vikings', 'Vikings'], ['NE', 'New England Patriots', 'Patriots'], ['NO', 'New Orleans Saints', 'Saints'], ['NYG', 'New York Giants', 'Giants'],
      ['NYJ', 'New York Jets', 'Jets'], ['PHI', 'Philadelphia Eagles', 'Eagles'], ['PIT', 'Pittsburgh Steelers', 'Steelers'], ['SF', 'San Francisco 49ers', '49ers,Niners'],
      ['SEA', 'Seattle Seahawks', 'Seahawks'], ['TB', 'Tampa Bay Buccaneers', 'Buccaneers,Bucs'], ['TEN', 'Tennessee Titans', 'Titans'], ['WAS', 'Washington Commanders', 'Commanders', 'Washington Football Team']],
    nba: [['ATL', 'Atlanta Hawks', 'Hawks'], ['BOS', 'Boston Celtics', 'Celtics'], ['BKN', 'Brooklyn Nets', 'Nets'], ['CHA', 'Charlotte Hornets', 'Hornets'],
      ['CHI', 'Chicago Bulls', 'Bulls'], ['CLE', 'Cleveland Cavaliers', 'Cavaliers,Cavs'], ['DAL', 'Dallas Mavericks', 'Mavericks,Mavs'], ['DEN', 'Denver Nuggets', 'Nuggets'],
      ['DET', 'Detroit Pistons', 'Pistons'], ['GSW', 'Golden State Warriors', 'Warriors'], ['HOU', 'Houston Rockets', 'Rockets'], ['IND', 'Indiana Pacers', 'Pacers'],
      ['LAC', 'Los Angeles Clippers', 'Clippers', 'LA Clippers'], ['LAL', 'Los Angeles Lakers', 'Lakers', 'LA Lakers'], ['MEM', 'Memphis Grizzlies', 'Grizzlies'], ['MIA', 'Miami Heat', 'Heat'],
      ['MIL', 'Milwaukee Bucks', 'Bucks'], ['MIN', 'Minnesota Timberwolves', 'Timberwolves,Wolves'], ['NOP', 'New Orleans Pelicans', 'Pelicans'], ['NYK', 'New York Knicks', 'Knicks'],
      ['OKC', 'Oklahoma City Thunder', 'Thunder'], ['ORL', 'Orlando Magic', 'Magic'], ['PHI', 'Philadelphia 76ers', '76ers,Sixers'], ['PHX', 'Phoenix Suns', 'Suns'],
      ['POR', 'Portland Trail Blazers', 'Trail Blazers,Blazers'], ['SAC', 'Sacramento Kings', 'Kings'], ['SAS', 'San Antonio Spurs', 'Spurs'], ['TOR', 'Toronto Raptors', 'Raptors'],
      ['UTA', 'Utah Jazz', 'Jazz'], ['WAS', 'Washington Wizards', 'Wizards']],
    nhl: [['ANA', 'Anaheim Ducks', 'Ducks'], ['BOS', 'Boston Bruins', 'Bruins'], ['BUF', 'Buffalo Sabres', 'Sabres'], ['CGY', 'Calgary Flames', 'Flames'],
      ['CAR', 'Carolina Hurricanes', 'Hurricanes,Canes'], ['CHI', 'Chicago Blackhawks', 'Blackhawks'], ['COL', 'Colorado Avalanche', 'Avalanche,Avs'], ['CBJ', 'Columbus Blue Jackets', 'Blue Jackets'],
      ['DAL', 'Dallas Stars', 'Stars'], ['DET', 'Detroit Red Wings', 'Red Wings'], ['EDM', 'Edmonton Oilers', 'Oilers'], ['FLA', 'Florida Panthers', 'Panthers'],
      ['LAK', 'Los Angeles Kings', 'Kings', 'LA Kings'], ['MIN', 'Minnesota Wild', 'Wild'], ['MTL', 'Montreal Canadiens', 'Canadiens,Habs'], ['NSH', 'Nashville Predators', 'Predators,Preds'],
      ['NJD', 'New Jersey Devils', 'Devils'], ['NYI', 'New York Islanders', 'Islanders'], ['NYR', 'New York Rangers', 'Rangers'], ['OTT', 'Ottawa Senators', 'Senators,Sens'],
      ['PHI', 'Philadelphia Flyers', 'Flyers'], ['PIT', 'Pittsburgh Penguins', 'Penguins,Pens'], ['SJS', 'San Jose Sharks', 'Sharks'], ['SEA', 'Seattle Kraken', 'Kraken'],
      ['STL', 'St Louis Blues', 'Blues', 'Saint Louis Blues'], ['TBL', 'Tampa Bay Lightning', 'Lightning,Bolts'], ['TOR', 'Toronto Maple Leafs', 'Maple Leafs,Leafs'], ['UTA', 'Utah Mammoth', 'Mammoth', 'Utah Hockey Club'],
      ['VAN', 'Vancouver Canucks', 'Canucks'], ['VGK', 'Vegas Golden Knights', 'Golden Knights'], ['WSH', 'Washington Capitals', 'Capitals,Caps'], ['WPG', 'Winnipeg Jets', 'Jets']],
    mlb: [['ARI', 'Arizona Diamondbacks', 'Diamondbacks,D-backs'], ['ATL', 'Atlanta Braves', 'Braves'], ['BAL', 'Baltimore Orioles', 'Orioles'], ['BOS', 'Boston Red Sox', 'Red Sox'],
      ['CHC', 'Chicago Cubs', 'Cubs'], ['CWS', 'Chicago White Sox', 'White Sox'], ['CIN', 'Cincinnati Reds', 'Reds'], ['CLE', 'Cleveland Guardians', 'Guardians'],
      ['COL', 'Colorado Rockies', 'Rockies'], ['DET', 'Detroit Tigers', 'Tigers'], ['HOU', 'Houston Astros', 'Astros'], ['KC', 'Kansas City Royals', 'Royals'],
      ['LAA', 'Los Angeles Angels', 'Angels'], ['LAD', 'Los Angeles Dodgers', 'Dodgers', 'LA Dodgers'], ['MIA', 'Miami Marlins', 'Marlins'], ['MIL', 'Milwaukee Brewers', 'Brewers'],
      ['MIN', 'Minnesota Twins', 'Twins'], ['NYM', 'New York Mets', 'Mets'], ['NYY', 'New York Yankees', 'Yankees'], ['ATH', 'Athletics', 'Athletics', 'Oakland Athletics,Sacramento Athletics,Las Vegas Athletics'],
      ['PHI', 'Philadelphia Phillies', 'Phillies'], ['PIT', 'Pittsburgh Pirates', 'Pirates'], ['SD', 'San Diego Padres', 'Padres'], ['SF', 'San Francisco Giants', 'Giants'],
      ['SEA', 'Seattle Mariners', 'Mariners'], ['STL', 'St Louis Cardinals', 'Cardinals', 'Saint Louis Cardinals'], ['TB', 'Tampa Bay Rays', 'Rays'], ['TEX', 'Texas Rangers', 'Rangers'],
      ['TOR', 'Toronto Blue Jays', 'Blue Jays'], ['WSH', 'Washington Nationals', 'Nationals,Nats']],
    wnba: [['ATL', 'Atlanta Dream', 'Dream'], ['CHI', 'Chicago Sky', 'Sky'], ['CON', 'Connecticut Sun', 'Sun'], ['DAL', 'Dallas Wings', 'Wings'],
      ['GSV', 'Golden State Valkyries', 'Valkyries'], ['IND', 'Indiana Fever', 'Fever'], ['LVA', 'Las Vegas Aces', 'Aces'], ['LAS', 'Los Angeles Sparks', 'Sparks', 'LA Sparks'],
      ['MIN', 'Minnesota Lynx', 'Lynx'], ['NYL', 'New York Liberty', 'Liberty'], ['PHX', 'Phoenix Mercury', 'Mercury'], ['POR', 'Portland Fire', 'Fire'],
      ['SEA', 'Seattle Storm', 'Storm'], ['TOR', 'Toronto Tempo', 'Tempo'], ['WAS', 'Washington Mystics', 'Mystics']],
    mls: [['ATL', 'Atlanta United', 'Atlanta United', 'Atlanta United FC'], ['ATX', 'Austin FC', 'Austin FC'], ['CLT', 'Charlotte FC', 'Charlotte FC'], ['CHI', 'Chicago Fire', 'Chicago Fire', 'Chicago Fire FC'],
      ['CIN', 'FC Cincinnati', 'FC Cincinnati'], ['COL', 'Colorado Rapids', 'Rapids'], ['CLB', 'Columbus Crew', 'Crew'], ['DC', 'DC United', 'DC United', 'D C United'],
      ['DAL', 'FC Dallas', 'FC Dallas'], ['HOU', 'Houston Dynamo', 'Dynamo', 'Houston Dynamo FC'], ['MIA', 'Inter Miami', 'Inter Miami', 'Inter Miami CF'], ['LA', 'LA Galaxy', 'Galaxy', 'Los Angeles Galaxy'],
      ['LAFC', 'Los Angeles FC', 'LAFC', 'Los Angeles Football Club'], ['MIN', 'Minnesota United', 'Minnesota United', 'Minnesota United FC'], ['MTL', 'CF Montreal', 'CF Montreal', 'Club de Foot Montreal'], ['NSH', 'Nashville SC', 'Nashville SC'],
      ['NE', 'New England Revolution', 'Revolution,Revs'], ['NYC', 'New York City FC', 'NYCFC'], ['RBNY', 'New York Red Bulls', 'Red Bulls', 'Red Bull New York'], ['ORL', 'Orlando City', 'Orlando City', 'Orlando City SC'],
      ['PHI', 'Philadelphia Union', 'Union'], ['POR', 'Portland Timbers', 'Timbers'], ['RSL', 'Real Salt Lake', 'Real Salt Lake'], ['SD', 'San Diego FC', 'San Diego FC'],
      ['SJ', 'San Jose Earthquakes', 'Earthquakes'], ['SEA', 'Seattle Sounders', 'Sounders', 'Seattle Sounders FC'], ['SKC', 'Sporting Kansas City', 'Sporting KC'], ['STL', 'St Louis City SC', 'St Louis City', 'Saint Louis City SC'],
      ['TOR', 'Toronto FC', 'Toronto FC'], ['VAN', 'Vancouver Whitecaps', 'Whitecaps', 'Vancouver Whitecaps FC']]
  };
  /* Cricket (discussion #184): the national sides, men's and women's (a women's side is its own team), and the
     big T20 leagues' franchises (IPL, Big Bash, PSL, The Hundred, SA20, ILT20, CPL).  Their matches come from
     ESPN (sports.js cricket) and, like other teams, from the guide, where a match needs a cricket word ("Test",
     "ODI", "T20", "cricket") so "Australia v England" in rugby isn't one. */
  var NATIONS = [['IND', 'India'], ['AUS', 'Australia'], ['ENG', 'England'], ['PAK', 'Pakistan'], ['SA', 'South Africa', 'Proteas'], ['NZ', 'New Zealand', 'Black Caps,Blackcaps'],
    ['SL', 'Sri Lanka'], ['BAN', 'Bangladesh'], ['WI', 'West Indies', 'Windies'], ['AFG', 'Afghanistan'], ['ZIM', 'Zimbabwe'], ['IRE', 'Ireland'],
    ['SCO', 'Scotland'], ['NED', 'Netherlands'], ['NEP', 'Nepal'], ['UAE', 'United Arab Emirates', 'UAE'], ['USA', 'United States of America', 'USA'], ['OMA', 'Oman'], ['NAM', 'Namibia'], ['CAN', 'Canada']];
  var FRANCHISES = [['CSK', 'Chennai Super Kings'], ['MI', 'Mumbai Indians'], ['RCB', 'Royal Challengers Bengaluru', 'Royal Challengers Bangalore'], ['KKR', 'Kolkata Knight Riders'],
    ['DC', 'Delhi Capitals'], ['PBKS', 'Punjab Kings'], ['RR', 'Rajasthan Royals'], ['SRH', 'Sunrisers Hyderabad'], ['GT', 'Gujarat Titans'], ['LSG', 'Lucknow Super Giants'],
    ['STR', 'Adelaide Strikers'], ['HEA', 'Brisbane Heat'], ['HUR', 'Hobart Hurricanes'], ['REN', 'Melbourne Renegades'], ['STA', 'Melbourne Stars'], ['SCO6', 'Perth Scorchers'], ['SIX', 'Sydney Sixers'], ['THU', 'Sydney Thunder'],
    ['ISU', 'Islamabad United'], ['KRK', 'Karachi Kings'], ['LQ', 'Lahore Qalandars'], ['MS', 'Multan Sultans'], ['PZ', 'Peshawar Zalmi'], ['QG', 'Quetta Gladiators'],
    ['BPH', 'Birmingham Phoenix'], ['LNS', 'London Spirit'], ['MNR', 'Manchester Originals'], ['NOS', 'Northern Superchargers'], ['OVI', 'Oval Invincibles'], ['SOB', 'Southern Brave'], ['TRT', 'Trent Rockets'], ['WEF', 'Welsh Fire'],
    ['DSG', 'Durban\'s Super Giants', 'Durban Super Giants'], ['JSK', 'Joburg Super Kings'], ['MICT', 'MI Cape Town'], ['PR', 'Paarl Royals'], ['PC', 'Pretoria Capitals'], ['SEC', 'Sunrisers Eastern Cape'],
    ['ADKR', 'Abu Dhabi Knight Riders'], ['DV', 'Desert Vipers'], ['DCAP', 'Dubai Capitals'], ['GG', 'Gulf Giants'], ['MIE', 'MI Emirates'], ['SW', 'Sharjah Warriors'],
    ['BR', 'Barbados Royals'], ['GAW', 'Guyana Amazon Warriors'], ['JT', 'Jamaica Tallawahs'], ['SLK', 'Saint Lucia Kings'], ['SNP', 'St Kitts and Nevis Patriots'], ['TKR', 'Trinbago Knight Riders']];
  // [abbreviation, name, nicknames (the name first), other full names]: a country by its name, which needs a cricket word.
  DATA.cricket = NATIONS.map(function (r) { return [r[0], r[1], [r[1]].concat(r[2] ? r[2].split(',') : []).join(',')]; })
    .concat(NATIONS.slice(0, 12).map(function (r) { return [r[0] + 'W', r[1] + ' Women', r[1] + ' Women']; }))
    .concat(FRANCHISES.map(function (r) { return [r[0], r[1], r[1], r[2] || '']; }));
  /* Formula 1: the championship itself, one "team" to follow (every driver is in every session).  Which sessions
     count (Settings > Sports > Formula 1 sessions: f1Sessions) is wanted() below. */
  DATA.f1 = [['F1', 'Formula 1', 'Formula 1', 'Formula One,F1']];
  /* Soccer (discussion #581): Europe's clubs and the national teams.  The lists come from ESPN (run
     scripts/gen-soccer-teams.js each season); a team's id is ESPN's ("soccer:359" is Arsenal), so following a club
     covers every competition ESPN files it under, and a club that's promoted or relegated stays followed. */
  /* soccer-teams:start (made by scripts/gen-soccer-teams.js from ESPN, 2026-12-28: run it again each season) */
  var SOCCER_CLUBS = "epl|349|BOU|AFC Bournemouth|Bournemouth;epl|359|ARS|Arsenal|Arsenal;epl|362|AVL|Aston Villa|Aston Villa;epl|337|BRE|Brentford|Brentford;epl|331|BHA|Brighton & Hove Albion|Brighton;epl|363|CHE|Chelsea|Chelsea;epl|388|COV|Coventry City|Coventry;epl|384|CRY|Crystal Palace|C Palace,Palace;epl|368|EVE|Everton|Everton;epl|370|FUL|Fulham|Fulham;epl|306|HUL|Hull City|Hull;epl|373|IPS|Ipswich Town|Ipswich;epl|357|LEE|Leeds United|Leeds;epl|364|LIV|Liverpool|Liverpool;epl|382|MNC|Manchester City|Man City;epl|360|MAN|Manchester United|Man Utd,Man United,Manchester Utd;epl|361|NEW|Newcastle United|Newcastle;epl|393|NFO|Nottingham Forest|Nottm Forest,Nott'm Forest;epl|366|SUN|Sunderland|Sunderland;epl|367|TOT|Tottenham Hotspur|Spurs,Tottenham;laliga|96|ALA|Alaves|Alaves,Deportivo Alaves;laliga|93|ATH|Athletic Club|Athletic Bilbao;laliga|1068|ATM|Atletico Madrid|Atletico Madrid,Atleti,Atletico de Madrid;laliga|83|BAR|Barcelona|Barcelona,Barca,FC Barcelona;laliga|85|CEL|Celta Vigo|Celta Vigo,Celta,RC Celta;laliga|90|DEP|Deportivo|Deportivo La Coruna,Depor;laliga|3751|ELC|Elche|Elche;laliga|88|ESP|Espanyol|Espanyol;laliga|2922|GET|Getafe|Getafe;laliga|1538|LEV|Levante|Levante;laliga|99|MCF|Malaga|Malaga,Malaga CF;laliga|97|OSA|Osasuna|Osasuna;laliga|87|RAC|Racing Santander|Racing de Santander;laliga|101|RAY|Rayo Vallecano|Rayo;laliga|244|BET|Real Betis|Betis;laliga|86|RMA|Real Madrid|Real Madrid;laliga|89|RSO|Real Sociedad|Real Sociedad;laliga|243|SEV|Sevilla|Sevilla;laliga|94|VAL|Valencia|Valencia;laliga|102|VIL|Villarreal|Villarreal;seriea|103|MIL|AC Milan|Milan;seriea|104|ROMA|AS Roma|AS Roma,Roma;seriea|105|ATA|Atalanta|Atalanta;seriea|107|BOL|Bologna|Bologna;seriea|2925|CAG|Cagliari|Cagliari;seriea|2572|COMO|Como|Como 1907;seriea|109|FIO|Fiorentina|Fiorentina;seriea|4057|FRO|Frosinone|Frosinone;seriea|3263|GEN|Genoa|Genoa;seriea|110|INT|Internazionale|Inter Milan,Internazionale,FC Inter;seriea|111|JUV|Juventus|Juventus,Juve;seriea|112|LAZ|Lazio|Lazio,SS Lazio;seriea|113|LEC|Lecce|Lecce;seriea|4007|MON|Monza|Monza;seriea|114|NAP|Napoli|Napoli,SSC Napoli;seriea|115|PAR|Parma|Parma;seriea|3997|SAS|Sassuolo|Sassuolo;seriea|239|TOR|Torino|Torino;seriea|118|UDI|Udinese|Udinese;seriea|17530|VEN|Venezia|Venezia;bundesliga|598|FCU|1. FC Union Berlin|Union Berlin;bundesliga|131|B04|Bayer Leverkusen|Leverkusen,Bayer 04;bundesliga|132|MUN|Bayern Munich|Bayern,Bayern Munchen,Bayern Muenchen,FC Bayern;bundesliga|124|DOR|Borussia Dortmund|Dortmund,BVB;bundesliga|268|BMG|Borussia Monchengladbach|Gladbach,Monchengladbach,Moenchengladbach;bundesliga|125|SGE|Eintracht Frankfurt|Frankfurt;bundesliga|3841|FCA|FC Augsburg|Augsburg;bundesliga|122|KOE|FC Cologne|Cologne,Koln,FC Koln,1. FC Koln,Koeln;bundesliga|127|HSV|Hamburg SV|Hamburg,Hamburger SV,HSV;bundesliga|2950|M05|Mainz|Mainz,Mainz 05,FSV Mainz;bundesliga|11420|RBL|RB Leipzig|RB Leipzig,Leipzig;bundesliga|126|SCF|SC Freiburg|Freiburg;bundesliga|3307|SCP|SC Paderborn 07|Paderborn;bundesliga|10388|ELV|SV Elversberg|Elversberg;bundesliga|133|S04|Schalke 04|Schalke,FC Schalke;bundesliga|7911|TSG|TSG Hoffenheim|Hoffenheim;bundesliga|134|VFB|VfB Stuttgart|Stuttgart;bundesliga|137|SVW|Werder Bremen|Bremen,SV Werder;ligue1|172|AUX|AJ Auxerre|Auxerre;ligue1|174|MON|AS Monaco|Monaco;ligue1|7868|ANG|Angers|Angers SCO;ligue1|6997|BRE|Brest|Stade Brestois;ligue1|3236|HAC|Le Havre AC|Le Havre AC;ligue1|2697|MNS|Le Mans|Le Mans;ligue1|175|RCL|Lens|RC Lens;ligue1|166|LILL|Lille|Lille,LOSC;ligue1|273|LOR|Lorient|Lorient;ligue1|167|LYON|Lyon|Lyon,Olympique Lyonnais,OL;ligue1|176|OLM|Marseille|Marseille,Olympique de Marseille,OM;ligue1|2502|NICE|Nice|OGC Nice;ligue1|6851|PAR|Paris FC|Paris FC;ligue1|160|PSG|Paris Saint-Germain|PSG,Paris SG,Paris St Germain;ligue1|169|REN|Stade Rennais|Rennes;ligue1|180|STR|Strasbourg|Strasbourg;ligue1|179|TOU|Toulouse|Toulouse;ligue1|170|TRY|Troyes|Troyes;eredivisie|2726|ADO|ADO Den Haag|ADO Den Haag;eredivisie|140|AZ|AZ Alkmaar|AZ Alkmaar,AZ;eredivisie|139|AJA|Ajax Amsterdam|Ajax;eredivisie|2566|EXC|Excelsior|Excelsior;eredivisie|145|GRO|FC Groningen|FC Groningen;eredivisie|152|TWE|FC Twente|FC Twente;eredivisie|153|UTR|FC Utrecht|FC Utrecht;eredivisie|142|FEY|Feyenoord Rotterdam|Feyenoord;eredivisie|143|FOR|Fortuna Sittard|Fortuna;eredivisie|3706|GAE|Go Ahead Eagles|Go Ahead Eagles;eredivisie|146|HEE|Heerenveen|Heerenveen;eredivisie|147|NEC|NEC Nijmegen|NEC;eredivisie|2565|PEC|PEC Zwolle|PEC Zwolle;eredivisie|148|PSV|PSV Eindhoven|PSV;eredivisie|3736|CAM|SC Cambuur|Cambuur;eredivisie|151|SPA|Sparta Rotterdam|Sparta;eredivisie|3735|TEL|Telstar|Telstar;eredivisie|156|WIL|Willem II|Willem II;primeira|21607|ACV|Academico de Viseu|Academico;primeira|21613|ALV|Alverca|Alverca;primeira|15784|FCA|Arouca|Arouca;primeira|1929|SLB|Benfica|Benfica,SL Benfica;primeira|2994|SCB|Braga|Braga,SC Braga;primeira|3472|CDN|C.D. Nacional|Nacional;primeira|21581|CPAC|Casa Pia|Casa Pia;primeira|12216|EPF|Estoril|Estoril;primeira|21610|EST|Estrela|Estrela;primeira|12698|FCF|FC Famalicao|FC Famalicao;primeira|437|FCP|FC Porto|FC Porto,Porto;primeira|3699|GVFC|Gil Vicente|Gil Vicente;primeira|552|MAR|Maritimo|Maritimo;primeira|3696|MFC|Moreirense|Moreirense;primeira|3822|RAFC|Rio Ave|Rio Ave;primeira|12215|CDSC|Santa Clara|Santa Clara;primeira|2250|SCP|Sporting CP|Sporting Lisbon,Sporting Clube de Portugal;primeira|5309|VSC|Vitoria de Guimaraes|Vitoria Guimaraes;superlig|9078|ALA|Alanyaspor|Alanyaspor;superlig|132335|AMED|Amed SFK|Amed SFK;superlig|1895|BES|Besiktas|Besiktas;superlig|7656|CAY|Caykur Rizespor|Caykur Rizespor;superlig|19267|ERZ|Erzurum BB|Erzurum;superlig|20729|EYU|Eyupspor|Eyupspor;superlig|436|FEN|Fenerbahce|Fenerbahce;superlig|432|GAL|Galatasaray|Galatasaray;superlig|20070|GAZ|Gaziantep FK|Gaziantep;superlig|996|GEN|Genclerbirligi|Genclerbirli;superlig|789|GOZ|Goztepe|Goztepe;superlig|7914|IBFK|Istanbul Basaksehir|Istanbul BB,Basaksehir;superlig|6870|KAS|Kasimpasa|Kasimpasa;superlig|995|KOC|Kocaelispor|Kocaelispor;superlig|7648|KNY|Konyaspor|Konyaspor;superlig|11429|SAM|Samsunspor|Samsunspor;superlig|997|TRAB|Trabzonspor|Trabzonspor;superlig|132334|COR|Corum FK|Corum FK;europe|887|AEK|AEK Athens|AEK Athens;europe|2980|BODO|Bodo/Glimt|Bodo/Glimt;europe|570|BRU|Club Brugge|Club Brugge;europe|4411|LAS|LASK Linz|LASK Linz;europe|21922|SAB|Sabah FK|Sabah;europe|493|SHK|Shakhtar Donetsk|Shakhtar;europe|494|SLP|Slavia Prague|Slavia Prague;europe|521|SLB|Slovan Bratislava|S Bratislava;europe|510|VFK|Viking FK|Viking FK;europe|441|AND|Anderlecht|Anderlecht;europe|20024|ARA|Ararat-Armenia|Ararat-Armenia;europe|256|CEL|Celtic|Celtic;europe|597|DZG|Dinamo Zagreb|Dinamo Zagreb;europe|622|FER|Ferencvaros|Ferencvaros;europe|13083|HBE|Hapoel Be'er|Hapoel Be'er;europe|11505|JAG|Jagiellonia Bialystok|Jagiellonia;europe|2990|LECH|Lech Poznan|Lech Poznan;europe|490|LEV|Levski Sofia|Levski Sofia;europe|987|LSK|Lillestrom|Lillestrom;europe|3362|NKC|NK Celje|NK Celje;europe|1010|OFI|OFI Crete|OFI Crete;europe|435|OLY|Olympiacos|Olympiacos;europe|617|OMON|Omonia Nicosia|Omonia;europe|2790|SLZ|RB Salzburg|RB Salzburg;europe|3746|STG|SK Sturm Graz|Sturm Graz;europe|433|SPP|Sparta Prague|Sparta;europe|21615|TOR|Torreense|Torreense;europe|5807|USG|Union St.-Gilloise|Union SG;europe|11706|PLZ|Viktoria Plzen|Viktoria Plzen;europe|7853|AGF|AGF|AGF;europe|20710|BBL|Borac Banja Luka|Borac;europe|10834|CSKA|CSKA Sofia|CSKA Sofia;europe|21943|EGN|Egnatia|Egnatia;europe|909|KBH|F.C. København|København;europe|7672|LUG|FC Lugano|FC Lugano;europe|572|MID|FC Midtjylland|Midtjylland;europe|3101|FCN|FC Nordsjælland|Nordsjælland;europe|3024|THUN|FC Thun|FC Thun;europe|489|HAJ|Hajduk Split|Hajduk Split;europe|262|HOM|Heart of Midlothian|Hearts;europe|20025|IBE|Iberia 1999|Iberia 1999;europe|20703|IDE|Inter D'Escaldes|Inter D'Escaldes;europe|7922|JABL|Jablonec|Jablonec;europe|3611|GENT|KAA Gent|KAA Gent;europe|2528|KAI|Kairat Almaty|Kairat Almaty;europe|20028|ZAL|Kauno Zalgiris|Kauno Zalgiris;europe|8169|KUPS|KuPS Kuopio|KuPS Kuopio;europe|17856|LRI|Lincoln Red Imps|Red Imps;europe|20301|MJA|Mjallby AIF|Mjallby;europe|22281|PAF|Pafos|Pafos;europe|443|PAO|Panathinaikos|Panathinaikos;europe|2290|RSB|Red Star Belgrade|Red Star;europe|19246|RIG|Riga FC|Riga FC;europe|620|SKBR|SK Brann|SK Brann;europe|936|STVV|Sint-Truidense|Sint-Truidense;europe|8089|CRA|Universitatea Craiova|Craiova".split(';');
  var SOCCER_NATIONS = "uefa|585|ALB|Albania|Albania;uefa|587|AND|Andorra|Andorra;uefa|579|ARM|Armenia|Armenia;uefa|474|AUT|Austria|Austria;uefa|581|AZE|Azerbaijan|Azerbaijan;uefa|583|BLR|Belarus|Belarus;uefa|459|BEL|Belgium|Belgium;uefa|452|BIH|Bosnia-Herzegovina|Bosnia-Herz,Bosnia and Herzegovina,Bosnia;uefa|462|BUL|Bulgaria|Bulgaria;uefa|477|CRO|Croatia|Croatia;uefa|445|CYP|Cyprus|Cyprus;uefa|450|CZE|Czechia|Czechia,Czech Republic;uefa|479|DEN|Denmark|Denmark;uefa|448|ENG|England|England;uefa|444|EST|Estonia|Estonia;uefa|447|FRO|Faroe Islands|Faroe Islands;uefa|458|FIN|Finland|Finland;uefa|478|FRA|France|France;uefa|584|GEO|Georgia|Georgia;uefa|481|GER|Germany|Germany;uefa|16721|GIB|Gibraltar|Gibraltar;uefa|455|GRE|Greece|Greece;uefa|480|HUN|Hungary|Hungary;uefa|470|ISL|Iceland|Iceland;uefa|461|ISR|Israel|Israel;uefa|162|ITA|Italy|Italy;uefa|2619|KAZ|Kazakhstan|Kazakhstan;uefa|18272|KOS|Kosovo|Kosovo;uefa|456|LVA|Latvia|Latvia;uefa|589|LIE|Liechtenstein|Liechtenstein;uefa|460|LTU|Lithuania|Lithuania;uefa|582|LUX|Luxembourg|Luxembourg;uefa|453|MLT|Malta|Malta;uefa|483|MDA|Moldova|Moldova;uefa|6775|MNE|Montenegro|Montenegro;uefa|449|NED|Netherlands|Netherlands,Holland;uefa|463|MKD|North Macedonia|North Macedonia;uefa|586|NIR|Northern Ireland|N Ireland;uefa|464|NOR|Norway|Norway;uefa|471|POL|Poland|Poland;uefa|482|POR|Portugal|Portugal;uefa|476|IRL|Republic of Ireland|Rep Ireland,Ireland;uefa|473|ROU|Romania|Romania;uefa|588|SMR|San Marino|San Marino;uefa|580|SCO|Scotland|Scotland;uefa|6757|SRB|Serbia|Serbia;uefa|468|SVK|Slovakia|Slovakia;uefa|472|SVN|Slovenia|Slovenia;uefa|164|ESP|Spain|Spain;uefa|466|SWE|Sweden|Sweden;uefa|475|SUI|Switzerland|Switzerland;uefa|465|TUR|Turkiye|Turkiye,Turkey;uefa|457|UKR|Ukraine|Ukraine;uefa|578|WAL|Wales|Wales;conmebol|202|ARG|Argentina|Argentina;conmebol|204|BOL|Bolivia|Bolivia;conmebol|205|BRA|Brazil|Brazil;conmebol|207|CHI|Chile|Chile;conmebol|208|COL|Colombia|Colombia;conmebol|209|ECU|Ecuador|Ecuador;conmebol|210|PAR|Paraguay|Paraguay;conmebol|211|PER|Peru|Peru;conmebol|212|URU|Uruguay|Uruguay;conmebol|213|VEN|Venezuela|Venezuela;concacaf|8942|AIA|Anguilla|Anguilla;concacaf|2638|ATG|Antigua and Barbuda|Antigua Barbuda;concacaf|2642|ARU|Aruba|Aruba;concacaf|2640|BAH|Bahamas|Bahamas;concacaf|2637|BRB|Barbados|Barbados;concacaf|2641|BLZ|Belize|Belize;concacaf|2643|BER|Bermuda|Bermuda;concacaf|2644|BVI|British Virgin Islands|Br Virgin Isl;concacaf|2646|CAY|Cayman Islands|Cayman Isl;concacaf|214|CRC|Costa Rica|Costa Rica;concacaf|2647|CUB|Cuba|Cuba;concacaf|11678|CUW|Curacao|Curacao;concacaf|13582|DMA|Dominica|Dominica;concacaf|2649|DOM|Dominican Republic|Dominican Rep;concacaf|2650|SLV|El Salvador|El Salvador;concacaf|2651|GRN|Grenada|Grenada;concacaf|2652|GUA|Guatemala|Guatemala;concacaf|2653|GUY|Guyana|Guyana;concacaf|2654|HAI|Haiti|Haiti;concacaf|215|HON|Honduras|Honduras;concacaf|1038|JAM|Jamaica|Jamaica;concacaf|2655|MSR|Montserrat|Montserrat;concacaf|2658|NCA|Nicaragua|Nicaragua;concacaf|2659|PAN|Panama|Panama;concacaf|11766|PUR|Puerto Rico|Puerto Rico;concacaf|2662|SKN|St. Kitts and Nevis|St Kitts & Nevis;concacaf|2661|LCA|St. Lucia|St Lucia;concacaf|13584|VIN|St. Vincent and the Grenadines|St. Vincent;concacaf|2664|SUR|Suriname|Suriname;concacaf|2627|TRI|Trinidad and Tobago|Trin & Tob;concacaf|2665|TCA|Turks and Caicos Islands|Turks and Caicos;concacaf|2645|USVI|US Virgin Islands|US Virgin Isl;caf|624|ALG|Algeria|Algeria;caf|653|ANG|Angola|Angola;caf|2844|BEN|Benin|Benin;caf|4245|BOT|Botswana|Botswana;caf|2845|BKA|Burkina Faso|Burkina Faso;caf|5779|BDI|Burundi|Burundi;caf|656|CMR|Cameroon|Cameroon;caf|2597|CPV|Cape Verde|Cape Verde;caf|10528|CTA|Central African Republic|Cent Afr Rep;caf|8941|CHA|Chad|Chad;caf|8601|COM|Comoros|Comoros;caf|4276|CGO|Congo|Congo;caf|2850|COD|Congo DR|Congo DR;caf|5775|DJI|Djibouti|Djibouti;caf|2620|EGY|Egypt|Egypt;caf|8938|EQG|Equatorial Guinea|Eq. Guinea;caf|5774|ERI|Eritrea|Eritrea;caf|6686|SWZ|Eswatini|Eswatini;caf|5777|ETH|Ethiopia|Ethiopia;caf|4231|GAB|Gabon|Gabon;caf|7368|GAM|Gambia|Gambia;caf|4469|GHA|Ghana|Ghana;caf|2847|GUI|Guinea|Guinea;caf|8602|GNB|Guinea-Bissau|Guinea-Bissau;caf|4789|CIV|Ivory Coast|Ivory Coast;caf|2848|KEN|Kenya|Kenya;caf|6640|LES|Lesotho|Lesotho;caf|4205|LBR|Liberia|Liberia;caf|2621|LBY|Libya|Libya;caf|5533|MAD|Madagascar|Madagascar;caf|4325|MWI|Malawi|Malawi;caf|2849|MLI|Mali|Mali;caf|8940|MTN|Mauritania|Mauritania;caf|5534|MRI|Mauritius|Mauritius;caf|2869|MAR|Morocco|Morocco;caf|8939|MOZ|Mozambique|Mozambique;caf|6725|NAM|Namibia|Namibia;caf|8937|NIG|Niger|Niger;caf|657|NGA|Nigeria|Nigeria;caf|2851|RWA|Rwanda|Rwanda;caf|11808|STP|Sao Tome and Principe|Sao Tome & P;caf|654|SEN|Senegal|Senegal;caf|6726|SEY|Seychelles|Seychelles;caf|8600|SLE|Sierra Leone|Sierra Leone;caf|5776|SOM|Somalia|Somalia;caf|467|RSA|South Africa|South Africa;caf|14075|SSD|South Sudan|South Sudan;caf|4319|SUD|Sudan|Sudan;caf|5778|TAN|Tanzania|Tanzania;caf|4356|TOG|Togo|Togo;caf|659|TUN|Tunisia|Tunisia;caf|4211|UGA|Uganda|Uganda;caf|4277|ZAM|Zambia|Zambia;caf|4214|ZIM|Zimbabwe|Zimbabwe;afc|5780|AFG|Afghanistan|Afghanistan;afc|628|AUS|Australia|Australia;afc|4381|BHR|Bahrain|Bahrain;afc|5783|BAN|Bangladesh|Bangladesh;afc|5784|BHU|Bhutan|Bhutan;afc|10525|BRU|Brunei Darussalam|Brunei;afc|5518|CAM|Cambodia|Cambodia;afc|658|CHN|China|China;afc|14561|TPE|Chinese Taipei|Taipei;afc|10529|GUA|Guam|Guam;afc|1928|HKG|Hong Kong|Hong Kong;afc|4385|IND|India|India;afc|4895|IDN|Indonesia|Indonesia;afc|469|IRN|Iran|Iran,IR Iran;afc|4375|IRQ|Iraq|Iraq;afc|627|JPN|Japan|Japan;afc|2917|JOR|Jordan|Jordan;afc|841|KUW|Kuwait|Kuwait;afc|6724|KGZ|Kyrgyz Republic|Kyrgyz Rep.;afc|7348|LAO|Laos|Laos;afc|4388|LIB|Lebanon|Lebanon;afc|6722|MAC|Macau|Macau;afc|2405|MAS|Malaysia|Malaysia;afc|4390|MDV|Maldives|Maldives;afc|8663|MGL|Mongolia|Mongolia;afc|6770|MYA|Myanmar|Myanmar;afc|5785|NEP|Nepal|Nepal;afc|4860|PRK|North Korea|North Korea,Korea DPR;afc|2841|OMA|Oman|Oman;afc|5781|PAK|Pakistan|Pakistan;afc|6167|PLE|Palestine|Palestine;afc|7347|PHI|Philippines|Philippines;afc|4398|QAT|Qatar|Qatar;afc|655|KSA|Saudi Arabia|Saudi Arabia;afc|4384|SIN|Singapore|Singapore;afc|451|KOR|South Korea|South Korea,Korea Republic;afc|5782|SRI|Sri Lanka|Sri Lanka;afc|4380|SYR|Syria|Syria;afc|6723|TJK|Tajikistan|Tajikistan;afc|4396|THA|Thailand|Thailand;afc|8664|TLS|Timor-Leste|Timor-Leste;afc|7507|TKM|Turkmenistan|Turkmenistan;afc|4397|UAE|United Arab Emirates|UAE;afc|2570|UZB|Uzbekistan|Uzbekistan;afc|7349|VIE|Vietnam|Vietnam;afc|6014|YEM|Yemen|Yemen;ofc|4886|ASA|American Samoa|American Samoa;ofc|4884|COK|Cook Islands|Cook Isl;ofc|4862|FIJ|Fiji|Fiji;ofc|4888|NCD|New Caledonia|New Caledonia;ofc|2666|NZL|New Zealand|New Zealand;ofc|4885|PNG|Papua New Guinea|Papua New Guinea;ofc|4887|SAM|Samoa|Samoa;ofc|4861|SOL|Solomon Islands|Solomon Islands;ofc|4863|TAH|Tahiti|Tahiti;ofc|4883|TGA|Tonga|Tonga;ofc|4864|VAN|Vanuatu|Vanuatu;concacaf|206|CAN|Canada|Canada;concacaf|203|MEX|Mexico|Mexico;concacaf|660|USA|United States|USA,USMNT;wcaf|21302|ALG|Algeria|Algeria;wconmebol|2750|ARG|Argentina|Argentina;wafc|2751|AUS|Australia|Australia;wconmebol|2752|BRA|Brazil|Brazil;wcaf|13310|CMR|Cameroon|Cameroon;wconcacaf|2753|CAN|Canada|Canada;wafc|2754|CHN|China|China;wconmebol|11337|COL|Colombia|Colombia;wuefa|2896|DEN|Denmark|Denmark;wuefa|5159|ENG|England|England;wuefa|2755|FRA|France|France;wuefa|2756|GER|Germany|Germany;wuefa|3683|ISL|Iceland|Iceland;wuefa|2792|ITA|Italy|Italy;wconcacaf|2893|JAM|Jamaica|Jamaica;wafc|2758|JPN|Japan|Japan;wcaf|22060|MWI|Malawi|Malawi;wconcacaf|2812|MEX|Mexico|Mexico;wcaf|18221|MAR|Morocco|Morocco;wuefa|7151|NED|Netherlands|Netherlands,Holland;wofc|4153|NZL|New Zealand|New Zealand;wafc|2759|PRK|North Korea|North Korea,Korea DPR;wuefa|2762|NOR|Norway|Norway;wafc|21546|PHI|Philippines|Philippines;wuefa|4178|IRL|Republic of Ireland|Rep Ireland,Ireland;wafc|17639|KOR|South Korea|South Korea,Korea Republic;wuefa|17640|ESP|Spain|Spain;wuefa|2764|SWE|Sweden|Sweden;wconcacaf|2765|USA|United States|USA,USWNT;wuefa|18736|BEL|Belgium|Belgium;wuefa|7536|FIN|Finland|Finland;wuefa|19345|POL|Poland|Poland;wuefa|9531|POR|Portugal|Portugal;wuefa|17641|SUI|Switzerland|Switzerland;wuefa|12634|WAL|Wales|Wales;wuefa|21030|ALB|Albania|Albania;wuefa|21557|AND|Andorra|Andorra;wuefa|21478|ARM|Armenia|Armenia;wconcacaf|134194|ARU|Aruba|Aruba;wuefa|20972|AZE|Azerbaijan|Azerbaijan;wafc|21123|BAN|Bangladesh|Bangladesh;wafc|22035|BHU|Bhutan|Bhutan;wconmebol|18772|BOL|Bolivia|Bolivia;wuefa|20920|BIH|Bosnia-Herzegovina|Bosnia-Herz,Bosnia and Herzegovina,Bosnia;wcaf|20916|BOT|Botswana|Botswana;w|19965|CAT|Catalunya|Catalunya;wcaf|134155|CTA|Central African Republic|Cent Afr Rep;wcaf|131499|CHA|Chad|Chad;wconmebol|18848|CHI|Chile|Chile;wcaf|134158|CON|Congo|Congo;wconcacaf|2894|CRC|Costa Rica|Costa Rica;wuefa|21481|CYP|Cyprus|Cyprus;wconcacaf|21181|DOM|Dominican Republic|Dom Republic;wconcacaf|21476|SLV|El Salvador|El Salvador;wcaf|20917|ETH|Ethiopia|Ethiopia;wuefa|21395|FRO|Faroe Islands|Faroe Islands;wofc|131762|FIJ|Fiji|Fiji;wcaf|134156|GAB|Gabon|Gabon;wuefa|20971|GEO|Georgia|Georgia;wuefa|22488|GIB|Gibraltar|Gibraltar;wuefa|2976|GRE|Greece|Greece;wconcacaf|20965|GUA|Guatemala|Guatemala;wconcacaf|2891|HAI|Haiti|Haiti;wafc|22403|HKG|Hong Kong|Hong Kong;wuefa|20919|HUN|Hungary|Hungary;wafc|20885|IND|India|India;wafc|22404|IDN|Indonesia|Indonesia;wuefa|21486|ISR|Israel|Israel;wcaf|18406|CIV|Ivory Coast|Ivory Coast;wafc|18891|JOR|Jordan|Jordan;wcaf|131561|KEN|Kenya|Kenya;wuefa|21479|KOS|Kosovo|Kosovo;wuefa|19156|LVA|Latvia|Latvia;wafc|22034|LIB|Lebanon|Lebanon;wuefa|21706|LIE|Liechtenstein|Liechtenstein;wuefa|20967|LUX|Luxembourg|Luxembourg;wafc|22036|MSY|Malaysia|Malaysia;wuefa|20864|MLT|Malta|Malta;wuefa|21482|MDA|Moldova|Moldova;wuefa|21480|MNE|Montenegro|Montenegro;wafc|131763|MYA|Myanmar|Myanmar;wcaf|133877|NAM|Namibia|Namibia;wofc|131784|NCD|New Caledonia|New Caledonia;wcaf|2761|NGA|Nigeria|Nigeria;wuefa|20865|NIR|Northern Ireland|N Ireland;wafc|131759|PAL|Palestine|Palestine;wconcacaf|2895|PAN|Panama|Panama;wofc|21824|PNG|Papua New Guinea|Papua New Guinea;wconmebol|20210|PAR|Paraguay|Paraguay;wconmebol|21130|PER|Peru|Peru;w|2763|RUS|Russia|Russia;wuefa|133858|SMR|San Marino|San Marino;w|134157|SAO|Sao Tome E Principe|Sao Tome;wafc|21932|KSA|Saudi Arabia|Saudi Arabia;wcaf|21823|SEN|Senegal|Senegal;wuefa|20884|SRB|Serbia|Serbia;wcaf|22061|SEY|Seychelles|Seychelles;wafc|22405|SNG|Singapore|Singapore;wofc|133876|SOL|Solomon Islands|Solomon Islands;wcaf|13313|RSA|South Africa|South Africa;wconcacaf|134193|SUR|Suriname|Suriname;wcaf|21911|TAN|Tanzania|Tanzania;wafc|17642|THA|Thailand|Thailand;wcaf|21301|TUN|Tunisia|Tunisia;wuefa|20973|TUR|Turkiye|Turkiye,Turkey;wconmebol|19960|URU|Uruguay|Uruguay;wafc|20908|UZB|Uzbekistan|Uzbekistan;wofc|133875|VAN|Vanuatu|Vanuatu;wconmebol|20914|VEN|Venezuela|Venezuela;wafc|17815|VIE|Vietnam|Vietnam;wcaf|20795|ZAM|Zambia|Zambia".split(';');
  var FORMER_CLUBS = {};
  /* soccer-teams:end */
  // Where a club plays (Settings > Sports > Soccer), and the regions national teams are listed under.
  var SOCCER_COMPS = [['epl', 'Premier League'], ['laliga', 'LaLiga'], ['seriea', 'Serie A'], ['bundesliga', 'Bundesliga'], ['ligue1', 'Ligue 1'],
    ['eredivisie', 'Eredivisie'], ['primeira', 'Primeira Liga'], ['superlig', 'Süper Lig'], ['europe', 'Other clubs in Europe\'s cups']];
  var NATION_ZONES = [['uefa', 'Europe'], ['conmebol', 'South America'], ['concacaf', 'North and Central America'], ['caf', 'Africa'],
    ['afc', 'Asia'], ['ofc', 'Oceania'], ['w', 'Women\'s national teams']];
  /* A row of the lists: "group|ESPN id|abbreviation|name|names guides use (the first shown short)".  Into the rows above:
     [abbreviation, name, nicknames, other full names, -, id, group, women]. */
  function soccerRow(women) {
    return function (line) {
      var f = line.split('|'), w = women && f[0].charAt(0) === 'w', names = f[4] ? f[4].split(',') : [f[3]];
      var name = w ? f[3] + ' Women' : f[3];
      return [f[2] || f[3].slice(0, 3).toUpperCase(), name, names.join(','), names.filter(function (n) { return / /.test(n); }).join(','), null, f[1], w ? 'w' : f[0], w];
    };
  }
  DATA.soccer = SOCCER_CLUBS.map(soccerRow(false));
  DATA.nations = SOCCER_NATIONS.map(soccerRow(true));
  /* College football: the FBS schools (and North Dakota State and Sacramento State).  "abbreviation|school|
     nickname|other names of the school".  Nicknames alone never count (dozens of schools are the Tigers or
     the Bulldogs); the school alone ("Alabama at LSU") counts where it's college football. */
  var COLLEGE = ('BC|Boston College|Eagles;CAL|California|Golden Bears|Cal;CLEM|Clemson|Tigers;DUKE|Duke|Blue Devils;FSU|Florida State|Seminoles;' +
    'GT|Georgia Tech|Yellow Jackets;LOU|Louisville|Cardinals;MIA|Miami|Hurricanes|Miami FL,Miami Florida;NCST|NC State|Wolfpack|North Carolina State;' +
    'UNC|North Carolina|Tar Heels;PITT|Pittsburgh|Panthers|Pitt;SMU|SMU|Mustangs|Southern Methodist;STAN|Stanford|Cardinal;SYR|Syracuse|Orange;' +
    'UVA|Virginia|Cavaliers;VT|Virginia Tech|Hokies;WAKE|Wake Forest|Demon Deacons;' +
    'ILL|Illinois|Fighting Illini;IND|Indiana|Hoosiers;IOWA|Iowa|Hawkeyes;MD|Maryland|Terrapins|;MICH|Michigan|Wolverines;MSU|Michigan State|Spartans;' +
    'MINN|Minnesota|Golden Gophers;NEB|Nebraska|Cornhuskers;NW|Northwestern|Wildcats;OSU|Ohio State|Buckeyes;ORE|Oregon|Ducks;PSU|Penn State|Nittany Lions;' +
    'PUR|Purdue|Boilermakers;RUTG|Rutgers|Scarlet Knights;UCLA|UCLA|Bruins;USC|USC|Trojans|Southern California;WASH|Washington|Huskies;WIS|Wisconsin|Badgers;' +
    'ARIZ|Arizona|Wildcats;ASU|Arizona State|Sun Devils;BAY|Baylor|Bears;BYU|BYU|Cougars|Brigham Young;CIN|Cincinnati|Bearcats;COLO|Colorado|Buffaloes;' +
    'HOU|Houston|Cougars;ISU|Iowa State|Cyclones;KU|Kansas|Jayhawks;KSU|Kansas State|Wildcats;OKST|Oklahoma State|Cowboys;TCU|TCU|Horned Frogs;' +
    'TTU|Texas Tech|Red Raiders;UCF|UCF|Knights|Central Florida;UTAH|Utah|Utes;WVU|West Virginia|Mountaineers;' +
    'ALA|Alabama|Crimson Tide;ARK|Arkansas|Razorbacks;AUB|Auburn|Tigers;FLA|Florida|Gators;UGA|Georgia|Bulldogs;UK|Kentucky|Wildcats;LSU|LSU|Tigers;' +
    'MSST|Mississippi State|Bulldogs;MIZ|Missouri|Tigers;OU|Oklahoma|Sooners;MISS|Ole Miss|Rebels|Mississippi;SC|South Carolina|Gamecocks;' +
    'TENN|Tennessee|Volunteers;TEX|Texas|Longhorns;TAMU|Texas A&M|Aggies;VAN|Vanderbilt|Commodores;' +
    'ORST|Oregon State|Beavers;WSU|Washington State|Cougars;ND|Notre Dame|Fighting Irish;CONN|UConn|Huskies|Connecticut;' +
    'ARMY|Army|Black Knights;CLT|Charlotte|49ers;ECU|East Carolina|Pirates;FAU|FAU|Owls|Florida Atlantic;MEM|Memphis|Tigers;NAVY|Navy|Midshipmen;' +
    'UNT|North Texas|Mean Green;RICE|Rice|Owls;USF|South Florida|Bulls|USF;TEM|Temple|Owls;TUL|Tulane|Green Wave;TLSA|Tulsa|Golden Hurricane;' +
    'UAB|UAB|Blazers;UTSA|UTSA|Roadrunners;' +
    'AF|Air Force|Falcons;BSU|Boise State|Broncos;CSU|Colorado State|Rams;FRES|Fresno State|Bulldogs;HAW|Hawaii|Rainbow Warriors;NEV|Nevada|Wolf Pack;' +
    'UNM|New Mexico|Lobos;SDSU|San Diego State|Aztecs;SJSU|San Jose State|Spartans;UNLV|UNLV|Rebels;USU|Utah State|Aggies;WYO|Wyoming|Cowboys;' +
    'APP|Appalachian State|Mountaineers|App State;ARST|Arkansas State|Red Wolves;CCU|Coastal Carolina|Chanticleers;GASO|Georgia Southern|Eagles;' +
    'GAST|Georgia State|Panthers;JMU|James Madison|Dukes;ULL|Louisiana|Ragin Cajuns|Louisiana Lafayette,UL Lafayette;ULM|Louisiana Monroe|Warhawks|UL Monroe,ULM;' +
    'MRSH|Marshall|Thundering Herd;ODU|Old Dominion|Monarchs;SALA|South Alabama|Jaguars;USM|Southern Miss|Golden Eagles|Southern Mississippi;' +
    'TXST|Texas State|Bobcats;TROY|Troy|Trojans;' +
    'AKR|Akron|Zips;BALL|Ball State|Cardinals;BGSU|Bowling Green|Falcons;BUFF|Buffalo|Bulls;CMU|Central Michigan|Chippewas;EMU|Eastern Michigan|Eagles;' +
    'KENT|Kent State|Golden Flashes;MOH|Miami OH|RedHawks|Miami Ohio;NIU|Northern Illinois|Huskies;OHIO|Ohio|Bobcats;TOL|Toledo|Rockets;' +
    'WMU|Western Michigan|Broncos;MASS|UMass|Minutemen|Massachusetts;' +
    'DEL|Delaware|Blue Hens;FIU|FIU|Panthers|Florida International;JVST|Jacksonville State|Gamecocks;KENN|Kennesaw State|Owls;LIB|Liberty|Flames;' +
    'LT|Louisiana Tech|Bulldogs;MTSU|Middle Tennessee|Blue Raiders|Middle Tennessee State;MOST|Missouri State|Bears;NMSU|New Mexico State|Aggies;' +
    'SHSU|Sam Houston|Bearkats|Sam Houston State;UTEP|UTEP|Miners;WKU|Western Kentucky|Hilltoppers;' +
    'NDSU|North Dakota State|Bison;SAC|Sacramento State|Hornets').split(';');
  DATA.ncaaf = COLLEGE.map(function (r) {
    var f = r.split('|'), sch = [f[1]].concat(f[3] ? f[3].split(',').filter(Boolean) : []);
    // [abbreviation, full name, nickname, other full names, schools]
    return [f[0], f[1] + ' ' + f[2], f[2], sch.slice(1).map(function (x) { return x + ' ' + f[2]; }).join(','), sch];
  });
  /* College basketball (men's): every school above, and the Division I programs that play no FBS football:
     the Big East, the West Coast Conference, the Atlantic 10, the Missouri Valley, the Horizon League and the
     other schools that are often on TV. */
  var HOOPS = ('BUT|Butler|Bulldogs;CREI|Creighton|Bluejays;DEP|DePaul|Blue Demons;GTWN|Georgetown|Hoyas;MARQ|Marquette|Golden Eagles;' +
    'PROV|Providence|Friars;HALL|Seton Hall|Pirates;SJU|St Johns|Red Storm|Saint Johns,St John s,Saint John s;NOVA|Villanova|Wildcats;XAV|Xavier|Musketeers;' +
    'GONZ|Gonzaga|Bulldogs;SMC|Saint Marys|Gaels|St Marys,Saint Mary s,St Mary s;SFD|San Francisco|Dons;SCU|Santa Clara|Broncos;' +
    'LMU|Loyola Marymount|Lions;PEPP|Pepperdine|Waves;PORT|Portland|Pilots;PAC|Pacific|Tigers;SEAU|Seattle U|Redhawks|Seattle;' +
    'DAY|Dayton|Flyers;VCU|VCU|Rams|Virginia Commonwealth;SLU|Saint Louis|Billikens|St Louis;SJOE|Saint Josephs|Hawks|St Josephs,Saint Joseph s,St Joseph s;' +
    'RICH|Richmond|Spiders;GMU|George Mason|Patriots;GW|George Washington|Revolutionaries;DAV|Davidson|Wildcats;DUQ|Duquesne|Dukes;' +
    'FOR|Fordham|Rams;LUC|Loyola Chicago|Ramblers;URI|Rhode Island|Rams;SBU|St Bonaventure|Bonnies|Saint Bonaventure;LAS|La Salle|Explorers;' +
    'DRKE|Drake|Bulldogs;BRAD|Bradley|Braves;UNI|Northern Iowa|Panthers;ILST|Illinois State|Redbirds;INST|Indiana State|Sycamores;' +
    'SIU|Southern Illinois|Salukis;BEL|Belmont|Bruins;EVAN|Evansville|Purple Aces;VALP|Valparaiso|Beacons;MURR|Murray State|Racers;' +
    'UIC|UIC|Flames|Illinois Chicago;WICH|Wichita State|Shockers;' +
    'OAK|Oakland|Golden Grizzlies;DETM|Detroit Mercy|Titans;WRST|Wright State|Raiders;MILW|Milwaukee|Panthers;GB|Green Bay|Phoenix;' +
    'CLEV|Cleveland State|Vikings;NKU|Northern Kentucky|Norse;YSU|Youngstown State|Penguins;PFW|Purdue Fort Wayne|Mastodons;IUI|IU Indianapolis|Jaguars;' +
    'RMU|Robert Morris|Colonials;GCU|Grand Canyon|Antelopes|Grand Canyon Lopes;ORU|Oral Roberts|Golden Eagles;' +
    'PRIN|Princeton|Tigers;YALE|Yale|Bulldogs;HARV|Harvard|Crimson;COR|Cornell|Big Red;PENN|Penn|Quakers;BRWN|Brown|Bears;DART|Dartmouth|Big Green;COLU|Columbia|Lions;' +
    'VER|Vermont|Catamounts;FUR|Furman|Paladins;WOF|Wofford|Terriers;UTC|Chattanooga|Mocs;UNCW|UNC Wilmington|Seahawks;COFC|Charleston|Cougars|College of Charleston;' +
    'HOF|Hofstra|Pride;NE|Northeastern|Huskies;IONA|Iona|Gaels;FAIR|Fairfield|Stags;SIE|Siena|Saints;SPU|Saint Peters|Peacocks|St Peters,Saint Peter s,St Peter s;' +
    'BUCK|Bucknell|Bison;COLG|Colgate|Raiders;LEH|Lehigh|Mountain Hawks;UCI|UC Irvine|Anteaters;UCSB|UC Santa Barbara|Gauchos;UCSD|UC San Diego|Tritons;' +
    'LBSU|Long Beach State|Beach;UVU|Utah Valley|Wolverines;MCN|McNeese|Cowboys|McNeese State;SFA|Stephen F Austin|Lumberjacks;UTA|UT Arlington|Mavericks;' +
    'LR|Little Rock|Trojans;HPU|High Point|Panthers;WIN|Winthrop|Eagles;LIP|Lipscomb|Bisons;FGCU|Florida Gulf Coast|Eagles;NAU|Northern Arizona|Lumberjacks;' +
    'MONT|Montana|Grizzlies;MTST|Montana State|Bobcats;EWU|Eastern Washington|Eagles;WEB|Weber State|Wildcats;SDST|South Dakota State|Jackrabbits;' +
    'SDAK|South Dakota|Coyotes;UND|North Dakota|Fighting Hawks;OMA|Omaha|Mavericks;DEN|Denver|Pioneers;STMN|St Thomas|Tommies').split(';');
  DATA.ncaab = COLLEGE.concat(HOOPS).map(function (r) {
    var f = r.split('|'), sch = [f[1]].concat(f[3] ? f[3].split(',').filter(Boolean) : []);
    return [f[0], f[1] + ' ' + f[2], f[2], sch.slice(1).map(function (x) { return x + ' ' + f[2]; }).join(','), sch];
  });
  // Men's college basketball by name.  Women's games and other sports are told apart below.
  var CBB = /\bncaab\b|\bncaam\b|\bncaa ?m?bb?\b|college basketball|men s (?:college )?basketball|\bmbb\b|\bcbb\b|march madness|final four|sweet 16|elite eight/;
  var WOMEN = /\bwomen s\b|\bwomen\b|\bwbb\b|\bncaaw\b|\bncaa ?w\b|\bncaawbb\b/;
  // Not a men's basketball game: another sport, a women's game, football.
  var NOT_CBB = /\bncaa ?h\b|\bncaah\b|\bhockey|baseball|softball|volleyball|soccer|lacrosse|wrestling|gymnastics|swimming|tennis|\bgolf/;
  // College football, and the other sports a school plays (a basketball game of your school isn't one).
  var CFB = /\bncaaf\b|college football|ncaa (?:football|fb)\b|\bcfb\b|\bcfp\b|\bfbs\b|\bfcs\b|\b(?!super |pro |puppy )\w+ bowl\b/;
  var OTHER = /\bncaa ?[bmwh]\b|\bncaa(?:b|m|w|bb|mb|wb|h)\b|basketball|hoops|\bhockey|baseball|softball|volleyball|soccer|lacrosse|wrestling|gymnastics|swimming|tennis|\bgolf|\bwomen s\b|\bwbb\b|\bmbb\b|march madness|final four/;
  var NOT_BEFORE = /(?:^| )(?:north|south|east|west|central|northern|southern|eastern|western|northeastern|southeastern|northwestern|southwestern|southeast|northwest|southwest|new|middle|little|upper)$/;
  var NOT_AFTER = /^(?:state|st|tech|a and m|southern|christian|baptist|pine|valley|wesleyan|lutheran|international|atlantic|poly|mines|central|northern|western|eastern|methodist|tennessee|martin|chattanooga|monroe|lafayette|pacific)(?: |$)/;
  // Words that put a name in a league: "NHL", "Hockey".  Football and soccer stay out (they mean both).
  var CRICKET_WORDS = /cricket|\btest\b|\bodi\b|\bt20i?\b|\bipl\b|big bash|\bbbl\b|\bpsl\b|the hundred|\bsa20\b|\bilt20\b|\bcpl\b|\bwpl\b/;
  /* Soccer (normalised text: lower case, no accents, words between spaces).  The competitions, "soccer" in several
     languages, and the words European guides put before a fixture (Jornada, Giornata, Spieltag).  "Football" alone
     doesn't say it, except for national teams (NATION_WORDS), where American football has none. */
  var SOCCER_WORDS = /soccer|futbol|fussball|fusball|calcio|voetbal|futebol|premier league|\bepl\b|\befl\b|la ?liga|bundesliga|serie a\b|ligue 1|eredivisie|primeira liga|liga portugal|super lig|champions league|europa league|conference league|ligue des champions|liga de campeones|\buefa\b|\bucl\b|\buel\b|fa cup|carabao|copa del rey|dfb pokal|coppa italia|coupe de france|taca de portugal|\bfifa\b|jornada|giornata|spieltag|matchday|clasico/;
  var NATION_WORDS = new RegExp(SOCCER_WORDS.source + '|\\bfootball\\b|friendl|qualif|world cup|\\beuro 20\\d\\d\\b|\\beuros\\b|copa america|nations league|afcon|africa cup|gold cup|asian cup|\\bwcq\\b');
  // Not a soccer match: another sport with the same names (Real Madrid and Barcelona play basketball, "England v Wales" rugby), a game, or a youth or reserve side.
  var NOT_SOCCER = /basketball|baloncesto|\bbasket\b|euroleague|\bacb\b|handball|balonmano|futsal|hockey|volleyball|voleibol|rugby|six nations|cricket|\btest\b|\bodi\b|\bt20|tennis|water polo|beach|esports|efootball|\bfifa 2\d\b|\bea fc\b|american football|\bnfl\b|ncaa|college|nascar|grand prix|formula|motogp|le mans 24|24 hours|darts|snooker|\bgolf|cycling|boxing|\bufc\b|wrestling|castilla|\bjong\b|reserves?\b|primavera|juvenil|academy|\bu ?(1[5-9]|2[0-3])\b/;
  // A programme about a match, not the match ("Resumen: Espanyol - Celta"), in the languages European guides use.
  var SOCCER_SHOW = / (highlights|resumen|resumenes|resume|reprise|repeticion|replay|review|preview|previa|magazine|goles|goals|noticias|news|sintesi|zusammenfassung|samenvatting|ozet|melhores momentos) /;
  // A women's match: only the women's national team's (My teams has no women's clubs).
  var WOMEN_WORDS = / (women|womens|woman|ladies|femenino|femenina|femminile|frauen|feminine|feminin|wsl|nwsl|wwc|uswnt|lionesses) |liga f /;
  var LEAGUE_WORDS = { cricket: CRICKET_WORDS, soccer: SOCCER_WORDS, nations: NATION_WORDS, f1: /formula (1|one)|\bf1\b|grand prix/, nfl: /\bnfl\b|sunday ticket|red ?zone/, nba: /\bnba\b|league pass/, nhl: /\bnhl\b|hockey|center ice/, mlb: /\bmlb\b|baseball|extra innings/, wnba: /\bwnba\b/, mls: /\bmls\b|season pass/, ncaaf: CFB, ncaab: CBB };

  // "WPG VS CAR", "WPG vs. CAR", "WPG @ CAR": two abbreviations facing each other.
  var MATCHUP = /\b([A-Z]{2,4})(?:\s+(?:[Vv][Ss]?\.?|AT|at)\s+|\s*@\s*)([A-Z]{2,4})\b/;
  function norm(s) {
    return ' ' + String(s || '').toLowerCase().replace(/[àáâäã]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[ç]/g, 'c')
      .replace(/[íìîï]/g, 'i').replace(/[óòôöõø]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ñ/g, 'n').replace(/[şș]/g, 's').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/&/g, ' and ')
      .replace(/\bst\.?\s/g, 'st ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  }

  var ALL = [], BY_ID = {}, BY_EID = {}, NICKS = {};      // nickname -> [team]
  var SCHOOLS = [], SCHOOL_T = {};           // [' michigan state ', [its teams]], longest first
  LEAGUES.forEach(function (lg) {
    DATA[lg[0]].forEach(function (r) {
      var t = { id: lg[0] + ':' + (r[5] || r[0].toLowerCase()), league: lg[0], abbr: r[0], name: r[1], nicks: r[2].split(','), full: (/ /.test(r[1]) ? [norm(r[1])] : []).concat(r[3] ? r[3].split(',').map(norm) : []) };
      if (r[5]) { t.eid = r[5]; t.comp = r[6]; t.women = !!r[7]; BY_EID[lg[0] + '|' + r[5]] = t; }      // soccer: ESPN's id, the league or region
      t.short = t.nicks[0];
      t.nk = t.nicks.map(norm);
      if (r[4]) {                                // a school: by its name, never its nickname alone
        t.short = r[4][0]; t.nk = []; t.schools = r[4].map(norm);
        t.schools.forEach(function (n) { if (!SCHOOL_T[n]) SCHOOLS.push([n, SCHOOL_T[n] = []]); SCHOOL_T[n].push(t); });
      }
      ALL.push(t); BY_ID[t.id] = t;
      t.nk.forEach(function (n) { (NICKS[n] || (NICKS[n] = [])).push(t); });
    });
  });
  SCHOOLS.sort(function (a, b) { return b[0].length - a[0].length; });

  function S() { return Store.settings; }
  function mine() { var s = S(); if (!Array.isArray(s.myTeams)) s.myTeams = []; return s.myTeams; }
  function follows(id) { return mine().indexOf(id) >= 0; }
  function followed() { return mine().map(function (id) { return BY_ID[id]; }).filter(Boolean); }
  // Keep missing clubs out of game matching.  Settings still needs their saved ids to offer Unfollow.
  function missingClubs() {
    return mine().filter(function (id) { return typeof id === 'string' && /^soccer:\d+$/.test(id) && !BY_ID[id]; }).map(function (id) {
      var eid = id.slice(7);
      return { id: id, eid: eid, name: FORMER_CLUBS[eid] };
    });
  }
  function hasTeams() { return mine().some(function (id) { return !!BY_ID[id]; }); }
  function groupOn() { return S().teamsGroup !== false && hasTeams(); }
  function remindOn() { return !!S().teamsRemind && hasTeams(); }
  function ahead() { return (+S().teamsAhead || 6) * 3600e3; }

  /* Which of the given teams a text names.  From real providers' lists:
     - Full names always count ("Detroit Lions", "LA Clippers").
     - A nickname ("Red Wings", "Kings") needs the league: a league word in the text or its context (the
       channel and group names: "NHL", "Hockey"), or another team of that league ("Heat at Magic").  So
       "Magic Mike" is never a game.  And it must stand alone: "Parkland Rangers", "Brandon Wheat Kings"
       and "Providence Bruins" are other teams.
     - A city alone ("NHL: Winnipeg vs Carolina") counts with the league named and two of its teams there,
       when only one team of that league has that city.
     - Abbreviations ("WPG VS CAR") count only in event titles, with the league in the context.
     - Junior, minor and youth hockey and the like ("U15", "AAA", "OJHL", "flohockey") only by full name. */
  var CODES = { cricket: CRICKET_WORDS, soccer: SOCCER_WORDS, nations: NATION_WORDS, f1: /formula (1|one)|\bf1\b|grand prix/, nfl: /\bnfl\b|sunday ticket|red ?zone/, nba: /\bnba\b|league pass/, nhl: /\bnhl\b|center ice/, mlb: /\bmlb\b|extra innings/, wnba: /\bwnba\b/, mls: /\bmls\b|major league soccer/, ncaaf: CFB, ncaab: CBB };
  var MINOR = /u(?:[89]|1\d|2[01])\b|\baaa\b|\d+aaa\b|\b(?:ojhl|ahl|echl|ohl|whl|qmjhl|bchl|ajhl|sjhl|mjhl|nahl|ushl|nwhl|pwhl|sphl|fphl|junior|jr|midget|bantam|minor|youth|college|ncaa\w*|flohockey|flo ?sports|g ?league|nbl|cfl|xfl|ufl|usl|nwsl)\b/i;
  var BEFORE_OK = /^(vs|v|at|and|the|versus|vs\.|nfl|nba|nhl|mlb|wnba|mls|hockey|football|basketball|baseball|soccer|game|live|watch|preview|pregame|postgame|replay|on|in|night|day|sunday|monday|tuesday|wednesday|thursday|friday|saturday|tonight|today|pass|ticket|gegen|contra|contre|tegen|karsi|directo|diretta|vivo|direct)$/i;
  function esc(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  // City words: the full name less the nickname ("winnipeg"), or for clubs less FC, SC, United ("atlanta").
  ALL.forEach(function (x) {
    if (x.schools) { x.city = ''; x.words = {}; x.rx = []; return; }
    var f = x.full[0] ? x.full[0].trim() : '', n = x.nk[0].trim();
    var city = f && f.slice(-n.length) === n ? f.slice(0, f.length - n.length).trim() : f;
    if (x.league === 'mls') city = (' ' + (city || f) + ' ').replace(/ (fc|sc|cf|united|city|inter|real|sporting|club de foot) /g, ' ').replace(/\s+/g, ' ').trim();
    x.city = x.eid ? '' : city;                // a soccer club or country by its name only: "London", "Madrid" are no team
    x.words = {};
    x.full.concat(x.nk).forEach(function (w) { w.trim().split(' ').forEach(function (y) { x.words[y] = 1; }); });
    x.rx = x.nicks.map(function (nk) { return new RegExp('(^|[^A-Za-z0-9])(' + esc(nk).replace(/\s+/g, '\\s+') + ')(?![A-Za-z0-9])', 'gi'); });
  });
  var CITY_N = {};
  ALL.forEach(function (x) { if (x.city) CITY_N[x.league + '|' + x.city] = (CITY_N[x.league + '|' + x.city] || 0) + 1; });
  /* Teams by the words of their names, nicknames and cities: named() looks only at the teams with a word in the
     text, not at every team of every league for every programme (it held the remote up at each start). */
  var BY_WORD = {};
  ALL.forEach(function (x) {
    x.full.concat(x.nk, x.city ? [x.city] : [], x.schools || []).forEach(function (w) { w.trim().split(' ').forEach(function (y) { if (y) { var l = BY_WORD[y] || (BY_WORD[y] = []); if (l[l.length - 1] !== x) l.push(x); } }); });
  });
  /* Teams by abbreviation ("DET"), and each team's place in ALL: named() asked about every team of every league
     with each programme only to find the few its words had flagged, a second of every look through the guide on
     a TV box.  With ALL it now looks at the flagged teams and those whose abbreviation is in the text, in ALL's
     order. */
  // Broadcasters also use MUN and MCI for Manchester United and City.  Keep ESPN's MAN and MNC too.
  var CLUB_CODES = { 'soccer:360': 'MUN', 'soccer:382': 'MCI' }, BY_ABBR = {};
  ALL.forEach(function (x, i) {
    x._i = i;
    (BY_ABBR[x.abbr] || (BY_ABBR[x.abbr] = [])).push(x);
    var alt = CLUB_CODES[x.id];
    if (alt && alt !== x.abbr) (BY_ABBR[alt] || (BY_ABBR[alt] = [])).push(x);
  });
  // The event title comes before the channel and group.  A European cup has no single domestic league.
  function clubCompetition(text) {
    var m = /\b(?:(epl|premier league|la ?liga|serie a|bundesliga|ligue 1|eredivisie|primeira liga|liga portugal|super lig)|champions league|europa league|conference league|ligue des champions|liga de campeones|ucl|uel)\b/.exec(text);
    if (!m) return '';
    if (!m[1]) return 'cup';
    if (m[1] === 'premier league') return 'epl';
    if (m[1] === 'primeira liga' || m[1] === 'liga portugal') return 'primeira';
    return m[1].replace(' ', '');
  }
  // BRE is Brentford or Brest.  Without a league to tell them apart, leave the club unknown.
  function clubByCode(code, comp) {
    var clubs = (BY_ABBR[code] || []).filter(function (x) { return x.league === 'soccer' && (!comp || comp === 'cup' || x.comp === comp); });
    return clubs.length === 1 ? clubs[0] : null;
  }
  var flagged = [];
  // A nickname that stands alone in the original text: not "Parkland Rangers".
  function nickAlone(x, text) {
    for (var i = 0; i < x.rx.length; i++) {
      var rx = x.rx[i], m;
      rx.lastIndex = 0;
      while ((m = rx.exec(text))) {
        var before = text.slice(0, m.index + m[1].length), w = /([A-Za-z][A-Za-z.'\u2019-]*)\s+$/.exec(before);
        if (!w || BEFORE_OK.test(w[1]) || x.words[w[1].toLowerCase().replace(/[^a-z0-9]/g, '')]) return true;
      }
    }
    return false;
  }
  // named()'s teams out of ALL that can be named: the flagged ones and those whose abbreviation is in up, in ALL's order.
  function mayHit(up) {
    var out = [], had = {};
    flagged.forEach(function (x) { if (!had[x.id]) { had[x.id] = 1; out.push(x); } });     // a school can be flagged twice
    if (up) up.split(' ').forEach(function (w) { (BY_ABBR[w] || []).forEach(function (x) { if (!had[x.id]) { had[x.id] = 1; out.push(x); } }); });
    return out.sort(function (a, b) { return a._i - b._i; });
  }
  /* named() over ALL, kept by text, context and abbrs: the guide repeats a title on a channel day after day, and
     each look through it asked again.  The hits' _tag and _full (oneSide() and games() read them right after)
     are kept with them.  Let go every ten minutes (season() follows the date) or past 20,000. */
  var namedMemo = {}, namedN = 0, namedAt = 0;
  function named(text, ctx, teams, abbrs) {
    if (teams !== ALL) return named1(text, ctx, teams, abbrs);
    var now = Date.now(), key = String(text || '') + '\u0001' + String(ctx || '') + '\u0001' + (abbrs ? 1 : 0), m;
    if (namedN > 20000 || now - namedAt > 600000) { namedMemo = {}; namedN = 0; namedAt = now; }
    if ((m = namedMemo[key])) {
      flagged.forEach(function (x) { x._school = x._full = x._nick = x._city = 0; });
      flagged = m.hits.slice();
      m.hits.forEach(function (x, i) { x._tag = m.f[i][0]; x._full = m.f[i][1]; });
      return m.hits.slice();
    }
    var hits = named1(text, ctx, teams, abbrs);
    namedMemo[key] = { hits: hits.slice(), f: hits.map(function (x) { return [x._tag, x._full]; }) }; namedN++;
    return hits;
  }
  // named()'s work: the teams of the given list a text names.
  function named1(text, ctx, teams, abbrs) {
    text = String(text || '');
    var t = norm(text), cn = norm(ctx || ''), c = cn + t, hits = [], code = {}, word = {}, k;
    var minor = MINOR.test(text + ' ' + (ctx || ''));
    for (k in LEAGUE_WORDS) if (LEAGUE_WORDS[k].test(c)) word[k] = 1;
    for (k in CODES) if (CODES[k].test(c)) code[k] = 1;
    var seen = {}, seenCity = {};                    // league -> teams of it named in the text
    function note(m, team) { (m[team.league] || (m[team.league] = {}))[team.id] = 1; }
    // College football: not when the text (or, if it doesn't say football, the channel) is another sport.
    var tn = t, other = OTHER.test(tn) || (!CFB.test(tn) && OTHER.test(cn)), rest = t;
    /* Basketball the same way: not a women's game, another sport or football (in the text, or in the channel
       when the text doesn't say basketball). */
    var bb = CBB.test(c) || (/basketball|hoops/.test(c) && !WOMEN.test(c)), otherB = WOMEN.test(tn) || NOT_CBB.test(tn) || CFB.test(tn) ||
      (!CBB.test(tn) && !/basketball/.test(tn) && (WOMEN.test(cn) || NOT_CBB.test(cn) || CFB.test(cn)));
    var tagged = { ncaaf: CFB.test(c), ncaab: bb }, no = { ncaaf: other, ncaab: otherB };
    /* A school's full name says nothing of the sport: "Marquette Golden Eagles vs Michigan Wolverines" on a
       FOX ONE event channel was basketball (Marquette has no football team).  Without football in the text or
       the channel, a school counts only against another FBS school during the football season (issue: a
       basketball game as a football reminder).  College basketball works the same, in its own season.  The
       sport's tag is kept for oneSide(). */
    flagged.forEach(function (x) { x._school = x._full = x._nick = x._city = 0; });
    flagged = [];
    var cand = [], had = {};
    t.split(' ').forEach(function (y) { (BY_WORD[y] || []).forEach(function (x) { if (!had[x.id]) { had[x.id] = 1; cand.push(x); } }); });
    cand.forEach(function (x) {
      flagged.push(x);
      x._school = 0;
      if (x.schools) {
        x._full = x._nick = x._city = 0; x._tag = tagged[x.league];
        if (!no[x.league] && x.full.some(function (f) { return t.indexOf(f) >= 0; })) { x._full = 1; note(seen, x); note(seenCity, x); }
        return;
      }
      x._full = x.full.some(function (f) { return t.indexOf(f) >= 0; }) ? 1 : 0;
      if (x._full) x.full.forEach(function (f) { rest = rest.split(f).join(' # '); });    // "Kansas City Chiefs" names no Kansas
      x._nick = !minor && !x._full && x.nk.some(function (n) { return t.indexOf(n) >= 0; }) && nickAlone(x, text) ? 1 : 0;
      x._city = !minor && !x._full && !x._nick && x.city && CITY_N[x.league + '|' + x.city] === 1 && t.indexOf(' ' + x.city + ' ') >= 0 ? 1 : 0;
      if (x._full || x._nick) note(seen, x);
      if (x._full || x._nick || x._city) note(seenCity, x);
    });
    /* A school by its name, where it's college football: "College Football: Alabama at LSU".  The longest
       name first, so "Michigan State" isn't Michigan too. */
    if ((tagged.ncaaf && !other) || (tagged.ncaab && !otherB)) for (var si = 0; si < SCHOOLS.length; si++) {
      var sn = SCHOOLS[si][0], sxs = SCHOOLS[si][1], at = rest.indexOf(sn);
      if (at < 0) continue;
      var parts = rest.split(sn), own = false;
      // Another school with that name in it: "Central Connecticut", "Alabama State", "Arkansas Pine Bluff".
      for (var pi = 0; pi < parts.length - 1; pi++) if (!NOT_BEFORE.test(parts[pi]) && !NOT_AFTER.test(parts[pi + 1])) own = true;
      rest = parts.join(' # ');
      if (own) sxs.forEach(function (sx) { if (tagged[sx.league] && !no[sx.league] && !sx._full) { sx._school = 1; flagged.push(sx); note(seen, sx); note(seenCity, sx); } });
    }
    function n(m, l) { return m[l] ? Object.keys(m[l]).length : 0; }
    var up = abbrs ? ' ' + text.replace(/[^A-Za-z0-9]+/g, ' ') + ' ' : '';
    var pair = abbrs && !minor && MATCHUP.exec(text), comp, left, right;
    if (pair && word.soccer) {
      comp = clubCompetition(t + cn);
      left = clubByCode(pair[1], comp);
      right = clubByCode(pair[2], comp);
    }
    teams = teams === ALL ? mayHit(up) : teams;
    teams.forEach(function (x) {
      var l = x.league, hit = (x._full && (!x.schools || x._tag || (n(seen, l) >= 2 && season(l)))) || x._school ||
        (x._nick && (word[l] || n(seen, l) >= 2)) ||
        (x._city && (code[l] || n(seen, l) >= 1) && n(seenCity, l) >= 2);
      if (!hit && pair && word[l]) {
        if (l === 'soccer') hit = x === left || x === right;
        else if (l !== 'nations' || !comp) hit = up.indexOf(' ' + x.abbr + ' ') >= 0;
      }
      // Cricket: only with a cricket word (not rugby's Australia v England), and the women's side only for a women's match.
      if (hit && l === 'cricket' && (!word.cricket || / women /.test(t) !== / women /.test(' ' + x.name.toLowerCase() + ' '))) hit = 0;
      if (hit && x.eid && !soccerOk(x, l, word, n(seen, l), minor, t, c)) hit = 0;
      if (hit) hits.push(x);
    });
    return nationsApart(hits, t);
  }

  /* Soccer's own rules, on top of the ones above.  A club, even by its full name ("Manchester United" is also a
     documentary), needs the competition or a second club in the listing: "Arsenal v Chelsea", "LaLiga: Real Madrid".
     A national team needs a football word ("Friendly: Germany v France"), since rugby and cricket have the same
     sides.  Never another sport (EuroLeague's Real Madrid v Barcelona), a youth or reserve side, and a women's
     match only for the women's national team. */
  function soccerOk(x, l, word, named, minor, t, c) {
    if (minor || NOT_SOCCER.test(c) || SOCCER_SHOW.test(t)) return false;
    var women = WOMEN_WORDS.test(t) || WOMEN_WORDS.test(c);
    if (l === 'nations') return !!word.nations && women === !!x.women;
    return !women && (!!word.soccer || named >= 2);
  }
  /* Mask longer country names before looking for the shorter one on its own.  "Guinea-Bissau v Guinea"
     names both teams, but "Guinea-Bissau v Equatorial Guinea" doesn't name Guinea separately. */
  function nationsApart(hits, t) {
    var ns = hits.filter(function (x) { return x.league === 'nations'; });
    if (ns.length < 2) return hits;
    return hits.filter(function (x) {
      if (x.league !== 'nations') return true;
      var me = x.nk[0], rest = t;
      ns.forEach(function (y) {
        if (y === x || y.women !== x.women) return;
        y.full.concat(y.nk).forEach(function (name) {
          if (name.length > me.length && name.indexOf(me) >= 0) rest = rest.split(name).join(' # ');
        });
      });
      return rest === t || rest.indexOf(me) >= 0;
    });
  }

  /* Team channels: a channel whose whole name, less the league, country and quality tags, is a team
     ("NFL | DETROIT LIONS", "USA NHL Carolina Hurricanes", "Detroit Red Wings HD").  Built once per list. */
  var TAGS = /\b(usa|us|ca|uk|nfl|nba|nhl|mlb|wnba|mls|ncaaf|ncaab|ncaam|ncaa|cfb|cbb|hd|fhd|uhd|sd|4k|hevc|raw|backup|tv|team|teams|network|live|east|west)\b/g;
  var chanCache = null;
  // The channels My teams looks through: every playlist mixed into it (library.js mixList).
  function looked() { return Library.mixList ? Library.mixList('teams') : Library.data.channels; }
  // Which channels are a team's own (a regional sports network by its full name), kept per channel list.
  function teamChannels() {
    var chans = looked();
    if (chanCache && chanCache.of === chans) return chanCache.map;
    var full = {}, map = {}, gname = {};
    ALL.forEach(function (x) { x.full.forEach(function (f) { (full[f.trim()] || (full[f.trim()] = [])).push(x); }); });
    Library.data.groups.forEach(function (g) { gname[g.id] = g.name; });
    for (var i = 0; i < chans.length; i++) {
      var n = norm(chans[i].n).replace(TAGS, ' ').replace(/\s+/g, ' ').trim(), l = full[n];
      if (!l) continue;
      // The league or sport has to show in the name or the group: a "Chicago Fire" channel of the TV
      // series is no football club.
      var tag = norm(chans[i].n + ' | ' + (gname[chans[i].g] || ''));
      // No country has a channel of its own here ("South Africa" is a news channel's name as much as a team's).
      l = l.filter(function (x) { return x.league !== 'nations' && (LEAGUE_WORDS[x.league].test(tag) || /\b(sports?|teams?)\b/.test(tag)); });
      if (!l.length) continue;
      // A school's own channel ("Sports | Michigan State Spartans") is its channel in each sport it fits.
      var named = l.filter(function (x) { return LEAGUE_WORDS[x.league].test(tag); });
      (l[0].schools ? (named.length ? named : l.filter(function (x) { return x.schools; })) : [l[0]]).forEach(function (x) { (map[x.id] || (map[x.id] = [])).push(chans[i]); });
    }
    chanCache = { of: chans, map: map };
    return map;
  }
  // Only for our own labels, in the language of the screen asking.  I18n.t also puts Football in Search settings.
  function soccerText(text) {
    if (!S().useFootball || I18n.lang() !== 'en') return text;
    return text.replace('Soccer', I18n.t('Football')).replace('soccer', 'football');
  }
  // Leagues in this playlist: ones with team channels or a group named for them.  For the picker.
  function leagues() {
    var tc = teamChannels(), out = [];
    var names = norm(Library.data.groups.map(function (g) { return g.name; }).join(' | '));
    if (!chanCache.named) {                      // league codes in channel names ("Major League Soccer: ...")
      var chans = looked(), got = {}, left = LEAGUES.length;
      for (var i = 0; i < chans.length && left; i++) {
        var n = norm(chans[i].n);
        for (var k in CODES) if (!got[k] && CODES[k].test(n)) { got[k] = 1; left--; }
      }
      chanCache.named = got;
    }
    LEAGUES.forEach(function (lg) {
      if (lg[0] === 'nations') return;             // listed inside Soccer (Settings > Sports > Soccer > National teams)
      var own = DATA[lg[0]].filter(function (r) { return tc[lg[0] + ':' + r[0].toLowerCase()]; }).length;
      // Cricket and Formula 1 always: their matches and sessions come from ESPN, whatever the playlist calls its channels.
      if (own || lg[0] === 'cricket' || lg[0] === 'f1' || lg[0] === 'soccer' || new RegExp(' ' + lg[0] + ' ').test(names) || CODES[lg[0]].test(names) || chanCache.named[lg[0]]) out.push({ id: lg[0], name: lg[0] === 'soccer' ? soccerText(lg[1]) : lg[1], own: own });
    });
    return out;
  }
  function inLeague(lg) { return ALL.filter(function (x) { return x.league === lg; }); }
  // Soccer's clubs of one league (comp: 'epl'), or the national teams of one region ('uefa', 'w' for the women's).
  function inGroup(lg, comp) { return ALL.filter(function (x) { return x.league === lg && x.comp === comp; }); }
  // Where a team plays, for a row under its name: "Premier League", "National team", "NHL".
  function placeOf(x) {
    if (!x) return '';
    if (x.league === 'nations') return x.women ? 'Women\'s national team' : 'National team';
    if (x.league === 'soccer') { var c = SOCCER_COMPS.filter(function (r) { return r[0] === x.comp; })[0]; return c && x.comp !== 'europe' ? c[1] : soccerText('Soccer'); }
    return x.league.toUpperCase();
  }
  function hasChannel(id) { return !!teamChannels()[id]; }

  // In the lists somewhere (a local station in your own "Local channels" group counts).
  function shown(c) { return Library.shownAnywhere ? Library.shownAnywhere(c) : !(Store.edits.hiddenChannels[c.k] || Store.edits.hiddenGroups[c.g]); }

  /* Games of the followed teams on now or starting within the hours given: [{ c, p, team }].  Every
     channel showing a game (a league pass, a sports network, the other team's feed), so one that doesn't
     work has others next to it; one: just one channel per game (a Favorite, else the first found), for
     reminders.  Games on now first, then by start, a game's channels together. */
  /* A game from another season, shown again: "MLB: Orioles Classics: 1996: Orioles vs. Tigers" (a reminder for it was
     set in November).  "Classic(s)" or a year two or more before this one. */
  function oldGame(t) {
    if (/\bclassics?\b/i.test(t || '')) return true;
    var m = /\b(19[3-9]\d|20\d\d)\b/.exec(t || '');
    return !!m && +m[1] < new Date().getFullYear() - 1;
  }
  /* Listings ESPN's schedule rules out (Sports.all): "NHL Hockey: Islanders at Red Wings" at noon the day after
     the game was played (a replay on MSG with no replay flag) went into My teams.  Only for a team whose games ESPN
     has within three days of the listing, so a stretch it hasn't read (or a league it doesn't cover) keeps the
     guide's word; a listing within three hours of one of the team's games is that game. */
  function notOnEspn(list) {
    var all = espnAll();
    if (!all.length) return list;
    var byTeam = espnByTeam(all);
    return list.filter(function (g) {
      var e = espnSays(g.team, g.p.s, byTeam);
      if (e && e !== true) g.espn = e;
      // ESPN can't tell, and the listing starts between midnight and 5 AM: the overnight replay, not the game (a
      // "College Football" at 12 AM on FOX Sports 2 the night after the season ended).
      if (e === true && overnight(g.p.s, g.team)) return false;
      return !!e;
    });
  }
  /* Between midnight and 5 AM on the TV's clock, when hardly any game a team plays starts; for the North American
     leagues until 9 AM (a "College Football" on FOX Sports 1 at 7 AM is last night's game again).  Soccer, cricket and
     Formula 1 start early for real, so they keep 5 AM. */
  var EARLY_US = /^(nfl|ncaaf|nba|ncaab|ncaaw|wnba|nhl|mlb|mls)$/;
  function overnight(s, team) { var h = new Date(s).getHours(); return h >= 0 && h < (team && EARLY_US.test(String(team.league || '')) ? 9 : 5); }
  function espnByTeam(all) {
    var byTeam = {};
    all.forEach(function (g) {
      g.teams.forEach(function (t) { if (t.id) (byTeam[t.id] = byTeam[t.id] || []).push(g); });
      if (g.session) (byTeam[F1] = byTeam[F1] || []).push(g);         // a race weekend's session is Formula 1's
    });
    return byTeam;
  }
  /* Formula 1's sessions you follow (Settings > Sports > Formula 1 sessions, f1Sessions): 'race' the race only,
     'qual' (the default) qualifying, the sprints and the race, 'all' the practices too. */
  var F1 = 'f1:f1';
  function wanted(session) {
    var w = S().f1Sessions || 'qual';
    if (w === 'all') return true;
    if (w === 'race') return session === 'Race';
    return session === 'Race' || session === 'Qualifying' || session === 'Sprint' || session === 'Sprint qualifying';
  }
  /* What ESPN says of a team's game starting at s: the ESPN game it is (within three hours), true when ESPN can't
     tell (that day not read, a league it doesn't cover), false when it rules it out: it has that team's games
     within three days but none then, or that day's scoreboard read with no game for the team (the replay the
     morning after, before the days around were read). */
  function espnSays(team, s, byTeam) {
    if (!team) return true;
    var mine = byTeam[team.id] || [], best = null, near = false;
    mine.forEach(function (e) {
      var d = Math.abs(e.s - s);
      if (d < 3 * 86400e3) near = true;
      if (d < 3 * 3600e3 && (!best || d < Math.abs(best.s - s))) best = e;
    });
    if (best && best.tbd) return true;               // ESPN knows the day but not the time: the guide's time stands
    if (best) return best;
    /* A soccer team plays several competitions (a league, cups, Europe, qualifiers) and Sports reads only the ones it
       shows: its league game on Saturday doesn't rule out a cup tie on Wednesday. */
    if (near && !team.eid) return false;
    return typeof Sports !== 'undefined' && Sports.covered && Sports.covered(team.league, s) ? false : true;
  }
  // ESPN's games as the Sports screen has read them (Sports.all), or none.
  function espnAll() {
    if (typeof Sports === 'undefined' || !Sports.all) return [];
    try { return Sports.all() || []; } catch (e) { return []; }
  }
  // ESPN's games on now or still to come before far (gone: the earliest end still counted), finals left out.
  function espnGames(gone, far) {
    if (typeof Sports === 'undefined' || !Sports.netChannels) return [];
    // A game ESPN has only the day of (tbd: midnight Eastern stands in for its time) gets no channels or reminder yet.
    return espnAll().filter(function (g) { return !g.tbd && g.state !== 'post' && g.s + 3 * 3600e3 > gone && g.s <= far && (g.teams.length === 2 || (g.session && follows(F1) && wanted(g.session))); });
  }
  /* The ESPN game a channel's listing is (My teams): its teams with scores and records, state and clock, and
     its real start.  null when ESPN has none for it. */
  function espnOf(c, p) {
    if (!c || !p) return null;
    list();                                          // My teams' own list, worked out already (no new search)
    var e = listCache && listCache.espn ? listCache.espn[c.k] : null;
    // Only the programme the game is in: it starts within ten minutes of ESPN's start, or runs through it (not the
    // pregame show before it, which ended as the game began).
    return e && e.s >= p.s - 10 * 60000 && e.s < p.e ? e : null;
  }
  /* ids: these teams instead of the ones you follow (the Sports screen: every team playing today). */
  /* late: also listings that ended this long ago (ms), for Sports: a game in overtime outlives its listing ("College
     Football" until 7:00 on a local station while the game goes on), and the channel is still the game's. */
  function games(within, one, ids, late) {
    var teams = ids ? ids.map(function (id) { return BY_ID[id]; }).filter(Boolean) : followed(), now = Date.now(), gone = now - (late || 0), to = now + (within || ahead()), out = [], seen = {}, mineIds = {};
    if (!teams.length || !Library.data.channels.length) return out;
    teams.forEach(function (x) { mineIds[x.id] = 1; });
    /* Followed teams in a game: two teams of one league named ("Minnesota Vikings at Detroit Lions",
       "WPG VS CAR"), so a team's magazine show, a pregame show or "Future events for the Detroit Tigers
       not found yet" isn't one. */
    function playing(text, ctx, abbrs, title) {
      if (!text || NOGAME.test(title || text)) return [];
      var hits = named(text, ctx, ALL, abbrs), by = {}, ids = {};
      hits.forEach(function (x) { by[x.league] = (by[x.league] || 0) + 1; (ids[x.league] || (ids[x.league] = [])).push(x.id); });
      lastVs = {}; lastAll = hits;
      Object.keys(ids).forEach(function (l) { lastVs[l] = ids[l].sort().join('/'); });
      return hits.filter(function (x) { return mineIds[x.id] && (by[x.league] >= 2 || oneSide(x, by, text)); });
    }
    var gname = {};
    Library.data.groups.forEach(function (g) { gname[g.id] = g.name; });
    var tc = teamChannels(), whose = {}, lastVs = {}, lastAll = [], curTag = '';
    /* College games that don't say their sport ("Purdue Boilermakers vs Michigan State Spartans" on a FOX ONE
       event channel, a Friday basketball game, was in My teams for Michigan State football).  The school's
       other games this week decide (sportOf, below), so the guide is looked through a week ahead when a school
       is followed, whatever the window.  curTag: the sport the listing names, 'f', 'b' or ''. */
    var schools = teams.some(function (x) { return !!x.schools; }), far = schools ? Math.max(to, now + 7 * 86400e3) : to, proof = {};
    var tags = {};
    function tagOf(text) { return tags[text] != null ? tags[text] : (tags[text] = tagOf1(text)); }
    function tagOf1(text) { var t = norm(text); return CFB.test(t) ? 'f' : CBB.test(t) || (/basketball|hoops/.test(t) && !WOMEN.test(t)) ? 'b' : ''; }
    function pairOf(x) { return (lastVs[x.league] || '').replace(/ncaa[fb]:/g, ''); }
    function prove(s) {
      var did = {};
      lastAll.forEach(function (x) { if (x.schools && !did[x.abbr]) { did[x.abbr] = 1; (proof[x.abbr] || (proof[x.abbr] = [])).push({ s: s, pair: pairOf(x), tag: curTag }); } });
    }
    Object.keys(tc).forEach(function (id) { tc[id].forEach(function (c) { (whose[c.k] || (whose[c.k] = [])).push(id); }); });
    function theirs(k) { return whose[k] && !whose[k].some(function (id) { return mineIds[id]; }); }
    /* Notes one guide listing as a game of one of your teams when it is one (not a filler block, not the other team's
       own channel), for the team's reminders. */
    function take(c, p, team) {
      if (!c || !shown(c) || !p.t || p.e <= gone || p.s > to) return;
      /* A reminder never comes from a listing longer than a game can be: an event channel's filler block, "NHL 9 -
         Next: Wed Nov 25, 7:30 PM EST" from midnight, named the game only through the channel's name. */
      if (one && p.e - p.s > LONGEST) return;
      // Another team's own channel (the opponent's) shows the same game: yours is enough.
      if (theirs(c.k)) return;
      if (!one) {
        var key = c.k + '|' + team.id;
        if (seen[key]) return;
        seen[key] = { c: c, p: p, team: team, pair: pairOf(team), tag: curTag };
        out.push(seen[key]);
        return;
      }
      /* For reminders, one per game: the same two teams within 12 hours are one game, however the channels
         write its start ("12:55 PM" on one, "1:00 PM" on another) and whatever airs it again later that night
         (a replay at 2 AM, a channel whose guide is an hour out).  The earliest start is kept, so it's never
         missed, unless more channels agree on another (vote(), below); a Favorite channel for it is preferred. */
      var vs = lastVs[team.league] || '', gk = team.id + '|' + vs, same = null;
      (seen[gk] || (seen[gk] = [])).forEach(function (g) { if (Math.abs(g.p.s - p.s) < SAME_GAME) same = g; });
      /* And whatever the listing says about the opponent: one team's games starting within 90 minutes of each
         other are the same game ("Detroit Lions at Miami Dolphins" on the team's channel and "Live: NFL
         Football" on the local CBS station, both at 1:00).  No league plays a team twice that close, a
         baseball doubleheader included.  The listing that names the game is kept. */
      var tk = 'team|' + team.id;
      if (!same) (seen[tk] || []).forEach(function (g) { if (Math.abs(g.p.s - p.s) < CLOSE) same = g; });
      if (!same) { same = { c: c, p: p, team: team, pair: pairOf(team), tag: curTag, votes: [{ c: c, p: p }] }; seen[gk].push(same); (seen[tk] || (seen[tk] = [])).push(same); out.push(same); return; }
      same.votes.push({ c: c, p: p });
      var named = function (x) { return !!matchup(x.p.t, x.c ? x.c.n : ''); };
      if (Math.abs(p.s - same.p.s) <= 10 * 60000 && !named(same) && named({ c: c, p: p })) { same.c = c; same.p = p; return; }
      if (p.s < same.p.s - 10 * 60000) { same.c = c; same.p = p; }
      else if (Math.abs(p.s - same.p.s) <= 10 * 60000 && Library.isFav(c.k) && !Library.isFav(same.c.k)) same.c = c;
    }
    // Words of every followed team, for a quick first look at each title.
    var words = [];
    teams.forEach(function (x) { words = words.concat(x.full, x.nk, x.city ? [x.city] : [], x.schools || []); });
    // For descriptions, names only: a city ("Detroit") is in every local news programme.
    var dwords = [];
    teams.forEach(function (x) { dwords = dwords.concat(x.full, x.nk).map(function (w) { return w.trim(); }); });
    var quick = new RegExp(words.map(function (w) { return w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'));
    var byEpg = {}, all = looked(), i;
    if (Epg.xml) for (i = 0; i < all.length; i++) { var id = Epg.epgId(all[i]); if (id && (!byEpg[id] || (!shown(byEpg[id]) && shown(all[i])))) byEpg[id] = all[i]; }   // one in the lists, if any
    /* Each title once (the guide repeats them on every channel, every day), and a cheap look at its letters
       before the full one: this ran on every programme at every start and held the remote up for seconds. */
    var pre = new RegExp(words.map(function (w) { var k = w.trim().split(' ').sort(function (a, b) { return b.length - a.length; })[0]; return k === 'and' ? '(?:and|&)' : k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).filter(Boolean).join('|')), looked1 = {}, played = {};
    var fold = function (t) { var l = t.toLowerCase(); return /[^\x00-\x7f]/.test(l) && l.normalize ? l.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : l; };
    Epg.search(function (t) { var v = looked1[t]; if (v === undefined) v = looked1[t] = pre.test(fold(t)) && quick.test(norm(t)); return v; }, 4000, gone).forEach(function (r) {
      var c = Library.find(r.key) || byEpg[r.key], p = r.p;
      if (c && Library.mixed && !Library.mixed(c, 'teams')) c = byEpg[r.key] || null;     // a playlist not mixed into My teams
      // Team channels' "Next game: Lions at Vikings at 11/02/2026 01:00 PM" blocks: the game is at that time.
      if (/^\s*next game/i.test(p.t)) {
        var g = Events.nextGame(p.t);
        if (!g) return;
        p = { s: g.start, e: g.start + 3 * 3600e3, t: g.title, ev: 1 };
      }
      // A replay of a game already played (the guide says it was shown before) isn't the game.
      if (!c || p.e <= gone || p.s > far || p.rp || oldGame(p.t)) return;
      var ctx = c.n + ' | ' + (gname[c.g] || '');
      curTag = tagOf(p.t + ' | ' + ctx);
      // The same title on the same channel (every airing): worked out once.
      var pk = p.t + '\u0001' + ctx, was = played[pk], mineHits;
      if (was) { mineHits = was.h; lastVs = was.vs; lastAll = was.all; }
      else { mineHits = playing(p.t, ctx, false); played[pk] = { h: mineHits, vs: lastVs, all: lastAll }; }
      if (schools) prove(p.s);
      mineHits.forEach(function (x) { take(c, p, x); });
    });
    // Programmes that name the game only in the description ("NFL Football" on a local station).
    descHits(dwords).forEach(function (r) {
      var c = Library.find(r.key) || byEpg[r.key], p = r.p;
      if (c && Library.mixed && !Library.mixed(c, 'teams')) c = byEpg[r.key] || null;     // a playlist not mixed into My teams
      if (!c || p.e <= gone || p.s > to || p.rp || !GAME_TITLE.test(p.t) || /\breplay\b/i.test(p.t) || oldGame(p.t)) return;
      // A description is loose talk: the team by its full name, or the league named ("NFL Football"), so a
      // college game between the Tigers and the Cardinals isn't the Detroit Tigers.
      var ctx = p.t + ' | ' + c.n + ' | ' + (gname[c.g] || '');
      curTag = tagOf(ctx);
      playing(r.d, ctx, false, p.t).forEach(function (x) { if (x._full || CODES[x.league].test(norm(ctx + ' ' + r.d))) take(c, p, x); });
    });
    // Event channels: the game is in the channel name.
    if (Events.onAny ? Events.onAny() : Events.on()) for (i = 0; i < all.length; i++) {
      var c = all[i], ev = Events.of(c);
      if (!ev || ev.end <= now || ev.start > far) continue;
      // Only a time in the name ("Vikings @ Lions 1:00 PM") means today's game.  Long over, the name reads
      // as tomorrow's: a channel the provider hasn't renamed yet, not a game.
      if (ev.guess && ev.start - now > 6 * 3600e3 && new Date(ev.start).getDate() !== new Date(now).getDate()) continue;
      if (!quick.test(norm(ev.title)) && !MATCHUP.test(ev.title)) continue;
      var ectx = c.n + ' | ' + (gname[c.g] || '');
      curTag = tagOf(ev.title + ' | ' + ectx);
      var evHits = playing(ev.title, ectx, true);
      if (schools) prove(ev.start);
      evHits.forEach(function (x) { take(c, { s: ev.start, e: ev.end, t: ev.title, ev: 1 }, x); });
    }
    /* ESPN's schedule for the teams you follow (not the Sports screen's every team, ids): a game the guide doesn't
       name anywhere still gets the channels ESPN says carry it (a national network, ESPN, a regional sports
       network: Sports.netChannels), from its start for three hours. */
    if (!ids) espnGames(gone, far).forEach(function (eg) {
      // A Formula 1 session: on the channels Sports finds for it (the guide naming the session, F1 programmes then).
      if (eg.session) {
        var f1 = mineIds[F1] && BY_ID[F1];
        if (!f1 || out.some(function (g) { return g.team.id === F1 && Math.abs(g.p.s - eg.s) < 30 * 60000; })) return;
        curTag = ''; lastVs = {}; lastVs.f1 = eg.id;
        Sports.channels(eg).slice(0, 3).forEach(function (x) { take(x.c, { s: eg.s, e: eg.s + (eg.session === 'Race' ? 3 : 2) * 3600e3, t: Sports.title(eg), espn: 1 }, f1); });
        return;
      }
      eg.teams.forEach(function (t) {
        var team = mineIds[t.id] && BY_ID[t.id];
        if (!team || out.some(function (g) { return g.team.id === t.id && Math.abs(g.p.s - eg.s) < 3 * 3600e3; })) return;
        var title = eg.teams.map(function (x) { return x.full || x.name; }).join(' at ');          // visitors first
        curTag = ''; lastVs = {}; lastVs[team.league] = eg.teams.map(function (x) { return x.id; }).sort().join('/');
        Sports.netChannels(eg).slice(0, 3).forEach(function (c) { take(c, { s: eg.s, e: eg.s + 3 * 3600e3, t: title, espn: 1 }, team); });
      });
    });
    // A game ESPN doesn't have then, for a team whose schedule it knows around then: a replay or a show about it.
    out = notOnEspn(out);
    if (schools) out = out.filter(function (g) {
      if (!g.team.schools || g.tag) return true;
      return sportOf(g, proof[g.team.abbr] || []) !== (g.team.league === 'ncaab' ? 'f' : 'b');
    });
    if (one) out.forEach(vote);
    // A game: its team and start (to the half hour); its first start orders it.
    var first = {};
    out.forEach(function (g) { g.gk = g.team.id + '|' + Math.round(g.p.s / 2700e3); if (first[g.gk] == null || g.p.s < first[g.gk]) first[g.gk] = g.p.s; });
    /* At most MAX_FEEDS channels a game (a network game is on dozens of local stations): your team's own
       channel, your Favorites and groups and event channels first, then by number.  Yours are all kept. */
    var mineK = {}, per = {};
    if (Library.customGroups) Library.customGroups().forEach(function (g) { g.items.forEach(function (k) { mineK[k] = 1; }); });
    var rank = function (g) { return whose[g.c.k] && !theirs(g.c.k) ? 0 : mineK[g.c.k] ? 1 : g.p.ev ? 2 : 3; };
    if (!one) {
      out.sort(function (a, b) { return rank(a) - rank(b) || a.c.num - b.c.num; });
      out = out.filter(function (g) { per[g.gk] = (per[g.gk] || 0) + 1; return rank(g) <= 1 || per[g.gk] <= MAX_FEEDS; });
    }
    out.sort(function (a, b) {
      var an = first[a.gk] <= now, bn = first[b.gk] <= now;
      return (an === bn ? 0 : an ? -1 : 1) || first[a.gk] - first[b.gk] || (a.gk < b.gk ? -1 : a.gk > b.gk ? 1 : 0) || rank(a) - rank(b) || a.c.num - b.c.num;
    });
    return out;
  }

  /* Channels that disagree on when a game starts: the time most of them give wins (one says 7:00, two say
     8:00: a guide an hour out is the odd one).  Each channel counts once; starts within 10 minutes are one
     time; only times within 2.5 hours of the earliest count (not the replay later that night).  A tie keeps
     the earliest, so it's never missed.  Of the listings at that time: one that names the game, then a
     Favorite, then the earliest. */
  function vote(g) {
    var v = g.votes;
    if (!v || v.length < 3) return;
    var t0 = Math.min.apply(null, v.map(function (x) { return x.p.s; })), groups = [];
    v.forEach(function (x) {
      if (x.p.s - t0 >= 150 * 60000) return;
      var gr = groups.filter(function (y) { return Math.abs(y.s - x.p.s) <= 10 * 60000; })[0];
      if (!gr) groups.push(gr = { s: x.p.s, ks: {}, n: 0, l: [] });
      if (!gr.ks[x.c.k]) { gr.ks[x.c.k] = 1; gr.n++; }
      gr.l.push(x);
    });
    groups.sort(function (a, b) { return b.n - a.n || a.s - b.s; });
    if (groups.length < 2 || groups[0].n === groups[1].n) return;
    var win = groups[0], cur = win.l.filter(function (x) { return x.c === g.c && x.p === g.p; })[0];
    if (cur) return;                                   // what was kept is already at that time
    var pick = win.l.filter(function (x) { return !!matchup(x.p.t, x.c.n); })[0] || win.l.filter(function (x) { return Library.isFav(x.c.k); })[0] ||
      win.l.slice().sort(function (a, b) { return a.p.s - b.p.s; })[0];
    g.c = pick.c; g.p = pick.p;
  }
  var MAX_FEEDS = 8, SAME_GAME = 12 * 3600e3, CLOSE = 90 * 60000;
  /* A title a game goes by when only its description names the teams: the sport last ("MLB Baseball", "Live: NFL
     Football", "Thursday Night Football", "NFL Football on FOX", "College Basketball Doubleheader").  Not a show about the sport
     ("Baseball's Seasons", a season review whose description named the Blue Jays and the Tigers). */
  var GAME_TITLE = /\b(football|basketball|hockey|baseball|soccer|f[uú]tbol)\b(?!['\u2019])(\s+(game|playoffs?|championship|doubleheader|double-header|live|en vivo))?(\s+on\s+[\w-]+)?\s*(\([^)]*\))?\s*[!.]?\s*$/i;
  // Not the game: placeholders ("not found yet"), and the shows around it.
  // Guide placeholders, never a programme to be reminded of (the helper's remind.js has the same list).
  var PLACEHOLDER = /^\s*next (?:game|event|match)\b|(?:^|[\s|:–-])next\s*:|\bup next\b|\bcoming up\s*:|not found|no (?:future |upcoming |more |scheduled )?(?:games?|events?|matches)\b|not scheduled|nothing scheduled/i;
  // The longest listing a reminder takes as a game (a long one is a filler block or a whole day's channel slot).
  var LONGEST = 8 * 3600e3;
  function placeholder(t) { return PLACEHOLDER.test(t || ''); }
  var NOGAME = /not found|no (?:future |upcoming |more |scheduled )?(?:games?|events?|matches)\b|not scheduled|nothing scheduled|off ?air|to be (?:announced|determined)|\btb[ad]\b|^\s*next game|(?:^|[\s|:–-])next\s*:|\bup next\b|\bcoming up\s*:|\b(?:pre|post)[- ]?game\b|\bhighlights\b|\brecap\b|\bcountdown\b|\bgame ?day\b|\bpreview\b|\bfantasy\b|\bnfl sunday\b|\binside the\b|\bshow\b|\bpodcast\b|\btalk\b|\bpress conference\b|\bovertime\b|\breplay\b|\bre-?airs?\b|\bencore\b|\brebroadcast\b|\(r\)/i;

  /* Is this a game?  Two teams of one league named, and not a placeholder or a show around the game.  For
     reminders set by an earlier TiviBro, which put team channels' "Future events for Detroit Tigers not
     found yet" and "Next game: ..." blocks on the reminder list (watch.js tidy()). */
  /* The game a title names, for telling two reminders of one game apart: the league and the two teams
     ("nba:det/nba:phi"), or '' when it names no game. */
  function matchup(title, ctx) {
    if (!title) return '';
    var by = {}, n = {}, hits = named(title, ctx || '', ALL, true);
    hits.forEach(function (x) { (by[x.league] || (by[x.league] = [])).push(x.id); n[x.league] = by[x.league].length; });
    for (var k in by) if (by[k].length >= 2) return by[k].sort().join('/');
    for (var i = 0; i < hits.length; i++) if (oneSide(hits[i], n, title)) return hits[i].id;
    return '';
  }
  /* A school against one that isn't in the list (an FCS school: "Michigan vs Central Connecticut"): one
     school is a game when the title has the two sides ("at", "vs", "@"). */
  var VS = /\s(?:at|vs\.?|v\.?|versus)\s|@/i;
  // And only where it's college football: a school against one that isn't FBS is often another sport.
  function oneSide(x, by, text) { return !!x.schools && x._tag && by[x.league] === 1 && VS.test(' ' + text + ' '); }
  /* The sport of a school's game that doesn't say it, from the school's other listings this week (games(),
     above): 'f' football, 'b' basketball, '' can't tell (then it counts for both).
     - The same game listed elsewhere with its sport ("NCAAF: Michigan at Oregon"): that sport.
     - A school plays football once a week.  Another opponent within six days whose game says football, or
       one on a Saturday when this one isn't (in the football season): this one is basketball.
     - The other way round, in the football season: a Saturday game when the school's other opponent that
       week says basketball, or plays on a weekday: this one is football. */
  function sportOf(g, others) {
    function sat(t) { return new Date(t).getDay() === 6; }
    var s = g.p.s, out = '';
    others.forEach(function (o) {
      var gap = Math.abs(o.s - s);
      if (out || gap >= 6 * 86400e3) return;
      if (o.pair === g.pair) { if (gap < SAME_GAME && o.tag) out = o.tag; return; }
      if (gap <= CLOSE) return;
      if (o.tag === 'f' || (sat(o.s) && !sat(s) && footballSeason(s))) out = 'b';
      else if (sat(s) && footballSeason(s) && (o.tag === 'b' || !sat(o.s))) out = 'f';
    });
    return out;
  }
  /* A team's reminder against the guide as it is now (issue: a Pistons reminder on an event channel that the
     provider had since given to another game).  What the channel lists at the reminder's time, checked
     against the game the reminder was set for: the same game, null.  Another game there, or nothing that
     names a game: where that game is now ({ c, p }, moved), or { gone: true } when it's nowhere in the
     guide.  Nothing known yet about the channel at that time (its guide still loading): null. */
  function recheck(r, now) {
    now = now || Date.now();
    var id = /^team:(.+)$/.exec((r && r.w) || ''), team = id && BY_ID[id[1]];
    if (!team) return null;
    var c = Library.find(r.k), was = matchup(r.t, c ? c.n : '');
    var l = c && typeof Epg !== 'undefined' && Epg.request ? Epg.request(c) : null, cur = null;
    if (c && l && l.length) for (var i = 0; i < l.length; i++) if (l[i].s <= r.s + 10 * 60000 && l[i].e > r.s) { cur = l[i]; break; }
    // An event channel: the game is its name.
    var ev = c && typeof Events !== 'undefined' ? Events.of(c) : null;
    if (ev && ev.title) cur = { s: ev.start, e: ev.end, t: ev.title };
    /* A reminder titled with the league only ("College Football", the team in the description): the game is what its
       listing names now.  Such a reminder was never looked at again, and stayed when a fuller guide came in naming it
       "NCAAF: College Football: Michigan at Ohio State" with the replay flag (a 7 AM FOX Sports 1 replay). */
    if (!was && cur) was = matchup(cur.t, c ? c.n : '');
    if (!was) return null;
    /* Still the game where it was set: kept.  Its channel's guide not read yet: left alone.  Gone from there, or
       there as a replay of a game already played (the provider's flag, read after the reminder was set, as with
       NHL Network's afternoon encores), or an event channel gone Offline with nothing in its guide: looked for
       elsewhere, and dropped when it's nowhere (issue: reminders for games that weren't on). */
    if (c && !cur && !l) return null;
    // Still there, unless it is an old game shown again or ESPN rules it out (a replay with no replay flag).
    var said = cur ? espnSays(team, cur.s, espnByTeam(espnAll())) : true;
    var ruled = cur && (oldGame(cur.t) || !said || (said === true && overnight(cur.s, team) && espnAll().length > 0));
    if (c && cur && !cur.rp && !ruled && matchup(cur.t, c.n) === was) return null;
    // Elsewhere now: the same two teams within 12 hours of when it was set for.
    var far = Math.max(r.s - now, 0) + SAME_GAME, found = null;
    games(far, true).forEach(function (g) {
      if (found || g.team.id !== team.id || g.p.e <= now || Math.abs(g.p.s - r.s) >= SAME_GAME) return;
      if (matchup(g.p.t, g.c.n) === was) found = g;
    });
    // Found where it already is (the guide names it two ways: "Michigan State Spartans at Tennessee Volunteers"
    // and "NCAAB: College Basketball: Michigan State at Tennessee"): nothing moved.  It was "moved" there again
    // every 10 minutes, with a line in the log each time.
    if (found && c && found.c.k === c.k && found.p.s === r.s) return null;
    return found ? { c: found.c, p: { s: found.p.s, e: found.p.e, t: found.p.t } } : { gone: true, now: cur && cur.t, replay: !!(cur && cur.rp && matchup(cur.t, c ? c.n : '') === was) };
  }
  /* Mid-August to late January: the season, conference championships, the bowls and the playoff, whose final is in
     the third week of January (it ended on December 31, so New Year's Day bowls lost their teams). */
  function footballSeason(t) { var d = new Date(t || Date.now()), m = d.getMonth(); return m >= 8 || m === 7 && d.getDate() >= 15 || m === 0 && d.getDate() <= 25; }
  // Basketball: November to the national championship in early April.
  function hoopsSeason(t) { var d = new Date(t || Date.now()), m = d.getMonth(); return m >= 10 || m <= 2 || m === 3 && d.getDate() <= 10; }
  function season(l, t) { return l === 'ncaab' ? hoopsSeason(t) : footballSeason(t); }
  /** Not the game itself: an overtime block, a replay, a show around it. */
  function aroundGame(title) { return NOGAME.test(title || ''); }
  // league: a game of that league only (a team reminder is for its own team's sport).
  function isGame(title, ctx, league) {
    if (!title || NOGAME.test(title)) return false;
    var by = {}, hits = named(title, ctx || '', ALL, true).filter(function (x) { return !league || x.league === league; });
    hits.forEach(function (x) { by[x.league] = (by[x.league] || 0) + 1; });
    for (var k in by) if (by[k] >= 2) return true;
    return hits.some(function (x) { return oneSide(x, by, title); });
  }

  /* Descriptions: looked through in the background (Epg.findDesc, the helper for a big guide), every few
     minutes or when the followed teams change; the group is drawn again when they arrive.  One answer kept per
     word list: My teams (the teams you follow) and Sports (every team playing today) ask with different lists,
     and with a single answer kept they took turns throwing each other's away, so a game named only in a
     description (a local CBS station's "College Football") was missing from a Sports game's channels.  descGen
     counts the answers that changed, so Sports knows to look again. */
  var descs = {}, descGen = 0;
  function descHits(words) {
    var key = words.join('|'), d = descs[key] || (descs[key] = { at: 0, list: [], busy: false });
    if (!d.busy && Date.now() - d.at > 240000 && typeof Epg.findDesc === 'function') {
      d.busy = true;
      Epg.findDesc(words, 1500).then(function (l) {
        var changed = !d.got || l.length !== d.list.length;
        d.at = Date.now(); d.list = l; d.busy = false; d.got = true;
        var ks = Object.keys(descs); if (ks.length > 4) ks.sort(function (a, b) { return descs[a].at - descs[b].at; }).slice(0, ks.length - 4).forEach(function (k) { delete descs[k]; });
        if (changed) { descGen++; dirty(); if (typeof Views !== 'undefined' && Views.refreshLists) Views.refreshLists(true); }
      }, function () { d.busy = false; d.at = Date.now(); });
    }
    return d.list;
  }

  /* The My teams group: games on now at the top, then the games starting within the hours set (Games
     starting within), soonest first; a game's channels together.  Nothing else, so a team with no game
     soon isn't there.  Kept a few minutes. */
  var listCache = null;
  /* When the guide (re)loads, look again: right after TiviBro starts, the group is first worked out before
     a big guide has arrived from the helper, and would otherwise keep only the event channels for minutes. */
  var hooked = false;
  function hook() {
    if (hooked || typeof Epg === 'undefined' || !Epg.onUpdate) return;
    hooked = true;
    Epg.onUpdate(function (k) {
      if (k || !groupOn()) return;
      dirty();
      if (typeof Views !== 'undefined' && Views.refreshLists) Views.refreshLists(true);
    });
  }
  function list() {
    hook();
    if (!groupOn()) return [];
    var now = Date.now();
    if (listCache && now - listCache.at < 60000 && listCache.of === Library.data.channels) return listCache.list;
    var out = [], have = {}, first = {}, esp = {}, all = games();
    all.forEach(function (g) { if (!have[g.c.k]) { have[g.c.k] = 1; out.push(g.c); } if (!first[g.c.k] || g.p.s < first[g.c.k].s) { first[g.c.k] = g.p; esp[g.c.k] = g.espn || null; } });
    listCache = { at: now, of: Library.data.channels, list: out, first: first, espn: esp, canon: canonOf(all) };
    return out;
  }
  /* One game on several channels reads differently on each ("Michigan Wolverines vs Oregon Ducks" at 3:30,
     "Oregon Ducks Michigan Wolverines" at 3:25, "NCAAF: College Football: Michigan at Oregon"): in My teams
     they all read the same, the two teams in full with the visitors first ("Michigan Wolverines at Oregon
     Ducks"), at the start most channels give (vote(), the reminders' rule).  Each channel keeps its row.
     A title that names which team is home ("at", "@") decides the order; without one, the order most
     channels use.  canon: channel key -> [{ s0: its own start, s: the game's start, t: the game's title }]. */
  function posIn(x, text) {
    var best = -1;
    var codes = [norm(x.abbr)];
    if (CLUB_CODES[x.id]) codes.push(norm(CLUB_CODES[x.id]));
    [norm(x.name)].concat(x.full || [], x.schools || [], x.nk || [], codes).forEach(function (w) {
      var i = text.indexOf(w); if (i >= 0 && (best < 0 || i < best)) best = i;
    });
    return best;
  }
  /* Finds which games in the guide are the same game under different names ("Lions at Bears", "DET vs CHI"), so a
     team's game shows once with one name. */
  function canonOf(all) {
    var by = {}, out = {};
    all.forEach(function (g) {
      var ids = (g.pair || '').split('/');
      if (ids.length !== 2) return;
      var key = g.team.league + ':' + ids.join('/'), cl = (by[key] || (by[key] = [])), hit = null;
      cl.forEach(function (x) { if (!hit && Math.abs(x.s - g.p.s) < CLOSE) hit = x; });
      if (!hit) cl.push(hit = { s: g.p.s, ids: ids.map(function (i) { return BY_ID[(/:/.test(i) ? '' : g.team.league + ':') + i] || BY_ID[i]; }), l: [] });
      hit.l.push(g);
    });
    Object.keys(by).forEach(function (key) {
      by[key].forEach(function (cl) {
        var A = cl.ids[0], B = cl.ids[1];
        if (!A || !B) return;
        var at = {}, first = {}, starts = [], one = {};
        cl.l.forEach(function (g) {
          if (!one[g.c.k]) { one[g.c.k] = 1; starts.push(g.p.s); }
          var t = norm(String(g.p.t || '').replace(/@/g, ' at ')), a = posIn(A, t), b = posIn(B, t);
          if (a < 0 || b < 0) return;
          var lo = Math.min(a, b), hi = Math.max(a, b), firstId = a < b ? A.id : B.id;
          if (/ at /.test(t.slice(lo, hi + 1))) at[firstId] = (at[firstId] || 0) + 1;
          else first[firstId] = (first[firstId] || 0) + 1;
        });
        var pick = function (m) { var x = m[A.id] || 0, y = m[B.id] || 0; return x > y ? [A, B] : y > x ? [B, A] : null; };
        var order = pick(at), home = !!order;
        if (!order) order = pick(first) || [A, B];
        var title = order[0].name + (home ? ' at ' : ' vs ') + order[1].name;
        // The start: most channels' (each once; within 10 minutes is the same), a tie the earliest.
        // Within the 10 minutes most agree on, the time most give (3:30 on two, 3:25 on one)
        starts.sort(function (x, y) { return x - y; });
        var near = starts, nearN = 0;
        starts.forEach(function (s0) { var l = starts.filter(function (x) { return Math.abs(x - s0) <= 10 * 60000; }); if (l.length > nearN) { nearN = l.length; near = l; } });
        // (each start counts the ones within two minutes of it, so 3:29 and 3:31 agree; a tie keeps the earliest)
        var best = near[0], bestN = 0;
        near.forEach(function (x) { var n = near.filter(function (y) { return Math.abs(y - x) <= 120000; }).length; if (n > bestN) { bestN = n; best = x; } });
        // real: the channel's own programme for the game (not a guess from a channel name or a Next game line): its own time stays.
        cl.l.forEach(function (g) { (out[g.c.k] || (out[g.c.k] = [])).push({ s0: g.p.s, s: best, t: title, real: !g.p.ev }); });
      });
    });
    return out;
  }
  /* A channel's guide as My teams shows it: the game, and the "Starts …" or "Next game …" before it, with the
     game's one title and time.  A real programme keeps its own times; only its title changes.  The blocks
     stay the guide's own objects underneath (descriptions loaded later still reach them). */
  // A game on a channel, as My teams writes it (its one title and start), for blocks made elsewhere (views.js).
  function gameTitle(c, p) {
    var E = c && p && listCache && listCache.canon && listCache.canon[c.k];
    for (var i = 0; E && i < E.length; i++) if (Math.abs(E[i].s0 - p.s) < CLOSE) return { t: E[i].t, s: E[i].real ? E[i].s0 : E[i].s };
    return { t: p.t, s: p.s };
  }
  var uniformed = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  /* A channel's listings of your teams' games, said alike on every channel (Teams.canonOf): a placeholder becomes
     "Starts 8:00pm: <game>", and an event listing moves to the game's real time and name. */
  function uniform(c, list) {
    if (!c || !list || !list.length || !groupOn() || !listCache || !listCache.canon) return list;
    var E = listCache.canon[c.k];
    if (!E) return list;
    var memo = uniformed && uniformed.get(list);
    if (memo && memo.at === listCache.at) return memo.out;
    function as(p, over) {
      var q = Object.create(p);
      ['s', 'e', 't', 'up', 'ev'].forEach(function (k) { if (p[k] !== undefined) q[k] = p[k]; });
      Object.defineProperty(q, 'd', { get: function () { return p.d; }, set: function (v) { p.d = v; }, enumerable: true });
      for (var k in over) q[k] = over[k];
      return q;
    }
    var changed = false, out = list.map(function (p) {
      for (var i = 0; i < E.length; i++) {
        var g = E[i];
        if (p.up && Math.abs(p.e - g.s0) < CLOSE && /^\s*(?:starts|next game)\b/i.test(p.t || '')) {
          changed = true;
          // Every channel says it the same way: "Starts 8:00pm: …" (a team channel's "Next game" too).
          var at = g.real ? g.s0 : g.s;
          return as(p, { e: Math.max(p.s + 60000, at), t: 'Starts ' + Events.when(at) + ': ' + g.t });
        }
        if (p.ev && Math.abs(p.s - g.s0) < CLOSE) { changed = true; return as(p, { s: g.s, e: g.s + (p.e - p.s), t: g.t }); }
        if (!p.up && !p.ev && !p.ended && Math.abs(p.s - g.s0) <= 10 * 60000 && p.t !== g.t && isGame(p.t, c.n)) { changed = true; return as(p, { t: g.t }); }
      }
      return p;
    });
    if (!changed) out = list;
    if (uniformed) uniformed.set(list, { at: listCache.at, out: out });
    return out;
  }
  // The soonest game of yours on a channel in My teams (its programme), or null.
  function gameOn(c) { list(); return c && listCache && listCache.first ? listCache.first[c.k] || null : null; }
  function dirty() { listCache = null; nextCache = null; for (var k in descs) descs[k].at = 0; }
  /* With no game in the window, the group stays and says when the next one is: the soonest game in the
     guide within a week (team channels' "Next game" blocks count). */
  var nextCache = null;
  function nextGame() {
    var now = Date.now();
    if (nextCache && now - nextCache.at < 300000 && nextCache.of === Library.data.channels) return nextCache.g;
    var g = null;
    games(7 * 86400e3, true).forEach(function (x) { if (x.p.s > now && (!g || x.p.s < g.p.s)) g = x; });
    nextCache = { at: now, of: Library.data.channels, g: g };
    return g;
  }
  function emptyText() {
    if (!followed().length) return 'Choose your teams in Settings > Sports.';
    var h = +S().teamsAhead || 6, n = nextGame();
    var t = 'No games on now or in the next ' + h + (h === 1 ? ' hour.' : ' hours.');
    if (n) t += '  Next: ' + n.p.t + ', ' + U.day(n.p.s) + ' ' + U.hhmm(n.p.s) + (n.c ? ' on ' + Library.name(n.c) : '') + '.';
    else t += '  No games in the guide for the next few days.';
    return t;
  }       // descriptions looked at again (the guide may have changed)

  function follow(id, on) {
    var l = mine(), i = l.indexOf(id);
    if (on && i < 0 && BY_ID[id]) l.push(id);
    if (!on && i >= 0) {
      l.splice(i, 1);
      // Reminders it set for games still to come go with it.
      if (Store.edits && Array.isArray(Store.edits.reminders)) Store.edits.reminders = Store.edits.reminders.filter(function (r) { return r.w !== 'team:' + id; });
    }
    Store.saveSettings();
    dirty();
    if (Store.edits) Store.saveEdits();
  }
  // The team a channel belongs to, for Hold OK on a team channel.
  function ofChannel(c) {
    if (!c) return null;
    var tc = teamChannels();
    for (var id in tc) if (tc[id].indexOf(c) >= 0) return BY_ID[id];
    return null;
  }

  return {
    LEAGUES: LEAGUES, get descGen() { return descGen; }, all: function () { return ALL; }, team: function (id) { return BY_ID[id]; }, named: named, norm: norm,
    soccerText: soccerText, missingClubs: missingClubs, leagues: leagues, inLeague: inLeague, inGroup: inGroup, placeOf: placeOf, SOCCER_COMPS: SOCCER_COMPS, NATION_ZONES: NATION_ZONES,
    byEid: function (lg, eid) { return BY_EID[lg + '|' + eid] || null; }, hasChannel: hasChannel, teamChannels: teamChannels, ofChannel: ofChannel,
    RULES: 3, _gameTitle: GAME_TITLE, _overnight: overnight, _espnSays: espnSays, wanted: wanted, F1: F1, recheck: recheck, isGame: isGame, matchup: matchup, aroundGame: aroundGame, SAME_GAME: SAME_GAME, CLOSE: CLOSE, placeholder: placeholder, follows: follows, followed: followed, follow: follow, groupOn: groupOn, remindOn: remindOn, games: games, espnOf: espnOf, list: list, uniform: uniform, gameTitle: gameTitle, gameOn: gameOn, dirty: dirty, nextGame: nextGame, emptyText: emptyText
  };
})();
