/* ==========================================================================
   OUD & NIEUW QUIZ 2026 — Avatars, Voorbeeldvragen 2026 & Typfout-herkenning
   ========================================================================== */

window.KerstData = {
  roomCode: 'NY2027',

  avatars: [
    { id: 'oliebol', label: 'Oliebol', img: 'assets/ny-oliebol.jpg' },
    { id: 'champagne', label: 'Champagne', img: 'assets/ny-champagne.jpg' },
    { id: 'snowflake', label: 'Sneeuwvlok', img: 'assets/ny-snowflake.jpg' },
    { id: 'owl', label: 'Feestuil', img: 'assets/ny-owl.jpg' },
    { id: 'star', label: 'Sterretje', img: 'assets/ny-star.jpg' },
    { id: 'rocket', label: 'Vuurpijl', img: 'assets/ny-rocket.jpg' },
    { id: 'penguin', label: 'Pinguïn', img: 'assets/ny-penguin.jpg' },
    { id: 'snowman', label: 'Sneeuwpop', img: 'assets/ny-snowman.jpg' }
  ],

  initialPlayers: [
    { id: 'p1', name: 'Sanne', avatar: 'champagne', score: 9, prevRank: 2 },
    { id: 'p2', name: 'Bram', avatar: 'oliebol', score: 11, prevRank: 1 },
    { id: 'p3', name: 'Lotte', avatar: 'snowflake', score: 8, prevRank: 3 },
    { id: 'p4', name: 'Opa Henk', avatar: 'owl', score: 7, prevRank: 5 },
    { id: 'p5', name: 'Daan', avatar: 'rocket', score: 7, prevRank: 4 },
    { id: 'p6', name: 'Fleur', avatar: 'star', score: 6, prevRank: 6 }
  ],

  /**
   * Angelique's gekozen 2026 terugblik-vragen (makkelijk uit te breiden in Vragen Beheren)
   */
  questions: [
    {
      id: 'q1',
      round: 'Ronde 1 · Sport 2026',
      category: '⛷️ Olympische Winterspelen 2026 (Schaatsen)',
      type: 'approx',
      mediaType: 'photo',
      mediaUrl: 'assets/q-olympics.jpg',
      mediaCaption: 'Olympische Winterspelen 2026 · Milaan-Cortina',
      difficulty: 2,
      timeLimit: 30,
      unit: 'medailles',
      min: 5,
      max: 35,
      step: 1,
      text: 'TeamNL had historische Olympische Winterspelen in Milaan-Cortina 2026 en werd 3e in het medailleklassement. Hoeveel medailles won Nederland in totaal (goud, zilver en brons samen)?',
      correctNumber: 20,
      correctDisplay: '20 medailles',
      revealImage: 'assets/a-medailles.jpg',
      funFact: 'Nederland won maar liefst 10 keer goud, 7 keer zilver en 3 keer brons — onze hoogste klassering ooit op een Winterspelen!',
      simulatedAnswers: {
        p1: { value: 18, speedRatio: 0.80 },
        p2: { value: 21, speedRatio: 0.84 },
        p3: { value: 16, speedRatio: 0.72 },
        p4: { value: 24, speedRatio: 0.60 },
        p5: { value: 19, speedRatio: 0.76 },
        p6: { value: 15, speedRatio: 0.65 }
      }
    },
    {
      id: 'q2',
      round: 'Ronde 2 · Politiek & Wereld 2026',
      category: '🏛️ Politiek 2026',
      type: 'mc',
      mediaType: 'photo',
      mediaUrl: 'assets/q-binnenhof.jpg',
      mediaCaption: 'Den Haag · Politiek 2026',
      difficulty: 1,
      timeLimit: 25,
      text: 'Op 23 februari 2026 werd het minderheidskabinet-Jetten beëdigd. Uit welke drie partijen bestaat deze coalitie?',
      options: [
        'D66, VVD en CDA',
        'D66, PRO (GroenLinks-PvdA) en CDA',
        'VVD, PVV en BBB',
        'D66, VVD en NSC'
      ],
      correctIndex: 0,
      correctDisplay: 'A · D66, VVD en CDA',
      revealImage: 'assets/a-kabinet.jpg',
      funFact: 'Rob Jetten (D66) werd premier van het minderheidskabinet van D66, VVD en CDA (samen 66 zetels in de Tweede Kamer).',
      simulatedAnswers: {
        p1: { value: 0, speedRatio: 0.86 },
        p2: { value: 0, speedRatio: 0.91 },
        p3: { value: 1, speedRatio: 0.72 },
        p4: { value: 0, speedRatio: 0.65 },
        p5: { value: 0, speedRatio: 0.74 },
        p6: { value: 3, speedRatio: 0.58 }
      }
    },
    {
      id: 'q3',
      round: 'Ronde 2 · Politiek & Wereld 2026',
      category: '🌍 Gebeurtenissen NL & Buitenland 2026',
      type: 'mc',
      mediaType: 'photo',
      mediaUrl: 'assets/q-sagrada.jpg',
      mediaCaption: 'La Sagrada Família · 2026',
      difficulty: 2,
      timeLimit: 25,
      text: 'In welke Spaanse stad werd in 2026 — precies 100 jaar na de dood van architect Antoni Gaudí — het hoogste punt van de beroemde Sagrada Família gevierd?',
      options: [
        'Madrid',
        'Barcelona',
        'Valencia',
        'Sevilla'
      ],
      correctIndex: 1,
      correctDisplay: 'B · Barcelona',
      revealImage: 'assets/a-barcelona.jpg',
      funFact: 'Met de 172,5 meter hoge Jezustoren werd de Sagrada Família in Barcelona het hoogste kerkgebouw ter wereld!',
      simulatedAnswers: {
        p1: { value: 1, speedRatio: 0.82 },
        p2: { value: 1, speedRatio: 0.88 },
        p3: { value: 1, speedRatio: 0.71 },
        p4: { value: 0, speedRatio: 0.52 },
        p5: { value: 1, speedRatio: 0.69 },
        p6: { value: 2, speedRatio: 0.45 }
      }
    },
    {
      id: 'q4',
      round: 'Ronde 2 · Politiek & Wereld 2026',
      category: '⚽ Sport / Aardrijkskunde',
      type: 'open',
      mediaType: 'photo',
      mediaUrl: 'assets/q-wk-stadium.jpg',
      mediaCaption: 'WK Voetbal 2026 · Noord-Amerika',
      difficulty: 1,
      timeLimit: 25,
      text: 'Het WK Voetbal 2026 werd in drie Noord-Amerikaanse landen gespeeld: de Verenigde Staten, Mexico en… welk derde land?',
      acceptedAnswers: ['Canada', 'Kanada'],
      correctDisplay: 'Canada',
      revealImage: 'assets/a-canada.jpg',
      funFact: 'Voor het eerst in de geschiedenis organiseerden 3 landen samen het WK Voetbal, met wedstrijden in o.a. Toronto en Vancouver.',
      simulatedAnswers: {
        p1: { value: 'Canada', speedRatio: 0.90 },
        p2: { value: 'Kanada', speedRatio: 0.84 },
        p3: { value: 'Canada', speedRatio: 0.78 },
        p4: { value: 'Canada', speedRatio: 0.72 },
        p5: { value: 'Brazilië', speedRatio: 0.66 },
        p6: { value: 'Canada', speedRatio: 0.81 }
      }
    },
    {
      id: 'q5',
      round: 'Ronde 3 · TV & Cultuur 2026',
      category: '📺 TV & Entertainment 2026',
      type: 'open',
      mediaType: 'photo',
      mediaUrl: 'assets/q-tv-ring.jpg',
      mediaCaption: 'Gouden Televizier-Ring 2026',
      difficulty: 2,
      timeLimit: 25,
      text: 'Welk SBS6-programma won in 2026 de Gouden Televizier-Ring voor beste televisieprogramma?',
      acceptedAnswers: ['De Bondgenoten', 'Bondgenoten'],
      correctDisplay: 'De Bondgenoten',
      revealImage: 'assets/a-bondgenoten.jpg',
      funFact: 'Het dagelijkse realityprogramma De Bondgenoten sleepte in 2026 de Gouden Televizier-Ring in de wacht!',
      simulatedAnswers: {
        p1: { value: 'De Bondgenoten', speedRatio: 0.84 },
        p2: { value: 'Bondgenoten', speedRatio: 0.76 },
        p3: { value: 'De bondgenote', speedRatio: 0.68 },
        p4: { value: 'B&B Vol Liefde', speedRatio: 0.62 },
        p5: { value: 'De Bondgenoten', speedRatio: 0.71 },
        p6: { value: 'Wie is de Mol', speedRatio: 0.89 }
      }
    },
    {
      id: 'q6',
      round: 'Ronde 3 · Muziek & Cultuur 2026',
      category: '🎵 Muziek 2026',
      type: 'open',
      mediaType: 'photo',
      mediaUrl: 'assets/q-music.jpg',
      mediaCaption: 'Nederlandse 2026-hit in het Engels (Titel + Artiest(en))',
      difficulty: 3,
      timeLimit: 35,
      text: 'Welke nieuwe Nederlandse 2026-hit én welke artiest(en) zijn hier naar het Engels vertaald? (Allebei goed = 3 pt, 1 goed = 2 pt!) "Sometimes you wake up and it\'s one of those days, when the ground disappears beneath your feet. Don\'t let go, come over to me — this is your painkiller!"',
      acceptedAnswers: ['Pijnstiller Suzan en Freek', 'Pijnstiller', 'Suzan en Freek', 'Suzan & Freek'],
      partialParts: {
        partA: ['pijnstiller', 'pijnstillers', 'pijn stiller'],
        partB: ['suzan en freek', 'suzan & freek', 'suzan freek', 'susan en freek'],
        bothPoints: 3,
        onePoints: 2
      },
      correctDisplay: 'Pijnstiller — Suzan & Freek (3 pt beide · 2 pt voor 1)',
      revealImage: 'assets/a-muziek.jpg',
      funFact: 'Het nummer "Pijnstiller" van Suzan & Freek werd in 2026 direct een grote Nederlandstalige hit!',
      simulatedAnswers: {
        p1: { value: 'Pijnstiller - Suzan en Freek', speedRatio: 0.85 },
        p2: { value: 'Pijnstiler', speedRatio: 0.78 },
        p3: { value: 'Suzan en Freek', speedRatio: 0.74 },
        p4: { value: 'Terug in de tijd', speedRatio: 0.55 },
        p5: { value: 'Pijnstiller, Suzan & Freek', speedRatio: 0.82 },
        p6: { value: 'Pijnstillers', speedRatio: 0.69 }
      }
    },
    {
      id: 'q7',
      round: 'Ronde 1 · Sport 2026',
      category: '⛷️ Olympische Winterspelen 2026 (Schaatsen)',
      type: 'mc',
      mediaType: 'photo',
      mediaUrl: 'assets/q-shorttrack.jpg',
      mediaCaption: 'Shorttrack Aflossing · Winterspelen 2026',
      difficulty: 2,
      timeLimit: 25,
      text: 'Welke twee Nederlandse broers wonnen in februari 2026 samen Olympisch goud op de shorttrack-aflossing?',
      options: [
        'Ronald & Michel Mulder',
        'Jens & Melle van \'t Wout',
        'Joep & Jenning de Boo',
        'Sjinkie & Itzhak Knegt'
      ],
      correctIndex: 1,
      correctDisplay: 'B · Jens & Melle van \'t Wout',
      revealImage: 'assets/a-shorttrack.jpg',
      funFact: 'Jens van \'t Wout won in 2026 ook individueel goud op de 1.000m en 1.500m, én samen met zijn broer Melle goud op de aflossing!',
      simulatedAnswers: {
        p1: { value: 1, speedRatio: 0.86 },
        p2: { value: 1, speedRatio: 0.90 },
        p3: { value: 0, speedRatio: 0.70 },
        p4: { value: 1, speedRatio: 0.66 },
        p5: { value: 2, speedRatio: 0.62 },
        p6: { value: 1, speedRatio: 0.78 }
      }
    },
    {
      id: 'q8',
      round: 'Ronde 2 · Politiek & Wereld 2026',
      category: '🌍 Gebeurtenissen NL & Buitenland 2026',
      type: 'open',
      mediaType: 'photo',
      mediaUrl: 'assets/q-dokkum.jpg',
      mediaCaption: 'Keningsdei · Koningsdag 2026',
      difficulty: 2,
      timeLimit: 25,
      text: 'In welke Friese stad vierde de koninklijke familie op 27 april 2026 "Keningsdei" (Koningsdag)?',
      acceptedAnswers: ['Dokkum', 'Dokum'],
      correctDisplay: 'Dokkum',
      revealImage: 'assets/a-dokkum.jpg',
      funFact: 'Koningsdag 2026 in Dokkum (Noardeast-Fryslân) stond helemaal in het teken van Friese tradities zoals fierljeppen en de Elfstedentocht!',
      simulatedAnswers: {
        p1: { value: 'Dokkum', speedRatio: 0.88 },
        p2: { value: 'Dokum', speedRatio: 0.82 },
        p3: { value: 'Leeuwarden', speedRatio: 0.64 },
        p4: { value: 'Dokkum', speedRatio: 0.75 },
        p5: { value: 'Sneek', speedRatio: 0.60 },
        p6: { value: 'Dokkum', speedRatio: 0.80 }
      }
    },
    {
      id: 'q9',
      round: 'Ronde 3 · Muziek & Cultuur 2026',
      category: '📚 Literatuur',
      type: 'mc',
      mediaType: 'photo',
      mediaUrl: 'assets/q-diary.jpg',
      mediaCaption: 'Boekenweek 2026 · Hendrik Groen',
      difficulty: 1,
      timeLimit: 25,
      text: 'Hendrik Groen schreef in 2026 het Boekenweekgeschenk ("Piaggio"). Hij werd wereldberoemd in Nederland met zijn grappige dagboeken — op welke plek spelen die beroemde dagboeken zich af?',
      options: [
        'Een basisschool',
        'Een verzorgingshuis',
        'Een camping',
        'Een ziekenhuis'
      ],
      correctIndex: 1,
      correctDisplay: 'B · Een verzorgingshuis',
      revealImage: 'assets/a-verzorgingshuis.jpg',
      funFact: 'De boeken "Pogingen iets van het leven te maken" spelen zich af in een verzorgingshuis in Amsterdam-Noord!',
      simulatedAnswers: {
        p1: { value: 1, speedRatio: 0.90 },
        p2: { value: 1, speedRatio: 0.84 },
        p3: { value: 1, speedRatio: 0.78 },
        p4: { value: 1, speedRatio: 0.92 },
        p5: { value: 2, speedRatio: 0.65 },
        p6: { value: 1, speedRatio: 0.80 }
      }
    },
    {
      id: 'q10',
      round: 'Ronde 2 · Politiek & Wereld 2026',
      category: '🌍 Gebeurtenissen NL & Buitenland 2026',
      type: 'mc',
      mediaType: 'photo',
      mediaUrl: 'assets/q-swiss-alps.jpg',
      mediaCaption: 'Nieuws Buitenland · 1 januari 2026',
      difficulty: 2,
      timeLimit: 25,
      text: 'Op nieuwjaarsdag (1 januari 2026) werd Zwitserland opgeschrikt door een grote brand in een drukbezochte bar. In welke bekende Zwitserse wintersportplaats gebeurde dit?',
      options: [
        'Zermatt',
        'Crans-Montana',
        'St. Moritz',
        'Verbier'
      ],
      correctIndex: 1,
      correctDisplay: 'B · Crans-Montana',
      revealImage: 'assets/a-crans-montana.jpg',
      funFact: 'De tragische brand op 1 januari 2026 vond plaats in de Zwitserse wintersportplaats Crans-Montana in het kanton Wallis.',
      simulatedAnswers: {
        p1: { value: 1, speedRatio: 0.84 },
        p2: { value: 1, speedRatio: 0.88 },
        p3: { value: 0, speedRatio: 0.70 },
        p4: { value: 1, speedRatio: 0.76 },
        p5: { value: 2, speedRatio: 0.64 },
        p6: { value: 1, speedRatio: 0.80 }
      }
    },
    {
      id: 'q11',
      round: 'Ronde 3 · TV & Cultuur 2026',
      category: '📺 TV & Entertainment 2026',
      type: 'open',
      mediaType: 'photo',
      mediaUrl: 'assets/q-rur-studio.jpg',
      mediaCaption: 'In memoriam · Jan Lenferink (1945–2026)',
      difficulty: 2,
      timeLimit: 30,
      text: 'In maart 2026 overleed televisiemaker Jan Lenferink op 80-jarige leeftijd. Welke legendarische late-night talkshow — vaak met een glas melk op tafel — presenteerde hij?',
      acceptedAnswers: ['RUR', 'Rechtstreeks uit Richter', 'R.U.R.', 'R U R'],
      correctDisplay: 'RUR (Rechtstreeks Uit Richter)',
      revealImage: 'assets/a-rur.jpg',
      funFact: 'Jan Lenferink presenteerde RUR (Rechtstreeks Uit Richter) vanaf 1983 vanuit discotheek Richter in Amsterdam — altijd herkenbaar aan zijn streepjesoverhemd en glas melk!',
      simulatedAnswers: {
        p1: { value: 'RUR', speedRatio: 0.88 },
        p2: { value: 'Rechtstreeks uit Richter', speedRatio: 0.82 },
        p3: { value: 'RUR', speedRatio: 0.76 },
        p4: { value: 'R.U.R.', speedRatio: 0.90 },
        p5: { value: 'Sonja', speedRatio: 0.60 },
        p6: { value: 'RUR', speedRatio: 0.74 }
      }
    },
    {
      id: 'q12',
      round: 'Ronde 2 · Politiek & Wereld 2026',
      category: '🌍 Gebeurtenissen NL & Buitenland 2026',
      type: 'approx',
      mediaType: 'photo',
      mediaUrl: 'assets/q-worldpride.jpg',
      mediaCaption: 'WorldPride Amsterdam · Canal Parade 2026',
      difficulty: 2,
      timeLimit: 30,
      unit: 'boten',
      min: 40,
      max: 320,
      step: 5,
      text: 'Benaderingsvraag: Tijdens WorldPride Amsterdam 2026 was de beroemde Canal Parade op 1 augustus extra groot (er stond zelfs een stadion op de Prinsengracht!). Hoeveel boten voeren er ongeveer mee in de parade?',
      correctNumber: 200,
      correctDisplay: '200 boten',
      revealImage: 'assets/a-worldpride.jpg',
      funFact: 'WorldPride Amsterdam 2026 had als thema "UNITY" en viel samen met het 25-jarig jubileum van de openstelling van het huwelijk in Nederland!',
      simulatedAnswers: {
        p1: { value: 180, speedRatio: 0.82 },
        p2: { value: 210, speedRatio: 0.86 },
        p3: { value: 120, speedRatio: 0.74 },
        p4: { value: 160, speedRatio: 0.68 },
        p5: { value: 250, speedRatio: 0.70 },
        p6: { value: 195, speedRatio: 0.78 }
      }
    },
    {
      id: 'q13',
      round: 'Ronde 2 · Politiek & Wereld 2026',
      category: '🌍 Gebeurtenissen NL & Buitenland 2026',
      type: 'open',
      mediaType: 'photo',
      mediaUrl: 'assets/q-spacex.jpg',
      mediaCaption: 'Beursgang SpaceX · Juni 2026',
      difficulty: 1,
      timeLimit: 25,
      text: 'Door de gigantische beursgang van ruimtevaartbedrijf SpaceX in juni 2026 werd één ondernemer de allereerste persoon ter wereld met een vermogen boven de 1.000 miljard dollar (een biljonair). Wie is deze man?',
      acceptedAnswers: ['Elon Musk', 'Musk', 'Illon Musk'],
      correctDisplay: 'Elon Musk',
      revealImage: 'assets/a-spacex.jpg',
      funFact: 'Op 12 juni 2026 maakte SpaceX de grootste beursgang ooit op de Nasdaq, waardoor Elon Musk officieel de eerste dollar-biljonair ter wereld werd!',
      simulatedAnswers: {
        p1: { value: 'Elon Musk', speedRatio: 0.92 },
        p2: { value: 'Musk', speedRatio: 0.88 },
        p3: { value: 'Elon Musk', speedRatio: 0.84 },
        p4: { value: 'Jeff Bezos', speedRatio: 0.68 },
        p5: { value: 'Elon Musk', speedRatio: 0.80 },
        p6: { value: 'Elon Muskk', speedRatio: 0.76 }
      }
    },
    {
      id: 'q14',
      round: 'Ronde 3 · Muziek & Cultuur 2026',
      category: '📚 Literatuur',
      type: 'mc',
      mediaType: 'photo',
      mediaUrl: 'assets/q-office-books.jpg',
      mediaCaption: 'In memoriam · Paulien Cornelisse (1976–2026)',
      difficulty: 1,
      timeLimit: 25,
      text: 'In september 2026 overleed schrijfster en cabaretière Paulien Cornelisse op 50-jarige leeftijd. In 2025 won zij nog de NS Publieksprijs met een geliefd boek over een bijzonder kantoor-dier. Over welk dier schreef zij?',
      options: [
        'Hamster',
        'Cavia',
        'Egel',
        'Konijn'
      ],
      correctIndex: 1,
      correctDisplay: 'B · Cavia (De verwarde cavia – Terug op kantoor)',
      revealImage: 'assets/a-cavia.jpg',
      funFact: 'Paulien Cornelisse won in november 2025 de NS Publieksprijs met "De verwarde cavia – Terug op kantoor", over de beroemde kantoorcavia Caaf.',
      simulatedAnswers: {
        p1: { value: 1, speedRatio: 0.90 },
        p2: { value: 1, speedRatio: 0.84 },
        p3: { value: 1, speedRatio: 0.80 },
        p4: { value: 0, speedRatio: 0.72 },
        p5: { value: 1, speedRatio: 0.78 },
        p6: { value: 2, speedRatio: 0.66 }
      }
    },
    {
      id: 'q15',
      round: 'Ronde 3 · TV & Cultuur 2026',
      category: '📺 TV & Entertainment 2026',
      type: 'mc',
      mediaType: 'photo',
      mediaUrl: 'assets/q-sinterklaas.jpg',
      mediaCaption: 'Het Sinterklaasjournaal · November 2026',
      difficulty: 2,
      timeLimit: 25,
      text: 'Na 15 jaar stopte Stefan de Walle in 2026 als de landelijke Sinterklaas. Welke bekende Nederlandse acteur volgde hem tijdens de intocht in Grave op als de nieuwe Sinterklaas?',
      options: [
        'Frank Lammers',
        'Gijs Naber',
        'Daan Schuurmans',
        'Jeroen van Koningsbrugge'
      ],
      correctIndex: 1,
      correctDisplay: 'B · Gijs Naber',
      revealImage: 'assets/a-sinterklaas.jpg',
      funFact: 'Tijdens de landelijke intocht in Grave op 14 november 2026 werd acteur Gijs Naber officieel onthuld als de opvolger van Stefan de Walle!',
      simulatedAnswers: {
        p1: { value: 1, speedRatio: 0.86 },
        p2: { value: 1, speedRatio: 0.90 },
        p3: { value: 0, speedRatio: 0.74 },
        p4: { value: 1, speedRatio: 0.78 },
        p5: { value: 2, speedRatio: 0.64 },
        p6: { value: 1, speedRatio: 0.82 }
      }
    },
    {
      id: 'q16',
      round: 'Ronde 3 · Natuur & Kennis 2026',
      category: '🌿 Biologie',
      type: 'mc',
      mediaType: 'photo',
      mediaUrl: 'assets/q-vogel.jpg',
      mediaCaption: 'Vogelbescherming Nederland · 2026',
      difficulty: 3,
      timeLimit: 25,
      text: 'Welke kleine roofvogel met grote gele ogen werd door Vogelbescherming Nederland uitgeroepen tot Vogel van het Jaar 2026?',
      options: [
        'De kerkuil',
        'De steenuil',
        'De ijsvogel',
        'De torenvalk'
      ],
      correctIndex: 1,
      correctDisplay: 'B · De steenuil',
      revealImage: 'assets/a-steenuil.jpg',
      funFact: 'Met de uitverkiezing tot Vogel van het Jaar 2026 vroeg Vogelbescherming extra aandacht voor het behoud van rustige, rommelige erfhoekjes voor de kleine steenuil!',
      simulatedAnswers: {
        p1: { value: 1, speedRatio: 0.84 },
        p2: { value: 0, speedRatio: 0.78 },
        p3: { value: 1, speedRatio: 0.86 },
        p4: { value: 1, speedRatio: 0.72 },
        p5: { value: 2, speedRatio: 0.68 },
        p6: { value: 1, speedRatio: 0.80 }
      }
    }
  ],

  normalize(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  },

  levenshtein(a, b) {
    // Optimal String Alignment (Damerau-Levenshtein): 1 adjacent letter swap = 1 edit
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
        }
      }
    }
    return dp[m][n];
  },

  fuzzyTolerance(normTarget) {
    const len = normTarget.length;
    if (len <= 3) return 0;      // e.g. RUR -> exact only (explicit variants in acceptedAnswers)
    if (len <= 8) return 1;      // e.g. Canada (6), Dokkum (6), Musk (4) -> max 1 edit ("Panama" dist 2 rejected!)
    return 2;                    // e.g. De Bondgenoten (14), Pijnstiller (11) -> max 2 edits
  },

  checkOpenAnswer(given, acceptedList) {
    const normGiven = window.KerstData.normalize(given);
    if (!normGiven) return { correct: false, fuzzyApproved: false, borderline: false };

    const list = Array.isArray(acceptedList) ? acceptedList : [acceptedList];
    // Pass 1: exact match against any explicitly accepted answer / variant (e.g. "Kanada", "Dokum")
    for (const acc of list) {
      const normAcc = window.KerstData.normalize(acc);
      if (normAcc && normGiven === normAcc) {
        return { correct: true, fuzzyApproved: false, borderline: false };
      }
    }

    // Pass 2: strict typo tolerance (prevents false positives like "Panama" for "Canada")
    let borderline = false;
    for (const acc of list) {
      const normAcc = window.KerstData.normalize(acc);
      if (!normAcc) continue;
      const dist = window.KerstData.levenshtein(normGiven, normAcc);
      const maxTol = window.KerstData.fuzzyTolerance(normAcc);
      const maxLen = Math.max(normGiven.length, normAcc.length);
      const ratioOk = maxLen > 0 && (dist / maxLen) <= 0.22;
      const firstCharOk = normGiven[0] === normAcc[0];

      if (maxTol > 0 && dist <= maxTol && ratioOk && (normAcc.length >= 5 || firstCharOk)) {
        // For short 5-8 char words with 1 edit, require matching first char OR length >= 6
        if (normAcc.length <= 5 && !firstCharOk) {
          borderline = true;
          continue;
        }
        return { correct: true, fuzzyApproved: true, borderline: false };
      }
      if (dist <= maxTol + 1 && dist <= 2 && maxLen >= 5) {
        borderline = true;
      }
    }
    return { correct: false, fuzzyApproved: false, borderline };
  },

  /**
   * Checks a 2-part open question (e.g. Title + Artist):
   * Returns { matchedCount: 0|1|2, fuzzyApproved: boolean, borderline: boolean }
   */
  checkPartialOpenAnswer(given, partialParts) {
    const normGiven = window.KerstData.normalize(given);
    if (!normGiven || !partialParts) return { matchedCount: 0, fuzzyApproved: false, borderline: false };

    const matchesGroup = (variants) => {
      let borderline = false;
      for (const v of variants) {
        const nv = window.KerstData.normalize(v);
        if (!nv) continue;
        if (normGiven.includes(nv)) return { hit: true, fuzzy: false, borderline: false };
      }
      const words = normGiven.split(' ');
      for (const v of variants) {
        const nv = window.KerstData.normalize(v);
        if (!nv) continue;
        const vWords = nv.split(' ').length;
        const tol = window.KerstData.fuzzyTolerance(nv);
        for (let i = 0; i <= Math.max(0, words.length - vWords); i++) {
          const slice = words.slice(i, i + vWords).join(' ');
          const dist = window.KerstData.levenshtein(slice, nv);
          const maxLen = Math.max(slice.length, nv.length);
          if (tol > 0 && dist <= tol && (dist / maxLen) <= 0.22) {
            return { hit: true, fuzzy: dist > 0, borderline: false };
          }
          if (dist <= tol + 1 && dist <= 2) borderline = true;
        }
      }
      return { hit: false, fuzzy: false, borderline };
    };

    const a = matchesGroup(partialParts.partA || []);
    const b = matchesGroup(partialParts.partB || []);
    return {
      matchedCount: (a.hit ? 1 : 0) + (b.hit ? 1 : 0),
      fuzzyApproved: a.fuzzy || b.fuzzy,
      borderline: (!a.hit && a.borderline) || (!b.hit && b.borderline)
    };
  }
};
