/**
 * Archivio di «Ruota della Fortuna · Epifania d'Oriente» (6 gennaio 2027).
 * 30 set primari da 3 frasi (90) + 12 terzetti di riserva per i rilanci dopo la BANCAROTTA (36).
 * Le frasi sono OFFUSCATE (XOR + esadecimale): nel file pubblico non c'è il testo leggibile.
 * Le note di verifica per Francesca stanno solo nel Google Doc di controllo.
 * slotRoster: impronte (hash) dei nickname delle 16 giocatrici in classifica + le 2 organizzatrici,
 * ognuna con un set diverso (slot 0–17). Le nuove arrivate vanno negli slot liberi 18–29.
 */
(function (root) {
  "use strict";
  var RUOTA_REGOLE = {
    version: 1,
    rounds: 3,
    slots: 30,
    chiave: "ruota6gen27",
    costoVocale: 200,
    penalitaConsonanteAssente: 150,
    penalitaSoluzioneErrata: 250,
    bonusRisoluzione: 300,
    bonusPerLetteraCoperta: 25,
    bonusCompletamento: 150,
    slotOverrides: {},
    slotRoster: {
          "380539339": 0,
          "576560601": 1,
          "853244576": 2,
          "1648804788": 3,
          "1923454053": 4,
          "2022433818": 5,
          "2422389866": 6,
          "2562164029": 7,
          "2656147191": 8,
          "3243682134": 9,
          "3296534555": 10,
          "3323503121": 11,
          "3338361435": 16,
          "3495851210": 17,
          "3628061043": 12,
          "3669749400": 13,
          "3789228531": 14,
          "3864623007": 15
    }
  };
  var RUOTA_ARCHIVIO = {
    primarie: [
        {
            "id": "p1-1",
            "set": 0,
            "cat": "K-DRAMA",
            "x": "21243a3d251620242377"
        },
        {
            "id": "p1-2",
            "set": 0,
            "cat": "CINEMA COREANO",
            "x": "22343d35327f3320"
        },
        {
            "id": "p1-3",
            "set": 0,
            "cat": "K-POP & MUSICA",
            "x": "353421332f772a453d666e3e30"
        },
        {
            "id": "p2-1",
            "set": 1,
            "cat": "CINEMA GIAPPONESE",
            "x": "21252626286222214e7360332c"
        },
        {
            "id": "p2-2",
            "set": 1,
            "cat": "ATTORI & REGISTI",
            "x": "303a2133417c282a201f7f3d"
        },
        {
            "id": "p2-3",
            "set": 1,
            "cat": "C-DRAMA & CINA",
            "x": "263d2a5434783324237773"
        },
        {
            "id": "p3-1",
            "set": 2,
            "cat": "K-DRAMA",
            "x": "31272e2729162b2420767e3c324f3b2f163e2a3b"
        },
        {
            "id": "p3-2",
            "set": 2,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "2227263a227334364e7f783c3a213b2a73"
        },
        {
            "id": "p3-3",
            "set": 2,
            "cat": "CINEMA DI HONG KONG",
            "x": "3b3b4f2029734728217d7352332026417a28332b"
        },
        {
            "id": "p4-1",
            "set": 3,
            "cat": "K-DRAMA",
            "x": "36303c3724782324206664523a2954357e22453d6779"
        },
        {
            "id": "p4-2",
            "set": 3,
            "cat": "CINEMA GIAPPONESE",
            "x": "353a2b2e287a2b244e7f7e3c203c542e7822"
        },
        {
            "id": "p4-3",
            "set": 3,
            "cat": "K-POP & MUSICA",
            "x": "30392e372a662e2b25"
        },
        {
            "id": "p5-1",
            "set": 4,
            "cat": "K-DRAMA",
            "x": "372d3b2620793521277c76202c4f353562283720776e5222203b"
        },
        {
            "id": "p5-2",
            "set": 4,
            "cat": "CINEMA COREANO",
            "x": "26272e3d2f16332a4e7062213421"
        },
        {
            "id": "p5-3",
            "set": 4,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "34203c3c287b2e45277c76203c"
        },
        {
            "id": "p6-1",
            "set": 5,
            "cat": "K-DRAMA",
            "x": "23202a312f1628234e667233273c"
        },
        {
            "id": "p6-2",
            "set": 5,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "3f2c4f3a247f202d2c7d65522120202e6428"
        },
        {
            "id": "p6-3",
            "set": 5,
            "cat": "CINEMA CINESE",
            "x": "31272021227e2e2b2912633b322a26417e2e212a777952313d35267929"
        },
        {
            "id": "p7-1",
            "set": 6,
            "cat": "K-DRAMA",
            "x": "3a3a3b312d16232022127b273b2e"
        },
        {
            "id": "p7-2",
            "set": 6,
            "cat": "ATTORI & REGISTI",
            "x": "22343d3f41752f24201f603d3a24"
        },
        {
            "id": "p7-3",
            "set": 6,
            "cat": "K-POP & MUSICA",
            "x": "393c233841622f2c3d127b3d232a"
        },
        {
            "id": "p8-1",
            "set": 7,
            "cat": "K-DRAMA",
            "x": "30203c3d2f7334364e62653d252027207a"
        },
        {
            "id": "p8-2",
            "set": 7,
            "cat": "CINEMA GIAPPONESE",
            "x": "2b3a3a26417826282b"
        },
        {
            "id": "p8-3",
            "set": 7,
            "cat": "C-DRAMA & CINA",
            "x": "3c3c3d2220782645277c17343c3d31"
        },
        {
            "id": "p9-1",
            "set": 8,
            "cat": "K-DRAMA",
            "x": "26222a3a356f4723276472522138312f623e45217c72"
        },
        {
            "id": "p9-2",
            "set": 8,
            "cat": "CINEMA COREANO",
            "x": "3d392b362e6f"
        },
        {
            "id": "p9-3",
            "set": 8,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "213d2636346f26452d60782126263a26"
        },
        {
            "id": "p10-1",
            "set": 9,
            "cat": "K-DRAMA",
            "x": "3f2c4f382e6022452860783f553b3c241634312f60"
        },
        {
            "id": "p10-2",
            "set": 9,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "3a3a38384665472821647e3c324f37206533292b"
        },
        {
            "id": "p10-3",
            "set": 9,
            "cat": "K-POP & MUSICA",
            "x": "362c21352c7f3320"
        },
        {
            "id": "p11-1",
            "set": 10,
            "cat": "K-DRAMA",
            "x": "3b212e31367929452d7e762126"
        },
        {
            "id": "p11-2",
            "set": 10,
            "cat": "CINEMA GIAPPONESE",
            "x": "3627262224162a3c4e717620"
        },
        {
            "id": "p11-3",
            "set": 10,
            "cat": "ATTORI & REGISTI",
            "x": "3a3436352e162a2c37736d333e26"
        },
        {
            "id": "p12-1",
            "set": 11,
            "cat": "K-DRAMA",
            "x": "3e3a39312d6f47373b7c793727"
        },
        {
            "id": "p12-2",
            "set": 11,
            "cat": "CINEMA COREANO",
            "x": "3f30223b337f22364e7d7152383a26257335"
        },
        {
            "id": "p12-3",
            "set": 11,
            "cat": "CINEMA DI HONG KONG",
            "x": "313d3a3a267d2e2b2912722a253d313265"
        },
        {
            "id": "p13-1",
            "set": 12,
            "cat": "K-DRAMA",
            "x": "353a2d382878"
        },
        {
            "id": "p13-2",
            "set": 12,
            "cat": "K-POP & MUSICA",
            "x": "343421202065332c2d1275333736"
        },
        {
            "id": "p13-3",
            "set": 12,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "35272a3535163024227e173d334f37297f2924"
        },
        {
            "id": "p14-1",
            "set": 13,
            "cat": "K-DRAMA",
            "x": "3a3a3c24286226294e627b332c233d3262"
        },
        {
            "id": "p14-2",
            "set": 13,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "35272e22241628234e667f3755293d33732129277764"
        },
        {
            "id": "p14-3",
            "set": 13,
            "cat": "C-DRAMA & CINA",
            "x": "3e3a3931417422313977723c55293528643e452f7c7352312a22287a"
        },
        {
            "id": "p15-1",
            "set": 14,
            "cat": "K-DRAMA",
            "x": "343920232464472a281272243c23"
        },
        {
            "id": "p15-2",
            "set": 14,
            "cat": "CINEMA GIAPPONESE",
            "x": "22303d32247533452c7e6237"
        },
        {
            "id": "p15-3",
            "set": 14,
            "cat": "ATTORI & REGISTI",
            "x": "213a2133417d262b291f7f3d"
        },
        {
            "id": "p16-1",
            "set": 15,
            "cat": "K-DRAMA",
            "x": "213e3654227734312277"
        },
        {
            "id": "p16-2",
            "set": 15,
            "cat": "CINEMA COREANO",
            "x": "263d2a542977292123737e363021"
        },
        {
            "id": "p16-3",
            "set": 15,
            "cat": "K-POP & MUSICA",
            "x": "3e3a3931416524202073653b3a"
        },
        {
            "id": "p17-1",
            "set": 16,
            "cat": "K-DRAMA",
            "x": "3f274f273478342d277c72"
        },
        {
            "id": "p17-2",
            "set": 16,
            "cat": "CINEMA GIAPPONESE",
            "x": "25302e202973352c207517253c3b3c416f2830"
        },
        {
            "id": "p17-3",
            "set": 16,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "352c2a3b2f71252a2575623c32"
        },
        {
            "id": "p18-1",
            "set": 17,
            "cat": "K-DRAMA",
            "x": "243c213724783d2a"
        },
        {
            "id": "p18-2",
            "set": 17,
            "cat": "ATTORI & REGISTI",
            "x": "253a2133417d26374365763b"
        },
        {
            "id": "p18-3",
            "set": 17,
            "cat": "CINEMA CINESE",
            "x": "34343d3136732b294e7f6e5236203a2263252c2077"
        },
        {
            "id": "p19-1",
            "set": 18,
            "cat": "K-DRAMA",
            "x": "20303f383816565c560a"
        },
        {
            "id": "p19-2",
            "set": 18,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "393c243d466547212b7e7e24303d2d41652237387b7437"
        },
        {
            "id": "p19-3",
            "set": 18,
            "cat": "K-POP & MUSICA",
            "x": "36313a59256347212a671a3620"
        },
        {
            "id": "p20-1",
            "set": 19,
            "cat": "K-DRAMA",
            "x": "263d2a54267a283737"
        },
        {
            "id": "p20-2",
            "set": 19,
            "cat": "CINEMA COREANO",
            "x": "36302c3d327f282b4e667852392a353773"
        },
        {
            "id": "p20-3",
            "set": 19,
            "cat": "C-DRAMA & CINA",
            "x": "21212026381628234e6b763c2d265431772b242d77"
        },
        {
            "id": "p21-1",
            "set": 20,
            "cat": "K-DRAMA",
            "x": "33392c3c247b3e45217417213a3a3832"
        },
        {
            "id": "p21-2",
            "set": 20,
            "cat": "CINEMA GIAPPONESE",
            "x": "213d20242d7f21312b6064"
        },
        {
            "id": "p21-3",
            "set": 20,
            "cat": "ATTORI & REGISTI",
            "x": "38342c3f28734726267379"
        },
        {
            "id": "p22-1",
            "set": 21,
            "cat": "K-DRAMA",
            "x": "393c213341622f204e7e763c31"
        },
        {
            "id": "p22-2",
            "set": 21,
            "cat": "K-POP & MUSICA",
            "x": "21253d3d2f7147212f6b"
        },
        {
            "id": "p22-3",
            "set": 21,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "30202437297929452673793d3e4f22287a2b242977"
        },
        {
            "id": "p23-1",
            "set": 22,
            "cat": "K-DRAMA",
            "x": "3f2c4f30247b282b"
        },
        {
            "id": "p23-2",
            "set": 22,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "223a212d2e16282b4e667f37552c38287021452c6b17263d2a54327326"
        },
        {
            "id": "p23-3",
            "set": 22,
            "cat": "CINEMA DI HONG KONG",
            "x": "3b3b2931337826294e73713434262632"
        },
        {
            "id": "p24-1",
            "set": 23,
            "cat": "K-DRAMA",
            "x": "21212e26351b3235"
        },
        {
            "id": "p24-2",
            "set": 23,
            "cat": "CINEMA COREANO",
            "x": "263d2a5436772e29277c70"
        },
        {
            "id": "p24-3",
            "set": 23,
            "cat": "ATTORI & REGISTI",
            "x": "263a212d417a22302075"
        },
        {
            "id": "p25-1",
            "set": 24,
            "cat": "K-DRAMA",
            "x": "3f3a393d2f71"
        },
        {
            "id": "p25-2",
            "set": 24,
            "cat": "CINEMA GIAPPONESE",
            "x": "263d2a5423793e452f7c7352212731417e2237217c"
        },
        {
            "id": "p25-3",
            "set": 24,
            "cat": "K-POP & MUSICA",
            "x": "3a3a385438793245227b7c37553b3c2062"
        },
        {
            "id": "p26-1",
            "set": 25,
            "cat": "K-DRAMA",
            "x": "393c213325792a"
        },
        {
            "id": "p26-2",
            "set": 25,
            "cat": "CINEMA THAILANDESE",
            "x": "30342b542673292c3b61"
        },
        {
            "id": "p26-3",
            "set": 25,
            "cat": "C-DRAMA & CINA",
            "x": "3a3c2b3024784729216472"
        },
        {
            "id": "p27-1",
            "set": 26,
            "cat": "K-DRAMA",
            "x": "26273a31417422243b666e"
        },
        {
            "id": "p27-2",
            "set": 26,
            "cat": "CINEMA GIAPPONESE",
            "x": "212035212c73"
        },
        {
            "id": "p27-3",
            "set": 26,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "343a3d36287223202012743b2136"
        },
        {
            "id": "p28-1",
            "set": 27,
            "cat": "K-DRAMA",
            "x": "3b21482741792c243712633d55213b351625204e7d7c332c"
        },
        {
            "id": "p28-2",
            "set": 27,
            "cat": "ATTORI & REGISTI",
            "x": "3a3c3d3b2a773d304e7978203042312577"
        },
        {
            "id": "p28-3",
            "set": 27,
            "cat": "K-POP & MUSICA",
            "x": "223c213f4160222b217f"
        },
        {
            "id": "p29-1",
            "set": 28,
            "cat": "K-DRAMA",
            "x": "3f2c4f38287422372f667e3d3b4f3a2e622236"
        },
        {
            "id": "p29-2",
            "set": 28,
            "cat": "CINEMA COREANO",
            "x": "3027203f2464"
        },
        {
            "id": "p29-3",
            "set": 28,
            "cat": "CINEMA TAIWANESE",
            "x": "37343b5425642e2b25127a333b4f232e7b262b"
        },
        {
            "id": "p30-1",
            "set": 29,
            "cat": "K-DRAMA",
            "x": "31272e272916242a3b60643755263a416428282f7c7437"
        },
        {
            "id": "p30-2",
            "set": 29,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "263d2a54367f29214e607e21303c"
        },
        {
            "id": "p30-3",
            "set": 29,
            "cat": "CINEMA CINESE",
            "x": "203426272416332d2b126537314f38207833203c7c"
        }
    ],
    riserva: [
        {
            "id": "r1-1",
            "group": 0,
            "cat": "K-DRAMA",
            "x": "363a2c202e64473622677a22"
        },
        {
            "id": "r1-2",
            "group": 0,
            "cat": "CINEMA GIAPPONESE",
            "x": "36303f35336232372b61"
        },
        {
            "id": "r1-3",
            "group": 0,
            "cat": "K-POP & MUSICA",
            "x": "3e3a393141722e332b"
        },
        {
            "id": "r2-1",
            "group": 1,
            "cat": "K-DRAMA",
            "x": "263d2a542a7f29224e7763372721352d162a2a207365313d"
        },
        {
            "id": "r2-2",
            "group": 1,
            "cat": "ATTORI & REGISTI",
            "x": "283d2e3a26163e2c237d62"
        },
        {
            "id": "r2-3",
            "group": 1,
            "cat": "CINEMA DI HONG KONG",
            "x": "3a343f243816332a2977633a303d"
        },
        {
            "id": "r3-1",
            "group": 2,
            "cat": "K-DRAMA",
            "x": "253d263824163e2a3b126037272a54327a22203e7b7935"
        },
        {
            "id": "r3-2",
            "group": 2,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "253d262731733545217417263d2a54297326373a"
        },
        {
            "id": "r3-3",
            "group": 2,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "363a3b3b2f74283727"
        },
        {
            "id": "r4-1",
            "group": 3,
            "cat": "K-DRAMA",
            "x": "303a3627417931203c12713e3a38313365"
        },
        {
            "id": "r4-2",
            "group": 3,
            "cat": "CINEMA COREANO",
            "x": "263d2a5429793431"
        },
        {
            "id": "r4-3",
            "group": 3,
            "cat": "C-DRAMA & CINA",
            "x": "263d2a542d7929224e70763e392e30"
        },
        {
            "id": "r5-1",
            "group": 4,
            "cat": "K-DRAMA",
            "x": "21213d3b2f714732217f763c552b3b4174282b291f643d3a21"
        },
        {
            "id": "r5-2",
            "group": 4,
            "cat": "CINEMA GIAPPONESE",
            "x": "22343f26287d26"
        },
        {
            "id": "r5-3",
            "group": 4,
            "cat": "K-POP & MUSICA",
            "x": "333b3b3d27642622277e72"
        },
        {
            "id": "r6-1",
            "group": 5,
            "cat": "K-DRAMA",
            "x": "3a302e382464"
        },
        {
            "id": "r6-2",
            "group": 5,
            "cat": "ATTORI & REGISTI",
            "x": "353a2133417a2e"
        },
        {
            "id": "r6-3",
            "group": 5,
            "cat": "CINEMA CINESE",
            "x": "263d2a542664262b2a7f7621212a26"
        },
        {
            "id": "r7-1",
            "group": 6,
            "cat": "K-DRAMA",
            "x": "25553b232e16302a3c7e7321"
        },
        {
            "id": "r7-2",
            "group": 6,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "263d2a54327324372b6617253a3d38251628234e7365203c2a20356f"
        },
        {
            "id": "r7-3",
            "group": 6,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "383c3a322478"
        },
        {
            "id": "r8-1",
            "group": 7,
            "cat": "K-DRAMA",
            "x": "3f2c4f3a207b22"
        },
        {
            "id": "r8-2",
            "group": 7,
            "cat": "CINEMA COREANO",
            "x": "33553b35397f47213c7b613727"
        },
        {
            "id": "r8-3",
            "group": 7,
            "cat": "K-POP & MUSICA",
            "x": "21203f313316342d37"
        },
        {
            "id": "r9-1",
            "group": 8,
            "cat": "K-DRAMA",
            "x": "21302a5438793245277c173f2c4f4558622f45227b7137"
        },
        {
            "id": "r9-2",
            "group": 8,
            "cat": "CINEMA GIAPPONESE",
            "x": "203c213334"
        },
        {
            "id": "r9-3",
            "group": 8,
            "cat": "ATTORI & REGISTI",
            "x": "313d2023416f322b43747626"
        },
        {
            "id": "r10-1",
            "group": 9,
            "cat": "K-DRAMA",
            "x": "3d203d5423732b2a38777352263a392c7335"
        },
        {
            "id": "r10-2",
            "group": 9,
            "cat": "CINEMA THAILANDESE",
            "x": "3d3b285923772c"
        },
        {
            "id": "r10-3",
            "group": 9,
            "cat": "C-DRAMA & CINA",
            "x": "37212a262f772b45227d6137"
        },
        {
            "id": "r11-1",
            "group": 10,
            "cat": "K-DRAMA",
            "x": "213a2231357e2e2b29127e3c553b3c24163524277c"
        },
        {
            "id": "r11-2",
            "group": 10,
            "cat": "K-POP & MUSICA",
            "x": "353a2b5332162a202067"
        },
        {
            "id": "r11-3",
            "group": 10,
            "cat": "LUOGHI & CULTURA D'ASIA",
            "x": "3c553c312e632b453a7d603727"
        },
        {
            "id": "r12-1",
            "group": 11,
            "cat": "K-DRAMA",
            "x": "3f2c4f39286533203c"
        },
        {
            "id": "r12-2",
            "group": 11,
            "cat": "ANIME & STUDIO GHIBLI",
            "x": "3427203941633745217c17223a3f2438162f2c227e"
        },
        {
            "id": "r12-3",
            "group": 11,
            "cat": "CINEMA TAIWANESE",
            "x": "2b3c4f2d28"
        }
    ]
  };
  root.RUOTA_REGOLE = RUOTA_REGOLE;
  root.RUOTA_ARCHIVIO = RUOTA_ARCHIVIO;
  if (typeof module !== "undefined" && module.exports) module.exports = { RUOTA_REGOLE: RUOTA_REGOLE, RUOTA_ARCHIVIO: RUOTA_ARCHIVIO };
})(typeof window !== "undefined" ? window : globalThis);
