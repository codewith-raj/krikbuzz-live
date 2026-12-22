import { standings, type GameResult, type MatchStats, type Playoff } from './bpl.ts'
export const groups = ['A', 'B', 'C', 'D', 'E', 'F']
export const regions = [
  [
    'Maharashtra Marathas',
    'MHM',
    'Maharashtra (State)',
    'Pune / Mumbai',
    'Maratha warrior',
    'Royal saffron and navy blue',
    '#b84d10',
  ],
  [
    'Punjab Panthers',
    'PBP',
    'Punjab (State)',
    'Mohali',
    'Black panther',
    'Saffron and deep blue',
    '#99440d',
  ],
  [
    'Bihar Blazers',
    'BHB',
    'Bihar (State)',
    'Patna',
    'Flaming bat / rising sun',
    'Deep green and gold',
    '#14634a',
  ],
  [
    'Kerala Tuskers',
    'KRT',
    'Kerala (State)',
    'Kochi / Thiruvananthapuram',
    'Tusker elephant',
    'Deep green and gold',
    '#07583c',
  ],
  [
    'Mizoram Meteors',
    'MZM',
    'Mizoram (State)',
    'Aizawl',
    'Glowing meteor',
    'Sky blue and white',
    '#16648a',
  ],
  [
    'Puducherry Pearls',
    'PDP',
    'Puducherry (UT)',
    'Puducherry',
    'Rising oyster pearl & wave',
    'Pastel teal and cream gold',
    '#157974',
  ],
  [
    'Delhi Dominators',
    'DLD',
    'Delhi (UT)',
    'New Delhi',
    'Roaring lion & India Gate crest',
    'Crimson red and charcoal',
    '#9c1330',
  ],
  [
    'Karnataka Kings',
    'KNK',
    'Karnataka (State)',
    'Bengaluru',
    'Royal elephant',
    'Red and gold',
    '#ac1b26',
  ],
  [
    'Gujarat Gladiators',
    'GJG',
    'Gujarat (State)',
    'Ahmedabad',
    'Gladiator with sword',
    'Saffron and dark blue',
    '#ae4e0c',
  ],
  [
    'Assam Rhinos',
    'ASR',
    'Assam (State)',
    'Guwahati',
    'One-horned rhino',
    'Teal green and silver',
    '#066561',
  ],
  [
    'Nagaland Vipers',
    'NLV',
    'Nagaland (State)',
    'Kohima / Dimapur',
    'Mountain viper',
    'Black and flame red',
    '#26242d',
  ],
  [
    'Andaman Sharks',
    'ANS',
    'Andaman & Nicobar (UT)',
    'Sri Vijaya Puram (Port Blair)',
    'Great white shark',
    'Deep ocean blue and coral white',
    '#003961',
  ],
  [
    'Uttar Pradesh Yodhas',
    'UPY',
    'Uttar Pradesh (State)',
    'Lucknow / Kanpur',
    'Armored warrior',
    'Orange and navy blue',
    '#b3420b',
  ],
  [
    'Tamil Nadu Tridents',
    'TNT',
    'Tamil Nadu (State)',
    'Chennai',
    'Golden trident',
    'Yellow and maroon',
    '#851541',
  ],
  [
    'Madhya Pradesh Monarchs',
    'MPM',
    'Madhya Pradesh (State)',
    'Indore / Bhopal',
    'Crowned lion',
    'Crimson red and gold',
    '#8f1528',
  ],
  [
    'Tripura Thunder',
    'TRT',
    'Tripura (State)',
    'Agartala',
    'Lightning bolt',
    'Electric blue and yellow',
    '#174cc6',
  ],
  [
    'Goa Guardians',
    'GOG',
    'Goa (State)',
    'Panaji / Margao',
    'Sea shark',
    'Turquoise blue and white',
    '#057571',
  ],
  [
    'Chandigarh Challengers',
    'CHC',
    'Chandigarh (UT)',
    'Chandigarh',
    'Open Hand & soaring eagle',
    'Royal navy and golden yellow',
    '#132353',
  ],
  [
    'West Bengal Warriors',
    'WBW',
    'West Bengal (State)',
    'Kolkata',
    'Royal Bengal tiger',
    'Purple and gold',
    '#512688',
  ],
  [
    'Rajasthan Rangers',
    'RJN',
    'Rajasthan (State)',
    'Jaipur',
    'Desert warrior',
    'Royal pink and gold',
    '#ac2461',
  ],
  [
    'Jharkhand Jaguars',
    'JHJ',
    'Jharkhand (State)',
    'Ranchi',
    'Wild jaguar',
    'Forest green and yellow',
    '#116434',
  ],
  [
    'Uttarakhand Falcons',
    'UKF',
    'Uttarakhand (State)',
    'Dehradun',
    'Himalayan falcon',
    'Dark green and white',
    '#1b573b',
  ],
  [
    'Manipur Mustangs',
    'MNM',
    'Manipur (State)',
    'Imphal',
    'Manipuri horse',
    'Maroon and silver',
    '#842430',
  ],
  [
    'Lakshadweep Lancers',
    'LKL',
    'Lakshadweep (UT)',
    'Kavaratti',
    'Coral trident & swordfish',
    'Aqua turquoise and navy blue',
    '#09757c',
  ],
  [
    'Haryana Hurricanes',
    'HRH',
    'Haryana (State)',
    'Rohtak / Gurugram',
    'Charging bull',
    'Bronze gold and maroon',
    '#815120',
  ],
  [
    'Telangana Tigers',
    'TLT',
    'Telangana (State)',
    'Hyderabad',
    'Flaming tiger & Charminar',
    'Orange and black',
    '#b04514',
  ],
  [
    'Odisha Kalingas',
    'ODK',
    'Odisha (State)',
    'Cuttack / Bhubaneswar',
    'Kalinga warrior & Konark wheel',
    'Saffron and charcoal',
    '#9e450d',
  ],
  [
    'Himachal Hawks',
    'HCH',
    'Himachal Pradesh (State)',
    'Dharamshala',
    'Himalayan hawk',
    'Ice blue and green',
    '#1e6060',
  ],
  [
    'Arunachal Arrows',
    'ARA',
    'Arunachal Pradesh (State)',
    'Itanagar',
    'Arrow of the rising sun',
    'Sunrise orange and navy blue',
    '#ae460e',
  ],
  [
    'Daman & Diu Dolphins',
    'DDD',
    'DNH & Daman and Diu (UT)',
    'Daman / Silvassa',
    'Leaping dolphin & lighthouse',
    'Sunset orange and sea blue',
    '#b03d28',
  ],
  [
    'Andhra Aces',
    'APA',
    'Andhra Pradesh (State)',
    'Visakhapatnam',
    'Sea storm & eagle',
    'Royal blue and white',
    '#0f4aae',
  ],
  [
    'Chhattisgarh Chargers',
    'CGC',
    'Chhattisgarh (State)',
    'Raipur',
    'Wild buffalo',
    'Crimson red and silver',
    '#a80f32',
  ],
  [
    'Meghalaya Storms',
    'MLS',
    'Meghalaya (State)',
    'Shillong',
    'Thunderclouds & lightning',
    'Slate grey and electric cyan',
    '#465869',
  ],
  [
    'Sikkim Snow Leopards',
    'SKL',
    'Sikkim (State)',
    'Gangtok',
    'Snow leopard',
    'Icy white and royal blue',
    '#1959b8',
  ],
  [
    'Jammu & Kashmir Snowhawks',
    'JKS',
    'Jammu & Kashmir (UT)',
    'Srinagar / Jammu',
    'Himalayan snowhawk & Chinar leaf',
    'Royal maroon and frost white',
    '#721838',
  ],
  [
    'Ladakh Leopards',
    'LDL',
    'Ladakh (UT)',
    'Leh',
    'Snow leopard & icy peaks',
    'Icy blue and silver',
    '#206483',
  ],
].map(([name, code, region, ground, mascot, kit, color], id) => ({
  name,
  code,
  region,
  ground,
  mascot,
  kit,
  color,
  group: groups[Math.floor(id / 6)],
}))
export const rscGames = 90
export const rscFinal = 101
export const groupFixtures: number[][] = []
const order = [0, 2, 3, 4, 5, 1]
for (let round = 0; round < 5; round++) {
  for (let pair = 0; pair < 3; pair++) {
    for (let group = 0; group < 6; group++) {
      const sides = [order[pair], order[5 - pair]].map((n) => n + 6 * group)
      groupFixtures.push((round + pair) % 2 ? sides.reverse() : sides)
    }
  }
  order.splice(1, 0, order.pop()!)
}
export function rscFixture(game: number, playoffs?: number[][]) {
  const pair = groupFixtures[game - 1] ?? playoffs?.[game - rscGames - 1]
  if (pair?.length !== 2) throw Error('Unresolved RSC fixture ' + game)
  return pair
}
export function rscStage(game: number) {
  return game <= 90
    ? 'Group ' + regions[groupFixtures[game - 1][0]].group
    : game <= 94
      ? 'Pre-quarterfinal'
      : game <= 98
        ? 'Quarterfinal'
        : game <= 100
          ? 'Semifinal'
          : 'Final'
}
export type CupResult = GameResult & Pick<MatchStats, 'firstBalls' | 'secondBalls'>
type Ranked = ReturnType<typeof standings>[number]
const compare = (a: Ranked, b: Ranked) =>
  b.points - a.points || (b.nrr ?? 0) - (a.nrr ?? 0) || a.id - b.id
export function cup(results: CupResult[]) {
  const league = results.filter((r) => r.game <= 90)
  const table = standings(league, regions, rscFixture, 4).sort(compare)
  const tables = groups.map((group) => table.filter((row) => regions[row.id].group === group))
  const seeds =
    league.length === 90
      ? [0, 1].flatMap((rank) =>
          tables
            .map((t) => t[rank])
            .sort(compare)
            .map((r) => r.id),
        )
      : []
  const playoffs: Playoff[] = []
  function slot(labels: [string, string], a?: number, b?: number) {
    const game = 91 + playoffs.length
    const result = results.find((r) => r.game === game)
    const sides = a != null && b != null ? [a, b] : undefined
    const winner =
      !result || !sides
        ? undefined
        : result.noResult || result.first === result.second
          ? seeds.indexOf(a!) < seeds.indexOf(b!)
            ? a
            : b
          : result.first > result.second
            ? a
            : b
    playoffs.push({ game, labels, sides, winner, result })
  }
  for (let i = 4; i < 8; i++) slot(['Seed ' + (i + 1), 'Seed ' + (16 - i)], seeds[i], seeds[15 - i])
  for (let i = 0; i < 4; i++)
    slot(['Seed ' + (i + 1), 'Winner M' + (94 - i)], seeds[i], playoffs[3 - i].winner)
  slot(['Winner M95', 'Winner M98'], playoffs[4].winner, playoffs[7].winner)
  slot(['Winner M96', 'Winner M97'], playoffs[5].winner, playoffs[6].winner)
  slot(['Winner M99', 'Winner M100'], playoffs[8].winner, playoffs[9].winner)
  return { tables, playoffs, seeds }
}
