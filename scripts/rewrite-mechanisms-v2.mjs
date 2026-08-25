/**
 * Rewrite ALL mechanism descriptions — clear, factual, no analogies.
 * Format: what it is → what group → what it does → how → why it matters.
 * Plus expand coverage to 80+ ingredients.
 * Run: node scripts/rewrite-mechanisms-v2.mjs
 */
import { readFileSync, writeFileSync } from 'fs';

const path = 'src/data/ingredient-knowledge.json';
const data = JSON.parse(readFileSync(path, 'utf8'));

const mechanisms = {
  // ═══════════════════════════════════════════════════════════════
  // VITAMINS & ACTIVES
  // ═══════════════════════════════════════════════════════════════

  "pdrn": {
    ru: "PDRN (полидезоксирибонуклеотид) — это фрагменты ДНК, которые получают из молок лосося. Молекулы PDRN по структуре близки к человеческой ДНК, поэтому кожа хорошо их воспринимает. Попадая на кожу, PDRN запускает процессы восстановления: стимулирует клетки производить коллаген, ускоряет заживление повреждений, снижает воспаление. Применяется в корейской косметике и в косметологии — в мезотерапии и биоревитализации.",
    en: "PDRN (polydeoxyribonucleotide) — fragments of DNA derived from salmon milt. PDRN molecules are structurally close to human DNA, so skin absorbs them well. Once on skin, PDRN triggers repair processes: stimulates cells to produce collagen, accelerates healing of damage, reduces inflammation. Used in Korean cosmetics and cosmetology — in mesotherapy and biorevitalization."
  },
  "niacinamide": {
    ru: "Ниацинамид — это витамин B3, водорастворимое вещество. Одно из самых изученных действующих веществ в косметике. Работает сразу в нескольких направлениях: осветляет пигментные пятна, блокируя перенос пигмента из клеток-меланоцитов в клетки кожи; укрепляет защитный барьер, стимулируя выработку церамидов; снижает выработку кожного сала; снимает воспаление. Подходит всем типам кожи. Рабочая концентрация — 2-10%, оптимальная — 5%.",
    en: "Niacinamide is vitamin B3, a water-soluble compound. One of the most studied active ingredients in cosmetics. Works in several directions simultaneously: lightens dark spots by blocking pigment transfer from melanocytes to skin cells; strengthens the protective barrier by stimulating ceramide production; reduces sebum output; relieves inflammation. Suits all skin types. Working concentration 2-10%, optimal 5%."
  },
  "vitamin c": {
    ru: "Витамин C (L-аскорбиновая кислота) — водорастворимый антиоксидант. Нейтрализует свободные радикалы, которые образуются под действием солнца и загрязнения и разрушают коллаген. Участвует в синтезе коллагена — без него коллагеновые волокна получаются нестабильными. Блокирует фермент тирозиназу, который отвечает за выработку пигмента, поэтому осветляет кожу. Нестабилен — быстро разрушается на свету и при контакте с воздухом, поэтому средства хранят в тёмных флаконах.",
    en: "Vitamin C (L-ascorbic acid) — water-soluble antioxidant. Neutralizes free radicals formed by sun and pollution that destroy collagen. Participates in collagen synthesis — without it, collagen fibers are unstable. Blocks tyrosinase, the enzyme responsible for pigment production, so it brightens skin. Unstable — quickly degrades in light and air, so products are stored in dark bottles."
  },
  "hyaluronic acid": {
    ru: "Гиалуроновая кислота — вещество, которое естественно присутствует в коже и отвечает за удержание влаги. Одна молекула способна удержать количество воды, в 1000 раз превышающее её собственный вес. В косметике используют гиалуроновую кислоту разного молекулярного веса: крупная остаётся на поверхности и создаёт увлажняющий слой, мелкая проникает глубже и подаёт клеткам сигнал производить собственную гиалуроновую кислоту. С возрастом её количество в коже снижается, поэтому дополнительное внесение помогает компенсировать потерю.",
    en: "Hyaluronic acid — a substance naturally present in skin that holds moisture. One molecule can hold water weighing 1000 times more than itself. Cosmetics use HA of different molecular weights: large stays on the surface creating a moisturizing layer, small penetrates deeper and signals cells to produce their own HA. Its amount in skin decreases with age, so topical application helps compensate for the loss."
  },
  "retinol": {
    ru: "Ретинол — это форма витамина A, жирорастворимое вещество. Самое изученное антивозрастное средство в косметике. Попадая в кожу, ретинол превращается в ретиноевую кислоту, которая связывается с рецепторами в клетках и меняет их поведение: ускоряет обновление клеток (с 28 дней до 14-21), стимулирует выработку коллагена, нормализует пигментацию, снижает активность сальных желёз. При первом использовании вызывает шелушение и покраснение — это нормальная реакция адаптации, проходит за 2-6 недель. Повышает чувствительность к солнцу, поэтому обязателен SPF. Не применяется при беременности.",
    en: "Retinol is a form of vitamin A, a fat-soluble compound. The most studied anti-aging ingredient in cosmetics. Once in skin, retinol converts to retinoic acid, which binds to cell receptors and changes their behavior: accelerates cell renewal (from 28 days to 14-21), stimulates collagen production, normalizes pigmentation, reduces sebaceous gland activity. Initial use causes flaking and redness — normal adaptation response, passes in 2-6 weeks. Increases sun sensitivity, so SPF is mandatory. Not used during pregnancy."
  },
  "salicylic acid": {
    ru: "Салициловая кислота (BHA, бета-гидроксикислота) — жирорастворимая кислота, которая способна проникать внутрь пор, заполненных кожным салом. Растворяет связи между омертвевшими клетками, очищает поры от себума и загрязнений, снимает воспаление, подавляет рост бактерий акне. Благодаря жирорастворимости работает там, где водорастворимые кислоты (AHA) не достают — внутри пор. Эффективна при чёрных точках, жирной коже, акне. Может сушить, поэтому начинают с низкой концентрации 0.5-2%.",
    en: "Salicylic acid (BHA, beta-hydroxy acid) — fat-soluble acid that can penetrate inside sebum-filled pores. Dissolves bonds between dead cells, clears pores of sebum and debris, reduces inflammation, suppresses acne bacteria growth. Thanks to fat solubility, works where water-soluble acids (AHA) can't reach — inside pores. Effective for blackheads, oily skin, acne. Can dry, so start with low concentration 0.5-2%."
  },
  "glycolic acid": {
    ru: "Гликолевая кислота (AHA, альфа-гидроксикислота) — кислота с самой маленькой молекулой среди всех AHA. Маленький размер позволяет ей проникать глубже других кислот. Работает на поверхности кожи: ослабляет связи между омертвевшими клетками рогового слоя, ускоряет их отшелушивание. В более глубоких слоях стимулирует фибробласты производить коллаген и гиалуроновую кислоту. Результат — более гладкая, ровная, сияющая кожа. Может раздражать чувствительную кожу из-за глубокого проникновения.",
    en: "Glycolic acid (AHA, alpha-hydroxy acid) — acid with the smallest molecule among all AHAs. Small size allows deeper penetration than other acids. Works on skin surface: weakens bonds between dead cells of the stratum corneum, accelerates their exfoliation. In deeper layers, stimulates fibroblasts to produce collagen and hyaluronic acid. Result — smoother, more even, glowing skin. Can irritate sensitive skin due to deep penetration."
  },
  "peptides": {
    ru: "Пептиды — короткие цепочки аминокислот, из которых состоят белки. В косметике используются пептиды трёх типов. Сигнальные пептиды (матриксил, пентапептид-4) связываются с рецепторами клеток и дают команду производить коллаген и эластин. Пептиды-нейротрансмиттеры (аргирелин, гексапептид-8) блокируют передачу нервного сигнала к мышцам, за счёт чего мимические морщины становятся менее выраженными. Пептиды-переносчики (медный пептид) доставляют микроэлементы к ферментам, которые отвечают за восстановление кожи.",
    en: "Peptides — short chains of amino acids that make up proteins. Cosmetics use three types of peptides. Signal peptides (Matrixyl, pentapeptide-4) bind to cell receptors and command collagen and elastin production. Neurotransmitter peptides (Argireline, hexapeptide-8) block nerve signal transmission to muscles, making expression lines less pronounced. Carrier peptides (copper peptide) deliver trace elements to enzymes responsible for skin repair."
  },
  "ceramide np": {
    ru: "Церамиды — класс липидов (жиров), которые составляют около 50% защитного барьера рогового слоя кожи. Вместе с холестерином и жирными кислотами образуют плотную структуру, которая не пропускает внутрь раздражители и не выпускает влагу. Когда церамидов мало — от возраста, сухого климата, агрессивного очищения — барьер нарушается: кожа теряет влагу, краснеет, шелушится, становится чувствительной. Нанесение церамидов восстанавливает эту структуру. Особенно важны при сухой коже, экземе, атопическом дерматите.",
    en: "Ceramides — a class of lipids (fats) making up about 50% of the stratum corneum's protective barrier. Together with cholesterol and fatty acids, they form a dense structure that keeps irritants out and moisture in. When ceramides are low — from age, dry climate, harsh cleansing — the barrier breaks: skin loses moisture, reddens, flakes, becomes sensitive. Applying ceramides restores this structure. Especially important for dry skin, eczema, atopic dermatitis."
  },
  "glycerin": {
    ru: "Глицерин — трёхатомный спирт, один из самых простых и эффективных увлажнителей. Притягивает воду из окружающей среды и из глубоких слоёв кожи к поверхности, за счёт чего кожа остаётся увлажнённой. Входит в состав натурального увлажняющего фактора кожи. Безопасен, подходит всем типам кожи, не вызывает раздражения. В очень сухом климате (влажность ниже 30%) может работать менее эффективно, так как не может притянуть воду из воздуха.",
    en: "Glycerin — a trihydric alcohol, one of the simplest and most effective moisturizers. Attracts water from the environment and from deep skin layers to the surface, keeping skin hydrated. Part of skin's natural moisturizing factor. Safe, suits all skin types, doesn't cause irritation. In very dry climates (humidity below 30%) may work less effectively since it can't pull water from air."
  },
  "panthenol": {
    ru: "Пантенол (провитамин B5) — вещество, которое в коже превращается в пантотеновую кислоту, необходимую для синтеза жирных кислот и холестерина — компонентов защитного барьера. Ускоряет деление клеток кожи, за счёт чего быстрее заживают повреждения. Связывает воду и удерживает её в роговом слое. Снимает зуд и раздражение. Безопасен для всех, включая младенцев. Часто применяется в средствах после бритья, от ожогов, для чувствительной кожи.",
    en: "Panthenol (provitamin B5) — a substance that converts to pantothenic acid in skin, necessary for synthesis of fatty acids and cholesterol — components of the protective barrier. Accelerates skin cell division, so damage heals faster. Binds water and retains it in the stratum corneum. Relieves itching and irritation. Safe for everyone, including babies. Often used in after-shave products, burn treatments, sensitive skin products."
  },
  "centella asiatica": {
    ru: "Центелла азиатская (тигровая трава, Cica) — растение, активные вещества которого называются тритерпенами: азиатикозид, мадекассозид, азиатиковая и мадекассовая кислоты. Эти вещества стимулируют клетки кожи производить коллаген, ускоряют образование новых кровеносных сосудов, подавляют ферменты, разрушающие коллаген, и снижают воспаление. Применяется при повреждениях кожи, после косметических процедур, при акне и чувствительности.",
    en: "Centella asiatica (tiger grass, Cica) — a plant whose active compounds are triterpenes: asiaticoside, madecassoside, asiatic and madecassic acids. These compounds stimulate skin cells to produce collagen, accelerate formation of new blood vessels, suppress collagen-destroying enzymes, and reduce inflammation. Used for skin damage, after cosmetic procedures, for acne and sensitivity."
  },
  "zinc pca": {
    ru: "Zinc PCA — соединение цинка с пирролидонкарбоновой кислотой (PCA). Цинк участвует в работе более 300 ферментов в организме, в коже он контролирует выработку себума, подавляет рост бактерий акне и снимает воспаление. PCA — природный компонент увлажняющего фактора кожи, помогает цинку проникать в кожу и сам удерживает влагу. Вместе они снижают жирный блеск и количество высыпаний, не пересушивая кожу.",
    en: "Zinc PCA — a compound of zinc with pyrrolidone carboxylic acid (PCA). Zinc participates in over 300 enzymes in the body; in skin it controls sebum production, suppresses acne bacteria growth, and reduces inflammation. PCA is a natural component of skin's moisturizing factor, helps zinc penetrate skin and retains moisture on its own. Together they reduce oily shine and breakouts without drying skin."
  },
  "caffeine": {
    ru: "Кофеин — алкалоид, стимулятор. В косметике сужает кровеносные сосуды, за счёт чего уменьшается отёчность и тёмные круги под глазами. Ускоряет вывод лишней жидкости из тканей (лимфодренажный эффект). Нейтрализует свободные радикалы. Защищает клетки от повреждения ультрафиолетом. Эффект временный — несколько часов, поэтому средства с кофеином используют регулярно. Часто встречается в кремах для зоны вокруг глаз и антицеллюлитных средствах.",
    en: "Caffeine — an alkaloid stimulant. In cosmetics, constricts blood vessels, reducing puffiness and dark circles under eyes. Accelerates fluid drainage from tissues (lymphatic drainage effect). Neutralizes free radicals. Protects cells from UV damage. Effect is temporary — several hours, so caffeine products are used regularly. Often found in eye creams and anti-cellulite products."
  },
  "alpha arbutin": {
    ru: "Альфа-арбутин — вещество растительного происхождения, получают из толокнянки, груши, шелковицы. Блокирует фермент тирозиназу, который отвечает за производство пигмента меланина. За счёт этого осветляет пигментные пятна, веснушки, потемнения после акне. В 10 раз эффективнее бета-арбутина. Не токсичен для клеток кожи, в отличие от гидрохинона. Результат появляется через 6-12 недель регулярного использования.",
    en: "Alpha-arbutin — a plant-derived compound, obtained from bearberry, pear, mulberry. Blocks tyrosinase, the enzyme responsible for melanin production. This lightens dark spots, freckles, post-acne marks. 10 times more effective than beta-arbutin. Non-toxic to skin cells, unlike hydroquinone. Results appear after 6-12 weeks of regular use."
  },
  "azelaic acid": {
    ru: "Азелаиновая кислота — дикарбоновая кислота, которую производят дрожжи Malassezia, живущие на коже. В косметике и медицине применяется в концентрации 10-20%. Блокирует тирозиназу (осветляет пигмент), подавляет рост бактерий акне, снижает выработку кожного сала, нормализует ороговение пор, снимает воспаление. Единственное действующее вещество от акне и пигментации, безопасное при беременности. Работает при розацеа — уменьшает красноту.",
    en: "Azelaic acid — a dicarboxylic acid produced by Malassezia yeast living on skin. Used in cosmetics and medicine at 10-20% concentration. Blocks tyrosinase (brightens pigment), suppresses acne bacteria growth, reduces sebum production, normalizes pore keratinization, reduces inflammation. The only acne and pigmentation active safe during pregnancy. Works for rosacea — reduces redness."
  },
  "lactic acid": {
    ru: "Молочная кислота (AHA) — альфа-гидроксикислота, которая естественно присутствует в коже как часть натурального увлажняющего фактора. Отшелушивает омертвевшие клетки, ослабляя связи между ними. В отличие от гликолевой кислоты, имеет больший молекулярный размер, поэтому проникает медленнее и действует мягче. Одновременно притягивает влагу в роговой слой. Стимулирует выработку церамидов. Подходит для сухой и чувствительной кожи, для новичков в кислотах.",
    en: "Lactic acid (AHA) — an alpha-hydroxy acid naturally present in skin as part of the natural moisturizing factor. Exfoliates dead cells by weakening bonds between them. Unlike glycolic acid, has larger molecular size, so penetrates slower and acts more gently. Simultaneously attracts moisture to the stratum corneum. Stimulates ceramide production. Suits dry and sensitive skin, acid beginners."
  },
  "mandelic acid": {
    ru: "Миндальная кислота (AHA) — альфа-гидроксикислота с самой крупной молекулой среди AHA. Крупный размер означает медленное проникновение и мягкое действие. Жирорастворима, поэтому эффективна против бактерий акне внутри пор. Не вызывает поствоспалительной пигментации, что делает её подходящей для тёмных оттенков кожи. Хороший вариант для первого знакомства с кислотами и для чувствительной кожи.",
    en: "Mandelic acid (AHA) — alpha-hydroxy acid with the largest molecule among AHAs. Large size means slow penetration and gentle action. Fat-soluble, so effective against acne bacteria inside pores. Doesn't cause post-inflammatory pigmentation, making it suitable for darker skin tones. Good option for first acid experience and sensitive skin."
  },
  "kojic acid": {
    ru: "Койевая кислота — вещество, которое производят грибы рода Aspergillus. Блокирует фермент тирозиназу, связывая медь в его активном центре — без меди фермент не может производить пигмент. Осветляет пигментные пятна, веснушки, мелазму. Менее стабильна, чем другие осветлители — разрушается на свету и при контакте с воздухом. Может вызывать раздражение у чувствительной кожи. Часто используется в комбинации с другими осветляющими веществами.",
    en: "Kojic acid — a compound produced by Aspergillus fungi. Blocks tyrosinase by binding copper in its active site — without copper, the enzyme can't produce pigment. Lightens dark spots, freckles, melasma. Less stable than other brighteners — degrades in light and air. Can irritate sensitive skin. Often used in combination with other brightening agents."
  },
  "tranexamic acid": {
    ru: "Транексамовая кислота — синтетическое вещество, изначально разработанное как лекарство для остановки кровотечений. В дерматологии применяется для лечения пигментации, особенно мелазмы. Блокирует взаимодействие между пигментными клетками и кератиноцитами, снижая выработку меланина. Эффективна там, где другие осветлители не справляются — при гормональной пигментации и стойких пятнах после воспаления. Работает как при наружном нанесении, так и при приёме внутрь.",
    en: "Tranexamic acid — a synthetic compound originally developed as a medication to stop bleeding. In dermatology, used to treat pigmentation, especially melasma. Blocks interaction between pigment cells and keratinocytes, reducing melanin production. Effective where other brighteners fail — for hormonal pigmentation and stubborn post-inflammatory marks. Works both topically and orally."
  },
  "ferulic acid": {
    ru: "Феруловая кислота — антиоксидант, который содержится в клеточных стенках растений: риса, овса, пшеницы. Нейтрализует свободные радикалы. Главная особенность — стабилизирует витамины C и E, не давая им быстро разрушаться. Комбинация витамина C, витамина E и феруловой кислоты защищает кожу от окисления в 8 раз эффективнее, чем каждый компонент по отдельности. Поглощает часть ультрафиолетового излучения, дополняя действие SPF.",
    en: "Ferulic acid — an antioxidant found in plant cell walls: rice, oats, wheat. Neutralizes free radicals. Key feature — stabilizes vitamins C and E, preventing their rapid degradation. The combination of vitamin C, vitamin E, and ferulic acid protects skin from oxidation 8 times more effectively than each component alone. Absorbs some UV radiation, complementing SPF."
  },
  "resveratrol": {
    ru: "Ресвератрол — полифенол, который содержится в кожуре красного винограда, ягодах, арахисе. Активирует белок сиртуин SIRT1, который замедляет процессы клеточного старения. Нейтрализует свободные радикалы. Подавляет ферменты, разрушающие коллаген. Снижает воспаление. Нестабилен в косметических формулах — быстро окисляется. Ищут средства в непрозрачной упаковке с дозатором.",
    en: "Resveratrol — a polyphenol found in red grape skin, berries, peanuts. Activates sirtuin SIRT1 protein, which slows cellular aging processes. Neutralizes free radicals. Suppresses collagen-destroying enzymes. Reduces inflammation. Unstable in cosmetic formulas — oxidizes quickly. Look for products in opaque packaging with a pump."
  },
  "ubiquinone": {
    ru: "Коэнзим Q10 (убихинон) — жирорастворимое вещество, которое присутствует в каждой клетке организма. Находится в митохондриях и участвует в выработке клеточной энергии (ATP). В коже работает как антиоксидант — защищает липиды клеточных мембран от окисления. После 30 лет уровень Q10 в коже снижается примерно на 25% каждые 10 лет. Наружное применение компенсирует потерю: исследования показывают уменьшение глубины морщин при регулярном использовании.",
    en: "Coenzyme Q10 (ubiquinone) — a fat-soluble compound present in every cell of the body. Located in mitochondria and participates in cellular energy (ATP) production. In skin, works as an antioxidant — protects cell membrane lipids from oxidation. After age 30, Q10 levels in skin drop by about 25% every 10 years. Topical application compensates for the loss: studies show wrinkle depth reduction with regular use."
  },
  "allantoin": {
    ru: "Аллантоин — вещество, которое получают из корня окопника или синтезируют из мочевой кислоты. Мягко растворяет ороговевшие клетки, ускоряет обновление кожи, стимулирует заживление повреждений. Снимает раздражение и зуд. Увеличивает содержание воды в роговом слое. Часто сочетается с пантенолом для усиления восстанавливающего эффекта. Безопасен, применяется в детской косметике и средствах после бритья.",
    en: "Allantoin — a compound derived from comfrey root or synthesized from uric acid. Gently dissolves keratinized cells, accelerates skin renewal, stimulates healing of damage. Relieves irritation and itching. Increases water content in the stratum corneum. Often combined with panthenol to enhance the restorative effect. Safe, used in baby cosmetics and after-shave products."
  },
  "urea": {
    ru: "Мочевина (карбамид) — вещество, которое естественно содержится в коже в составе натурального увлажняющего фактора. Действие зависит от концентрации: до 10% — увлажняет, притягивая воду в роговой слой; 10-20% — мягко отшелушивает огрубевшую кожу; 40% — сильно размягчает мозоли и натоптыши. Усиливает проникновение других веществ через кожу. Антимикробное действие. Снижает зуд. Может пощипывать при нанесении на повреждённую кожу.",
    en: "Urea (carbamide) — a substance naturally found in skin as part of the natural moisturizing factor. Action depends on concentration: up to 10% — moisturizes by attracting water to the stratum corneum; 10-20% — gently exfoliates rough skin; 40% — strongly softens calluses and corns. Enhances penetration of other substances through skin. Antimicrobial action. Reduces itching. May sting on damaged skin."
  },
  "squalane": {
    ru: "Сквалан — насыщенная (стабилизированная) форма сквалена, липида, который составляет 12% человеческого кожного сала. Некомедогенный — не забивает поры. Не окисляется, в отличие от сквалена, поэтому дольше хранится. Восстанавливает липидный барьер, снижает потерю влаги. По текстуре лёгкий, не жирный, быстро впитывается. Подходит всем типам кожи, особенно обезвоженной жирной. Часто получают из оливок или сахарного тростника.",
    en: "Squalane — the saturated (stabilized) form of squalene, a lipid that makes up 12% of human sebum. Non-comedogenic — doesn't clog pores. Doesn't oxidize, unlike squalene, so has longer shelf life. Restores the lipid barrier, reduces moisture loss. Light texture, not greasy, absorbs quickly. Suits all skin types, especially dehydrated oily skin. Often derived from olives or sugarcane."
  },
  "tea tree oil": {
    ru: "Масло чайного дерева — эфирное масло из листьев австралийского дерева Melaleuca alternifolia. Главный активный компонент — терпинен-4-ол (около 40%). Разрушает мембраны бактерий и грибков, за счёт чего подавляет их рост. Снижает воспаление. По эффективности при лёгком и среднем акне сопоставимо с 5% бензоилпероксидом, но вызывает меньше сухости и раздражения. Может раздражать чувствительную кожу. Всегда применяется в разбавленном виде.",
    en: "Tea tree oil — essential oil from leaves of the Australian tree Melaleuca alternifolia. Main active compound — terpinen-4-ol (about 40%). Destroys bacterial and fungal membranes, suppressing their growth. Reduces inflammation. For mild to moderate acne, comparable in efficacy to 5% benzoyl peroxide but causes less dryness and irritation. Can irritate sensitive skin. Always used diluted."
  },
  "bakuchiol": {
    ru: "Бакучиол — вещество, которое выделяют из семян и листьев растения Psoralea corylifolia. Действует через те же рецепторы (RAR), что и ретинол: стимулирует выработку коллагена, ускоряет обновление клеток, выравнивает пигментацию. При этом не вызывает шелушения, покраснения и чувствительности к солнцу. Можно применять утром. Безопасен при беременности. Изучен меньше ретинола, но существующие данные показывают сопоставимую эффективность при лучшей переносимости.",
    en: "Bakuchiol — a compound extracted from seeds and leaves of Psoralea corylifolia. Acts through the same receptors (RAR) as retinol: stimulates collagen production, accelerates cell renewal, evens pigmentation. Does not cause flaking, redness, or sun sensitivity. Can be used in the morning. Safe during pregnancy. Less studied than retinol, but existing data shows comparable efficacy with better tolerability."
  },
  "copper peptide": {
    ru: "Медный пептид (GHK-Cu) — комплекс из трёх аминокислот (глицин, гистидин, лизин) с атомом меди. Медь необходима для работы ферментов, которые строят коллаген, эластин и гликозаминогликаны. Пептид доставляет медь к этим ферментам. Подавляет ферменты, разрушающие коллаген. Ускоряет заживление ран. Стимулирует образование новых кровеносных сосудов. Антиоксидантное действие. Применяется в средствах для возрастной кожи и после процедур.",
    en: "Copper peptide (GHK-Cu) — a complex of three amino acids (glycine, histidine, lysine) with a copper atom. Copper is necessary for enzymes that build collagen, elastin, and glycosaminoglycans. The peptide delivers copper to these enzymes. Suppresses collagen-destroying enzymes. Accelerates wound healing. Stimulates new blood vessel formation. Antioxidant action. Used in mature skin and post-procedure products."
  },
  "snail mucin": {
    ru: "Муцин улитки — secretion (слизь), которую выделяют улитки. Содержит комплекс веществ: гиалуроновую кислоту (увлажняет), гликолевую кислоту (мягко отшелушивает), пептиды (стимулируют коллаген), аллантоин (успокаивает и заживляет), антимикробные пептиды (защищают), цинк и медь (участвуют в восстановлении). За счёт такого состава одновременно увлажняет, ускоряет обновление, успокаивает и защищает. Популярен в корейской косметике.",
    en: "Snail mucin — secretion (slime) produced by snails. Contains a complex of substances: hyaluronic acid (hydrates), glycolic acid (gently exfoliates), peptides (stimulate collagen), allantoin (soothes and heals), antimicrobial peptides (protect), zinc and copper (participate in repair). Due to this composition, simultaneously hydrates, accelerates renewal, soothes, and protects. Popular in Korean cosmetics."
  },

  // ══════════════════════════════════════════════════════════════
  // SURFACTANTS (ПАВ)
  // ═══════════════════════════════════════════════════════════════

  "sodium lauryl sulfate": {
    ru: "SLS (лаурилсульфат натрия) — синтетическое поверхностно-активное вещество, один из самых распространённых компонентов в моющих средствах. Хорошо очищает и создаёт обильную пену. При этом агрессивно воздействует на кожу: разрушает липидный барьер рогового слоя, вызывает сухость, стянутость и раздражение. В шампунях может сушить волосы и кожу головы. Для очищения лица не рекомендуется, особенно при сухой и чувствительной коже. Допустим в средствах для тела, которые смываются водой.",
    en: "SLS (sodium lauryl sulfate) — a synthetic surfactant, one of the most common ingredients in cleansing products. Cleans well and creates abundant foam. At the same time, aggressively affects skin: destroys the stratum corneum's lipid barrier, causes dryness, tightness, and irritation. In shampoos, can dry hair and scalp. Not recommended for facial cleansing, especially for dry and sensitive skin. Acceptable in rinse-off body products."
  },
  "sodium laureth sulfate": {
    ru: "SLES (лауретсульфат натрия) — поверхностно-активное вещество, полученное этоксилированием SLS. Молекула крупнее, чем у SLS, поэтому проникает в кожу меньше и раздражает слабее. Всё ещё достаточно агрессивное очищающее вещество. Используется в большинстве массовых шампуней, гелей для душа, пенок для умывания. Для нормальной кожи тела приемлем. Для лица, сухой и чувствительной кожи лучше выбирать более мягкие ПАВ.",
    en: "SLES (sodium laureth sulfate) — a surfactant produced by ethoxylation of SLS. The molecule is larger than SLS, so penetrates skin less and irritates less. Still quite an aggressive cleansing agent. Used in most mass-market shampoos, shower gels, facial foams. Acceptable for normal body skin. For face, dry and sensitive skin, gentler surfactants are preferable."
  },
  "cocamidopropyl betaine": {
    ru: "Кокамидопропилбетаин — амфотерное поверхностно-активное вещество, которое получают из кокосового масла. Одно из самых мягких очищающих веществ. Не разрушает защитный барьер кожи, не вызывает сухости, редко вызывает раздражение. Применяется в средствах для чувствительной кожи и в детских продуктах. Часто комбинируется с более агрессивными ПАВ (SLS, SLES) для снижения их раздражающего действия.",
    en: "Cocamidopropyl betaine — an amphoteric surfactant derived from coconut oil. One of the gentlest cleansing agents. Doesn't destroy the skin's protective barrier, doesn't cause dryness, rarely causes irritation. Used in sensitive skin products and baby products. Often combined with more aggressive surfactants (SLS, SLES) to reduce their irritating effect."
  },
  "decyl glucoside": {
    ru: "Децил глюкозид — неионогенное поверхностно-активное вещество, которое получают из глюкозы и жирных спиртов растительного происхождения. Один из самых мягких ПАВ. Не раздражает кожу и глаза, не нарушает барьерную функцию. Разрешён в органической и натуральной косметике. Подходит для чувствительной кожи, младенцев, людей с атопическим дерматитом. Очищает деликатно, пена умеренная.",
    en: "Decyl glucoside — a nonionic surfactant derived from glucose and plant-based fatty alcohols. One of the gentlest surfactants. Doesn't irritate skin and eyes, doesn't disrupt barrier function. Approved in organic and natural cosmetics. Suits sensitive skin, babies, people with atopic dermatitis. Cleanses delicately, moderate foam."
  },
  "sodium cocoyl isethionate": {
    ru: "Sodium cocoyl isethionate (SCI) — мягкое анионное поверхностно-активное вещество из кокосового масла. Создаёт густую кремовую пену. Не раздражает кожу, не нарушает барьер. pH нейтральный или слабокислый, что соответствует коже. Часто используется в твердых шампунях и мягких очищающих средствах. Хорошая альтернатива SLS для тех, кто хочет эффективное, но деликатное очищение.",
    en: "Sodium cocoyl isethionate (SCI) — a gentle anionic surfactant from coconut oil. Creates rich creamy foam. Doesn't irritate skin, doesn't disrupt the barrier. pH neutral or slightly acidic, matching skin. Often used in solid shampoos and gentle cleansers. Good SLS alternative for those who want effective but delicate cleansing."
  },

  // ═══════════════════════════════════════════════════════════════
  // SILICONES
  // ═══════════════════════════════════════════════════════════════

  "dimethicone": {
    ru: "Диметикон — силиконовый полимер, жидкость с разной вязкостью. Создаёт на коже гладкую плёнку, которая заполняет неровности и делает поверхность визуально ровнее. Не забивает поры (некомедогенный). Не впитывается в кожу, остаётся на поверхности. Не вызывает аллергии. Не питает и не лечит — только создаёт косметический эффект. Под плёнкой кожа теряет меньше влаги. В средствах для волос придаёт гладкость и блеск, облегчает расчёсывание.",
    en: "Dimethicone — a silicone polymer, liquid of varying viscosity. Creates a smooth film on skin that fills irregularities and makes the surface visually more even. Non-comedogenic. Doesn't absorb into skin, stays on the surface. Doesn't cause allergies. Doesn't nourish or treat — only creates a cosmetic effect. Under the film, skin loses less moisture. In hair products, adds smoothness and shine, eases combing."
  },
  "cyclopentasiloxane": {
    ru: "Циклопентасилоксан — летучий силикон, жидкость с низкой вязкостью. Используется в формулах для улучшения текстуры: делает средство лёгким, шелковистым, помогает равномерно распределить активные ингредиенты по коже. Испаряется с поверхности кожи за несколько минут, не оставляя плёнки. Некомедогенный, не раздражает. Популярен в сыворотках, праймерах, солнцезащитных средствах.",
    en: "Cyclopentasiloxane — a volatile silicone, low-viscosity liquid. Used in formulas to improve texture: makes product light and silky, helps evenly distribute active ingredients across skin. Evaporates from skin surface within minutes, leaving no film. Non-comedogenic, non-irritating. Popular in serums, primers, sunscreens."
  },

  // ═══════════════════════════════════════════════════════════════
  // OILS & BUTTERS
  // ═══════════════════════════════════════════════════════════════

  "coconut oil": {
    ru: "Кокосовое масло — растительное масло из мякоти кокоса. Состоит преимущественно из лауриновой кислоты (около 50%). Хорошо питает и смягчает кожу и волосы. Комедогенность 4 из 5 — высокая вероятность забивания пор. На теле (локти, колени, пятки) работает хорошо. На лице может вызывать высыпания, особенно при жирной и склонной к акне коже. Для волос — уменьшает потерю белка при мытье.",
    en: "Coconut oil — plant oil from coconut flesh. Consists mainly of lauric acid (about 50%). Well nourishes and softens skin and hair. Comedogenicity 4 out of 5 — high probability of clogging pores. On body (elbows, knees, heels) works well. On face, can cause breakouts, especially for oily and acne-prone skin. For hair — reduces protein loss during washing."
  },
  "jojoba oil": {
    ru: "Масло жожоба — на самом деле не масло, а жидкий воск из семян кустарника Simmondsia chinensis. По составу близко к человеческому кожному салу, поэтому хорошо воспринимается кожей. Комедогенность 2 из 5. Регулирует выработку себума: при жирной коже снижает, при сухой — питает. Не окисляется, долго хранится. Универсально: для лица, тела, волос.",
    en: "Jojoba oil — actually not an oil but a liquid wax from Simmondsia chinensis seeds. Composition close to human sebum, so well accepted by skin. Comedogenicity 2 out of 5. Regulates sebum production: reduces it for oily skin, nourishes dry skin. Doesn't oxidize, long shelf life. Universal: for face, body, hair."
  },
  "argan oil": {
    ru: "Аргановое масло — масло из ядер арганового дерева, растущего в Марокко. Богато витамином E (токоферол) и жирными кислотами: олеиновой (омега-9) и линолевой (омега-6). Комедогенность 0 из 5 — не забивает поры. Питает, смягчает, защищает от окисления. Подходит всем типам кожи, включая жирную. Для волос — придаёт блеск, уменьшает пушистость.",
    en: "Argan oil — oil from kernels of the argan tree growing in Morocco. Rich in vitamin E (tocopherol) and fatty acids: oleic (omega-9) and linoleic (omega-6). Comedogenicity 0 out of 5 — doesn't clog pores. Nourishes, softens, protects from oxidation. Suits all skin types, including oily. For hair — adds shine, reduces frizz."
  },
  "rosehip oil": {
    ru: "Масло шиповника — масло из семян плодов розы. Содержит транс-ретиноевую кислоту (растительная форма витамина A), витамин C, линолевую и линоленовую кислоты. Стимулирует обновление клеток, осветляет пигментацию, уменьшает рубцы и морщины. Комедогенность 1 из 5. Быстро окисляется — хранить в холодильнике, использовать в течение нескольких месяцев после открытия.",
    en: "Rosehip oil — oil from rose fruit seeds. Contains trans-retinoic acid (plant form of vitamin A), vitamin C, linoleic and linolenic acids. Stimulates cell renewal, lightens pigmentation, reduces scars and wrinkles. Comedogenicity 1 out of 5. Oxidizes quickly — store in fridge, use within months of opening."
  },
  "shea butter": {
    ru: "Масло ши (карите) — твёрдое масло из орехов дерева Vitellaria paradoxa, растущего в Африке. Содержит жирные кислоты (стеариновую, олеиновую), витамины A и E, аллантоин. Создаёт на коже защитный слой, предотвращает потерю влаги. Комедогенность 0-2 из 5. Идеально для очень сухой кожи, обветренных губ, рук, пяток. Для жирной кожи лица может быть слишком тяжёлым.",
    en: "Shea butter — solid oil from nuts of Vitellaria paradoxa tree growing in Africa. Contains fatty acids (stearic, oleic), vitamins A and E, allantoin. Creates a protective layer on skin, prevents moisture loss. Comedogenicity 0-2 out of 5. Ideal for very dry skin, chapped lips, hands, heels. May be too heavy for oily facial skin."
  },
  "apricot kernel oil": {
    ru: "Масло абрикосовой косточки — лёгкое масло из ядер абрикоса. Богато олеиновой кислотой (омега-9), линолевой кислотой (омега-6), витаминами A и E. Комедогенность 2 из 5. Увлажняет, смягчает, улучшает цвет лица. Легче кокосового масла, поэтому меньше забивает поры. Подходит для сухой, нормальной и возрастной кожи. Используется для лица, тела, волос.",
    en: "Apricot kernel oil — light oil from apricot kernels. Rich in oleic acid (omega-9), linoleic acid (omega-6), vitamins A and E. Comedogenicity 2 out of 5. Moisturizes, softens, improves complexion. Lighter than coconut oil, so less likely to clog pores. Suits dry, normal, and mature skin. Used for face, body, hair."
  },
  "squalene": {
    ru: "Сквален — ненасыщенный углеводород, который составляет 12-15% человеческого кожного сала. В косметике чаще используют его стабилизированную форму — сквалан. Сквален быстро окисляется на воздухе, поэтому в формулах встречается реже. Смягчает кожу, восстанавливает барьер, антиоксидантное действие. Получают из оливок, сахарного тростника, ранее — из печени акулы.",
    en: "Squalene — an unsaturated hydrocarbon making up 12-15% of human sebum. Cosmetics more often use its stabilized form — squalane. Squalene oxidizes quickly in air, so less common in formulas. Softens skin, restores barrier, antioxidant action. Derived from olives, sugarcane, previously from shark liver."
  },

  // ═══════════════════════════════════════════════════════════════
  // PRESERVATIVES
  // ═══════════════════════════════════════════════════════════════

  "phenoxyethanol": {
    ru: "Феноксиэтанол — синтетический консервант, который предотвращает рост бактерий и грибков в косметических средствах. Разрешён в концентрации до 1%. Безопасен при соблюдении дозировки. Может вызывать лёгкое раздражение у очень чувствительной кожи и при нанесении на область вокруг глаз у младенцев. Один из самых распространённых консервантов — используется как альтернатива парабенам.",
    en: "Phenoxyethanol — a synthetic preservative that prevents bacterial and fungal growth in cosmetic products. Approved at concentrations up to 1%. Safe at proper dosage. May cause mild irritation in very sensitive skin and when applied around the eye area in infants. One of the most common preservatives — used as a paraben alternative."
  },
  "potassium sorbate": {
    ru: "Сорбат калия — соль сорбиновой кислоты, консервант. Подавляет рост плесени и дрожжей. Разрешён в органической косметике. Безопасен в стандартных концентрациях. Редко вызывает раздражение. Часто используется в паре с бензоатом натрия для более широкого спектра защиты. Стабилен при pH ниже 6.5.",
    en: "Potassium sorbate — salt of sorbic acid, a preservative. Suppresses mold and yeast growth. Approved in organic cosmetics. Safe at standard concentrations. Rarely causes irritation. Often used paired with sodium benzoate for broader protection spectrum. Stable at pH below 6.5."
  },
  "sodium benzoate": {
    ru: "Бензоат натрия — соль бензойной кислоты, консервант. Эффективен против дрожжей и бактерий. Работает только в кислой среде (pH ниже 4.5). Безопасен в концентрации до 0.5%. Разрешён в органической косметике. Может вызывать контактный дерматит у небольшого процента людей с чувствительной кожей.",
    en: "Sodium benzoate — salt of benzoic acid, a preservative. Effective against yeast and bacteria. Works only in acidic environment (pH below 4.5). Safe at concentrations up to 0.5%. Approved in organic cosmetics. May cause contact dermatitis in a small percentage of people with sensitive skin."
  },
  "caprylyl glycol": {
    ru: "Каприлилгликоль — спирт с увлажняющими и консервирующими свойствами. Удерживает влагу в коже и одновременно подавляет рост микроорганизмов. Часто используется в комбинации с другими консервантами (феноксиэтанол, гександиол) для усиления эффекта. Мягкий, хорошо переносится. Также работает как кондиционирующий агент в средствах для волос.",
    en: "Caprylyl glycol — an alcohol with moisturizing and preservative properties. Retains moisture in skin while simultaneously suppressing microorganism growth. Often used in combination with other preservatives (phenoxyethanol, hexanediol) to enhance effect. Gentle, well-tolerated. Also works as a conditioning agent in hair products."
  },
  "ethylhexylglycerin": {
    ru: "Этилгексилглицерин — производное глицерина, которое усиливает действие других консервантов и одновременно увлажняет кожу. Позволяет снизить концентрацию основных консервантов в формуле. Хорошо переносится, не раздражает. Также обладает дезодорирующим свойством — подавляет рост бактерий, вызывающих запах. Часто встречается в комбинации с феноксиэтанолом.",
    en: "Ethylhexylglycerin — a glycerin derivative that enhances the action of other preservatives while simultaneously moisturizing skin. Allows reducing the concentration of main preservatives in the formula. Well-tolerated, non-irritating. Also has deodorizing properties — suppresses odor-causing bacteria growth. Often found combined with phenoxyethanol."
  },

  // ═══════════════════════════════════════════════════════════════
  // BOTANICAL EXTRACTS
  // ═══════════════════════════════════════════════════════════════

  "green tea extract": {
    ru: "Экстракт зелёного чая (Camellia sinensis) — содержит полифенолы, особенно катехин EGCG, который является мощным антиоксидантом. Нейтрализует свободные радикалы, защищает от ультрафиолета, снижает воспаление, контролирует выработку кожного сала. Применяется в средствах для жирной и проблемной кожи, в антивозрастной косметике и солнцезащитных средствах.",
    en: "Green tea extract (Camellia sinensis) — contains polyphenols, especially the catechin EGCG, which is a powerful antioxidant. Neutralizes free radicals, protects from UV, reduces inflammation, controls sebum production. Used in oily and problem skin products, anti-aging cosmetics, and sunscreens."
  },
  "chamomile": {
    ru: "Ромашка (Chamomilla recutita) — содержит азулен (даёт синий цвет экстракту), бисаболол и флавоноиды. Снимает воспаление, успокаивает раздражённую кожу, уменьшает покраснения. Мягкое антисептическое действие. Применяется в средствах для чувствительной кожи, после бритья, при солнечных ожогах. Один из классических успокаивающих ингредиентов.",
    en: "Chamomile (Chamomilla recutita) — contains azulene (gives extract its blue color), bisabolol, and flavonoids. Reduces inflammation, soothes irritated skin, decreases redness. Mild antiseptic action. Used in sensitive skin products, after shaving, for sunburns. One of the classic soothing ingredients."
  },
  "calendula": {
    ru: "Календула (Calendula officinalis, ноготки) — содержит тритерпеноиды, флавоноиды, каротиноиды. Ускоряет заживление повреждений, снимает воспаление, обладает антисептическим действием. Применяется при раздражениях, мелких ранках, акне. Используется в детской косметике и средствах для чувствительной кожи.",
    en: "Calendula (Calendula officinalis, marigold) — contains triterpenoids, flavonoids, carotenoids. Accelerates healing of damage, reduces inflammation, has antiseptic action. Used for irritations, small wounds, acne. Used in baby cosmetics and sensitive skin products."
  },
  "ginseng": {
    ru: "Женьшень (Panax ginseng) — содержит гинзенозиды (сапонины), которые улучшают микроциркуляцию крови в коже, стимулируют выработку коллагена, защищают от окисления. Тонизирует кожу, придаёт сияние, уменьшает признаки усталости. Применяется в антивозрастной косметике. Может не подходить очень чувствительной коже.",
    en: "Ginseng (Panax ginseng) — contains ginsenosides (saponins) that improve blood microcirculation in skin, stimulate collagen production, protect from oxidation. Tones skin, adds radiance, reduces signs of fatigue. Used in anti-aging cosmetics. May not suit very sensitive skin."
  },
  "aloe vera": {
    ru: "Алоэ вера (Aloe barbadensis) — содержит полисахариды (в частности ацеманнан), витамины, минералы, аминокислоты. Увлажняет, успокаивает раздражение, ускоряет заживление. Лёгкая текстура, быстро впитывается. Применяется при солнечных ожогах, после бритья, для чувствительной кожи. Один из самых универсальных растительных ингредиентов.",
    en: "Aloe vera (Aloe barbadensis) — contains polysaccharides (particularly acemannan), vitamins, minerals, amino acids. Hydrates, soothes irritation, accelerates healing. Light texture, absorbs quickly. Used for sunburns, after shaving, for sensitive skin. One of the most universal plant ingredients."
  },
  "cucumber extract": {
    ru: "Экстракт огурца (Cucumis sativus) — содержит воду (более 95%), витамин C, кофейную кислоту, минералы. Увлажняет, охлаждает, снимает отёчность. Мягкое вяжущее действие — слегка сужает поры. Применяется в средствах для зоны вокруг глаз, увлажняющих масках, тониках для жирной кожи.",
    en: "Cucumber extract (Cucumis sativus) — contains water (over 95%), vitamin C, caffeic acid, minerals. Hydrates, cools, reduces puffiness. Mild astringent action — slightly tightens pores. Used in eye area products, hydrating masks, toners for oily skin."
  },
  "rosemary extract": {
    ru: "Экстракт розмарина (Rosmarinus officinalis) — содержит розмариновую кислоту, карнозоловую кислоту, эфирные масла. Антиоксидант — защищает формулу средства от окисления и кожу от свободных радикалов. Антимикробное действие. Применяется как натуральный консервант-антиоксидант и как активный ингредиент в средствах для жирной кожи.",
    en: "Rosemary extract (Rosmarinus officinalis) — contains rosmarinic acid, carnosolic acid, essential oils. Antioxidant — protects product formula from oxidation and skin from free radicals. Antimicrobial action. Used as a natural antioxidant preservative and as an active ingredient in oily skin products."
  },
  "rosa damascena": {
    ru: "Розовая вода (Rosa damascena) — гидрозоль, побочный продукт производства розового масла. Содержит следовые количества эфирных масел, флавоноиды, дубильные вещества. Освежает, слегка тонизирует, придаёт приятный аромат. Мягкое противовоспалительное действие. Применяется как тоник, в масках, в средствах для чувствительной кожи.",
    en: "Rose water (Rosa damascena) — hydrosol, byproduct of rose oil production. Contains trace amounts of essential oils, flavonoids, tannins. Refreshes, mildly tones, adds pleasant fragrance. Mild anti-inflammatory action. Used as toner, in masks, in sensitive skin products."
  },

  // ═══════════════════════════════════════════════════════════════
  // HUMECTANTS & MOISTURIZERS
  // ═══════════════════════════════════════════════════════════════

  "betaine": {
    ru: "Бетаин (триметилглицин) — осмолит, вещество, которое защищает клетки от обезвоживания. Притягивает и удерживает воду в коже. Не раздражает, в отличие от некоторых других увлажнителей. Смягчает действие поверхностно-активных веществ в очищающих средствах. Получают из сахарной свёклы. Применяется в увлажняющих средствах и мягких очищающих продуктах.",
    en: "Betaine (trimethylglycine) — an osmolyte, a substance that protects cells from dehydration. Attracts and retains water in skin. Non-irritating, unlike some other moisturizers. Softens the action of surfactants in cleansing products. Derived from sugar beet. Used in moisturizing products and gentle cleansers."
  },
  "sodium hyaluronate": {
    ru: "Сodium hyaluronate (гиалуронат натрия) — натриевая соль гиалуроновой кислоты. По действию идентична гиалуроновой кислоте — удерживает влагу, создаёт увлажняющий слой. В формулах более стабильна, чем чистая гиалуроновая кислота. Молекулярный вес определяет глубину проникновения: высокий — работает на поверхности, низкий — проникает глубже.",
    en: "Sodium hyaluronate — sodium salt of hyaluronic acid. Action identical to hyaluronic acid — retains moisture, creates moisturizing layer. More stable in formulas than pure hyaluronic acid. Molecular weight determines penetration depth: high — works on surface, low — penetrates deeper."
  },
  "polyglutamic acid": {
    ru: "Полиглутаминовая кислота — полимер аминокислоты глутаминовой кислоты. Удерживает в 4-5 раз больше воды, чем гиалуроновая кислота. Создаёт на коже эластичную плёнку, которая предотвращает потерю влаги. Стимулирует выработку натурального увлажняющего фактора. Применяется в увлажняющих сыворотках и кремах.",
    en: "Polyglutamic acid — polymer of the amino acid glutamic acid. Holds 4-5 times more water than hyaluronic acid. Creates an elastic film on skin that prevents moisture loss. Stimulates production of natural moisturizing factor. Used in hydrating serums and creams."
  },
  "trehalose": {
    ru: "Трегалоза — сахар, который защищает клетки от обезвоживания и стресса. В природе встречается у организмов, способных выживать в экстремальной сухости. В косметике стабилизирует белки и липиды клеточных мембран, защищает от потери влаги. Применяется в увлажняющих средствах и продуктах для защиты от агрессивных условий среды.",
    en: "Trehalose — a sugar that protects cells from dehydration and stress. Found in nature in organisms that survive extreme dryness. In cosmetics, stabilizes proteins and lipids of cell membranes, protects from moisture loss. Used in moisturizing products and environmental protection products."
  },
  "sodium pca": {
    ru: "Sodium PCA (пирролидонкарбоксилат натрия) — натриевая соль пирролидонкарбоновой кислоты. Один из основных компонентов натурального увлажняющего фактора кожи. Притягивает воду из окружающей среды и удерживает её в роговом слое. По увлажняющей способности превосходит глицерин и гиалуроновую кислоту. Не раздражает, подходит всем типам кожи.",
    en: "Sodium PCA (sodium pyrrolidone carboxylate) — sodium salt of pyrrolidone carboxylic acid. One of the main components of skin's natural moisturizing factor. Attracts water from the environment and retains it in the stratum corneum. Superior moisturizing ability compared to glycerin and hyaluronic acid. Non-irritating, suits all skin types."
  },

  // ══════════════════════════════════════════════════════════════
  // BRIGHTENING & PIGMENT
  // ═══════════════════════════════════════════════════════════════

  "licorice root extract": {
    ru: "Экстракт корня солодки (Glycyrrhiza glabra) — содержит глабридин и ликвиритин. Глабридин блокирует тирозиназу и снижает пигментацию. Ликвиритин ускоряет выведение существующего пигмента из кожи. Снимает воспаление. Применяется в осветляющих средствах, при постакне, для выравнивания тона.",
    en: "Licorice root extract (Glycyrrhiza glabra) — contains glabridin and liquiritin. Glabridin blocks tyrosinase and reduces pigmentation. Liquiritin accelerates removal of existing pigment from skin. Reduces inflammation. Used in brightening products, for post-acne, for evening skin tone."
  },
  "dipotassium glycyrrhizate": {
    ru: "Дикалий глицирризинат — соль глицирризиновой кислоты из корня солодки. Сильное противовоспалительное вещество. Подавляет выработку медиаторов воспаления. Снимает покраснение, зуд, раздражение. Применяется в средствах для чувствительной кожи, при акне, после косметических процедур. Усиливает действие других успокаивающих компонентов.",
    en: "Dipotassium glycyrrhizate — salt of glycyrrhizic acid from licorice root. Strong anti-inflammatory compound. Suppresses production of inflammation mediators. Relieves redness, itching, irritation. Used in sensitive skin products, for acne, after cosmetic procedures. Enhances action of other soothing ingredients."
  },
  "glutathione": {
    ru: "Глутатион — трипептид (глутаминовая кислота, цистеин, глицин), который вырабатывается в клетках организма. Один из главных антиоксидантов тела. Нейтрализует свободные радикалы, восстанавливает другие антиоксиданты (витамины C и E). В коже подавляет выработку тёмного пигмента эумеланина и стимулирует светлый феомеланин — за счёт этого осветляет тон. С возрастом уровень глутатиона снижается.",
    en: "Glutathione — a tripeptide (glutamic acid, cysteine, glycine) produced in body cells. One of the body's main antioxidants. Neutralizes free radicals, regenerates other antioxidants (vitamins C and E). In skin, suppresses dark pigment eumelanin production and stimulates light pheomelanin — thereby lightens tone. Glutathione levels decrease with age."
  },
  "carnosine": {
    ru: "Карнозин — дипептид (бета-аланин и гистидин), который естественно присутствует в мышцах и мозге. В косметике работает как антиоксидант и антигликатор. Гликация — процесс, при котором сахар связывается с белками (коллагеном, эластином) и делает их жёсткими и хрупкими. Карнозин защищает белки кожи от этого процесса, замедляя старение.",
    en: "Carnosine — a dipeptide (beta-alanine and histidine) naturally present in muscles and brain. In cosmetics, works as antioxidant and anti-glycation agent. Glycation — process where sugar binds to proteins (collagen, elastin) making them rigid and brittle. Carnosine protects skin proteins from this process, slowing aging."
  },
  "ergothioneine": {
    ru: "Эрготионеин — аминокислота, антиоксидант, который организм не производит сам и получает только из пищи (грибы, бобовые). В коже накапливается в клетках, наиболее подверженных окислительному стрессу. Защищает митохондрии от повреждения. Стабилен — не разрушается так быстро, как витамин C. Применяется в антивозрастных средствах.",
    en: "Ergothioneine — an amino acid antioxidant that the body doesn't produce on its own, obtained only from food (mushrooms, legumes). In skin, accumulates in cells most exposed to oxidative stress. Protects mitochondria from damage. Stable — doesn't degrade as quickly as vitamin C. Used in anti-aging products."
  },
  "astaxanthin": {
    ru: "Астаксантин — каротиноидный пигмент, который придаёт розовый цвет лососю и фламинго. Антиоксидант, который в 6000 раз сильнее витамина C и в 800 раз сильнее коэнзима Q10. Защищает кожу от ультрафиолета, нейтрализует свободные радикалы, снижает воспаление. Применяется в антивозрастных и солнцезащитных средствах.",
    en: "Astaxanthin — a carotenoid pigment that gives salmon and flamingos their pink color. Antioxidant 6000 times stronger than vitamin C and 800 times stronger than coenzyme Q10. Protects skin from UV, neutralizes free radicals, reduces inflammation. Used in anti-aging and sunscreen products."
  },

  // ═══════════════════════════════════════════════════════════════
  // FERMENTS & PROBIOTICS
  // ═══════════════════════════════════════════════════════════════

  "galactomyces ferment filtrate": {
    ru: "Galactomyces ferment filtrate — фильтрат ферментации дрожжей Galactomyces. Содержит аминокислоты, минералы, витамины, органические кислоты. Увлажняет, улучшает текстуру кожи, выравнивает тон, усиливает барьерную функцию. Популярен в корейской косметике. Может не подходить коже, склонной к грибковым высыпаниям (Malassezia).",
    en: "Galactomyces ferment filtrate — fermentation filtrate of Galactomyces yeast. Contains amino acids, minerals, vitamins, organic acids. Hydrates, improves skin texture, evens tone, strengthens barrier function. Popular in Korean cosmetics. May not suit skin prone to fungal breakouts (Malassezia)."
  },
  "bifida ferment lysate": {
    ru: "Bifida ferment lysate — лизат (разрушенные клетки) бактерий Bifida, которые живут в кишечнике. В косметике укрепляет барьерную функцию кожи, повышает защиту от ультрафиолета, ускоряет восстановление после повреждений. Содержит пептиды, липиды, аминокислоты. Применяется в антивозрастных средствах и продуктах для чувствительной кожи.",
    en: "Bifida ferment lysate — lysate (disrupted cells) of Bifida bacteria that live in the gut. In cosmetics, strengthens skin barrier function, increases UV protection, accelerates recovery after damage. Contains peptides, lipids, amino acids. Used in anti-aging products and sensitive skin products."
  },
  "lactobacillus ferment": {
    ru: "Lactobacillus ferment — продукт ферментации молочнокислых бактерий. Содержит органические кислоты, пептиды, витамины группы B. Поддерживает микробиом кожи — сообщество полезных микроорганизмов на поверхности. Укрепляет барьер, снижает чувствительность, увлажняет. Применяется в средствах для чувствительной и проблемной кожи.",
    en: "Lactobacillus ferment — fermentation product of lactic acid bacteria. Contains organic acids, peptides, B vitamins. Supports skin microbiome — community of beneficial microorganisms on the surface. Strengthens barrier, reduces sensitivity, hydrates. Used in sensitive and problem skin products."
  },
  "beta-glucan": {
    ru: "Бета-глюкан — полисахарид, который получают из клеточных стенок овса, дрожжей или грибов. Удерживает влагу лучше гиалуроновой кислоты. Снимает воспаление, ускоряет заживление, укрепляет барьер. Антиоксидантное действие. Применяется в средствах для чувствительной, повреждённой и возрастной кожи.",
    en: "Beta-glucan — a polysaccharide derived from cell walls of oats, yeast, or mushrooms. Retains moisture better than hyaluronic acid. Reduces inflammation, accelerates healing, strengthens barrier. Antioxidant action. Used in sensitive, damaged, and mature skin products."
  },
  "mugwort extract": {
    ru: "Экстракт полыни (Artemisia) — содержит хамазулен, цинеол, камфору. Снимает воспаление, успокаивает раздражённую кожу, уменьшает покраснения. Антисептическое действие. Применяется при акне, чувствительности, после агрессивных процедур. Популярен в корейской косметике.",
    en: "Mugwort extract (Artemisia) — contains chamazulene, cineole, camphor. Reduces inflammation, soothes irritated skin, decreases redness. Antiseptic action. Used for acne, sensitivity, after aggressive procedures. Popular in Korean cosmetics."
  },
  "propolis extract": {
    ru: "Экстракт прополиса — продукт, который пчёлы производят из смолистых веществ растений. Содержит флавоноиды, фенольные кислоты, терпены. Антимикробное, противовоспалительное, антиоксидантное действие. Ускоряет заживление. Применяется при акне, раздражениях, для укрепления барьера. Может вызывать аллергию у людей с реакцией на продукты пчеловодства.",
    en: "Propolis extract — product bees produce from plant resins. Contains flavonoids, phenolic acids, terpenes. Antimicrobial, anti-inflammatory, antioxidant action. Accelerates healing. Used for acne, irritations, barrier strengthening. May cause allergies in people reactive to bee products."
  },
  "honey extract": {
    ru: "Экстракт мёда — содержит сахара (фруктоза, глюкоза), аминокислоты, витамины, минералы, ферменты. Увлажняет, питает, смягчает кожу. Антимикробное действие. Антиоксидант. Применяется в увлажняющих и питательных средствах, масках, продуктах для сухой кожи.",
    en: "Honey extract — contains sugars (fructose, glucose), amino acids, vitamins, minerals, enzymes. Hydrates, nourishes, softens skin. Antimicrobial action. Antioxidant. Used in moisturizing and nourishing products, masks, dry skin products."
  },

  // ═══════════════════════════════════════════════════════════════
  // EXFOLIANTS & ENZYMES
  // ═══════════════════════════════════════════════════════════════

  "gluconolactone": {
    ru: "Глюконолактон (PHA, поли-гидроксикислота) — кислота с крупной молекулой, которая проникает в кожу очень медленно. Отшелушивает мягче, чем AHA и BHA. Не повышает чувствительность к солнцу. Антиоксидантное действие. Притягивает влагу. Подходит для чувствительной кожи, розацеа, кожи после процедур.",
    en: "Gluconolactone (PHA, poly-hydroxy acid) — acid with large molecule that penetrates skin very slowly. Exfoliates more gently than AHA and BHA. Doesn't increase sun sensitivity. Antioxidant action. Attracts moisture. Suits sensitive skin, rosacea, post-procedure skin."
  },
  "lactobionic acid": {
    ru: "Лактобионовая кислота (PHA) — поли-гидроксикислота, полученная из лактозы. Молекула ещё крупнее, чем у глюконолактона, поэтому действует максимально деликатно. Отшелушивает, увлажняет, антиоксидантное действие. Хелатирует металлы, защищая кожу от окисления. Идеальна для очень чувствительной кожи.",
    en: "Lactobionic acid (PHA) — poly-hydroxy acid derived from lactose. Molecule even larger than gluconolactone, so acts maximally delicately. Exfoliates, hydrates, antioxidant action. Chelates metals, protecting skin from oxidation. Ideal for very sensitive skin."
  },
  "papain": {
    ru: "Папаин — фермент (протеаза), который получают из плодов папайи. Расщепляет белковые связи в ороговевших клетках, за счёт чего мягко отшелушивает. Работает при нейтральном pH, в отличие от кислот. Применяется в энзимных пудрах и масках. Может вызывать аллергию у людей с реакцией на латекс.",
    en: "Papain — enzyme (protease) derived from papaya fruit. Breaks protein bonds in keratinized cells, gently exfoliating. Works at neutral pH, unlike acids. Used in enzyme powders and masks. May cause allergies in people with latex sensitivity."
  },
  "bromelain": {
    ru: "Бромелаин — фермент (протеаза) из стеблей и плодов ананаса. Действует аналогично папаину — расщепляет белки ороговевших клеток, обеспечивая мягкое отшелушивание. Противовоспалительное действие. Применяется в энзимных пилингах и масках. Может вызывать аллергию.",
    en: "Bromelain — enzyme (protease) from pineapple stems and fruit. Acts similarly to papain — breaks down proteins of keratinized cells, providing gentle exfoliation. Anti-inflammatory action. Used in enzyme peels and masks. May cause allergies."
  },

  // ═══════════════════════════════════════════════════════════════
  // SUNSCREEN FILTERS
  // ═══════════════════════════════════════════════════════════════

  "zinc oxide": {
    ru: "Оксид цинка — минеральный (физический) УФ-фильтр. Отражает и рассеивает ультрафиолетовые лучи типа UVA и UVB. Не проникает в кожу, остаётся на поверхности. Не вызывает аллергии, подходит чувствительной коже. Безопасен при беременности. Единственный фильтр, одобренный для младенцев. Может оставлять белый налёт на коже.",
    en: "Zinc oxide — mineral (physical) UV filter. Reflects and scatters UVA and UVB rays. Doesn't penetrate skin, stays on surface. Doesn't cause allergies, suits sensitive skin. Safe during pregnancy. Only filter approved for infants. May leave white cast on skin."
  },
  "titanium dioxide": {
    ru: "Диоксид титана — минеральный УФ-фильтр. Защищает преимущественно от UVB и коротких UVA-лучей. Не проникает в кожу. Не вызывает аллергии. Часто комбинируется с оксидом цинка для полного спектра защиты. Может оставлять белый налёт. Безопасен при беременности.",
    en: "Titanium dioxide — mineral UV filter. Protects mainly from UVB and short UVA rays. Doesn't penetrate skin. Non-allergenic. Often combined with zinc oxide for full-spectrum protection. May leave white cast. Safe during pregnancy."
  },
  "avobenzone": {
    ru: "Авобензон — химический УФ-фильтр, один из немногих, который защищает от всего спектра UVA-лучей. Поглощает ультрафиолет и превращает его в тепло. Нестабилен на солнце — разрушается за 30-60 минут. Поэтому комбинируется со стабилизаторами (оксид цинка, октокрилен). Может раздражать чувствительную кожу.",
    en: "Avobenzone — chemical UV filter, one of the few that protects from full UVA spectrum. Absorbs UV and converts it to heat. Unstable in sun — degrades in 30-60 minutes. Therefore combined with stabilizers (zinc oxide, octocrylene). May irritate sensitive skin."
  },
  "oxybenzone": {
    ru: "Оксибензон — химический УФ-фильтр, поглощает UVB и часть UVA-лучей. Один из самых изученных фильтров, но вызывает споры: проникает в кожу, обнаруживается в крови, потенциальный эндокринный disruptor. Запрещён в некоторых регионах (Гавайи, Палау) из-за влияния на коралловые рифы. Может вызывать контактный дерматит.",
    en: "Oxybenzone — chemical UV filter, absorbs UVB and part of UVA rays. One of the most studied filters but controversial: penetrates skin, detected in blood, potential endocrine disruptor. Banned in some regions (Hawaii, Palau) due to coral reef impact. May cause contact dermatitis."
  },
  "octocrylene": {
    ru: "Октокрилен — химический УФ-фильтр, поглощает UVB и короткие UVA-лучи. Стабилен на солнце, не разрушается. Часто используется как стабилизатор для авобензона. Водоустойчив. Может вызывать контактную аллергию у небольшого процента людей. Не рекомендуется для детской кожи.",
    en: "Octocrylene — chemical UV filter, absorbs UVB and short UVA rays. Stable in sun, doesn't degrade. Often used as stabilizer for avobenzone. Water-resistant. May cause contact allergy in a small percentage of people. Not recommended for children's skin."
  },
};

let updated = 0;
let added = 0;
for (const [key, mechs] of Object.entries(mechanisms)) {
  if (data[key]) {
    data[key].mechanismRu = mechs.ru;
    data[key].mechanismEn = mechs.en;
    updated++;
    console.log(`✅ Updated: ${key}`);
  } else {
    // Add new entry with minimal data + mechanism
    data[key] = {
      descriptionRu: mechs.ru.split('. ')[0] + '.',
      descriptionEn: mechs.en.split('. ')[0] + '.',
      mechanismRu: mechs.ru,
      mechanismEn: mechs.en,
      workingConcentrations: { min: 0.1, max: 5, typical: "1-3%" },
      comedogenic: 0,
      pregnancySafe: true,
      conflicts: [],
      synergies: [],
      bestFor: ["sensitive"],
      avoidIf: [],
      usageTiming: "Утро и вечер.",
    };
    added++;
    console.log(` Added: ${key}`);
  }
}

writeFileSync(path, JSON.stringify(data, null, 2), 'utf8');
console.log(`\nUpdated: ${updated}, Added: ${added}, Total with mechanisms: ${updated + added}`);
