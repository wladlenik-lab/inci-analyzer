/**
 * Сгенерировано scripts/qa-build-corpus.ts из qa/corpus/*.json.
 * Не редактировать вручную: правки — в исходных JSON и повторная сборка.
 */

import type { MatrixProduct } from './qaBrandMatrix';

export const QA_MATRIX_DATA: MatrixProduct[] = [
  {
    "id": "librederm-hyaluronic-serum",
    "brand": "Librederm",
    "brandGroup": "ru",
    "name": "Гиалуроновая сыворотка-активатор увлажняющая",
    "categoryId": "serum",
    "inci": "Aqua, Glycerin, Propylene Glycol, Ethylhexyl Stearate, Hydroxyethyl Urea, Cyclopentasiloxane, Sodium Polyacrylate, Sodium Hyaluronate, Alteromonas Ferment Extract, Carbomer, Phenoxyethanol, Ethylhexylglycerin, Triethanolamine",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Hydroxyethyl Urea",
        "declaredPct": null,
        "role": "увлажнение, кератолитик"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "сыворотка",
    "scoreCorridor": [
      5,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 6.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://librederm.ru/catalog/collections/laboratories/hyaluronic/00000007003/",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальный состав; формула новее, чем у ритейлера"
      },
      {
        "url": "https://klin.aptechestvo.ru/catalog/libriderm_gialur_syv_aktivator_uvl_30ml/",
        "kind": "retailer",
        "accessedAt": "2026-10-24",
        "note": "состав ритейлера отличается порядком/составом — взяли официальный"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 1"
  },
  {
    "id": "librederm-hyaluronic-cream",
    "brand": "Librederm",
    "brandGroup": "ru",
    "name": "Гиалуроновый крем для лица, шеи и области декольте",
    "categoryId": "cream",
    "inci": "Aqua, Camelina Sativa Seed Oil, Cetearyl Octanoate, Caprylic/Capric Triglyceride, Sodium Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Dimethicone, Isopropyl Myristate, Paraffinum Liquidum, Hyaluronic Acid, Ascorbyl Palmitate, Trideceth-6, PEG/PPG-18/18 Dimethicone, Phenoxyethanol, Ethylhexylglycerin, Tocopherol, Beta-Sitosterol, Squalene, Glycine Soja Oil",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Ascorbyl Palmitate",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      },
      {
        "inci": "Hyaluronic Acid",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 10); богатая липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://www.farmani.ru/catalog/librederm_libriderm_gialuronovyy_krem_dlya_litsa_shei_i_dekolte_uvlazhnyayushchiy_150ml/",
        "kind": "retailer",
        "accessedAt": "2026-10-24"
      },
      {
        "url": "https://apteka.ru/product/librederm-krem-gialuronovyj-uvlazhnyayushhij-dlya-licza-shei-i-oblasti-dekolte-50-ml-5e32702cca7bdc0001930ac2/",
        "kind": "retailer",
        "accessedAt": "2026-10-24",
        "note": "второй ритейлер, состав совпадает"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 1"
  },
  {
    "id": "librederm-vitamin-c-serum",
    "brand": "Librederm",
    "brandGroup": "ru",
    "name": "Витамин С интенсивная антивозрастная сыворотка для лица",
    "categoryId": "serum",
    "inci": "DEIONIZED WATER, ISOAMYL LAURATE, ISOAMYL COCOATE, ISONONYL ISONONANOATE, ISOSTEARYL ISOSTEARATE, GLYCERYL STEARATE, SUCROSE STEARATE CITRATE, POLYGLYCERYL-4 COCOATE, CETYL ALCOHOL, SODIUM RICINOLEATE, BETAINE, GLYCYRRHIZA INFLATA ROOT EXTRACT, PPG-6-DECYLTETRADECETH-3, ASCORBYL TETRA-2-HEXYLDECANOATE, SODIUM HYALURONATE, DISODIUM EDTA, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, CARBOMER, PHENOXYETHANOL, GLYCERYL LAURATE, ROSMARINUS OFFICINALIS LEAF EXTRACT, FRAGRANCE, METHYLISOTHIAZOLINONE, SODIUM HYDROXIDE",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "ASCORBYL TETRA-2-HEXYLDECANOATE",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      },
      {
        "inci": "SODIUM HYALURONATE",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол; консервант MIT/CMIT",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "сыворотка",
    "scoreCorridor": [
      3,
      6
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 14); увлажняющая/успокаивающая поддержка; отдушка; сильный аллерген/CMR-ароматизатор. Оценка 4.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "methylisothiazolinone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 2016/1198: MIT разрешён только в смываемых средствах, предел 0,0015%"
      }
    ],
    "sources": [
      {
        "url": "https://librederm.ru/catalog/collections/vitamins/vitamin_c/00000187235/",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальный состав; опечатки бренда (ISOAMIL, LAYRATE, СОСОATE) исправлены в данных"
      },
      {
        "url": "https://gorzdrav.org/p/librederm-syvorotka-liposomalnaja-omolazhivajushhaja-vitamin-c-40ml-600885/instruction/",
        "kind": "retailer",
        "accessedAt": "2026-10-24",
        "note": "подтверждает форму и назначение сыворотки"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 2"
  },
  {
    "id": "celimax-the-real-noni-energy-ampoule",
    "brand": "Celimax",
    "brandGroup": "kbeauty",
    "name": "The Real Noni Energy Ampoule",
    "categoryId": "serum",
    "inci": "Morinda Citrifolia Fruit Extract (71.77%), Butylene Glycol, Propanediol, Glycerin, 1,2-Hexanediol, Diethoxyethyl Succinate, Glyceryl Acrylate/Acrylic Acid Copolymer, Morinda Citrifolia Seed Oil, Ceramide NP, Olea Europaea (Olive) Fruit Oil, Butyrospermum Parkii (Shea) Butter, Squalane, Rosmarinus Officinalis (Rosemary) Leaf Oil, Melia Azadirachta Leaf Extract, Melia Azadirachta Flower Extract, Theobroma Cacao (Cocoa) Extract, Dextrin, Phytosphingosine, Cholesterol, Sodium Hyaluronate, Hydrogenated Lecithin, C12-13 Pareth-9, Sodium Polyacryloyldimethyl Taurate, Caprylic/Capric Triglyceride, Water, Allantoin, Adenosine, Disodium EDTA, Chlorphenesin",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Ceramide NP",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Squalane",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Morinda Citrifolia Fruit Extract",
        "declaredPct": 71.77,
        "role": "раскрытая брендом доля в составе",
        "declaredInInci": true,
        "sourceUrl": "https://incidecoder.com/products/celimax-the-real-noni-energy-ampule"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "soothing",
      "barrier"
    ],
    "expectedArchetype": "сыворотка",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): концентрация актива раскрыта брендом; барьерные липиды; богатая липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 8.3/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/celimax-the-real-noni-energy-ampule",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI; экстракт нони 71.77% указан брендом"
      },
      {
        "url": "https://www.watsons.co.th/en/celimax-celimax-the-real-noni-energy-ampoule-50-ml./p/BP_329141",
        "kind": "retailer",
        "accessedAt": "2026-10-24",
        "note": "подтверждает форму ампулы/сыворотки"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified"
  },
  {
    "id": "avene-tolerance-control-cream",
    "brand": "Avène",
    "brandGroup": "pharmacy",
    "name": "Tolérance Control Soothing Skin Recovery Cream",
    "categoryId": "cream",
    "inci": "Avene Thermal Spring Water (Avene Aqua), Caprylic/Capric Triglyceride, Ethylhexyl Palmitate, Glycerin, Cetearyl Alcohol, Squalane, Cetearyl Glucoside, Cetyl Esters, Aquaphilus Dolomiae Extract Filtrate, Arginine, Beeswax (Cera Alba), Citric Acid, Tromethamine, Water (Aqua), Xanthan Gum",
    "declaredClaims": [
      "восстановление"
    ],
    "keyActives": [
      {
        "inci": "Squalane",
        "declaredPct": null,
        "role": "восстановление барьера"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 6.3/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/avene-tolerance-control-soothing-skin-recovery-cream",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI; в базе опечатка EEthylhexyl — исправлена"
      },
      {
        "url": "https://www.eau-thermale-avene.my/p/tolerance-control-soothing-skin-recovery-cream-sterile-cosmetics-r-3282770138801-03ebd951",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "бренд подтверждает форму и назначение"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified"
  },
  {
    "id": "uriage-roseliane-anti-redness-cream",
    "brand": "Uriage",
    "brandGroup": "pharmacy",
    "name": "Roséliane Anti-Redness Cream",
    "categoryId": "cream",
    "inci": "Aqua, Cetearyl Ethylhexanoate, Cetearyl Isononanoate, Butyrospermum Parkii (Shea) Butter, Diglycerin, Butylene Glycol, Glycerin, Polymethyl Methacrylate, Propylheptyl Caprylate, PTFE, Tapioca Starch, Cetyl Alcohol, Pentaerythrityl Distearate, Steareth-2, Steareth-21, Dimethicone, Phenoxyethanol, Brassica Campestris (Rapeseed) Sterols, Glyceryl Stearate, PEG-100 Stearate, Raspberry Seed Oil/Palm Oil Aminopropanediol Esters, Sodium Polyacrylate, Chlorphenesin, Fragrance, Titanium Dioxide, Mica, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Tocopheryl Acetate, O-Cymen-5-Ol, Xanthan Gum, Panax Ginseng Root Extract, Biosaccharide Gum-1, Asiaticoside, Phytosphingosine, Sorbitol, Maltodextrin, Polymethylsilsesquioxane, Ascophyllum Nodosum Extract, CI 14700, Asparagopsis Armata Extract, Potassium Sorbate, Sodium Hydroxide",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Asiaticoside",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Titanium Dioxide",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): барьерные липиды; есть липидная фаза; увлажняющая/успокаивающая поддержка; отдушка. Оценка 6.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/uriage-roseliane-anti-redness-cream",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI; опечатки базы (Ascophy yllum) исправлены"
      },
      {
        "url": "https://www.uriage.com/AA/en/products/roseliane-creme-anti-rougeurs",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальная карточка Roséliane visible redness-neutralizing care"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 1"
  },
  {
    "id": "uriage-eau-thermale-water-cream",
    "brand": "Uriage",
    "brandGroup": "pharmacy",
    "name": "Eau Thermale Water Cream",
    "categoryId": "cream",
    "inci": "Aqua (Water, Eau), Cetearyl Isononanoate, Dimethicone, Butyrospermum Parkii (Shea) Butter, Squalane, Butylene Glycol, Diglycerin, Propanediol, Xylitylglucoside, 1,2-Hexanediol, Cetyl Alcohol, Anhydroxylitol, Polysorbate 60, Glycerin, Trehalose, Urea, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Polyacrylate Crosspolymer-6, Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Xylitol, Chlorphenesin, Glucose, O-Cymen-5-Ol, Parfum (Fragrance), Pentylene Glycol, Serine, Sodium Hydroxide, Sorbitan Isostearate, Algin, Caprylyl Glycol, Disodium Phosphate, Glyceryl Polyacrylate, Pullulan, Sodium Hyaluronate, T-Butyl Alcohol, Potassium Phosphate",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Squalane",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Urea",
        "declaredPct": null,
        "role": "увлажнение, кератолитик"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; богатая гумектантная база; отдушка. Оценка 5.8/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/uriage-eau-thermale-water-cream",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI"
      },
      {
        "url": "https://www.uriage.com/MT/en/products/light-water-cream",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальная карточка Eau Thermale Water Cream"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified"
  },
  {
    "id": "natura-siberica-oblepikha-face-pads",
    "brand": "Natura Siberica",
    "brandGroup": "ru",
    "name": "Oblepikha C-Berrica Vitamin C Ultra Glow Face Pads",
    "categoryId": "pads",
    "inci": "Aqua, Glycerin, Hippophae Rhamnoides Fruit Water, Sodium Ascorbyl Phosphate, Ribes Nigrum Leaf Extract, Scutellaria Baicalensis Root Extract, Angelica Archangelica Root Extract, Aquilegia Sibirica Flower/Leaf/Stem Extract, Saponaria Officinalis Root Extract, Lactic Acid, Glycolic Acid, Coco-Glucoside, Glyceryl Oleate, Caprylyl/Capryl Glucoside, Sodium Cocoyl Glutamate, Glyceryl Caprylate, Polyglyceryl-6 Oleate, Sodium Surfactin, Sodium Hydroxide, Benzyl Alcohol, Sodium Benzoate, Potassium Sorbate, Parfum, Citral, Citronellol, Geraniol, Limonene, Linalool",
    "declaredClaims": [
      "осветление"
    ],
    "keyActives": [
      {
        "inci": "Glycolic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Lactic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Sodium Ascorbyl Phosphate",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "exfoliation"
    ],
    "expectedArchetype": "пэды",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 4); увлажняющая/успокаивающая поддержка; отдушка; несколько ароматических аллергенов. Оценка 5.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "citral",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "geraniol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/natura-siberica-oblepikha-c-berrica-vitamin-c-ultra-glow-face-pads",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI"
      },
      {
        "url": "https://bestpharmacy.gr/en/natura-siberica-c-berrica-vitamin-c-ultra-glow-face-pads-20items-cleansing.html",
        "kind": "retailer",
        "accessedAt": "2026-10-24",
        "note": "точная карточка продукта (20 pads)"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 6"
  },
  {
    "id": "natura-siberica-oblepikha-hair-mask",
    "brand": "Natura Siberica",
    "brandGroup": "ru",
    "name": "Oblepikha Mask For Severely Damaged Hair",
    "categoryId": "hair_mask",
    "inci": "Aqua, Cetearyl Alcohol, Olea Europaea Fruit Oil, Cetyl Esters, Bis-Cetearyl Amodimethicone, Behentrimonium Chloride, Glyceryl Stearate, Cetrimonium Chloride, Dimethicone, Panthenol, Dimethiconol, Laurdimonium Hydroxypropyl Hydrolyzed Keratin, Argania Spinosa Kernel Oil, Hippophae Rhamnoides Fruit Oil, Macadamia Ternifolia Seed Oil, Hydrolyzed Wheat Protein, Pinus Sibirica Seed Oil, Phospholipids, Glycine Soja (Soybean) Oil, Glycolipids, Glycine Soja (Soybean) Sterols, Humulus Lupulus Flower Extract, Arctium Lappa Root Extract, Urtica Dioica Leaf Extract, Rhodiola Rosea Root Extract, Sorbus Sibirica Extract, Hippophae Rhamnoidesamidopropyl Betaine, Tocopherol, Glyceryl Linoleate, Glyceryl Oleate, Glyceryl Linolenate, Retinyl Palmitate, Helianthus Annuus (Sunflower) Seed Oil, Pinus Sibirica Seed Oil Polyglyceryl-6 Esters, Hydroxyethylcellulose, Sodium PCA, Sodium Lactate, Arginine, Aspartic Acid, PCA, Glycine, Alanine, Serine, Valine, Proline, Threonine, Isoleucine, Histidine, Phenylalanine, Benzyl Alcohol, Benzoic Acid, Sorbic Acid, Biotin, Folic Acid, Cyanocobalamin, Niacinamide, Pantothenic Acid, Pyridoxine, Riboflavin, Thiamine/Yeast Polypeptide, Cetrimonium Bromide, Parfum, Citric Acid, CI 15985, CI 16255, CI 19140, CI 42090",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Retinyl Palmitate",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Thiamine/Yeast Polypeptide",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит ретиноид: при беременности не рекомендуется, требуется консультация врача.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "маска для волос",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 56); богатая липидная фаза; увлажняющая/успокаивающая поддержка; катионное кондиционирование; гидролизованные протеины; отдушка. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/natura-siberica-oblepikha-mask-for-severely-damaged-hair",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI; OCR-огрызки (Polyglyceryl-6Estersps, Extractwh) исправлены"
      },
      {
        "url": "https://b2b.natura-siberica.gr/en/Product/000008EC.aspx",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальная карточка «Oblepikha mask for severely damaged hair»"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; safety-refs: 1"
  },
  {
    "id": "art-fact-salicylic-2-zinc-oxide",
    "brand": "Art&Fact",
    "brandGroup": "ru",
    "name": "Salicylic Acid 2% + Zinc Oxide 0.5% (spot treatment)",
    "categoryId": "spot_treatment",
    "inci": "aqua/water, isohexadecane, cetearyl alcohol, potassium cetyl phosphate, salicylic acid, propanediol, coco-caprylate/caprate, glyceryl stearate citrate, dehydroacetic acid, benzyl alcohol, ceteareth-23, dipropylene glycol, dimethyl isosorbide, methylsulfonylmethane, zinc oxide, hemisqualane, sulfur, xanthan gum, allantoin, polysorbate-80, hydrolyzed corn starch, beta vulgaris (beet) root extract, cetyl palmitate, sorbitan palmitate, sorbitan olivate, triglycerides of linoleic acid, linolenic acid, tocopheryl acetate, retinyl acetate, phytosteryl canola glycerides, batyl alcohol, stearic acid, lecithin, caprylic/capric triglyceride, calendula officinalis extract",
    "declaredClaims": [
      "осветление",
      "против несовершенств"
    ],
    "keyActives": [
      {
        "inci": "retinyl acetate",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "salicylic acid",
        "declaredPct": 2,
        "role": "BHA-отшелушивание",
        "sourceUrl": "https://art-fact-products.com/product/set-11-salicylic-acid-2-zinc-oxide-05-squalane-05-allantoin-02/"
      },
      {
        "inci": "allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "tocopheryl acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      },
      {
        "inci": "hemisqualane",
        "declaredPct": null,
        "role": "восстановление барьера"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Zinc Oxide",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Содержит ретиноид: при беременности не рекомендуется, требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "anti_acne"
    ],
    "expectedArchetype": "точечное средство",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 5); концентрация актива раскрыта брендом; богатая липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 8.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      },
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      }
    ],
    "sources": [
      {
        "url": "https://www.pharmacosmetica.ru/eshop/art-fact---krem-aktiv-dlya-problemnoy-kozhi-i-tochechnogo-deystviya-salicylic-acid-2-zinc-30ml_id_439926.html",
        "kind": "retailer",
        "accessedAt": "2026-10-24",
        "note": "полный состав и назначение «точечное действие»"
      },
      {
        "url": "https://art-fact-products.com/product/set-11-salicylic-acid-2-zinc-oxide-05-squalane-05-allantoin-02/",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальная карточка крем-актива"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 2"
  },
  {
    "id": "the-ordinary-rose-hip-seed-oil",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "100% Organic Cold-Pressed Rose Hip Seed Oil",
    "categoryId": "face_oil",
    "inci": "Rosa Canina Seed Oil",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "масло для лица",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; без спирта/отдушки/сильных аллергенов. Оценка 5.8/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-ordinary-100-organic-cold-pressed-rose-hip-seed-oil",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "моно-состав: 100% масло шиповника"
      },
      {
        "url": "https://theordinary.com/en-us/100-organic-cold-pressed-rose-hip-seed-face-oil-100394.html",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальная страница"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified"
  },
  {
    "id": "cosrx-galactomyces-95-essence",
    "brand": "COSRX",
    "brandGroup": "kbeauty",
    "name": "Galactomyces 95 Tone Balancing Essence",
    "categoryId": "essence",
    "inci": "Galactomyces Ferment Filtrate, Niacinamide, Panthenol, Glycerin, 1,2-Hexanediol, Butylene Glycol, Betaine, Sodium Hyaluronate, Allantoin, Xanthan Gum, Ethyl Hexanediol, Adenosine",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "brightening",
      "soothing"
    ],
    "expectedArchetype": "эссенция",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 2); увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 8.5/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/cosrx-galactomyces-95-tone-balancing-essence",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI"
      },
      {
        "url": "https://www.cosrx.com/products/galactomyces-95-tone-balancing-essence",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "Full Ingredients на странице бренда"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified"
  },
  {
    "id": "the-ordinary-retinol-05-squalane",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "Retinol 0.5% in Squalane",
    "categoryId": "retinol",
    "inci": "Squalane, Caprylic/Capric Triglyceride, Simmondsia Chinensis (Jojoba) Seed Oil, Retinol (0.5%), Solanum Lycopersicum (Tomato) Fruit Extract, Rosmarinus Officinalis (Rosemary) Leaf Extract, Hydroxymethoxyphenyl Decanone, BHT",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "Retinol",
        "declaredPct": 0.5,
        "role": "анти-эйдж",
        "sourceUrl": "https://theordinary.com/en-us/retinol-05-in-squalane-serum-100440.html"
      },
      {
        "inci": "Squalane",
        "declaredPct": null,
        "role": "восстановление барьера"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит ретиноид: при беременности не рекомендуется, требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "anti_aging"
    ],
    "expectedArchetype": "ретинол",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 4); концентрация актива раскрыта брендом; богатая липидная фаза; без спирта/отдушки/сильных аллергенов. Оценка 8.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-ordinary-retinol-0-5-in-squalane",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI; 0.5% ретинола указаны брендом"
      },
      {
        "url": "https://theordinary.com/en-us/retinol-05-in-squalane-serum-100440.html",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальная страница"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified"
  },
  {
    "id": "vichy-normaderm-sos-spot-corrector",
    "brand": "Vichy",
    "brandGroup": "pharmacy",
    "name": "Normaderm S.O.S. Acne Rescue Spot Corrector",
    "categoryId": "spot_treatment",
    "inci": "Aqua/Water, Sulfur, Niacinamide, Zea Mays Starch, Glycolic Acid, Stearyl Alcohol, Glycerin, Octyldodecyl Myristate, Cetearyl Alcohol, Glyceryl Stearate, Sodium Hydroxide, Argilla, Magnesium Aluminum Silicate, PEG-100 Stearate, C13-14 Isoparaffin, Allantoin, Ceteareth-20, Phenoxyethanol, Phenylethyl Resorcinol, Tocopheryl Acetate, Disodium EDTA, Laureth-7, Hydrogenated Lecithin, Polyacrylamide, Ethylhexylglycerin",
    "declaredClaims": [
      "осветление",
      "против несовершенств"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Glycolic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "anti_acne"
    ],
    "expectedArchetype": "точечное средство",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 3); увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/vichy-normaderm-s-o-s",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI"
      },
      {
        "url": "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=4907bc52-62e3-4256-b4ca-bcde896a4aab",
        "kind": "regulatory",
        "accessedAt": "2026-10-24",
        "note": "официальная этикетка US DailyMed"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; safety-refs: 1"
  },
  {
    "id": "ogx-argan-penetrating-oil",
    "brand": "OGX",
    "brandGroup": "gap",
    "name": "Renewing + Argan Oil of Morocco Penetrating Oil",
    "categoryId": "hair_oil",
    "inci": "Cyclotetrasiloxane, Cyclopentasiloxane, Dimethiconol, C12-15 Alkyl Benzoate, Argania Spinosa (Argan) Kernel Oil, Fragrance (Parfum), Yellow 11 (CI 47000), Red 17 (CI 26100)",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "масло для волос",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; отдушка. Оценка 4.8/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/ogx-argan-oil-of-morocco-extra-penetrating-oil",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI"
      },
      {
        "url": "https://www.nahdionline.com/en-sa/ogx-moroccan-argan-oil-for-all-hair-types-100ml/pdp/101040239",
        "kind": "retailer",
        "accessedAt": "2026-10-24",
        "note": "подтверждает форму несмываемого масла"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified"
  },
  {
    "id": "moroccanoil-protect-prevent-spray",
    "brand": "Moroccanoil",
    "brandGroup": "gap",
    "name": "Protect & Prevent Spray",
    "categoryId": "hair_spf",
    "inci": "Water (Aqua), Butylene Glycol, Glycerin, Argania Spinosa (Argan) Kernel Oil, Helianthus Annuus (Sunflower) Seed Extract, Carrageenan, Parfum/Fragrance, PEG-40 Hydrogenated Castor Oil, Xanthan Gum, Silicone Quaternium-22, PPG-26-Buteth-26, Hydroxyacetophenone, Benzophenone-4, Caprylyl Glycol, Dipropylene Glycol, Polyglyceryl-3 Caprate, Citric Acid, Cocamidopropyl Betaine, Carnosine, Palmitamidopropyltrimonium Chloride, Propylene Glycol, SD Alcohol 40-B (Alcohol Denat.), Benzophenone-3, C12-13 Pareth-9, Caprylic/Capric Triglyceride, Ergothioneine, Algin, Chitosan, Coco-Glucoside, Sorbitan Oleate, Guar Hydroxypropyltrimonium Chloride, Cetrimonium Chloride, Chlorphenesin, Sodium Benzoate, Potassium Sorbate, Phenoxyethanol, Alpha-Isomethyl Ionone, Linalool",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [],
    "ph": null,
    "uvFilters": [
      {
        "name": "Sulisobenzone",
        "declaredPct": null
      },
      {
        "name": "Oxybenzone",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.",
    "safetyNotes": "содержит спирт; содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "SPF для волос",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; 2 UV-фильтра; фильтр с ограничением Annex III (подозреваемый в ЭД); целевая UV-защита; спирт в составе; отдушка; несколько ароматических аллергенов. Оценка 6.3/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzophenone 4",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex VI: сулисобензон, предел для leave-on"
      },
      {
        "name": "benzophenone 3",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex VI: oxybenzone разрешён с пределом; пересмотр SCCS из-за эндокринных свойств"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "alpha isomethyl ionone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/moroccanoil-protect-prevent-spray",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI; подтверждает Benzophenone-3/4 (UV-защита волос)"
      },
      {
        "url": "https://ca.moroccanoil.com/products/protect-prevent-spray",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальная страница"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; safety-refs: 5"
  },
  {
    "id": "bumble-invisible-oil-uv-primer",
    "brand": "Bumble and Bumble",
    "brandGroup": "gap",
    "name": "Hairdresser's Invisible Oil Heat/UV Protective Primer",
    "categoryId": "hair_spf",
    "inci": "Water/Aqua/Eau, Cetearyl Alcohol, Butylene Glycol, PEG-12 Glyceryl Dimyristate, Vitis Vinifera (Grape) Seed Oil, Prunus Amygdalus Dulcis (Sweet Almond) Oil, Macadamia Integrifolia Seed Oil, Cocos Nucifera (Coconut) Oil, Gardenia Taitensis Flower Extract, Argania Spinosa Kernel Oil, Carthamus Tinctorius (Safflower) Seed Oil, Hydroxypropyltrimonium Hydrolyzed Corn Starch, Hydrolyzed Vegetable Protein PG-Propyl Silanetriol, Hydrolyzed Wheat Protein PG-Propyl Silanetriol, Dimethicone, Glycerin, Sodium Hyaluronate, Behentrimonium Methosulfate, Distearyldimonium Chloride, Dimethiconol, Cetrimonium Chloride, Butyl Methoxydibenzoylmethane, Ethylhexyl Methoxycinnamate, Sodium Chloride, Citric Acid, BHT, Fragrance (Parfum), Hexyl Cinnamal, Linalool, Limonene, Potassium Sorbate, Phenoxyethanol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Avobenzone",
        "declaredPct": null
      },
      {
        "name": "Octinoxate",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "SPF для волос",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): богатая липидная фаза; увлажняющая/успокаивающая поддержка; гидролизованные протеины; отдушка; несколько ароматических аллергенов. Оценка 5.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "ethylhexyl methoxycinnamate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex VI: octinoxate, предел 6%"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/bumble-and-bumble-hairdressers-invisible-oil-heat-protectant-leave-in-conditioner-primer",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI; avobenzone + octinoxate = UV-защита"
      },
      {
        "url": "https://www.bumbleandbumble.com/product/19266/30253/hair-care/hairdressers-invisible-oil-heat-uv-protective-primer",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальная страница"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: verified; safety-refs: 5"
  },
  {
    "id": "inkey-caffeine-scalp-treatment",
    "brand": "The Inkey List",
    "brandGroup": "gap",
    "name": "Caffeine Stimulating Scalp Treatment",
    "categoryId": "scalp_care",
    "inci": "Water, Betaine, Caffeine, Panthenol, Phenoxyethanol, Glycerin, Xanthan Gum, Ethylhexylglycerin, Trisodium Ethylenediamine Disuccinate, Lactic Acid, Sodium Metabisulfite, Glycine, Larix Europaea Wood Extract, Camellia Sinensis Leaf Extract, Zinc Chloride",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Lactic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Caffeine",
        "declaredPct": 1,
        "role": "антиоксидант, микроциркуляция",
        "sourceUrl": "https://uk.theinkeylist.com/products/caffeine-stimulating-scalp-treatment-150ml",
        "declaredInInci": false
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "soothing|scalp_soothing"
    ],
    "expectedArchetype": "уход за кожей головы",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 3); увлажняющая/успокаивающая поддержка; богатая гумектантная база; скальп-активы; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 8.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://tallow.app/products/the-inkey-list-the-inkey-list-caffeine-stimulating-scalp-treatment-05060879820395",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI (15 компонентов)"
      },
      {
        "url": "https://uk.theinkeylist.com/products/caffeine-stimulating-scalp-treatment-150ml",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "1% caffeine + Redensyl, официальная страница"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: verified; safety-refs: 1"
  },
  {
    "id": "l-oreal-elvive-total-repair-5-shampoo",
    "brand": "L'Oréal Paris",
    "brandGroup": "mass",
    "name": "L'Oreal Elvive Total Repair 5 Shampoo",
    "categoryId": "shampoo",
    "inci": "AQUA / WATER, SODIUM LAURETH SULFATE, COCO-BETAINE, DIMETHICONE, GLYCOL DISTEARATE, SODIUM CHLORIDE, GUAR HYDROXYPROPYLTRIMONIUM CHLORIDE, QUATERNIUM-33, SODIUM BENZOATE, HYDROXYPROPYLTRIMONIUM HYDROLYZED WHEAT PROTEIN, SODIUM HYDROXIDE, PPG-5-CETETH-20, ARGININE, BEHENTRIMONIUM METHOSULFATE, SALICYLIC ACID, POLYQUATERNIUM-7, LIMONENE, LINALOOL, BENZYL SALICYLATE, BENZYL ALCOHOL, 2-OLEAMIDO-1,3-OCTADECANEDIOL, CARBOMER, SERINE, BUTYLPHENYL METHYLPROPIONAL, CETYL ALCOHOL, CITRIC ACID, GLUTAMIC ACID, HEXYL CINNAMAL, GLYCERYL LINOLEATE, GLYCERYL OLEATE, GLYCERYL LINOLENATE, PARFUM / FRAGRANCE. (F.I.L C170134/1)",
    "declaredClaims": [
      "восстановление",
      "очищение волос"
    ],
    "keyActives": [
      {
        "inci": "SALICYLIC ACID",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "содержит отдушку; сульфат SLES",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "шампунь",
    "scoreCorridor": [
      1,
      5
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 15); увлажняющая/успокаивающая поддержка; сульфат SLES; катионное кондиционирование; гидролизованные протеины; отдушка; несколько ароматических аллергенов; сильный аллерген/CMR-ароматизатор; кислота без раскрытой концентрации/pH. Оценка 3.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "benzyl salicylate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "butylphenyl methylpropional",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/II",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Лиллиаль: Регламент (EU) 2020/1683 перевёл вещество в Annex II (запрет с 01.03.2022) как CMR репротоксикант"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      }
    ],
    "sourceDisagreement": {
      "missing": [
        "cocamidopropyl betaine",
        "ci 77891 titanium dioxide",
        "mica",
        "phenoxyethanol",
        "steareth 6",
        "acetic acid",
        "peg 100 stearate",
        "trideceth 10",
        "trideceth 3",
        "fumaric acid",
        "alpha isomethyl ionone",
        "citronellol",
        "hexylene glycol"
      ],
      "extra": [
        "quaternium 33",
        "hydroxypropyltrimonium hydrolyzed wheat protein",
        "ppg 5 ceteth 20",
        "behentrimonium methosulfate",
        "polyquaternium 7",
        "benzyl salicylate",
        "benzyl alcohol",
        "butylphenyl methylpropional",
        "cetyl alcohol",
        "glutamic acid",
        "glyceryl linoleate",
        "glyceryl oleate",
        "glyceryl linolenate"
      ],
      "decision": "database-wins",
      "agreementPct": 98
    },
    "sources": [
      {
        "url": "https://incidecoder.com/products/loreal-paris-total-repair-5-shampoo",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: INCIDecoder"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/3600523169863",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: Open Beauty Facts"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 98%); safety-refs: 7"
  },
  {
    "id": "l-or-al-paris-loreal-pure-claly-mask-clear-comfort",
    "brand": "L'Oréal Paris",
    "brandGroup": "mass",
    "name": "Loreal Pure-Claly Mask Clear & Comfort",
    "categoryId": "mask",
    "inci": "Aqua/Water, Kaolin, Glycerin, Coco-Betaine, Propanediol, Sodium Lauroyl Sarcosinate, Potassium Laurate, Acrylates Copolymer, Hydroxypropyl Starch Phosphate, Sodium Chloride, Phenoxyethanol, Parfum/Fra-Grance, Tetrasodium Edta, Ci 77499/Iron Oxides, Moroccan Lava Clay, Montmorillonite, Ethylhexylglycerin, Charcoal Powder, Limonene, Linalool, Sodium Benzoate, Polyglyc-Erin-10, Polyglyceryl-10 Myristate, Polyglycer-Yl-10 Stearate, Citric Acid, Sodium Dehydroacetate, Tocopherol. F.I.L. # D203898/1",
    "declaredClaims": [
      "против несовершенств"
    ],
    "keyActives": [
      {
        "inci": "Tocopherol. F.I.L. # D203898/1",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "маска",
    "scoreCorridor": [
      2,
      6
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; отдушка; несколько ароматических аллергенов. Оценка 4.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0007124935553",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: one-source; safety-refs: 3"
  },
  {
    "id": "l-or-al-paris-lor-al-paris-elseve-3-mucizevi-kil-banyo-ncesi-k",
    "brand": "L'Oréal Paris",
    "brandGroup": "mass",
    "name": "L’Oréal Paris Elseve 3 Mucizevi Kil Banyo Öncesi Kil Maskesi",
    "categoryId": "hair_mask",
    "inci": "Aqua / Water, Kaolin, Glycerin, Olea Europaea Oil / Olive Fruit Oil, Cetearyl Alcohol, Benzyl Alcohol, Parfum / Fragrance, Stearyl Alcohol, Stearic Acid, PEG-8 Isostearate, Salicylic Acid, Palmitic Acid, Xanthan Gum, Linalool, Benzyl Salicylate, Montmorillonite, Caprylyl Glycol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "маска для волос",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 11); есть липидная фаза; увлажняющая/успокаивающая поддержка; отдушка; несколько ароматических аллергенов; кислота без раскрытой концентрации/pH. Оценка 4.8/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "benzyl salicylate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3600523319862",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; safety-refs: 4"
  },
  {
    "id": "garnier-garnier-whole-blends-coconut-cocoa-butter-smooth",
    "brand": "Garnier",
    "brandGroup": "mass",
    "name": "Garnier Whole Blends - Coconut & Cocoa Butter Smoothing Shampoo",
    "categoryId": "shampoo",
    "inci": "Aqua/​Water/​Eau, Sodium Laureth Sulfate, Coco-Betaine, Sodium Chloride, Laureth-5 Carboxylic Acid, Cocamide MIPA, Parfum/​Fragrance, Amodimethicone, Citric Acid, Sodium Benzoate, Sodium Hydroxide, Hexylene Glycol, Aloe Barbadensis Leaf Juice, Polyquaternium-7, Glycerin, PEG-55 Propylene Glycol Oleate, Propylene Glycol, Salicylic Acid, Caramel, Linalool, Coumarin, Limonene, Argania Spinosa Kernel Oil, Cocos Nucifera Oil/​Coconut Oil, Theobroma Cacao Seed Butter/​Cocoa Seed Butter, Potassium Sorbate, Ci 14700/​Red 4",
    "declaredClaims": [
      "очищение волос"
    ],
    "keyActives": [
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "содержит отдушку; сульфат SLES",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "шампунь",
    "scoreCorridor": [
      1,
      5
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 18); есть липидная фаза; увлажняющая/успокаивающая поддержка; сульфат SLES; отдушка; несколько ароматических аллергенов; кислота без раскрытой концентрации/pH. Оценка 2.8/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "coumarin",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: аллерген; в парфюмерии ограничен из-за гепатотоксичности"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0603084459384",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/garnier-whole-blends-smoothing-shampoo-with-coconut-oil-cocoa-butter",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 4"
  },
  {
    "id": "garnier-skinactive-micellar-foaming-face-wash",
    "brand": "Garnier",
    "brandGroup": "mass",
    "name": "SkinActive Micellar Foaming Face Wash",
    "categoryId": "cleanser",
    "inci": "Aqua/​Water, Glycerin, PEG-200 Hydrogenated Glyceryl Palmate, Coco-Betaine, Sodium Laureth Sulfate, Polysorbate 20, PEG-7 Glyceryl Cocoate, Citric Acid, Cocamide MEA, PEG-55 Propylene Glycol Oleate, Polyquaternium-11, PPG-5-Ceteth-20, Propylene Glycol, Sodium Benzoate, Sodium Chloride, Sodium Hydroxide, Vitis Vinifera Fruit Water/​Grape Fruit Water",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "сульфат SLES",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "очищение",
    "scoreCorridor": [
      3,
      6
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; сульфат SLES; без спирта/отдушки/сильных аллергенов. Оценка 4.5/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0603084512843",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/garnier-skinactive-micellar-foaming-cleanser",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified"
  },
  {
    "id": "garnier-whole-blends-honey-treasures-repairing-condition",
    "brand": "Garnier",
    "brandGroup": "mass",
    "name": "Whole Blends Honey Treasures Repairing Conditioner",
    "categoryId": "conditioner",
    "inci": "Aqua / Water / Eau, Cetearyl Alcohol, Behentrimonium Chloride, Amodimethicone, Parfum / Fragrance, Mel / Honey, Potassium Hydroxide, Benzyl Alcohol, Cetrimonium Chloride, Glycerin, Potassium Hexylate, Phenoxyethanol, Caprylyl Glycol, Trideceth-6, Helianthus Annuus Seed Oil / Sunflower Seed Oil, Argania Spinosa Kernel Oil, Cera Alba / Beeswax / Cire D'Abeille, Glycerin, Mel Extract / Honey Extract, CI 19140 / Yellow 5, CI 15985 / Yellow 6, Sodium Benzoate, Potassium Sorbate",
    "declaredClaims": [
      "восстановление",
      "кондиционирование"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "кондиционер",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; катионное кондиционирование; отдушка. Оценка 6.3/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0603084560707",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; safety-refs: 2"
  },
  {
    "id": "nivea-sun-protect-moisture-lotion-spf30",
    "brand": "Nivea",
    "brandGroup": "mass",
    "name": "Sun Protect & Moisture Lotion SPF30",
    "categoryId": "spf",
    "inci": "Aqua, Isopropyl Palmitate, Glycerin, C12-15 Alkyl Benzoate, Alcohol Denat, Butyl Methoxydibenzoylmethane, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Butylene Glycol Dicaprylate/​Dicaprate, Ethylhexyl Salicylate, Titanium Dioxide (Nano), Behenyl Alcohol, Hydrogenated Rapeseed Oil, Silica Dimethyl Silylate, Stearyl Alcohol, Ethylhexyl Triazone, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Phenylbenzimidazole Sulfonic Acid, Tocopheryl Acetate, Cellulose Gum, Tetrasodium Iminodisuccinate, Xanthan Gum, Trisodium EDTA, Sodium Stearoyl Glutamate, Sodium Chloride, Silica, Hydroxyacetophenone, Sodium Hydroxide, Phenoxyethanol, Dimethicone, Linalool, Benzyl Alcohol, Alpha-Isomethyl Ionone, Citronellol, Parfum",
    "declaredClaims": [
      "увлажнение",
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Avobenzone",
        "declaredPct": null
      },
      {
        "name": "Tinosorb S",
        "declaredPct": null
      },
      {
        "name": "Octisalate",
        "declaredPct": null
      },
      {
        "name": "Titanium Dioxide",
        "declaredPct": null
      },
      {
        "name": "Uvinul T 150",
        "declaredPct": null
      },
      {
        "name": "Uvinul A Plus",
        "declaredPct": null
      },
      {
        "name": "Ensulizole",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит спирт; содержит отдушку; консервант феноксиэтанол; SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 9); есть липидная фаза; увлажняющая/успокаивающая поддержка; 5 UV-фильтра (широкий спектр); nano-форма минерального фильтра — ограничение формы, а не состав; спирт в начале списка солнцезащиты; четыре и более маркируемых аромато-аллергенов; целевая UV-защита; спирт в составе; отдушка; несколько ароматических аллергенов. Оценка 7.8/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "alpha isomethyl ionone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/nivea-sun-protect-moisture-lotion-spf30",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 94.1%, overlap 88.9%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/42361244",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 94.1%, overlap 88.9%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; safety-refs: 5; thin-class: масс-маркет с EAN: Titanium Dioxide (Nano) + перечень аллергенов — и форма, и маркировка должны сойтись"
  },
  {
    "id": "nivea-nivea-sheet-mask-urban-skin-detox",
    "brand": "Nivea",
    "brandGroup": "mass",
    "name": "Nivea Sheet Mask Urban Skin Detox",
    "categoryId": "mask",
    "inci": "Aqua, Glycerin, Pentylene Glycol, Charcoal Powder, Argania Spinosa Kernel Oil, Magnolia Officinalis Bark Extract, Vitis Vinifera (Grape) Seed Oil, Helianthus Annuus (Sunflower) Seed Oil, Camellia Sinensis Leaf Extract, Xanthan Gum, PPG-26-Buteth-26, PEG-40 Hydrogenated Castor Oil, Tetrasodium Glutamate Diacetate, 1,2-Hexanediol, Citric Acid, Biosaccharide Gum-4, Sodium Hydroxide, Benzyl Alcohol, Geraniol, Parfum",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "маска",
    "scoreCorridor": [
      4,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): богатая липидная фаза; увлажняющая/успокаивающая поддержка; отдушка. Оценка 5.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "geraniol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/4005900631701",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/nivea-urban-skin-detox-10-minutes-sheet-mask",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 2"
  },
  {
    "id": "nivea-nivea-sun-hassas-an-nda-koruma-g-ne-alerjisine-k",
    "brand": "Nivea",
    "brandGroup": "mass",
    "name": "NIVEA SUN Hassas Anında Koruma Güneş Alerjisine Karşı Sprey SPF 50+",
    "categoryId": "spf",
    "inci": "Aqua, Homosalate, Alcohol Denat., Butyl Methoxydibenzoylmethane, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Ethylhexyl Salicylate, Dibutyl Adipate, Ethylhexyl Triazone, Copernicia Cerifera Cera, Panthenol, VP/Hexadecene Copolymer, Glycerin, Phenylbenzimidazole Sulfonic Acid, Tocopheryl Acetate, Aloe Barbadensis Leaf Juice Powder, Glycyrrhiza Inflata Root Extract, Tetrasodium Iminodisuccinate, Cellulose Gum, Butylene Glycol Dicaprylate/Dicaprate, Microcrystalline Cellulose, Xanthan Gum, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Sucrose Polystearate, Polyglyceryl-4 Diisostearate/Polyhydroxystearate/Sebacate, Hydrogenated Polyisobutene, Sodium Stearoyl Glutamate, Trisodium EDTA, Sodium Hydroxide, Sodium Chloride, Ethylhexylglycerin, Caprylyl Glycol",
    "declaredClaims": [
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Homosalate",
        "declaredPct": null
      },
      {
        "name": "Avobenzone",
        "declaredPct": null
      },
      {
        "name": "Tinosorb S",
        "declaredPct": null
      },
      {
        "name": "Octisalate",
        "declaredPct": null
      },
      {
        "name": "Uvinul T 150",
        "declaredPct": null
      },
      {
        "name": "Ensulizole",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.",
    "safetyNotes": "содержит спирт; SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 6); увлажняющая/успокаивающая поддержка; 4 UV-фильтра (широкий спектр); фильтр с ограничением Annex III (подозреваемый в ЭД); спирт в начале списка солнцезащиты; целевая UV-защита; спирт в начале списка. Оценка 9.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "homosalate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex VI: UV-фильтр из списка разрешённых с пределом концентрации; поправка (EU) 2019/1966 понижила предел"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0045924615701",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://www.mccabespharmacy.com/products/nivea-sun-sensitive-immediate-protect-spray-spf-50-200ml",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "ручная проверка; состав совпадает на 94%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; safety-refs: 1"
  },
  {
    "id": "cerave-hydrating-cleanser",
    "brand": "CeraVe",
    "brandGroup": "mass",
    "name": "CeraVe Hydrating Cleanser",
    "categoryId": "cleanser",
    "inci": "Aqua/Water, Glycerin, Cetearyl Alcohol, PEG-40 Stearate, Stearyl Alcohol, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Glyceryl Stearate, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Disodium EDTA, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Xanthan Gum, Cetyl Alcohol, Polysorbate 20, Ethylhexylglycerin",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Ceramide NP",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "очищение",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): полный церамидный комплекс; увлажняющая/успокаивающая поддержка; мягкая моющая система; без спирта/отдушки/сильных аллергенов. Оценка 8.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/cerave-hydrating-cleanser",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/3337875597180",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "Open Beauty Facts; состав совпадает на 100%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; inci-repair: опечатка Potasssium; safety-refs: 1"
  },
  {
    "id": "cerave-moisturising-cream",
    "brand": "CeraVe",
    "brandGroup": "mass",
    "name": "CeraVe Moisturising Cream",
    "categoryId": "cream",
    "inci": "Aqua/Water, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Cetyl Alcohol, Ceteareth-20, Petrolatum, Dimethicone, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Dipotassium Phosphate, Disodium EDTA, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Ceramide NP",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): полный церамидный комплекс; есть липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 7.8/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/cerave-baby-moisturising-cream",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/3337875597470",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "Open Beauty Facts; состав совпадает на 96%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: one-source; inci-repair: лишний процент перед водой (Dimethicone 1.2%) и опечатка Triglyceeride; safety-refs: 1"
  },
  {
    "id": "cerave-foaming-facial-cleanser",
    "brand": "CeraVe",
    "brandGroup": "mass",
    "name": "Foaming Facial Cleanser",
    "categoryId": "cleanser",
    "inci": "Purified Water, Glycerin, Behentrimonium Methosulfate, Cetearyl Alcohol, Ceramide 3, Ceramide 6 II, Ceramide 1, Hyaluronic Acid, Cholesterol, Polyoxyl 40 Stearate, Glyceryl Monostearate, Stearyl Alcohol, Polysorbate 20, Potassium Phosphate, Dipotassium Phosphate, Sodium Lauroyl Lactylate, Cetyl Alcohol, Disodium EDTA, Phytosphingosine, Methylparaben, Propylparaben, Carbomer, Xanthan Gum",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Ceramide 3",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Hyaluronic Acid",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "очищение",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): полный церамидный комплекс; увлажняющая/успокаивающая поддержка; мягкая моющая система; без спирта/отдушки/сильных аллергенов. Оценка 8.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "methylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: предел 0,4% для отдельного парагидробензоата (в кислой форме), 0,8% для смеси"
      },
      {
        "name": "propylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 358/2014 вынес пропил- и бутилпарабены в отдельные записи Annex V (13a/13b) с запретом в leave-on"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0787734793087",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/cerave-foaming-facial-cleanser",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 2"
  },
  {
    "id": "neutrogena-ultra-gentle-daily-cleanser",
    "brand": "Neutrogena",
    "brandGroup": "mass",
    "name": "Ultra gentle daily cleanser",
    "categoryId": "cleanser",
    "inci": "Water, Glycerin, Cocamidopropyl Betaine, Lauryl Glucoside, Potassium Acrylates Copolymer, Centella Asiatica Extract, Butylene Glycol, Caprylyl Glycol, Ethylhexylglycerin, PEG-120 Methyl Glucose Dioleate, Disodium Lauroamphodiacetate, Sodium Lauroyl Sarcosinate, Potassium Sorbate, Sodium Hydroxide, Citric Acid",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Centella Asiatica Extract",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "очищение",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 6); увлажняющая/успокаивающая поддержка; мягкая моющая система; без спирта/отдушки/сильных аллергенов. Оценка 8.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0062600400055",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/neutrogena-ultra-gentle-daily-cleanser",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; thin-class: смываемая база с центеллой: ось успокоения не должна пропадать из-за формы"
  },
  {
    "id": "neutrogena-alcohol-free-toner",
    "brand": "Neutrogena",
    "brandGroup": "mass",
    "name": "Alcohol-Free Toner",
    "categoryId": "toner",
    "inci": "Water, Butylene Glycol, Peg-4, Polysorbate 20, Oleth-30, Sodium Chloride, Methylparaben, Propylparaben, Disodium Edta, Fragrance, Ceteareth-15, Benzalkonium Chloride, Panthenol, Glycereth-26, Sodium Pca, Choleth-15",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "hydration",
      "soothing"
    ],
    "expectedArchetype": "тонер",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; отдушка. Оценка 5.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "methylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: предел 0,4% для отдельного парагидробензоата (в кислой форме), 0,8% для смеси"
      },
      {
        "name": "propylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 358/2014 вынес пропил- и бутилпарабены в отдельные записи Annex V (13a/13b) с запретом в leave-on"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0070501027004",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/neutrogena-alcohol-free-toner",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 2"
  },
  {
    "id": "neutrogena-hydro-boost-water-gel-lotion-spf-50",
    "brand": "Neutrogena",
    "brandGroup": "mass",
    "name": "Hydro Boost Water Gel Lotion SPF 50",
    "categoryId": "spf",
    "inci": "Avobenzone (2.7%), Homosalate (9%), Octisalate (5%), Octocrylene (9%), Oxybenzone (4.5%), Water, Glycerin, Alcohol Denat, Caprylyl Methicone, Diisopropyl Adipate, Silica, Dicaprylyl Carbonate, Dimethicone, Polyurethane-62, Phenoxyethanol, Hydroxyacetophenone, Pentylene Glycol, Aluminum Starch Octenylsuccinate, Sodium Acryloyldimethyltaurate/​Vp Crosspolymer, Acrylates/​Dimethicone Copolymer, Glyceryl Stearate, Fragrance, Chlorphenesin, Menthyl Lactate, Tocopheryl Acetate, Disodium EDTA, Trideceth-6, Hydrolyzed Hyaluronic Acid, Sodium Hydroxide, Violet 2, Blue 1",
    "declaredClaims": [
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Hydrolyzed Hyaluronic Acid",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Avobenzone",
        "declaredPct": 2.7,
        "sourceUrl": "https://world.openbeautyfacts.org/product/0070501113424"
      },
      {
        "name": "Homosalate",
        "declaredPct": 9,
        "sourceUrl": "https://world.openbeautyfacts.org/product/0070501113424"
      },
      {
        "name": "Octisalate",
        "declaredPct": 5,
        "sourceUrl": "https://world.openbeautyfacts.org/product/0070501113424"
      },
      {
        "name": "Octocrylene",
        "declaredPct": 9,
        "sourceUrl": "https://world.openbeautyfacts.org/product/0070501113424"
      },
      {
        "name": "Oxybenzone",
        "declaredPct": 4.5,
        "sourceUrl": "https://world.openbeautyfacts.org/product/0070501113424"
      }
    ],
    "pregnancyFacts": "Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.",
    "safetyNotes": "содержит спирт; содержит отдушку; консервант феноксиэтанол; SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; 5 UV-фильтра (широкий спектр); фильтр с ограничением Annex III (подозреваемый в ЭД); целевая UV-защита; спирт в составе; отдушка. Оценка 8.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "homosalate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex VI: UV-фильтр из списка разрешённых с пределом концентрации; поправка (EU) 2019/1966 понижила предел"
      },
      {
        "name": "oxybenzone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "То же вещество, что Benzophenone-3: Annex VI, предел и условия маркировки"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/0070501113424",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/neutrogena-hydro-boost-water-gel-lotion-spf-50",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 3"
  },
  {
    "id": "roundlab-birch-pad",
    "brand": "Round Lab",
    "brandGroup": "kbeauty",
    "name": "Birch Juice Moisturizing Pad",
    "categoryId": "pads",
    "inci": "Water, Dipropylene Glycol, Glycerin, Betula Platyphylla Japonica Juice, Xylitylglucoside, Anhydroxylitol, Xylitol, Glucose, Dipotassium Glycyrrhizate, Sodium Hyaluronate, Panthenol, Glyceryl Glucoside, Glyceryl Caprylate, Hyaluronic Acid, Hydrolyzed Hyaluronic Acid, Ascorbic Acid, Allantoin, 1,2-Hexanediol, Arginine, Hexylene Glycol, Hydroxyacetophenone, Disodium EDTA, Xanthan Gum, Carbomer",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Ascorbic Acid",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "soothing"
    ],
    "expectedArchetype": "пэды",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 16); увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 7.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/round-lab-birch-juice-moisturizing-pad",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI (24 компонента); прежняя запись была обрезана до 4"
      },
      {
        "url": "https://www.ulta.com/p/birch-juice-moisturizing-pad-pimprod2049656?sku=2636335",
        "kind": "retailer",
        "accessedAt": "2026-10-24",
        "note": "INCI совпадает с базой"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified"
  },
  {
    "id": "roundlab-birch-sun",
    "brand": "Round Lab",
    "brandGroup": "kbeauty",
    "name": "Birch Juice Moisturizing Sunscreen SPF50+ PA++++",
    "categoryId": "spf",
    "inci": "Water, Dibutyl Adipate, Propanediol, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Polymethylsilsesquioxane, Ethylhexyl Triazone, Niacinamide, Methylene Bis-Benzotriazolyl Tetramethylbutylphenol, Coco-Caprylate/Caprate, Caprylyl Methicone, Diethylhexyl Butamido Triazone, Glycerin, 1,2-Hexanediol, Butylene Glycol, Birch Sap (1,425ppm), Sodium Hyaluronate, Hyaluronic Acid, Glyceryl Glucoside, Dipotassium Glycyrrhizate, Allantoin, Portulaca Oleracea Extract, Artemisia Annua Extract, Pinus Sylvestris Leaf Extract, Anthemis Nobilis (Chamomile) Flower Oil, Acrylate/C10-30 Alkyl Acrylate Crosspolymer, Sodium Stearoyl Glutamate, Polyacrylate Crosspolymer-6, Ethylhexylglycerin, Ascorbic Acid, Adenosine, Pentylene Glycol, Behenyl Alcohol, Poly C10-30 Alkyl Acrylate, Polyglyceryl-3 Methylglucose Distearate, Decyl Glucoside, Tromethamine, Xanthan Gum, t-Butyl Alcohol, Tocopherol, Carbomer",
    "declaredClaims": [
      "увлажнение",
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Ascorbic Acid",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Uvinul A Plus",
        "declaredPct": null
      },
      {
        "name": "Uvinul T 150",
        "declaredPct": null
      },
      {
        "name": "Tinosorb M",
        "declaredPct": null
      },
      {
        "name": "Iscotrizinol",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      8,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 7); увлажняющая/успокаивающая поддержка; богатая гумектантная база; 2 UV-фильтра; целевая UV-защита; без спирта/отдушки/сильных аллергенов. Оценка 10.0/10, коридор ±1.5.",
    "sourceDisagreement": {
      "missing": [
        "betula platyphylla japonica juice",
        "panthenol"
      ],
      "extra": [
        "diethylhexyl butamido triazone",
        "glycerin",
        "butylene glycol",
        "birch sap",
        "sodium hyaluronate",
        "hyaluronic acid",
        "glyceryl glucoside",
        "dipotassium glycyrrhizate",
        "portulaca oleracea extract",
        "artemisia annua extract",
        "pinus sylvestris leaf extract",
        "anthemis nobilis flower oil",
        "acrylate c10 30 alkyl acrylate crosspolymer",
        "sodium stearoyl glutamate",
        "polyacrylate crosspolymer 6",
        "ethylhexylglycerin",
        "ascorbic acid",
        "adenosine",
        "pentylene glycol",
        "behenyl alcohol"
      ],
      "decision": "database-wins",
      "agreementPct": 94
    },
    "sources": [
      {
        "url": "https://www.ooshtush.com/skincare/round-lab/p/round-lab-birch-juice-moisturizing-sun-cream-spf50-pa-50ml",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: ooshtush.com"
      },
      {
        "url": "https://incidecoder.com/products/round-lab-birch-juice-moisturizing-sun-cream-spf50-pa",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: INCIDecoder"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 94%)"
  },
  {
    "id": "skin1004-centella-sun-cream",
    "brand": "Skin1004",
    "brandGroup": "kbeauty",
    "name": "Madagascar Centella Hyalu-Cica Water-Fit Sun Serum",
    "categoryId": "spf",
    "inci": "Water, Dibutyl Adipate, Propanediol, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Polymethylsilsesquioxane, Ethylhexyl Triazone, Methylene Bis-Benzotriazolyl Tetramethylbutylphenol, Niacinamide, Coco-Caprylate/Caprate, Caprylyl Methicone, Diethylhexyl Butamido Triazone, Glycerin, 1,2-Hexanediol, Butylene Glycol, Centella Asiatica Extract, Betula Platyphylla Japonica Bark Extract, Ginkgo Biloba Leaf Extract, Camellia Sinensis Leaf Extract, Triticum Vulgare Sprout Extract, Medicago Sativa Extract, Brassica Oleracea Italica Sprout Extract, Eruca Sativa Leaf Extract, Camellia Japonica Leaf Extract, Sodium Hyaluronate, Behenyl Alcohol, Poly C10-30 Alkyl Acrylate, Polyglyceryl-3 Methylglucose Distearate, Decyl Glucoside, Tromethamine, Carbomer, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Sodium Stearoyl Glutamate, Polyacrylate Crosspolymer-6, Adenosine, Xanthan Gum, T-Butyl Alcohol, Tocopherol, Hydrolyzed Hyaluronic Acid, Inositol, Hyaluronic Acid, Pentylene Glycol, Ethylhexylglycerin",
    "declaredClaims": [
      "восстановление",
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Centella Asiatica Extract",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Uvinul A Plus",
        "declaredPct": null
      },
      {
        "name": "Uvinul T 150",
        "declaredPct": null
      },
      {
        "name": "Tinosorb M",
        "declaredPct": null
      },
      {
        "name": "Iscotrizinol",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      8,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 8); увлажняющая/успокаивающая поддержка; богатая гумектантная база; 2 UV-фильтра; целевая UV-защита; без спирта/отдушки/сильных аллергенов. Оценка 10.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/8809576261592",
        "kind": "database",
        "accessedAt": "2026-10-24"
      },
      {
        "url": "https://incidecoder.com/products/skin1004-madagascar-centella-hyalu-cica-water-fit-sun-serum-6",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "INCIDecoder; состав совпадает на 100%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source"
  },
  {
    "id": "skin1004-madagascar-centella-ampoule",
    "brand": "Skin1004",
    "brandGroup": "kbeauty",
    "name": "Skin1004 Madagascar Centella Ampoule",
    "categoryId": "serum",
    "inci": "Water, Glycerin, Butylene Glycol, Centella Asiatica Extract, 1,2-Hexanediol, Cellulose Gum, Ethylhexylglycerin",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Centella Asiatica Extract",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "soothing"
    ],
    "expectedArchetype": "сыворотка",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 4); увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 7.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/skin1004-madagascar-centella-ampoule",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: one-source"
  },
  {
    "id": "celimax-the-vita-a-retinol-shot-serum",
    "brand": "Celimax",
    "brandGroup": "kbeauty",
    "name": "Celimax The Vita-A Retinol Shot (serum)",
    "categoryId": "retinol",
    "inci": "Water, Methylpropanediol, Glycerin, 1,2-Hexanediol, Caprylic/Capric Triglyceride, Panthenol, Polypropylsilsesquioxane, C14-22 Alcohols, Glyceryl Stearate, Ammonium Acryloyldimethyltaurate/VP Copolymer, Hydrolyzed Sponge, Helianthus Annuus (Sunflower) Seed Oil, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Tocopherol, Retinol (0.1%), Allantoin, Arginine, Undecane, Xanthan Gum, Ethylhexylglycerin, C12-20 Alkyl Glucoside, Lauryl Glucoside, Polyglyceryl-6 Laurate, Adenosine, Tridecane, Disodium EDTA, Daucus Carota Sativa (Carrot) Root Extract, Myristyl Glucoside, Glyceryl Acrylate/Acrylic Acid Copolymer, PVM/MA Copolymer, Butylene Glycol, Beta-Carotene, Glucose, Tripeptide-1, Palmitoyl Tripeptide-1, Nonapeptide-1, Hexapeptide-9, Dipeptide-2, Copper Tripeptide-1, Acetyl Tetrapeptide-5, Acetyl Hexapeptide-8, Palmitoyl Pentapeptide-4",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "Retinol",
        "declaredPct": 0.1,
        "role": "анти-эйдж",
        "sourceUrl": "https://celimax.us/products/the-vita-a-retinol-shot-tightening-serum-30ml"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tripeptide-1",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит ретиноид: при беременности не рекомендуется, требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "anti_aging"
    ],
    "expectedArchetype": "ретинол",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 16); концентрация актива раскрыта брендом; есть липидная фаза; увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 8.3/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/celimax-the-vita-a-retinol-shot-thightening-serum",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://celimax.us/products/the-vita-a-retinol-shot-tightening-serum-30ml",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "ручная проверка; состав совпадает на 98%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; inci-repair: опечатки каталога (Trigllyceride, Helianthuss, Toccopherol, Bu utylene)"
  },
  {
    "id": "celimax-celimax-ji-woo-gae-blemish-toner-pads",
    "brand": "Celimax",
    "brandGroup": "kbeauty",
    "name": "Celimax Ji Woo Gae Blemish Toner Pads",
    "categoryId": "pads",
    "inci": "Water, Butylene Glycol, Alcohol Denat., 1,2-Hexanediol, Arginine, Salicylic Acid, Hydroxyacetophenone, Camellia Japonica Flower Extract, C12-14 Alketh-12, Lactobionic Acid, Ethylhexylglycerin, Glycerin, Bifida Ferment Lysate, Centella Asiatica Extract, Disodium EDTA, Lactose, Melaleuca Alternifolia (Tea Tree) Leaf Oil, Houttuynia Cordata Extract, Portulaca Oleracea Extract, Perilla Ocymoides Seed Extract, Panthenol, Lonicera Caprifolium (Honeysuckle) Extract, Pelargonium Graveolens Extract, Uncaria Tomentosa Extract, Agrimonia Eupatoria Extract, Corydalis Turtschaninovii Root Extract, Cupressus Sempervirens Leaf Extract, Nepeta Cataria Extract, Madecassoside, Capryloyl Salicylic Acid",
    "declaredClaims": [
      "против несовершенств"
    ],
    "keyActives": [
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Centella Asiatica Extract",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "содержит спирт",
    "expectedAxes": [
      "exfoliation",
      "soothing"
    ],
    "expectedArchetype": "пэды",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 7); увлажняющая/успокаивающая поддержка; спирт в начале списка. Оценка 5.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      }
    ],
    "sourceDisagreement": {
      "missing": [
        "arginine salicylic acid",
        "ethylhexylglycerin glycerin",
        "bifida ferment lysate centella asiatica extract",
        "perilla ocymoides seed extract panthenol",
        "corydalis turtschaninovi root extract"
      ],
      "extra": [
        "arginine",
        "salicylic acid",
        "ethylhexylglycerin",
        "glycerin",
        "bifida ferment lysate",
        "centella asiatica extract",
        "perilla ocymoides seed extract",
        "panthenol",
        "corydalis turtschaninovii root extract"
      ],
      "decision": "database-wins",
      "agreementPct": 98
    },
    "sources": [
      {
        "url": "https://www.ulta.com/p/jiwoogae-cica-bha-blemish-toner-pad-pimprod2056303?sku=2650393",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: ulta.com"
      },
      {
        "url": "https://incidecoder.com/products/celimax-jiwoogae-cica-bha-blemish-toner-pad",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: INCIDecoder"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 98%); safety-refs: 1"
  },
  {
    "id": "cosrx-bha-blackhead",
    "brand": "COSRX",
    "brandGroup": "kbeauty",
    "name": "BHA Blackhead Power Liquid",
    "categoryId": "exfoliant",
    "inci": "Water, Butylene Glycol, Betaine, Betaine Salicylate, 1,2-Hexanediol, Panthenol, Sodium Hyaluronate",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Betaine Salicylate",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "exfoliation"
    ],
    "expectedArchetype": "эксфолиант",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 4); увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 7.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/search?query=COSRX%20BHA%20Blackhead%20Power%20Liquid",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "поиск INCIDecoder; страница уточняется вручную"
      },
      {
        "url": "https://github.com/inci-analyzer/inci-analyzer/blob/main/src/data/products-compiled.json",
        "kind": "project",
        "accessedAt": "2026-10-24",
        "note": "курируемая карточка каталога"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: one-source"
  },
  {
    "id": "cosrx-clear-pad",
    "brand": "COSRX",
    "brandGroup": "kbeauty",
    "name": "One Step Original Clear Pad",
    "categoryId": "pads",
    "inci": "Salix Alba (Willow) Bark Water, Butylene Glycol, Glycerin, Betaine Salicylate, 1,2-Hexanediol, Arginine, PEG-60 Hydrogenated Castor Oil, Panthenol, Allantoin, Ethyl Hexanediol, Citrus Aurantium Dulcis (Orange) Peel Oil, Melaleuca Alternifolia (Tea Tree) Leaf Oil, Sodium Hydroxide, Sodium Hyaluronate",
    "declaredClaims": [
      "против несовершенств"
    ],
    "keyActives": [
      {
        "inci": "Betaine Salicylate",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "exfoliation",
      "soothing",
      "hydration"
    ],
    "expectedArchetype": "пэды",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 4); увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 7.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/cosrx-one-step-original-clear-pad",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "полный INCI (14 компонентов); прежняя запись была обрезана до 4"
      },
      {
        "url": "https://www.cosrx.com/products/one-step-original-clear-pad",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "Full Ingredients на странице бренда"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified"
  },
  {
    "id": "boj-ginseng-essence",
    "brand": "Beauty of Joseon",
    "brandGroup": "kbeauty",
    "name": "Ginseng Essence Water",
    "categoryId": "essence",
    "inci": "Panax Ginseng Root Water, Butylene Glycol, Glycerin, Propanediol, Niacinamide, 1,2-Hexanediol, Panax Ginseng Root Extract, Sodium Hyaluronate, Adenosine",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "brightening"
    ],
    "expectedArchetype": "эссенция",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 5); увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 7.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/search?query=Beauty%20of%20Joseon%20Ginseng%20Essence%20Water",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "поиск INCIDecoder; страница уточняется вручную"
      },
      {
        "url": "https://github.com/inci-analyzer/inci-analyzer/blob/main/src/data/products-compiled.json",
        "kind": "project",
        "accessedAt": "2026-10-24",
        "note": "курируемая карточка каталога"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source"
  },
  {
    "id": "boj-dynasty-cream",
    "brand": "Beauty of Joseon",
    "brandGroup": "kbeauty",
    "name": "Dynasty Cream",
    "categoryId": "cream",
    "inci": "Water, Glycerin, Panax Ginseng Root Water, Hydrogenated Polydecene, 1,2-Hexanediol, Niacinamide, Squalane, Butylene Glycol, Propanediol, Cetearyl Olivate, Sorbitan Olivate, Sodium Hyaluronate, Panthenol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Squalane",
        "declaredPct": null,
        "role": "восстановление барьера"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 7); есть липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 7.3/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/search?query=Beauty%20of%20Joseon%20Dynasty%20Cream",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "поиск INCIDecoder"
      },
      {
        "url": "https://github.com/inci-analyzer/inci-analyzer/blob/main/src/data/products-compiled.json",
        "kind": "project",
        "accessedAt": "2026-10-24"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source"
  },
  {
    "id": "beauty-of-joseon-beauty-of-joseon-revive-eye-serum",
    "brand": "Beauty of Joseon",
    "brandGroup": "kbeauty",
    "name": "Beauty of Joseon Revive Eye Serum",
    "categoryId": "eye_cream",
    "inci": "Water, Panax Ginseng Root Extract, Glycerin, Dipropylene Glycol, Caprylic/​Capric Triglyceride, 1,2-Hexanediol, Pentaerythrityl Tetraethylhexanoate, Niacinamide, Butyleneglycol Dicaprylate/​Dicaprate, Cetearyl Alcohol, Sorbitan Olivate, Cetearyl Olivate, Butylene Glycol, Hydrogenated Lecithin, Tromethamine, Carbomer, Glyceryl Stearate, Macadamia Ternifolia Seed Oil, Adenosine, Theobroma Cacao (Cocoa) Extract, Dextrin, Cholesterol, Polyglyceryl-10 Oleate, Retinal, Brassica Campestris (Rapeseed) Sterols, Phytosteryl/​Behenyl/​Octyldodecyl Lauroyl Glutamate, Silica, Sodium Hyaluronate, Tocopherol, Aluminum/​Magnesium Hydroxide Stearate, Potassium Cetyl Phosphate, Pentaerythrityl Tetra-Di-T-Butyl Hydroxyhydrocinnamate, Ceramide NP, Palmitoyl Tripeptide-5, Disodium EDTA, Ethylhexylglycerin",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Retinal",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Ceramide NP",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Palmitoyl Tripeptide-5",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит ретиноид: при беременности не рекомендуется, требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "крем для глаз",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 9); барьерные липиды; есть липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 8.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/8809738316146",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/beauty-of-joseon-revive-eye-serum",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified"
  },
  {
    "id": "la-roche-posay-cicaplast-baume-b5-spf50",
    "brand": "La Roche-Posay",
    "brandGroup": "pharmacy",
    "name": "Cicaplast Baume B5 SPF50",
    "categoryId": "spf",
    "inci": "Aqua /​Water, Homosalate, Panthenol, Ethylhexyl Salicylate, Butyl Methoxydibenzoylmethane, Octocrylene, Alcohol Denat, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Styrene/​Acrylates Copolymer, Ethylhexyl Triazone, Triethanolamine, Dimethicone, Phenylbenzimidazole Sulfonic Acid, Peg-8 Laurate, Sorbitan Oleate, Zinc Gluconate, Madecassoside, Manganese Gluconate, Isohexadecane, Sodium Acrylates Crosspolymer-2, Silica, 2-Oleamido-1,3-Octadecanediol, Perlite, Drometrizole Trisiloxane, Poloxamer 338, Disodium Edta, Copper Gluconate, Caprylyl Glycol, Polysorbate 80, Acrylamide/​Sodium Acryloyldimethyltaurate Copolymer, Acrylates/​C10-30 Alkyl Acrylate Crosspolymer, Bht, Tocopherol, Phenoxyethanol",
    "declaredClaims": [
      "восстановление",
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Madecassoside",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Homosalate",
        "declaredPct": null
      },
      {
        "name": "Octisalate",
        "declaredPct": null
      },
      {
        "name": "Avobenzone",
        "declaredPct": null
      },
      {
        "name": "Octocrylene",
        "declaredPct": null
      },
      {
        "name": "Tinosorb S",
        "declaredPct": null
      },
      {
        "name": "Uvinul T 150",
        "declaredPct": null
      },
      {
        "name": "Ensulizole",
        "declaredPct": null
      },
      {
        "name": "Mexoryl XL",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.",
    "safetyNotes": "содержит спирт; консервант феноксиэтанол; SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      8,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 4); увлажняющая/успокаивающая поддержка; 6 UV-фильтра (широкий спектр); фильтр с ограничением Annex III (подозреваемый в ЭД); целевая UV-защита; спирт в составе. Оценка 10.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "homosalate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex VI: UV-фильтр из списка разрешённых с пределом концентрации; поправка (EU) 2019/1966 понижила предел"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3337875517300",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/la-roche-posay-cicaplast-baume-b5-spf50",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; safety-refs: 2"
  },
  {
    "id": "la-roche-posay-lipikar-eczema-soothing-relief-cream",
    "brand": "La Roche-Posay",
    "brandGroup": "pharmacy",
    "name": "Lipikar Eczema Soothing Relief Cream",
    "categoryId": "cream",
    "inci": "Colloidal Oatmeal (1%), Water, Shea Butter, Glycerin, Dimethicone, Mineral Oil, Niacinamide, Cetearyl Alcohol, Rapeseed Seed Oil, Ammonium Polyacryloyldimethyl Taurate, Peg-100 Stearate, Glyceryl Stearate, Tocopherol, Sodium Benzoate, Peg-20 Methyl Glucose Sesquistearate, Dimethiconol, Mannose, Xanthan Gum, Pentaerythrityl Tetra-Di-T-Butyl Hydroxyhydrocinnamate, Capryloyl Glycine, Microcrystalline Wax, Sorbitan Tristearate, Paraffin, Disodium Edta, Vitreoscilla Ferment, Citric Acid",
    "declaredClaims": [
      "восстановление"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      },
      {
        "inci": "Colloidal Oatmeal",
        "declaredPct": 1,
        "role": "раскрытая брендом доля в составе",
        "declaredInInci": true,
        "sourceUrl": "https://world.openbeautyfacts.org/product/3337875588621"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 7); концентрация актива раскрыта брендом; богатая липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 8.5/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3337875588621",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/la-roche-posay-eczema-soothing-relief-cream-1",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified"
  },
  {
    "id": "la-roche-posay-toleriane-double-repair-face-moisturizer-uv-spf-",
    "brand": "La Roche-Posay",
    "brandGroup": "pharmacy",
    "name": "Toleriane Double Repair Face Moisturizer UV SPF 30",
    "categoryId": "spf",
    "inci": "Avobenzone (3%), Homosalate (5%), Octisalate (5%), Octocrylene (7%), Water (La Roche-Posay Prebiotic Thermal Water), Glycerin, Silica, Dimethicone, Niacinamide, PEG-100 Stearate, Glyceryl Stearate, Stearic Acid, Stearyl Alcohol, Allantoin, Ceramide NP, Dimethicone/​Vinyl Dimethicone Crosspolymer, Sodium Hydroxide, Myristic Acid, Myristyl Alcohol, Palmitic Acid, Ammonium Polyacryloyldimethyl Taurate, Disodium EDTA, Capryloyl Glycine, Caprylyl Glycol, Citric Acid, Xanthan Gum, T-Butyl Alcohol, Cetyl Alcohol, Tocopherol",
    "declaredClaims": [
      "увлажнение",
      "восстановление",
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Ceramide NP",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Avobenzone",
        "declaredPct": 3,
        "sourceUrl": "https://world.openbeautyfacts.org/product/3337875545846"
      },
      {
        "name": "Homosalate",
        "declaredPct": 5,
        "sourceUrl": "https://world.openbeautyfacts.org/product/3337875545846"
      },
      {
        "name": "Octisalate",
        "declaredPct": 5,
        "sourceUrl": "https://world.openbeautyfacts.org/product/3337875545846"
      },
      {
        "name": "Octocrylene",
        "declaredPct": 7,
        "sourceUrl": "https://world.openbeautyfacts.org/product/3337875545846"
      }
    ],
    "pregnancyFacts": "Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.",
    "safetyNotes": "SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      8,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 9); барьерные липиды; увлажняющая/успокаивающая поддержка; 4 UV-фильтра (широкий спектр); фильтр с ограничением Annex III (подозреваемый в ЭД); целевая UV-защита; без спирта/отдушки/сильных аллергенов. Оценка 10.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "homosalate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex VI: UV-фильтр из списка разрешённых с пределом концентрации; поправка (EU) 2019/1966 понижила предел"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3337875545846",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/la-roche-posay-toleriane-double-repair-facial-moisturizer-uv-spf-30",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 1"
  },
  {
    "id": "vichy-dercos-antidandruff-shampoo",
    "brand": "Vichy",
    "brandGroup": "pharmacy",
    "name": "Dercos Anti-Dandruff Shampoo",
    "categoryId": "shampoo",
    "inci": "Aqua / Water, Sodium Laureth Sulfate, Glycol Distearate, Coco-Betaine, Glycerin, Dimethicone, Carbomer, CI 19140 / Yellow 5, Citric Acid, Menthol, 2-Oleamido-1,3-Octadecanediol, PPG-5-Ceteth-20, Salicylic Acid, Selenium Sulfide, Sodium Benzoate, Sodium Chloride, Sodium Hydroxide, Tocopheryl Acetate, Parfum / Fragrance",
    "declaredClaims": [
      "очищение волос"
    ],
    "keyActives": [
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      },
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "содержит отдушку; сульфат SLES",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "шампунь",
    "scoreCorridor": [
      2,
      5
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 14); увлажняющая/успокаивающая поддержка; сульфат SLES; отдушка; кислота без раскрытой концентрации/pH. Оценка 3.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/8690595028064",
        "kind": "database",
        "accessedAt": "2026-10-24"
      },
      {
        "url": "https://incidecoder.com/products/vichy-dercos-technique-care",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "INCIDecoder; состав совпадает на 100%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; safety-refs: 1"
  },
  {
    "id": "vichy-puret-thermale-mineral-micellar-water-for-sensit",
    "brand": "Vichy",
    "brandGroup": "pharmacy",
    "name": "Pureté Thermale Mineral Micellar Water for Sensitive Skin",
    "categoryId": "cleanser",
    "inci": "Aqua, Hexylene Glycol, Glycerin, Sodium Cocoamphoacetate, Sodium Chloride, Poloxamer 184, Disodium EDTA, Panthenol, Myrtrimonium Bromide, Parfum",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "очищение",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; мягкая моющая система; отдушка. Оценка 6.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3337875674942",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/vichy-mineral-micellar-water-for-sensitive-skin",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; thin-class: мицеллярная вода с солью и полимерами: очищающая ось против «увлажнения» на смываемой форме"
  },
  {
    "id": "bioderma-photoderm-spray-spf50",
    "brand": "Bioderma",
    "brandGroup": "pharmacy",
    "name": "Photoderm Spray SPF50+",
    "categoryId": "spf",
    "inci": "Aqua/​Water/​Eau, Dicaprylyl Carbonate, Methylene Bis-Benzotriazolyl Tetramethylbutylphenol [Nano], Diisopropyl Sebacate, Butyl Methoxydibenzoylmethane, Ethylhexyl Triazone, Glycerin, Decyl Glucoside, Methylpropanediol, C20-22 Alkyl Phosphate, Ethylhexyl Methoxycrylene, C20-22 Alcohols, Pentylene Glycol, Microcrystalline Cellulose, Disodium EDTA, 1,2-Hexanediol, Caprylyl Glycol, Mannitol, Xylitol, Propylene Glycol, Cellulose Gum, Citric Acid, Sodium Hydroxide, Rhamnose, Xanthan Gum, Ectoin, Tocopherol, Fructooligosaccharides, Caprylic/​Capric Triglyceride, Laminaria Ochroleuca Extract",
    "declaredClaims": [
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Tinosorb M",
        "declaredPct": null
      },
      {
        "name": "Avobenzone",
        "declaredPct": null
      },
      {
        "name": "Uvinul T 150",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; 2 UV-фильтра; nano-форма минерального фильтра — ограничение формы, а не состав; целевая UV-защита; без спирта/отдушки/сильных аллергенов. Оценка 8.5/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/bioderma-photoderm-spray-spf50",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 90%, overlap 77.1%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/3701129800218",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 90%, overlap 77.1%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; thin-class: наноматериал в UV-фильтре: MBBT в форме [Nano] — ограничение формы, а не «запрещённое вещество»"
  },
  {
    "id": "bioderma-photoderm-invisible-spray-spf30",
    "brand": "Bioderma",
    "brandGroup": "pharmacy",
    "name": "Photoderm Invisible Spray SPF30",
    "categoryId": "spf",
    "inci": "Aqua/​Water/​Eau, Dibutyl Adipate, Dicaprylyl Carbonate, Propanediol, Butyl Methoxydibenzoylmethane, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Diethylhexyl Butamido Triazone, Polyglyceryl-6 Stearate, Ethylhexyl Triazone, Glycerin, Brassica Campestris/​Aleurites Fordi Oil Copolymer, Microcrystalline Cellulose, 1,2-Hexanediol, C20-22 Alkyl Phosphate, C20-22 Alcohols, Caprylyl Glycol, Polyglyceryl-6 Behenate, Sodium Citrate, Cellulose Gum, Ectoin, Mannitol, Xylitol, O-Cymen-5-Ol, Sodium Hydroxide, Rhamnose, Xanthan Gum, Citric Acid, Tocopherol, Fructooligosaccharides, Caprylic/​Capric Triglyceride, Laminaria Ochroleuca Extract, Fragrance (Parfum)",
    "declaredClaims": [
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Avobenzone",
        "declaredPct": null
      },
      {
        "name": "Tinosorb S",
        "declaredPct": null
      },
      {
        "name": "Iscotrizinol",
        "declaredPct": null
      },
      {
        "name": "Uvinul T 150",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку; SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; 3 UV-фильтра; целевая UV-защита; отдушка. Оценка 9.3/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/bioderma-photoderm-invisible-spray-spf30",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 100%, overlap 100%"
      },
      {
        "url": "https://www.soin-et-nature.com/en/15141-bioderma-photoderm-spf30-high-protection-spray.html",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 100%, overlap 100%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; thin-class: органические фильтры без nano-формы: тот же класс санскрина обязан получить сопоставимый разбор"
  },
  {
    "id": "bioderma-bioderma-atoderm-intensive-balm",
    "brand": "Bioderma",
    "brandGroup": "pharmacy",
    "name": "Bioderma Atoderm Intensive Balm",
    "categoryId": "cream",
    "inci": "Aqua/​Water/​Eau, Glycerin, Paraffinum Liquidum/​Mineral Oil/​Huile Minerale, Helianthus Annuus (Sunflower) Seed Oil, Behenyl Alcohol, Sucrose Stearate, Canola/​Canola Oil/​Huile De Colza, Hydroxyethyl Acrylate/​Sodium Acryloyldimethyl Taurate Copolymer, Pentylene Glycol, Beta-Sitosterol, Xylitol, Zinc Gluconate, Acrylates/​C10-30 Alkyl Acrylate Crosspolymer, Palmitamide Mea, 1,2-Hexanediol, Caprylyl Glycol, Sodium Citrate, Mannitol, Rhamnose, Sodium Lauroyl Lactylate, Sodium Hydroxide, Polysorbate 60, Sorbitan Isostearate, Tocopherol, Phytosphingosine, Ceramide NP, Ethylhexylglycerin, Ceramide AP, Cholesterol, Carbomer, Xanthan Gum, Fructooligosaccharides, Caprylic/​Capric Triglyceride, Laminaria Ochroleuca Extract, Citric Acid, Ceramide EOP",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Ceramide NP",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): полный церамидный комплекс; богатая липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 8.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3701129802052",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/bioderma-atoderm-intensive-baume",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; thin-class: плотный бальзам с минеральными фильтрами-красителями: CI-имена не должны становиться «запрещённым веществом»"
  },
  {
    "id": "avene-intense-protect-spf50",
    "brand": "Avène",
    "brandGroup": "pharmacy",
    "name": "Intense Protect 50+",
    "categoryId": "spf",
    "inci": "AVENE THERMAL SPRING WATER (AVENE AQUA), C12-15 ALKYL BENZOATE, CAPRYLIC/CAPRIC TRIGLYCERIDE, DICAPRYLYL CARBONATE, DIETHYLAMINO HYDROXYBENZOYL HEXYL BENZOATE, GLYCERIN, ETHYLHEXYL TRIAZONE, PHENYLENE BIS-DIPHENYLTRIAZINE, WATER (AQUA), BIS-ETHYLHEXYLOXYPHENOL METHOXYPHENYL TRIAZINE, POTASSIUM CETYL PHOSPHATE, STEARYL ALCOHOL, VP/EICOSENE COPOLYMER, BENZOIC ACID, CAPRYLYL GLYCOL, GLYCERYL BEHENATE, GLYCERYL DIBEHENATE, GLYCERYL STEARATE, PEG-100 STEARATE, POLYACRYLATE-13, POLYISOBUTENE, POLYSORBATE 20, PPG-1-PEG-9 LAURYL GLYCOL ETHER, RED 33 (CI 17200), SORBITAN ISOSTEARATE, TOCOPHEROL, TOCOPHERYL GLUCOSIDE, TRIBEHENIN, XANTHAN GUM",
    "declaredClaims": [
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "TOCOPHEROL",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Uvinul A Plus",
        "declaredPct": null
      },
      {
        "name": "Uvinul T 150",
        "declaredPct": null
      },
      {
        "name": "Tinosorb S",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "SPF подтверждается тестами готового продукта, не составом",
    "expectedAxes": [
      "sun_protection"
    ],
    "expectedArchetype": "санскрин",
    "scoreCorridor": [
      8,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; 3 UV-фильтра; целевая UV-защита; без спирта/отдушки/сильных аллергенов. Оценка 10.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3282770141214",
        "kind": "database",
        "accessedAt": "2026-10-24"
      },
      {
        "url": "https://incidecoder.com/products/avene-intense-protect-spf50",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder; совпадение состава 84%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; inci-repair: склеенные пары ингредиентов без запятых (CAPRYLYL GLYCOL GLYCERYL BEHENATE и др.)"
  },
  {
    "id": "avene-cicalfate-cream",
    "brand": "Avène",
    "brandGroup": "pharmacy",
    "name": "Cicalfate Repairing Protective Cream",
    "categoryId": "cream",
    "inci": "AVENE THERMAL SPRING WATER (AVENE AQUA), CAPRYLIC/CAPRIC TRIGLYCERIDE, MINERAL OIL (PARAFFINUM LIQUIDUM), GLYCERIN, HYDROGENATED VEGETABLE OIL, ZINC OXIDE, PROPYLENE GLYCOL, POLYGLYCERYL-2 SESQUIISOSTEARATE, PEG-22/DODECYL GLYCOL COPOLYMER, ALUMINUM STEARATE, AQUAPHILUS DOLOMIAE FERMENT FILTRATE, ARGININE, BEESWAX (CERA ALBA), COPPER SULFATE, MAGNESIUM STEARATE, MAGNESIUM SULFATE, MICROCRYSTALLINE WAX (CERA MICROCRISTALLINA), TROMETHAMINE, ZINC SULFATE",
    "declaredClaims": [
      "восстановление"
    ],
    "keyActives": [],
    "ph": null,
    "uvFilters": [
      {
        "name": "Zinc Oxide",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 6.3/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3282770204681",
        "kind": "database",
        "accessedAt": "2026-10-24"
      },
      {
        "url": "https://incidecoder.com/products/avene-cicalfate-restorative-protective-cream",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder; совпадение состава 74%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; inci-repair: OCR-переносы (CAPRY-LIC, GLY-CERIN) и обрыв хвоста «R FR [c»"
  },
  {
    "id": "uriage-xemose-cream",
    "brand": "Uriage",
    "brandGroup": "pharmacy",
    "name": "Xémose Anti-Itch Soothing Cream",
    "categoryId": "cream",
    "inci": "AQUA (WATER, EAU), C13-15 ALKANE, HYDROGENATED POLYDECENE, BUTYROSPERMUM PARKII (SHEA BUTTER), CETEARYL ETHYLHEXANOATE, ISONONYL ISONONANOATE, BEHENETH-25, BUTYLENE GLYCOL, GLYCERIN, 1,2-HEXANEDIOL, SHOREA STENOPTERA SEED BUTTER, BRASSICA CAMPESTRIS (RAPESEED) STEROLS, CHLORPHENESIN, XANTHAN GUM, ACRYLATES/C10-30 ALKYL ACRYLATE CROSSPOLYMER, SODIUM POLYACRYLATE, O-CYMEN-5-OL, TOCOPHERYL ACETATE, RASPBERRY SEED OIL/PALM OIL AMINOPROPANEDIOL ESTERS, SODIUM HYDROXIDE, ASIATICOSIDE, PHYTOSPHINGOSINE, BORAGE SEED OIL AMINOPROPANEDIOL AMIDES, CITRIC ACID",
    "declaredClaims": [
      "восстановление"
    ],
    "keyActives": [
      {
        "inci": "ASIATICOSIDE",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "TOCOPHERYL ACETATE",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): барьерные липиды; богатая липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 7.3/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3661434006968",
        "kind": "database",
        "accessedAt": "2026-10-24"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source"
  },
  {
    "id": "natura-siberica-oblepikha-shampoo",
    "brand": "Natura Siberica",
    "brandGroup": "ru",
    "name": "Natura Siberica Oblepikha Shampoo",
    "categoryId": "shampoo",
    "inci": "Aqua, Sodium Coco-Sulfate, Lauryl Glucoside, Cocamidopropyl Betaine, Sodium Chloride, Panthenol, Glyceryl Oleate, Hippophae Rhamnoidesamidopropyl Betaine, Pineamidopropyl Betaine, Hippophae Rhamnoides Fruit Oil, Linum Usitatissimum Seed Oil, Argania Spinosa Kernel Oil, Panax Ginseng Root Extract, Larix Sibirica Needle Extract, Polyquaternium-44, Guar Hydroxypropyltrimonium Chloride, Hydrolyzed Wheat Protein, Achillea Asiatica Extract, Pinus Sylvestris Bark Extract, Styrene/Acrylates Copolymer, Coco-Glucoside, Biotin, Folic Acid, Cyanocobalamin, Niacinamide, Pantothenic Acid, Pyridoxine, Riboflavin, Thiamine, Yeast Polypeptides, Glycerin, Sodium PCA, Sodium Lactate, Arginine, Aspartic Acid, PCA, Alanine, Serine, Valine, Proline, Threonine, Isoleucine, Histidine, Phenylalanine, Citric Acid, Benzyl Alcohol, Dehydroacetic Acid, Sodium Benzoate, Potassium Sorbate, Parfum, CI 15985, CI 19140, Limonene",
    "declaredClaims": [
      "очищение волос"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Yeast Polypeptides",
        "declaredPct": null,
        "role": "анти-эйдж"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "шампунь",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 25); богатая липидная фаза; увлажняющая/успокаивающая поддержка; богатая гумектантная база; мягкая моющая система; гидролизованные протеины; отдушка. Оценка 8.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/natura-siberica-oblepikha-shampoo",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: one-source; inci-repair: OCR-опечатки (Biottin, Achilles Asiatics) и органические маркеры (*); safety-refs: 2"
  },
  {
    "id": "art-fact-niacinamide-5-zinc-pca",
    "brand": "Art&Fact",
    "brandGroup": "ru",
    "name": "Сыворотка для лица Niacinamide 10% + Zinc 1%",
    "categoryId": "serum",
    "inci": "Aqua/​Water, Niacinamide, Butylene Glycol, Zinc Pca, Propylene Glycol, Ethylhexylglycerin, Phenoxyethanol, Dimethyl Isosorbide, Xanthan Gum, Ceteareth-23, Dipropylene Glycol, Centaurea Cyanus Flower Extract, Vaccinium Vitis-Idaea Fruit Extract",
    "declaredClaims": [
      "осветление"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": 10,
        "role": "осветление, контроль себума",
        "sourceUrl": "https://art-fact-products.com/product/niacinamide-10zinc-1/"
      },
      {
        "inci": "Zinc Pca",
        "declaredPct": 1,
        "role": "контроль себума",
        "sourceUrl": "https://art-fact-products.com/product/niacinamide-10zinc-1/",
        "declaredInInci": false
      },
      {
        "inci": "Centaurea Cyanus Flower Extract",
        "declaredPct": null,
        "role": "увлажнение, кератолитик"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "hydration",
      "brightening"
    ],
    "expectedArchetype": "сыворотка",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 2); концентрация актива раскрыта брендом; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 9.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sourceDisagreement": {
      "missing": [
        "glycerin",
        "panthenol",
        "sodium hyaluronate",
        "allantoin"
      ],
      "extra": [
        "butylene glycol",
        "propylene glycol",
        "dimethyl isosorbide",
        "xanthan gum",
        "ceteareth 23",
        "dipropylene glycol",
        "centaurea cyanus flower extract",
        "vaccinium vitis idaea fruit extract"
      ],
      "decision": "database-wins",
      "agreementPct": 96
    },
    "sources": [
      {
        "url": "https://art-fact-products.com/product/niacinamide-10zinc-1/",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: art-fact-products.com"
      },
      {
        "url": "https://incidecoder.com/products/art-fact-niacinamide-10-zinc-1",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: INCIDecoder"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 96%); safety-refs: 1"
  },
  {
    "id": "art-fact-peptide-cream",
    "brand": "Art&Fact",
    "brandGroup": "ru",
    "name": "Art&Fact Peptide Cream",
    "categoryId": "cream",
    "inci": "Aqua, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Niacinamide, Sodium Hyaluronate, Ceramide NP, Panthenol, Tocopherol, Phenoxyethanol, Ethylhexylglycerin",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Ceramide NP",
        "declaredPct": null,
        "role": "восстановление барьера"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Palmitoyl Tripeptide-1",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 5); барьерные липиды; есть липидная фаза; увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 8.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: not-found; unverified: нет внешнего источника (D-25); safety-refs: 1"
  },
  {
    "id": "mixit-hydrating-sheet-mask",
    "brand": "Mixit",
    "brandGroup": "ru",
    "name": "Mixit Hydrating Sheet Mask",
    "categoryId": "mask",
    "inci": "Aqua, Glycerin, Sodium Hyaluronate, Butylene Glycol, Panthenol, Allantoin, Niacinamide, Aloe Barbadensis Leaf Extract, Betaine, Hydroxyethylcellulose, Phenoxyethanol, Ethylhexylglycerin",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "маска",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 7); увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: not-found; unverified: нет внешнего источника (D-25); safety-refs: 1"
  },
  {
    "id": "mixit-eye-care-peptide-cream",
    "brand": "Mixit",
    "brandGroup": "ru",
    "name": "Mixit Eye Care Peptide Cream",
    "categoryId": "eye_cream",
    "inci": "Aqua, Glycerin, Caprylic/Capric Triglyceride, Cetearyl Alcohol, Caffeine, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Niacinamide, Sodium Hyaluronate, Panthenol, Tocopherol, Phenoxyethanol, Ethylhexylglycerin",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Palmitoyl Tripeptide-1",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Caffeine",
        "declaredPct": null,
        "role": "антиоксидант, микроциркуляция"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "крем для глаз",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 5); есть липидная фаза; увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 7.8/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: not-found; unverified: нет внешнего источника (D-25); safety-refs: 1"
  },
  {
    "id": "mixit-hyaluronic-acid-serum",
    "brand": "Mixit",
    "brandGroup": "ru",
    "name": "Mixit Hyaluronic Acid Serum",
    "categoryId": "serum",
    "inci": "Aqua, Sodium Hyaluronate, Glycerin, Panthenol, Allantoin, Sodium PCA, Betaine, Hydrolyzed Hyaluronic Acid, Phenoxyethanol, Ethylhexylglycerin",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "hydration",
      "soothing"
    ],
    "expectedArchetype": "сыворотка",
    "scoreCorridor": [
      5,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 6.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: not-found; unverified: нет внешнего источника (D-25); safety-refs: 1"
  },
  {
    "id": "vitex-scalp-scrub",
    "brand": "Vitex",
    "brandGroup": "ru",
    "name": "Скраб-актив для кожи головы обновляющий",
    "categoryId": "scalp_scrub",
    "inci": "Water, PEG-40 Hydrogenated Castor Oil, Prunus Armeniaca Seed Powder, Cocamidopropyl Betaine, Carbomer, PEG-7 Glyceryl Cocoate, Panthenol, Cocamidopropylamine Oxide, Sargassum Pallidum Extract, Laminaria Japonica Extract, Fucus Vesiculosus Extract, Laminaria Digitata Extract, Maris Sal, Fragrance, Sodium Hydroxide, Allantoin, Hydrolyzed Collagen, 2-Bromo-2-Nitropropane-1,3-Diol, Hexyl Cinnamal",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "скраб для кожи головы",
    "scoreCorridor": [
      5,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; мягкая моющая система; гидролизованные протеины; отдушка. Оценка 6.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      }
    ],
    "sources": [
      {
        "url": "https://belita.by/katalog/spetsialnye-sredstva/skrab-aktiv-dlya-kozhi-golovy-obnovlyayushchiy-ochishchenie-i-mikrotsirkulyatsiya.html",
        "kind": "brand",
        "accessedAt": "2026-10-24"
      },
      {
        "url": "https://belita-shop.by/katalog/?barcode=4810151023294",
        "kind": "retailer",
        "accessedAt": "2026-10-24"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 1"
  },
  {
    "id": "vitex-high-style-mousse",
    "brand": "Vitex",
    "brandGroup": "ru",
    "name": "Мусс-гель для укладки волос High Style",
    "categoryId": "styling",
    "inci": "Aqua, Alcohol, VP/VA Copolymer, Phenoxyethanol, Ethylhexylglycerin, Ceteareth-6, Stearyl Alcohol, Triethanolamine, Carbomer, Ceteareth-25, Methylparaben, Ethylparaben, Propylparaben, Dimethicone, Parfum, Simmondsia Chinensis Seed Oil, Dipropylene Glycol, Propylene Glycol, Trideceth-9, PEG-5 Ethylhexanoate, Ceramide 3, Linalool, Hexyl Cinnamal, Limonene, Benzyl Alcohol, Alpha-Isomethyl Ionone, Citronellol, Geraniol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Ceramide 3",
        "declaredPct": null,
        "role": "восстановление барьера"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "hold"
    ],
    "expectedArchetype": "стайлинг",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): барьерные липиды; есть липидная фаза; увлажняющая/успокаивающая поддержка; отдушка; несколько ароматических аллергенов. Оценка 5.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "methylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: предел 0,4% для отдельного парагидробензоата (в кислой форме), 0,8% для смеси"
      },
      {
        "name": "ethylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: Limits for parabens"
      },
      {
        "name": "propylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 358/2014 вынес пропил- и бутилпарабены в отдельные записи Annex V (13a/13b) с запретом в leave-on"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "alpha isomethyl ionone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "geraniol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://belita.by/katalog/mussy/1293.html",
        "kind": "brand",
        "accessedAt": "2026-10-24"
      },
      {
        "url": "https://belita-shop.by/katalog/?barcode=4810151001230",
        "kind": "retailer",
        "accessedAt": "2026-10-24"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: verified; safety-refs: 11"
  },
  {
    "id": "vitex-men-styling-gel",
    "brand": "Vitex",
    "brandGroup": "ru",
    "name": "Гель для укладки волос Super Strong Wet Effect",
    "categoryId": "styling",
    "inci": "Water, Alcohol Denat., Glycerin, VP/VA Copolymer, Isopropyl Alcohol, PEG-40 Hydrogenated Castor Oil, PVP, Phenoxyethanol, Ethylhexylglycerin, Carbomer, Triethanolamine, Methylparaben, Ethylparaben, Propylparaben, Fragrance, Aloe Barbadensis Leaf Juice, Panthenol, Disodium EDTA, Humulus Lupulus Extract, CI 42090, Alpha-Isomethyl Ionone, Limonene, Linalool",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит спирт; содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "hold"
    ],
    "expectedArchetype": "стайлинг",
    "scoreCorridor": [
      1,
      4
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; спирт в начале списка; отдушка; несколько ароматических аллергенов. Оценка 2.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "methylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: предел 0,4% для отдельного парагидробензоата (в кислой форме), 0,8% для смеси"
      },
      {
        "name": "ethylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: Limits for parabens"
      },
      {
        "name": "propylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 358/2014 вынес пропил- и бутилпарабены в отдельные записи Annex V (13a/13b) с запретом в leave-on"
      },
      {
        "name": "alpha isomethyl ionone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://beloris.ru/item/gel-dlya-ukladki-volos-s-mokrim-effektom",
        "kind": "retailer",
        "accessedAt": "2026-10-24"
      },
      {
        "url": "https://vitex.by/",
        "kind": "brand",
        "accessedAt": "2026-10-24",
        "note": "официальный каталог бренда"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; safety-refs: 7"
  },
  {
    "id": "the-ordinary-glycolic-acid-7-toning-solution",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "Glycolic Acid 7% Toning Solution",
    "categoryId": "toner",
    "inci": "Aqua (Water), Glycolic Acid, Rosa Damascena Flower, Centaurea Cyanus Flower Water, Aloe Barbadensis Leaf Water, Propanediol, Glycerin, Triethanolamine, Aminomethyl Propanol, Panax Ginseng Root Extract, Tasmannia Lanceolata Fruit/​Leaf Extract, Aspartic Acid, Alanine, Glycine, Serine, Valine, Isoleucine, Proline, Threonine, Histidine, Phenylalanine, Glutamic Acid, Arginine, Pca, Sodium PCA, Sodium Lactate, Fructose, Glucose, Sucrose, Urea, Hexyl Nicotinate, Dextrin, Citric Acid, Polysorbate 20, Gellan Gum, Trisodium Ethylenediamine Disuccinate, Sodium Chloride, Hexylene Glycol, Potassium Sorbate, Sodium Benzoate, 1,2-Hexanediol, Caprylyl Glycol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Glycolic Acid",
        "declaredPct": 7,
        "role": "AHA-отшелушивание",
        "sourceUrl": "https://incidecoder.com/products/the-ordinary-glycolic-acid-7-toning-solution-6"
      },
      {
        "inci": "Centaurea Cyanus Flower Water",
        "declaredPct": null,
        "role": "увлажнение, кератолитик"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "exfoliation"
    ],
    "expectedArchetype": "тонер",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 2); концентрация актива раскрыта брендом; увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 9.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-ordinary-glycolic-acid-7-toning-solution-6",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 97.6%, overlap 95.3%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/0769915190977",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 97.6%, overlap 95.3%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; thin-class: кислота 7% в тонере: pH-зона гликолевой кислоты против раскрытой дозы и против статуса leave-on"
  },
  {
    "id": "some-by-mi-aha-bha-pha-30-days-miracle-toner",
    "brand": "Some By Mi",
    "brandGroup": "gap",
    "name": "Some By Mi AHA-BHA-PHA 30 Days Miracle Toner",
    "categoryId": "toner",
    "inci": "Water, Butylene Glycol, Dipropylene Glycol, Glycerin, Niacinamide, Melaleuca Alternifolia (Tea Tree) Leaf Water, Polyglyceryl-4 Caprate, Carica Papaya (Papaya) Fruit Extract, Lens Esculenta (Lentil) Seed Extract, Hamamelis Virginiana (Witch Hazel) Extract, Nelumbo Nucifera Flower Extract, Swiftlet Nest Extract, Sodium Hyaluronate, Fructan, Allantoin, Adenosine, Hydroxyethyl Urea, Xylitol, Salicylic Acid, Lactobionic Acid, Citric Acid, Sodium Citrate, 1,2-Hexanediol, Benzyl Glycol, Ethylhexylglycerin, Raspberry Ketone, Mentha Piperita (Peppermint) Oil",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Hydroxyethyl Urea",
        "declaredPct": null,
        "role": "увлажнение, кератолитик"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "brightening"
    ],
    "expectedArchetype": "тонер",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 5); увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/some-by-mi-aha-bha-pha-30-days-miracle-toner",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://sokoglam.com/products/some-by-mi-aha-bha-pha-30days-miracle-toner",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "ручная проверка; состав совпадает на 96%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; safety-refs: 1"
  },
  {
    "id": "l-or-al-paris-loreal-revitalift-filler-eye-cream-30ml",
    "brand": "L'Oréal Paris",
    "brandGroup": "mass",
    "name": "L'Oreal Revitalift Filler Eye Cream 30ml",
    "categoryId": "eye_cream",
    "inci": "AQUA / WATER, GLYCERIN, DIMETHICONE, SACCHAROMYCES/ XYLINUM/BLACK TEA FERMENT, PROPANEDIOL, DIISOPROPYL SEBACATE, PENTYLENE GLYCOL, BETAINE, DI-C12-13 ALKYL MALATE, BUTYROSPERMUM PARKII BUTTER / SHEA BUTTER, POLYGLYCERYL-6 DISTEARATE, HYDROXYPROPYL TETRAHYDROPYRANTRIOL, CETYL ALCOHOL, MYRISTYL MYRISTATE, PENTAERYTHRITYL TETRAETHYLHEXANOATE, CAFFEINE, DIPEPTIDE DIAMINOBUTYROYL BENZYLAMIDE DIACETATE, DISODIUM EDTA, SECALE CEREALE SEED EXTRACT / RYE SEED EXTRACT, SODIUM HYALURONATE, ASCORBYLGLUCOSIDE, TOCOPHERYL ACETATE, STEARALKONIUM HECTORITE, AMMONIUM ACRYLOYLDIMETHYLTAURATE/STEARETH-25 METHACRYLATE CROSSPOLYMER, BEHENYL ALCOHOL, BIOTIN, CAPRYLYLGLYCOL, CITRIC ACID, DISODIUM STEAROYL GLUTAMATE, HYDROXYETHYLCELLULOSE, JOJOBA ESTERS, POLYGLYCERYL-3 BEESWAX, PROPYLENE GLYCOL, SODIUM CITRATE, XANTHAN GUM, DIMETHICONE/VINYL DIMETHICONE CROSSPOLYMER, DIMETHICONOL, CHLORPHENESIN, PHENOXYETHANOL, POTASSIUM SORBATE",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "ASCORBYLGLUCOSIDE",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      },
      {
        "inci": "SODIUM HYALURONATE",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "DIPEPTIDE DIAMINOBUTYROYL BENZYLAMIDE DIACETATE",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "CAFFEINE",
        "declaredPct": null,
        "role": "антиоксидант, микроциркуляция"
      },
      {
        "inci": "TOCOPHERYL ACETATE",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "крем для глаз",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 16); есть липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 6.8/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3600524017729",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/loreal-paris-revitalift-filler-hyaluronic-acid-eye-cream-for-face",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "INCIDecoder; состав совпадает на 95%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; safety-refs: 1"
  },
  {
    "id": "the-ordinary-aha-30-bha-2-peeling-solution",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "The Ordinary AHA 30% + BHA 2% Peeling Solution",
    "categoryId": "exfoliant",
    "inci": "Glycolic Acid, Aqua (Water), Aloe Barbadensis Leaf Water, Sodium Hydroxide, Daucus Carota Sativa Extract, Propanediol, Cocamidopropyl Dimethylamine, Salicylic Acid, Lactic Acid, Tartaric Acid, Citric Acid, Panthenol, Sodium Hyaluronate Crosspolymer, Tasmannia Lanceolata Fruit/​Leaf Extract, Glycerin, Pentylene Glycol, Xanthan Gum, Polysorbate 20, Trisodium Ethylenediamine Disuccinate, Potassium Sorbate, Sodium Benzoate, Ethylhexylglycerin, 1,2-Hexanediol, Caprylyl Glycol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Salicylic Acid",
        "declaredPct": 2,
        "role": "BHA-отшелушивание",
        "sourceUrl": "https://theordinary.com/en-us/aha-30-bha-2-peeling-solution-exfoliator-100400.html",
        "declaredInInci": false
      },
      {
        "inci": "Glycolic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Lactic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Sodium Hyaluronate Crosspolymer",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": "pH 3.50–3.70",
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "exfoliation"
    ],
    "expectedArchetype": "эксфолиант",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 1); увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 8.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-ordinary-aha-30-bha-2-peeling-solution-7",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://theordinary.com/en-us/aha-30-bha-2-peeling-solution-exfoliator-100400.html",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "ручная проверка; состав совпадает на 100%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; ph-source: «pH 3.50–3.70» опубликовано на theordinary.com (https://theordinary.com/en-us/aha-30-bha-2-peeling-solution-exfoliator-100400.html); dose-class: класс «AHA 30» в названии не привязан: в составе несколько активов этого класса (Glycolic Acid, Lactic Acid); safety-refs: 1"
  },
  {
    "id": "l-or-al-paris-lor-al-paris-revitalift-5-saf-glikolik-asit-peel",
    "brand": "L'Oréal Paris",
    "brandGroup": "mass",
    "name": "L'Oréal Paris Revitalift %5 Saf Glikolik Asit Peeling Etkili Tonik",
    "categoryId": "exfoliant",
    "inci": "Aqua / Water, Glycolic Acid, Hydroxyethylpiperazine Ethane Sulfonic Acid, Glycerin, Sodium Hydroxide, Citric Acid, Pentylene Glycol, Aloe Barbadensis Leaf Juice, Citrullus Lanatus Fruit Extract / Watermelon Fruit Extract, Ascorbyl Glucoside, Panthenol, PEG-40 Hydrogenated Castor Oil, PPG-26-Buteth-26, Tocopherol, Bis-PEG-18 Methyl Ether Dimethyl Silane, Linalool, CI 14700 / Red 4, CI 19140 / Yellow 5, Potassium Sorbate, Salicylic Acid, Sodium Benzoate, Parfum / Fragrance",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      },
      {
        "inci": "Glycolic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Ascorbyl Glucoside",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "exfoliation"
    ],
    "expectedArchetype": "эксфолиант",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 2); увлажняющая/успокаивающая поддержка; отдушка. Оценка 7.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3600524103934",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/loreal-revitalift-5-pure-glycolic-acid-peeling-toner",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "INCIDecoder; состав совпадает на 91%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; safety-refs: 2"
  },
  {
    "id": "the-ordinary-squalane",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "100% Plant-Derived Squalane",
    "categoryId": "face_oil",
    "inci": "Squalane",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Squalane",
        "declaredPct": 100,
        "role": "восстановление барьера",
        "declaredInInci": false,
        "sourceUrl": "https://incidecoder.com/search?query=The%20Ordinary%20Squalane"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "масло для лица",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; без спирта/отдушки/сильных аллергенов. Оценка 5.8/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/search?query=The%20Ordinary%20Squalane",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "поиск INCIDecoder"
      },
      {
        "url": "https://github.com/inci-analyzer/inci-analyzer/blob/main/src/data/products-compiled.json",
        "kind": "project",
        "accessedAt": "2026-10-24"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; dose-class: «100% Squalane» в названии при однокомпонентном списке"
  },
  {
    "id": "garnier-garnier-bio-facial-oil-lavanding-30ml",
    "brand": "Garnier",
    "brandGroup": "mass",
    "name": "Garnier Bio Facial Oil Lavanding 30ml",
    "categoryId": "face_oil",
    "inci": "CAPRYLIC/CAPRIC TRIGLYCERIDE, OLEA EUROPAEA FRUIT OIL / OLIVE FRUIT OIL, SIMMONDSIA CHINENSIS SEED OIL / JOJOBA SEED OIL, ARGANIA SPINOSA KERNEL OIL, LAVANDULA HYBRIDA OIL, CAMELINA SATIVA SEED OIL, HELIANTHUS ANNUUS SEED OIL / SUNFLOWER SEED OIL, CITRIC ACID, TOCOPHEROL, LINALOOL, GERANIOL, LIMONENE, CITRONELLOL, PARFUM / FRAGRANCE",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "TOCOPHEROL",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "antioxidant"
    ],
    "expectedArchetype": "масло для лица",
    "scoreCorridor": [
      2,
      6
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): богатая липидная фаза; отдушка; несколько ароматических аллергенов. Оценка 4.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "geraniol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/3600542196895",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: one-source; inci-repair: лишний префикс «16:» и потерянные пробелы в латинских названиях масел; safety-refs: 4"
  },
  {
    "id": "benton-snail-bee-high-content-essence",
    "brand": "Benton",
    "brandGroup": "gap",
    "name": "Snail Bee High Content Essence",
    "categoryId": "essence",
    "inci": "Snail Secretion Filtrate, Aqua (Water), Butylene Glycol, Glycerin, Niacinamide, 1,2- Hexanediol, Pentylene Glycol, Acrylates/​C10-30 Alkyl Acrylate Crosspolymer, Aloe Barbadensis Leaf Juice, Copper Tripeptide-1, Hexapeptide-11, Hexapeptide-9, Palmitoyl Pentapeptide-4, Palmitoyl Tripeptide-1, Tripeptide-1, Panthenol, Betaine, Allantoin, Diospyros Kaki Leaf Extract, Laminaria Digitata Extract, Salix Alba (Willow) Bark Extract, Plantago Asiatica Extract, Ulmus Campestris (Elm) Bark Extract, Polyglyceryl-10 Laurate, Althaea Rosea Root Extract, Aloe Barbadensis Leaf Extract, Beta-Glucan, Arginine, Xanthan Gum, Adenosine, Caprylyl Glycol, Bee Venom",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Copper Tripeptide-1",
        "declaredPct": null,
        "role": "анти-эйдж"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "brightening",
      "soothing"
    ],
    "expectedArchetype": "эссенция",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 5); увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов. Оценка 7.5/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/benton-snail-bee-high-content-essence",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 90.6%, overlap 82.9%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/8809566991676",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 90.6%, overlap 82.9%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; thin-class: улиточный фильтрат и пчелиный яд: редкие биосырьё не должно резолвиться в «неизвестно» и утаскивать тип"
  },
  {
    "id": "the-inkey-list-retinol",
    "brand": "The Inkey List",
    "brandGroup": "gap",
    "name": "Retinol",
    "categoryId": "retinol",
    "inci": "Water (Aqua/​Eau), Glycerin, Butylene Glycol, Propanediol, Dicaprylyl Carbonate, Tocopherol, Hydroxyethyl Acrylate/​Sodium Acryloyldimethyl Taurate Copolymer, Squalane, Polysorbate 60, Sorbitan Isostearate, Phenoxyethanol, Caprylyl Glycol, Phospholipids, Glycine Soja (Soybean) Oil, Glycolipids, Glycine Soja (Soybean) Sterols, Retinyl Acetate, Dimethicone, Leuconostoc/​Radish Root Ferment Filtrate, Hyaluronic Acid, Dimethyl Isosorbide, Hydroxypinacolone Retinoate, Carbomer, Polysorbate 20, Palmitoyl Tripeptide-1, Palmitoyl Tetrapeptide-7, Sodium Lactate, Tocopheryl Acetate, Tetrasodium Glutamate Diacetate, Sodium Hydroxide, Tetrahexyldecyl Ascorbate",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "Retinyl Acetate",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Hyaluronic Acid",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Palmitoyl Tripeptide-1",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      },
      {
        "inci": "Squalane",
        "declaredPct": null,
        "role": "восстановление барьера"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит ретиноид: при беременности не рекомендуется, требуется консультация врача.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "anti_aging"
    ],
    "expectedArchetype": "ретинол",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 25); есть липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов. Оценка 6.8/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-inkey-list-retinol",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 96.7%, overlap 90.6%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/5060879820685",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 96.7%, overlap 90.6%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; safety-refs: 1; thin-class: ретиноид в смываемом? нет — оставляемая сыворотка: pregnancyCheck обязан остаться «стоп», а доза — нераскрытой"
  },
  {
    "id": "cosrx-ac-collection-blemish-spot-cream",
    "brand": "COSRX",
    "brandGroup": "kbeauty",
    "name": "COSRX AC Collection Blemish Spot Cream",
    "categoryId": "spot_treatment",
    "inci": "Aqua, Salicylic Acid, Niacinamide, Zinc Oxide, Calamine, Centella Asiatica Extract, Tea Tree Leaf Oil, Panthenol, Allantoin, Phenoxyethanol",
    "declaredClaims": [
      "осветление",
      "против несовершенств"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Allantoin",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Centella Asiatica Extract",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Zinc Oxide",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "anti_acne"
    ],
    "expectedArchetype": "точечное средство",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 2); увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: not-found; unverified: нет внешнего источника (D-25); safety-refs: 2"
  },
  {
    "id": "olaplex-no-5-bond-maintenance-conditioner",
    "brand": "Olaplex",
    "brandGroup": "gap",
    "name": "Olaplex No.5 Bond Maintenance Conditioner",
    "categoryId": "conditioner",
    "inci": "Water/Aqua/Eau, Cetearyl Alcohol, PPG-3 Benzyl Ether Myristate, Caprylic/Capric Triglyceride, Cetyl Alcohol, Octyldodecyl Ricinoleate, Quaternium-91, Cetrimonium Chloride, Divinyldimethicone/Dimethicone Copolymer, Behentrimonium Chloride, Glycerin, Cetyl Esters, Isododecane, Bis-Aminopropyl Diglycol Dimaleate, Panthenol, Phospholipids, Dimethicone PEG-7 Isostearate, Hydroxypropyl Guar, Glycine Soja (Soybean) Oil, PEG-7 Amodimethicone, Amodimethicone, Disodium EDTA, C12-13 Alketh-23, C12-13 Alketh-3, Camellia Sinensis Seed Oil, PEG-45M, Polysilicone-15, C11-15 Alketh-7, Sodium Polyaspartate, Crambe Abyssinica Seed Oil, Persea Gratissima (Avocado) Oil, Vitis Vinifera (Grape) Seed Oil, Hydroxypropyl Cyclodextrin, Laureth-9, Citric Acid, Trideceth-12, Butylene Glycol, Ahnfeltiopsis Concinna Extract, Silica Dimethyl Silylate, Acetic Acid, Silica, Pentaerythrityl Tetra-Di-T-Butyl Hydroxyhydrocinnamate, Propylene Glycol, Sodium Acetate, PEG-4 Dilaurate, PEG-4 Laurate, BHT, Hydrolyzed Hyaluronic Acid, PEG-4, Pseudozyma Epicola/Argania Spinosa Kernel Oil Ferment Filtrate, Pseudozyma Epicola/Camellia Sinensis Seed Oil Ferment Extract Filtrate, Tocopheryl Linoleate/Oleate, Helianthus Annuus (Sunflower) Seed Oil, Quaternium-95, Propanediol, Helianthus Annuus (Sunflower) Seed Extract, PEG-8, Punica Granatum Extract, Morinda Citrifolia Fruit Extract, Euterpe Oleracea Fruit Extract, PEG-8/SMDI Copolymer, Palmitoyl Myristyl Serinate, Sodium Polyacrylate, Tocopherol, Biotin, Phenoxyethanol, Iodopropynyl Butylcarbamate, Chlorphenesin, Sodium Dehydroacetate, Sodium Benzoate, Potassium Sorbate, Fragrance (Parfum), Hexyl Cinnamal, Limonene, Citral",
    "declaredClaims": [
      "кондиционирование"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Hydrolyzed Hyaluronic Acid",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Tocopheryl Linoleate/Oleate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Polysilicone-15",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "кондиционер",
    "scoreCorridor": [
      4,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): богатая липидная фаза; увлажняющая/успокаивающая поддержка; катионное кондиционирование; отдушка; несколько ароматических аллергенов. Оценка 5.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "citral",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sourceDisagreement": {
      "missing": [
        "c11 15 pareth 7",
        "c12 13 pareth 23",
        "c12 13 pareth 3"
      ],
      "extra": [
        "c12 13 alketh 23",
        "c12 13 alketh 3",
        "c11 15 alketh 7",
        "sodium polyaspartate",
        "citric acid",
        "trideceth 12",
        "butylene glycol",
        "ahnfeltiopsis concinna extract",
        "silica dimethyl silylate",
        "acetic acid",
        "silica",
        "propylene glycol",
        "sodium acetate",
        "peg 4 dilaurate",
        "peg 4 laurate",
        "bht",
        "hydrolyzed hyaluronic acid",
        "helianthus annuus seed oil",
        "helianthus annuus seed extract",
        "peg 8 smdi copolymer"
      ],
      "decision": "brand-wins",
      "agreementPct": 97
    },
    "sources": [
      {
        "url": "https://olaplex.com/products/pro-n5-bond-maintenance-strengthening-conditioner-liter",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация бренда"
      },
      {
        "url": "https://www.strawberrynet.com/en/olaplex-no-5-bond-maintenance-conditioner-100ml/364057",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: strawberrynet.com"
      },
      {
        "url": "https://incidecoder.com/products/olaplex-no-5-bond-maintenance-conditioner-3",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: INCIDecoder"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 97%); safety-refs: 4"
  },
  {
    "id": "redken-acidic-bonding-concentrate-conditioner",
    "brand": "Redken",
    "brandGroup": "gap",
    "name": "Redken Acidic Bonding Concentrate Conditioner",
    "categoryId": "conditioner",
    "inci": "Aqua/​Water/​Eau, Cetearyl Alcohol, Glycerin, Behentrimonium Chloride, Dimethicone, Bis-Cetearyl Amodimethicone, Cetyl Esters, Citric Acid, Isopropyl Alcohol, Dicetyldimonium Chloride, Parfum/​Fragrance, Sodium Citrate, Phenoxyethanol, Candelilla Cera/​Candelilla Wax/​Cire De Candelilla, Isopropyl Myristate, Hydroxypropyl Guar, Limonene, Coco-Betaine, Amodimethicone, Cetrimonium Chloride, Dilauryl Thiodipropionate, Trideceth-10, Sodium Chloride, Linalool, PEG-100 Stearate, Citronellol, Steareth-6",
    "declaredClaims": [
      "кондиционирование"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит спирт; содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "кондиционер",
    "scoreCorridor": [
      3,
      6
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; катионное кондиционирование; спирт в составе; отдушка; несколько ароматических аллергенов. Оценка 4.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/redken-acidic-bonding-concentrate-conditioner",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://www.harrods.com/en-xk/p/redken-acidic-bonding-concentrate-conditioner-300ml-000000000006910249",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "ручная проверка; состав совпадает на 93%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; safety-refs: 4"
  },
  {
    "id": "shea-moisture-manuka-honey-mafura-oil-hair-masque",
    "brand": "Shea Moisture",
    "brandGroup": "gap",
    "name": "Shea Moisture Manuka Honey & Mafura Oil Hair Masque",
    "categoryId": "hair_mask",
    "inci": "Water (Eau), Cetearyl Alcohol, Cocos Nucifera (Coconut) Oil, Butyrospermum Parkii (Shea) Butter, Glycerin (Vegetable/​Vžgžtale), Stearyl Alcohol, Behentrimonium Methosulfate, Cetyl Alcohol, Fragrance (Parfum), Behentrimonium Chloride, Panthenol, Mangifera Indica (Mango) Seed Butter, Trichilia Emetica (Mafura) Seed Butter, Adansonia Digitata (Baobab) Seed Oil, Hydrolyzed Rice Protein, Hydrogenated Vegetable Oil, Persea Gratissima (Avocado) Oil, Tocopheryl Acetate, Honey (Miel), Cetrimonium Chloride, Ficus Carica (Fig) Fruit/​Leaf Extract, Tocopherol, Glycine Soja (Soybean) Oil, Propanediol, Caprylyl Glycol, Caprylhydroxamic Acid, Benzoic Acid",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "маска для волос",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): богатая липидная фаза; увлажняющая/успокаивающая поддержка; катионное кондиционирование; гидролизованные протеины; отдушка. Оценка 7.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/shea-moisture-manuka-honey-mafura-oil-intensive-hydration-hair-masque",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source"
  },
  {
    "id": "vichy-dercos-neogenic-scalp-serum",
    "brand": "Vichy",
    "brandGroup": "pharmacy",
    "name": "Vichy Dercos Neogenic Scalp Serum",
    "categoryId": "hair_serum",
    "inci": "Aqua, Alcohol Denat, Aminexil, Arginine, Niacinamide, Pyridoxine HCl, Madecassoside, Phenoxyethanol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Madecassoside",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит спирт; консервант феноксиэтанол",
    "expectedAxes": [
      "growth"
    ],
    "expectedArchetype": "сыворотка для волос",
    "scoreCorridor": [
      5,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 3); увлажняющая/успокаивающая поддержка; скальп-активы; спирт в начале списка. Оценка 6.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "notes": "provenance: not-found; unverified: нет внешнего источника (D-25); safety-refs: 1"
  },
  {
    "id": "john-frieda-frizz-ease-extra-strength-serum",
    "brand": "John Frieda",
    "brandGroup": "gap",
    "name": "John Frieda Frizz Ease Extra Strength Serum",
    "categoryId": "hair_serum",
    "inci": "Aqua, Sodium Laureth Sulfate, Sodium Lauryl Sulfate, Glycol Distearate, Dimethicone, Cocamidopropyl Betaine, Cetyl Alcohol, Betaine, Cocamide MEA, Glyceryl Oleate, Parfum, Guar Hydroxypropyltrimonium Chloride, Benzyl Alcohol, Sodium Chloride, Disodium EDTA, Malic Acid, Laureth-23, Laureth-4, Glycine, Polyquaternium-7, Tocopheryl Acetate, Simmondsia Chinensis Seed Oil, Hydrolyzed Keratin, PPG-9, Methylchloroisothiazolinone, Sodium Hydroxide, Methylisothiazolinone, Linalool, Hexyl Cinnamal, Butylphenyl Methylpropional, Limonene",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит запрещённый в ЕС ароматизатор Lilial (CMR-класс): при беременности не рекомендуется.",
    "safetyNotes": "содержит отдушку; жёсткий сульфат SLS; сульфат SLES; консервант MIT/CMIT",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "сыворотка для волос",
    "scoreCorridor": [
      0,
      4
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; увлажняющая/успокаивающая поддержка; жёсткий сульфат SLS; гидролизованные протеины; отдушка; несколько ароматических аллергенов; сильный аллерген/CMR-ароматизатор. Оценка 2.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "methylchloroisothiazolinone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V: смесь с MIT ограничена смываемыми средствами"
      },
      {
        "name": "methylisothiazolinone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 2016/1198: MIT разрешён только в смываемых средствах, предел 0,0015%"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      },
      {
        "name": "butylphenyl methylpropional",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/II",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Лиллиаль: Регламент (EU) 2020/1683 перевёл вещество в Annex II (запрет с 01.03.2022) как CMR репротоксикант"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      }
    ],
    "sourceDisagreement": {
      "missing": [
        "dimethiconol",
        "argania spinosa kernel oil",
        "cocos nucifera oil",
        "moringa oleifera seed oil"
      ],
      "extra": [
        "water",
        "sodium laureth sulfate",
        "sodium lauryl sulfate",
        "glycol distearate",
        "cocamidopropyl betaine",
        "cetyl alcohol",
        "betaine",
        "cocamide mea",
        "glyceryl oleate",
        "guar hydroxypropyltrimonium chloride",
        "benzyl alcohol",
        "sodium chloride",
        "disodium edta",
        "malic acid",
        "laureth 23",
        "laureth 4",
        "glycine",
        "polyquaternium 7",
        "tocopheryl acetate",
        "simmondsia chinensis seed oil"
      ],
      "decision": "database-wins",
      "agreementPct": 100
    },
    "sources": [
      {
        "url": "https://incidecoder.com/products/john-frieda-frizz-ease-flawlessly-straight-shampoo",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: INCIDecoder"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/5017634012557",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: Open Beauty Facts"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 100%); safety-refs: 7"
  },
  {
    "id": "the-ordinary-multi-peptide-serum-for-hair-density",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "The Ordinary Multi-Peptide Serum for Hair Density",
    "categoryId": "hair_serum",
    "inci": "Aqua (Water), Propanediol, Butylene Glycol, Glycerin, Caffeine, Biotinoyl Tripeptide-1, Acetyl Tetrapeptide-3, Larix Europaea Wood Extract, Pisum Sativum Extract, Scutellaria Baicalensis Root Extract, Triticum Vulgare Germ Extract, Glycine Soja Germ Extract, Trifolium Pratense Flower Extract, Camellia Sinensis Leaf Extract, Apigenin, Oleanolic Acid, Arginine, Glycine, Calcium Gluconate, Zinc Chloride, Lactic Acid, Gluconolactone, Dextran, Maltodextrin, Hydroxyethylcellulose, Xanthan Gum, Pentylene Glycol, Dimethyl Isosorbide, Polysorbate 20, Ppg-26-Buteth-26, Peg-40 Hydrogenated Castor Oil, Trisodium Ethylenediamine Disuccinate, Sodium Metabisulfite, Sodium Benzoate, Phenoxyethanol, Chlorphenesin",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "Lactic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Gluconolactone",
        "declaredPct": null,
        "role": "PHA-отшелушивание"
      },
      {
        "inci": "Biotinoyl Tripeptide-1",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Caffeine",
        "declaredPct": null,
        "role": "антиоксидант, микроциркуляция"
      }
    ],
    "ph": "pH 4.80–5.80",
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "growth"
    ],
    "expectedArchetype": "сыворотка для волос",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 5); увлажняющая/успокаивающая поддержка; скальп-активы; без спирта/отдушки/сильных аллергенов. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-ordinary-multi-peptide-serum-for-hair-density",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://theordinary.com/en-us/multi-peptide-serum-for-hair-density-hair-scalp-treatment-100434.html",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "ручная проверка; состав совпадает на 100%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; ph-source: «pH 4.80–5.80» опубликовано на theordinary.com (https://theordinary.com/en-us/multi-peptide-serum-for-hair-density-hair-scalp-treatment-100434.html); safety-refs: 1"
  },
  {
    "id": "the-ordinary-argan-oil",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "100% Organic Argan Oil",
    "categoryId": "hair_oil",
    "inci": "Argania Spinosa Kernel Oil",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "масло для волос",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; без спирта/отдушки/сильных аллергенов. Оценка 5.8/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/search?query=The%20Ordinary%20Argan%20Oil",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "поиск INCIDecoder"
      },
      {
        "url": "https://github.com/inci-analyzer/inci-analyzer/blob/main/src/data/products-compiled.json",
        "kind": "project",
        "accessedAt": "2026-10-24"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source"
  },
  {
    "id": "moroccanoil-treatment-light",
    "brand": "Moroccanoil",
    "brandGroup": "gap",
    "name": "Moroccanoil Treatment Light",
    "categoryId": "hair_oil",
    "inci": "Cyclomethicone, Dimethicone, Argania Spinosa (Argan) Kernel Oil, Fragrance, Linum Usitatissimum (Linseed) Seed Extract, Ci 26100 (Red 17), Ci 47000 (Yellow 11)",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "масло для волос",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): есть липидная фаза; отдушка. Оценка 4.8/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/moroccanoil-light",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://www.moroccanoil.com/products/moroccanoil-treatment-light",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "официальный сайт бренда; состав совпадает на 100%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source"
  },
  {
    "id": "k18-leave-in-molecular-repair-hair-mask",
    "brand": "K18",
    "brandGroup": "gap",
    "name": "K18 Leave-In Molecular Repair Hair Mask",
    "categoryId": "leave_in",
    "inci": "Water (Aqua) (Eau), Alcohol Denat, Propylene Glycol, Cetearyl Alcohol, Dicaprylyl Ether, Cetyl Esters, Behentrimonium Chloride, Polysorbate 20, SH-Oligopeptide-78 (K18Peptide™), Hydrolyzed Wheat Protein, Hydrolyzed Wheat Starch, Isopropyl Alcohol, Tocopherol, Phenoxyethanol, Potassium Sorbate, Citric Acid, Fragrance (Parfum), Geraniol, Linalool, Hexyl Cinnamal, Benzyl Alcohol",
    "declaredClaims": [
      "восстановление"
    ],
    "keyActives": [
      {
        "inci": "SH-Oligopeptide-78",
        "declaredPct": null,
        "role": "анти-эйдж"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит спирт; содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "несмываемый уход",
    "scoreCorridor": [
      3,
      6
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 9); катионное кондиционирование; гидролизованные протеины; спирт в начале списка; отдушка; несколько ароматических аллергенов. Оценка 4.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "geraniol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      },
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/k18-leave-in-molecular-repair-hair-mask",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://www.k18hair.com/products/leave-in-molecular-repair-hair-mask-starter-size",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "официальный сайт бренда; состав совпадает на 100%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: one-source; safety-refs: 5"
  },
  {
    "id": "it-s-a-10-miracle-leave-in-product",
    "brand": "It's A 10",
    "brandGroup": "gap",
    "name": "It's A 10 Miracle Leave-In Product",
    "categoryId": "leave_in",
    "inci": "Water, Cetearyl Alcohol, Behentrimonium Chloride, Propylene Glycol, Hydrolyzed Keratin, Keratin Amino Acids, Cyclopentasiloxane, Fragrance, Camellia Sinensis Leaf Extract, Aloe Barbadensis Leaf Juice, Butylene Glycol, Helianthus Annuus Seed Extract (Sunflower), Panthenol, Quaternium-80, Silk Amino Acids, Hydroxycitronellal, Benzyl Salicylate, Hydroxyisohexyl 3-Cyclohexene Carboxaldehyde, Butylphenyl Methylpropional, Linalool, Citronellol, Limonene, Methylparaben, Propylparaben, Methylchloroisothiazolinone, Methylisothiazolinone",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит запрещённый в ЕС ароматизатор Lilial (CMR-класс): при беременности не рекомендуется.",
    "safetyNotes": "содержит отдушку; консервант MIT/CMIT",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "несмываемый уход",
    "scoreCorridor": [
      3,
      7
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 17); увлажняющая/успокаивающая поддержка; катионное кондиционирование; гидролизованные протеины; отдушка; несколько ароматических аллергенов; сильный аллерген/CMR-ароматизатор. Оценка 5.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "hydroxycitronellal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "benzyl salicylate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "hydroxyisohexyl 3 cyclohexene carboxaldehyde",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Лираль: сильнейший контактный аллерген, ограничен Annex III и впоследствии исключён из рынка ЕС"
      },
      {
        "name": "butylphenyl methylpropional",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/II",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Лиллиаль: Регламент (EU) 2020/1683 перевёл вещество в Annex II (запрет с 01.03.2022) как CMR репротоксикант"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "methylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: предел 0,4% для отдельного парагидробензоата (в кислой форме), 0,8% для смеси"
      },
      {
        "name": "propylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 358/2014 вынес пропил- и бутилпарабены в отдельные записи Annex V (13a/13b) с запретом в leave-on"
      },
      {
        "name": "methylchloroisothiazolinone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V: смесь с MIT ограничена смываемыми средствами"
      },
      {
        "name": "methylisothiazolinone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 2016/1198: MIT разрешён только в смываемых средствах, предел 0,0015%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/its-a-10-miracle-leave-in-product",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://www.strawberrynet.com/en/it-s-a-10-miracle-leave-in-product-limited-edition-295-7ml-10oz/93328",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "ручная проверка; состав совпадает на 100%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; safety-refs: 11"
  },
  {
    "id": "olaplex-no-6-bond-smoother",
    "brand": "Olaplex",
    "brandGroup": "gap",
    "name": "Olaplex No.6 Bond Smoother",
    "categoryId": "leave_in",
    "inci": "Water, Cetearyl Alcohol, Dimethicone, Isohexadecane, Coco-Caprylate, Neopentyl Glycol Diheptanoate, Behentrimonium Chloride, Isododecane, Phenyl Trimethicone, Propanediol, Bis-Aminopropyl Diglycol Dimaleate, Fragrance (Parfum), Cetrimonium Chloride, Phenoxyethanol, Glyceryl Stearate, Isopropyl Alcohol, Hydroxyethylcellulose, Hydroxypropyl Guar, Sodium Stearoyl Lactylate, Hydroxypropyl Cyclodextrin, Hexyl Cinnamal, Limonene, Citral, Hydrolyzed Vegetable Protein Pg-Propyl Silanetriol, Disodium EDTA, Linalool, Citronellol, Iodopropynyl Butylcarbamate, Hydroxycitronellal, Etidronic Acid, Tocopherol, Geraniol, Potassium Sorbate, Helianthus Annuus (Sunflower) Seed Oil, Phytantriol, Sodium Benzoate, Pseudozyma Epicola/​Camellia Sinensis Seed Oil Ferment Extract Filtrate, Tocopheryl Acetate, Vitis Vinifera (Grape) Seed Oil, Aloe Barbadensis Leaf Juice, Panthenol, Citric Acid, Gigartina Stellata Extract, Chondrus Crispus (Carrageenan) Extract, Ascorbic Acid, Cocos Nucifera (Coconut) Oil",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Ascorbic Acid",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит спирт; содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "conditioning"
    ],
    "expectedArchetype": "несмываемый уход",
    "scoreCorridor": [
      4,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 45); богатая липидная фаза; увлажняющая/успокаивающая поддержка; катионное кондиционирование; гидролизованные протеины; спирт в составе; отдушка; несколько ароматических аллергенов. Оценка 6.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "citral",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "hydroxycitronellal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "geraniol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/olaplex-no-6-bond-smoother-reparative-styling-creme",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/0850018802796",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "Open Beauty Facts; состав совпадает на 96%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; safety-refs: 8"
  },
  {
    "id": "nioxin-scalp-hair-treatment-system",
    "brand": "Nioxin",
    "brandGroup": "gap",
    "name": "Nioxin Scalp + Hair Treatment System",
    "categoryId": "scalp_care",
    "inci": "Aqua/Water/Eau, Niacinamide, Phenylbenzimidazole Sulfonic Acid, Caffeine, Polysorbate 20, Benzophenone-4, Phenoxyethanol, Sodium Benzoate, PEG-12 Dimethicone, Benzyl Alcohol, Sodium Hydroxide, Cocamidopropyl Betaine, Acetamide MEA, Tetrasodium EDTA, Propylene Glycol, Methyl Nicotinate, Mentha Arvensis Leaf Oil, Parfum/Fragrance, Polysorbate 80, Polysorbate 60, PEG-23M, Mentha Piperita (Peppermint) Oil, Limonene, Camellia Sinensis Leaf Extract, Cystine Bis-PG-Propyl Silanetriol, Lecithin, Tocopheryl Acetate, Biotin, Foeniculum Vulgare (Fennel) Fruit Extract, Silica, Citrus Limon (Lemon) Peel Extract, Saccharum Officinarum/Sugar Cane Extract/Extrait de canne à sucre, Acer Saccharum (Sugar Maple) Extract, Vaccinium Myrtillus Leaf Extract, Citric Acid, Faex Extract/Yeast Extract/Extrait de levure, Propylparaben, Citrus Aurantium Dulcis (Orange) Fruit Extract, Maltodextrin, Methylparaben, Potassium Sorbate, Ethylparaben, Butylparaben, BHT",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Niacinamide",
        "declaredPct": null,
        "role": "осветление, контроль себума"
      },
      {
        "inci": "Caffeine",
        "declaredPct": null,
        "role": "антиоксидант, микроциркуляция"
      },
      {
        "inci": "Tocopheryl Acetate",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "uvFilters": [
      {
        "name": "Ensulizole",
        "declaredPct": null
      },
      {
        "name": "Sulisobenzone",
        "declaredPct": null
      }
    ],
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол",
    "expectedAxes": [
      "soothing|scalp_soothing"
    ],
    "expectedArchetype": "уход за кожей головы",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 2); увлажняющая/успокаивающая поддержка; скальп-активы; отдушка. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzophenone 4",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/VI",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex VI: сулисобензон, предел для leave-on"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "propylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 358/2014 вынес пропил- и бутилпарабены в отдельные записи Annex V (13a/13b) с запретом в leave-on"
      },
      {
        "name": "methylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: предел 0,4% для отдельного парагидробензоата (в кислой форме), 0,8% для смеси"
      },
      {
        "name": "ethylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 13: Limits for parabens"
      },
      {
        "name": "butylparaben",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 358/2014, Annex V entries 13a/13b: запрещён в средствах, не смываемых с кожи"
      }
    ],
    "sourceDisagreement": {
      "missing": [
        "pyridoxine hcl",
        "panthenol",
        "zinc pca",
        "menthol"
      ],
      "extra": [
        "phenylbenzimidazole sulfonic acid",
        "polysorbate 20",
        "benzophenone 4",
        "sodium benzoate",
        "peg 12 dimethicone",
        "benzyl alcohol",
        "sodium hydroxide",
        "cocamidopropyl betaine",
        "acetamide mea",
        "tetrasodium edta",
        "propylene glycol",
        "methyl nicotinate",
        "mentha arvensis leaf oil",
        "fragrance",
        "polysorbate 80",
        "polysorbate 60",
        "peg 23m",
        "mentha piperita oil",
        "limonene",
        "camellia sinensis leaf extract"
      ],
      "decision": "brand-wins",
      "agreementPct": 99
    },
    "sources": [
      {
        "url": "https://www.nioxin.com/en-US/products/leave-in/system-4-leave-in-treatment",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: nioxin.com"
      },
      {
        "url": "https://onlinehairdepot.com/pages/nioxin-system-2-scalp-treatment-ingredients",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: onlinehairdepot.com"
      },
      {
        "url": "https://www.hairhouse.com.au/products/nioxin-scalp-hair-thickening-system-4-treatment-100ml",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: hairhouse.com.au"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 99%); safety-refs: 8"
  },
  {
    "id": "the-inkey-list-salicylic-acid-scalp-treatment",
    "brand": "The Inkey List",
    "brandGroup": "gap",
    "name": "The Inkey List Salicylic Acid Scalp Treatment",
    "categoryId": "scalp_care",
    "inci": "Water (Aqua/​Eau), Propanediol, Salicylic Acid, Betaine, Panthenol, PEG-40 Hydrogenated Castor Oil, Phenoxyethanol, Polyquaternium-37, Hexylene Glycol, Capryloyl Glycine, Citronellyl Methylcrotonate, Sodium Hydroxide, Ethylhexylglycerin, Xylitylglucoside, Trisodium Ethylenediamine Disuccinate",
    "declaredClaims": [
      "против несовершенств"
    ],
    "keyActives": [
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      },
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "exfoliation"
    ],
    "expectedArchetype": "уход за кожей головы",
    "scoreCorridor": [
      6,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 3); увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 7.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-inkey-list-salicylic-acid-exfoliating-scalp-treatment",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://www.cultbeauty.com/p/the-inkey-list-salicylic-acid-exfoliating-scalp-treatment-150ml/13228953/",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "страница cultbeauty.com; состав совпадает на 100%, совпадают первые ингредиенты"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; safety-refs: 2"
  },
  {
    "id": "aveda-sun-care-protective-hair-veil",
    "brand": "Aveda",
    "brandGroup": "gap",
    "name": "Aveda Sun Care Protective Hair Veil",
    "categoryId": "hair_spf",
    "inci": "Alcohol Denat., Dimethicone, Phenyl Trimethicone, Glycerin, Isopropyl Palmitate, Helianthus Annuus (Sunflower) Seed Oil, Cocos Nucifera (Coconut) Oil, Elaeis Guineensis (Palm) Oil, Calophyllum Tacamahaca Seed Oil, Butyrospermum Parkii (Shea Butter), Camellia Oleifera Seed Oil, Palmamidopropyl Trimonium Methosulfate, Tocopherol, Amyl Salicylate, Isoamyl Cinnamate, Fragrance (Parfum), Limonene, Linalool, Citronellol, Geraniol, Benzyl Benzoate, Benzyl Salicylate, Farnesol",
    "declaredClaims": [
      "солнцезащита"
    ],
    "keyActives": [
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.",
    "safetyNotes": "содержит спирт; содержит отдушку",
    "expectedAxes": [
      "hydration"
    ],
    "expectedArchetype": "SPF для волос",
    "scoreCorridor": [
      1,
      5
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 14); богатая липидная фаза; увлажняющая/успокаивающая поддержка; спирт первым ингредиентом; отдушка; несколько ароматических аллергенов. Оценка 3.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "geraniol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "benzyl benzoate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "benzyl salicylate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "farnesol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      }
    ],
    "sources": [
      {
        "url": "https://www.thehairconsult.com/products/sun-care-protective-hair-veil",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: thehairconsult.com"
      },
      {
        "url": "https://incidecoder.com/products/aveda-sun-care-protective-hair-veil",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: INCIDecoder"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 100%); safety-refs: 7"
  },
  {
    "id": "living-proof-full-thickening-mousse",
    "brand": "Living Proof",
    "brandGroup": "gap",
    "name": "Living Proof Full Thickening Mousse",
    "categoryId": "styling",
    "inci": "Water, Butane, VP/Methacrylamide/Vinyl Imidazole Copolymer, Isobutane, Polyalkylaminoester-1 (PBAE), Decyl Glucoside, PPG-2 Myristyl Ether Propionate, Oleth-10, Oleth-5, Panthenol, Phenoxyethanol, Fragrance/Parfum, Xanthan Gum, Acacia Senegal Gum, Propanediol, Methylisothiazolinone, Limonene, Hexyl Cinnamal, Linalool, Citronellol, Butylphenyl Methylpropional, Citral",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит запрещённый в ЕС ароматизатор Lilial (CMR-класс): при беременности не рекомендуется.",
    "safetyNotes": "содержит отдушку; консервант феноксиэтанол; консервант MIT/CMIT",
    "expectedAxes": [
      "hold"
    ],
    "expectedArchetype": "стайлинг",
    "scoreCorridor": [
      1,
      5
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; отдушка; несколько ароматических аллергенов; сильный аллерген/CMR-ароматизатор. Оценка 3.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "methylisothiazolinone",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EU) 2016/1198: MIT разрешён только в смываемых средствах, предел 0,0015%"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "butylphenyl methylpropional",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/II",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Лиллиаль: Регламент (EU) 2020/1683 перевёл вещество в Annex II (запрет с 01.03.2022) как CMR репротоксикант"
      },
      {
        "name": "citral",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/living-proof-full-thickening-mousse",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: one-source; inci-repair: опечатки каталога (Acaacia, «P Polyalkylaminoester-1», лишние пробелы); safety-refs: 8"
  },
  {
    "id": "briogeo-scalp-revival-charcoal-scrub",
    "brand": "Briogeo",
    "brandGroup": "gap",
    "name": "Briogeo Scalp Revival Charcoal Scrub",
    "categoryId": "scalp_scrub",
    "inci": "Water/​Aqua/​Eau, Sodium Lauroyl Methyl Isethionate*, Cocos Nucifera (Coconut) Oil*, Glyceryl Stearate*, Glycerin*, Microcrystalline Cellulose*, Cocamidopropyl Betaine*, Sodium Methyl Oleoyl Taurate*, Sodium Cocoyl Isethionate*, Hydrogenated Castor Oil*, Lithium Magnesium Sodium Silicate, Panthenol, Xylitylglucoside*, Charcoal Powder*, Melaleuca Alternifolia (Tea Tree) Leaf Oil*, Mentha Piperita (Peppermint) Oil*, Zingiber Officinale (Ginger) Root Oil*, Mentha Viridis (Spearmint) Leaf Oil*, Anhydroxylitol*, Bisabolol, Menthyl Lactate*, Xylitol*, Polyquaternium-7, Pentaerythrityl Tetra-Di-T-Butyl Hydroxyhydrocinnamate, Dehydroacetic Acid, Benzyl Alcohol, Fragrance (Parfum), Citric Acid*, Sodium Hydroxide",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "скраб для кожи головы",
    "scoreCorridor": [
      5,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; богатая гумектантная база; мягкая моющая система; отдушка. Оценка 6.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/briogeo-scalp-revival-charcoal-coconut-oil-micro-exfoliating-scalp-scrub-shampoo-2",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      },
      {
        "url": "https://www.briogeohair.com/products/scalp-revival-charcoal-coconut-oil-micro-exfoliating-shampoo",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "ручная проверка; состав совпадает на 93%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "notes": "provenance: one-source; safety-refs: 1"
  },
  {
    "id": "christophe-robin-cleansing-purifying-scrub-with-sea-salt",
    "brand": "Christophe Robin",
    "brandGroup": "gap",
    "name": "Christophe Robin Cleansing Purifying Scrub with Sea Salt",
    "categoryId": "scalp_scrub",
    "inci": "Sodium Chloride, Sodium Laureth Sulfate, Aqua/Water/Eau, Butylene Glycol, Cocamide Mea, Glyceryl Stearate, Fragrance (Parfum), Hydrated Silica, Peg-100 Stearate, Phenoxyethanol, Saccharide Isomerate, Bisabolol, Menthyl Lactate, Benzyl Salicylate, Linalool, Limonene, Prunus Amygdalus Dulcis (Sweet Almond) Oil, Citronellol, Hexyl Cinnamal, Farnesol, Citric Acid, Sodium Citrate",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [],
    "ph": null,
    "pregnancyFacts": "Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.",
    "safetyNotes": "содержит отдушку; сульфат SLES; консервант феноксиэтанол",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "скраб для кожи головы",
    "scoreCorridor": [
      1,
      5
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в хвосте списка (поз. 14); увлажняющая/успокаивающая поддержка; сульфат SLES; отдушка; несколько ароматических аллергенов. Оценка 3.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      },
      {
        "name": "benzyl salicylate",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      },
      {
        "name": "linalool",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "limonene",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, подлежит маркировке при >0,001% (leave-on) и >0,01% (rinse-off)"
      },
      {
        "name": "citronellol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген, порог маркировки 0,001% / 0,01%"
      },
      {
        "name": "hexyl cinnamal",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген (гексилкоричный альдегид)"
      },
      {
        "name": "farnesol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III: ароматический аллерген"
      }
    ],
    "sourceDisagreement": {
      "missing": [
        "butylphenyl methylpropional",
        "evernia furfuracea extract"
      ],
      "extra": [
        "farnesol"
      ],
      "decision": "brand-wins",
      "agreementPct": 97
    },
    "sources": [
      {
        "url": "https://www.christopherobin.ca/p/cleansing-purifying-scrub-with-sea-salt/12635437/",
        "kind": "brand",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: christopherobin.ca"
      },
      {
        "url": "https://noli.com/products/cleansing-purifying-scrub-with-sea-salt",
        "kind": "retailer",
        "accessedAt": "2026-10-25",
        "note": "актуальная публикация: noli.com"
      },
      {
        "url": "https://incidecoder.com/products/christophe-robin-cleansing-purifying-scrub-with-sea-salt",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "актуальная база: INCIDecoder"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: refreshed; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на 97%); safety-refs: 7"
  },
  {
    "id": "eucerin-dermopure-cleansing-gel",
    "brand": "Eucerin",
    "brandGroup": "gap",
    "name": "DermoPure Cleansing Gel",
    "categoryId": "cleanser",
    "inci": "Aqua, Sodium Cocoamphoacetate, Propylene Glycol, Sodium Laureth Sulfate, Sodium Chloride, Citric Acid, Sodium Benzoate, Salicylic Acid",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Salicylic Acid",
        "declaredPct": null,
        "role": "BHA-отшелушивание"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.",
    "safetyNotes": "сульфат SLES",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "очищение",
    "scoreCorridor": [
      3,
      6
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 8); сульфат SLES; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 4.5/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "salicylic acid",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex III entry 98: предел 2%, запрет для детей младше 3 лет"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/eucerin-dermopure-cleansing-gel",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 100%, overlap 100%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/4005800192883",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 100%, overlap 100%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; safety-refs: 1; thin-class: смываемая форма с салициловой кислотой: порог раздражителя для rinse-off обязан быть мягче, чем для leave-on"
  },
  {
    "id": "facetheory-bakuchiol-firming-daily-moisturizer-unscented",
    "brand": "Facetheory",
    "brandGroup": "gap",
    "name": "Bakuchiol Firming Daily Moisturizer (unscented)",
    "categoryId": "cream",
    "inci": "Aqua, Propanediol, Butyrospermum Parkii (Shea) Butter, Glyceryl Stearate, Prunus Amygdalus Dulcis (Sweet Almond) Oil, Bakuchiol, Cetyl Alcohol, Stearic Acid, Distarch Phosphate, Prunus Armeniaca (Apricot) Kernel Oil, Argania Spinosa (Argan) Kernel Oil, Oryza Sativa (Rice) Bran Oil, Tocopherol, Glycerin, Sodium Anisate, Sodium Levulinate, Glyceryl Caprylate, Gellan Gum, Lactic Acid, Sodium Hyaluronate, Sclerotium Gum, Xanthan Gum, Sodium Ascorbyl Phosphate, Ferulic Acid",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Lactic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Sodium Ascorbyl Phosphate",
        "declaredPct": null,
        "role": "антиоксидант, осветление"
      },
      {
        "inci": "Sodium Hyaluronate",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Tocopherol",
        "declaredPct": null,
        "role": "антиоксидант"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "barrier"
    ],
    "expectedArchetype": "крем",
    "scoreCorridor": [
      5,
      9
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 6); богатая липидная фаза; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 7.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/facetheory-bakuchiol-firming-daily-moisturizer-unscented",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 95.8%, overlap 82.1%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/5060955140997",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 95.8%, overlap 82.1%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; thin-class: растительная альтернатива ретинолу: бакучиол не должен попадать в стоп-лист ретиноидов при беременности"
  },
  {
    "id": "the-ordinary-caffeine-solution-5-egcg",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "Caffeine Solution 5% + EGCG",
    "categoryId": "serum",
    "inci": "Aqua (Water), Caffeine, Maltodextrin, Glycerin, Propanediol, Epigallocatechin Gallatyl Glucoside, Gallyl Glucoside, Hyaluronic Acid, Oxidized Glutathione, Melanin, Glycine Soja (Soybean) Seed Extract, Urea, Pentylene Glycol, Hydroxyethylcellulose, Polyacrylate Crosspolymer-6, Xanthan Gum, Lactic Acid, Dehydroacetic Acid, Trisodium Ethylenediamine Disuccinate, Propyl Gallate, Dimethyl Isosorbide, Benzyl Alcohol, 1,2-Hexanediol, Ethylhexylglycerin, Phenoxyethanol, Caprylyl Glycol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Lactic Acid",
        "declaredPct": null,
        "role": "AHA-отшелушивание"
      },
      {
        "inci": "Hyaluronic Acid",
        "declaredPct": null,
        "role": "увлажнение"
      },
      {
        "inci": "Caffeine",
        "declaredPct": 5,
        "role": "антиоксидант, микроциркуляция",
        "sourceUrl": "https://incidecoder.com/products/the-ordinary-caffeine-solution-5-egcg-2"
      },
      {
        "inci": "Urea",
        "declaredPct": null,
        "role": "увлажнение, кератолитик"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "консервант феноксиэтанол",
    "expectedAxes": [
      "hydration",
      "exfoliation",
      "antioxidant"
    ],
    "expectedArchetype": "сыворотка",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 2); концентрация актива раскрыта брендом; увлажняющая/успокаивающая поддержка; богатая гумектантная база; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 9.0/10, коридор ±1.5.",
    "safetyRefs": [
      {
        "name": "benzyl alcohol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/III",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009: аллерген маркировки (Annex III) и консервант с пределом (Annex V, entry 26)"
      },
      {
        "name": "phenoxyethanol",
        "url": "https://www.legislation.gov.uk/eur/2009/1223/annex/V",
        "kind": "regulatory",
        "accessedAt": "2026-10-25",
        "note": "Регламент (EC) 1223/2009, Annex V entry 29: предел 1%"
      }
    ],
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-ordinary-caffeine-solution-5-egcg-2",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 96%, overlap 88.9%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/0769915190670",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 96%, overlap 88.9%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; safety-refs: 2; thin-class: кофеин 5% в названии и в списке: раскрытая доза на активе вокруг глаз, разбор обязан показать её, а не оценку по позиции"
  },
  {
    "id": "the-ordinary-retinol-1-in-squalane",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "Retinol 1% In Squalane",
    "categoryId": "retinol",
    "inci": "Squalane, Caprylic/​Capric Triglyceride, Simmondsia Chinensis (Jojoba) Seed Oil, Retinol 1.0%, Solanum Lycopersicum (Tomato) Fruit Extract, Rosmarinus Officinalis (Rosemary) Leaf Extract, Hydroxymethoxyphenyl Decanone, BHT",
    "declaredClaims": [
      "антивозрастной уход"
    ],
    "keyActives": [
      {
        "inci": "Retinol",
        "declaredPct": 1,
        "role": "анти-эйдж",
        "sourceUrl": "https://incidecoder.com/products/the-ordinary-retinol-1-in-squalane"
      },
      {
        "inci": "Squalane",
        "declaredPct": null,
        "role": "восстановление барьера"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Содержит ретиноид: при беременности не рекомендуется, требуется консультация врача.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "anti_aging"
    ],
    "expectedArchetype": "ретинол",
    "scoreCorridor": [
      6,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): актив в середине списка (поз. 4); концентрация актива раскрыта брендом; богатая липидная фаза; без спирта/отдушки/сильных аллергенов. Оценка 8.0/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-ordinary-retinol-1-in-squalane",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 100%, overlap 100%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/0769915193985",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 100%, overlap 100%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; thin-class: ретinol 1% против сквалана как базы: доза принадлежит ретинолу, а не растворителю (тот же корень, что у D-29)"
  },
  {
    "id": "the-ordinary-lactic-acid-10-ha",
    "brand": "The Ordinary",
    "brandGroup": "gap",
    "name": "Lactic Acid 10% + Ha",
    "categoryId": "serum",
    "inci": "Aqua (Water), Lactic Acid, Glycerin, Pentylene Glycol, Propanediol, Sodium Hydroxide, Sodium Hyaluronate Crosspolymer, Tasmannia Lanceolata Fruit/​Leaf Extract, Acacia Senegal Gum, Xanthan Gum, Isoceteth-20, Trisodium Ethylenediamine Disuccinate, Ethylhexylglycerin, 1,2-Hexanediol, Caprylyl Glycol",
    "declaredClaims": [
      "ежедневный уход"
    ],
    "keyActives": [
      {
        "inci": "Lactic Acid",
        "declaredPct": 10,
        "role": "AHA-отшелушивание",
        "sourceUrl": "https://incidecoder.com/products/the-ordinary-lactic-acid-10-ha-3"
      },
      {
        "inci": "Sodium Hyaluronate Crosspolymer",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "Без спирта, отдушки и жёстких сульфатов.",
    "expectedAxes": [
      "hydration",
      "exfoliation"
    ],
    "expectedArchetype": "сыворотка",
    "scoreCorridor": [
      7,
      10
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): рабочий актив в начале списка (поз. 2); концентрация актива раскрыта брендом; увлажняющая/успокаивающая поддержка; без спирта/отдушки/сильных аллергенов; кислота без раскрытой концентрации/pH. Оценка 8.5/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://incidecoder.com/products/the-ordinary-lactic-acid-10-ha-3",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 100%, overlap 100%"
      },
      {
        "url": "https://world.openbeautyfacts.org/product/0769915190373",
        "kind": "database",
        "accessedAt": "2026-10-25",
        "note": "подтверждено вторым доменом: containment 100%, overlap 100%"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": true,
    "regression": true,
    "notes": "provenance: verified; thin-class: AHA-класс и конкретная кислота: молочная 10% заявлена именем актива, доза обязана дойти до разбора"
  },
  {
    "id": "cosrx-hydrium-triple-hyaluronic-moisturizing-cleanser",
    "brand": "COSRX",
    "brandGroup": "kbeauty",
    "name": "Hydrium Triple Hyaluronic Moisturizing Cleanser",
    "categoryId": "cleanser",
    "inci": "Water, Glycerin, Stearic Acid, Myristic Acid, Lauric Acid, Potassium Hydroxide, Palmitic Acid, Potassium Cocoyl Glycinate, Coco-Glucoside, Glyceryl Stearate, Fragrance(Parfum), Polyquaternium-7, Acrylates/​C10-30 Alkyl Acrylate Crosspolymer, Sodium Cocoyl Isethionate, Arachidic Acid, Disodium EDTA, 1,2-Hexanediol, Oleic Acid, Sodium Benzoate, Quillaja Saponaria Bark Extract, Citric Acid, Butylene Glycol, Panthenol, Hyaluronic Acid, Ethylhexylglycerin, Hydrolyzed Hyaluronic Acid, Sodium Hyaluronate",
    "declaredClaims": [
      "увлажнение"
    ],
    "keyActives": [
      {
        "inci": "Panthenol",
        "declaredPct": null,
        "role": "успокоение"
      },
      {
        "inci": "Hyaluronic Acid",
        "declaredPct": null,
        "role": "увлажнение"
      }
    ],
    "ph": null,
    "pregnancyFacts": "Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.",
    "safetyNotes": "содержит отдушку",
    "expectedAxes": [
      "cleansing"
    ],
    "expectedArchetype": "очищение",
    "scoreCorridor": [
      5,
      8
    ],
    "corridorRationale": "Независимая оценка по фактам формулы (v2): увлажняющая/успокаивающая поддержка; богатая гумектантная база; мягкая моющая система; отдушка. Оценка 6.5/10, коридор ±1.5.",
    "sources": [
      {
        "url": "https://world.openbeautyfacts.org/product/8809598451926",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "Open Beauty Facts, карточка по штрихкоду"
      },
      {
        "url": "https://incidecoder.com/products/cosrx-triple-hyaluronic-moisturizing-cleanser",
        "kind": "database",
        "accessedAt": "2026-10-24",
        "note": "INCIDecoder, блок Ingredients overview"
      }
    ],
    "verifiedAt": "2026-10-24",
    "gapFiller": false,
    "regression": true,
    "notes": "provenance: verified; thin-class: смываемое очищение с калиевым мылом: тот же аллергенный набор, но rinse-off — реакция обязана быть мягче"
  }
] as MatrixProduct[];
