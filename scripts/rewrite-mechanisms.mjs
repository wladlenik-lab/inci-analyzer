/**
 * Rewrite all mechanism descriptions in plain, user-friendly language.
 * No medical jargon — explanations a regular person can understand.
 * Run: node scripts/rewrite-mechanisms.mjs
 */
import { readFileSync, writeFileSync } from 'fs';

const path = 'src/data/ingredient-knowledge.json';
const data = JSON.parse(readFileSync(path, 'utf8'));

const plainMechanisms = {
  // ─── VITAMINS & ACTIVES ───────────────────────────────────────────
  "pdrn": {
    ru: "Представьте, что кожа — это строительная площадка, а PDRN — прораб, который раздаёт команды рабочим. Он говорит клеткам кожи: «Эй, пора восстанавливаться!» — и клетки начинают активно строить новый коллаген (каркас молодости), залечивать повреждения и снимать воспаление. PDRN делают из ДНК лосося, потому что она почти идентична человеческой — кожа её «узнаёт» и охотно использует. Результат: кожа заживает быстрее, выглядит моложе, меньше краснеет.",
    en: "Imagine skin as a construction site and PDRN as the foreman giving orders to workers. It tells skin cells: 'Hey, time to repair!' — and cells start actively building new collagen (the youth framework), healing damage, and reducing inflammation. PDRN is made from salmon DNA because it's nearly identical to human DNA — skin 'recognizes' it and readily uses it. Result: skin heals faster, looks younger, less redness."
  },
  "niacinamide": {
    ru: "Ниацинамид — это «швейцарский нож» в мире ухода за кожей. Он делает сразу несколько важных вещей: 1) Не даёт пигментным клеткам передавать «краску» (меланин) в клетки кожи — поэтому пятна светлеют. 2) Помогает коже строить собственный защитный барьер из церамидов — как кирпичную стену, которая не пропускает раздражители. 3) Успокаивает воспаление — как пожарный тушит огонь. 4) Регулирует жирность кожи — сальные железы работают спокойнее. Видимый результат через 4-8 недель регулярного использования.",
    en: "Niacinamide is the 'Swiss army knife' of skincare. It does several important things at once: 1) Prevents pigment cells from passing 'paint' (melanin) to skin cells — so dark spots fade. 2) Helps skin build its own protective barrier from ceramides — like a brick wall that keeps irritants out. 3) Calms inflammation — like a firefighter putting out a fire. 4) Regulates oiliness — sebaceous glands work more calmly. Visible results in 4-8 weeks of regular use."
  },
  "vitamin c": {
    ru: "Витамин C работает как телохранитель для вашей кожи. Когда солнечные лучи или загрязнение создают «бомбы» (свободные радикалы), которые разрушают коллаген и вызывают морщины — витамин C их обезвреживает. Кроме того, он напрямую участвует в строительстве коллагена — без него коллаген получается хрупким и нестабильным. И ещё он блокирует фермент, который производит пигмент — поэтому кожа становится светлее и ровнее. Важный нюанс: витамин C нестабилен — быстро портится на свету и воздухе, поэтому ищите средства в тёмных флаконах.",
    en: "Vitamin C works as a bodyguard for your skin. When sunlight or pollution create 'bombs' (free radicals) that destroy collagen and cause wrinkles — vitamin C neutralizes them. It also directly participates in collagen construction — without it, collagen is fragile and unstable. And it blocks the enzyme that produces pigment — so skin becomes lighter and more even. Important nuance: vitamin C is unstable — quickly degrades in light and air, so look for products in dark bottles."
  },
  "hyaluronic acid": {
    ru: "Гиалуроновая кислота — это как губка для воды, только в 1000 раз эффективнее. Одна молекула ГК может удержать 1000 молекул воды! Но есть нюанс: размер имеет значение. Большая молекула остаётся на поверхности и создаёт увлажняющую плёнку — кожа сразу выглядит более гладкой. Маленькая молекула проникает глубже и работает как сигнал для клеток: «Эй, нужно больше влаги!» — и кожа начинает производить собственную гиалуронку. Поэтому лучшие средства содержат ГК разного размера.",
    en: "Hyaluronic acid is like a sponge for water, only 1000 times more effective. One HA molecule can hold 1000 water molecules! But there's a nuance: size matters. Large molecule stays on the surface and creates a moisturizing film — skin immediately looks smoother. Small molecule penetrates deeper and works as a signal for cells: 'Hey, we need more moisture!' — and skin starts producing its own HA. That's why the best products contain HA of different sizes."
  },
  "retinol": {
    ru: "Ретинол — это как тренер по фитнесу для клеток кожи. Он заставляет старые, ленивые клетки работать быстрее: обновляться, производить коллаген, выбрасывать пигмент. Нормальная кожа обновляется за 28 дней, ретинол ускоряет это до 14-21 дня. Результат: морщины уменьшаются, пятна светлеют, поры сужаются. Но есть обратная сторона: кожа сначала «протестует» — шелушение, краснота, сухость. Это нормально, проходит за 2-6 недель. Поэтому начинают с малого: 1-2 раза в неделю, горошину на всё лицо, только вечером. И обязательно SPF утром — кожа становится чувствительнее к солнцу.",
    en: "Retinol is like a personal trainer for skin cells. It forces old, lazy cells to work faster: renew, produce collagen, shed pigment. Normal skin renews in 28 days, retinol speeds this up to 14-21 days. Result: wrinkles reduce, spots fade, pores tighten. But there's a flip side: skin first 'protests' — flaking, redness, dryness. This is normal, passes in 2-6 weeks. That's why you start small: 1-2 times per week, a pea-sized amount for the whole face, evening only. And SPF in the morning is mandatory — skin becomes more sun-sensitive."
  },
  "salicylic acid": {
    ru: "Салициловая кислота — это «сантехник» для пор. В отличие от других кислот, она жирорастворимая — значит, может проникнуть внутрь поры, заполненной кожным салом, и растворить всё, что там застряло: себум, омертвевшие клетки, бактерии. Представьте засор в трубе — салициловая кислота работает как средство для прочистки труб, только для пор. Плюс она снимает воспаление и убивает бактерии акне. Идеальна для жирной кожи и чёрных точек. Но может сушить — начинайте с 1-2 раз в неделю.",
    en: "Salicylic acid is the 'plumber' for pores. Unlike other acids, it's fat-soluble — meaning it can penetrate inside a pore filled with sebum and dissolve everything stuck there: sebum, dead cells, bacteria. Imagine a clogged pipe — salicylic acid works like a drain cleaner, but for pores. Plus it reduces inflammation and kills acne bacteria. Ideal for oily skin and blackheads. But it can dry — start with 1-2 times per week."
  },
  "glycolic acid": {
    ru: "Гликолевая кислота — самая маленькая и «пронзительная» из всех фруктовых кислот. Благодаря крошечному размеру она проникает глубже других кислот и работает мощнее. Представьте, что верхний слой кожи — это стена из кирпичей (мёртвых клеток), скреплённых цементом. Гликолевая кислота растворяет этот «цемент» — кирпичи начинают осыпаться, и под ними обнаруживается свежая, гладкая, сияющая кожа. Бонус: она стимулирует кожу производить больше коллагена. Но из-за агрессивности может раздражать — не для чувствительной кожи.",
    en: "Glycolic acid is the smallest and most 'penetrating' of all fruit acids. Thanks to its tiny size, it penetrates deeper than other acids and works more powerfully. Imagine the top layer of skin as a wall of bricks (dead cells) held together by cement. Glycolic acid dissolves this 'cement' — bricks start falling off, revealing fresh, smooth, glowing skin underneath. Bonus: it stimulates skin to produce more collagen. But due to its aggressiveness, it can irritate — not for sensitive skin."
  },
  "peptides": {
    ru: "Пептиды — это «смс-ки» для клеток кожи. Кожа состоит из клеток, которые постоянно общаются друг с другом. С возрастом «связь ухудшается» — клетки ленятся производить коллаген, кожа провисает. Пептиды восстанавливают эту связь. Разные пептиды отправляют разные «сообщения»: одни говорят «стройте коллаген!» (Matrixyl), другие — «расслабьте мышцы!» (Argireline, эффект как у ботокса, но слабее), третьи — «несите медь для заживления!» (медный пептид). Результат зависит от типа пептида, но в целом: кожа становится плотнее, морщинки меньше.",
    en: "Peptides are 'text messages' for skin cells. Skin is made of cells that constantly communicate with each other. With age, 'the connection worsens' — cells get lazy about producing collagen, skin sags. Peptides restore this communication. Different peptides send different 'messages': some say 'build collagen!' (Matrixyl), others — 'relax muscles!' (Argireline, botox-like effect but weaker), third ones — 'bring copper for healing!' (copper peptide). Results depend on the peptide type, but generally: skin becomes firmer, wrinkles smaller."
  },
  "ceramide np": {
    ru: "Церамиды — это «цемент» между «кирпичами» вашей кожи. Представьте защитный барьер кожи как кирпичную стену: кирпичи — это клетки кожи, а церамиды — раствор между ними. Когда церамидов мало (от сухости, возраста, агрессивного ухода), «стена рушится» — влага уходит, раздражители проникают внутрь, кожа краснеет и шелушится. Нанесение церамидов сверху — как подлатать раствор в стене: барьер восстанавливается, влага остаётся внутри, кожа успокаивается. Особенно важны для сухой, чувствительной кожи и при экземе.",
    en: "Ceramides are the 'mortar' between the 'bricks' of your skin. Imagine the skin's protective barrier as a brick wall: bricks are skin cells, ceramides are the mortar between them. When ceramides are low (from dryness, age, harsh skincare), 'the wall crumbles' — moisture escapes, irritants get in, skin reddens and flakes. Applying ceramides topically is like patching the mortar: barrier restores, moisture stays in, skin calms down. Especially important for dry, sensitive skin and eczema."
  },
  "glycerin": {
    ru: "Глицерин — самый простой и надёжный увлажнитель. Работает как магнит для воды: притягивает влагу из воздуха и из глубоких слоёв кожи к поверхности. Дёшевый, безопасный, подходит всем. Один нюанс: в очень сухом климате (менее 30% влажности) глицерину не откуда брать воду из воздуха, и он начинает тянуть её из глубоких слоёв кожи — может получиться обратный эффект. Поэтому в сухом климате используйте его поверх увлажняющего тонера или сыворотки.",
    en: "Glycerin is the simplest and most reliable moisturizer. Works like a magnet for water: attracts moisture from the air and from deep skin layers to the surface. Cheap, safe, suits everyone. One nuance: in very dry climates (below 30% humidity), glycerin has nowhere to get water from the air, so it starts pulling it from deep skin layers — can backfire. So in dry climates, use it over a hydrating toner or serum."
  },
  "panthenol": {
    ru: "Пантенол — это «скорая помощь» для кожи. Когда кожа повреждена (солнечный ожог, раздражение, ранка), пантенол превращается в витамин B5 и начинает ремонт: ускоряет деление клеток, помогает строить новый защитный барьер, снимает зуд. Как пластырь, только работает изнутри. Поэтому его добавляют в средства после бритья, от ожогов, для чувствительной кожи. Безопасен даже для младенцев.",
    en: "Panthenol is the 'first aid' for skin. When skin is damaged (sunburn, irritation, small wound), panthenol converts to vitamin B5 and starts repairs: accelerates cell division, helps build new protective barrier, relieves itching. Like a bandage, but works from inside. That's why it's added to after-shave products, burn treatments, sensitive skin products. Safe even for babies."
  },
  "centella asiatica": {
    ru: "Центелла (она же «тигровая трава») — растение, которое заметили ещё древние: тигры катались по ней, чтобы залечить раны. И не зря — центелла реально ускоряет заживление. Она говорит клеткам кожи: «Стройте коллаген! Создавайте новые сосуды! Снимайте воспаление!» Особенно хороша для кожи после процедур (пилинги, лазеры), при акне и чувствительности. Работает мягко, без раздражения.",
    en: "Centella (aka 'tiger grass') — a plant noticed by ancients: tigers rolled in it to heal wounds. And not without reason — centella genuinely accelerates healing. It tells skin cells: 'Build collagen! Create new blood vessels! Reduce inflammation!' Especially good for skin after procedures (peels, lasers), for acne and sensitivity. Works gently, without irritation."
  },
  "zinc pca": {
    ru: "Цинк PCA — это «регулировщик» для жирной кожи. Цинк говорит сальным железам: «Производите меньше жира!» — и они слушаются. Плюс он убивает бактерии акне и снимает воспаление. PCA (пирролидонкарбоновая кислота) — это природный увлажнитель, который помогает цинку проникнуть в кожу и сам по себе удерживает влагу. Итого: жирный блеск уменьшается, прыщей меньше, кожа не пересушена. Идеален для жирной и проблемной кожи.",
    en: "Zinc PCA is the 'traffic controller' for oily skin. Zinc tells sebaceous glands: 'Produce less oil!' — and they listen. Plus it kills acne bacteria and reduces inflammation. PCA (pyrrolidone carboxylic acid) is a natural moisturizer that helps zinc penetrate skin and retains moisture on its own. Net result: oily shine reduces, fewer breakouts, skin isn't dried out. Ideal for oily and problem skin."
  },
  "caffeine": {
    ru: "Кофеин в косметике — это как холодный компресс для кожи. Он сужает сосуды (поэтому убирает тёмные круги под глазами и отёчность), ускоряет вывод лишней жидкости (лимфодренаж) и бодрит клетки. Антиоксидант — защищает от солнца и загрязнения. Часто добавляют в средства для зоны вокруг глаз и антицеллюлитные кремы. Но эффект временный — как от чашки кофе: бодрит, но ненадолго.",
    en: "Caffeine in cosmetics is like a cold compress for skin. It constricts blood vessels (that's why it removes dark circles under eyes and puffiness), accelerates fluid drainage (lymphatic drainage), and energizes cells. Antioxidant — protects from sun and pollution. Often added to eye area products and anti-cellulite creams. But the effect is temporary — like a cup of coffee: energizes, but not for long."
  },
  "alpha arbutin": {
    ru: "Альфа-арбутин — это «мягкий осветлитель». Он блокирует фермент тирозиназу, который производит пигмент (меланин). Представьте фабрику по производству краски: арбутин не закрывает фабрику, а просто «забирает инструменты» у рабочих — краска производится медленнее. В отличие от агрессивного гидрохинона, арбутин не токсичен и не вызывает раздражения. Осветляет пятна, веснушки, постакне. Работает медленно — результат через 6-12 недель.",
    en: "Alpha-arbutin is the 'gentle brightener.' It blocks the enzyme tyrosinase, which produces pigment (melanin). Imagine a paint factory: arbutin doesn't shut down the factory, it just 'takes away the tools' from workers — paint is produced more slowly. Unlike aggressive hydroquinone, arbutin is non-toxic and doesn't cause irritation. Lightens spots, freckles, post-acne marks. Works slowly — results in 6-12 weeks."
  },
  "azelaic acid": {
    ru: "Азелаиновая кислота — «универсальный солдат» среди кислот. Она делает всё сразу: осветляет пятна (блокирует тирозиназу), убивает бактерии акне, снижает выработку жира, успокаивает воспаление, нормализует ороговение. При этом очень мягкая — не раздражает даже чувствительную кожу. Единственная кислота, которую можно при беременности. Работает при розацеа — уменьшает красноту и сосудистые звёздочки. Результат через 4-8 недель.",
    en: "Azelaic acid is the 'universal soldier' among acids. It does everything at once: lightens spots (blocks tyrosinase), kills acne bacteria, reduces oil production, calms inflammation, normalizes keratinization. Yet very gentle — doesn't irritate even sensitive skin. The only acid safe during pregnancy. Works for rosacea — reduces redness and spider veins. Results in 4-8 weeks."
  },
  "lactic acid": {
    ru: "Молочная кислота — «нежная отшелушивающая кислота». В отличие от агрессивной гликолевой, она крупнее и проникает медленнее — работает мягче. Бонус: молочная кислота уже есть в вашей коже как часть натурального увлажняющего фактора. То есть она одновременно и отшелушивает мёртвые клетки, и притягивает влагу. Идеальна для новичков в кислотах и для сухой кожи. Также стимулирует кожу производить собственные церамиды.",
    en: "Lactic acid is the 'gentle exfoliating acid.' Unlike aggressive glycolic, it's larger and penetrates slower — works more gently. Bonus: lactic acid already exists in your skin as part of the natural moisturizing factor. So it simultaneously exfoliates dead cells AND attracts moisture. Ideal for acid beginners and dry skin. Also stimulates skin to produce its own ceramides."
  },
  "mandelic acid": {
    ru: "Миндальная кислота — «самая деликатная из AHA-кислот». У неё самая крупная молекула, поэтому она проникает очень медленно и работает максимально мягко. При этом эффективна против бактерий акне (потому что жирорастворимая). Идеальна для чувствительной кожи и для тёмной кожи — не вызывает поствоспалительной пигментации, в отличие от других кислот. Хороший выбор для первого знакомства с кислотами.",
    en: "Mandelic acid is the 'most delicate of AHA acids.' It has the largest molecule, so it penetrates very slowly and works maximally gently. Yet effective against acne bacteria (because it's fat-soluble). Ideal for sensitive skin and dark skin — doesn't cause post-inflammatory pigmentation, unlike other acids. Good choice for first acquaintance with acids."
  },
  "kojic acid": {
    ru: "Койевая кислота — «осветлитель из грибов». Её получают из грибов Aspergillus (тех самых, из которых делают соевый соус). Работает так же как арбутин — блокирует фермент, производящий пигмент. Эффективна против пятен, веснушек, мелазмы. Минус: нестабильна — быстро окисляется на воздухе и может вызывать раздражение у чувствительной кожи. Часто используется в комбинации с витамином C для усиления эффекта.",
    en: "Kojic acid is the 'brightener from mushrooms.' It's derived from Aspergillus fungi (the same ones used to make soy sauce). Works like arbutin — blocks the pigment-producing enzyme. Effective against spots, freckles, melasma. Minus: unstable — quickly oxidizes in air and can irritate sensitive skin. Often used in combination with vitamin C for enhanced effect."
  },
  "tranexamic acid": {
    ru: "Транексамовая кислота — «тяжёлая артиллерия» против пигментации. Изначально это лекарство от кровотечений, но обнаружили побочный эффект — оно осветляет кожу. Работает там, где другие осветлители бессильны: против мелазмы (гормональные пятна), стойкой поствоспалительной пигментации. Блокирует «сигналы», которые заставляют пигментные клетки производить меланин. Особенно эффективна в сочетании с ниацинамидом и витамином C.",
    en: "Tranexamic acid is the 'heavy artillery' against pigmentation. Originally a medication for bleeding, but a side effect was discovered — it lightens skin. Works where other brighteners are powerless: against melasma (hormonal spots), stubborn post-inflammatory pigmentation. Blocks the 'signals' that tell pigment cells to produce melanin. Especially effective combined with niacinamide and vitamin C."
  },
  "ferulic acid": {
    ru: "Феруловая кислота — «усилитель» для других антиоксидантов. Сама по себе она хороший антиоксидант из растений, но главная её суперсила — стабилизировать витамины C и E. Без феруловой кислоты витамин C в средстве быстро портится. С феруловой — работает в 8 раз эффективнее! Поэтому «золотой стандарт» антиоксидантной сыворотки: витамин C + витамин E + феруловая кислота. Также немного защищает от солнца.",
    en: "Ferulic acid is the 'booster' for other antioxidants. On its own it's a good plant antioxidant, but its main superpower is stabilizing vitamins C and E. Without ferulic acid, vitamin C in a product quickly degrades. With ferulic — works 8 times more effectively! That's why the 'gold standard' antioxidant serum is: vitamin C + vitamin E + ferulic acid. Also provides some sun protection."
  },
  "resveratrol": {
    ru: "Ресвератрол — «молекула молодости» из красного винограда. Активирует в клетках «ген долголетия» SIRT1 — тот самый, за изучение которого дали Нобелевскую премию. Этот ген замедляет старение клеток. Плюс мощный антиоксидант — защищает от солнца, загрязнения, стресса. Снимает воспаление. Но нестабилен в формулах — ищите средства в тёмных флаконах с насосом.",
    en: "Resveratrol is the 'youth molecule' from red grapes. Activates the 'longevity gene' SIRT1 in cells — the one that won a Nobel Prize. This gene slows cellular aging. Plus powerful antioxidant — protects from sun, pollution, stress. Reduces inflammation. But unstable in formulas — look for products in dark bottles with pumps."
  },
  "ubiquinone": {
    ru: "Коэнзим Q10 — «батарейка» для клеток кожи. Он находится в митохондриях (энергостанциях клеток) и помогает вырабатывать энергию. Молодая кожа полна Q10, но после 30 лет его уровень падает наполовину — клетки «устают», коллаген производится медленнее, появляются морщины. Нанесение Q10 сверху — как подзарядить батарейку: клетки снова работают бодро, морщины уменьшаются. Исследования показывают снижение глубины морщин на 25% за 5 месяцев.",
    en: "Coenzyme Q10 is the 'battery' for skin cells. It sits in mitochondria (cellular power stations) and helps produce energy. Young skin is full of Q10, but after 30, levels drop by half — cells get 'tired,' collagen is produced slower, wrinkles appear. Applying Q10 topically is like recharging the battery: cells work energetically again, wrinkles reduce. Studies show 25% wrinkle depth reduction over 5 months."
  },
  "allantoin": {
    ru: "Аллантоин — «успокоительное» для кожи. Мягко растворяет мёртвые клетки (как деликатный скраб без трения), ускоряет заживление ранок и раздражений, успокаивает зуд. Часто идёт в паре с пантенолом — вместе они работают как «ремонтная бригада»: аллантоин убирает повреждённые клетки, пантенол строит новые. Безопасен для всех, включая младенцев. Часто встречается в средствах после бритья и от опрелостей.",
    en: "Allantoin is the 'calming agent' for skin. Gently dissolves dead cells (like a delicate scrub without friction), accelerates healing of small wounds and irritations, soothes itching. Often paired with panthenol — together they work as a 'repair crew': allantoin removes damaged cells, panthenol builds new ones. Safe for everyone, including babies. Often found in after-shave and diaper rash products."
  },
  "urea": {
    ru: "Мочевина — «хамелеон» среди ингредиентов: меняет поведение в зависимости от концентрации. До 10% — увлажнитель, притягивает воду в кожу (входит в состав натурального увлажняющего фактора). 10-20% — мягко отшелушивает огрубевшую кожу (пятки, локти). 40% — мощное средство от мозолей и натоптышей. Усиливает проникновение других ингредиентов. Антимикробная. Снижает зуд. Но в высоких концентрациях может пощипывать.",
    en: "Urea is the 'chameleon' among ingredients: changes behavior depending on concentration. Up to 10% — moisturizer, attracts water to skin (part of natural moisturizing factor). 10-20% — gently exfoliates rough skin (heels, elbows). 40% — powerful treatment for calluses and corns. Enhances penetration of other ingredients. Antimicrobial. Reduces itching. But at high concentrations can sting."
  },
  "squalane": {
    ru: "Сквалан — «родной» ингредиент для кожи. Ваш собственный себум на 12% состоит из сквалена, а сквалан — его стабильная версия. Кожа «узнаёт» его и охотно встраивает в защитный барьер. Некомедогенный (не забивает поры), не окисляется (в отличие от масел), подходит всем типам кожи. Работает как лёгкий увлажняющий слой — не жирный, не липкий. Идеален под макияж. Особенно хорош для обезвоженной жирной кожи.",
    en: "Squalane is a 'native' ingredient for skin. Your own sebum is 12% squalene, and squalane is its stable version. Skin 'recognizes' it and readily incorporates it into the protective barrier. Non-comedogenic (doesn't clog pores), doesn't oxidize (unlike oils), suits all skin types. Works as a lightweight moisturizing layer — not greasy, not sticky. Ideal under makeup. Especially good for dehydrated oily skin."
  },
  "tea tree oil": {
    ru: "Масло чайного дерева — «природный антисептик». Главный актив — терпинен-4-ол — разрушает мембраны бактерий и грибков, как игла прокалывает шарик. По эффективности против акне сравнимо с бензоилпероксидом, но гораздо мягче — не сушит и не вызывает шелушения. Снимает воспаление. НО: это эфирное масло, может раздражать чувствительную кожу. Всегда разбавлено в формуле — никогда не наносите чистое эфирное масло на кожу!",
    en: "Tea tree oil is the 'natural antiseptic.' Main active — terpinen-4-ol — destroys bacterial and fungal membranes, like a needle popping a balloon. As effective against acne as benzoyl peroxide, but much gentler — doesn't dry or cause flaking. Reduces inflammation. BUT: it's an essential oil, can irritate sensitive skin. Always diluted in a formula — never apply pure essential oil to skin!"
  },
  "bakuchiol": {
    ru: "Бакучиол — «растительный ретинол». Работает через те же рецепторы, что и ретинол — стимулирует коллаген, ускоряет обновление клеток. Но без побочных эффектов: нет шелушения, красноты, чувствительности к солнцу. Можно утром (ретинол — только вечером). Безопасен при беременности (ретинол — категорически нет). Минус: доказательная база скромнее — ретинол изучают 50 лет, бакучиол — около 10. Но результаты обнадёживающие.",
    en: "Bakuchiol is the 'plant retinol.' Works through the same receptors as retinol — stimulates collagen, accelerates cell renewal. But without side effects: no flaking, redness, sun sensitivity. Can use in the morning (retinol — evening only). Safe during pregnancy (retinol — absolutely not). Minus: smaller evidence base — retinol has been studied for 50 years, bakuchiol for about 10. But results are promising."
  },
  "copper peptide": {
    ru: "Медный пептид — «ремонтная бригада» для кожи. Это маленький белок (пептид), который держит за руку атом меди и доставляет его прямо к месту «ремонта». Медь нужна для строительства коллагена и эластина — без неё эти процессы идут медленно. Пептид также подавляет ферменты, разрушающие коллаген, и ускоряет заживление. Результат: кожа плотнее, морщинки меньше, цвет ровнее. Особенно хорош для возрастной кожи.",
    en: "Copper peptide is the 'repair crew' for skin. It's a small protein (peptide) holding hands with a copper atom, delivering it right to the 'repair site.' Copper is needed for collagen and elastin construction — without it, these processes go slowly. The peptide also suppresses collagen-destroying enzymes and accelerates healing. Result: skin is firmer, wrinkles smaller, tone more even. Especially good for mature skin."
  },
  "snail mucin": {
    ru: "Муцин улитки — «швейцарский нож в одном флаконе». Секрет улитки содержит сразу несколько полезных веществ: гиалуроновую кислоту (увлажняет), гликолевую кислоту (мягко отшелушивает), пептиды (стимулируют коллаген), аллантоин (успокаивает), антимикробные пептиды (защищают). То есть одно средство делает работу пяти. Особенно популярен в корейской косметике. Хорошо увлажняет, успокаивает, помогает при постакне.",
    en: "Snail mucin is the 'Swiss army knife in one bottle.' Snail secretion contains several beneficial substances at once: hyaluronic acid (hydrates), glycolic acid (gently exfoliates), peptides (stimulate collagen), allantoin (soothes), antimicrobial peptides (protects). So one product does the work of five. Especially popular in Korean cosmetics. Well hydrates, soothes, helps with post-acne."
  },

  // ─── SURFACTANTS (ПАВ) ────────────────────────────────────────────
  "sodium lauryl sulfate": {
    ru: "SLS — «тяжёлая артиллерия» среди моющих средств. Очень эффективно очищает и пенится, но при этом агрессивно: разрушает защитный барьер кожи, вызывает сухость, стянутость и раздражение. Представьте, что вы моете жирную сковородку средством для посуды — всё чисто, но руки сухие и стянутые. Вот так же SLS действует на кожу лица. Для тела в шампунях ещё допустим, но для лица — избегайте. Особенно вреден для сухой и чувствительной кожи.",
    en: "SLS is the 'heavy artillery' among cleansers. Very effectively cleans and foams, but is aggressive: destroys the skin's protective barrier, causes dryness, tightness, and irritation. Imagine washing a greasy pan with dish soap — everything's clean, but your hands are dry and tight. That's how SLS acts on facial skin. Acceptable for body in shampoos, but for face — avoid. Especially harmful for dry and sensitive skin."
  },
  "sodium laureth sulfate": {
    ru: "SLES — «облегчённая версия» SLS. Молекула чуть крупнее, поэтому проникает в кожу меньше и раздражает слабее. Всё ещё достаточно агрессивное ПАВ, но уже не такое «злое» как SLS. Используется в большинстве массовых шампуней и гелей для душа. Для нормальной кожи тела — нормально. Для лица и чувствительной кожи — лучше выбрать что-то мягче.",
    en: "SLES is the 'lighter version' of SLS. The molecule is slightly larger, so it penetrates skin less and irritates less. Still quite aggressive, but not as 'mean' as SLS. Used in most mass-market shampoos and shower gels. For normal body skin — acceptable. For face and sensitive skin — better choose something gentler."
  },
  "cocamidopropyl betaine": {
    ru: "Кокамидопропилбетаин — «мягкое ПАВ из кокоса». Один из самых деликатных очищающих компонентов. Не разрушает защитный барьер, не сушит, редко вызывает раздражение. Часто используется в средствах для чувствительной кожи и в детских шампунях («не щиплет глаза»). Обычно идёт в комбинации с другими ПАВ — смягчает их действие. Хороший знак, если видите его в составе на первом-втором месте.",
    en: "Cocamidopropyl betaine is the 'gentle surfactant from coconut.' One of the most delicate cleansing ingredients. Doesn't destroy the protective barrier, doesn't dry, rarely causes irritation. Often used in sensitive skin products and baby shampoos ('no tears formula'). Usually combined with other surfactants — softens their action. A good sign if you see it in the first or second position in the ingredients list."
  },

  // ─── SILICONES ─────────────────────────────────────────────────────
  "dimethicone": {
    ru: "Диметикон — «жидкое стекло» для кожи. Создаёт невидимую гладкую плёнку на поверхности: кожа мгновенно выглядит ровнее, поры менее заметны, макияж ложится идеально. Не забивает поры (некомедогенный), не впитывается, не вызывает аллергии. НО: это «косметический эффект» — диметикон не лечит и не питает, только маскирует. Под плёнкой кожа не дышит так свободно. Для жирной кожи — может быть слишком. Для сухой — отличный защитный слой.",
    en: "Dimethicone is 'liquid glass' for skin. Creates an invisible smooth film on the surface: skin instantly looks more even, pores less visible, makeup applies perfectly. Non-comedogenic, doesn't absorb, doesn't cause allergies. BUT: it's a 'cosmetic effect' — dimethicone doesn't treat or nourish, only masks. Under the film, skin doesn't breathe as freely. For oily skin — might be too much. For dry skin — excellent protective layer."
  },
  "cyclopentasiloxane": {
    ru: "Циклопентасилоксан — «летучий силикон». В отличие от диметикона, он испаряется с кожи через несколько минут. Зачем нужен? Делает текстуру средства лёгкой, шелковистой, помогает равномерно распределить активные ингредиенты. После испарения на коже остаётся только актив — без силиконовой плёнки. Популярен в сыворотках и праймерах. Безопасен, не комедогенен.",
    en: "Cyclopentasiloxane is the 'volatile silicone.' Unlike dimethicone, it evaporates from skin within minutes. Why is it needed? Makes product texture light and silky, helps evenly distribute active ingredients. After evaporation, only the active remains on skin — no silicone film. Popular in serums and primers. Safe, non-comedogenic."
  },

  // ─── OILS ──────────────────────────────────────────────────────────
  "coconut oil": {
    ru: "Кокосовое масло — «палка о двух концах». Отлично питает и смягчает, но комедогенность 4 из 5 — очень сильно забивает поры. На теле (локти, пятки, волосы) — прекрасно. На лице — риск высыпаний, особенно для жирной и склонной к акне кожи. Если очень хочется попробовать на лице — наносите тонким слоем на ночь и следите за реакцией. Для сухой кожи тела — одно из лучших масел.",
    en: "Coconut oil is a 'double-edged sword.' Excellently nourishes and softens, but comedogenicity 4 out of 5 — very strongly clogs pores. On body (elbows, heels, hair) — wonderful. On face — risk of breakouts, especially for oily and acne-prone skin. If you really want to try on face — apply a thin layer at night and watch for reactions. For dry body skin — one of the best oils."
  },
  "jojoba oil": {
    ru: "Масло жожоба — «умное масло». По составу почти идентично человеческому себуму, поэтому кожа его «принимает» и не реагирует воспалением. Комедогенность всего 2 из 5 — редко забивает поры. Регулирует жирность: если кожа жирная — «говорит» сальным железам успокоиться, если сухая — питает. Универсально: подходит всем типам кожи. Можно использовать как увлажнение, как средство для снятия макияжа, как масло для волос.",
    en: "Jojoba oil is the 'smart oil.' Its composition is nearly identical to human sebum, so skin 'accepts' it without inflammatory reaction. Comedogenicity only 2 out of 5 — rarely clogs pores. Regulates oiliness: if skin is oily — 'tells' sebaceous glands to calm down, if dry — nourishes. Universal: suits all skin types. Can be used as moisturizer, makeup remover, hair oil."
  },
  "argan oil": {
    ru: "Аргановое масло — «жидкое золото Марокко». Богато витамином E (мощный антиоксидант) и жирными кислотами. Комедогенность 0 из 5 — не забивает поры вообще! Питает, смягчает, защищает от свободных радикалов. Подходит всем типам кожи, включая жирную. Особенно хорошо для возрастной кожи — витамин E борется со старением. Также отлично для волос — придаёт блеск и убирает пушистость.",
    en: "Argan oil is 'liquid gold of Morocco.' Rich in vitamin E (powerful antioxidant) and fatty acids. Comedogenicity 0 out of 5 — doesn't clog pores at all! Nourishes, softens, protects from free radicals. Suits all skin types, including oily. Especially good for mature skin — vitamin E fights aging. Also excellent for hair — adds shine and reduces frizz."
  },
  "rosehip oil": {
    ru: "Масло шиповника — «природный ретинол». Содержит транс-ретиноевую кислоту — растительную форму витамина A. Стимулирует обновление клеток, осветляет пятна, уменьшает морщины и рубцы. Комедогенность 1 из 5 — почти не забивает поры. Богато витамином C и жирными кислотами омега-3. Идеально для возрастной кожи, постакне, пигментации. Хранить в холодильнике — быстро окисляется.",
    en: "Rosehip oil is 'natural retinol.' Contains trans-retinoic acid — plant form of vitamin A. Stimulates cell renewal, lightens spots, reduces wrinkles and scars. Comedogenicity 1 out of 5 — almost doesn't clog pores. Rich in vitamin C and omega-3 fatty acids. Ideal for mature skin, post-acne, pigmentation. Store in the fridge — oxidizes quickly."
  },
  "shea butter": {
    ru: "Масло ши (карите) — «питательный крем от природы». Очень богато жирными кислотами и витаминами A, E, F. Создаёт защитный слой на коже, предотвращая потерю влаги. Комедогенность 0-2 из 5 — обычно не забивает поры. Идеально для очень сухой кожи, обветренных губ, рук, пяток. Для жирной кожи лица может быть тяжеловато. Отлично работает в средствах для тела и как бальзам для губ.",
    en: "Shea butter is 'nourishing cream from nature.' Very rich in fatty acids and vitamins A, E, F. Creates a protective layer on skin, preventing moisture loss. Comedogenicity 0-2 out of 5 — usually doesn't clog pores. Ideal for very dry skin, chapped lips, hands, heels. May be too heavy for oily facial skin. Works great in body products and as lip balm."
  },
  "apricot kernel oil": {
    ru: "Масло абрикосовой косточки — «лёгкое питательное масло». Богато витаминами A и E, олеиновой и линолевой кислотами. Комедогенность 2 из 5 — умеренно, подходит большинству типов кожи. Увлажняет, смягчает, улучшает цвет лица. Легче кокосового масла, поэтому меньше забивает поры. Хорошо для сухой и возрастной кожи. Можно использовать как масло для лица, тела и волос.",
    en: "Apricot kernel oil is the 'light nourishing oil.' Rich in vitamins A and E, oleic and linoleic acids. Comedogenicity 2 out of 5 — moderate, suits most skin types. Moisturizes, softens, improves complexion. Lighter than coconut oil, so less likely to clog pores. Good for dry and mature skin. Can be used as face, body, and hair oil."
  },

  // ─── PRESERVATIVES ─────────────────────────────────────────────────
  "phenoxyethanol": {
    ru: "Феноксиэтанол — самый популярный консервант в косметике. Представьте его как «охранника», который не пускает бактерии и грибки в ваш крем. Без консервантов крем испортился бы за неделю. Феноксиэтанол безопасен в концентрации до 1% (а в косметике именно столько). Может слегка раздражать очень чувствительную кожу, но для большинства людей абсолютно безопасен. Не путайте с парабенами — это другое вещество.",
    en: "Phenoxyethanol is the most popular preservative in cosmetics. Think of it as a 'security guard' that keeps bacteria and fungi out of your cream. Without preservatives, cream would spoil in a week. Phenoxyethanol is safe at concentrations up to 1% (and that's exactly how much is in cosmetics). May slightly irritate very sensitive skin, but absolutely safe for most people. Don't confuse with parabens — different substance."
  },
  "potassium sorbate": {
    ru: "Сорбат калия — «мягкий консервант из ягод». Изначально найден в рябине, сейчас производится синтетически. Один из самых безопасных консервантов — разрешён даже в органической косметике. Работает против плесени и дрожжей. Может вызывать лёгкое раздражение у очень чувствительной кожи, но крайне редко. Часто используется в комбинации с бензоатом натрия для надёжности.",
    en: "Potassium sorbate is the 'gentle preservative from berries.' Originally found in rowan berries, now produced synthetically. One of the safest preservatives — approved even in organic cosmetics. Works against mold and yeast. May cause mild irritation in very sensitive skin, but extremely rarely. Often used in combination with sodium benzoate for reliability."
  },
};

let updated = 0;
let added = 0;
for (const [key, mechs] of Object.entries(plainMechanisms)) {
  if (data[key]) {
    data[key].mechanismRu = mechs.ru;
    data[key].mechanismEn = mechs.en;
    updated++;
    console.log(`✅ Updated: ${key}`);
  } else {
    console.log(`❌ Not found: ${key}`);
  }
}

writeFileSync(path, JSON.stringify(data, null, 2), 'utf8');
console.log(`\nUpdated ${updated} ingredients with plain-language mechanisms.`);
