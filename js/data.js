// All the club's content lives here. Edit this file to update the site: no build step.

export const CLUB = {
  name: 'DRMC Film and Photography Club',
  short: 'DRMCFPC',
  college: 'Dhaka Residential Model College',
  address: 'Dhaka Residential Model College, Mirpur Road, Mohammadpur, Dhaka-1207, Bangladesh',
  founded: 2014,
  tagline: 'Home of Creatives',
  socials: {
    instagram: { label: 'Instagram', handle: '@drmcfpc', url: 'https://instagram.com/drmcfpc' },
    facebook: { label: 'Facebook', handle: 'facebook.com/drmcfpc', url: 'https://facebook.com/drmcfpc' },
    whatsapp: { label: 'WhatsApp', handle: '+880 1916-047819', url: 'https://wa.me/8801916047819' },
    email: { label: 'Email', handle: 'drmcfpc@gmail.com', url: 'mailto:drmcfpc@gmail.com' },
  },
  map: {
    // keyless Google Maps embed of the campus
    embed: 'https://www.google.com/maps?q=Dhaka+Residential+Model+College,+Mirpur+Road,+Mohammadpur,+Dhaka+1207&z=16&output=embed',
    link: 'https://share.google/A2N9Sa1bCYOQaiSJk',
  },
};

// Shown on every loading screen, one at a time.
export const FACTS = [
  "DRMCFPC started in 2014 as the 'DRMC Art and Photography Club'.",
  'We officially added "Film" to our name in 2023 to become DRMCFPC.',
  'DRMCFPC hosted its very first fest the exact same year it was founded: 2014.',
  'Our 2018 Art and Music Festival set a massive milestone for club popularity.',
  "Even the 2020 lockdown couldn't stop us. We took exhibitions and seminars online.",
  'The 6th National Fest in 2021 was our first major offline comeback after Covid-19.',
  'Our 7th National Fest in 2023 is the biggest and most celebrated event in club history.',
  'Icons like Hasan Saifuddin Chandan and Din Muhammad Shibli joined our virtual mega fest.',
  'DRMCFPC is one of the first clubs to turn a campus hobby into a career launchpad.',
  'Every photograph in our exhibitions is hand-picked by an Honorable Jury Board.',
  "We've hosted workshops, wall magazines, and short film contests alongside our national fests.",
  'The word "photography" literally translates to "drawing with light".',
  'Lowering your ISO reduces grain and keeps your night shots crisp.',
  'The Rule of Thirds almost always makes a subject stronger than dead center.',
  'In filmmaking, the 180-degree shutter rule gives you the most natural motion blur.',
  "Golden hour isn't just for portraits. It's free cinematic lighting for outdoor films.",
  'Bad audio ruins a great film faster than bad video ever will.',
  'Shooting in RAW gives you way more room to save overexposed highlights in post.',
  'A lower f-stop number (like f/1.8) gives you a wider aperture and blurrier background.',
  'Most Hollywood movies are still shot at 24 frames per second for that cinematic feel.',
  'The very first permanent photograph took 8 hours of exposure in 1826.',
  'Leading lines naturally guide the viewer’s eye straight to your main subject.',
  'Shooting through objects (like leaves or fences) adds instant depth to flat scenes.',
  'A 50mm lens is called the "nifty fifty" because it mimics the natural human eye perspective.',
  "White balance isn't just for fixing colors. You can shift it to set a film's mood.",
  'Hard light creates sharp shadows; diffused light (like clouds) softens skin tones.',
  "Exposing for the highlights is safer because blown-out whites can't be recovered.",
  'In cinema, the "J-cut" lets you hear the next scene\'s audio before you see it.',
  'Negative space around a subject can make a photo feel way more dramatic and minimal.',
  "The Lumière brothers held the world's first paid public film screening in 1895.",
  "A tripod isn't just for stability. It lets you slow down and nail your composition.",
  'Moving your feet is almost always better than using digital zoom.',
  'Catchlights in a subject’s eyes instantly bring a portrait to life.',
  'The Kuleshov Effect proves that editing two shots together creates new emotional meaning.',
  'Blue hour happens right before sunrise and right after sunset. Perfect for moody street shots.',
  'Higher shutter speeds (like 1/1000s) freeze fast action with zero motion blur.',
  'In film, silence can often build more tension than a dramatic soundtrack.',
  'Dirtying your frame with a subtle foreground element instantly adds a cinematic look.',
  'Backlighting creates a natural rim light that separates your subject from the background.',
  "Color grading isn't a filter. It's how filmmakers steer an audience's subconscious mood.",
  "A lens hood doesn't just block sun flare; it's also your lens's best bumper.",
  'The "Dutch angle" (tilting the camera) subtly signals unease or chaos in a scene.',
  'Always focus on the eye closest to the camera when shooting tight portraits.',
  'Natural shadows add texture and three-dimensional shape to otherwise boring photos.',
  'Shooting slightly low makes your subject look heroic; shooting high makes them vulnerable.',
  'Clean your lens before every shoot. A single fingerprint kills contrast.',
  "Storyboarding saves you hours of guesswork once you're actually on set.",
  'Room tone (recording 30 seconds of silence on set) is a lifesaver during film editing.',
  'The best camera is always the one you have with you when the moment happens.',
  'Limitations breed creativity. Some of the best films were shot on a single lens.',
];

// National fests. `poster` paths are in assets/fests/. Entries with `note` have no archived details yet.
export const FESTS = [
  {
    n: 1, year: 2014, title: 'The first DRMC fest', dates: '2014', venue: 'Dhaka Residential Model College',
    note: 'The club hosted its very first fest in the same year it was founded, as the DRMC Art and Photography Club. Posters and details from this one are still being dug out of the archive.',
  },
  {
    n: 2, year: 2015, title: '2nd DRMC–Universal Food National Art & Photo Fest ’15', short: 'Art & Photo Fest ’15',
    dates: '28–30 January 2015', venue: 'Dhaka Residential Model College', poster: 'assets/fests/2015-art-photo-fest.webp',
    summary: 'Organized by the DRMC Art & Craft Department at Dhaka Residential Model College, with Universal Food Ltd. as title sponsor. Partners included Green, The Daily Star, ATN News, Champs21 and Anti Noise Bangladesh. Three days of inter-school and college competitions, exhibitions, seminars and a cultural performance.',
    sections: [
      { h: 'Schedule', items: [
        ['Day 1 (28 Jan)', 'Inauguration; photography, craft and wall magazine exhibition; Art competitions (Junior, Secondary Color, Senior Sketch); Art, Photography and Cartoon seminars; Movie Show; Planchette Debate.'],
        ['Day 2 (29 Jan)', 'Short film screening; Art competitions (Secondary Sketch, Senior Color, Senior Portrait); written Quiz with Senior and Secondary finals; cultural performance in the evening.'],
        ['Day 3 (30 Jan)', 'Closing ceremony, followed by the Mega Quiz.'],
      ] },
      { h: 'Competitions', items: [
        ['Photography', 'Open theme with six categories: Landscape, Portrait, Life Style, Abstract, Still Life and Wildlife.'],
        ['Wall Magazine and Scrapbook', 'Secondary (IX–X) and Senior (XI–XII) groups. Wall magazines were 4×5 feet, made by teams of three.'],
        ['Short Film', 'For college and university participants, 1–15 minutes, open subject.'],
        ['Also', 'Art, Craft, Quiz and Seminars.'],
      ] },
    ],
    stats: [['3', 'days'], ['6', 'photo categories'], ['5', 'partners']],
  },
  {
    n: 3, year: 2017, title: '3rd DRMC Art & Music Fest ’17', short: 'Art & Music Fest ’17',
    dates: '2–4 February 2017', venue: 'Dhaka Residential Model College', poster: 'assets/fests/2017-art-music-fest.webp',
    summary: 'Three days at Dhaka Residential Model College, with an exhibition of craft, photography, wall magazines and scrapbooks running through the fest. It closed on 4 February with a cultural evening featuring a concert by the band Joler Gaan at the Bototola. The poster shown is the concert announcement.',
    sections: [
      { h: 'Schedule', items: [
        ['Day 1 (2 Feb)', 'Inauguration; Art competitions; Rabindra and Nazrul Sangeet; Cartoon and Art seminars; Short Film Projection.'],
        ['Day 2 (3 Feb)', 'Sketch, Contemporary Song and Cartoon competitions; Photography seminar; Hearing & Drawing; Folk Song; Mannequin Challenge.'],
        ['Day 3 (4 Feb)', 'Patriotic and Folk song (Junior); closing ceremony; cultural ceremony and concert.'],
      ] },
      { h: 'Competitions', items: [
        ['Groups', 'Junior (Class VI–VIII) and Senior (Class IX–XII). Art was open-subject, with Sketch in pencil, pen, charcoal or colour pencil and Color in open media.'],
        ['Photography', 'Single photos in Color and Black & White, Photo Story and Mobile Photography.'],
        ['Wall Magazine & Craft', 'Wall magazines 4×5 feet, teams of three. Craft: one craft per participant, submitted on the spot.'],
        ['Short Film & Music', 'Short films at college and university level, 1–10 minutes. Music: recorded audio entries, tabla and harmonium provided.'],
        ['Mannequin Challenge', 'Introduced for the first time, with prizes for the best three videos.'],
      ] },
    ],
    stats: [['3', 'days'], ['1st', 'Mannequin Challenge'], ['Joler Gaan', 'closing concert']],
  },
  {
    n: 4, year: 2018, title: '4th DRMC–Prothom Alo Art & Music Fest ’18', short: 'Prothom Alo Art & Music Fest ’18',
    dates: '3–4 February 2018', venue: 'Dhaka Residential Model College', poster: 'assets/fests/2018-art-music-fest.webp',
    summary: 'Presented jointly by the DRMC Art & Photography Club and the Remians Music Club, powered by Nilsagor Group. The fest brought together 21 events across art, photography, film, music and general knowledge, open to school, college and university participants.',
    sections: [
      { h: 'Competitions', items: [
        ['Art groups', 'Junior (VI–VIII), Secondary (IX–X) and Senior (XI–XII), with Sketch and Open categories. Craft, Wall Magazine and Scrapbook followed the same groups.'],
        ['Photography', 'DSLR themes were Landscape, Wildlife, Portrait, Street and Manipulation. Photo Story used 6–9 photos per story, plus Mobile Photography.'],
        ['Live Photography', 'Limited to 20 participants, who photographed the fest on campus. Digital Graphics Design: .ai or .psd files, posters and banners included.'],
        ['Short Film and Documentary', '1–10 minutes, for school (VIII–X), college and university.'],
        ['Music', 'Junior (Rabindra/Nazrul, Patriotic) and Senior (Rabindra, Nazrul, Contemporary, Folk).'],
      ] },
      { h: 'Quizzes and more', items: [
        ['Olympiads', 'Written Arts & Crafts, Photography and Music Olympiads; Quiz; Pop-culture Quiz on movies, TV series and literature.'],
        ['Extempore Speech', 'For Class IX–XII: speakers drew a topic by lottery three minutes before speaking, with a three-minute limit.'],
        ['Paraphernalia (Saptabarna / Gaaner Koli)', 'Teams of three sang Bangla songs starting with a chosen letter.'],
        ['Hearing & Drawing', 'Drawing to a song played live; top three awarded. Mannequin Challenge: best three videos awarded.'],
      ] },
    ],
    stats: [['21', 'events'], ['2', 'clubs, one fest'], ['20', 'live photographers']],
  },
  {
    n: 5, year: 2019, title: '5th DRMC–Prothom Alo National Art & Music Festival 2019', short: 'National Art & Music Festival 2019',
    dates: '3–5 February 2019', venue: 'Dhaka Residential Model College', poster: 'assets/fests/2019-national-art-music-festival.webp',
    summary: 'The second joint fest of the DRMC Art & Photography Club and the Remians Music Club, and the biggest so far: 32 events for four groups, Junior (VI–VIII), Secondary (IX–X), Senior (XI–XII) and University. Participants and visitors entered the campus with their student ID cards.',
    sections: [
      { h: 'Photography and art', items: [
        ['Photography', 'DSLR, Mobile and Live Photography (limited to 40 participants) and Photo Story with 3–8 photos per story. Selected photographers received a framed print and a participation certificate.'],
        ['Art', 'Open (Junior, Secondary, Senior) and Sketch (Secondary, Senior); Fantasy Character Art on cartoon, comic, anime and movie characters.'],
        ['Craft, Wall Magazine and Scrapbook', 'Wall magazines up to 5×5 feet, teams of up to three from one institution.'],
        ['Art Exhibition', 'Selected artworks, up to quarter-sheet size, mounted in an art corner. Origami: 30-minute challenge. Listening and Drawing: top five awarded.'],
      ] },
      { h: 'Film, quizzes and music', items: [
        ['Film & Design', 'Short Film Projection (1–15 minutes) and Digital Graphics Designing for Senior and University.'],
        ['Pop Culture Quiz', 'Teams of three on Movies (Dark Knight trilogy, Robert Langdon series), TV (Peaky Blinders, Narcos, Sherlock) and Literature (Feluda, Himu).'],
        ['Metalhead Quiz', 'A first, covering the metal scene from the 1980s to 2000s. Comic Cooking: original 1–3 page comics, top three awarded.'],
        ['Olympiads & Music', 'Olympiads in Arts & Crafts, Photography and Music; Rabindra, Nazrul, Folk, Contemporary and Patriotic music competitions; Paraphernalia; Memelord Contest.'],
        ['Seminars', 'Music, photography and cartoons.'],
      ] },
    ],
    stats: [['32', 'events'], ['4', 'groups'], ['40', 'live photographers']],
  },
  {
    n: 6, year: 2021, title: '6th DRMC National Fest', dates: '2021', venue: 'Dhaka Residential Model College',
    note: 'Our first major offline comeback after Covid-19. In 2020, when the lockdown shut the campus, the club took its exhibitions and seminars online, with icons like Hasan Saifuddin Chandan and Din Muhammad Shibli joining the virtual mega fest.',
  },
  {
    n: 7, year: 2023, title: '7th DRMC National Photography Fest 2023', short: 'National Photography Fest 2023',
    dates: '31 January – 2 February 2023', venue: 'Dhaka Residential Model College', poster: 'assets/fests/2023-national-photography-fest.webp', highlight: 'Biggest fest in club history',
    summary: 'A photography-only fest hosted by the DRMC Photography Club at Dhaka Residential Model College, sponsored by Samaira Group. Judge-selected photos were framed and displayed in a gallery, with a prize pool for the winners. Exhibitions used Junior (Class VII–X) and Senior (Class XI–University) categories.',
    sections: [
      { h: 'Photography events', items: [
        ['DSLR and Mobile Photo Exhibitions', 'Themed events: Portrait (DSLR or mirrorless), Macro, Automobile, Architectural and Eagle’s Eye, a drone photography event.'],
        ['Photo Manipulation', 'The one event where digital editing was allowed. Photo Story: a story of 50–100 words.'],
        ['Live Photography & Studio', 'Live photography on campus, within set limits. Photo Studio: shoot in a studio space; the best two photos entered selection.'],
        ['Cinematography', 'Videos of 1–10 minutes, landscape format, from mobile, DSLR or drone.'],
      ] },
      { h: 'Games and learning', items: [
        ['Photo Puzzle', 'Teams of two memorise a photograph, then rebuild it as a puzzle on a board; 48 teams in knockout rounds.'],
        ['Photo Hunt', 'Teams of three get 30 minutes to find hidden photographs from picture clues, with 15 teams per category.'],
        ['Photography Quiz and Olympiad', 'Written events for Secondary (IX–X) and Senior (XI–University), free to enter.'],
        ['Workshop', 'An in-depth session led by a professional photographer. Also Meme Showdown.'],
      ] },
    ],
    stats: [['16', 'events'], ['48', 'puzzle teams'], ['1', 'drone category']],
  },
  {
    n: 8, year: 2024, title: '8th DRMC National Film & Photography Fest 2024', short: 'National Film & Photography Fest 2024',
    dates: '24–26 October 2024', venue: 'Dhaka Residential Model College', poster: 'assets/fests/2024-national-film-photography-fest.webp', highlight: '“Home of Creatives”',
    summary: '“Home of Creatives.” The first fest under the DRMC Film and Photography Club name, adding film to the photography events. It introduced two award programmes and many team events open to everyone, with no institutional or age limits.',
    sections: [
      { h: 'Spotlight awards', items: [
        ['Spotlight Photography Awards', 'Best Mobile Photographer and Best DSLR Photographer, with astrophotography entries. Up to five photos per participant; selected photos were exhibited.'],
        ['Judging', 'Industry professionals scored creativity, technical precision and visual impact, with visitor voting also counting.'],
        ['Spotlight Film Awards', 'Best Cinematography (under 2 minutes), Stop Motion, Reel and Best Short Film (under 10 minutes). Selected films were screened in the college auditorium.'],
      ] },
      { h: 'Games and quizzes', items: [
        ['Games', 'Photo Puzzle (teams of two), Photo Hunt (2–3 members; a quiz round, then photo clues across campus) and Spot the Difference (solo). Also MemeCon and a Gaming Contest.'],
        ['Quizzes', 'Harry Potter, Friends, Game of Thrones, K-Drama (Business Proposal, Queen of Tears), Anime (Naruto, Attack on Titan, Jujutsu Kaisen), Ghibli, and Marvel vs DC.'],
        ['Quiz format', 'A written round, then the top six teams in a buzzer final. Teams of 2–3, or solo.'],
        ['Also', 'Photo Olympiad, Live Quiz on Movie Clips, Acoustic Session and a Workshop.'],
      ] },
    ],
    stats: [['2', 'award programmes'], ['0', 'age limits'], ['22', 'events']],
  },
];

// College leadership, shown above the executive panel in this order. Someone without a photo and a name is left out
// until both are filled in, so the moderator's card appears by itself once `name` and `photo` are set.
export const LEADERS = [
  { name: 'Fatema Zohra', role: 'Principal', photo: 'assets/team/principal.webp' },
  { name: 'Jahed Sir', role: 'Chief Club Coordinator', photo: 'assets/team/chief-club-coordinator.webp' },
  { name: '', role: 'Moderator', photo: '' },
];

// Executive panel. Photos are 4:5 WebP in assets/team/, each in two sizes: name.webp (720 px) and name-400.webp for phones.
export const PANEL = {
  current: {
    session: '2026–2027',
    members: [
      { name: 'Mohammad Rupom Hasan', role: 'President', photo: 'assets/team/rupom.webp' },
      { name: 'Tahmid Irteza Dhrubo', role: 'General Secretary', photo: 'assets/team/dhrubo.webp' },
      { name: 'Tasdid Ahmed Tahsan', role: 'Vice President (Morning)', photo: 'assets/team/tahsan.webp' },
      { name: 'Mahidul Hasan Omi', role: 'Vice President (Day)', photo: 'assets/team/omi.webp' },
      { name: 'Safat Ishraq', role: 'Joint Secretary (Administration)', photo: 'assets/team/safat.webp' },
      { name: 'Adib Abrar', role: 'Joint Secretary (Management)', photo: 'assets/team/adib-abrar.webp' },
      { name: 'Azwad Sadat', role: 'Organizing Secretary', photo: 'assets/team/azwad.webp' },
      { name: 'Shadman Amir Rafin', role: 'Creative Affairs Secretary', photo: 'assets/team/rafin.webp' },
      { name: 'Abrar Hossain', role: 'Office Secretary', photo: 'assets/team/abrar.webp' },
      { name: 'Walid Hossen Sabit', role: 'Treasurer', photo: 'assets/team/sabit.webp' },
      { name: 'Sifat Sadik Islam', role: 'Human Resource Secretary', photo: 'assets/team/sadik.webp' },
    ],
  },
  // Earlier panels, newest first, from PANNEL/Database - FPC Executive Panels.xlsx (names and roles only).
  past: [
    {
      "session": "2025–2026",
      "names": [
        {
          "name": "Samawat Kabir",
          "role": "President"
        },
        {
          "name": "Tahmidur Rahman",
          "role": "General Secretary"
        },
        {
          "name": "Mobinur Rahman Mahee",
          "role": "Vice President (Morning)"
        },
        {
          "name": "MD Ahnaf Abid Pranto",
          "role": "Vice President (Day)"
        },
        {
          "name": "Mehrab Ahamed Shafin",
          "role": "Joint Secretary (Morning)"
        },
        {
          "name": "Md. Ridwanur Rahman",
          "role": "Joint Secretary (Day)"
        },
        {
          "name": "Ruknin Hassan",
          "role": "Organizing Secretary"
        },
        {
          "name": "Mridha Harun Md Samin",
          "role": "Office Secretary"
        },
        {
          "name": "Naser Abdullah Nayek",
          "role": "Publication Secretary"
        },
        {
          "name": "Ashfiqur Rahman Zabir",
          "role": "Graphics Secretary"
        },
        {
          "name": "Mohammad Ozair",
          "role": "Treasurer"
        },
        {
          "name": "Kasim Nur Naqib",
          "role": "External Affairs Secretary"
        },
        {
          "name": "Mirza Ashfi",
          "role": "Human Resource Secretary"
        }
      ]
    },
    {
      "session": "2023–2024",
      "names": [
        {
          "name": "Shehab Shahriar Fardin",
          "role": "President"
        },
        {
          "name": "Rezwat Jahan Razin",
          "role": "General Secretary"
        },
        {
          "name": "Nazib Rahman Salat",
          "role": "Vice President (Central)"
        },
        {
          "name": "Shahad Nahin Borno",
          "role": "Vice President (Admin)"
        },
        {
          "name": "Khaliq Uz Zaman Chowdhury",
          "role": "Joint Secretary (General)"
        },
        {
          "name": "Kazi Imtiaz Arefin",
          "role": "Joint Secretary (Management)"
        },
        {
          "name": "Shahriar Arko",
          "role": "Head of Creative"
        },
        {
          "name": "Abu Ifran Arib",
          "role": "Organizing Secretary"
        },
        {
          "name": "Tahmid Hasan",
          "role": "Office Secretary"
        },
        {
          "name": "Md. Abir Ul Haque",
          "role": "Photography & Graphics Secretary"
        },
        {
          "name": "Mahmudul Hasan Mubin",
          "role": "Treasurer"
        },
        {
          "name": "Sejan Mahmud",
          "role": "Publication Secretary"
        },
        {
          "name": "Nahian Safwan",
          "role": "Human Resource"
        }
      ],
      "highlights": [
        "Secured 4th position in the event \"Bangladesh Youth Photography Exhibit-Season 2\" organized by Glory Photography Ltd.",
        "Events organised: Winter Through The Lens (Online photo contest)."
      ]
    },
    {
      "session": "2023",
      "names": [
        {
          "name": "Abrar Daiyan",
          "role": "President"
        },
        {
          "name": "Rubaiyat Been Haider",
          "role": "General Secretary"
        },
        {
          "name": "Ishateer Radiyat",
          "role": "Vice President"
        },
        {
          "name": "Ratul Hasan Khan",
          "role": "Joint Secretary Morning"
        },
        {
          "name": "Bibak Kumer Sarker",
          "role": "Joint Secretary Day"
        },
        {
          "name": "Md. Azmayeen Fayekh",
          "role": "Organizing Secretary"
        },
        {
          "name": "Khandoker Samin Yeasir",
          "role": "Office Secretary"
        },
        {
          "name": "Abu Bakkar Siddique Ridwan",
          "role": "Treasurer"
        },
        {
          "name": "Maruf Hasan Murad",
          "role": "Publication Secretary"
        },
        {
          "name": "Mehedi Hasan Shuvo",
          "role": "Photography and Graphics Secretary"
        },
        {
          "name": "Yousuf Hasan Efty",
          "role": "External Affairs Secretary"
        }
      ],
      "note": "Founding panel of DRMC Film and Photography Club.",
      "highlights": [
        "Organiser of 7th DRMC Samaira Group National Photography Fest 2023.",
        "Launched Spotlight Magazine.",
        "Made club's first website.",
        "Host of RLC x DRMCFPC presents Shortfilm Contest 2023.",
        "Gave free video editing course to its club members."
      ]
    },
    {
      "session": "2021–2022",
      "names": [
        {
          "name": "Md Muhtasim Sarker",
          "role": "President"
        },
        {
          "name": "Arafat Islam Emon",
          "role": "General Secretary"
        },
        {
          "name": "Md Shahidur rahman Razon",
          "role": "Vice President Morning"
        },
        {
          "name": "Mir Muhaiminul Shakkhor",
          "role": "Vice President Day"
        },
        {
          "name": "Ahmed Hamim Anonto",
          "role": "Joint Secretary"
        },
        {
          "name": "K.M. Fazlay Rabbie Onindo",
          "role": "Organizing Secretary"
        },
        {
          "name": "Hamim Gazi",
          "role": "Office Secretary"
        },
        {
          "name": "Ahmed Mahir Daiyan",
          "role": "Treasurer"
        },
        {
          "name": "Sazedur Rahman Sunny",
          "role": "Publication Secretary"
        },
        {
          "name": "Md. Moshiur Rahman Khan Asif",
          "role": "A. Publication Secretary"
        },
        {
          "name": "Nafis Ahnaf",
          "role": "Photography and Graphics Secretary"
        },
        {
          "name": "Abrar Daiyan",
          "role": "Internal & External Affairs Secretary"
        }
      ]
    },
    {
      "session": "2020–2021",
      "names": [
        {
          "name": "সাকলাইন রিজভী",
          "role": "President"
        },
        {
          "name": "রাশেদুল ইসলাম রাতুল",
          "role": "General Secretary"
        },
        {
          "name": "রাফিত রায়ান অরিত",
          "role": "Vice President"
        },
        {
          "name": "মাসাবি আল হক",
          "role": "Joint Secretary"
        },
        {
          "name": "মো: আব্দুল রাফি বেগ",
          "role": "Joint Secretary"
        },
        {
          "name": "মো: আরাফাত ইসলাম",
          "role": "Organizing Secretary"
        },
        {
          "name": "আহমেদ হামিম অনন্ত",
          "role": "Treasurer"
        },
        {
          "name": "মো: শহিদুর রহমান রাজন",
          "role": "Office Secretary"
        },
        {
          "name": "মো: মুহতাসিম সরকার মিহাদ",
          "role": "Photography and Graphics Secretary"
        },
        {
          "name": "মাসমুম তাইফ",
          "role": "External Affairs Secretary"
        }
      ]
    },
    {
      "session": "2019–2020",
      "names": [
        {
          "name": "Yeameen Iqbal Sabath",
          "role": "President"
        },
        {
          "name": "Ahnaf Ahmed Safwat Reza",
          "role": "General Secretary"
        },
        {
          "name": "Irtiza Ahmed Miazee",
          "role": "Vice President (Morning)"
        },
        {
          "name": "Ziaur Akib",
          "role": "Vice President (Day)"
        },
        {
          "name": "Efty Hasan Aontu",
          "role": "Joint Secretary"
        },
        {
          "name": "Adnan Sami",
          "role": "Organizing Secretary"
        },
        {
          "name": "Rafit Rayan Orit",
          "role": "Office Secretary"
        },
        {
          "name": "Arnob Chowdhury Aronno",
          "role": "Treasurer"
        },
        {
          "name": "Maasaabee Al haque",
          "role": "Publication Secretary"
        },
        {
          "name": "Saqlain Rizve",
          "role": "Photography and Graphics Secretary"
        },
        {
          "name": "Rafi Beg",
          "role": "Internal Affairs Secretary"
        },
        {
          "name": "Sayed Ashraful Islam Opin",
          "role": "External Affairs Secretary"
        }
      ],
      "note": "Founding panel of DRMC Photography Club."
    },
    {
      "session": "2018–2019",
      "names": [
        {
          "name": "Md Naved Emtiaz Chowdhury",
          "role": "President"
        },
        {
          "name": "Fardin Ibn Zaman",
          "role": "General Secretary"
        },
        {
          "name": "Shahrukh Zayed",
          "role": "Vice President"
        },
        {
          "name": "Raiyan-Ur-Rashid Khan",
          "role": "Joint Secretary"
        },
        {
          "name": "Muhaimen Atiq Khan",
          "role": "Joint Secretary"
        },
        {
          "name": "Farhan Tahmid",
          "role": "Organizing Secretary"
        },
        {
          "name": "Md Ashik Raj",
          "role": "Office Secretary"
        },
        {
          "name": "Misbahul Islam",
          "role": "Office Secretary"
        },
        {
          "name": "Taswar Ahmed",
          "role": "Treasurer"
        },
        {
          "name": "Fahim Tazwar",
          "role": "Publication Secretary"
        },
        {
          "name": "Yeaminul Haque",
          "role": "Photography & Graphics Secretary"
        },
        {
          "name": "Partha Saha",
          "role": "Art & Craft Secretary"
        },
        {
          "name": "Ashfaque Ahmed",
          "role": "Cultural Secretary"
        },
        {
          "name": "Shamim Hasan Dhrubo",
          "role": "Wall-Magazine Secretary"
        }
      ]
    },
    {
      "session": "2017–2018",
      "names": [
        {
          "name": "Ohin Sarwar",
          "role": "President"
        },
        {
          "name": "Azmain Mahmud",
          "role": "General Secretary"
        },
        {
          "name": "Shahriar Tanmoy",
          "role": "Vice President"
        },
        {
          "name": "Hasib Rahman",
          "role": "Joint Secretary"
        },
        {
          "name": "Sheikh Mashud Abir",
          "role": "Organizing Secretary"
        },
        {
          "name": "Md. Mokhtadir Hossain",
          "role": "Office Secretary"
        },
        {
          "name": "Safayet Nabil",
          "role": "Office Secretary"
        },
        {
          "name": "Safwan Muhammad",
          "role": "Publication Secretary"
        },
        {
          "name": "Tawfiq Ahmed Fuad",
          "role": "Cultural Organizer"
        },
        {
          "name": "Rabindranath Roy",
          "role": "Cultural Secretary"
        },
        {
          "name": "Redwan Kabir Anik",
          "role": "Art & Craft Secretary"
        },
        {
          "name": "Sumain Rafin",
          "role": "Wall Magazine Secretary"
        },
        {
          "name": "Chandan Saha",
          "role": "Food Management Secretary"
        }
      ],
      "note": "Founding panel of DRMC Art and Photography Club."
    }
  ],
};

// Gallery photos live in js/gallery.js (generated from the GALLERY folder).
export { GALLERY } from './gallery.js';
