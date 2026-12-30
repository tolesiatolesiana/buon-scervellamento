/**
 * Archivio di «Affonda la Flotta · Paesaggi d'Oriente» (31 dicembre – 2 gennaio).
 * 9 paesaggi iconici d'Asia (3 Corea, 3 Giappone, 3 Cina — soluzioni salvate
 * solo come impronta FNV-1a), 18 luoghi selezionabili e 10 barche antiche orientali
 * disegnate in SVG originale.
 */
(function (root) {
  "use strict";

  var SFONDI_PER_PARTITA = 2;

  var FLOTTA_REGOLE = {
    gridSize: 12,
    maxLanci: 18,
    maxTentativi: 2,
    totalSfondi: SFONDI_PER_PARTITA,
    version: 2
  };

  var FLOTTA_ARCHIVIO = {
    barche: [
  {
    "id": "b1",
    "tipo": "panokseon",
    "nome": "Panokseon I (Corea)",
    "origine": "Corea del Sud",
    "lunghezza": 4,
    "img": "assets/flotta/barche/panokseon.webp"
  },
  {
    "id": "b2",
    "tipo": "panokseon",
    "nome": "Panokseon II (Corea)",
    "origine": "Corea del Sud",
    "lunghezza": 4,
    "img": "assets/flotta/barche/panokseon.webp"
  },
  {
    "id": "b3",
    "tipo": "chinese-junk",
    "nome": "Chinese Junk I (Cina)",
    "origine": "Cina",
    "lunghezza": 3,
    "img": "assets/flotta/barche/chinese-junk.webp"
  },
  {
    "id": "b4",
    "tipo": "chinese-junk",
    "nome": "Chinese Junk II (Cina)",
    "origine": "Cina",
    "lunghezza": 3,
    "img": "assets/flotta/barche/chinese-junk.webp"
  },
  {
    "id": "b5",
    "tipo": "chinese-junk",
    "nome": "Chinese Junk III (Cina)",
    "origine": "Cina",
    "lunghezza": 3,
    "img": "assets/flotta/barche/chinese-junk.webp"
  },
  {
    "id": "b6",
    "tipo": "chinese-junk",
    "nome": "Chinese Junk IV (Cina)",
    "origine": "Cina",
    "lunghezza": 3,
    "img": "assets/flotta/barche/chinese-junk.webp"
  },
  {
    "id": "b7",
    "tipo": "wasen",
    "nome": "Wasen I (Giappone)",
    "origine": "Giappone",
    "lunghezza": 2,
    "img": "assets/flotta/barche/wasen.webp"
  },
  {
    "id": "b8",
    "tipo": "wasen",
    "nome": "Wasen II (Giappone)",
    "origine": "Giappone",
    "lunghezza": 2,
    "img": "assets/flotta/barche/wasen.webp"
  },
  {
    "id": "b9",
    "tipo": "wasen",
    "nome": "Wasen III (Giappone)",
    "origine": "Giappone",
    "lunghezza": 2,
    "img": "assets/flotta/barche/wasen.webp"
  },
  {
    "id": "b10",
    "tipo": "wasen",
    "nome": "Wasen IV (Giappone)",
    "origine": "Giappone",
    "lunghezza": 2,
    "img": "assets/flotta/barche/wasen.webp"
  }
],
    luoghi: [
  {
    "id": "l01",
    "nome": "Angkor Wat (Siem Reap)",
    "paese": "Cambogia"
  },
  {
    "id": "l02",
    "nome": "Busan · Gamcheon Culture Village",
    "paese": "Corea del Sud"
  },
  {
    "id": "l03",
    "nome": "Castello di Himeji (Hyogo)",
    "paese": "Giappone"
  },
  {
    "id": "l04",
    "nome": "Chureito Pagoda (Yamanashi)",
    "paese": "Giappone"
  },
  {
    "id": "l05",
    "nome": "Città Proibita (Pechino)",
    "paese": "Cina"
  },
  {
    "id": "l06",
    "nome": "Fushimi Inari Taisha (Kyoto)",
    "paese": "Giappone"
  },
  {
    "id": "l07",
    "nome": "Grande Muraglia Cinese",
    "paese": "Cina"
  },
  {
    "id": "l08",
    "nome": "Jeju Island · Seongsan Ilchulbong",
    "paese": "Corea del Sud"
  },
  {
    "id": "l09",
    "nome": "Lago Ashi (Hakone)",
    "paese": "Giappone"
  },
  {
    "id": "l10",
    "nome": "Montagne di Zhangjiajie (Hunan)",
    "paese": "Cina"
  },
  {
    "id": "l11",
    "nome": "Monte Fuji",
    "paese": "Giappone"
  },
  {
    "id": "l12",
    "nome": "Namsan Tower · N Seoul Tower (Seul)",
    "paese": "Corea del Sud"
  },
  {
    "id": "l13",
    "nome": "Palazzo Gyeongbokgung (Seul)",
    "paese": "Corea del Sud"
  },
  {
    "id": "l14",
    "nome": "Ponte Kintai · Kintaikyo (Iwakuni)",
    "paese": "Giappone"
  },
  {
    "id": "l15",
    "nome": "Ponte Shinkyo (Nikko)",
    "paese": "Giappone"
  },
  {
    "id": "l16",
    "nome": "Skyline del Bund (Shanghai)",
    "paese": "Cina"
  },
  {
    "id": "l17",
    "nome": "Tempio del Cielo (Pechino)",
    "paese": "Cina"
  },
  {
    "id": "l18",
    "nome": "Villaggio Bukchon Hanok (Seul)",
    "paese": "Corea del Sud"
  }
],
    sfondi: [
  {
    "id": "s1",
    "area": "kr",
    "img": "assets/flotta/sfondi/p01.webp",
    "h": 1026759515,
    "d": "3f0645111716091815561114081046531f0f0a52174518091341501e130612521a4322131b0604090e5d11050f055355100a040613451f190d5f50440b025b5753070c5234101f0d0f135008491740571e0c0b06194b"
  },
  {
    "id": "s2",
    "area": "kr",
    "img": "assets/flotta/sfondi/p02.webp",
    "h": 2987045216,
    "d": "3a0f451104041809135611121c0f51571d0a061d5601054c32565e0a0e105358532a09111e10000e0e5d564441a199661a00061d560109000d1470080b02f08d5a4300521a044c0f0e4045054910475a1f442c0119090d4c055a112e0c094718"
  },
  {
    "id": "s3",
    "area": "jp",
    "img": "assets/flotta/sfondi/p03.webp",
    "h": 3284040704,
    "d": "3a0f45061917050541455416040a555a1a0c451613094c3f005d451108115b59532b0419190b094c12465d080c435355021600521200004c2d52560b4922415e1a4f450604044c0f0e5f5e160043561112161107180b034c04135d05491053511c0e04521200004c2c5c5f100c437443190a4b"
  },
  {
    "id": "s4",
    "area": "cn",
    "img": "assets/flotta/sfondi/p04.webp",
    "h": 4175202707,
    "d": "3f0245350404020804137c111b02555a1a0245311f0b091f0413580805165f5f1d02111356010d0541505e0806115b16100209161f4508090d134516080e5d58070c450103090009415043011a1757161e0c0b06030a1f094f"
  },
  {
    "id": "s5",
    "area": "kr",
    "img": "assets/flotta/sfondi/p05.webp",
    "h": 418966794,
    "d": "3f02453c17081f0d0f13650b1e0640165b2d4521130a190041675e130c111b161a0f09071b0c020d1552110000435c590717005202170d4c0813520d050a57511a430c1c5603050313561d441a0a5f541c0f0a52040a010d0f4758070643565f533000071a4b"
  },
  {
    "id": "s6",
    "area": "jp",
    "img": "assets/flotta/sfondi/p06.webp",
    "h": 165905754,
    "d": "3f0245041311180d415a5f0a0c155342124301171a4521030f4754442f16585f5302031417060f05004750441a165e5a164304110710094c02525d090c43415907170a521f094c0f08565d0b4902484c0611171d560109004174580519135d58164d"
  },
  {
    "id": "s7",
    "area": "jp",
    "img": "assets/flotta/sfondi/p07.webp",
    "h": 2481188139,
    "d": "3f0245311e101e0908475e4439025559170245135606050210465444190a53581a430c1c150a1e02085058051d021252120a45111f090509065a110d0743545f1c110052150a024c085f1129060d4653532510181f451f190d5f5e441a055d58170c4b"
  },
  {
    "id": "s8",
    "area": "cn",
    "img": "assets/flotta/sfondi/p08.webp",
    "h": 3010992413,
    "d": "3a4311170211054c055c43051d0a1253530f00521b101e0d41455416040a555a1a0c45161309000d417058101da0921623110a1b140c180d415758443906515e1a0d0a5e5604021808505e4419025e5709190a521f081c09135a50080c4d"
  },
  {
    "id": "s9",
    "area": "cn",
    "img": "assets/flotta/sfondi/p09.webp",
    "h": 780307682,
    "d": "3f0c45011d1c00050f56110a06174643010d0a521200004c23465f0049075b16200b041c110d0d0541505e0a490f53163c110c1718110d00416354051b0f12621c1400005617050a0d564217084341431f43031b0308094c2946500a0e134718"
  }
]
  };

  root.SFONDI_PER_PARTITA = SFONDI_PER_PARTITA;
  root.FLOTTA_REGOLE = FLOTTA_REGOLE;
  root.FLOTTA_ARCHIVIO = FLOTTA_ARCHIVIO;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      SFONDI_PER_PARTITA: SFONDI_PER_PARTITA,
      FLOTTA_REGOLE: FLOTTA_REGOLE,
      FLOTTA_ARCHIVIO: FLOTTA_ARCHIVIO
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
