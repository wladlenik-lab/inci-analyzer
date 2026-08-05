const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src/data/ingredient-knowledge.json');

// Read current data
const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

// Add Caprylic/Capric Triglyceride entry
data['caprylic/capric triglyceride'] = {
  "descriptionRu": "Каприлово-каприновый триглицерид — легкий эмолент и текстурообразователь из кокосового или пальмового масла. Нет комедогенного действия, быстро впитывается, не оставляет жирного блеска. Улучшает распределение пигментов и солнцезащитных фильтров в формуле.",
  "descriptionEn": "Caprylic/capric triglyceride — lightweight emollient and texture enhancer derived from coconut or palm oil. Non-comedogenic, fast-absorbing, non-greasy. Improves spreadability of pigments and sunscreens in formulas.",
  "workingConcentrations": { "min": 1, "max": 50, "typical": "5-20%" },
  "comedogenic": 0,
  "pregnancySafe": true,
  "conflicts": [],
  "synergies": [
    { "with": "Vitamin E", "reason": "Стабилизация и дополнительное увлажнение" },
    { "with": "Squalane", "reason": "Легкая, некомедогенная увлажняющая смесь" }
  ],
  "bestFor": ["all skin types", "sensitive", "acne-prone"],
  "avoidIf": [],
  "usageTiming": "Утро и вечер — универсальный ингредиент для любого этапа ухода.",
  "funFactRu": "Каприлово-каприновый триглицерид часто используется в органической косметике, потому что он натурален и совместим с большинством других ингредиентов."
};

// Also add aliases as separate keys
data['caprylic triglyceride'] = data['caprylic/capric triglyceride'];
data['capric triglyceride'] = data['caprylic/capric triglyceride'];

// Write back to file
fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');

console.log('✅ Added Caprylic/Capric Triglyceride to ingredient knowledge base!');
