/**
 * Archivio di «Gratta e Vinci · La Fenice DFG» (3 gennaio 2027, 16:00–19:45).
 * 6 domande per le caselle D1, D2, F1, F2, G1, G2 + 1 domanda Fenice bonus.
 * Domande e opzioni sono OFFUSCATE (XOR UTF-8 + esadecimale): nel file pubblico non c'è testo leggibile.
 * La risposta esatta è salvata solo come impronta FNV-1a (campo h).
 * Le note di verifica per Francesca stanno solo nel Google Doc di controllo.
 */
(function (root) {
  "use strict";
  var GRATTA_REGOLE = {
    "version": 1,
    "chiave": "feniceDFG3gen27",
    "cells": [
      {
        "id": "D1",
        "letter": "D",
        "points": 10,
        "penalty": 5
      },
      {
        "id": "D2",
        "letter": "D",
        "points": 15,
        "penalty": 5
      },
      {
        "id": "F1",
        "letter": "F",
        "points": 15,
        "penalty": 5
      },
      {
        "id": "F2",
        "letter": "F",
        "points": 20,
        "penalty": 5
      },
      {
        "id": "G1",
        "letter": "G",
        "points": 20,
        "penalty": 5
      },
      {
        "id": "G2",
        "letter": "G",
        "points": 25,
        "penalty": 5
      }
    ],
    "bonus": {
      "id": "FENICE",
      "points": 50,
      "penalty": 10
    },
    "maxPoints": 155,
    "revealThreshold": 0.52,
    "totalQuestions": 7
  };

  var GRATTA_ARCHIVIO = {
    domande: [
        {
            "id": "g1",
            "q": "37100f0543a6ec662e5f47151c5d5003111a0643152d85fe1315000d575912004e084306312f675b06451e534512000d0013043029675a0b450353450f110149070c6412285f0216075308",
            "o": [
                "27453a282f206409011333322112742f31272c30",
                "222a2d3d2c37640a06643e203c",
                "322d2b492930000102132137217f172e202225",
                "322d2b492e240a660e7d472d2f7c75292e"
            ],
            "h": 1729447472
        },
        {
            "id": "g2",
            "q": "37100f0506452034265e064537f18e01101c0c43023127355702170b505503450f050f422d28215a090c1a5d1715000013024529272e1314110f5c5407171d005c",
            "o": [
                "2a2a382c432c0a66137b22452d7e7833213d",
                "2a2a382c43240a0267702b2a3b76",
                "2a2a382c43240a02676122212b7f67322c2127",
                "2a2a382c43240a02677722363a7b793f"
            ],
            "h": 649391012
        },
        {
            "id": "g3",
            "q": "37100f0543a6ec662e5f470801464309450a0043312b2a22400e0451",
            "o": [
                "24302127433607031565222922737a232b3a26",
                "24303a3d22310d66047b2245adba172b2a3c2b2a210b",
                "202c2921372c0a010f",
                "2723283b263110071376312c"
            ],
            "h": 2743579597
        },
        {
            "id": "g4",
            "q": "37100f0543a6ec662e5f4706015e5814004e0d0a451d85fe5412170b12540e004e070c0b642a2213170c0f515246151c0613172d2978",
            "o": [
                "342a3d28",
                "212c2f252f2a",
                "27372f27202c0b0802",
                "30203c2d26"
            ],
            "h": 3641278629
        },
        {
            "id": "g5",
            "q": "37100f07170c6427295d0e450853172b0405000d0a6428225f47575e000059",
            "o": [
                "5255",
                "5555",
                "5550",
                "5250"
            ],
            "h": 3468808163
        },
        {
            "id": "g6",
            "q": "37100f0543a6ec662e5f47151c5b5a07110149070c640b26580e0b01125e08452a08110e05352e5258",
            "o": [
                "27332b3b43230512137c47272f7c7927372b492f2064150e60",
                "2830232c312a170f677e26313c7b7a292b27",
                "27332b3b4326050b057a2631211263232423",
                "36203c2d2637016609762e45297b78252d2749272c6412087f22362773"
            ],
            "h": 2880075161
        }
    ],
    fenice: {
        "id": "fenice",
        "q": "37100f0717006435285d0845025717050a03190c0b2128335a47010b5e1712000f044321020178",
        "o": [
            "5757",
            "57554e424354",
            "57544e424354",
            "5756"
        ],
        "h": 2888822516
    }
  };

  root.GRATTA_REGOLE = GRATTA_REGOLE;
  root.GRATTA_ARCHIVIO = GRATTA_ARCHIVIO;
  if (typeof module !== "undefined" && module.exports) module.exports = { GRATTA_REGOLE: GRATTA_REGOLE, GRATTA_ARCHIVIO: GRATTA_ARCHIVIO };
})(typeof window !== "undefined" ? window : globalThis);
