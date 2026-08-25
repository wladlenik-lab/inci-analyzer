/**
 * Script to add mechanism of action fields to ingredient knowledge entries.
 * Run: node scripts/add-mechanisms.mjs
 */
import { readFileSync, writeFileSync } from 'fs';

const path = 'src/data/ingredient-knowledge.json';
const data = JSON.parse(readFileSync(path, 'utf8'));

const mechanisms = {
  "niacinamide": {
    ru: "Ниацинамид связывается с ферментами NAD/NADP, которые участвуют в более чем 200 клеточных реакциях. Ингибирует перенос меланосом из меланоцитов в кератиноциты (осветление), активирует синтез церамидов и свободного жирного кислоты в барьере (укрепление), подавляет воспалительный путь NF-κB (противовоспалительное). Регулирует работу сальных желёз через снижение экспрессии андрогенных рецепторов.",
    en: "Niacinamide binds to NAD/NADP enzymes involved in 200+ cellular reactions. Inhibits melanosome transfer from melanocytes to keratinocytes (brightening), activates ceramide and free fatty acid synthesis in the barrier (strengthening), suppresses NF-κB inflammatory pathway (anti-inflammatory). Regulates sebaceous glands by reducing androgen receptor expression."
  },
  "vitamin c": {
    ru: "L-аскорбиновая кислота — мощный водорастворимый антиоксидант. Нейтрализует свободные радикалы (ROS), регенерирует витамин E. Ингибирует тирозиназу — ключевой фермент синтеза меланина (осветление). Является кофактором пролил- и лизил-гидроксилаз — ферментов, необходимых для стабилизации коллагена I и III типа. Стимулирует фибробласты к синтезу коллагена.",
    en: "L-ascorbic acid — powerful water-soluble antioxidant. Neutralizes free radicals (ROS), regenerates vitamin E. Inhibits tyrosinase — key enzyme in melanin synthesis (brightening). Cofactor for prolyl- and lysyl-hydroxylases — enzymes needed for collagen I and III stabilization. Stimulates fibroblasts to synthesize collagen."
  },
  "hyaluronic acid": {
    ru: "Гиалуроновая кислота — гликозаминогликан, способный удерживать до 1000 раз больше воды относительно собственного веса. Высокомолекулярная ГК создаёт увлажняющую плёнку на поверхности кожи. Низкомолекулярная ГК проникает глубже, связывается с рецептором CD44 на кератиноцитах, стимулируя пролиферацию и миграцию клеток. Также активирует синтез собственной ГК через рецептор RHAMM.",
    en: "Hyaluronic acid — glycosaminoglycan that holds up to 1000x its weight in water. High-molecular-weight HA creates a moisturizing film on skin surface. Low-molecular-weight HA penetrates deeper, binds to CD44 receptor on keratinocytes, stimulating cell proliferation and migration. Also activates endogenous HA synthesis via RHAMM receptor."
  },
  "salicylic acid": {
    ru: "Салициловая кислота (BHA) — жирорастворимая бета-гидроксикислота. Благодаря липофильности проникает внутрь пор, растворяя себум и омертвевшие клетки. Отшелушивает через разрыв десмосомальных связей между корнеоцитами. Подавляет COX-1 и COX-2 (противовоспалительное). Антимикробное действие через нарушение клеточной мембраны C. acnes. Кератолитический эффект нормализует гиперкератоз.",
    en: "Salicylic acid (BHA) — lipid-soluble beta-hydroxy acid. Due to lipophilicity, penetrates into pores, dissolving sebum and dead cells. Exfoliates by breaking desmosomal bonds between corneocytes. Suppresses COX-1 and COX-2 (anti-inflammatory). Antimicrobial action through disruption of C. acnes cell membrane. Keratolytic effect normalizes hyperkeratosis."
  },
  "glycolic acid": {
    ru: "Гликолевая кислота (AHA) — самая маленькая молекула среди AHA, обеспечивает глубокое проникновение. Ослабляет связи между корнеоцитами через хелатирование ионов кальция в десмосомах. Стимулирует неоколлагенез через активацию TGF-β. Увеличивает синтез гиалуроновой кислоты в дерме. Нормализует пигментацию через ускоренное отшелушивание меланинсодержащих кератиноцитов.",
    en: "Glycolic acid (AHA) — smallest molecule among AHAs, ensures deep penetration. Weakens bonds between corneocytes through calcium ion chelation in desmosomes. Stimulates neocollagenesis via TGF-β activation. Increases hyaluronic acid synthesis in the dermis. Normalizes pigmentation through accelerated exfoliation of melanin-containing keratinocytes."
  },
  "peptides": {
    ru: "Пептиды — короткие цепочки аминокислот (2-50 остатков). Сигнальные пептиды (Matrixyl) связываются с рецепторами фибробластов, запуская синтез коллагена I, III, IV типов и фибронектина. Пептиды-нейротрансмиттеры (Argireline) блокируют SNARE-комплекс, препятствуя высвобождению ацетилхолина — эффект подобен ботоксу. Пептиды-переносчики (медный пептид) доставляют микроэлементы к ферментативным системам кожи.",
    en: "Peptides — short amino acid chains (2-50 residues). Signal peptides (Matrixyl) bind to fibroblast receptors, triggering collagen I, III, IV and fibronectin synthesis. Neurotransmitter peptides (Argireline) block SNARE complex, preventing acetylcholine release — botox-like effect. Carrier peptides (copper peptide) deliver trace elements to skin enzymatic systems."
  },
  "ceramide np": {
    ru: "Церамиды — сфинголипиды, составляющие ~50% липидного барьера рогового слоя. Формируют ламеллярные структуры вместе с холестерином и свободными жирными кислотами, создавая водонепроницаемый барьер. Активируют рецепторы PPAR, регулирующие дифференцировку кератиноцитов. Снижают трансэпидермальную потерю воды (TEWL) на 20-40%. Противовоспалительное действие через подавление NF-κB.",
    en: "Ceramides — sphingolipids making up ~50% of the stratum corneum lipid barrier. Form lamellar structures with cholesterol and free fatty acids, creating a waterproof barrier. Activate PPAR receptors regulating keratinocyte differentiation. Reduce transepidermal water loss (TEWL) by 20-40%. Anti-inflammatory action through NF-κB suppression."
  },
  "glycerin": {
    ru: "Глицерин — трёхатомный спирт, классический humectant. Притягивает воду из дермы и окружающей среды через осмотический градиент. Активирует аквапорин-3 (AQP3) в кератиноцитах, улучшая транспорт воды. Стимулирует созревание корнеоцитов и формирование барьерных липидов. При концентрации >10% создаёт осмотический стресс, ускоряющий обновление барьера.",
    en: "Glycerin — trihydric alcohol, classic humectant. Attracts water from dermis and environment through osmotic gradient. Activates aquaporin-3 (AQP3) in keratinocytes, improving water transport. Stimulates corneocyte maturation and barrier lipid formation. At >10% concentration creates osmotic stress, accelerating barrier renewal."
  },
  "panthenol": {
    ru: "Пантенол (провитамин B5) — в клетках кожи конвертируется в пантотеновую кислоту, компонент кофермента A. КоА участвует в синтезе жирных кислот, холестерина и церамидов барьера. Стимулирует пролиферацию фибробластов через активацию пути MAPK/ERK. Ускоряет эпителизацию ран. Увлажняет через связывание воды (humectant). Снижает зуд через подавление Substance P.",
    en: "Panthenol (provitamin B5) — converts to pantothenic acid in skin cells, a component of coenzyme A. CoA participates in fatty acid, cholesterol, and ceramide synthesis for the barrier. Stimulates fibroblast proliferation via MAPK/ERK pathway activation. Accelerates wound epithelialization. Hydrates as a humectant. Reduces itching through Substance P suppression."
  },
  "centella asiatica": {
    ru: "Центелла содержит тритерпены: азиатикозид, мадекассозид, азиатиковую и мадекассовую кислоты. Стимулируют синтез коллагена I типа через TGF-β/Smad путь. Ускоряют ангиогенез через VEGF. Подавляют MMP-1 и MMP-3 (ферменты разрушения коллагена). Противовоспалительное действие через ингибирование NF-κB и снижение IL-1β, TNF-α. Ускоряют заживление ран через миграцию фибробластов.",
    en: "Centella contains triterpenes: asiaticoside, madecassoside, asiatic and madecassic acids. Stimulate type I collagen synthesis via TGF-β/Smad pathway. Accelerate angiogenesis via VEGF. Suppress MMP-1 and MMP-3 (collagen-degrading enzymes). Anti-inflammatory action through NF-κB inhibition and reduction of IL-1β, TNF-α. Accelerate wound healing through fibroblast migration."
  },
  "zinc pca": {
    ru: "Цинк PCA — хелатная форма цинка с пирролидонкарбоновой кислотой. Цинк — кофактор 300+ ферментов, включая супероксиддисмутазу (антиоксидант). Ингибирует 5-α-редуктазу, снижая конверсию тестостерона в ДГТ (контроль себума). Антимикробное действие через нарушение метаболизма C. acnes. Противовоспалительное через подавление NF-κB. PCA усиливает проникновение цинка и сама является увлажнителем.",
    en: "Zinc PCA — chelated zinc with pyrrolidone carboxylic acid. Zinc is a cofactor for 300+ enzymes including superoxide dismutase (antioxidant). Inhibits 5-α-reductase, reducing testosterone to DHT conversion (sebum control). Antimicrobial through disruption of C. acnes metabolism. Anti-inflammatory via NF-κB suppression. PCA enhances zinc penetration and is itself a humectant."
  },
  "caffeine": {
    ru: "Кофеин — метилксантин, ингибитор фосфодиэстеразы. Повышает уровень цАМФ в клетках, стимулируя липолиз (уменьшение отёчности). Сужает сосуды через антагонизм аденозиновых рецепторов (уменьшение тёмных кругов). Антиоксидант через нейтрализацию ROS. Защищает от UV-индуцированного фотостарения через активацию пути Nrf2. Ингибирует 5-α-редуктазу (рост волос).",
    en: "Caffeine — methylxanthine, phosphodiesterase inhibitor. Increases cAMP levels in cells, stimulating lipolysis (reducing puffiness). Constricts blood vessels through adenosine receptor antagonism (reducing dark circles). Antioxidant through ROS neutralization. Protects against UV-induced photoaging via Nrf2 pathway activation. Inhibits 5-α-reductase (hair growth)."
  },
  "alpha arbutin": {
    ru: "Альфа-арбутин — гликозилированный гидрохинон. Ингибирует тирозиназу конкурентным связыванием с активным центром фермента, блокируя конверсию тирозина в DOPA и далее в меланин. В 10 раз эффективнее бета-арбутина. Не токсичен для меланоцитов (в отличие от гидрохинона). Работает при pH 5-7. Осветляет существующую пигментацию через ускорение оборота меланинсодержащих клеток.",
    en: "Alpha-arbutin — glycosylated hydroquinone. Inhibits tyrosinase by competitive binding to the enzyme's active site, blocking conversion of tyrosine to DOPA and then to melanin. 10x more effective than beta-arbutin. Non-toxic to melanocytes (unlike hydroquinone). Works at pH 5-7. Lightens existing pigmentation through accelerated turnover of melanin-containing cells."
  },
  "azelaic acid": {
    ru: "Азелаиновая кислота — дикарбоновая кислота с 9 атомами углерода. Ингибирует тирозиназу (осветление). Антимикробное действие через нарушение синтеза белка C. acnes. Подавляет 5-α-редуктазу (контроль себума). Нормализует кератинизацию через снижение филаггрина. Противовоспалительное через подавление ROS и кателицидинов. Единственный актив, безопасный при беременности.",
    en: "Azelaic acid — dicarboxylic acid with 9 carbon atoms. Inhibits tyrosinase (brightening). Antimicrobial through disruption of C. acnes protein synthesis. Suppresses 5-α-reductase (sebum control). Normalizes keratinization through filaggrin reduction. Anti-inflammatory through ROS and cathelicidin suppression. The only active safe during pregnancy."
  },
  "lactic acid": {
    ru: "Молочная кислота (AHA) — гидроксикислота с увлажняющим действием. Отшелушивает через разрушение ионных связей в десмосомах. В отличие от гликолевой кислоты, является компонентом NMF (натурального увлажняющего фактора) кожи. Стимулирует синтез церамидов. Увеличивает толщину эпидермиса при длительном применении. Менее раздражающая благодаря большему молекулярному размеру.",
    en: "Lactic acid (AHA) — hydroxy acid with moisturizing properties. Exfoliates by breaking ionic bonds in desmosomes. Unlike glycolic acid, is a component of skin's NMF (natural moisturizing factor). Stimulates ceramide synthesis. Increases epidermal thickness with prolonged use. Less irritating due to larger molecular size."
  },
  "mandelic acid": {
    ru: "Миндальная кислота (AHA) — самая крупная молекула среди AHA, обеспечивает медленное и мягкое проникновение. Отшелушивает поверхностный слой через хелатирование кальция в десмосомах. Антимикробное действие (особенно против C. acnes) благодаря липофильности. Стимулирует неоколлагенез. Идеальна для чувствительной и тёмной кожи — минимальный риск поствоспалительной гиперпигментации.",
    en: "Mandelic acid (AHA) — largest molecule among AHAs, ensures slow and gentle penetration. Exfoliates surface layer through calcium chelation in desmosomes. Antimicrobial action (especially against C. acnes) due to lipophilicity. Stimulates neocollagenesis. Ideal for sensitive and dark skin — minimal risk of post-inflammatory hyperpigmentation."
  },
  "kojic acid": {
    ru: "Койевая кислота — продукт ферментации грибов Aspergillus. Ингибирует тирозиназу через хелатирование меди в активном центре фермента. Антиоксидант через нейтрализацию свободных радикалов. Антимикробное действие. Менее стабильна чем арбутин — окисляется на воздухе. Работает при pH 4-6. Часто комбинируется с витамином C для синергетического осветления.",
    en: "Kojic acid — fermentation product of Aspergillus fungi. Inhibits tyrosinase through copper chelation in the enzyme's active site. Antioxidant through free radical neutralization. Antimicrobial action. Less stable than arbutin — oxidizes in air. Works at pH 4-6. Often combined with vitamin C for synergistic brightening."
  },
  "tranexamic acid": {
    ru: "Транексамовая кислота — синтетический аналог лизина. Ингибирует плазмин/плазминоген в коже, снижая выработку простагландинов и арахидоновой кислоты, которые стимулируют меланоциты. Блокирует взаимодействие меланоцитов с кератиноцитами. Особенно эффективна при мелазме и поствоспалительной гиперпигментации. Работает как topically, так и системно.",
    en: "Tranexamic acid — synthetic lysine analog. Inhibits plasmin/plasminogen in skin, reducing prostaglandin and arachidonic acid production that stimulate melanocytes. Blocks melanocyte-keratinocyte interaction. Especially effective for melasma and post-inflammatory hyperpigmentation. Works both topically and systemically."
  },
  "ferulic acid": {
    ru: "Феруловая кислота — фенольный антиоксидант из растений. Стабилизирует витамины C и E, предотвращая их окисление — в комбинации C+E+ferulic эффективность антиоксидантной защиты возрастает в 8 раз. Поглощает UV-лучи (дополнительная фотозащита). Ингибирует MMP-1, защищая коллаген от деградации. Противовоспалительное через подавление NF-κB.",
    en: "Ferulic acid — phenolic antioxidant from plants. Stabilizes vitamins C and E, preventing their oxidation — in C+E+ferulic combination, antioxidant protection efficiency increases 8x. Absorbs UV rays (additional photoprotection). Inhibits MMP-1, protecting collagen from degradation. Anti-inflammatory through NF-κB suppression."
  },
  "resveratrol": {
    ru: "Ресвератрол — стильбеновый полифенол из винограда. Активирует сиртуин SIRT1 (ген долголетия), замедляющий клеточное старение. Мощный антиоксидант — нейтрализует ROS и RNS. Ингибирует COX-1/COX-2 (противовоспалительное). Подавляет тирозиназу (осветление). Ингибирует MMP-1 и MMP-9. Активирует Nrf2 путь — усиление эндогенной антиоксидантной защиты.",
    en: "Resveratrol — stilbene polyphenol from grapes. Activates sirtuin SIRT1 (longevity gene), slowing cellular aging. Powerful antioxidant — neutralizes ROS and RNS. Inhibits COX-1/COX-2 (anti-inflammatory). Suppresses tyrosinase (brightening). Inhibits MMP-1 and MMP-9. Activates Nrf2 pathway — boosting endogenous antioxidant defense."
  },
  "ubiquinone": {
    ru: "Коэнзим Q10 (убихинон) — липофильный антиоксидант, компонент электрон-транспортной цепи митохондрий. Генерирует ATP — энергию для клеточных процессов. Нейтрализует липидные пероксидные радикалы в клеточных мембранах. Концентрация в коже снижается с возрастом на 50% к 40 годам. Topical применение восстанавливает уровень, снижая глубину морщин на 25% за 5 месяцев.",
    en: "Coenzyme Q10 (ubiquinone) — lipophilic antioxidant, component of mitochondrial electron transport chain. Generates ATP — energy for cellular processes. Neutralizes lipid peroxyl radicals in cell membranes. Skin concentration decreases by 50% by age 40. Topical application restores levels, reducing wrinkle depth by 25% over 5 months."
  },
  "allantoin": {
    ru: "Аллантоин — продукт окисления мочевой кислоты. Кератолитик — мягко отшелушивает ороговевшие клетки через растворение межклеточного матрикса. Стимулирует пролиферацию кератиноцитов и фибробластов. Ускоряет эпителизацию ран. Успокаивает через снижение раздражения. Увеличивает гидратацию рогового слоя. Часто комбинируется с пантенолом для синергетического заживления.",
    en: "Allantoin — oxidation product of uric acid. Keratolytic — gently exfoliates dead cells by dissolving intercellular matrix. Stimulates keratinocyte and fibroblast proliferation. Accelerates wound epithelialization. Soothes by reducing irritation. Increases stratum corneum hydration. Often combined with panthenol for synergistic healing."
  },
  "urea": {
    ru: "Мочевина — компонент NMF кожи (натуральный увлажняющий фактор). При 5-10% — humectant, притягивает воду в роговой слой. При 10-20% — кератолитик, разрушает водородные связи в кератине (лечение гиперкератоза). При 40% — сильное отшелушивающее (лечение мозолей). Усиливает проникновение других активов. Антимикробное действие. Снижает зуд через увлажнение.",
    en: "Urea — component of skin's NMF (natural moisturizing factor). At 5-10% — humectant, attracts water to stratum corneum. At 10-20% — keratolytic, breaks hydrogen bonds in keratin (hyperkeratosis treatment). At 40% — strong exfoliant (callus treatment). Enhances penetration of other actives. Antimicrobial action. Reduces itching through hydration."
  },
  "squalane": {
    ru: "Сквалан — гидрогенизированная форма сквалена, собственного липида кожи (12% себума). Некомедогенный эмолент. Восстанавливает липидный барьер, снижая TEWL. Антиоксидант — защищает от перекисного окисления липидов. Не окисляется в отличие от сквалена. Биосовместим — кожа распознаёт его как собственный компонент. Успокаивает через снижение воспаления.",
    en: "Squalane — hydrogenated form of squalene, skin's own lipid (12% of sebum). Non-comedogenic emollient. Restores lipid barrier, reducing TEWL. Antioxidant — protects against lipid peroxidation. Doesn't oxidize unlike squalene. Biocompatible — skin recognizes it as its own component. Soothes through inflammation reduction."
  },
  "tea tree oil": {
    ru: "Масло чайного дерева — эфирное масло Melaleuca alternifolia. Основной актив — терпинен-4-ол (40%). Антимикробное через разрушение клеточной мембраны бактерий и грибков. Противовоспалительное через подавление TNF-α, IL-1β, PGE2. При акне эффективность сравнима с 5% бензоилпероксидом, но с меньшим раздражением. Комедолитическое действие.",
    en: "Tea tree oil — essential oil of Melaleuca alternifolia. Main active — terpinen-4-ol (40%). Antimicrobial through bacterial and fungal cell membrane disruption. Anti-inflammatory through suppression of TNF-α, IL-1β, PGE2. For acne, efficacy comparable to 5% benzoyl peroxide but with less irritation. Comedolytic action."
  },
  "bakuchiol": {
    ru: "Бакучиол — меротерпеноид из семян Psoralea corylifolia. Активирует те же гены что и ретинол (коллаген I, III, IV, эластин) через рецепторы RAR, но без раздражения. Антиоксидант. Антибактериальное против C. acnes. Ингибирует тирозиназу. Не повышает фоточувствительность. Безопасен при беременности — ключевое отличие от ретинола.",
    en: "Bakuchiol — meroterpene from Psoralea corylifolia seeds. Activates same genes as retinol (collagen I, III, IV, elastin) via RAR receptors, but without irritation. Antioxidant. Antibacterial against C. acnes. Inhibits tyrosinase. Doesn't increase photosensitivity. Safe during pregnancy — key difference from retinol."
  },
  "copper peptide": {
    ru: "Медный трипептид-1 (GHK-Cu) — комплекс глицил-L-гистидил-L-лизина с медью. Стимулирует синтез коллагена, эластина, гликозаминогликанов. Активирует металлопротеиназы для ремоделирования матрикса. Антиоксидант через SOD-подобную активность. Противовоспалительное через подавление TGF-β1. Ускоряет заживление ран через ангиогенез и миграцию фибробластов.",
    en: "Copper tripeptide-1 (GHK-Cu) — glycyl-L-histidyl-L-lysine complex with copper. Stimulates collagen, elastin, glycosaminoglycan synthesis. Activates metalloproteinases for matrix remodeling. Antioxidant through SOD-like activity. Anti-inflammatory through TGF-β1 suppression. Accelerates wound healing through angiogenesis and fibroblast migration."
  },
  "snail mucin": {
    ru: "Муцин улитки — секрет содержит гликопротеины, гиалуроновую кислоту, гликолевую кислоту, пептиды, цинк, медь. Гликопротеины стимулируют пролиферацию фибробластов и синтез коллагена. Гиалуроновая кислота увлажняет. Гликолевая кислота мягко отшелушивает. Антимикробные пептиды защищают от патогенов. Аллантоин ускоряет заживление. Уникальная комбинация активных в одном ингредиенте.",
    en: "Snail mucin — secretion containing glycoproteins, hyaluronic acid, glycolic acid, peptides, zinc, copper. Glycoproteins stimulate fibroblast proliferation and collagen synthesis. Hyaluronic acid hydrates. Glycolic acid gently exfoliates. Antimicrobial peptides protect against pathogens. Allantoin accelerates healing. Unique combination of actives in one ingredient."
  }
};

let updated = 0;
for (const [key, mechs] of Object.entries(mechanisms)) {
  if (data[key]) {
    if (!data[key].mechanismRu) {
      data[key].mechanismRu = mechs.ru;
      data[key].mechanismEn = mechs.en;
      updated++;
      console.log(`✅ ${key}`);
    } else {
      console.log(`⏭️  ${key} (already has mechanism)`);
    }
  } else {
    console.log(`❌ ${key} (not found in database)`);
  }
}

writeFileSync(path, JSON.stringify(data, null, 2), 'utf8');
console.log(`\nUpdated ${updated} ingredients with mechanism fields.`);
